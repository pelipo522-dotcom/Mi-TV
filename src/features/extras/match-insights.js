// Modelos puros de «insights» de partido/equipo (mejoras 2-5, 16-18, 23,
// 24, 44 y 45). Todo se calcula solo con datos ya cargados de las fuentes
// (evento normalizado de src/domain/sports.js, filas de clasificación y
// tablas de líderes de src/features/stats/espn-stats.js, o un detalle tipo
// ESPN summary si el coordinador lo pasa tal cual). Nada se inventa: si la
// fuente no trae el dato, la función devuelve null o vacío declarado y la
// interfaz debe decirlo. Las zonas de clasificación son orientativas
// (salvo que la propia fila traiga la zona de ESPN) y así se declaran.

import { normalizedName } from "./extras-model.js";

/* ---------- utilidades defensivas ---------- */

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function num(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number"
    ? value
    : Number(String(value).replace("%", "").replace("+", "").replace(",", ".").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function round2(value) {
  return value === null ? null : Math.round(value * 100) / 100;
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function nameOf(value) {
  if (typeof value === "string") return text(value) || null;
  if (!value || typeof value !== "object") return null;
  return text(value.displayName || value.fullName || value.name || value.shortName) || null;
}

// Nombre de equipo en cualquiera de las formas del repo: evento normalizado
// ({ name }), fila de clasificación ({ team: { name } }) o detalle ESPN
// ({ team: { displayName } }).
function teamNameOf(holder) {
  if (!holder || typeof holder !== "object") return null;
  return nameOf(holder.team) || nameOf(holder) || text(holder.teamName) || null;
}

function sameTeam(a, b) {
  const left = normalizedName(a);
  return Boolean(left) && left === normalizedName(b);
}

function eventTime(event) {
  const t = Date.parse(event?.startTime || event?.date || "");
  return Number.isFinite(t) ? t : null;
}

// Resultados reales de un equipo en la ventana cargada, del más antiguo al
// más reciente. Solo partidos finalizados con marcador completo: un
// partido sin marcador o no finalizado nunca cuenta como resultado.
function teamResults(events, teamName) {
  const results = [];
  for (const event of asArray(events)) {
    if (!event || event.status !== "finished") continue;
    const homeGoals = num(event.score?.home);
    const awayGoals = num(event.score?.away);
    if (homeGoals === null || awayGoals === null) continue;
    const isHome = sameTeam(event.home?.name, teamName);
    const isAway = sameTeam(event.away?.name, teamName);
    if (!isHome && !isAway) continue;
    const goalsFor = isHome ? homeGoals : awayGoals;
    const goalsAgainst = isHome ? awayGoals : homeGoals;
    results.push({
      eventId: event.id ?? null,
      competition: event.competition ?? null,
      startTime: event.startTime ?? null,
      venue: isHome ? "home" : "away",
      opponent: (isHome ? event.away?.name : event.home?.name) ?? null,
      goalsFor,
      goalsAgainst,
      result: goalsFor > goalsAgainst ? "V" : goalsFor < goalsAgainst ? "D" : "E"
    });
  }
  return results.sort((a, b) => (eventTime(a) ?? 0) - (eventTime(b) ?? 0));
}

function aggregate(results) {
  const summary = {
    played: results.length, won: 0, drawn: 0, lost: 0,
    goalsFor: 0, goalsAgainst: 0, points: 0
  };
  for (const item of results) {
    summary.goalsFor += item.goalsFor;
    summary.goalsAgainst += item.goalsAgainst;
    if (item.result === "V") { summary.won++; summary.points += 3; }
    else if (item.result === "E") { summary.drawn++; summary.points += 1; }
    else summary.lost++;
  }
  summary.goalDifference = summary.goalsFor - summary.goalsAgainst;
  summary.pointsPerGame = summary.played ? round2(summary.points / summary.played) : null;
  return summary;
}

/* ---------- 2 · Alineaciones y cambios ---------- */

function lineupPlayer(item) {
  if (typeof item === "string") {
    return text(item) ? { name: text(item), number: null, position: null, starter: null } : null;
  }
  if (!item || typeof item !== "object") return null;
  // Forma normalizada del repo: { name, number, position, starter }.
  // Forma ESPN roster: { athlete: { displayName }, jersey, position, starter }.
  const name = nameOf(item.athlete) || nameOf(item.player) || text(item.name);
  if (!name) return null;
  return {
    name,
    number: num(item.number ?? item.jersey),
    position: text(item.position?.abbreviation || item.position?.displayName || item.position) || null,
    starter: typeof item.starter === "boolean" ? item.starter : null
  };
}

function lineupSide(items) {
  return asArray(items).map(lineupPlayer).filter(Boolean).slice(0, 30);
}

// Competidores ESPN (header.competitions[0].competitors o boxscore.teams)
// para saber qué roster es local y cuál visitante sin adivinarlo.
function espnSides(source) {
  const competition = asArray(source?.header?.competitions)[0] || asArray(source?.competitions)[0];
  const competitors = asArray(competition?.competitors);
  const sideOf = entry => {
    const side = text(entry?.homeAway).toLowerCase();
    return side === "home" || side === "away" ? side : null;
  };
  const byTeamId = new Map();
  const byTeamName = new Map();
  for (const competitor of competitors) {
    const side = sideOf(competitor);
    if (!side) continue;
    const id = competitor.team?.id;
    if (id !== null && id !== undefined) byTeamId.set(String(id), side);
    const name = teamNameOf(competitor);
    if (name) byTeamName.set(normalizedName(name), side);
  }
  return entry => {
    const declared = sideOf(entry);
    if (declared) return declared;
    const id = entry?.team?.id;
    if (id !== null && id !== undefined && byTeamId.has(String(id))) return byTeamId.get(String(id));
    const name = teamNameOf(entry);
    return name ? (byTeamName.get(normalizedName(name)) ?? null) : null;
  };
}

function extractLineups(source) {
  if (!source || typeof source !== "object") return null;
  // Evento normalizado: lineups { home, away }.
  if (source.lineups && typeof source.lineups === "object" && !Array.isArray(source.lineups)) {
    const home = lineupSide(source.lineups.home);
    const away = lineupSide(source.lineups.away);
    if (home.length || away.length) return { home, away };
  }
  // Detalle ESPN: rosters [{ homeAway, team, roster: [...] }]. Sin forma de
  // saber el lado de un roster no se le asigna local/visitante a ojo.
  const sideFor = espnSides(source);
  const lineups = { home: [], away: [] };
  for (const entry of asArray(source.rosters)) {
    const side = sideFor(entry);
    if (!side) continue;
    lineups[side] = lineupSide(entry.roster || entry.players || entry.lineup);
  }
  return lineups.home.length || lineups.away.length ? lineups : null;
}

function minuteOf(item) {
  const raw = item?.minute ?? item?.clock?.value ?? item?.time?.elapsed;
  const parsed = num(raw);
  if (parsed !== null) {
    // ESPN da el reloj en segundos en clock.value; si viene displayValue
    // («63'») se prefiere ese minuto ya expresado por la fuente.
    const display = num(String(item?.clock?.displayValue || "").replace("'", ""));
    if (display !== null && parsed > 200) return display;
    return parsed >= 0 && parsed <= 200 ? parsed : null;
  }
  return num(String(item?.clock?.displayValue || "").replace("'", ""));
}

function extractSubstitutions(source) {
  if (!source || typeof source !== "object") return [];
  const substitutions = [];
  const seen = new Set();
  const push = (entry, { dedupeByPlayer = false } = {}) => {
    if (!entry.players.length && !entry.playerIn && !entry.playerOut) return;
    // El subbedIn del roster suele repetir el cambio ya listado en
    // keyEvents/incidentes: si ese jugador ya consta en un cambio, no se
    // duplica (el registro con minuto y detalle es el bueno).
    if (dedupeByPlayer && entry.playerIn && substitutions.some(existing =>
      [...existing.players, existing.playerIn, existing.playerOut]
        .some(name => name && sameTeam(name, entry.playerIn)))) return;
    const key = [entry.minute ?? "", normalizedName(entry.team),
      normalizedName(entry.playerIn), normalizedName(entry.playerOut),
      entry.players.map(normalizedName).sort().join(",")].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    substitutions.push(entry);
  };
  // Incidentes normalizados del repo: { type: "substitution", minute, team, player, detail }.
  for (const incident of asArray(source.incidents)) {
    if (incident?.type !== "substitution") continue;
    push({
      minute: minuteOf(incident),
      team: text(incident.team) || null,
      playerIn: null,
      playerOut: null,
      players: text(incident.player) ? [text(incident.player)] : [],
      detail: text(incident.detail) || null
    });
  }
  // Detalle ESPN: keyEvents/details con type de cambio. El orden de
  // participants no se interpreta como entra/sale si la fuente no lo dice:
  // se devuelven los nombres tal cual en `players`.
  const events = [...asArray(source.keyEvents), ...asArray(source.details)];
  for (const item of events) {
    const type = normalizedName(item?.type?.text || item?.type?.type || item?.type);
    if (!/substitution|cambio/.test(type)) continue;
    const participants = asArray(item.participants)
      .map(participant => nameOf(participant?.athlete) || nameOf(participant))
      .filter(Boolean);
    push({
      minute: minuteOf(item),
      team: teamNameOf(item),
      playerIn: nameOf(item.playerIn) || nameOf(item.athleteIn) || null,
      playerOut: nameOf(item.playerOut) || nameOf(item.athleteOut) || null,
      players: participants,
      detail: text(item.text || item.detail) || null
    });
  }
  // Roster ESPN con subbedIn explícito: consta que entró, pero sin minuto
  // ni jugador sustituido si la fuente no los trae (quedan null).
  const sideFor = espnSides(source);
  for (const entry of asArray(source.rosters)) {
    for (const item of asArray(entry?.roster)) {
      if (item?.subbedIn !== true) continue;
      const player = lineupPlayer(item);
      if (!player) continue;
      const side = sideFor(entry);
      push({
        minute: minuteOf(item),
        team: teamNameOf(entry) || (side === "home" ? source.home?.name : side === "away" ? source.away?.name : null) || null,
        playerIn: player.name,
        playerOut: null,
        players: [player.name],
        detail: null
      }, { dedupeByPlayer: true });
    }
  }
  return substitutions.sort((a, b) => (a.minute ?? Infinity) - (b.minute ?? Infinity));
}

/**
 * Mejora 2 · Alineaciones y cambios de un evento normalizado o de un
 * detalle tipo ESPN summary, solo si la fuente los trae.
 * -> { lineups: { home, away } | null, substitutions: [...] }
 * -> null si no viene ni alineación ni ningún cambio (no se inventa).
 */
export function lineupsAndSubstitutions(source) {
  const lineups = extractLineups(source);
  const substitutions = extractSubstitutions(source);
  if (!lineups && !substitutions.length) return null;
  return { lineups, substitutions };
}

/* ---------- 3 · Racha últimos 5 (V/E/D) ---------- */

/**
 * Mejora 3 · Racha de un equipo con los resultados reales de la ventana
 * cargada (del más antiguo al más reciente, máximo `limit`, 5 por defecto).
 * Sin resultados en la ventana: form "" y results [] (declarado, no se
 * rellena con guiones ni con datos de otra fuente).
 */
export function teamStreak(events, teamName, { limit = 5 } = {}) {
  const all = teamResults(events, teamName);
  const results = limit > 0 ? all.slice(-limit) : [];
  return {
    team: text(teamName) || null,
    form: results.map(item => item.result).join(""),
    results,
    playedInWindow: all.length,
    // La ventana cargada puede no cubrir los últimos 5 reales del equipo.
    complete: results.length >= Math.min(limit, 5) && all.length >= limit
  };
}

/* ---------- 4 · Forma reciente y parciales casa/fuera ---------- */

/**
 * Mejora 4 · Forma reciente (últimos `limit` resultados de la ventana) y
 * parciales casa/fuera con todos los resultados de la ventana cargada.
 * Cada parcial declara su `played`; con 0 partidos, medias en null.
 */
export function teamFormAndSplits(events, teamName, { limit = 5 } = {}) {
  const all = teamResults(events, teamName);
  const recentResults = limit > 0 ? all.slice(-limit) : [];
  return {
    team: text(teamName) || null,
    recent: { ...aggregate(recentResults), form: recentResults.map(item => item.result).join("") },
    window: aggregate(all),
    home: aggregate(all.filter(item => item.venue === "home")),
    away: aggregate(all.filter(item => item.venue === "away"))
  };
}

/* ---------- 5 · Zonas de clasificación en colores con leyenda ---------- */

// Reglas conservadoras por competición conocida. Son ORIENTATIVAS: plazas
// europeas pueden variar por campeón de copa/coeficiente y los playoffs
// tienen condicionantes; si la fila trae la zona de ESPN, manda la fuente.
// Cada regla: [desde, hasta, zona, etiqueta, colorSemántico].
const ZONE_RULES = [
  {
    match: /^(esp\.1|laliga|premier league|eng\.1|serie a|ita\.1)$/,
    zones: total => [
      [1, 4, "champions", "Champions League", "azul"],
      [5, 5, "europa", "Europa League", "naranja"],
      [6, 6, "conference", "Conference League", "verde"],
      [total - 2, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    match: /^(ger\.1|bundesliga)$/,
    zones: total => [
      [1, 4, "champions", "Champions League", "azul"],
      [5, 5, "europa", "Europa League", "naranja"],
      [6, 6, "conference", "Conference League", "verde"],
      [total - 2, total - 2, "relegation-playoff", "Playoff de descenso", "amarillo"],
      [total - 1, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    match: /^(fra\.1|ligue 1)$/,
    zones: total => [
      [1, 3, "champions", "Champions League", "azul"],
      [4, 4, "champions-playoff", "Previa de Champions", "celeste"],
      [5, 5, "europa", "Europa League", "naranja"],
      [6, 6, "conference", "Conference League", "verde"],
      [total - 2, total - 2, "relegation-playoff", "Playoff de descenso", "amarillo"],
      [total - 1, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    match: /^(esp\.2|laliga hypermotion)$/,
    zones: total => [
      [1, 2, "promotion", "Ascenso directo", "verde"],
      [3, 6, "promotion-playoff", "Playoff de ascenso", "amarillo"],
      [total - 3, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    match: /^(eng\.2|championship)$/,
    zones: total => [
      [1, 2, "promotion", "Ascenso directo", "verde"],
      [3, 6, "promotion-playoff", "Playoff de ascenso", "amarillo"],
      [total - 2, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    match: /^(ger\.2|2\. bundesliga)$/,
    zones: total => [
      [1, 2, "promotion", "Ascenso directo", "verde"],
      [3, 3, "promotion-playoff", "Playoff de ascenso", "amarillo"],
      [total - 2, total - 2, "relegation-playoff", "Playoff de descenso", "amarillo"],
      [total - 1, total, "relegation", "Descenso", "rojo"]
    ]
  },
  {
    // Fase liga UEFA (36 equipos): 1-8 a octavos, 9-24 a playoff, resto fuera.
    match: /^(uefa\.champions|uefa champions league|uefa\.europa|uefa europa league|uefa\.europa\.conf|uefa conference league)$/,
    zones: total => [
      [1, 8, "knockout", "Octavos de final", "azul"],
      [9, 24, "knockout-playoff", "Playoff de octavos", "celeste"],
      [25, total, "eliminated", "Eliminado", "rojo"]
    ]
  }
];

function competitionKey(competition) {
  if (competition && typeof competition === "object") {
    return normalizedName(competition.code || competition.name);
  }
  return normalizedName(competition);
}

function zoneRulesFor(competition, totalTeams) {
  const total = num(totalTeams);
  if (total === null || total < 4) return null;
  const key = competitionKey(competition);
  const rule = ZONE_RULES.find(item => item.match.test(key));
  if (!rule) return null;
  return rule.zones(total)
    .filter(([from, to]) => from >= 1 && to >= from && to <= total)
    .map(([from, to, zone, label, color]) => ({ from, to, zone, label, color }));
}

// Zona tal como la nombra ESPN en la fila (row.zone, en inglés en la
// fuente). Si viene, es dato de la fuente y manda sobre la regla orientativa.
function zoneFromSourceNote(note) {
  const value = normalizedName(note);
  if (!value) return null;
  if (/champions league/.test(value) && !/qualif|playoff|preliminary/.test(value)) {
    return { zone: "champions", label: "Champions League", color: "azul" };
  }
  if (/europa league/.test(value)) return { zone: "europa", label: "Europa League", color: "naranja" };
  if (/conference league/.test(value)) return { zone: "conference", label: "Conference League", color: "verde" };
  if (/relegation/.test(value) && /playoff|play-off/.test(value)) {
    return { zone: "relegation-playoff", label: "Playoff de descenso", color: "amarillo" };
  }
  if (/relegation|descenso/.test(value)) return { zone: "relegation", label: "Descenso", color: "rojo" };
  if (/promotion/.test(value) && /playoff|play-off/.test(value)) {
    return { zone: "promotion-playoff", label: "Playoff de ascenso", color: "amarillo" };
  }
  if (/promotion|ascenso/.test(value)) return { zone: "promotion", label: "Ascenso directo", color: "verde" };
  if (/round of 16|octavos/.test(value)) return { zone: "knockout", label: "Octavos de final", color: "azul" };
  if (/playoff|play-off/.test(value)) return { zone: "playoff", label: "Playoff", color: "amarillo" };
  return null;
}

/**
 * Mejora 5 · Zona de una fila de clasificación (o posición suelta).
 * Acepta la fila de espn-stats.js o un número de posición, más la
 * competición (nombre o código ESPN) y el total de equipos.
 * -> { zone, label, color, source: "fuente"|"regla-orientativa",
 *      orientative, note }
 * Zona intermedia conocida: zone null con color "neutro". Competición o
 * total desconocidos y sin nota de la fuente: null (no se adivina).
 */
export function standingsZone(rowOrPosition, { competition = null, totalTeams = null } = {}) {
  const row = rowOrPosition && typeof rowOrPosition === "object" ? rowOrPosition : null;
  const fromSource = zoneFromSourceNote(row?.zone);
  if (fromSource) {
    return {
      ...fromSource,
      source: "fuente",
      orientative: false,
      note: `Zona indicada por la fuente («${text(row.zone)}»).`
    };
  }
  const position = num(row ? row.position : rowOrPosition);
  const rules = zoneRulesFor(competition, totalTeams);
  if (position === null || !rules) return null;
  const hit = rules.find(rule => position >= rule.from && position <= rule.to);
  const note = "Zona orientativa según la posición; las plazas reales pueden variar (copa, coeficientes, playoffs).";
  if (!hit) {
    return { zone: null, label: "Sin zona", color: "neutro", source: "regla-orientativa", orientative: true, note };
  }
  return {
    zone: hit.zone, label: hit.label, color: hit.color,
    source: "regla-orientativa", orientative: true, note
  };
}

/**
 * Mejora 5 · Leyenda de zonas para pintar la tabla: [{ from, to, range,
 * zone, label, color, orientative }]. Competición/total desconocidos: [].
 */
export function standingsZoneLegend(competition, totalTeams) {
  const rules = zoneRulesFor(competition, totalTeams);
  if (!rules) return [];
  return rules.map(rule => ({
    ...rule,
    range: rule.from === rule.to ? `${rule.from}º` : `${rule.from}º–${rule.to}º`,
    orientative: true
  }));
}

/* ---------- 16 · Goleadores/asistentes por equipo ---------- */

function leaderRows(leaders, key) {
  if (Array.isArray(leaders)) return key === "goals" ? leaders : [];
  return asArray(leaders?.[key]);
}

function withTeamRank(rows) {
  return rows.map((row, index) => ({ ...row, teamRank: index + 1 }));
}

/**
 * Mejora 16 · Goleadores y asistentes de UN equipo desde las tablas de
 * líderes existentes (parseEspnLeaders: { goals, assists }). Solo entran
 * filas cuyo equipo consta y coincide; las filas sin equipo se cuentan en
 * unknownTeam y nunca se atribuyen a nadie.
 */
export function leadersForTeam(leaders, teamName) {
  const pick = key => {
    const rows = leaderRows(leaders, key).filter(row => row && sameTeam(row.team, teamName));
    return withTeamRank(rows);
  };
  const unknownTeam = ["goals", "assists"]
    .reduce((sum, key) => sum + leaderRows(leaders, key).filter(row => row && !text(row.team)).length, 0);
  return { team: text(teamName) || null, goals: pick("goals"), assists: pick("assists"), unknownTeam };
}

/**
 * Mejora 16 · Agrupa las tablas de líderes por equipo (solo equipos que
 * constan en alguna fila), ordenados por goles+asistencias de sus filas.
 * Las filas sin equipo quedan aparte en withoutTeam, sin atribuir.
 */
export function groupLeadersByTeam(leaders) {
  const teams = new Map();
  const withoutTeam = { goals: [], assists: [] };
  for (const key of ["goals", "assists"]) {
    for (const row of leaderRows(leaders, key)) {
      if (!row || !text(row.player)) continue;
      if (!text(row.team)) { withoutTeam[key].push(row); continue; }
      const id = normalizedName(row.team);
      if (!teams.has(id)) teams.set(id, { team: text(row.team), goals: [], assists: [] });
      teams.get(id)[key].push(row);
    }
  }
  const grouped = [...teams.values()].map(entry => ({
    team: entry.team,
    goals: withTeamRank(entry.goals),
    assists: withTeamRank(entry.assists),
    total: [...entry.goals, ...entry.assists].reduce((sum, row) => sum + (num(row.value) ?? 0), 0)
  })).sort((a, b) => b.total - a.total || a.team.localeCompare(b.team, "es"));
  return { teams: grouped, withoutTeam };
}

/* ---------- 17 · Sancionados/lesionados ---------- */

function unavailableEntry(item, fallbackTeam, forcedKind) {
  if (!item || typeof item !== "object") return null;
  const player = nameOf(item.athlete) || nameOf(item.player) || text(item.name || item.playerName);
  if (!player) return null;
  const statusText = [
    item.status?.type?.name, item.status?.type, item.status?.name, item.status,
    item.type?.name, item.type, item.reason,
    item.details?.type, item.details?.detail, item.detail
  ].filter(value => typeof value === "string").join(" ");
  const normalized = normalizedName(statusText);
  let kind = forcedKind || null;
  if (!kind) {
    if (/suspend|sancion|banned/.test(normalized)) kind = "suspended";
    else if (/injur|lesion|hurt|out/.test(normalized)) kind = "injured";
    else return null; // Sin estado explícito no se clasifica a nadie.
  }
  return {
    player,
    team: teamNameOf(item) || fallbackTeam || null,
    kind,
    status: text(typeof item.status === "string" ? item.status : item.status?.name || item.status?.type) || null,
    reason: text(item.reason || item.details?.detail || item.details?.type || item.detail) || null,
    returnDate: text(item.returnDate || item.details?.returnDate) || null
  };
}

function collectUnavailable(list, fallbackTeam, forcedKind, output) {
  for (const item of asArray(list)) {
    if (!item || typeof item !== "object") continue;
    // Forma agrupada por equipo: { team, injuries: [...] }.
    const nested = item.injuries || item.suspensions || item.unavailable || item.players;
    if (Array.isArray(nested) && !nameOf(item.athlete) && !text(item.playerName)) {
      const kind = item.injuries ? "injured" : item.suspensions ? "suspended" : forcedKind;
      collectUnavailable(nested, teamNameOf(item) || fallbackTeam, kind, output);
      continue;
    }
    const entry = unavailableEntry(item, fallbackTeam, forcedKind);
    if (entry) output.push(entry);
  }
}

/**
 * Mejora 17 · Sancionados/lesionados solo si el detalle los trae de forma
 * explícita (injuries/suspensions/unavailable, agrupados o sueltos, o
 * estado en el roster). Nunca se deducen de tarjetas ni de ausencias en
 * la alineación. Sin dato explícito: null declarado.
 * -> { suspended: [...], injured: [...] } | null
 */
export function unavailablePlayers(source) {
  if (!source || typeof source !== "object") return null;
  const found = [];
  collectUnavailable(source.injuries, null, "injured", found);
  collectUnavailable(source.suspensions, null, "suspended", found);
  collectUnavailable(source.unavailable, null, null, found);
  collectUnavailable(source.absences, null, null, found);
  for (const entry of asArray(source.rosters)) {
    for (const item of asArray(entry?.roster)) {
      const athlete = item?.athlete || {};
      const explicit = [
        ...asArray(item?.injuries), ...asArray(athlete.injuries),
        ...(item?.status || athlete.status ? [{ ...item, status: item?.status || athlete.status }] : [])
      ];
      collectUnavailable(explicit, teamNameOf(entry), null, found);
    }
  }
  const seen = new Set();
  const unique = found.filter(entry => {
    const key = `${entry.kind}|${normalizedName(entry.player)}|${normalizedName(entry.team)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!unique.length) return null;
  return {
    suspended: unique.filter(entry => entry.kind === "suspended"),
    injured: unique.filter(entry => entry.kind === "injured")
  };
}

/* ---------- 18 · Árbitro del partido ---------- */

function officialName(item) {
  if (typeof item === "string") return text(item) || null;
  if (!item || typeof item !== "object") return null;
  return text(item.fullName || item.displayName || item.name) || null;
}

function officialRole(item) {
  if (!item || typeof item !== "object") return null;
  return text(item.position?.displayName || item.position?.name || item.position || item.role || item.type) || null;
}

/**
 * Mejora 18 · Árbitro si el evento/detalle lo trae (referee/official
 * explícito o lista de officials con rol de árbitro). Si la lista trae
 * varios oficiales sin rol, no se elige uno a ojo: null. Un único oficial
 * sin rol se devuelve con role null, tal como consta.
 * -> { name, role } | null
 */
export function matchReferee(source) {
  if (!source || typeof source !== "object") return null;
  for (const candidate of [source.referee, source.official, source.gameInfo?.referee]) {
    const name = officialName(candidate);
    if (name) return { name, role: officialRole(candidate) || "Árbitro" };
  }
  const competition = asArray(source.header?.competitions)[0] || asArray(source.competitions)[0];
  const officials = [
    ...asArray(source.officials),
    ...asArray(source.gameInfo?.officials),
    ...asArray(competition?.officials)
  ].filter(item => officialName(item));
  if (!officials.length) return null;
  // «Assistant Referee»/cuarto árbitro/VAR no son el árbitro principal.
  const referee = officials.find(item => {
    const role = normalizedName(officialRole(item));
    return /(^|\b)(referee|arbitro principal|arbitro)(\b|$)/.test(role)
      && !/assistant|asistente|fourth|cuarto|var|video/.test(role);
  });
  if (referee) return { name: officialName(referee), role: officialRole(referee) };
  if (officials.length === 1) return { name: officialName(officials[0]), role: officialRole(officials[0]) };
  return null;
}

/* ---------- 23 · Estadísticas de temporada de un equipo ---------- */

/**
 * Mejora 23 · Estadísticas de temporada desde la fila de clasificación
 * (espn-stats.js). Las medias se calculan solo si hay PJ > 0 y el dato
 * base consta; en caso contrario quedan null. Sin fila: null.
 */
export function teamSeasonStats(row) {
  if (!row || typeof row !== "object" || !teamNameOf(row)) return null;
  const played = num(row.played);
  const gf = num(row.gf);
  const ga = num(row.ga);
  let gd = num(row.gd);
  if (gd === null && gf !== null && ga !== null) gd = gf - ga;
  const perGame = value => (value !== null && played !== null && played > 0 ? round2(value / played) : null);
  const won = num(row.won);
  return {
    team: teamNameOf(row),
    position: num(row.position),
    played,
    won,
    drawn: num(row.drawn),
    lost: num(row.lost),
    gf,
    ga,
    gd,
    points: num(row.points),
    pointsPerGame: perGame(num(row.points)),
    goalsForPerGame: perGame(gf),
    goalsAgainstPerGame: perGame(ga),
    winRate: won !== null && played !== null && played > 0 ? round2((won / played) * 100) : null
  };
}

/* ---------- 24 · Comparador de dos equipos ---------- */

function findStandingRow(rows, teamName) {
  return asArray(rows).find(row => sameTeam(teamNameOf(row), teamName)) || null;
}

/**
 * Mejora 24 · Comparador de dos equipos desde clasificación + resultados
 * de la ventana cargada. Filas comparables con `better`: "a" | "b" | null
 * (null si falta un dato o hay empate; la racha no declara ganador).
 * Un equipo sin fila de clasificación conserva su forma de la ventana y
 * sus datos de tabla quedan null, no se rellenan.
 */
export function compareTeams(teamA, teamB, { standingsRows = [], events = [], competition = null } = {}) {
  const build = teamName => {
    const row = findStandingRow(standingsRows, teamName);
    const season = teamSeasonStats(row);
    const form = teamFormAndSplits(events, teamName);
    return {
      team: text(teamName) || null,
      position: season?.position ?? null,
      points: season?.points ?? null,
      played: season?.played ?? null,
      gf: season?.gf ?? null,
      ga: season?.ga ?? null,
      gd: season?.gd ?? null,
      streak: teamStreak(events, teamName).form || null,
      recentPoints: form.recent.played ? form.recent.points : null,
      home: form.home.played ? form.home : null,
      away: form.away.played ? form.away : null,
      zone: row ? standingsZone(row, { competition, totalTeams: asArray(standingsRows).length || null }) : null
    };
  };
  const a = build(teamA);
  const b = build(teamB);
  const better = (valueA, valueB, lowerWins = false) => {
    if (valueA === null || valueB === null || valueA === valueB) return null;
    return (lowerWins ? valueA < valueB : valueA > valueB) ? "a" : "b";
  };
  const splitLabel = split => split
    ? `${split.won}V ${split.drawn}E ${split.lost}D · ${split.points} pts (${split.played} PJ)`
    : null;
  const rows = [
    { key: "position", label: "Posición", a: a.position, b: b.position, better: better(a.position, b.position, true) },
    { key: "points", label: "Puntos", a: a.points, b: b.points, better: better(a.points, b.points) },
    { key: "streak", label: "Racha (ventana cargada)", a: a.streak, b: b.streak, better: null },
    { key: "recentPoints", label: "Puntos últimos 5 (ventana)", a: a.recentPoints, b: b.recentPoints, better: better(a.recentPoints, b.recentPoints) },
    { key: "gf", label: "Goles a favor", a: a.gf, b: b.gf, better: better(a.gf, b.gf) },
    { key: "ga", label: "Goles en contra", a: a.ga, b: b.ga, better: better(a.ga, b.ga, true) },
    { key: "gd", label: "Diferencia de goles", a: a.gd, b: b.gd, better: better(a.gd, b.gd) },
    { key: "home", label: "En casa (ventana)", a: splitLabel(a.home), b: splitLabel(b.home), better: better(a.home?.pointsPerGame ?? null, b.home?.pointsPerGame ?? null) },
    { key: "away", label: "Fuera (ventana)", a: splitLabel(a.away), b: splitLabel(b.away), better: better(a.away?.pointsPerGame ?? null, b.away?.pointsPerGame ?? null) }
  ];
  return { teams: { a, b }, rows };
}

/* ---------- 44 · Filtro «solo partidos con algo en juego» ---------- */

const STAKES_ZONES = new Set([
  "champions", "champions-playoff", "europa", "conference",
  "promotion", "promotion-playoff", "relegation", "relegation-playoff",
  "knockout", "knockout-playoff", "playoff"
]);

/**
 * Mejora 44 · ¿Hay algo en juego? Orientativo: algún equipo está en zona
 * de título (líder), Europa, ascenso/playoff o descenso según la
 * clasificación pasada. Si falta la fila de algún equipo o la competición
 * no tiene reglas conocidas, hasStakes es null (desconocido), nunca un
 * «no» inventado.
 * -> { hasStakes: true|false|null, reasons: [{ team, zone, label }],
 *      orientative: true, note }
 */
export function matchStakes(event, standingsRows, { competition = null } = {}) {
  const note = "Orientativo según la clasificación actual; no tiene en cuenta distancia de puntos ni jornadas restantes.";
  const rows = asArray(standingsRows);
  const comp = competition || event?.competition || null;
  const reasons = [];
  let unknown = false;
  for (const side of ["home", "away"]) {
    const teamName = event?.[side]?.name;
    const row = teamName ? findStandingRow(rows, teamName) : null;
    if (!row) { unknown = true; continue; }
    if (num(row.position) === 1) {
      reasons.push({ team: teamName, zone: "title", label: "Líder (zona de título)" });
    }
    const zone = standingsZone(row, { competition: comp, totalTeams: rows.length || null });
    if (!zone) { unknown = true; continue; }
    if (zone.zone && STAKES_ZONES.has(zone.zone)) {
      reasons.push({ team: teamName, zone: zone.zone, label: zone.label });
    }
  }
  if (reasons.length) return { hasStakes: true, reasons, orientative: true, note };
  return { hasStakes: unknown ? null : false, reasons, orientative: true, note };
}

/**
 * Mejora 44 · Filtra partidos con algo en juego. `standingsFor` puede ser
 * las filas de una competición o una función (evento) -> filas, para
 * mezclar competiciones. Los de estado desconocido (null) quedan fuera
 * del filtro, pero matchStakes permite declararlos aparte.
 */
export function filterMatchesWithStakes(events, standingsFor) {
  return asArray(events).filter(event => {
    const rows = typeof standingsFor === "function" ? standingsFor(event) : standingsFor;
    return matchStakes(event, rows).hasStakes === true;
  });
}

/* ---------- 45 · Posesión/tiros y estadísticas de partido ---------- */

// Etiquetas en español por clave conocida (normalizada del repo y nombres
// ESPN boxscore). Una estadística desconocida conserva su etiqueta de la
// fuente si la trae; si no, se descarta antes que inventarle nombre.
const MATCH_STAT_LABELS = Object.freeze({
  possession: ["Posesión", "%"],
  possessionpct: ["Posesión", "%"],
  shots: ["Tiros", ""],
  totalshots: ["Tiros", ""],
  shotsontarget: ["Tiros a puerta", ""],
  corners: ["Córneres", ""],
  woncorners: ["Córneres", ""],
  fouls: ["Faltas", ""],
  foulscommitted: ["Faltas", ""],
  yellowcards: ["Tarjetas amarillas", ""],
  redcards: ["Tarjetas rojas", ""],
  saves: ["Paradas", ""],
  passes: ["Pases", ""],
  totalpasses: ["Pases", ""],
  accuratepasses: ["Pases completados", ""],
  passaccuracy: ["Precisión de pase", "%"],
  passpct: ["Precisión de pase", "%"],
  offsides: ["Fueras de juego", ""]
});

const MATCH_STAT_ORDER = [
  "possession", "shots", "shotsontarget", "corners", "fouls",
  "yellowcards", "redcards", "saves", "passes", "accuratepasses",
  "passaccuracy", "offsides"
];

function statKeyOf(rawKey) {
  const compact = normalizedName(rawKey).replace(/[^a-z0-9]/g, "");
  const aliases = {
    possessionpct: "possession", totalshots: "shots", woncorners: "corners",
    foulscommitted: "fouls", totalpasses: "passes", passpct: "passaccuracy"
  };
  return aliases[compact] || compact;
}

function statPair(key, label, unit, homeRaw, awayRaw) {
  const home = num(homeRaw);
  const away = num(awayRaw);
  if (home === null && away === null) return null;
  const display = (value, raw) => value === null ? null
    : (typeof raw === "string" && text(raw) ? text(raw) : String(value));
  return {
    key, label, unit: unit || "",
    home, away,
    homeDisplay: display(home, homeRaw),
    awayDisplay: display(away, awayRaw)
  };
}

/**
 * Mejora 45 · Estadísticas de partido (posesión, tiros…) como pares
 * etiqueta/valor local-visitante, solo si la fuente las trae: array
 * normalizado del repo, objeto { clave: { home, away } } o boxscore ESPN
 * (boxscore.teams[].statistics). Un lado sin dato queda null, nunca 0.
 * Sin estadísticas: [] declarado.
 */
export function matchStatistics(source) {
  if (!source || typeof source !== "object") return [];
  const pairs = new Map();
  const add = (rawKey, rawLabel, homeRaw, awayRaw) => {
    const key = statKeyOf(rawKey);
    const known = MATCH_STAT_LABELS[key] || MATCH_STAT_LABELS[normalizedName(rawKey).replace(/[^a-z0-9]/g, "")];
    const label = known?.[0] || text(rawLabel);
    if (!key || !label || pairs.has(key)) return;
    const pair = statPair(key, label, known?.[1] ?? "", homeRaw, awayRaw);
    if (pair) pairs.set(key, pair);
  };

  const statistics = source.statistics;
  if (Array.isArray(statistics)) {
    for (const item of statistics) {
      if (item && typeof item === "object") add(item.key || item.name, item.label, item.home, item.away);
    }
  } else if (statistics && typeof statistics === "object") {
    for (const [key, value] of Object.entries(statistics)) {
      if (value && typeof value === "object") add(key, value.label, value.home, value.away);
    }
  }

  // Boxscore ESPN: cada equipo trae su lista; se empareja por nombre de
  // estadística y por lado declarado (homeAway o competidores del header).
  const boxscoreTeams = asArray(source.boxscore?.teams);
  if (boxscoreTeams.length) {
    const sideFor = espnSides(source);
    const bySide = { home: new Map(), away: new Map() };
    for (const entry of boxscoreTeams) {
      const side = sideFor(entry);
      if (!side) continue;
      for (const stat of asArray(entry.statistics)) {
        const key = statKeyOf(stat?.name);
        if (key) bySide[side].set(key, stat);
      }
    }
    const keys = new Set([...bySide.home.keys(), ...bySide.away.keys()]);
    for (const key of keys) {
      const home = bySide.home.get(key);
      const away = bySide.away.get(key);
      add(key, home?.label || away?.label,
        home?.displayValue ?? home?.value, away?.displayValue ?? away?.value);
    }
  }

  return [...pairs.values()].sort((a, b) => {
    const rank = key => {
      const index = MATCH_STAT_ORDER.indexOf(key);
      return index === -1 ? MATCH_STAT_ORDER.length : index;
    };
    return rank(a.key) - rank(b.key) || a.label.localeCompare(b.label, "es");
  });
}
