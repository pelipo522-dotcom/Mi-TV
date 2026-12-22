import test from "node:test";
import assert from "node:assert/strict";
import {
  detectGoalAlerts, buildTeamIndex, searchTeams, nextMatchCard,
  countdownBreakdown, yesterdayResultsByCompetition, monthCalendar,
  onlyMyTeam, freeMatchAlerts, buildFavoritesIcs, motorSessions,
  alcarazEvents, liveFavoritesScoreboard, quickActionsForEvent
} from "../src/features/extras/agenda-extras.js";

// Datos ficticios realistas. "Ahora": martes 2026-12-22 13:00 en Madrid.
const NOW = Date.parse("2026-12-22T12:00:00Z");

const ev = (home, away, startTime, extra = {}) => ({
  id: extra.id || `${home}-${away}-${startTime}`,
  providerId: "ficticio",
  sport: "football",
  competition: "LaLiga Hypermotion",
  title: `${home} vs ${away}`,
  home: { name: home },
  away: { name: away },
  startTime,
  status: "scheduled",
  score: null,
  ...extra
});

const FAVS = [{ type: "team", name: "Málaga CF" }];

test("1 · avisos de gol solo de favoritos, sin duplicar y sin inventar", () => {
  const before = [
    ev("Málaga CF", "Cádiz CF", "2026-12-22T11:00:00Z", { status: "live", score: { home: 0, away: 0 } }),
    ev("Real Betis", "Sevilla FC", "2026-12-22T11:00:00Z", { status: "live", score: { home: 0, away: 0 } }),
    ev("Granada CF", "Málaga CF", "2026-12-22T11:00:00Z", { status: "live", score: null })
  ];
  const after = [
    ev("Málaga CF", "Cádiz CF", "2026-12-22T11:00:00Z", { status: "live", score: { home: 1, away: 0 } }),
    ev("Real Betis", "Sevilla FC", "2026-12-22T11:00:00Z", { status: "live", score: { home: 2, away: 0 } }),
    // Sin marcador anterior válido no se inventa un gol.
    ev("Granada CF", "Málaga CF", "2026-12-22T11:00:00Z", { status: "live", score: { home: 0, away: 1 } })
  ];
  const alerts = detectGoalAlerts(before, after, { favorites: FAVS });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].scoringTeam, "Málaga CF");
  assert.match(alerts[0].text, /¡Gol del Málaga CF! Málaga CF 1-0 Cádiz CF/);
  // Ya emitido: no se repite.
  assert.deepEqual(detectGoalAlerts(before, after, { favorites: FAVS, emittedIds: [alerts[0].id] }), []);
  // Competición seguida también avisa; sin favoritos, nada.
  assert.equal(detectGoalAlerts(before, after, { favoriteCompetitions: ["LaLiga Hypermotion"] }).length, 2);
  assert.deepEqual(detectGoalAlerts(before, after, {}), []);
  assert.deepEqual(detectGoalAlerts(null, null, { favorites: FAVS }), []);
});

test("6 · índice de equipos únicos y búsqueda sin acentos por relevancia", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-27T20:00:00Z", {
      home: { name: "Málaga CF", id: "mcf", logoUrl: "https://example.invalid/mcf.png" }
    }),
    ev("Real Betis", "Málaga CF", "2027-01-03T20:00:00Z", { competition: "Copa del Rey" }),
    ev("Málaga", "Unicaja", "2026-12-23T19:00:00Z", { sport: "basketball", competition: "Liga Endesa ACB" })
  ];
  const index = buildTeamIndex(events);
  const malaga = index.find(entry => entry.name === "Málaga CF");
  assert.equal(malaga.eventCount, 2);
  assert.deepEqual(malaga.competitions, ["LaLiga Hypermotion", "Copa del Rey"]);
  assert.equal(malaga.logoUrl, "https://example.invalid/mcf.png");
  assert.equal(index.filter(entry => entry.normalizedName.startsWith("malaga")).length, 2);

  const found = searchTeams(events, "MALAGA");
  assert.equal(found[0].name, "Málaga"); // coincidencia exacta primero
  assert.equal(found[1].name, "Málaga CF");
  assert.equal(searchTeams(index, "cadiz")[0].name, "Cádiz CF");
  assert.deepEqual(searchTeams(events, "equipo inexistente"), []);
  assert.deepEqual(searchTeams([], "malaga"), []);
  assert.ok(searchTeams(events, "").length >= 4);
});

test("7+15 · tarjeta de próximo partido: Málaga por defecto y cuenta atrás", () => {
  const events = [
    ev("Real Betis", "Sevilla FC", "2026-12-23T20:00:00Z"),
    ev("Málaga CF", "Cádiz CF", "2026-12-24T15:30:00Z"),
    ev("Málaga CF", "Granada CF", "2026-12-20T20:00:00Z", { status: "finished", score: { home: 1, away: 0 } })
  ];
  const card = nextMatchCard(events, { favorites: [{ type: "team", name: "Real Betis" }], now: NOW });
  assert.equal(card.event.home.name, "Málaga CF"); // existe en los datos
  assert.equal(card.state, "proximo");
  assert.deepEqual(
    { days: card.countdown.days, hours: card.countdown.hours, minutes: card.countdown.minutes },
    { days: 2, hours: 3, minutes: 30 }
  );

  const today = nextMatchCard(
    [ev("Málaga CF", "Cádiz CF", "2026-12-22T20:00:00Z")], { favorites: FAVS, now: NOW });
  assert.equal(today.state, "hoy");
  const tomorrow = nextMatchCard(
    [ev("Málaga CF", "Cádiz CF", "2026-12-23T20:00:00Z")], { favorites: FAVS, now: NOW });
  assert.equal(tomorrow.state, "manana");
  const live = nextMatchCard(
    [ev("Málaga CF", "Cádiz CF", "2026-12-22T11:00:00Z", { status: "live", score: { home: 0, away: 0 } })],
    { favorites: FAVS, now: NOW });
  assert.equal(live.state, "en-juego");
  assert.equal(live.countdown, null);

  // Sin Málaga en datos ni favoritos: el favorito más cercano.
  const nearest = nextMatchCard(
    [ev("Real Betis", "Sevilla FC", "2026-12-23T20:00:00Z"),
     ev("Valencia CF", "Villarreal CF", "2026-12-22T20:00:00Z")],
    { favorites: [{ type: "team", name: "Real Betis" }, { type: "team", name: "Valencia CF" }], now: NOW });
  assert.equal(nearest.event.home.name, "Valencia CF");

  const empty = nextMatchCard([], { favorites: FAVS, now: NOW });
  assert.equal(empty.event, null);
  assert.equal(empty.empty, true);
  assert.match(empty.message, /No consta/);
  assert.equal(countdownBreakdown("2026-12-22T11:00:00Z", NOW), null);
  assert.equal(countdownBreakdown(null, NOW), null);
});

test("8 · resultados de ayer agrupados por competición plegables", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-21T20:00:00Z", { status: "finished", score: { home: 2, away: 1 } }),
    ev("Granada CF", "Almería", "2026-12-21T18:00:00Z", { status: "finished", score: { home: 0, away: 0 } }),
    ev("Real Madrid", "FC Barcelona", "2026-12-21T21:00:00Z",
      { competition: "LaLiga", status: "finished", score: { home: 1, away: 1 } }),
    // Hoy y ayer sin confirmar no son resultados de ayer.
    ev("Sevilla FC", "Real Betis", "2026-12-22T20:00:00Z", { status: "finished", score: { home: 1, away: 0 } }),
    ev("Valencia CF", "Villarreal CF", "2026-12-21T20:00:00Z", { status: "unknown" })
  ];
  const result = yesterdayResultsByCompetition(events, NOW);
  assert.equal(result.day, "2026-12-21");
  assert.equal(result.total, 3);
  assert.equal(result.groups[0].competition, "LaLiga"); // prioridad de agenda
  const hypermotion = result.groups.find(group => group.competition === "LaLiga Hypermotion");
  assert.equal(hypermotion.count, 2);
  assert.equal(hypermotion.collapsed, false);
  const folded = yesterdayResultsByCompetition(events, NOW, { collapsedIds: [hypermotion.id] });
  assert.equal(folded.groups.find(group => group.id === hypermotion.id).collapsed, true);

  const empty = yesterdayResultsByCompetition([], NOW);
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.groups, []);
  assert.match(empty.message, /No constan resultados de ayer/);
});

test("10 · calendario mensual lunes-domingo con favoritos y hoy marcados", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-22T20:00:00Z"),
    ev("Granada CF", "Málaga CF", "2026-12-27T20:00:00Z"),
    ev("Real Betis", "Sevilla FC", "2026-12-27T18:00:00Z")
  ];
  const calendar = monthCalendar(events, { year: 2026, month: 12, favorites: FAVS, now: NOW });
  assert.equal(calendar.label, "Diciembre de 2026");
  assert.ok(calendar.weeks.every(week => week.length === 7));
  assert.equal(calendar.cells[0].dateISO, "2026-11-30"); // lunes
  assert.equal(calendar.cells[0].inMonth, false);
  const today = calendar.cells.find(cell => cell.isToday);
  assert.equal(today.dateISO, "2026-12-22");
  assert.equal(today.favoriteCount, 1);
  const sunday = calendar.cells.find(cell => cell.dateISO === "2026-12-27");
  assert.equal(sunday.favoriteCount, 1);
  assert.equal(sunday.totalCount, 2);
  assert.equal(calendar.favoriteDays, 2);
  assert.equal(calendar.totalFavoriteEvents, 2);

  const empty = monthCalendar([], { year: 2027, month: 2, favorites: FAVS, now: NOW });
  assert.equal(empty.totalFavoriteEvents, 0);
  assert.ok(empty.cells.every(cell => cell.favoriteCount === 0));
});

test("25 · modo solo mi equipo filtra eventos y noticias y declara el vacío", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-27T20:00:00Z"),
    ev("Real Betis", "Sevilla FC", "2026-12-27T18:00:00Z")
  ];
  const news = [
    { title: "El Málaga prepara el derbi andaluz", summary: "Entrenamiento en La Rosaleda" },
    { title: "El Betis gana en casa", summary: "" }
  ];
  const result = onlyMyTeam({ events, news, teamName: "Málaga CF" });
  assert.equal(result.events.length, 1);
  assert.equal(result.news.length, 1);
  assert.equal(result.empty, false);

  const empty = onlyMyTeam(events, news, "Unicaja");
  assert.equal(empty.empty, true);
  assert.match(empty.message, /No consta ningún partido ni noticia de Unicaja/);
  assert.equal(onlyMyTeam({ events, news }).empty, true);
});

test("26 · aviso en abierto solo con gratis confirmado, una vez por partido", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-27T20:00:00Z"),
    ev("Real Betis", "Sevilla FC", "2026-12-27T18:00:00Z"),
    ev("Granada CF", "Almería", "2026-12-20T18:00:00Z", { status: "finished", score: { home: 1, away: 0 } })
  ];
  const optionsFor = event => event.home.name === "Málaga CF"
    ? [{ service: "Canal ficticio", accessType: "gratis", spainAccess: "si", recommended: true }]
    : [{ service: "DAZN", accessType: "comprobar", spainAccess: "comprobar", recommended: true }];
  const alerts = freeMatchAlerts(events, optionsFor, { now: NOW });
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].text, /Partido en abierto: Málaga CF vs Cádiz CF se puede ver gratis en España en Canal ficticio/);
  assert.deepEqual(freeMatchAlerts(events, optionsFor, { now: NOW, emittedIds: [alerts[0].id] }), []);
  assert.deepEqual(freeMatchAlerts([], optionsFor, { now: NOW }), []);
  assert.throws(() => freeMatchAlerts(events, null), TypeError);
});

test("28 · .ics único de favoritos con rechazados declarados", () => {
  const events = [
    ev("Málaga CF", "Cádiz CF", "2026-12-27T20:00:00Z", { id: "m1", venue: "La Rosaleda" }),
    ev("Granada CF", "Málaga CF", "2027-01-03T20:00:00Z", { id: "m2" }),
    ev("Málaga CF", "Almería", null, { id: "m3", eventDate: "2027-01-10" }),
    ev("Real Betis", "Sevilla FC", "2026-12-27T18:00:00Z", { id: "b1" }),
    ev("Málaga CF", "Córdoba CF", "2026-12-29T20:00:00Z", { id: "m4", status: "postponed" })
  ];
  const options = {
    favorites: FAVS,
    now: NOW,
    watchOptionsFor: () => [{ service: "Movistar Plus+", accessType: "pago", spainAccess: "si", recommended: true }]
  };
  const result = buildFavoritesIcs(events, options);
  assert.equal(result.count, 2);
  assert.equal(result.rejected.length, 2);
  assert.ok(result.rejected.some(item => /Sin hora/.test(item.reason)));
  assert.ok(result.rejected.some(item => /Aplazado/.test(item.reason)));
  assert.equal((result.ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((result.ics.match(/BEGIN:VCALENDAR/g) || []).length, 1);
  assert.match(result.ics, /BEGIN:VALARM/);
  assert.match(result.ics, /UID:mi-tv-ficticio-m1@mi-tv/);
  assert.match(result.ics, /Hora de fin orientativa/);
  assert.match(result.ics, /Dónde verlo/);
  // UID estables entre generaciones.
  assert.equal(buildFavoritesIcs(events, options).ics, result.ics);

  const empty = buildFavoritesIcs([], { favorites: FAVS, now: NOW });
  assert.equal(empty.ics, null);
  assert.equal(empty.count, 0);
  assert.match(empty.message, /No hay próximos partidos/);
});

test("35 · sesiones de MotoGP/F1 agrupadas con próxima destacada", () => {
  const motor = (sport, competition, title, startTime, extra = {}) => ({
    id: title, providerId: "ficticio", sport, competition, title,
    home: null, away: null, startTime, status: "scheduled", score: null, ...extra
  });
  const events = [
    motor("motogp", "MotoGP", "GP de España - Carrera", "2026-12-27T14:00:00Z"),
    motor("motogp", "MotoGP", "GP de España - Clasificación", "2026-12-26T14:00:00Z"),
    motor("formula1", "FIA Formula One World Championship", "GP de Abu Dabi - Carrera", "2026-12-23T13:00:00Z"),
    motor("motogp", "MotoGP", "GP anterior - Carrera", "2026-12-20T14:00:00Z", { status: "finished" }),
    ev("Málaga CF", "Cádiz CF", "2026-12-23T20:00:00Z")
  ];
  const result = motorSessions(events, { now: NOW });
  assert.equal(result.sessions.length, 3);
  assert.equal(result.next.sport, "formula1");
  assert.equal(result.next.label, "Carrera");
  assert.equal(result.next.state, "manana");
  assert.ok(result.next.countdown.totalMinutes > 0);
  const motogp = result.groups.find(group => group.sport === "motogp");
  assert.equal(motogp.label, "GP de España");
  assert.equal(motogp.sessions[0].label, "Clasificación");
  assert.equal(motogp.nextSession.label, "Clasificación");

  const empty = motorSessions([], { now: NOW });
  assert.equal(empty.empty, true);
  assert.equal(empty.next, null);
  assert.match(empty.message, /No constan sesiones/);
});

test("36 · Alcaraz: próximos y resultados solo de tenis, vacío declarado", () => {
  const tennis = (home, away, startTime, extra = {}) => ({
    id: `${home}-${away}`, providerId: "ficticio", sport: "tennis", competition: "ATP",
    title: `${home} vs ${away}`, home: { name: home }, away: { name: away },
    startTime, status: "scheduled", score: null, ...extra
  });
  const events = [
    tennis("Carlos Alcaraz", "Jannik Sinner", "2026-12-28T18:00:00Z"),
    tennis("Novak Djokovic", "Carlos Alcaraz", "2026-12-20T18:00:00Z",
      { status: "finished", score: { home: 1, away: 2 } }),
    tennis("Jannik Sinner", "Novak Djokovic", "2026-12-29T18:00:00Z"),
    ev("Carlos Alcaraz", "Otro", "2026-12-28T18:00:00Z") // no es tenis: fuera
  ];
  const result = alcarazEvents(events);
  assert.equal(result.upcoming.length, 1);
  assert.equal(result.results.length, 1);
  assert.equal(result.empty, false);

  const empty = alcarazEvents([]);
  assert.equal(empty.empty, true);
  assert.match(empty.message, /No consta ningún partido de Carlos Alcaraz/);
});

test("43 · multipantalla de marcadores en juego de favoritos con límite", () => {
  const live = (home, away, score, extra = {}) =>
    ev(home, away, "2026-12-22T11:00:00Z", { status: "live", score, ...extra });
  const events = [
    live("Málaga CF", "Cádiz CF", { home: 2, away: 1, period: "67" }),
    live("Granada CF", "Almería", { home: 0, away: 0, period: "2ª parte" }),
    live("Real Betis", "Sevilla FC", { home: 1, away: 0, period: "30" }),
    ev("Valencia CF", "Villarreal CF", "2026-12-22T20:00:00Z")
  ];
  const board = liveFavoritesScoreboard(events, {
    favorites: FAVS, favoriteCompetitions: ["LaLiga Hypermotion"], limit: 1
  });
  assert.equal(board.total, 3); // los tres son de la competición seguida
  assert.equal(board.items.length, 1);
  assert.equal(board.items[0].home, "Málaga CF"); // equipo favorito primero
  assert.equal(board.items[0].scoreLabel, "2-1");
  assert.equal(board.items[0].minute, 67);
  assert.equal(board.items[0].statusLabel, "67'");
  assert.equal(board.hiddenCount, board.total - 1);

  const onlyTeam = liveFavoritesScoreboard(events, { favorites: FAVS });
  assert.equal(onlyTeam.total, 1);
  const empty = liveFavoritesScoreboard([], { favorites: FAVS });
  assert.equal(empty.empty, true);
  assert.match(empty.message, /No hay partidos en juego/);
});

test("49 · acciones rápidas según estado del partido", () => {
  const byId = actions => Object.fromEntries(actions.map(action => [action.id, action]));

  const upcoming = byId(quickActionsForEvent(
    ev("Málaga CF", "Cádiz CF", "2026-12-27T20:00:00Z"), { now: NOW }));
  assert.equal(upcoming.porra.enabled, true);
  assert.equal(upcoming.calendario.enabled, true);
  assert.equal(upcoming.compartir.enabled, true);
  assert.equal(upcoming.guardar.enabled, true);
  assert.deepEqual(upcoming["seguir-equipo"].teams, ["Málaga CF", "Cádiz CF"]);

  const live = byId(quickActionsForEvent(
    ev("Málaga CF", "Cádiz CF", "2026-12-22T11:00:00Z", { status: "live", score: { home: 0, away: 0 } }),
    { now: NOW, isSaved: true, isFavoriteTeam: true }));
  assert.equal(live.porra.enabled, false);
  assert.match(live.porra.reason, /se cierra/);
  assert.equal(live.calendario.enabled, false);
  assert.ok(live["quitar-guardado"]);
  assert.ok(live["dejar-de-seguir-equipo"]);

  const finished = byId(quickActionsForEvent(
    ev("Málaga CF", "Cádiz CF", "2026-12-20T20:00:00Z", { status: "finished", score: { home: 1, away: 0 } }),
    { now: NOW }));
  assert.equal(finished.porra.enabled, false);
  assert.equal(finished.compartir.enabled, true);

  const noTime = byId(quickActionsForEvent(ev("Málaga CF", "Cádiz CF", null), { now: NOW }));
  assert.equal(noTime.calendario.enabled, false);
  assert.match(noTime.calendario.reason, /Sin hora/);
  assert.equal(noTime.porra.enabled, true);
});
