import { eventLocalDay } from "../../domain/sports.js";

/**
 * Presentación de la agenda al estilo Mi Todo: curar antes de mostrar.
 * La vista por defecto es "Destacadas"; el resto sigue accesible en "Todas"
 * o eligiendo una competición concreta. Nada se oculta sin decirlo: los
 * contadores declaran cuántos eventos quedan fuera del filtro actual.
 */

export const FEATURED_COMPETITIONS = Object.freeze([
  "LaLiga",
  "LaLiga Hypermotion",
  "Premier League",
  "UEFA Champions League",
  "UEFA Europa League",
  "UEFA Conference League",
  "Serie A",
  "Bundesliga",
  "Ligue 1",
  "Copa del Rey"
]);

// Menor número = más arriba dentro del día. Lo no listado va después,
// ordenado alfabéticamente, nunca desaparece.
const PRIORITY = new Map([
  ["LaLiga", 10],
  ["UEFA Champions League", 11],
  ["LaLiga Hypermotion", 12],
  ["Copa del Rey", 13],
  ["Supercopa de España", 14],
  ["Premier League", 20],
  ["UEFA Europa League", 21],
  ["UEFA Conference League", 22],
  ["Serie A", 23],
  ["Bundesliga", 24],
  ["Ligue 1", 25],
  ["Liga F", 30],
  ["UEFA Women's Champions League", 31],
  ["NBA", 40],
  ["Liga Endesa ACB", 41],
  ["Euroliga", 42],
  ["FIA Formula One World Championship", 50],
  ["MotoGP", 51],
  ["ATP", 60],
  ["WTA", 61]
]);

export function competitionPriority(name) {
  return PRIORITY.get(name) ?? 100;
}

export function isFeatured(event) {
  return FEATURED_COMPETITIONS.includes(event?.competition);
}

function plain(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function eventMatchesQuery(event, query) {
  const needle = plain(query).trim();
  if (!needle) return true;
  const haystack = plain([
    event.title,
    event.competition,
    event.country,
    event.home?.name,
    event.away?.name,
    event.venue
  ].filter(Boolean).join(" "));
  return needle.split(/\s+/).every(word => haystack.includes(word));
}

/**
 * Filtra eventos de la agenda.
 * mode: "featured" | "all" | nombre exacto de competición.
 * status: "all" | "live" | "scheduled" | "finished".
 */
export function filterAgendaEvents(events, { mode = "featured", sport = "all", query = "", status = "all" } = {}) {
  return (events || []).filter(event => {
    if (sport !== "all" && event.sport !== sport) return false;
    if (mode === "featured" && !isFeatured(event)) return false;
    if (mode !== "featured" && mode !== "all" && event.competition !== mode) return false;
    if (status !== "all" && event.status !== status) return false;
    return eventMatchesQuery(event, query);
  });
}

function byTime(a, b) {
  return (a.startTime || "9999").localeCompare(b.startTime || "9999")
    || String(a.title || "").localeCompare(String(b.title || ""), "es");
}

/**
 * Agrupa por día local y, dentro del día, por competición con prioridad.
 * Devuelve [{ day, total, competitions: [{ name, events }] }].
 */
export function groupAgendaByDay(events) {
  const days = new Map();
  for (const event of events || []) {
    const day = eventLocalDay(event);
    if (!day) continue;
    if (!days.has(day)) days.set(day, new Map());
    const competitions = days.get(day);
    const name = event.competition || "Competición no indicada";
    if (!competitions.has(name)) competitions.set(name, []);
    competitions.get(name).push(event);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, competitions]) => {
      const groups = [...competitions.entries()]
        .map(([name, items]) => ({ name, events: [...items].sort(byTime) }))
        .sort((a, b) => competitionPriority(a.name) - competitionPriority(b.name)
          || a.name.localeCompare(b.name, "es"));
      return { day, total: groups.reduce((sum, group) => sum + group.events.length, 0), competitions: groups };
    });
}

/** Competiciones presentes en los datos, ordenadas por prioridad. */
export function competitionsPresent(events) {
  const names = new Set();
  for (const event of events || []) {
    if (event.competition) names.add(event.competition);
  }
  return [...names].sort((a, b) => competitionPriority(a) - competitionPriority(b)
    || a.localeCompare(b, "es"));
}

/**
 * Selección para Inicio: favoritos y competiciones destacadas próximas,
 * con los directos de esas competiciones primero. Nunca "los cuatro
 * primeros por hora" ni seis partidos de la misma liga de madrugada:
 * máximo dos por competición.
 */
export function homeHighlights(events, { today, isFavorite = () => false, limit = 6, now = Date.now() } = {}) {
  const upcoming = (events || []).filter(event => {
    const day = eventLocalDay(event);
    if (!day || day < today || event.status === "finished" || event.status === "cancelled") return false;
    // Un partido que empezó hace más de 4 horas y no consta en directo
    // ya no es "próximo" aunque la fuente no haya actualizado su estado.
    if (event.status !== "live" && event.startTime && Date.parse(event.startTime) < now - 4 * 3600_000) return false;
    return true;
  });
  const rank = event => {
    if (isFavorite(event)) return 0;
    if (isFeatured(event)) return event.status === "live" ? 1 : 2;
    if (event.status === "live") return 3;
    return 4;
  };
  const sorted = upcoming
    .filter(event => rank(event) < 4)
    .sort((a, b) => rank(a) - rank(b)
      || competitionPriority(a.competition) - competitionPriority(b.competition)
      || byTime(a, b));
  const perCompetition = new Map();
  const selected = [];
  for (const event of sorted) {
    const count = perCompetition.get(event.competition) || 0;
    if (count >= 2) continue;
    perCompetition.set(event.competition, count + 1);
    selected.push(event);
    if (selected.length >= limit) break;
  }
  return selected;
}
