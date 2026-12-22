import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPorraWhatsAppText, buildPorraWhatsAppUrl, buildPorraShare,
  porraHistory, porraHistoryByMonth, porraHistoryByCompetition, porraChartSeries,
  addSavedItem, removeSavedItem, toggleSavedItem, hasSavedItem, listSavedItems,
  serializeSavedItems, parseSavedItems,
  SPORT_PHRASES, dailySportPhrase,
  buildSeasonSummary, monthlyPorraRanking,
  normalizeQuizHistory, recordQuizAnswer, quizStreaks, quizCalendar,
  buildQuizStreakCalendar,
  addStadiumVisit, removeStadiumVisit, hasStadiumVisit, listStadiumVisits,
  stadiumVisitStats, followedTeamCrests,
  BACKUP_APP, BACKUP_FORMAT, BACKUP_VERSION,
  createBackup, serializeBackup, parseBackup, importBackup
} from "../src/features/extras/personal-model.js";
import { dailyQuiz } from "../src/features/extras/extras-model.js";

// Datos ficticios: equipos, competiciones y estadios inventados.
const ev = (id, home, away, startTime, extra = {}) => ({
  providerId: "ficticio", id, home: { name: home }, away: { name: away },
  competition: "Liga Ficticia", startTime, status: "scheduled", ...extra
});
const finished = (id, home, away, startTime, score, extra = {}) =>
  ev(id, home, away, startTime, { status: "finished", score, ...extra });

const historyEvents = [
  finished("1", "Club Ejemplo", "Deportivo Ficticio", "2026-11-08T20:00:00Z", { home: 2, away: 1 }),
  finished("2", "Atlético Inventado", "Real Muestra", "2026-11-22T17:00:00Z", { home: 1, away: 0 }),
  finished("3", "Club Ejemplo", "Atlético Inventado", "2026-12-05T20:00:00Z",
    { home: 0, away: 2 }, { competition: "Copa de Ejemplo" }),
  finished("4", "Deportivo Ficticio", "Real Muestra", "2026-12-13T17:00:00Z", { home: 1, away: 1 })
];
const historyPorra = {
  "ficticio:1": { home: 2, away: 1 },
  "ficticio:2": { home: 2, away: 0 },
  "ficticio:3": { home: 1, away: 0 },
  "ficticio:4": { home: 0, away: 0 },
  "ficticio:9": { home: 3, away: 3 }
};

test("11 · porra por WhatsApp: solo próximos, hora peninsular y URL codificada", () => {
  const events = [
    ev("10", "Club Ejemplo", "Real Muestra", "2026-12-27T20:00:00Z"),
    ev("11", "Atlético Inventado", "Deportivo Ficticio", null, { eventDate: "2026-12-28" }),
    finished("12", "Club Ejemplo", "Atlético Inventado", "2026-12-20T20:00:00Z", { home: 1, away: 0 }),
    ev("13", "Real Muestra", "Club Ejemplo", "2026-12-21T20:00:00Z")
  ];
  const porra = {
    "ficticio:10": { home: 2, away: 1 },
    "ficticio:11": { home: 0, away: 0 },
    "ficticio:12": { home: 1, away: 0 },
    "ficticio:13": { home: 1, away: 1 },
    "ficticio:99": { home: 5, away: 5 }
  };
  const share = buildPorraShare(porra, events, { now: "2026-12-22T12:00:00Z" });
  assert.equal(share.count, 2);
  assert.match(share.text, /Club Ejemplo vs Real Muestra — Liga Ficticia · domingo, 27 de diciembre · 21:00 \(hora peninsular\) — Mi pronóstico: 2-1/);
  assert.match(share.text, /hora por confirmar — Mi pronóstico: 0-0/);
  assert.doesNotMatch(share.text, /5-5/);
  assert.equal(decodeURIComponent(share.url.split("?text=")[1]), share.text);
  assert.equal(buildPorraWhatsAppUrl(porra, events, { now: "2026-12-22T12:00:00Z" }), share.url);
  assert.match(buildPorraWhatsAppText({}, events), /Todavía no tengo pronósticos/);
});

test("14 · historial de porras por mes y competición con serie para barras", () => {
  const byMonth = porraHistoryByMonth(historyPorra, historyEvents);
  assert.deepEqual(byMonth.map(g => [g.month, g.played, g.exact, g.sign, g.fail, g.points, g.accuracyPercent]), [
    ["2026-11", 2, 1, 1, 0, 4, 100],
    ["2026-12", 2, 0, 1, 1, 1, 50]
  ]);
  assert.equal(byMonth[0].label, "Noviembre de 2026");
  const byCompetition = porraHistoryByCompetition(historyPorra, historyEvents);
  assert.deepEqual(byCompetition.map(g => [g.competition, g.played, g.points]), [
    ["Liga Ficticia", 3, 5],
    ["Copa de Ejemplo", 1, 0]
  ]);
  const history = porraHistory(historyPorra, historyEvents);
  assert.equal(history.totals.played, 4);
  assert.equal(history.totals.accuracyPercent, 75);
  assert.deepEqual(porraChartSeries(history).map(bar => [bar.month, bar.barPercent]), [
    ["2026-11", 100], ["2026-12", 25]
  ]);
  assert.deepEqual(porraHistory({}, []), {
    byMonth: [], byCompetition: [], chartSeries: [],
    totals: { played: 0, exact: 0, sign: 0, fail: 0, hits: 0, points: 0, accuracyPercent: null }
  });
});

test("27 · guardados de partidos y noticias: añadir, comprobar, listar, quitar", () => {
  const match = ev("20", "Club Ejemplo", "Real Muestra", "2026-12-27T20:00:00Z");
  const headline = {
    title: "Titular ficticio de ejemplo", url: "https://example.com/noticia-1",
    source: "Diario Ficticio", publishedAt: "2026-12-22T08:00:00Z"
  };
  let saved = addSavedItem([], { type: "partido", event: match }, "2026-12-22T10:00:00Z");
  saved = addSavedItem(saved, { type: "noticia", headline }, "2026-12-22T11:00:00Z");
  saved = addSavedItem(saved, { type: "partido", event: match }, "2026-12-22T12:00:00Z");
  assert.equal(saved.length, 2);
  assert.equal(saved[0].type, "noticia");
  assert.equal(saved[1].id, "partido:ficticio:20");
  assert.equal(saved[1].title, "Club Ejemplo vs Real Muestra");
  assert.equal(saved[1].savedAt, "2026-12-22T10:00:00.000Z");
  assert.equal(hasSavedItem(saved, { type: "noticia", headline }), true);
  assert.equal(hasSavedItem(saved, match), true); // mismo id pase directo o envuelto
  assert.equal(listSavedItems(saved, { type: "partido" }).length, 1);
  assert.deepEqual(parseSavedItems(serializeSavedItems(saved)), saved);
  assert.deepEqual(parseSavedItems("{corrupto"), []);
  saved = toggleSavedItem(saved, { type: "partido", event: match });
  assert.equal(hasSavedItem(saved, "partido:ficticio:20"), false);
  saved = removeSavedItem(saved, { type: "noticia", headline });
  assert.deepEqual(saved, []);
  assert.throws(() => addSavedItem([], { type: "otra-cosa" }), /No se puede guardar/);
});

test("39 · frase del día: banco original, determinista y sin repetir días seguidos", () => {
  assert.ok(SPORT_PHRASES.length >= 60);
  assert.equal(new Set(SPORT_PHRASES).size, SPORT_PHRASES.length);
  assert.deepEqual(dailySportPhrase("2026-12-22"), dailySportPhrase("2026-12-22"));
  let previous = null;
  for (let offset = 0; offset < 120; offset++) {
    const day = new Date(Date.UTC(2026, 0, 1 + offset)).toISOString().slice(0, 10);
    const phrase = dailySportPhrase(day);
    assert.notEqual(phrase.text, previous);
    previous = phrase.text;
  }
  assert.throws(() => dailySportPhrase("no-es-fecha"), /no es válida/);
});

const quizHistory = [
  { day: "2026-12-01", correct: true },
  { day: "2026-12-02", correct: true },
  { day: "2026-12-03", correct: false },
  { day: "2026-12-21", correct: true }
];

test("42 · racha del quiz y calendario de aciertos del mes", () => {
  const result = buildQuizStreakCalendar(quizHistory, { today: "2026-12-22" });
  assert.equal(result.currentStreak, 1);
  assert.equal(result.bestStreak, 2);
  assert.equal(result.accuracyPercent, 75);
  assert.equal(result.calendar.cells.length, 31);
  assert.equal(result.calendar.cells[21].state, "hoy");
  assert.equal(result.calendar.cells[21].result, null);
  assert.equal(result.calendar.cells[2].state, "fallo");
  assert.equal(result.calendar.cells[3].state, "sin-jugar");
  assert.deepEqual(result.calendar.summary, { aciertos: 3, fallos: 1, sinJugar: 18 });
  assert.equal(quizStreaks(
    [...quizHistory, { day: "2026-12-22", correct: false }], { today: "2026-12-22" }
  ).currentStreak, 0);
  const answer = dailyQuiz("2026-12-22").answer;
  const recorded = recordQuizAnswer(quizHistory, { day: "2026-12-22", choice: answer });
  assert.equal(recorded.at(-1).correct, true);
  assert.equal(quizStreaks(recorded, { today: "2026-12-22" }).currentStreak, 2);
  assert.deepEqual(normalizeQuizHistory({ day: "2026-12-22", choice: answer }),
    [{ day: "2026-12-22", correct: true, choice: answer }]);
  assert.equal(quizCalendar([], { month: "2026-02", today: "2026-12-22" }).cells.length, 28);
});

test("41 · clasificación mensual contra ti mismo con mejor mes destacado", () => {
  const { ranking, bestMonth } = monthlyPorraRanking(historyPorra, historyEvents);
  assert.deepEqual(ranking.map(g => [g.rank, g.month, g.points, g.isBestMonth]), [
    [1, "2026-11", 4, true],
    [2, "2026-12", 1, false]
  ]);
  assert.equal(bestMonth.month, "2026-11");
  assert.deepEqual(monthlyPorraRanking({}, []), { ranking: [], bestMonth: null, undatedPlayed: 0 });
});

test("40 · tu temporada: porras, quiz y seguidos en un resumen", () => {
  const summary = buildSeasonSummary({
    porra: historyPorra,
    events: historyEvents,
    quizHistory,
    favorites: [
      { key: "team:1", id: "1", type: "team", name: "Club Ejemplo" },
      { key: "team:2", id: "2", type: "team", name: "club ejemplo" },
      { key: "league:3", id: "3", type: "league", name: "Liga Ficticia" }
    ],
    favoriteCompetitions: ["Copa de Ejemplo", "liga ficticia"],
    today: "2026-12-22"
  });
  assert.deepEqual(
    [summary.porra.played, summary.porra.pending, summary.porra.points, summary.porra.accuracyPercent],
    [4, 1, 5, 75]);
  assert.equal(summary.porra.bestHitStreak, 2);
  assert.deepEqual([summary.quiz.played, summary.quiz.correct], [4, 3]);
  assert.deepEqual(summary.followed.teams, ["Club Ejemplo"]);
  assert.deepEqual(summary.followed.competitions, ["Liga Ficticia", "Copa de Ejemplo"]);
  assert.equal(summary.totals.accuracyPercent, 75);
  assert.deepEqual(summary.bestStreak, { value: 2, source: "porra" });
});

test("46 · visitas a estadios: marcar, listar y contar estadios distintos", () => {
  const match = ev("30", "Club Ejemplo", "Real Muestra", "2026-11-08T20:00:00Z",
    { venue: "Estadio Ejemplo" });
  const other = ev("31", "Club Ejemplo", "Atlético Inventado", "2026-12-05T20:00:00Z",
    { venue: "estadio ejemplo" });
  const away = { stadium: "Pabellón Ficticio", date: "2026-10-03", eventTitle: "Partido de muestra" };
  let visits = addStadiumVisit([], match, "2026-11-09T10:00:00Z");
  visits = addStadiumVisit(visits, match, "2026-11-10T10:00:00Z");
  visits = addStadiumVisit(visits, other);
  visits = addStadiumVisit(visits, away);
  assert.equal(visits.length, 3);
  assert.equal(visits[0].date, "2026-12-05");
  assert.equal(hasStadiumVisit(visits, match), true);
  assert.equal(hasStadiumVisit(visits, { event: match }), true);
  assert.equal(listStadiumVisits(visits, { stadium: "Estadio Ejemplo" }).length, 2);
  const stats = stadiumVisitStats(visits);
  assert.equal(stats.visits, 3);
  assert.equal(stats.distinctStadiums, 2);
  assert.equal(stats.stadiums[0].visits, 2);
  visits = removeStadiumVisit(visits, match);
  assert.equal(visits.length, 2);
  assert.throws(() => addStadiumVisit([], ev("32", "A", "B", "2026-12-27T20:00:00Z")),
    /no facilita el estadio/);
});

test("47 · escudos de seguidos: URL solo si la fuente la trae, inicial si no", () => {
  const favorites = [
    { key: "team:1", id: "1", type: "team", name: "Club Ejemplo",
      logoUrl: "https://example.com/escudo-ejemplo.png" },
    { key: "team:2", id: "2", type: "team", name: "Deportivo Ficticio" },
    { key: "team:3", id: "3", type: "team", name: "Águilas Inventadas",
      logoUrl: "javascript:alert(1)" },
    { key: "team:4", id: "4", type: "team", name: "club ejemplo" },
    { key: "league:5", id: "5", type: "league", name: "Liga Ficticia" }
  ];
  const events = [{
    home: { name: "Deportivo Ficticio", logoUrl: "https://example.com/escudo-ficticio.png" },
    away: { name: "Real Muestra", logoUrl: "https://example.com/otro.png" }
  }];
  const crests = followedTeamCrests(favorites, events);
  assert.equal(crests.length, 3);
  const byName = Object.fromEntries(crests.map(team => [team.name, team]));
  assert.equal(byName["Club Ejemplo"].crestUrl, "https://example.com/escudo-ejemplo.png");
  assert.equal(byName["Club Ejemplo"].source, "favorito");
  assert.equal(byName["Deportivo Ficticio"].source, "evento");
  assert.equal(byName["Águilas Inventadas"].crestUrl, null);
  assert.equal(byName["Águilas Inventadas"].initial, "Á");
  assert.equal(byName["Águilas Inventadas"].hasCrest, false);
});

function sampleState() {
  const match = ev("40", "Club Ejemplo", "Real Muestra", "2026-12-27T20:00:00Z",
    { venue: "Estadio Ejemplo" });
  return {
    favorites: [{ key: "team:1", id: "1", type: "team", name: "Club Ejemplo" }],
    favCompetitions: ["Liga Ficticia"],
    porra: { "ficticio:40": { home: 2, away: 1 } },
    quizHistory,
    savedItems: addSavedItem([], { type: "partido", event: match }, "2026-12-22T10:00:00Z"),
    theme: "dark",
    textSize: "large",
    homeOrder: ["quiz", "favoritos"],
    alertsEnabled: true,
    stadiumVisits: addStadiumVisit([], match, "2026-12-22T10:00:00Z")
  };
}

test("50 · copia de seguridad versionada: exportar e importar sin perder nada", () => {
  const backup = createBackup(sampleState(), "2026-12-22T12:00:00Z");
  assert.equal(backup.app, BACKUP_APP);
  assert.equal(backup.format, BACKUP_FORMAT);
  assert.equal(backup.version, BACKUP_VERSION);
  assert.equal(backup.exportedAt, "2026-12-22T12:00:00.000Z");
  assert.deepEqual(Object.keys(backup.data), [
    "favorites", "favoriteCompetitions", "porra", "quizHistory",
    "savedItems", "settings", "stadiumVisits"
  ]);
  assert.deepEqual(backup.data.settings.homeOrder,
    ["quiz", "favoritos", "gratis", "destacados", "noticias"]);
  const parsed = parseBackup(serializeBackup(sampleState(), "2026-12-22T12:00:00Z"));
  assert.deepEqual(parsed, backup);
  const data = importBackup(JSON.stringify(backup));
  assert.deepEqual(data.porra, { "ficticio:40": { home: 2, away: 1 } });
  assert.equal(data.savedItems[0].type, "partido");
  assert.equal(data.stadiumVisits[0].stadium, "Estadio Ejemplo");
  assert.equal(data.quizHistory.length, 4);
});

test("50 · importación inválida: se rechaza entera con error claro en español", () => {
  const backup = createBackup(sampleState(), "2026-12-22T12:00:00Z");
  const cases = [
    ["{esto no es json", /no es un JSON válido/],
    [JSON.stringify({ app: "Otra App", datos: [] }), /estructura|no es una copia/],
    [{ ...backup, app: "Otra App" }, /no es una copia de seguridad de Mi-TV/],
    [{ ...backup, version: 2 }, /versión 2 no es compatible/],
    [{ ...backup, exportedAt: "ayer" }, /fecha de exportación/],
    [{ ...backup, extra: true }, /estructura/],
    [{ ...backup, data: { ...backup.data, porra: { "ficticio:40": { home: -1, away: 0 } } } },
      /marcador no válido/],
    [{ ...backup, data: { ...backup.data, settings: { theme: "azul" } } }, /tema/],
    [{ ...backup, data: { ...backup.data,
      savedItems: [...backup.data.savedItems, ...backup.data.savedItems] } }, /guardados duplicados/],
    [{ ...backup, data: { ...backup.data,
      quizHistory: [...backup.data.quizHistory, backup.data.quizHistory[0]] } }, /duplicadas/]
  ];
  const missing = structuredClone(backup);
  delete missing.data.porra;
  cases.push([missing, /faltan secciones/]);
  for (const [input, pattern] of cases) {
    assert.throws(() => parseBackup(input),
      error => /Copia de seguridad no válida/.test(error.message) && pattern.test(error.message));
    assert.throws(() => importBackup(input), /Copia de seguridad no válida/);
  }
  assert.throws(() => createBackup({ porra: { x: { home: "muchos", away: 0 } } }),
    /Copia de seguridad no válida/);
});
