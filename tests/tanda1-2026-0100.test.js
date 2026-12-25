import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  PUSH_LIMIT_NOTE, PUSH_SERVER_NEEDED, WIDGET_LIMIT_NOTE,
  pushCapability, urlBase64ToUint8Array, buildPushSubscriptionRequest,
  badgeCountFor, upcomingSummary, upcomingSummaryText, upcomingWhatsAppUrl,
  summaryViewFromSearch, secondScreenPick, secondScreenStats,
  secondScreenIncidents, daySpeechText, pdfTextBytes, wrapPdfLine,
  buildSeasonPdf
} from "../src/features/extras/tanda1-2026-model.js";
import { buildSeasonSummary } from "../src/features/extras/personal-model.js";

// Datos ficticios; fechas relativas a la ejecución (nunca fijas).
const NOW = Date.now();
const inHours = h => new Date(NOW + h * 3600_000).toISOString();
const ev = (over = {}) => ({
  providerId: "espn", id: "1", status: "scheduled",
  competition: "LaLiga Hypermotion", sport: "football",
  home: { name: "Málaga CF" }, away: { name: "Cádiz" },
  startTime: inHours(24), score: null, ...over
});
const FAVS = [{ type: "team", name: "Málaga CF" }];

test("item 1: capacidad push honesta, sin push real con app cerrada", () => {
  const full = pushCapability({ notification: true, serviceWorker: true, pushManager: true, standalone: true, badge: true, permission: "granted" });
  assert.equal(full.realPushWithAppClosed, false);
  assert.equal(full.localAlertsWhileAlive, true);
  assert.match(full.limitNote, /servidor con claves VAPID/);
  assert.match(full.limitNote, /iOS 16\.4/);
  assert.match(full.serverNeeded, /no existe y no se finge/);
  const bare = pushCapability({});
  assert.equal(bare.localAlertsWhileAlive, false);
  assert.equal(bare.permission, "unsupported");
  assert.ok(bare.lines.some(l => /pantalla de inicio/.test(l)));
  assert.match(PUSH_LIMIT_NOTE, /con la app cerrada no se garantiza ninguno/);
  assert.match(PUSH_SERVER_NEEDED, /claves VAPID/);
});

test("item 1: suscripción preparada, nunca falsa sin servidor", () => {
  const none = buildPushSubscriptionRequest("");
  assert.equal(none.ok, false);
  assert.equal(none.reason, "sin-servidor");
  assert.equal(buildPushSubscriptionRequest("no-es-clave").ok, false);
  // Clave pública P-256 ficticia: 65 bytes, primero 0x04.
  const raw = Buffer.concat([Buffer.from([0x04]), Buffer.alloc(64, 7)]);
  const key = raw.toString("base64url");
  const req = buildPushSubscriptionRequest(key);
  assert.equal(req.ok, true);
  assert.equal(req.options.userVisibleOnly, true);
  assert.equal(req.options.applicationServerKey.length, 65);
  assert.equal(urlBase64ToUint8Array("!!!"), null);
});

test("item 2: globo del icono cuenta directos de favoritos", () => {
  const events = [
    ev({ id: "a", status: "live", score: { home: 1, away: 0 } }),
    ev({ id: "b", status: "live", home: { name: "Otro" }, away: { name: "Rival" } }),
    ev({ id: "c", status: "scheduled" })
  ];
  assert.equal(badgeCountFor(events, FAVS), 1);
  assert.equal(badgeCountFor(events, []), 0);
  assert.match(WIDGET_LIMIT_NOTE, /no puede crear un widget nativo de iOS/);
  assert.match(WIDGET_LIMIT_NOTE, /WidgetKit/);
});

test("item 2: tarjeta próximos, favoritos primero y vacío declarado", () => {
  const events = [
    ev({ id: "tarde", startTime: inHours(72) }),
    ev({ id: "pronto", startTime: inHours(5) }),
    ev({ id: "ajeno", home: { name: "Otro" }, away: { name: "Rival" }, startTime: inHours(2) }),
    ev({ id: "sin-hora", startTime: null }),
    ev({ id: "pasado", startTime: inHours(-3) })
  ];
  const summary = upcomingSummary(events, { favorites: FAVS, now: NOW });
  assert.equal(summary.scope, "favoritos");
  assert.deepEqual(summary.items.map(i => i.event.id), ["pronto", "tarde"]);
  const general = upcomingSummary(events, { favorites: [], now: NOW });
  assert.equal(general.scope, "general");
  assert.match(general.note, /se muestran los próximos en general y se declara/);
  const empty = upcomingSummary([], { favorites: FAVS, now: NOW });
  assert.equal(empty.items.length, 0);
  assert.match(empty.note, /No significa que no haya partidos/);
  const text = upcomingSummaryText(summary, { formatWhen: () => "mañana 21:00" });
  assert.match(text, /Próximos partidos de mis favoritos/);
  assert.match(text, /Málaga CF vs Cádiz — mañana 21:00/);
  assert.match(upcomingWhatsAppUrl(summary), /^https:\/\/wa\.me\/\?text=/);
  assert.equal(summaryViewFromSearch("?vista=proximos"), "proximos");
  assert.equal(summaryViewFromSearch("?vista=otra"), null);
  assert.equal(summaryViewFromSearch(""), null);
});

test("item 8: segunda pantalla elige sin inventar y ordena incidencias", () => {
  const live = ev({ id: "live", status: "live", score: { home: 2, away: 1 },
    statistics: [{ label: "Posesión", home: 55, away: 45, unit: "%" }, { label: "Tiros", home: null, away: null }],
    incidents: [
      { type: "goal", minute: 70, player: "Jugador B", detail: "penalti" },
      { type: "goal", minute: 12, player: "Jugador A" },
      { type: "other" }
    ] });
  const otherLive = ev({ id: "otro", status: "live", home: { name: "Otro" }, away: { name: "Rival" } });
  assert.equal(secondScreenPick([otherLive, live], { favorites: FAVS }).event.id, "live");
  assert.equal(secondScreenPick([otherLive, live], { selectedKey: "espn:otro" }).reason, "elegido");
  assert.equal(secondScreenPick([], {}).event, null);
  assert.equal(secondScreenPick([ev({})], {}).reason, "proximo");
  const rows = secondScreenStats(live, [{ label: "Posesión", home: 56, away: 44, unit: "%" }, { label: "Córners", home: 5, away: 3 }]);
  assert.deepEqual(rows.map(r => r.label), ["Posesión", "Córners"]);
  assert.equal(rows[0].home, 56);
  const incidents = secondScreenIncidents(live);
  assert.deepEqual(incidents.map(i => i.who), ["Jugador A", "Jugador B"]);
  assert.equal(incidents[0].minute, "12′");
});

test("item 9: resumen hablado del día, solo datos cargados", () => {
  const events = [
    ev({ id: "live", status: "live", score: { home: 1, away: 0 }, startTime: inHours(-1) }),
    ev({ id: "fin", status: "finished", score: { home: 2, away: 2 }, startTime: inHours(-5) }),
    ev({ id: "next", startTime: inHours(30) })
  ];
  const text = daySpeechText(events, {
    favorites: FAVS, now: NOW,
    newsItems: [{ title: "Titular ficticio de prueba" }],
    formatWhen: () => "mañana a las nueve"
  });
  assert.match(text, /Resumen deportivo de hoy en Mi TV/);
  assert.match(text, /En directo, de tus favoritos: Málaga CF 1, Cádiz 0/);
  assert.match(text, /Resultados recientes de tus favoritos: Málaga CF 2, Cádiz 2/);
  assert.match(text, /Lo próximo de tus favoritos: Málaga CF contra Cádiz, mañana a las nueve/);
  assert.match(text, /Titulares: Titular ficticio de prueba/);
  const empty = daySpeechText([], { now: NOW });
  assert.match(empty, /no hay partidos en directo en los datos cargados/);
  assert.match(empty, /Sin titulares cargados/);
  assert.match(empty, /no se inventa/);
});

test("item 10: PDF de tu temporada válido, en el dispositivo", () => {
  const summary = buildSeasonSummary({
    porra: {}, events: [], quizHistory: [],
    favorites: FAVS, favoriteCompetitions: ["LaLiga Hypermotion"],
    today: new Date(NOW).toISOString().slice(0, 10)
  });
  const result = buildSeasonPdf({
    summary,
    stadiumVisits: [{ stadium: "La Rosaleda", date: "2026-01-01" }],
    savedItems: [{ title: "Málaga CF vs Cádiz", subtitle: "LaLiga Hypermotion" }],
    monthlyRows: [{ label: "dic 26", porraPoints: 4, quizCorrect: 3, quizPlayed: 5 }],
    generatedAtLabel: "hoy", appVersion: "0.10.0"
  });
  const pdf = Buffer.from(result.bytes).toString("latin1");
  assert.equal(result.filename, "mi-tv-tu-temporada.pdf");
  assert.ok(result.pages >= 1);
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
  assert.match(pdf, /Tu temporada/);
  assert.match(pdf, /La Rosaleda/);
  assert.match(pdf, /startxref/);
  // xref coherente: cada offset apunta a su objeto.
  const xrefAt = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xrefAt, xrefAt + 4), "xref");
  // WinAnsi: á/ñ/¡ pasan; emoji se sustituye, nunca rompe el PDF.
  assert.deepEqual(pdfTextBytes("áñ¡"), [0xE1, 0xF1, 0xA1]);
  assert.deepEqual(pdfTextBytes("⚽"), [0x3F]);
  assert.ok(wrapPdfLine("palabra ".repeat(30).trim()).every(l => l.length <= 92));
  const many = buildSeasonPdf({
    summary,
    savedItems: Array.from({ length: 60 }, (_, i) => ({ title: "Guardado ficticio número " + i }))
  });
  assert.ok(many.pages >= 2);
});

test("UI 0.12.0: versión, SW v17 y cableado de la tanda 1", async () => {
  const [main, pkg, sw, manifest] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../public/manifest.webmanifest", import.meta.url), "utf8")
  ]);
  assert.equal(JSON.parse(pkg).version, "0.12.0");
  assert.match(main, /const APP_VERSION = "0\.12\.0"/);
  assert.match(main, /section-note">0\.12\.0</);
  assert.match(sw, /mi-tv-shell-v17/);
  assert.match(sw, /addEventListener\("push"/);
  assert.match(sw, /addEventListener\("notificationclick"/);
  assert.match(sw, /addEventListener\("pushsubscriptionchange"/);
  assert.match(main, /data-push-check/);
  assert.match(main, /data-push-test/);
  assert.match(main, /PUSH_LIMIT_NOTE/);
  assert.match(main, /setAppBadge/);
  assert.match(main, /id="proximos-partidos"/);
  assert.match(main, /data-copy-shortcut/);
  assert.match(main, /summaryViewFromSearch\(window\.location\.search\)/);
  assert.match(main, /data-second-screen-open/);
  assert.match(main, /id="second-screen-pick"/);
  assert.match(main, /data-speak-day/);
  assert.match(main, /daySpeechText\(/);
  assert.match(main, /data-season-pdf/);
  assert.match(main, /buildSeasonPdf\(/);
  const parsed = JSON.parse(manifest);
  assert.equal(parsed.shortcuts[0].url, "./?vista=proximos");
  // El robot de noticias no se toca en esta tanda.
  assert.doesNotMatch(main, /fetch-news/);
});
