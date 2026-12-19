import test from "node:test";
import assert from "node:assert/strict";
import {
  ESPN_STATS_COMPETITIONS,
  clearEspnStatsCache,
  fetchEspnLeaders,
  fetchEspnStandings,
  parseEspnLeaders,
  parseEspnStandings
} from "../src/features/stats/espn-stats.js";

// Fixtures recortados de respuestas reales de ESPN capturadas el
// 2026-12-19 (datos deportivos públicos, sin datos personales):
//  - GET /apis/v2/sports/soccer/esp.1/standings (filas 1, 2 y 20 de 20)
//  - GET /apis/site/v2/sports/soccer/esp.1/statistics (top 3 de cada tabla)
// Solo se conservan los campos que usa el parser.
const stat = (name, value, displayValue = String(value)) => ({ name, value, displayValue });
const STANDINGS_FIXTURE = {
  name: "Spanish LALIGA",
  season: { year: 2026, displayName: "2026-27 Spanish LALIGA" },
  children: [{
    name: "2026-27 LALIGA",
    standings: { entries: [
      {
        team: { id: "83", displayName: "Barcelona", abbreviation: "BAR",
          logos: [{ href: "https://a.espncdn.com/i/teamlogos/soccer/500/83.png" }] },
        note: { color: "#81D6AC", description: "Champions League", rank: 1 },
        stats: [stat("gamesPlayed", 17), stat("wins", 16), stat("ties", 0), stat("losses", 1),
          stat("pointsFor", 68), stat("pointsAgainst", 18), stat("pointDifferential", 50, "+50"),
          stat("points", 48), stat("rank", 1)]
      },
      {
        team: { id: "86", displayName: "Real Madrid", abbreviation: "RMA",
          logos: [{ href: "https://a.espncdn.com/i/teamlogos/soccer/500/86.png" }] },
        note: { color: "#81D6AC", description: "Champions League", rank: 2 },
        stats: [stat("gamesPlayed", 17), stat("wins", 13), stat("ties", 1), stat("losses", 3),
          stat("pointsFor", 44), stat("pointsAgainst", 14), stat("pointDifferential", 30, "+30"),
          stat("points", 40), stat("rank", 2)]
      },
      {
        team: { id: "99", displayName: "Málaga", abbreviation: "MCF",
          logos: [{ href: "https://a.espncdn.com/i/teamlogos/soccer/500/99.png" }] },
        note: { color: "#FF7F84", description: "Relegation", rank: 20 },
        stats: [stat("gamesPlayed", 16), stat("wins", 0), stat("ties", 5), stat("losses", 11),
          stat("pointsFor", 13), stat("pointsAgainst", 40), stat("pointDifferential", -27),
          stat("points", 5), stat("rank", 20)]
      }
    ] }
  }]
};

const leader = (player, team, value) => ({
  value,
  displayValue: `Matches: 16, Goals: ${value}`,
  athlete: { displayName: player, team: { displayName: team } }
});
const LEADERS_FIXTURE = {
  season: { year: 2026, displayName: "2026-27 Spanish LALIGA" },
  stats: [
    { name: "goalsLeaders", displayName: "Goals", abbreviation: "G", leaders: [
      leader("Raphinha", "Barcelona", 22),
      leader("Kylian Mbappé", "Real Madrid", 15),
      leader("Yassir Zabiri", "Racing Santander", 13)
    ] },
    { name: "assistsLeaders", displayName: "Assists", abbreviation: "A", leaders: [
      leader("Lamine Yamal", "Barcelona", 11),
      leader("Arda Güler", "Real Madrid", 7),
      leader("Javi Hernandez", "Espanyol", 7)
    ] }
  ]
};

const okJson = body => async () => ({ ok: true, status: 200, json: async () => body });

test("parseo standings: filas normalizadas con zona, sin inventar campos", () => {
  const { season, groups, rows } = parseEspnStandings(STANDINGS_FIXTURE);
  assert.equal(season, "2026-27 Spanish LALIGA");
  assert.equal(groups.length, 1);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    position: 1,
    team: { id: "83", name: "Barcelona", shortName: "BAR",
      logoUrl: "https://a.espncdn.com/i/teamlogos/soccer/500/83.png" },
    group: "2026-27 LALIGA",
    played: 17, won: 16, drawn: 0, lost: 1,
    gf: 68, ga: 18, gd: 50, points: 48,
    zone: "Champions League", zoneColor: "#81D6AC"
  });
  assert.equal(rows[2].team.name, "Málaga");
  assert.equal(rows[2].position, 20);
  assert.equal(rows[2].zone, "Relegation");
  assert.equal(rows[2].gd, -27);
});

test("parseo standings sin tabla (Copa del Rey real: 200 sin children) da vacío", () => {
  const copa = { name: "Spanish Copa del Rey", season: { displayName: "2026-27 Spanish Copa del Rey" }, seasons: [] };
  const parsed = parseEspnStandings(copa);
  assert.deepEqual(parsed.rows, []);
  assert.deepEqual(parsed.groups, []);
  assert.equal(parsed.season, "2026-27 Spanish Copa del Rey");
  assert.deepEqual(parseEspnStandings(null).rows, []);
});

test("parseo leaders real: goleadores y asistencias; porterías a cero vacías (no publicadas)", () => {
  const parsed = parseEspnLeaders(LEADERS_FIXTURE);
  assert.equal(parsed.season, "2026-27 Spanish LALIGA");
  assert.deepEqual(parsed.goals[0], { position: 1, player: "Raphinha", team: "Barcelona", value: 22 });
  assert.equal(parsed.goals.length, 3);
  assert.deepEqual(parsed.assists[0], { position: 1, player: "Lamine Yamal", team: "Barcelona", value: 11 });
  // ESPN no publica cleanSheets en ninguna competición verificada: vacío,
  // nunca rellenado con paradas ni deducido de marcadores.
  assert.deepEqual(parsed.cleanSheets, []);
});

test("parseo leaders excluye categorías tramposas y acepta cleanSheets si algún día viene", () => {
  // Categorías sintéticas con los nombres reales del endpoint core de ESPN
  // (saves, yellowCards…) más las tramposas clásicas de Mi Todo.
  const json = { stats: [
    { name: "ownGoals", displayName: "Own Goals", leaders: [leader("Tramposo Uno", "X", 9)] },
    { name: "goalsAgainst", displayName: "Goals Against", leaders: [leader("Tramposo Dos", "X", 40)] },
    { name: "saves", displayName: "Saves", leaders: [leader("Portero Paradas", "X", 80)] },
    { name: "yellowCards", displayName: "Yellow Cards", leaders: [leader("Tramposo Tres", "X", 12)] },
    { name: "goalsPerGame", displayName: "Goals Per Game", leaders: [leader("Tramposo Cuatro", "X", 2)] },
    { name: "goals", displayName: "Goals", leaders: [leader("Duplicado Core", "X", 99)] },
    { name: "goalsLeaders", displayName: "Goals", leaders: [leader("Goleador Real", "Y", 10)] },
    { name: "cleanSheets", displayName: "Clean Sheets", abbreviation: "CS", leaders: [leader("Portero Real", "Y", 8)] }
  ] };
  const parsed = parseEspnLeaders(json);
  // Gana goalsLeaders (la tabla de /statistics) sobre el duplicado `goals`.
  assert.deepEqual(parsed.goals, [{ position: 1, player: "Goleador Real", team: "Y", value: 10 }]);
  assert.deepEqual(parsed.cleanSheets, [{ position: 1, player: "Portero Real", team: "Y", value: 8 }]);
  assert.deepEqual(parsed.assists, []);
});

test("fetch standings ok + caché en memoria (segunda llamada no repite red)", async () => {
  clearEspnStatsCache();
  let calls = 0;
  const fetchImpl = async url => {
    calls += 1;
    assert.match(String(url), /apis\/v2\/sports\/soccer\/esp\.1\/standings$/);
    return { ok: true, status: 200, json: async () => STANDINGS_FIXTURE };
  };
  const first = await fetchEspnStandings("esp.1", { fetchImpl });
  assert.equal(first.status, "ok");
  assert.equal(first.fromCache, false);
  assert.equal(first.rows.length, 3);
  const second = await fetchEspnStandings("esp.1", { fetchImpl });
  assert.equal(second.status, "ok");
  assert.equal(second.fromCache, true);
  assert.equal(calls, 1);
  const forced = await fetchEspnStandings("esp.1", { fetchImpl, force: true });
  assert.equal(forced.fromCache, false);
  assert.equal(calls, 2);
});

test("competición sin datos: Copa del Rey standings es no-data, no error", async () => {
  clearEspnStatsCache();
  const result = await fetchEspnStandings("esp.copa_del_rey", {
    fetchImpl: okJson({ name: "Spanish Copa del Rey", season: { displayName: "2026-27 Spanish Copa del Rey" }, seasons: [] })
  });
  assert.equal(result.status, "no-data");
  assert.deepEqual(result.rows, []);
  assert.match(result.message, /no ha devuelto clasificación de Copa del Rey/);
  assert.match(result.message, /eliminatorias/);
});

test("ACB declarada sin cobertura: no-data sin consultar ningún endpoint", async () => {
  clearEspnStatsCache();
  let calls = 0;
  const fetchImpl = async () => { calls += 1; throw new Error("no debería llamarse"); };
  const standings = await fetchEspnStandings("acb", { fetchImpl });
  const leaders = await fetchEspnLeaders("acb", { fetchImpl });
  assert.equal(calls, 0);
  assert.equal(standings.status, "no-data");
  assert.match(standings.message, /ESPN no ofrece la Liga ACB/);
  assert.equal(leaders.status, "no-data");
});

test("fetch leaders ok declara que ESPN no publica porterías a cero", async () => {
  clearEspnStatsCache();
  const result = await fetchEspnLeaders("esp.1", {
    fetchImpl: async url => {
      assert.match(String(url), /apis\/site\/v2\/sports\/soccer\/esp\.1\/statistics$/);
      return { ok: true, status: 200, json: async () => LEADERS_FIXTURE };
    }
  });
  assert.equal(result.status, "ok");
  assert.deepEqual(result.returned, { goals: true, assists: true, cleanSheets: false });
  assert.deepEqual(result.cleanSheets, []);
  assert.match(result.message, /no publica porterías a cero/);
});

test("error de red simulado: status error en español y no se cachea", async () => {
  clearEspnStatsCache();
  let calls = 0;
  const failing = async () => { calls += 1; throw new TypeError("fetch failed"); };
  const first = await fetchEspnStandings("eng.1", { fetchImpl: failing });
  assert.equal(first.status, "error");
  assert.deepEqual(first.rows, []);
  assert.match(first.message, /No se pudo conectar con ESPN/);
  assert.match(first.message, /Premier League/);
  const second = await fetchEspnStandings("eng.1", { fetchImpl: failing });
  assert.equal(second.status, "error");
  assert.equal(calls, 2); // el error no quedó cacheado: reintenta de verdad
});

test("error HTTP y timeout se distinguen del sin-datos, en español", async () => {
  clearEspnStatsCache();
  const http = await fetchEspnLeaders("ita.1", {
    fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) })
  });
  assert.equal(http.status, "error");
  assert.match(http.message, /HTTP 500/);

  const hanging = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const timeout = await fetchEspnStandings("ger.1", { fetchImpl: hanging, timeoutMs: 20 });
  assert.equal(timeout.status, "error");
  assert.match(timeout.message, /tardó más de/);
});

test("competición desconocida: error estructurado sin red", async () => {
  clearEspnStatsCache();
  const result = await fetchEspnStandings("xx.9", {
    fetchImpl: async () => { throw new Error("no debería llamarse"); }
  });
  assert.equal(result.status, "error");
  assert.match(result.message, /no soportada/);
});

test("cobertura declarada coincide con la validación en vivo 2026-12-19", () => {
  const byCode = Object.fromEntries(ESPN_STATS_COMPETITIONS.map(item => [item.code, item.coverage]));
  for (const code of ["esp.1", "esp.2", "eng.1", "uefa.champions", "uefa.europa",
    "uefa.europa.conf", "ita.1", "ger.1", "fra.1"]) {
    assert.deepEqual(byCode[code], { standings: true, goals: true, assists: true, cleanSheets: false }, code);
  }
  assert.deepEqual(byCode["esp.copa_del_rey"],
    { standings: false, goals: true, assists: true, cleanSheets: false });
  assert.deepEqual(byCode.acb,
    { standings: false, goals: false, assists: false, cleanSheets: false });
});
