import test from "node:test";
import assert from "node:assert/strict";
import {
  nextMatchPerFavorite, teamCalendar, headToHead, freeMatchesThisWeek,
  dailyQuiz, QUIZ_QUESTIONS, settlePrediction, porraStats,
  toggleFavoriteCompetition, normalizeHomeOrder, moveHomeBlock
} from "../src/features/extras/extras-model.js";

const ev = (home, away, startTime, extra = {}) => ({
  home: { name: home }, away: { name: away }, startTime, status: "scheduled", ...extra
});

test("próximo partido por favorito y calendario de equipo", () => {
  const events = [
    ev("Málaga CF", "Rayo", "2026-12-20T13:00:00Z"),
    ev("Betis", "Málaga CF", "2026-12-27T20:00:00Z"),
    ev("Málaga CF", "Cádiz", "2026-12-13T20:00:00Z", { status: "finished", score: { home: 1, away: 0 } })
  ];
  const favs = [{ type: "team", name: "Málaga CF" }, { type: "team", name: "Unicaja" }];
  const next = nextMatchPerFavorite(events, favs, Date.parse("2026-12-19T12:00:00Z"));
  assert.equal(next[0].event.away.name, "Rayo");
  assert.equal(next[1].event, null);
  assert.equal(teamCalendar(events, "malaga cf").length, 3);
});

test("enfrentamientos previos solo con resultado final", () => {
  const current = ev("A", "B", "2026-12-27T20:00:00Z");
  const events = [current,
    ev("B", "A", "2026-08-01T20:00:00Z", { status: "finished", score: { home: 2, away: 1 } }),
    ev("A", "C", "2026-08-02T20:00:00Z", { status: "finished", score: { home: 0, away: 0 } })];
  assert.equal(headToHead(events, current).length, 1);
});

test("gratis de la semana solo confirmado en España", () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  const events = [ev("A", "B", "2026-12-24T20:00:00Z"), ev("C", "D", "2026-12-25T20:00:00Z")];
  const options = e => e.home.name === "A"
    ? [{ accessType: "gratis", spainAccess: "si", recommended: true }]
    : [{ accessType: "gratis", spainAccess: "comprobar", recommended: true }];
  assert.deepEqual(freeMatchesThisWeek(events, options, now).map(e => e.home.name), ["A"]);
});

test("quiz diario determinista y banco válido", () => {
  assert.equal(dailyQuiz("2026-12-22").index, dailyQuiz("2026-12-22").index);
  assert.ok(QUIZ_QUESTIONS.length >= 28);
  for (const q of QUIZ_QUESTIONS) {
    assert.equal(q.options.length, 4);
    assert.ok(q.answer >= 0 && q.answer < 4);
  }
});

test("porra: exacto, signo, fallo y pendiente sin inventar", () => {
  const finished = ev("A", "B", "2026-12-20T20:00:00Z", { status: "finished", score: { home: 2, away: 1 } });
  assert.equal(settlePrediction({ home: 2, away: 1 }, finished).state, "exacto");
  assert.equal(settlePrediction({ home: 1, away: 0 }, finished).state, "signo");
  assert.equal(settlePrediction({ home: 0, away: 2 }, finished).state, "fallo");
  assert.equal(settlePrediction({ home: 2, away: 1 }, ev("A", "B", "2026-12-27T20:00:00Z")).state, "pendiente");
  const stats = porraStats({ k1: { home: 2, away: 1 }, k2: { home: 0, away: 0 } }, { k1: finished });
  assert.equal(stats.points, 3);
  assert.equal(stats.pending, 1);
});

test("competiciones favoritas y orden de Inicio", () => {
  assert.deepEqual(toggleFavoriteCompetition([], "LaLiga"), ["LaLiga"]);
  assert.deepEqual(toggleFavoriteCompetition(["LaLiga"], "laliga"), []);
  assert.deepEqual(normalizeHomeOrder(["quiz", "quiz", "x"]),
    ["quiz", "favoritos", "gratis", "destacados", "noticias"]);
  assert.equal(moveHomeBlock([], "noticias", -1)[3], "noticias");
  assert.deepEqual(moveHomeBlock([], "favoritos", -1), normalizeHomeOrder([]));
});
