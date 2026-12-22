import test from "node:test";
import assert from "node:assert/strict";
import {
  lineupsAndSubstitutions, teamStreak, teamFormAndSplits,
  standingsZone, standingsZoneLegend, leadersForTeam, groupLeadersByTeam,
  unavailablePlayers, matchReferee, teamSeasonStats, compareTeams,
  matchStakes, filterMatchesWithStakes, matchStatistics
} from "../src/features/extras/match-insights.js";

// Datos ficticios con las formas reales del repo: evento normalizado
// (domain/sports.js), fila de clasificación y líderes (espn-stats.js) y
// detalle tipo ESPN summary (rosters/boxscore/gameInfo/keyEvents).
const ev = (home, away, startTime, extra = {}) => ({
  id: `${home}-${away}-${startTime}`,
  sport: "football", competition: "LaLiga",
  home: { name: home }, away: { name: away },
  startTime, status: "scheduled", score: null, ...extra
});
const finished = (home, away, day, homeGoals, awayGoals) =>
  ev(home, away, `2026-12-${day}T20:00:00Z`, { status: "finished", score: { home: homeGoals, away: awayGoals } });

const row = (position, name, extra = {}) => ({
  position,
  team: { id: String(position), name, shortName: null, logoUrl: null },
  group: null, played: 16, won: 8, drawn: 4, lost: 4,
  gf: 25, ga: 18, gd: 7, points: 28, zone: null, zoneColor: null, ...extra
});
const table20 = names => names.map((name, index) => row(index + 1, name));

test("2 · alineaciones y cambios desde evento normalizado; sin datos, null", () => {
  const event = ev("Equipo A", "Equipo B", "2026-12-20T20:00:00Z", {
    lineups: {
      home: [{ name: "Portero A", number: 1, position: "POR", starter: true }],
      away: [{ name: "Delantero B", number: 9, position: "DEL", starter: true }]
    },
    incidents: [
      { type: "goal", minute: 10, team: "Equipo A", player: "Portero A", detail: null },
      { type: "substitution", minute: 63, team: "Equipo A", player: "Suplente A", detail: "Entra por Portero A" }
    ]
  });
  const result = lineupsAndSubstitutions(event);
  assert.equal(result.lineups.home[0].name, "Portero A");
  assert.equal(result.substitutions.length, 1);
  assert.equal(result.substitutions[0].minute, 63);
  assert.equal(lineupsAndSubstitutions(ev("A", "B", "2026-12-20T20:00:00Z")), null);
  assert.equal(lineupsAndSubstitutions(null), null);
  assert.equal(lineupsAndSubstitutions({ lineups: { home: [], away: [] }, incidents: [] }), null);
});

test("2 · alineaciones y cambios desde detalle ESPN (rosters/keyEvents)", () => {
  const detail = {
    header: { competitions: [{ competitors: [
      { homeAway: "home", team: { id: "1", displayName: "Equipo A" } },
      { homeAway: "away", team: { id: "2", displayName: "Equipo B" } }
    ] }] },
    rosters: [
      { team: { id: "1", displayName: "Equipo A" }, roster: [
        { athlete: { displayName: "Titular A" }, jersey: "4", position: { abbreviation: "DEF" }, starter: true },
        { athlete: { displayName: "Suplente A" }, jersey: "12", starter: false, subbedIn: true }
      ] },
      { homeAway: "away", team: { id: "2", displayName: "Equipo B" }, roster: [
        { athlete: { displayName: "Titular B" }, jersey: "9", starter: true }
      ] }
    ],
    keyEvents: [{
      type: { text: "Substitution" }, clock: { value: 3780, displayValue: "63'" },
      team: { displayName: "Equipo A" },
      participants: [{ athlete: { displayName: "Suplente A" } }, { athlete: { displayName: "Titular A" } }]
    }]
  };
  const result = lineupsAndSubstitutions(detail);
  assert.equal(result.lineups.home.length, 2);
  assert.equal(result.lineups.home[0].number, 4);
  assert.equal(result.lineups.away[0].name, "Titular B");
  // Un solo cambio: el subbedIn del roster no duplica el de keyEvents, y el
  // orden de participants no se interpreta como entra/sale.
  assert.equal(result.substitutions.length, 1);
  assert.equal(result.substitutions[0].minute, 63);
  assert.deepEqual(result.substitutions[0].players, ["Suplente A", "Titular A"]);
  assert.equal(result.substitutions[0].playerIn, null);
});

test("3 · racha últimos 5 solo con resultados reales de la ventana", () => {
  const events = [
    finished("Equipo A", "Rival 1", "01", 2, 0),   // V
    finished("Rival 2", "Equipo A", "03", 1, 1),   // E
    finished("Equipo A", "Rival 3", "05", 0, 1),   // D
    finished("Rival 4", "Equipo A", "07", 0, 3),   // V
    finished("Equipo A", "Rival 5", "09", 2, 1),   // V
    finished("Equipo A", "Rival 6", "11", 1, 0),   // V (la más reciente)
    ev("Equipo A", "Rival 7", "2026-12-20T20:00:00Z"), // programado: no cuenta
    ev("Equipo A", "Rival 8", "2026-12-13T20:00:00Z", { status: "finished", score: null }) // sin marcador: no cuenta
  ];
  const streak = teamStreak(events, "equipo a");
  assert.equal(streak.form, "EDVVV");
  assert.equal(streak.results.length, 5);
  assert.equal(streak.playedInWindow, 6);
  assert.equal(streak.complete, true);
  assert.equal(streak.results[4].opponent, "Rival 6");

  const empty = teamStreak(events, "Equipo Sin Datos");
  assert.equal(empty.form, "");
  assert.deepEqual(empty.results, []);
  assert.equal(empty.complete, false);
  assert.equal(teamStreak(null, "Equipo A").form, "");
});

test("4 · forma reciente y parciales casa/fuera", () => {
  const events = [
    finished("Equipo A", "Rival 1", "01", 2, 0),
    finished("Rival 2", "Equipo A", "03", 1, 1),
    finished("Equipo A", "Rival 3", "05", 0, 1),
    finished("Rival 4", "Equipo A", "07", 0, 3)
  ];
  const form = teamFormAndSplits(events, "Equipo A");
  assert.equal(form.recent.form, "VEDV");
  assert.equal(form.recent.points, 7);
  assert.deepEqual(
    { played: form.home.played, won: form.home.won, lost: form.home.lost, gf: form.home.goalsFor },
    { played: 2, won: 1, lost: 1, gf: 2 }
  );
  assert.equal(form.away.points, 4);
  assert.equal(form.away.pointsPerGame, 2);

  const empty = teamFormAndSplits([], "Equipo A");
  assert.equal(empty.home.played, 0);
  assert.equal(empty.home.pointsPerGame, null);
  assert.equal(empty.recent.form, "");
});

test("5 · zonas de clasificación: fuente manda, regla orientativa si no", () => {
  const withNote = standingsZone(row(9, "Equipo A", { zone: "Relegation" }),
    { competition: "LaLiga", totalTeams: 20 });
  assert.equal(withNote.zone, "relegation");
  assert.equal(withNote.source, "fuente");
  assert.equal(withNote.orientative, false);

  const champions = standingsZone(2, { competition: "LaLiga", totalTeams: 20 });
  assert.deepEqual(
    { zone: champions.zone, color: champions.color, orientative: champions.orientative },
    { zone: "champions", color: "azul", orientative: true }
  );
  assert.equal(standingsZone(5, { competition: "esp.1", totalTeams: 20 }).zone, "europa");
  assert.equal(standingsZone(6, { competition: "Premier League", totalTeams: 20 }).zone, "conference");
  assert.equal(standingsZone(19, { competition: "Serie A", totalTeams: 20 }).zone, "relegation");
  assert.equal(standingsZone(10, { competition: "LaLiga", totalTeams: 20 }).zone, null);
  assert.equal(standingsZone(10, { competition: "LaLiga", totalTeams: 20 }).color, "neutro");
  // Segunda: ascenso y playoff de ascenso.
  assert.equal(standingsZone(1, { competition: "LaLiga Hypermotion", totalTeams: 22 }).zone, "promotion");
  assert.equal(standingsZone(4, { competition: "esp.2", totalTeams: 22 }).zone, "promotion-playoff");
  assert.equal(standingsZone(21, { competition: "esp.2", totalTeams: 22 }).zone, "relegation");
  // Fase liga UEFA.
  assert.equal(standingsZone(8, { competition: "UEFA Champions League", totalTeams: 36 }).zone, "knockout");
  assert.equal(standingsZone(20, { competition: "uefa.europa", totalTeams: 36 }).zone, "knockout-playoff");
  assert.equal(standingsZone(30, { competition: "uefa.europa.conf", totalTeams: 36 }).zone, "eliminated");
  // Desconocido: no se adivina.
  assert.equal(standingsZone(2, { competition: "Liga Inventada", totalTeams: 20 }), null);
  assert.equal(standingsZone(2, { competition: "LaLiga" }), null);
  assert.equal(standingsZone(null, { competition: "LaLiga", totalTeams: 20 }), null);
});

test("5 · leyenda de zonas con rangos", () => {
  const legend = standingsZoneLegend("LaLiga", 20);
  assert.deepEqual(legend.map(item => item.range), ["1º–4º", "5º", "6º", "18º–20º"]);
  assert.ok(legend.every(item => item.orientative && item.label && item.color));
  assert.deepEqual(standingsZoneLegend("Liga Inventada", 20), []);
  assert.deepEqual(standingsZoneLegend("LaLiga", null), []);
});

test("16 · goleadores/asistentes por equipo sin atribuir filas sin equipo", () => {
  const leaders = {
    season: "2026-27",
    goals: [
      { position: 1, player: "Goleador A", team: "Equipo A", value: 12 },
      { position: 2, player: "Goleador B", team: "Equipo B", value: 10 },
      { position: 3, player: "Segundo A", team: "Equipo A", value: 7 },
      { position: 4, player: "Sin Equipo", team: null, value: 6 }
    ],
    assists: [
      { position: 1, player: "Asistente B", team: "Equipo B", value: 8 },
      { position: 2, player: "Asistente A", team: "Equipo A", value: 5 }
    ],
    cleanSheets: []
  };
  const forA = leadersForTeam(leaders, "equipo a");
  assert.deepEqual(forA.goals.map(item => item.player), ["Goleador A", "Segundo A"]);
  assert.equal(forA.goals[1].teamRank, 2);
  assert.equal(forA.goals[1].position, 3); // posición global intacta
  assert.equal(forA.assists.length, 1);
  assert.equal(forA.unknownTeam, 1);
  assert.deepEqual(leadersForTeam(null, "Equipo A").goals, []);

  const grouped = groupLeadersByTeam(leaders);
  assert.deepEqual(grouped.teams.map(item => item.team), ["Equipo A", "Equipo B"]);
  assert.equal(grouped.withoutTeam.goals[0].player, "Sin Equipo");
  assert.deepEqual(groupLeadersByTeam(null).teams, []);
});

test("17 · sancionados/lesionados solo si el detalle los trae", () => {
  const detail = {
    injuries: [
      { team: { displayName: "Equipo A" }, injuries: [
        { athlete: { displayName: "Lesionado A" }, status: "Out", details: { type: "Rodilla", detail: "Esguince" } }
      ] }
    ],
    suspensions: [
      { playerName: "Sancionado B", teamName: "Equipo B", reason: "Acumulación de tarjetas" }
    ]
  };
  const result = unavailablePlayers(detail);
  assert.equal(result.injured[0].player, "Lesionado A");
  assert.equal(result.injured[0].team, "Equipo A");
  assert.equal(result.suspended[0].player, "Sancionado B");

  // Sin dato explícito no se deduce de tarjetas ni de la alineación.
  const bare = ev("Equipo A", "Equipo B", "2026-12-20T20:00:00Z", {
    incidents: [{ type: "red-card", minute: 80, team: "Equipo A", player: "Expulsado A", detail: null }]
  });
  assert.equal(unavailablePlayers(bare), null);
  assert.equal(unavailablePlayers(null), null);
  assert.equal(unavailablePlayers({ injuries: [] }), null);
});

test("18 · árbitro solo si consta; lista sin rol no se adivina", () => {
  assert.deepEqual(matchReferee({ referee: "Árbitra Ejemplo" }),
    { name: "Árbitra Ejemplo", role: "Árbitro" });
  const detail = { gameInfo: { officials: [
    { fullName: "Asistente Uno", position: { displayName: "Assistant Referee" } },
    { fullName: "Árbitro Principal", position: { displayName: "Referee" } }
  ] } };
  assert.equal(matchReferee(detail).name, "Árbitro Principal");
  assert.equal(matchReferee({ officials: [{ fullName: "Uno" }, { fullName: "Dos" }] }), null);
  assert.equal(matchReferee({ officials: [{ fullName: "Único Oficial" }] }).name, "Único Oficial");
  assert.equal(matchReferee(ev("A", "B", "2026-12-20T20:00:00Z")), null);
  assert.equal(matchReferee(null), null);
});

test("23 · estadísticas de temporada desde la fila, medias calculadas", () => {
  const stats = teamSeasonStats(row(3, "Equipo A",
    { played: 16, won: 10, drawn: 3, lost: 3, gf: 32, ga: 16, gd: 16, points: 33 }));
  assert.equal(stats.pointsPerGame, 2.06);
  assert.equal(stats.goalsForPerGame, 2);
  assert.equal(stats.goalsAgainstPerGame, 1);
  assert.equal(stats.winRate, 62.5);

  const noPlayed = teamSeasonStats(row(1, "Equipo A",
    { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: null, points: 0 }));
  assert.equal(noPlayed.pointsPerGame, null);
  assert.equal(noPlayed.gd, 0);
  const partial = teamSeasonStats({ team: { name: "Equipo A" }, position: 5 });
  assert.equal(partial.points, null);
  assert.equal(partial.goalsForPerGame, null);
  assert.equal(teamSeasonStats(null), null);
  assert.equal(teamSeasonStats({}), null);
});

test("24 · comparador de dos equipos con filas comparables", () => {
  const rows = [
    row(2, "Equipo A", { points: 36, gf: 34, ga: 15, gd: 19 }),
    row(7, "Equipo B", { points: 26, gf: 22, ga: 20, gd: 2 }),
    ...table20(["C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T"])
      .map((item, index) => ({ ...item, position: index + 3 }))
  ];
  const events = [
    finished("Equipo A", "Equipo B", "01", 2, 0),
    finished("Equipo B", "Rival", "03", 1, 1),
    finished("Rival", "Equipo A", "05", 0, 1)
  ];
  const comparison = compareTeams("Equipo A", "Equipo B",
    { standingsRows: rows, events, competition: "LaLiga" });
  const byKey = Object.fromEntries(comparison.rows.map(item => [item.key, item]));
  assert.equal(byKey.position.better, "a");
  assert.equal(byKey.points.better, "a");
  assert.equal(byKey.ga.better, "a");
  assert.equal(byKey.streak.a, "VV");
  assert.equal(byKey.streak.better, null);
  assert.match(byKey.home.a, /1V 0E 0D/);
  assert.equal(comparison.teams.a.zone.zone, "champions");

  // Sin fila de clasificación: tabla en null, forma de la ventana intacta.
  const partial = compareTeams("Equipo A", "Equipo Fuera", { standingsRows: rows, events });
  assert.equal(partial.teams.b.position, null);
  assert.equal(partial.rows.find(item => item.key === "points").better, null);
  assert.equal(partial.teams.b.streak, null);
});

test("44 · partidos con algo en juego, orientativo y con desconocido declarado", () => {
  const names = ["Líder", "Segundo", "Tercero", "Cuarto", "Quinto", "Sexto",
    "Séptimo", "Octavo", "Noveno", "Décimo", "Undécimo", "Duodécimo",
    "Decimotercero", "Decimocuarto", "Decimoquinto", "Decimosexto",
    "Decimoséptimo", "Decimoctavo", "Decimonoveno", "Colista"];
  const rows = table20(names);
  const titleMatch = ev("Líder", "Décimo", "2026-12-20T20:00:00Z");
  const midMatch = ev("Noveno", "Décimo", "2026-12-20T20:00:00Z");
  const dropMatch = ev("Decimoséptimo", "Colista", "2026-12-20T20:00:00Z");
  const unknownMatch = ev("Equipo Fuera", "Décimo", "2026-12-20T20:00:00Z");

  const title = matchStakes(titleMatch, rows);
  assert.equal(title.hasStakes, true);
  assert.equal(title.orientative, true);
  assert.ok(title.reasons.some(reason => reason.zone === "title"));
  assert.equal(matchStakes(midMatch, rows).hasStakes, false);
  const drop = matchStakes(dropMatch, rows);
  assert.equal(drop.hasStakes, true);
  assert.ok(drop.reasons.some(reason => reason.zone === "relegation"));
  assert.equal(matchStakes(unknownMatch, rows).hasStakes, null);
  assert.equal(matchStakes(titleMatch, []).hasStakes, null);

  const filtered = filterMatchesWithStakes([titleMatch, midMatch, dropMatch, unknownMatch], rows);
  assert.deepEqual(filtered, [titleMatch, dropMatch]);
  // También con función por competición.
  assert.equal(filterMatchesWithStakes([titleMatch, midMatch], () => rows).length, 1);
});

test("45 · estadísticas de partido normalizadas y boxscore ESPN", () => {
  const event = ev("Equipo A", "Equipo B", "2026-12-20T20:00:00Z", {
    statistics: [
      { key: "shots", label: "Tiros", unit: "", home: 12, away: 7 },
      { key: "possession", label: "Posesión", unit: "%", home: 58, away: 42 },
      { key: "corners", label: "Córneres", unit: "", home: 5, away: null }
    ]
  });
  const pairs = matchStatistics(event);
  assert.deepEqual(pairs.map(item => item.key), ["possession", "shots", "corners"]);
  assert.equal(pairs[0].unit, "%");
  assert.equal(pairs[2].away, null); // sin dato: null, nunca 0

  const detail = {
    header: { competitions: [{ competitors: [
      { homeAway: "home", team: { id: "1", displayName: "Equipo A" } },
      { homeAway: "away", team: { id: "2", displayName: "Equipo B" } }
    ] }] },
    boxscore: { teams: [
      { team: { id: "1", displayName: "Equipo A" }, statistics: [
        { name: "possessionPct", label: "Possession", displayValue: "61.5" },
        { name: "totalShots", label: "Shots", displayValue: "14" },
        { name: "shotsOnTarget", label: "Shots on Target", displayValue: "6" }
      ] },
      { team: { id: "2", displayName: "Equipo B" }, statistics: [
        { name: "possessionPct", label: "Possession", displayValue: "38.5" },
        { name: "totalShots", label: "Shots", displayValue: "5" }
      ] }
    ] }
  };
  const fromBoxscore = matchStatistics(detail);
  assert.deepEqual(fromBoxscore.map(item => item.key), ["possession", "shots", "shotsontarget"]);
  assert.equal(fromBoxscore[0].label, "Posesión");
  assert.equal(fromBoxscore[0].home, 61.5);
  assert.equal(fromBoxscore[2].away, null);

  assert.deepEqual(matchStatistics(ev("A", "B", "2026-12-20T20:00:00Z", { statistics: [] })), []);
  assert.deepEqual(matchStatistics(null), []);
  assert.deepEqual(matchStatistics({ statistics: { possession: { home: null, away: null } } }), []);
});
