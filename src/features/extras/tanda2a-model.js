// Tanda 2A (0.8.0): calendario de temporada por equipo, estadísticas en
// directo de la fuente, clasificación provisional calculada y nuevas
// competiciones. Funciones puras + fetch estructurado; nada inventado:
// si la fuente no da un dato, el resultado lo declara.
//
// Verificación 2026-12-24 (búsqueda/páginas de la fuente):
// - ESPN: endpoint de calendario por equipo
//   /{sport}/{league}/teams/{id}/schedule (con fixture=true devuelve los
//   próximos; sin él, los jugados) y resumen /{sport}/{league}/summary
//   ?event={id} con boxscore. UFC va como mma/ufc; golf femenino LPGA;
//   NWSL como soccer/usa.nwsl.
// - TheSportsDB: Liga ASOBAL id 4534 (balonmano, temporada 2026-2027 con
//   partidos reales) y Segunda Federación grupos 1-5 ids 5087, 5089,
//   5090, 5091, 5092 (páginas de liga verificadas). La clave gratuita
//   capa a 3 partidos/día/liga: cobertura parcial declarada.
// - Sin fuente buena verificada: Primera Federación Femenina y ciclismo
//   más allá de la próxima cita UCI ya existente; se declaran, no se
//   fingen. Golf ya tenía PGA/DP World; se suma LPGA.

import { fetchWithTimeout } from "../../data/providers/http-cache.js";

export const TANDA2A_VERIFIED_AT = "2026-12-24";

export const NEW_COMPETITIONS_NOTE =
  "Nuevas competiciones 0.8.0: Segunda Federación (5 grupos, TheSportsDB, máximo 3 partidos/día/grupo: parcial), Liga ASOBAL de balonmano (TheSportsDB, parcial), UFC y LPGA y NWSL femenina (ESPN). Fútbol femenino ya incluía Liga F, Women's Super League y Champions femenina. Ciclismo sigue solo con la próxima cita UCI World Tour (la fuente gratuita no da el calendario completo) y no consta fuente buena para Primera Federación Femenina: no se inventan.";

const norm = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const sameTeamName = (a, b) => !!norm(a) && norm(a) === norm(b);

/* ---------- Calendario de temporada por equipo ---------- */

// Localiza en los eventos cargados la identidad ESPN de un favorito
// (id de equipo + código de liga) para pedir su calendario completo.
export function espnTeamIdentity(events, teamName) {
  for (const event of events || []) {
    if (event.providerId !== "espn" || !event.leagueCode) continue;
    for (const side of [event.home, event.away]) {
      if (side?.id && sameTeamName(side.name, teamName)) {
        return { teamId: String(side.id), leagueCode: event.leagueCode, sport: event.sport, competition: event.competition, name: side.name };
      }
    }
  }
  return null;
}

export function espnTeamScheduleUrls(identity) {
  const sport = identity.sport === "football" ? "soccer" : identity.sport === "american-football" ? "football" : identity.sport;
  const base = `https://site.api.espn.com/apis/site/v2/sports/${sport}/${identity.leagueCode}/teams/${identity.teamId}/schedule`;
  return { played: base, upcoming: `${base}?fixture=true` };
}

// Parsea la respuesta de schedule de ESPN a eventos simples. Solo lo que
// trae la fuente; marcadores solo si vienen.
export function parseEspnTeamSchedule(json, identity) {
  const events = Array.isArray(json?.events) ? json.events : [];
  return events.map(event => {
    const comp = Array.isArray(event?.competitions) ? event.competitions[0] : null;
    const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
    const home = competitors.find(c => c.homeAway === "home") || competitors[0] || null;
    const away = competitors.find(c => c.homeAway === "away") || competitors[1] || null;
    const nameOf = c => c?.team?.displayName || c?.team?.name || null;
    const scoreOf = c => {
      const v = c?.score?.value ?? c?.score;
      const n = v === null || v === undefined || v === "" ? null : Number(v);
      return Number.isFinite(n) ? n : null;
    };
    const state = event?.status?.type?.state;
    return {
      id: String(event?.id || ""),
      date: event?.date && !Number.isNaN(Date.parse(event.date)) ? new Date(event.date).toISOString() : null,
      home: nameOf(home), away: nameOf(away),
      homeScore: scoreOf(home), awayScore: scoreOf(away),
      status: state === "in" ? "live" : state === "post" || event?.status?.type?.completed ? "finished" : "scheduled",
      competition: identity?.competition || null,
      venue: comp?.venue?.fullName || null
    };
  }).filter(e => e.id && (e.home || e.away))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

// Ventana real del calendario devuelto: para declarar si es temporada
// completa o solo una ventana. No se afirma completitud sin evidencia:
// "completa" solo si hay jugados y próximos y el rango cubre >= 5 meses.
export function calendarWindow(events) {
  const dated = (events || []).filter(e => e.date);
  if (!dated.length) return { count: 0, from: null, to: null, played: 0, upcoming: 0, looksComplete: false,
    note: "La fuente no ha devuelto partidos de calendario para este equipo en esta consulta." };
  const from = dated[0].date, to = dated[dated.length - 1].date;
  const played = dated.filter(e => e.status === "finished").length;
  const upcoming = dated.length - played;
  const months = (Date.parse(to) - Date.parse(from)) / (30.44 * 86_400_000);
  const looksComplete = played > 0 && upcoming > 0 && months >= 5;
  return { count: dated.length, from, to, played, upcoming, looksComplete,
    note: looksComplete
      ? `Calendario de temporada según la fuente: ${dated.length} partidos (${played} jugados, ${upcoming} por jugar) entre el ${from.slice(0, 10)} y el ${to.slice(0, 10)}. Si la fuente añade jornadas o copas después, se verán al recargar.`
      : `Ventana real devuelta por la fuente (no consta temporada completa): ${dated.length} partidos entre el ${from.slice(0, 10)} y el ${to.slice(0, 10)}. No se afirma que sea todo el calendario.` };
}

export async function fetchTeamSeasonCalendar(events, teamName, { fetchImpl = fetch } = {}) {
  const identity = espnTeamIdentity(events, teamName);
  if (!identity) {
    return { status: "no-data", identity: null, events: [], window: calendarWindow([]),
      message: `No consta identidad ESPN de «${teamName}» en la ventana cargada (puede jugar en una competición de TheSportsDB, cuya clave gratuita solo da próximos/últimos partidos). Su calendario se ve en su ficha de Buscar; no se inventa una temporada completa.` };
  }
  const urls = espnTeamScheduleUrls(identity);
  const results = await Promise.allSettled([urls.played, urls.upcoming].map(async url => {
    const response = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 12_000, fetchImpl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }));
  const merged = new Map();
  let failures = 0;
  for (const result of results) {
    if (result.status !== "fulfilled") { failures++; continue; }
    for (const event of parseEspnTeamSchedule(result.value, identity)) merged.set(event.id, event);
  }
  const list = [...merged.values()].sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  if (!list.length) {
    return { status: failures === 2 ? "error" : "no-data", identity, events: [], window: calendarWindow([]),
      message: failures === 2
        ? `ESPN no respondió al pedir el calendario de ${identity.name}. Inténtalo de nuevo; no se muestra ningún calendario inventado.`
        : `ESPN respondió pero no devolvió partidos en el calendario de ${identity.name} (${identity.competition}).` };
  }
  const window = calendarWindow(list);
  return { status: "ok", identity, events: list, window,
    message: failures ? `Calendario parcial: una de las dos consultas (jugados/próximos) falló. ${window.note}` : window.note };
}

/* ---------- Estadísticas en directo (summary de ESPN) ---------- */

const STAT_LABELS_ES = {
  possessionPct: "Posesión %", totalShots: "Tiros", shotsOnTarget: "Tiros a puerta",
  wonCorners: "Córneres", foulsCommitted: "Faltas", yellowCards: "Amarillas",
  redCards: "Rojas", saves: "Paradas", offsides: "Fueras de juego",
  totalPasses: "Pases", accuratePasses: "Pases buenos", passPct: "Precisión de pase",
  fieldGoalsMade: "Tiros de campo", rebounds: "Rebotes", assists: "Asistencias",
  steals: "Robos", blocks: "Tapones", turnovers: "Pérdidas"
};

// boxscore.teams[].statistics[{name,label,displayValue}] alineado
// local/visitante. Solo valores que trae la fuente.
export function parseEspnSummaryStats(json) {
  const teams = Array.isArray(json?.boxscore?.teams) ? json.boxscore.teams : [];
  if (teams.length < 2) return [];
  const [a, b] = teams;
  const byName = team => new Map((Array.isArray(team?.statistics) ? team.statistics : [])
    .filter(s => s?.name).map(s => [s.name, s]));
  const mapA = byName(a), mapB = byName(b);
  const rows = [];
  for (const [name, statA] of mapA) {
    const statB = mapB.get(name);
    if (!statB) continue;
    const home = statA.displayValue ?? statA.value ?? null;
    const away = statB.displayValue ?? statB.value ?? null;
    if (home === null || away === null || home === "" || away === "") continue;
    rows.push({ name, label: STAT_LABELS_ES[name] || statA.label || name, home: String(home), away: String(away) });
  }
  return rows;
}

export async function fetchLiveMatchStats(event, { fetchImpl = fetch } = {}) {
  if (!event || event.providerId !== "espn" || !event.leagueCode || !event.id) {
    return { status: "no-data", rows: [],
      message: "Estadísticas en directo solo donde la fuente las facilita: este partido no viene de ESPN, y TheSportsDB gratuito no publica estadísticas en vivo. No se estiman." };
  }
  const sport = event.sport === "football" ? "soccer" : event.sport === "american-football" ? "football" : event.sport;
  const url = `https://site.api.espn.com/apis/site/v2/sports/${sport}/${event.leagueCode}/summary?event=${encodeURIComponent(event.id)}`;
  try {
    const response = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 12_000, fetchImpl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = parseEspnSummaryStats(await response.json());
    return rows.length
      ? { status: "ok", rows, message: "Estadísticas del resumen oficial de ESPN para este partido; se actualizan al volver a consultar." }
      : { status: "no-data", rows: [], message: "ESPN no ha publicado estadísticas de este partido todavía (suele aparecer con el partido en juego o al terminar). No se inventan." };
  } catch (error) {
    return { status: "error", rows: [], message: `No se pudieron consultar las estadísticas en ESPN (${error.message || "error de red"}). Puedes reintentarlo.` };
  }
}

/* ---------- Clasificación provisional calculada ---------- */

// Suma los marcadores EN VIVO a la tabla publicada y reordena por
// puntos, diferencia y goles a favor (desempates oficiales tipo
// enfrentamiento directo NO se aplican: se declara). Solo partidos en
// vivo con marcador y equipos presentes en la tabla.
export function provisionalStandings(rows, liveEvents) {
  const table = (rows || []).map(row => ({
    position: row.position ?? null,
    name: row.team?.name || row.team || "",
    played: row.played ?? 0, won: row.won ?? 0, drawn: row.drawn ?? 0, lost: row.lost ?? 0,
    gf: row.gf ?? 0, ga: row.ga ?? 0, gd: row.gd ?? ((row.gf ?? 0) - (row.ga ?? 0)),
    points: row.points ?? 0, live: false
  })).filter(r => r.name);
  const byName = new Map(table.map(r => [norm(r.name), r]));
  let applied = 0;
  for (const event of liveEvents || []) {
    if (event.status !== "live" || !event.score) continue;
    const home = byName.get(norm(event.home?.name));
    const away = byName.get(norm(event.away?.name));
    const hs = event.score.home, as = event.score.away;
    if (!home || !away || hs === null || hs === undefined || as === null || as === undefined) continue;
    home.played++; away.played++;
    home.gf += hs; home.ga += as; away.gf += as; away.ga += hs;
    home.gd = home.gf - home.ga; away.gd = away.gf - away.ga;
    home.live = away.live = true;
    if (hs > as) { home.won++; home.points += 3; away.lost++; }
    else if (hs < as) { away.won++; away.points += 3; home.lost++; }
    else { home.drawn++; away.drawn++; home.points++; away.points++; }
    applied++;
  }
  const sorted = [...table].sort((a, b) =>
    b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name, "es"));
  sorted.forEach((row, i) => { row.provisionalPosition = i + 1; });
  return {
    rows: sorted, applied,
    note: applied
      ? `Clasificación PROVISIONAL calculada por Mi TV: tabla publicada por la fuente más ${applied} marcador(es) en vivo como si terminaran ahora. Desempates solo por diferencia y goles a favor (sin enfrentamiento directo). Si la fuente ya incluyó esos partidos en su tabla, esta suma los contaría dos veces: contrástala con la tabla oficial de arriba.`
      : "Sin partidos en vivo de esta competición en la ventana cargada: no hay provisional que calcular."
  };
}
