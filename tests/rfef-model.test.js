import test from "node:test";
import assert from "node:assert/strict";
import {
  RFEF_VERIFIED_AT,
  RFEF_COMPETITION,
  RFEF_ESPN_COVERAGE,
  RFEF_THESPORTSDB_LEAGUES,
  RFEF_THESPORTSDB_DAY_LEAGUES,
  RFEF_STATS_ENTRIES,
  RFEF_COVERAGE,
  RFEF_COVERAGE_NOTICE,
  RFEF_OFFICIAL_LINKS,
  RFEF_WATCH_RULE,
  rfefWatchOptions,
  isPrimeraFederacionCompetition,
  rfefGroupOf
} from "../src/features/extras/rfef-model.js";

const ACCESS_TYPES = new Set(["gratis", "pago", "resumen", "diferido", "comprobar"]);
const SPAIN_ACCESS = new Set(["si", "comprobar", "no"]);
const REGISTRATION = new Set(["si", "no", "comprobar"]);

test("ESPN no publica la Primera Federación: esp.3 verificado sin cobertura", () => {
  assert.equal(RFEF_ESPN_COVERAGE.verified, false);
  assert.equal(RFEF_ESPN_COVERAGE.code, null);
  assert.equal(RFEF_ESPN_COVERAGE.attemptedCode, "esp.3");
  assert.equal(RFEF_ESPN_COVERAGE.checkedAt, RFEF_VERIFIED_AT);
  assert.match(RFEF_ESPN_COVERAGE.evidence, /HTTP 400/);
  // Nada que añadir a espn.js ni a espn-stats.js.
  assert.equal(RFEF_ESPN_COVERAGE.competition, null);
  assert.equal(RFEF_ESPN_COVERAGE.statsEntry, null);
  assert.equal(RFEF_COVERAGE.espn, false);
});

test("TheSportsDB: dos ligas verificadas, una por grupo, temporada 2026-2027", () => {
  assert.equal(RFEF_COMPETITION.name, "Primera Federación");
  assert.equal(RFEF_THESPORTSDB_LEAGUES.length, 2);
  assert.deepEqual(RFEF_THESPORTSDB_LEAGUES.map(league => league.id), [5086, 5088]);
  assert.deepEqual(RFEF_THESPORTSDB_LEAGUES.map(league => league.group), [1, 2]);
  for (const league of RFEF_THESPORTSDB_LEAGUES) {
    assert.equal(league.sport, "football");
    assert.equal(league.country, "España");
    assert.equal(league.season, "2026-2027");
    assert.match(league.sourceName, /^Spanish Primera Federación Group [12]$/);
    assert.ok(league.url.startsWith("https://www.thesportsdb.com/league/"));
  }
});

test("entradas DAY_LEAGUES con la forma de thesportsdb.js", () => {
  assert.deepEqual(RFEF_THESPORTSDB_DAY_LEAGUES, [
    { id: 5086, name: "Primera Federación · Grupo 1", sport: "football", days: 12 },
    { id: 5088, name: "Primera Federación · Grupo 2", sport: "football", days: 12 }
  ]);
});

test("cobertura parcial declarada: agenda/resultados con tope y tabla top 5", () => {
  assert.equal(RFEF_COVERAGE.level, "parcial");
  assert.equal(RFEF_COVERAGE.agenda, "parcial");
  assert.equal(RFEF_COVERAGE.results, "parcial");
  assert.equal(RFEF_COVERAGE.standings, "parcial-top-5");
  assert.equal(RFEF_COVERAGE.scorers, false);
  assert.equal(RFEF_COVERAGE.caps.eventsPerDayPerGroup, 3);
  assert.equal(RFEF_COVERAGE.caps.standingsRowsPerGroup, 5);
  assert.match(RFEF_COVERAGE_NOTICE, /cobertura parcial/);
  assert.match(RFEF_COVERAGE_NOTICE, /3 partidos por día y grupo/);
  assert.match(RFEF_COVERAGE_NOTICE, /5 primeras posiciones/);
  assert.match(RFEF_COVERAGE_NOTICE, /ESPN no publica/);
});

test("entradas de clasificación vía TheSportsDB, nunca ESPN, sin goleadores", () => {
  assert.equal(RFEF_STATS_ENTRIES.length, 2);
  for (const entry of RFEF_STATS_ENTRIES) {
    assert.equal(entry.provider, "thesportsdb");
    assert.equal(entry.code, null);
    assert.equal(entry.coverage.standings, true);
    assert.equal(entry.coverage.goals, false);
    assert.equal(entry.coverage.assists, false);
    assert.equal(entry.standingsRows, 5);
    assert.match(entry.coverageNote, /solo las 5 primeras posiciones/);
  }
  assert.deepEqual(RFEF_STATS_ENTRIES.map(entry => entry.id), ["5086", "5088"]);
});

test("enlaces oficiales RFEF verificados y https", () => {
  assert.ok(RFEF_OFFICIAL_LINKS.length >= 1);
  for (const link of RFEF_OFFICIAL_LINKS) {
    assert.equal(typeof link.label, "string");
    assert.ok(link.url.startsWith("https://"), link.url);
  }
  assert.equal(RFEF_OFFICIAL_LINKS[0].label, "Página oficial RFEF");
  assert.match(RFEF_OFFICIAL_LINKS[0].url, /rfef\.es\/.*primera-federacion/);
  assert.deepEqual(RFEF_OFFICIAL_LINKS.slice(1).map(link => link.label), [
    "Clasificación completa Grupo 1",
    "Clasificación completa Grupo 2"
  ]);
  assert.match(RFEF_OFFICIAL_LINKS[1].url, /grupo-1\/clasificacion$/);
  assert.match(RFEF_OFFICIAL_LINKS[2].url, /grupo-2\/clasificacion$/);
});

test("dónde verlo: todo de pago o a comprobar, ningún gratis prometido", () => {
  const { options, note } = rfefWatchOptions();
  assert.ok(options.length >= 4);
  // Ningún partido concreto se marca gratis en España.
  assert.equal(options.some(item => item.accessType === "gratis"), false);

  const footballClub = options.find(item => item.id === "primera-federacion-footballclub");
  assert.equal(footballClub.accessType, "pago");
  assert.equal(footballClub.spainAccess, "si");
  assert.equal(footballClub.url, "https://footballclub.pro/");
  assert.match(footballClub.note, /20 por jornada/);

  const fanplay = options.find(item => item.id === "primera-federacion-fanplay-tv");
  assert.equal(fanplay.accessType, "pago");
  assert.equal(fanplay.spainAccess, "si");
  assert.equal(fanplay.url, "https://www.fanplaytves.com/primera-federacion.html");

  // Canal lineal con 10 destacados: para un partido concreto, comprobar.
  for (const id of ["primera-federacion-dazn", "primera-federacion-movistar"]) {
    const item = options.find(option => option.id === id);
    assert.equal(item.accessType, "comprobar", id);
    assert.equal(item.spainAccess, "comprobar", id);
    assert.match(item.note, /10 partidos destacados/);
  }

  // Autonómicas: gratis solo el partido elegido en su territorio.
  const autonomicas = options.find(item => item.id === "primera-federacion-autonomicas");
  assert.equal(autonomicas.accessType, "comprobar");
  assert.equal(autonomicas.url, null);
  assert.match(autonomicas.note, /Aragón TV/);
  assert.match(autonomicas.note, /Canal Sur/);

  assert.match(note, /No consta una vía gratuita/);
  assert.match(note, /FEF TV y LaLiga\+ ya no emiten/);
});

test("regla de dónde verlo con la estructura de watch-options.js", () => {
  assert.equal(RFEF_WATCH_RULE.id, "primera-federacion");
  assert.ok(RFEF_WATCH_RULE.patterns.includes("primera federacion"));
  assert.ok(RFEF_WATCH_RULE.excludePatterns.includes("iberdrola"));
  const ids = new Set();
  for (const item of RFEF_WATCH_RULE.options) {
    assert.ok(!ids.has(item.id), `id duplicado: ${item.id}`);
    ids.add(item.id);
    assert.ok(ACCESS_TYPES.has(item.accessType), item.accessType);
    assert.ok(SPAIN_ACCESS.has(item.spainAccess), item.spainAccess);
    assert.ok(REGISTRATION.has(item.registration), item.registration);
    assert.ok(item.url === null || item.url.startsWith("https://"), item.url);
    assert.equal(item.verifiedAt, RFEF_VERIFIED_AT);
    assert.equal(item.sourceType, "oficial");
    assert.equal(typeof item.recommended, "boolean");
    assert.ok(item.note.length > 0);
    if (item.spainAccess === "no") {
      assert.equal(item.url, null);
      assert.equal(item.recommended, false);
    }
  }
});

test("rfefWatchOptions es pura: devuelve copias", () => {
  const first = rfefWatchOptions();
  first.options[0].service = "Modificado";
  assert.notEqual(rfefWatchOptions().options[0].service, "Modificado");
  assert.notEqual(RFEF_WATCH_RULE.options[0].service, "Modificado");
});

test("reconocimiento de la competición y de su grupo, sin falsos positivos", () => {
  assert.equal(isPrimeraFederacionCompetition("Primera Federación"), true);
  assert.equal(isPrimeraFederacionCompetition("Primera Federación · Grupo 1"), true);
  assert.equal(isPrimeraFederacionCompetition("Spanish Primera Federación Group 2"), true);
  assert.equal(isPrimeraFederacionCompetition("Primera RFEF"), true);
  assert.equal(isPrimeraFederacionCompetition("1ª RFEF"), true);
  assert.equal(isPrimeraFederacionCompetition({ competition: "Primera Federación · Grupo 2" }), true);

  assert.equal(isPrimeraFederacionCompetition("Primera Federación Iberdrola"), false);
  assert.equal(isPrimeraFederacionCompetition("Segunda Federación"), false);
  assert.equal(isPrimeraFederacionCompetition("LaLiga"), false);
  assert.equal(isPrimeraFederacionCompetition("Primera División"), false);
  assert.equal(isPrimeraFederacionCompetition(""), false);
  assert.equal(isPrimeraFederacionCompetition(null), false);

  assert.equal(rfefGroupOf("Primera Federación · Grupo 1"), 1);
  assert.equal(rfefGroupOf("Spanish Primera Federación Group 2"), 2);
  assert.equal(rfefGroupOf("Primera Federación"), null);
  assert.equal(rfefGroupOf("LaLiga"), null);
});
