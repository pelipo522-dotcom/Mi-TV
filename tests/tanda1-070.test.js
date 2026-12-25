import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  detectPreMatchAlerts,
  normalizePreMatchLead,
  PRE_MATCH_LEAD_OPTIONS
} from "../src/features/alerts/alert-service.js";
import { normalizeEvent, scorersByTeam } from "../src/domain/sports.js";
import { espnProvider } from "../src/data/providers/espn.js";
import { theSportsDbProvider } from "../src/data/providers/thesportsdb.js";
import { openLigaDbProvider } from "../src/data/providers/openligadb.js";
import { clearProviderCache } from "../src/data/providers/http-cache.js";
import { clubScreen, standingsContext, isMalagaCfMatch, isUnicajaFirstTeamMatch } from "../src/features/club/club-mode-model.js";
import { EFEMERIDES, efemeridesForDay, nextEfemeride } from "../src/features/extras/efemerides.js";

const response = body => ({ ok: true, json: async () => body });
const NOW = Date.parse("2026-12-24T18:00:00Z");
const FAVORITES = [{ type: "team", name: "Málaga CF" }, { type: "team", name: "Unicaja" }];
const match = (overrides = {}) => ({
  providerId: "espn", id: "1", status: "scheduled",
  startTime: "2026-12-24T18:20:00Z", title: "Málaga CF vs Cádiz CF",
  competition: "LaLiga Hypermotion",
  home: { name: "Málaga CF" }, away: { name: "Cádiz CF" },
  ...overrides
});

/* ---------- Mejora 3: avisos previos de favoritos ---------- */

test("aviso previo: partido de favorito dentro de la antelación", () => {
  const alerts = detectPreMatchAlerts([match()], FAVORITES, { now: NOW, leadMinutes: 30 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].type, "prematch");
  assert.equal(alerts[0].minutesUntil, 20);
  assert.equal(alerts[0].dedupeKey, "espn:1:pre:30");
});

test("aviso previo: fuera de ventana, ya empezado o sin hora no avisa", () => {
  const events = [
    match({ id: "lejos", startTime: "2026-12-24T19:30:00Z" }),
    match({ id: "empezado", startTime: "2026-12-24T17:59:00Z" }),
    match({ id: "sin-hora", startTime: null }),
    match({ id: "en-juego", status: "live", startTime: "2026-12-24T18:10:00Z" }),
    match({ id: "aplazado", status: "postponed", startTime: "2026-12-24T18:10:00Z" })
  ];
  assert.deepEqual(detectPreMatchAlerts(events, FAVORITES, { now: NOW, leadMinutes: 30 }), []);
});

test("aviso previo: solo favoritos y sin duplicar lo ya emitido", () => {
  const other = match({ id: "2", home: { name: "Sevilla FC" }, away: { name: "Real Betis" } });
  assert.deepEqual(detectPreMatchAlerts([other], FAVORITES, { now: NOW, leadMinutes: 30 }), []);
  assert.deepEqual(
    detectPreMatchAlerts([match()], FAVORITES, { now: NOW, leadMinutes: 30, emittedKeys: ["espn:1:pre:30"] }),
    []
  );
  // Cambiar la antelación genera una clave nueva: puede avisar una vez más.
  const alerts = detectPreMatchAlerts([match()], FAVORITES, { now: NOW, leadMinutes: 60, emittedKeys: ["espn:1:pre:30"] });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].dedupeKey, "espn:1:pre:60");
});

test("aviso previo: antelación válida 15/30/60 y defecto 30", () => {
  assert.deepEqual([...PRE_MATCH_LEAD_OPTIONS], [15, 30, 60]);
  assert.equal(normalizePreMatchLead(15), 15);
  assert.equal(normalizePreMatchLead("60"), 60);
  assert.equal(normalizePreMatchLead(45), 30);
  assert.equal(normalizePreMatchLead(null), 30);
  // Con 15 minutos, un partido a 20 minutos todavía no avisa.
  assert.deepEqual(detectPreMatchAlerts([match()], FAVORITES, { now: NOW, leadMinutes: 15 }), []);
});

/* ---------- Mejora 7: goleadores desde el payload ---------- */

test("dominio: minuteLabel solo acepta minuto o minuto+descuento", () => {
  const event = normalizeEvent({
    sport: "football", home: { name: "A" }, away: { name: "B" },
    incidents: [
      { type: "goal", minute: 45, minuteLabel: "45+2", team: "A", player: "Uno" },
      { type: "goal", minute: 70, minuteLabel: "segunda parte", team: "B", player: "Dos" }
    ]
  });
  assert.equal(event.incidents[0].minuteLabel, "45+2");
  assert.equal(event.incidents[1].minuteLabel, null);
  const scorers = scorersByTeam(event);
  assert.equal(scorers.home[0].player, "Uno");
  assert.equal(scorers.away[0].minuteLabel, "70");
  assert.equal(scorers.total, 2);
});

test("ESPN: goleadores de details, sin tanda de penaltis y con penalti/propia", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (!String(url).includes("/soccer/esp.2/scoreboard")) return response({ events: [] });
    return response({ events: [{
      id: "7001", name: "Málaga CF vs Cádiz CF", date: "2026-12-20T20:00:00Z",
      status: { type: { state: "post", completed: true, name: "STATUS_FULL_TIME" } },
      competitions: [{
        competitors: [
          { homeAway: "home", score: "2", team: { id: "10", displayName: "Málaga CF" } },
          { homeAway: "away", score: "1", team: { id: "11", displayName: "Cádiz CF" } }
        ],
        details: [
          { scoringPlay: true, team: { id: "10" }, clock: { displayValue: "23'" }, type: { text: "Goal" }, athletesInvolved: [{ displayName: "Delantero Local" }] },
          { scoringPlay: true, penaltyKick: true, team: { id: "11" }, clock: { displayValue: "45'+2'" }, type: { text: "Penalty - Scored" }, athletesInvolved: [{ displayName: "Visitante" }] },
          { scoringPlay: true, ownGoal: true, team: { id: "10" }, clock: { displayValue: "80'" }, type: { text: "Own Goal" }, athletesInvolved: [] },
          { scoringPlay: true, shootout: true, team: { id: "10" }, clock: { displayValue: "120'" }, type: { text: "Penalty - Scored" }, athletesInvolved: [{ displayName: "Tanda" }] },
          { scoringPlay: false, yellowCard: true, team: { id: "11" }, clock: { displayValue: "30'" }, type: { text: "Yellow Card" }, athletesInvolved: [{ displayName: "Amonestado" }] }
        ]
      }]
    }] });
  };
  try {
    const result = await espnProvider.getEvents({ from: "2026-12-20", to: "2026-12-20", sport: "football" });
    assert.equal(result.events.length, 1);
    const scorers = scorersByTeam(result.events[0]);
    assert.equal(scorers.total, 3);
    assert.deepEqual(scorers.home.map(g => [g.player, g.minuteLabel, g.detail]), [
      ["Delantero Local", "23", null],
      [null, "80", "En propia puerta"]
    ]);
    assert.deepEqual(scorers.away.map(g => [g.player, g.minuteLabel, g.detail]), [
      ["Visitante", "45+2", "Penalti"]
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("TheSportsDB: goleadores de strHomeGoalDetails/strAwayGoalDetails", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  let served = false;
  globalThis.fetch = async () => {
    if (served) return response({ events: [] });
    served = true;
    return response({ events: [{
      idEvent: "9001", strEvent: "Málaga CF vs Cádiz CF", strLeague: "Spanish La Liga 2",
      strSport: "Soccer", dateEvent: "2026-12-20", strTimestamp: "2026-12-20T20:00:00",
      strHomeTeam: "Málaga CF", strAwayTeam: "Cádiz CF",
      intHomeScore: 2, intAwayScore: 1, strStatus: "Match Finished",
      strHomeGoalDetails: "Delantero Local 23'; Otro Local 90+3'",
      strAwayGoalDetails: "Visitante 67'; fragmento sin minuto"
    }] });
  };
  try {
    const result = await theSportsDbProvider.getEvents({ from: "2026-12-20", to: "2026-12-20", sport: "football" });
    const event = result.events.find(item => item.id === "9001");
    assert.ok(event, "el partido de prueba debe venir en la agenda");
    const scorers = scorersByTeam(event);
    assert.deepEqual(scorers.home.map(g => [g.player, g.minuteLabel]), [
      ["Delantero Local", "23"],
      ["Otro Local", "90+3"]
    ]);
    assert.deepEqual(scorers.away.map(g => g.player), ["Visitante"]);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("OpenLigaDB: goleadores de goals[] con lado por marcador", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response([{
    matchID: 4711, matchDateTimeUTC: "2026-12-20T17:30:00Z", matchIsFinished: true,
    team1: { teamId: 1, teamName: "FC Bayern München" },
    team2: { teamId: 2, teamName: "Borussia Dortmund" },
    matchResults: [{ resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 }],
    goals: [
      { goalGetterName: "Local Uno", matchMinute: 12, scoreTeam1: 1, scoreTeam2: 0, isPenalty: false, isOwnGoal: false },
      { goalGetterName: "Visitante Uno", matchMinute: 55, scoreTeam1: 1, scoreTeam2: 1, isPenalty: true, isOwnGoal: false },
      { goalGetterName: "Local Dos", matchMinute: 88, scoreTeam1: 2, scoreTeam2: 1, isPenalty: false, isOwnGoal: true }
    ]
  }]);
  try {
    const result = await openLigaDbProvider.getEvents({ from: "2026-12-20", to: "2026-12-20", sport: "football" });
    assert.equal(result.events.length, 1);
    const scorers = scorersByTeam(result.events[0]);
    assert.deepEqual(scorers.home.map(g => [g.player, g.minuteLabel, g.detail]), [
      ["Local Uno", "12", null],
      ["Local Dos", "88", "En propia puerta"]
    ]);
    assert.deepEqual(scorers.away.map(g => [g.player, g.detail]), [["Visitante Uno", "Penalti"]]);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

/* ---------- Mejora 10: modo Málaga CF y Unicaja ---------- */

const CLUB_EVENTS = [
  { sport: "football", status: "scheduled", startTime: "2026-12-28T20:00:00Z", competition: "LaLiga Hypermotion", home: { name: "Málaga CF" }, away: { name: "Cádiz CF" } },
  { sport: "football", status: "scheduled", startTime: "2027-01-04T20:00:00Z", competition: "LaLiga Hypermotion", home: { name: "SD Eibar" }, away: { name: "Málaga" } },
  { sport: "football", status: "scheduled", startTime: "2026-12-27T18:00:00Z", competition: "Liga F", home: { name: "Málaga CF Femenino" }, away: { name: "Sevilla FC" } },
  { sport: "football", status: "finished", startTime: "2026-12-20T20:00:00Z", competition: "LaLiga Hypermotion", home: { name: "Real Zaragoza" }, away: { name: "Málaga CF" }, score: { home: 1, away: 2 } },
  { sport: "basketball", status: "scheduled", startTime: "2026-12-27T19:00:00Z", competition: "Liga ACB", home: { name: "Unicaja" }, away: { name: "Real Madrid" } },
  { sport: "basketball", status: "scheduled", startTime: "2026-12-26T19:00:00Z", competition: "Liga Femenina", home: { name: "Unicaja Mijas" }, away: { name: "Valencia Basket" } },
  { sport: "basketball", status: "finished", startTime: "2026-12-21T19:00:00Z", competition: "Liga ACB", home: { name: "Baskonia" }, away: { name: "Unicaja Málaga" }, score: { home: 80, away: 85 } }
];
const CLUB_NEWS = [
  { title: "El Málaga CF ficha a un delantero", url: "https://example.com/1", source: "Diario Sur" },
  { title: "Málaga estrena paseo marítimo", url: "https://example.com/2", source: "Diario Sur" },
  { title: "Unicaja gana en el Carpena", url: "https://example.com/3", source: "AS" },
  { title: "Unicaja banco anuncia nuevas hipotecas", url: "https://example.com/4", source: "AS" }
];

test("modo club Málaga: próximo, resultados y noticias sin femenino ni ciudad", () => {
  const screen = clubScreen(CLUB_EVENTS, CLUB_NEWS, "malaga", { now: NOW });
  assert.equal(screen.next.away.name, "Cádiz CF");
  assert.equal(screen.upcoming.length, 1);
  assert.equal(screen.results.length, 1);
  assert.deepEqual(screen.news.map(item => item.title), ["El Málaga CF ficha a un delantero"]);
  assert.equal(isMalagaCfMatch(CLUB_EVENTS[2]), false);
});

test("modo club Unicaja: primer equipo sin Mijas ni banco", () => {
  const screen = clubScreen(CLUB_EVENTS, CLUB_NEWS, "unicaja", { now: NOW });
  assert.equal(screen.next.away.name, "Real Madrid");
  assert.equal(screen.results.length, 1);
  assert.deepEqual(screen.news.map(item => item.title), ["Unicaja gana en el Carpena"]);
  assert.equal(isUnicajaFirstTeamMatch(CLUB_EVENTS[5]), false);
});

test("clasificación de club: fila con vecinos, sin inventar posiciones", () => {
  const rows = [
    { position: 1, team: { name: "Equipo A" }, played: 10, points: 20 },
    { position: 2, team: { name: "Málaga CF" }, played: 10, points: 18 },
    { position: 3, team: { name: "Equipo B" }, played: 10, points: 15 },
    { position: 4, team: { name: "Equipo C" }, played: 10, points: 12 }
  ];
  const context = standingsContext(rows, "malaga");
  assert.equal(context.totalTeams, 4);
  assert.deepEqual(context.rows.map(row => row.position), [1, 2, 3]);
  assert.equal(context.rows[1].isClub, true);
  // Club ausente o tabla a cero: sin datos declarados, nunca una posición.
  assert.equal(standingsContext(rows, "unicaja"), null);
  assert.equal(standingsContext([{ position: 1, team: "Unicaja", played: 0, points: 0 }], "unicaja"), null);
  assert.equal(standingsContext([], "malaga"), null);
});

/* ---------- Mejora 8: efemérides curadas ---------- */

test("efemérides: todas con fecha válida y fuente https citada", () => {
  assert.ok(EFEMERIDES.length >= 25);
  const seen = new Set();
  for (const entry of EFEMERIDES) {
    assert.match(entry.monthDay, /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, entry.title);
    assert.ok(Number.isInteger(entry.year) && entry.year > 1800, entry.title);
    assert.ok(entry.title && entry.text, entry.monthDay);
    assert.ok(entry.sourceName, entry.title);
    assert.match(entry.sourceUrl, /^https:\/\//, entry.title);
    // 0.11.0: un mismo día puede tener varias efemérides de años distintos
    // (p. ej. 29-06: Eurocopa 2008 y nacimiento del Málaga CF en 1994);
    // lo que no puede duplicarse es la misma entrada.
    const key = `${entry.monthDay}-${entry.year}-${entry.title}`;
    assert.ok(!seen.has(key), `efeméride duplicada ${key}`);
    seen.add(key);
  }
});

test("efemérides: 24 de diciembre es la Tregua de Navidad con cautela", () => {
  const entries = efemeridesForDay(new Date(2026, 11, 24));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].year, 1914);
  assert.match(entries[0].text, /no consta ningún partido formal/);
  assert.match(entries[0].sourceUrl, /iwm\.org\.uk/);
});

test("efemérides: día sin entrada y próxima curada con fecha real", () => {
  assert.deepEqual(efemeridesForDay(new Date(2026, 9, 15)), []);
  const next = nextEfemeride(new Date(2026, 11, 24));
  assert.equal(next.monthDay, "01-30");
  assert.equal(next.daysUntil, 37);
  const july = nextEfemeride(new Date(2026, 6, 10));
  assert.equal(july.monthDay, "07-11");
  assert.equal(july.daysUntil, 1);
});

/* ---------- Integración UI 0.7.0 ---------- */

test("UI 0.7.0: versión, aviso previo, modo club y efemérides presentes", async () => {
  const [main, pkg] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8")
  ]);
  assert.match(JSON.parse(pkg).version, /^0\.(?:[7-9]|1\d)\./);
  assert.match(main, /section-note">0\.(?:[7-9]|1\d)\./);
  assert.match(main, /data-prematch-lead/);
  assert.match(main, /PUSH_LIMIT_NOTE/); // el texto «no tiene servidor de notificaciones push» vive en tanda1-2026-model.js
  assert.match(main, /data-open-club="malaga"/);
  assert.match(main, /MODO CLUB/);
  assert.match(main, /Un día como hoy/);
  assert.match(main, /event-scorers/);
  assert.doesNotMatch(main, /10 minutos antes del inicio/);
});
