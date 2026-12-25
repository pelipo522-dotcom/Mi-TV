import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  radioForEvent, upcomingByChannel, compareFormAndH2H, favoritePlayerDigest,
  transferAlerts, derbyMatch, monthlyHistory, weekendAgendaText,
  resultsSpeechText, normalizeContrast
} from "../src/features/extras/tanda2b-model.js";
import { radioSources } from "../src/features/watch/source-catalog.js";

const ev = (over = {}) => ({
  id: "1", status: "scheduled", competition: "LaLiga Hypermotion",
  home: { name: "Málaga CF" }, away: { name: "Cádiz" },
  startTime: new Date(Date.now() + 86400000).toISOString(), score: null, ...over
});

test("radio por partido: regional andaluza + nacional oficial, sin garantía", () => {
  const radio = radioForEvent(ev(), radioSources);
  assert.ok(radio.regional.some(s => s.id === "canal-sur-radio"));
  assert.ok(radio.national.some(s => s.id === "rne-audio"));
  assert.ok(radio.national.every(s => s.url.startsWith("https://")));
  assert.match(radio.note, /no garantiza/);
  const cat = radioForEvent(ev({ home: { name: "FC Barcelona" }, away: { name: "Girona" } }), radioSources);
  assert.ok(cat.regional.some(s => s.id === "rac1"));
});

test("próximos por canal ordenados, desconocido al final", () => {
  const events = [ev({ id: "a" }), ev({ id: "b", home: { name: "X" }, away: { name: "Y" } }),
    ev({ id: "c", status: "finished" })];
  const groups = upcomingByChannel(events, e => e.id === "a"
    ? { options: [{ service: "DAZN", accessType: "pago" }] } : { options: [] });
  assert.equal(groups[0].channel, "DAZN");
  assert.equal(groups.at(-1).channel, "Canal por confirmar");
  assert.equal(groups.reduce((n, g) => n + g.events.length, 0), 2);
});

test("comparador forma y enfrentamientos desde ventana", () => {
  const fin = (h, a, hs, as, d) => ev({ status: "finished", home: { name: h }, away: { name: a },
    score: { home: hs, away: as }, startTime: d });
  const cmp = compareFormAndH2H([
    fin("Málaga CF", "Cádiz", 2, 0, "2026-12-01T20:00Z"),
    fin("Cádiz", "Málaga CF", 1, 1, "2026-11-01T20:00Z"),
    fin("Málaga CF", "Otro", 0, 1, "2026-12-10T20:00Z")
  ], "Málaga CF", "Cádiz");
  assert.equal(cmp.a.form, "DVE");
  assert.deepEqual(cmp.summary, { played: 2, winsA: 1, winsB: 0, draws: 1 });
  assert.match(cmp.note, /no es el historial completo/);
});

test("jugadores favoritos: partidos y titulares por apellido", () => {
  const digest = favoritePlayerDigest(
    [{ type: "player", name: "Carlos Alcaraz" }, { type: "team", name: "Málaga CF" }],
    [ev({ home: { name: "Carlos Alcaraz" }, away: { name: "Rival" }, competition: "ATP" })],
    [{ title: "Alcaraz gana en Australia", url: "https://example.com/1", source: "Marca" }]);
  assert.equal(digest.length, 1);
  assert.equal(digest[0].upcoming.length, 1);
  assert.equal(digest[0].news.length, 1);
  const empty = favoritePlayerDigest([{ type: "player", name: "Nadie Conocido" }], [], []);
  assert.match(empty[0].note, /no se inventa/);
});

test("alertas de fichajes: mercado + equipo favorito, vistas excluidas", () => {
  const news = [
    { title: "El Málaga cierra un fichaje", url: "u1", source: "Diario Sur" },
    { title: "El Málaga gana el derbi", url: "u2", source: "Marca" },
    { title: "Fichaje del Sevilla", url: "u3", source: "AS" }
  ];
  const alerts = transferAlerts(news, [{ type: "team", name: "Málaga CF" }], []);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].id, "u1");
  assert.equal(transferAlerts(news, [{ type: "team", name: "Málaga CF" }], ["u1"]).length, 0);
});

test("modo derbi solo si juegan dos favoritos", () => {
  const favs = [{ type: "team", name: "Málaga CF" }, { type: "team", name: "Cádiz" }];
  assert.ok(derbyMatch([ev()], favs));
  assert.equal(derbyMatch([ev({ away: { name: "Otro" } })], favs), null);
  assert.equal(derbyMatch([ev()], [favs[0]]), null);
});

test("historial mensual 6 meses con ceros declarados", () => {
  const rows = monthlyHistory({
    porraSeries: [{ month: "2026-12", points: 7, played: 3 }],
    quizHistory: [{ day: "2026-12-01", correct: true }, { day: "2026-12-02", correct: false }],
    months: 6, now: new Date(2026, 11, 24)
  });
  assert.equal(rows.length, 6);
  assert.equal(rows.at(-1).porraPoints, 7);
  assert.equal(rows.at(-1).quizCorrect, 1);
  assert.equal(rows[0].porraPoints, 0);
  assert.ok(rows.at(-1).porraBar > 0);
});

test("agenda fin de semana WhatsApp con favoritos", () => {
  // Jueves 2026-12-24 -> sábado 26 y domingo 27
  const sat = ev({ startTime: "2026-12-26T20:00:00+01:00" });
  const mon = ev({ id: "2", startTime: "2026-12-28T20:00:00+01:00" });
  const out = weekendAgendaText([sat, mon], { now: new Date(2026, 11, 24, 12), favorites: [{ type: "team", name: "Málaga CF" }] });
  assert.equal(out.count, 1);
  assert.match(out.text, /Málaga CF vs Cádiz/);
  assert.match(out.url, /^https:\/\/wa\.me\/\?text=/);
});

test("lectura de resultados y contraste", () => {
  const text = resultsSpeechText([ev({ status: "live", score: { home: 1, away: 0 } })]);
  assert.match(text, /Málaga CF 1, Cádiz 0, en directo/);
  assert.match(resultsSpeechText([]), /No hay resultados/);
  assert.equal(normalizeContrast("alto"), "alto");
  assert.equal(normalizeContrast("otro"), "normal");
});

test("UI 0.11.0 (antes 0.9.2): versión, SW v16 y cableado B", async () => {
  const [main, pkg, sw] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8")
  ]);
  assert.equal(JSON.parse(pkg).version, "0.11.0");
  assert.match(sw, /mi-tv-shell-v16/);
  assert.match(main, /section-note">0\.11\.0</);
  assert.match(main, /Radio deportiva legal/);
  assert.match(main, /MODO DERBI/);
  assert.match(main, /Alertas de fichajes/);
  assert.match(main, /Partidos por canal/);
  assert.match(main, /Compartir por WhatsApp/);
  assert.match(main, /data-contrast/);
  assert.match(main, /speechSynthesis/);
  assert.match(main, /Historial mensual/);
});
