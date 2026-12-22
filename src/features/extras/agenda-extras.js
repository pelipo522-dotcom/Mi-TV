// Mi-TV · Extras de agenda (modelos puros): todo se calcula con los eventos
// ya cargados y las preferencias locales. Nada se inventa: sin dato en la
// ventana cargada, cada función devuelve vacío y un mensaje para declararlo.
// La UI (toasts, tarjetas, menús) la integra el coordinador; aquí solo hay
// modelos y textos listos para mostrar.

import { eventLocalDay } from "../../domain/sports.js";
import { competitionPriority } from "../agenda/agenda-model.js";
import { addDaysISO, localDayISO, yesterdayResults } from "../agenda/today-model.js";
import { buildEventIcs, countdownLabel, eventTitle } from "../share/event-share.js";
import { eventInvolvesTeam, normalizedName } from "./extras-model.js";

const DEFAULT_TIME_ZONE = "Europe/Madrid";
const FOUR_HOURS = 4 * 3600_000;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function list(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

function startMs(event) {
  const time = event?.startTime ? Date.parse(event.startTime) : NaN;
  return Number.isFinite(time) ? time : null;
}

function byStart(a, b) {
  return (startMs(a) ?? Infinity) - (startMs(b) ?? Infinity)
    || competitionPriority(a?.competition) - competitionPriority(b?.competition)
    || eventTitle(a).localeCompare(eventTitle(b), "es");
}

function slug(value) {
  return normalizedName(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "sin-nombre";
}

/** Clave estable de evento, misma convención que alert-service.js. */
export function eventKeyOf(event) {
  return `${text(event?.providerId) || "unknown"}:${text(event?.id) || eventTitle(event)}`;
}

// Favoritos admitidos: [{ type: "team"|"competition"|"league", name }] (la
// forma guardada en el dispositivo), nombres sueltos (equipo) y la lista
// aparte de competiciones favoritas (nombres u objetos con name).
function followedNames(favorites, favoriteCompetitions) {
  const teams = new Set();
  const competitions = new Set();
  for (const item of list(favorites)) {
    if (typeof item === "string") {
      if (normalizedName(item)) teams.add(normalizedName(item));
    } else if (item && typeof item === "object" && normalizedName(item.name)) {
      if (item.type === "competition" || item.type === "league") competitions.add(normalizedName(item.name));
      else teams.add(normalizedName(item.name));
    }
  }
  for (const item of list(favoriteCompetitions)) {
    const name = typeof item === "string" ? item : item?.name;
    if (normalizedName(name)) competitions.add(normalizedName(name));
  }
  return { teams, competitions };
}

function isFollowedWith(event, { teams, competitions }) {
  if (!event) return false;
  if (competitions.size && competitions.has(normalizedName(event.competition))) return true;
  if (!teams.size) return false;
  if ([event.home?.name, event.away?.name].some(name => name && teams.has(normalizedName(name)))) return true;
  // Sin equipos estructurados (p. ej. tenis individual) se mira el título.
  if (!event.home?.name && !event.away?.name) {
    const title = normalizedName(event.title);
    return [...teams].some(name => title.includes(name));
  }
  return false;
}

/** ¿El evento es de un equipo o competición seguidos? */
export function isFollowedEvent(event, favorites, favoriteCompetitions) {
  return isFollowedWith(event, followedNames(favorites, favoriteCompetitions));
}

function validScore(score) {
  if (!score || typeof score !== "object") return null;
  const home = score.home === null || score.home === undefined || score.home === "" ? NaN : Number(score.home);
  const away = score.away === null || score.away === undefined || score.away === "" ? NaN : Number(score.away);
  return Number.isFinite(home) && Number.isFinite(away) ? { home, away } : null;
}

function emittedSet(emittedIds) {
  if (emittedIds instanceof Set) return emittedIds;
  return new Set(list(emittedIds).map(String));
}

// --- 1 · Avisos de gol de favoritos con la app abierta ---------------------

/**
 * Compara dos instantáneas y devuelve avisos de gol nuevos solo en partidos
 * de equipos/competiciones seguidos. Un aviso por lado que marca (si entre
 * refrescos caen dos goles del mismo equipo, `goals` lo declara).
 * options: { favorites, favoriteCompetitions, emittedIds } — también acepta
 * el array de favoritos directamente. Los ids son estables
 * ("<evento>:gol:home:2-1") para no repetir avisos ya emitidos.
 * Sin marcador anterior válido no hay aviso: no se inventa un gol.
 */
export function detectGoalAlerts(previous, current, options = {}) {
  const opts = Array.isArray(options) ? { favorites: options } : (options || {});
  const followed = followedNames(opts.favorites, opts.favoriteCompetitions);
  const emitted = emittedSet(opts.emittedIds);
  const before = new Map(list(previous).map(event => [eventKeyOf(event), event]));
  const alerts = [];

  for (const event of list(current)) {
    if (!isFollowedWith(event, followed)) continue;
    if (!["live", "finished"].includes(event.status)) continue;
    const old = before.get(eventKeyOf(event));
    const oldScore = validScore(old?.score);
    const score = validScore(event.score);
    if (!old || !oldScore || !score) continue;

    for (const side of ["home", "away"]) {
      const goals = score[side] - oldScore[side];
      if (goals <= 0) continue;
      const scoringTeam = text(event[side]?.name);
      if (!scoringTeam) continue;
      const id = `${eventKeyOf(event)}:gol:${side}:${score.home}-${score.away}`;
      if (emitted.has(id)) continue;
      const home = text(event.home?.name) || "Local";
      const away = text(event.away?.name) || "Visitante";
      const competition = text(event.competition);
      alerts.push({
        id,
        type: "goal",
        eventKey: eventKeyOf(event),
        event,
        side,
        scoringTeam,
        goals,
        home,
        away,
        competition: competition || null,
        score,
        previousScore: oldScore,
        text: `¡Gol del ${scoringTeam}! ${home} ${score.home}-${score.away} ${away}`
          + (goals > 1 ? ` (${goals} goles desde la última actualización)` : "")
          + (competition ? ` · ${competition}` : "")
      });
    }
  }
  return alerts;
}

// --- 6 · Buscar equipo y seguirlo ------------------------------------------

/**
 * Índice de equipos únicos desde los eventos cargados (local y visitante).
 * Clave: nombre normalizado + deporte, para no mezclar homónimos de deportes
 * distintos. El escudo solo aparece si la fuente lo trae.
 */
export function buildTeamIndex(events) {
  const index = new Map();
  for (const event of list(events)) {
    for (const team of [event.home, event.away]) {
      const name = text(team?.name);
      if (!name) continue;
      const sport = text(event.sport).toLowerCase() || null;
      const key = `${normalizedName(name)}|${sport || ""}`;
      if (!index.has(key)) {
        index.set(key, {
          key,
          name,
          normalizedName: normalizedName(name),
          teamId: text(team.id) || null,
          sport,
          competition: text(event.competition) || null,
          competitions: [],
          logoUrl: text(team.logoUrl) || null,
          eventCount: 0
        });
      }
      const entry = index.get(key);
      entry.eventCount += 1;
      const competition = text(event.competition);
      if (competition && !entry.competitions.includes(competition)) entry.competitions.push(competition);
      if (!entry.competition && competition) entry.competition = competition;
      if (!entry.logoUrl && text(team.logoUrl)) entry.logoUrl = text(team.logoUrl);
      if (!entry.teamId && text(team.id)) entry.teamId = text(team.id);
    }
  }
  return [...index.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

function teamRelevance(entry, needle) {
  const name = entry.normalizedName;
  if (name === needle) return 0;
  if (name.startsWith(needle)) return 1;
  if (name.split(/\s+/).some(word => word.startsWith(needle))) return 2;
  if (name.includes(needle)) return 3;
  const words = needle.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every(word => name.includes(word))) return 4;
  return null;
}

/**
 * Busca equipos en el índice (o directamente en eventos) sin distinguir
 * acentos ni mayúsculas. Orden por relevancia y, a igualdad, por partidos
 * cargados y nombre. Sin texto devuelve el índice alfabético (para explorar).
 */
export function searchTeams(indexOrEvents, query = "", { limit = 20 } = {}) {
  const index = list(indexOrEvents).some(item => item?.normalizedName && !item?.home && !item?.away)
    ? list(indexOrEvents)
    : buildTeamIndex(indexOrEvents);
  const max = Number.isFinite(Number(limit)) && Number(limit) > 0 ? Math.floor(Number(limit)) : 20;
  const needle = normalizedName(query);
  if (!needle) return index.slice(0, max).map(entry => ({ ...entry, relevance: null }));
  return index
    .map(entry => ({ entry, relevance: teamRelevance(entry, needle) }))
    .filter(item => item.relevance !== null)
    .sort((a, b) => a.relevance - b.relevance
      || b.entry.eventCount - a.entry.eventCount
      || a.entry.name.localeCompare(b.entry.name, "es"))
    .slice(0, max)
    .map(({ entry, relevance }) => ({ ...entry, relevance }));
}

// --- 7+15 · Tarjeta grande de próximo partido ------------------------------

/** Cuenta atrás desglosada; null si no hay hora válida o ya empezó. */
export function countdownBreakdown(startTime, now = Date.now()) {
  const start = startTime instanceof Date ? startTime.getTime()
    : typeof startTime === "number" ? startTime
    : Date.parse(startTime || "");
  const reference = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(start) || !Number.isFinite(reference) || start <= reference) return null;
  const totalMinutes = Math.ceil((start - reference) / 60_000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days) parts.push(days === 1 ? "1 día" : `${days} días`);
  if (hours) parts.push(`${hours} h`);
  if (minutes || !parts.length) parts.push(`${minutes} min`);
  return { days, hours, minutes, totalMinutes, label: `en ${parts.join(" ")}` };
}

function dayState(event, now, timeZone) {
  if (event?.status === "live") return { state: "en-juego", stateLabel: "En juego" };
  const day = eventLocalDay(event, timeZone);
  if (!day) return { state: "sin-hora", stateLabel: "Hora por confirmar" };
  const today = localDayISO(now, timeZone);
  if (day === today) return { state: "hoy", stateLabel: "Hoy" };
  if (day === addDaysISO(today, 1)) return { state: "manana", stateLabel: "Mañana" };
  const diff = Math.round((Date.parse(`${day}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400_000);
  return { state: "proximo", stateLabel: diff > 1 ? `En ${diff} días` : "Próximo" };
}

function upcomingEvents(events, now) {
  return list(events)
    .filter(event => ["scheduled", "live"].includes(event.status))
    .filter(event => {
      const time = startMs(event);
      // En directo manda la fuente; programado hace más de 4 h ya no es próximo.
      return event.status === "live" || time === null || time >= now - FOUR_HOURS;
    })
    .sort(byStart);
}

function matchCard(event, { teamName, isFavorite, now, timeZone }) {
  const { state, stateLabel } = dayState(event, now, timeZone);
  return {
    event,
    teamName: teamName || null,
    isFavorite: Boolean(isFavorite),
    state,
    stateLabel,
    countdown: event.status === "live" ? null : countdownBreakdown(event.startTime, now),
    countdownLabel: countdownLabel(event, now),
    empty: false,
    message: null
  };
}

/**
 * Próximo partido para la tarjeta grande. Por defecto Málaga CF si está entre
 * favoritos o aparece en los eventos cargados; si no tiene próximo partido
 * (o no consta), el favorito más cercano. Con `teamName` explícito solo se
 * busca ese equipo. Sin candidato: { event: null, empty: true, message }.
 */
export function nextMatchCard(events, options = {}) {
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const timeZone = opts.timeZone || DEFAULT_TIME_ZONE;
  const followed = followedNames(opts.favorites, opts.favoriteCompetitions);
  const upcoming = upcomingEvents(events, now);
  const empty = message => ({
    event: null, teamName: null, isFavorite: false, state: null, stateLabel: null,
    countdown: null, countdownLabel: null, empty: true, message
  });

  const explicitTeam = text(opts.teamName);
  if (explicitTeam) {
    const event = upcoming.find(item => eventInvolvesTeam(item, explicitTeam));
    return event
      ? matchCard(event, { teamName: explicitTeam, isFavorite: followed.teams.has(normalizedName(explicitTeam)), now, timeZone })
      : empty(`No consta ningún próximo partido de ${explicitTeam} en la ventana cargada.`);
  }

  const defaultTeam = "Málaga CF";
  const malagaKnown = followed.teams.has(normalizedName(defaultTeam))
    || list(events).some(event => eventInvolvesTeam(event, defaultTeam));
  if (malagaKnown) {
    const event = upcoming.find(item => eventInvolvesTeam(item, defaultTeam));
    if (event) {
      return matchCard(event, {
        teamName: defaultTeam,
        isFavorite: followed.teams.has(normalizedName(defaultTeam)),
        now, timeZone
      });
    }
  }

  const nearest = upcoming.find(event => isFollowedWith(event, followed));
  if (nearest) {
    const teamName = [nearest.home?.name, nearest.away?.name]
      .find(name => name && followed.teams.has(normalizedName(name))) || null;
    return matchCard(nearest, { teamName, isFavorite: true, now, timeZone });
  }
  return empty("No consta ningún próximo partido de tus favoritos en la ventana cargada.");
}

// --- 8 · Resultados de ayer por competición plegables ----------------------

/**
 * Agrupa resultados por competición con id estable para plegar/desplegar.
 * `collapsedIds` (array o Set) marca los grupos plegados; por defecto todos
 * desplegados. Orden por prioridad de competición, como en la agenda.
 */
export function groupResultsByCompetition(events, { collapsedIds, prefix = "resultados" } = {}) {
  const collapsed = emittedSet(collapsedIds);
  const groups = new Map();
  for (const event of list(events)) {
    const competition = text(event.competition) || "Competición no indicada";
    if (!groups.has(competition)) groups.set(competition, []);
    groups.get(competition).push(event);
  }
  return [...groups.entries()]
    .map(([competition, items]) => {
      const id = `${prefix}:${slug(competition)}`;
      const sorted = [...items].sort(byStart);
      return { id, competition, count: sorted.length, events: sorted, collapsed: collapsed.has(id) };
    })
    .sort((a, b) => competitionPriority(a.competition) - competitionPriority(b.competition)
      || a.competition.localeCompare(b.competition, "es"));
}

/**
 * Resultados de ayer (solo "finished" confirmados por la fuente, vía
 * yesterdayResults) agrupados por competición para secciones plegables.
 */
export function yesterdayResultsByCompetition(events, now = Date.now(), options = {}) {
  const opts = options || {};
  const timeZone = opts.timeZone || DEFAULT_TIME_ZONE;
  const day = addDaysISO(localDayISO(now, timeZone), -1);
  const results = yesterdayResults(events, now, { timeZone });
  const groups = groupResultsByCompetition(results, { collapsedIds: opts.collapsedIds, prefix: `ayer:${day}` });
  return {
    day,
    total: results.length,
    groups,
    empty: results.length === 0,
    message: results.length ? null : "No constan resultados de ayer en la ventana cargada."
  };
}

// --- 10 · Calendario mensual con favoritos marcados ------------------------

/**
 * Celdas del mes en semanas de lunes a domingo (incluye días de relleno de
 * los meses vecinos, marcados inMonth: false). Cada celda cuenta partidos de
 * favoritos y el total cargado ese día; hoy va marcado. month: 1-12.
 * Con `teamName` cuenta ese equipo en vez de los favoritos.
 */
export function monthCalendar(events, options = {}) {
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const timeZone = opts.timeZone || DEFAULT_TIME_ZONE;
  const today = localDayISO(now, timeZone);
  const year = Number.isInteger(Number(opts.year)) && Number(opts.year) > 0
    ? Number(opts.year) : Number(today.slice(0, 4));
  const month = Number.isInteger(Number(opts.month)) && Number(opts.month) >= 1 && Number(opts.month) <= 12
    ? Number(opts.month) : Number(today.slice(5, 7));

  const followed = followedNames(opts.favorites, opts.favoriteCompetitions);
  const teamName = text(opts.teamName);
  const isMarked = event => teamName
    ? eventInvolvesTeam(event, teamName)
    : isFollowedWith(event, followed);

  const byDay = new Map();
  for (const event of list(events)) {
    const day = eventLocalDay(event, timeZone);
    if (!day) continue;
    if (!byDay.has(day)) byDay.set(day, { total: 0, marked: [] });
    const bucket = byDay.get(day);
    bucket.total += 1;
    if (isMarked(event)) bucket.marked.push(event);
  }

  const firstISO = `${year}-${String(month).padStart(2, "0")}-01`;
  // getUTCDay: 0 domingo … 6 sábado; se retrocede hasta el lunes de esa semana.
  const firstWeekday = new Date(`${firstISO}T12:00:00Z`).getUTCDay();
  const gridStart = addDaysISO(firstISO, -((firstWeekday + 6) % 7));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const lastISO = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const lastWeekday = new Date(`${lastISO}T12:00:00Z`).getUTCDay();
  const gridEnd = addDaysISO(lastISO, (7 - ((lastWeekday + 6) % 7) - 1));

  const cells = [];
  for (let day = gridStart; day <= gridEnd; day = addDaysISO(day, 1)) {
    const bucket = byDay.get(day) || { total: 0, marked: [] };
    const markedEvents = [...bucket.marked].sort(byStart);
    cells.push({
      dateISO: day,
      day: Number(day.slice(8, 10)),
      inMonth: day.slice(0, 7) === firstISO.slice(0, 7),
      isToday: day === today,
      isWeekend: [0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay()),
      favoriteCount: markedEvents.length,
      totalCount: bucket.total,
      hasFavorite: markedEvents.length > 0,
      events: markedEvents
    });
  }
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));

  const label = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${firstISO}T12:00:00Z`));
  return {
    year,
    month,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    weekdays: ["L", "M", "X", "J", "V", "S", "D"],
    weeks,
    cells,
    favoriteDays: cells.filter(cell => cell.inMonth && cell.hasFavorite).length,
    totalFavoriteEvents: cells.filter(cell => cell.inMonth).reduce((sum, cell) => sum + cell.favoriteCount, 0)
  };
}

// --- 25 · Modo «solo mi equipo» --------------------------------------------

// Nombre "corto" para buscar en titulares: "Málaga CF" -> "malaga".
function coreTeamName(teamName) {
  return normalizedName(teamName)
    .replace(/\b(cf|fc|cd|ud|sd|rcd|club de futbol|futbol club)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function newsMentionsTeam(item, teamName) {
  const haystack = normalizedName(`${item?.title || ""} ${item?.summary || ""}`);
  if (!haystack) return false;
  const full = normalizedName(teamName);
  if (full && haystack.includes(full)) return true;
  const core = coreTeamName(teamName);
  // El nombre corto solo vale si es distintivo (evita "real", "atletico"…).
  return core.length >= 4 && new RegExp(`(^|[^a-z0-9])${core.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(haystack);
}

/**
 * Filtra eventos y noticias de un equipo. Acepta { events, news, teamName }
 * o (events, news, teamName). Si no hay nada, `empty` y `message` lo
 * declaran: la UI no debe fingir contenido de otros equipos.
 */
export function onlyMyTeam(eventsOrOptions, newsArg, teamNameArg) {
  const opts = Array.isArray(eventsOrOptions) || eventsOrOptions == null
    ? { events: eventsOrOptions, news: newsArg, teamName: teamNameArg }
    : eventsOrOptions;
  const teamName = text(opts?.teamName);
  if (!teamName) {
    return {
      teamName: null, events: [], news: [], hasEvents: false, hasNews: false,
      empty: true, message: "Elige un equipo para activar el modo «solo mi equipo»."
    };
  }
  const events = list(opts.events)
    .filter(event => eventInvolvesTeam(event, teamName)
      || normalizedName(event.title).includes(normalizedName(teamName)))
    .sort(byStart);
  const news = list(opts.news).filter(item => newsMentionsTeam(item, teamName));
  const empty = events.length === 0 && news.length === 0;
  return {
    teamName,
    events,
    news,
    hasEvents: events.length > 0,
    hasNews: news.length > 0,
    empty,
    message: empty
      ? `No consta ningún partido ni noticia de ${teamName} en los datos cargados.`
      : null
  };
}

// --- 26 · Aviso de partido en abierto --------------------------------------

function watchOptionsOf(result) {
  if (Array.isArray(result)) return result.filter(Boolean);
  if (result && typeof result === "object" && Array.isArray(result.options)) return result.options.filter(Boolean);
  return [];
}

/**
 * Avisos de partido en abierto: solo gratis CONFIRMADO en España según las
 * opciones de visionado existentes. Una opción «comprobar» nunca genera
 * aviso de confirmado. Un aviso por partido (id estable) y ninguno si su id
 * ya está en `emittedIds`.
 */
export function freeMatchAlerts(events, watchOptionsFor, options = {}) {
  if (typeof watchOptionsFor !== "function") {
    throw new TypeError("freeMatchAlerts necesita una función watchOptionsFor(event).");
  }
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const emitted = emittedSet(opts.emittedIds);
  const alerts = [];

  for (const event of list(events)) {
    if (!["scheduled", "live"].includes(event.status)) continue;
    const time = startMs(event);
    if (event.status !== "live" && time !== null && time < now - FOUR_HOURS) continue;
    const confirmed = watchOptionsOf(watchOptionsFor(event))
      .filter(option => option?.accessType === "gratis"
        && option?.spainAccess === "si"
        && option?.recommended !== false);
    if (!confirmed.length) continue;
    const id = `gratis-confirmado:${eventKeyOf(event)}`;
    if (emitted.has(id)) continue;
    const services = [...new Set(confirmed.map(option => text(option.service)).filter(Boolean))];
    alerts.push({
      id,
      type: "free-confirmed",
      eventKey: eventKeyOf(event),
      event,
      services,
      startTime: event.startTime || null,
      text: `Partido en abierto: ${eventTitle(event)} se puede ver gratis en España`
        + (services.length ? ` en ${services.join(", ")}` : "")
        + (text(event.competition) ? ` · ${text(event.competition)}` : "")
        + "."
    });
  }
  return alerts.sort((a, b) => byStart(a.event, b.event));
}

// --- 28 · Exportar agenda de favoritos a Apple Calendar de una vez ---------

/**
 * Un único .ics con todos los próximos partidos de favoritos, reutilizando
 * buildEventIcs (VALARM, UID estables, duración estimada declarada y
 * «Dónde verlo» si watchOptionsFor lo aporta).
 * Devuelve { ics, filename, included, rejected, count, message }.
 * Los partidos seguidos sin hora confirmada (o aplazados, o ya pasados) van
 * a `rejected` con su motivo: no se inventa una hora. Sin incluidos,
 * ics es null y message lo declara.
 */
export function buildFavoritesIcs(events, options = {}) {
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const followed = followedNames(opts.favorites, opts.favoriteCompetitions);
  const included = [];
  const rejected = [];
  const seen = new Set();

  const candidates = list(events)
    .filter(event => isFollowedWith(event, followed))
    .filter(event => ["scheduled", "live", "postponed"].includes(event.status))
    .sort(byStart);

  for (const event of candidates) {
    const key = eventKeyOf(event);
    if (seen.has(key)) continue;
    seen.add(key);
    if (event.status === "postponed") {
      rejected.push({ event, reason: "Aplazado según la fuente: la hora no está confirmada." });
      continue;
    }
    const time = startMs(event);
    if (time === null) {
      rejected.push({ event, reason: "Sin hora de inicio confirmada en la fuente." });
      continue;
    }
    if (event.status !== "live" && time < now) {
      rejected.push({ event, reason: "La hora de inicio ya ha pasado." });
      continue;
    }
    included.push(event);
  }

  if (!included.length) {
    return {
      ics: null,
      filename: "mi-tv-favoritos.ics",
      included,
      rejected,
      count: 0,
      message: "No hay próximos partidos de favoritos con hora confirmada para exportar."
    };
  }

  const vevents = included.map(event => {
    let watchOptions;
    if (typeof opts.watchOptionsFor === "function") {
      try { watchOptions = opts.watchOptionsFor(event); } catch { watchOptions = undefined; }
    }
    const single = buildEventIcs(event, {
      watchOptions,
      now: opts.now,
      alarmMinutes: opts.alarmMinutes
    });
    const start = single.indexOf("BEGIN:VEVENT");
    const end = single.indexOf("END:VEVENT") + "END:VEVENT".length;
    return single.slice(start, end);
  });

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mi-TV//Agenda de favoritos//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...vevents,
    "END:VCALENDAR"
  ].join("\r\n") + "\r\n";

  return {
    ics,
    filename: "mi-tv-favoritos.ics",
    included,
    rejected,
    count: included.length,
    message: rejected.length
      ? `${included.length} partidos exportados; ${rejected.length} sin hora confirmada quedaron fuera.`
      : null
  };
}

// --- 35 · MotoGP/F1 por sesiones con cuenta atrás --------------------------

const MOTOR_SPORTS = new Set(["formula1", "motogp"]);

function sessionLabel(event) {
  const title = text(event.title);
  const parts = title.split(/\s+[-–—:]\s+/).map(part => part.trim()).filter(Boolean);
  if (parts.length > 1) return parts[parts.length - 1];
  return text(event.round) || title || "Sesión";
}

function grandPrixLabel(event) {
  const title = text(event.title);
  const parts = title.split(/\s+[-–—:]\s+/).map(part => part.trim()).filter(Boolean);
  if (parts.length > 1) return parts.slice(0, -1).join(" - ");
  return text(event.round) || text(event.competition) || title || "Gran Premio";
}

/**
 * Sesiones próximas de MotoGP y F1 desde los eventos cargados, agrupadas por
 * Gran Premio, con cuenta atrás por sesión y la próxima sesión destacada.
 * Las sesiones sin hora van al final de su grupo y se declaran sin cuenta
 * atrás; las ya terminadas no aparecen.
 */
export function motorSessions(events, options = {}) {
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const timeZone = opts.timeZone || DEFAULT_TIME_ZONE;

  const sessions = list(events)
    .filter(event => MOTOR_SPORTS.has(text(event.sport).toLowerCase()))
    .filter(event => ["scheduled", "live"].includes(event.status))
    .filter(event => {
      const time = startMs(event);
      return event.status === "live" || time === null || time >= now - FOUR_HOURS;
    })
    .sort(byStart)
    .map(event => {
      const { state, stateLabel } = dayState(event, now, timeZone);
      return {
        event,
        sport: text(event.sport).toLowerCase(),
        label: sessionLabel(event),
        grandPrix: grandPrixLabel(event),
        competition: text(event.competition) || null,
        startTime: event.startTime || null,
        state,
        stateLabel,
        countdown: event.status === "live" ? null : countdownBreakdown(event.startTime, now),
        countdownLabel: countdownLabel(event, now)
      };
    });

  const groups = new Map();
  for (const session of sessions) {
    const key = `${session.sport}|${normalizedName(session.grandPrix)}`;
    if (!groups.has(key)) {
      groups.set(key, {
        id: `motor:${slug(session.sport)}:${slug(session.grandPrix)}`,
        sport: session.sport,
        label: session.grandPrix,
        competition: session.competition,
        sessions: []
      });
    }
    groups.get(key).sessions.push(session);
  }

  const groupList = [...groups.values()]
    .map(group => ({ ...group, nextSession: group.sessions[0] || null }))
    .sort((a, b) => byStart(a.nextSession.event, b.nextSession.event));

  return {
    groups: groupList,
    sessions,
    next: sessions[0] || null,
    empty: sessions.length === 0,
    message: sessions.length ? null : "No constan sesiones próximas de MotoGP ni de Fórmula 1 en la ventana cargada."
  };
}

// --- 36 · Seguir a Alcaraz --------------------------------------------------

/**
 * Partidos de Carlos Alcaraz en la ventana cargada: próximos (incluido en
 * juego) y resultados finalizados. Solo tenis; si no consta ninguno se
 * declara, no se rellena con otros tenistas.
 */
export function alcarazEvents(events, options = {}) {
  const player = text(options?.player) || "Carlos Alcaraz";
  const needle = normalizedName(player);
  const surname = needle.split(/\s+/).pop();
  const matches = list(events).filter(event => {
    if (text(event.sport).toLowerCase() !== "tennis") return false;
    const names = [event.home?.name, event.away?.name].map(name => normalizedName(name));
    if (names.some(name => name === needle || name.endsWith(` ${surname}`))) return true;
    return normalizedName(event.title).includes(needle);
  });
  const upcoming = matches
    .filter(event => ["scheduled", "live"].includes(event.status))
    .sort(byStart);
  const results = matches
    .filter(event => event.status === "finished")
    .sort((a, b) => byStart(b, a));
  const empty = upcoming.length === 0 && results.length === 0;
  return {
    player,
    upcoming,
    results,
    events: [...upcoming, ...results],
    empty,
    message: empty ? `No consta ningún partido de ${player} en la ventana cargada.` : null
  };
}

// --- 43 · Multipantalla de marcadores --------------------------------------

function liveMinute(event) {
  const period = text(event?.score?.period);
  const fromPeriod = period.match(/^(\d{1,3})\s*['′]?$/);
  if (fromPeriod) return Number(fromPeriod[1]);
  const minutes = list(event?.incidents)
    .map(incident => Number(incident?.minute))
    .filter(minute => Number.isFinite(minute) && minute >= 0);
  return minutes.length ? Math.max(...minutes) : null;
}

/**
 * Partidos en juego de favoritos para la multipantalla, con marcador y
 * minuto/estado solo si la fuente los trae. `limit` configurable (defecto
 * 4); los que quedan fuera se cuentan en hiddenCount, no desaparecen en
 * silencio.
 */
export function liveFavoritesScoreboard(events, options = {}) {
  const opts = options || {};
  const followed = followedNames(opts.favorites, opts.favoriteCompetitions);
  const limit = Number.isFinite(Number(opts.limit)) && Number(opts.limit) >= 0
    ? Math.floor(Number(opts.limit)) : 4;

  const live = list(events)
    .filter(event => event.status === "live" && isFollowedWith(event, followed))
    .sort((a, b) => {
      const rank = event => [event.home?.name, event.away?.name]
        .some(name => name && followed.teams.has(normalizedName(name))) ? 0 : 1;
      return rank(a) - rank(b) || byStart(a, b);
    });

  const items = live.slice(0, limit).map(event => {
    const score = validScore(event.score);
    const minute = liveMinute(event);
    const period = text(event.score?.period);
    return {
      event,
      eventKey: eventKeyOf(event),
      home: text(event.home?.name) || null,
      away: text(event.away?.name) || null,
      title: eventTitle(event),
      competition: text(event.competition) || null,
      sport: text(event.sport).toLowerCase() || null,
      score,
      scoreLabel: score ? `${score.home}-${score.away}` : "Marcador no disponible",
      minute,
      statusLabel: minute !== null ? `${minute}'` : (period || "En directo")
    };
  });

  return {
    items,
    total: live.length,
    hiddenCount: live.length - items.length,
    empty: live.length === 0,
    message: live.length ? null : "No hay partidos en juego de tus favoritos ahora mismo."
  };
}

// --- 49 · Acciones de mantener pulsado -------------------------------------

/**
 * Acciones rápidas de un partido según su estado. Se devuelven siempre las
 * cinco, con `enabled` y `reason` cuando no aplican, para que la UI decida
 * si las oculta o las muestra atenuadas explicando el porqué.
 * options: { isFavoriteTeam, isSaved, now }
 */
export function quickActionsForEvent(event, options = {}) {
  const opts = options || {};
  const now = Number.isFinite(Number(opts.now)) ? Number(opts.now) : Date.now();
  const status = text(event?.status) || "unknown";
  const time = startMs(event);
  const teams = [text(event?.home?.name), text(event?.away?.name)].filter(Boolean);

  let porra = { enabled: true, reason: null };
  let calendar = { enabled: true, reason: null };
  if (status === "live") {
    porra = { enabled: false, reason: "La porra se cierra cuando empieza el partido." };
    calendar = { enabled: false, reason: "El partido ya está en juego." };
  } else if (status === "finished") {
    porra = { enabled: false, reason: "El partido ya ha terminado." };
    calendar = { enabled: false, reason: "El partido ya ha terminado." };
  } else if (status === "cancelled") {
    porra = { enabled: false, reason: "El partido está cancelado según la fuente." };
    calendar = { enabled: false, reason: "El partido está cancelado según la fuente." };
  } else if (status === "postponed") {
    calendar = { enabled: false, reason: "Aplazado: la hora no está confirmada." };
  } else if (status !== "scheduled") {
    porra = { enabled: false, reason: "La fuente no confirma el estado del partido." };
    calendar = { enabled: false, reason: "La fuente no confirma el estado del partido." };
  } else if (time === null) {
    calendar = { enabled: false, reason: "Sin hora de inicio confirmada." };
  } else if (time < now) {
    porra = { enabled: false, reason: "La hora de inicio ya ha pasado." };
    calendar = { enabled: false, reason: "La hora de inicio ya ha pasado." };
  }

  return [
    { id: "porra", label: "Hacer porra", ...porra },
    { id: "calendario", label: "Añadir al calendario", ...calendar },
    { id: "compartir", label: "Compartir", enabled: true, reason: null },
    {
      id: opts.isSaved ? "quitar-guardado" : "guardar",
      label: opts.isSaved ? "Quitar de guardados" : "Guardar",
      enabled: true,
      reason: null
    },
    {
      id: opts.isFavoriteTeam ? "dejar-de-seguir-equipo" : "seguir-equipo",
      label: opts.isFavoriteTeam ? "Dejar de seguir equipo" : "Seguir equipo",
      enabled: teams.length > 0,
      reason: teams.length ? null : "La fuente no indica los equipos de este evento.",
      teams
    }
  ];
}
