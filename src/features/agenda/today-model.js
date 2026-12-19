// Modelo de la sección «Hoy»: funciones puras sobre la lista de eventos ya
// cargada. No piden red ni inventan resultados: si un evento no consta como
// finalizado, no aparece como resultado.
//
// Ventana de pasado que trae la carga actual (revisado 2026-12-19):
// main.js pide getAgenda({ from: selectedDate, to: selectedDate + 29 días }),
// con selectedDate = hoy al abrir. Cada proveedor recorta así:
// - ESPN pide los meses completos que cubren la ventana, pero luego descarta
//   lo anterior a `from` 00:00 UTC − 36 h. Con from = hoy eso conserva todo
//   ayer (y parte de anteayer)… salvo el día 1 de mes: ayer pertenece al mes
//   anterior, que no se pide, y «ayer» queda vacío por ESPN.
// - TheSportsDB (ACB, Euroliga, motor, ciclismo) pide día a día desde `from`:
//   nunca trae ayer. Además marca los eventos pasados sin estado oficial como
//   "unknown", no "finished", así que tampoco contarían como resultados.
// - OpenF1, Jolpica y OpenLigaDB descargan la temporada/año y recortan a
//   `from` − 36 h: ayer sí viene, también a principios de mes/año (Jolpica
//   pide el año de from−36 h; OpenF1 solo los años de from y to, así que el
//   1 de enero pierde el 31 de diciembre).
// Para cubrir «ayer» siempre, la integración debería pedir la agenda desde
// ayer (from = addDays(selectedDate, -1), to = selectedDate + 28 para seguir
// en 30 días) o hacer una segunda petición corta para ayer; con eso ESPN
// pide también el mes anterior cuando hace falta y TheSportsDB incluye el
// día de ayer. Ojo: los proveedores tienen topes de ventana de 30 días
// (ESPN monthsInRange y TheSportsDB buildDateRange), así que from=ayer con
// to=hoy+29 serían 31 días y el último día se recortaría en silencio.

import { eventLocalDay } from "../../domain/sports.js";
import { competitionPriority } from "./agenda-model.js";

const DEFAULT_TIME_ZONE = "Europe/Madrid";
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function validDateOnly(value) {
  if (typeof value !== "string" || !DATE_ONLY.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

/** Día local (YYYY-MM-DD) de un instante en la zona de la agenda. */
export function localDayISO(now = Date.now(), timeZone = DEFAULT_TIME_ZONE) {
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) {
    throw new TypeError("El instante de referencia no es una fecha válida.");
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

/** Suma días a un YYYY-MM-DD sin depender de la zona del dispositivo. */
export function addDaysISO(dateISO, amount) {
  const day = validDateOnly(dateISO);
  if (!day) throw new TypeError(`Fecha no válida (se espera YYYY-MM-DD): ${dateISO}`);
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function startMs(event) {
  const time = event?.startTime ? Date.parse(event.startTime) : NaN;
  return Number.isFinite(time) ? time : null;
}

// Cronológico; sin hora al final. Desempate por prioridad de competición y
// título, como en agenda-model, para que el orden sea estable y predecible.
function byTimeThenPriority(a, b) {
  const aTime = startMs(a);
  const bTime = startMs(b);
  if (aTime !== null && bTime !== null && aTime !== bTime) return aTime - bTime;
  if (aTime !== null && bTime === null) return -1;
  if (aTime === null && bTime !== null) return 1;
  return competitionPriority(a?.competition) - competitionPriority(b?.competition)
    || String(a?.title || "").localeCompare(String(b?.title || ""), "es");
}

/**
 * Eventos de un día local concreto, ordenados por hora.
 * dateISO: "YYYY-MM-DD" en la zona de la agenda (Europe/Madrid por defecto).
 */
export function eventsForDay(events, dateISO, { timeZone = DEFAULT_TIME_ZONE } = {}) {
  const day = validDateOnly(dateISO);
  if (!day) throw new TypeError(`Fecha no válida (se espera YYYY-MM-DD): ${dateISO}`);
  return (Array.isArray(events) ? events : [])
    .filter(event => eventLocalDay(event, timeZone) === day)
    .sort(byTimeThenPriority);
}

/**
 * Resultados de ayer: solo eventos que la fuente marca "finished" cuyo día
 * local es ayer respecto a `now`. Un evento pasado con estado "unknown" no
 * se presenta como resultado porque la fuente no lo ha confirmado.
 */
export function yesterdayResults(events, now = Date.now(), { timeZone = DEFAULT_TIME_ZONE } = {}) {
  const yesterday = addDaysISO(localDayISO(now, timeZone), -1);
  return eventsForDay(events, yesterday, { timeZone })
    .filter(event => event.status === "finished");
}

/**
 * Últimos eventos finalizados agrupados por competición, del más reciente al
 * más antiguo dentro de cada grupo, con un máximo por competición.
 * Es una aproximación honesta a «la última jornada»: la ventana cargada y el
 * campo round de las fuentes no garantizan la jornada oficial completa, así
 * que la UI debería titularlo «Últimos resultados» y no «Jornada N».
 * Devuelve [{ competition, events, latestStartTime }] ordenado por prioridad
 * de competición. perCompetition: número u objeto { perCompetition }.
 */
export function lastRoundByCompetition(events, options = {}) {
  const perCompetition = typeof options === "number" ? options : (options?.perCompetition ?? 10);
  const limit = Number.isFinite(Number(perCompetition)) && Number(perCompetition) > 0
    ? Math.floor(Number(perCompetition))
    : 10;
  const groups = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    if (event?.status !== "finished" || startMs(event) === null) continue;
    const name = typeof event.competition === "string" && event.competition.trim()
      ? event.competition.trim()
      : "Competición no indicada";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(event);
  }
  return [...groups.entries()]
    .map(([competition, items]) => {
      const sorted = [...items].sort((a, b) => byTimeThenPriority(b, a)).slice(0, limit);
      return { competition, events: sorted, latestStartTime: sorted[0]?.startTime ?? null };
    })
    .sort((a, b) => competitionPriority(a.competition) - competitionPriority(b.competition)
      || a.competition.localeCompare(b.competition, "es"));
}

function watchOptionsOf(result) {
  if (Array.isArray(result)) return result.filter(Boolean);
  if (result && typeof result === "object" && Array.isArray(result.options)) {
    return result.options.filter(Boolean);
  }
  return [];
}

// Gratis CONFIRMADO en España: acceso gratis, disponible en España y opción
// recomendada. Un "gratis" con spainAccess "comprobar" o "no" no entra.
function isConfirmedFreeInSpain(option) {
  return option?.accessType === "gratis"
    && option?.spainAccess === "si"
    && option?.recommended !== false;
}

// Podría ser gratis pero no consta confirmado para este evento: hay que
// comprobarlo en la fuente oficial. Se cuenta aparte para declararlo en la
// UI («N eventos más podrían verse gratis si…») en vez de prometerlos.
function isCheckBeforePromisingFree(option) {
  if (option?.recommended === false) return false;
  return option?.accessType === "comprobar"
    || (option?.accessType === "gratis" && option?.spainAccess === "comprobar");
}

/**
 * Solo eventos con una opción gratuita CONFIRMADA en España.
 * watchOptionsFor(event) debe devolver el array de opciones o el resultado
 * de getWatchOptions() ({ options, note }).
 * Devuelve {
 *   events,            // con gratis confirmado en España
 *   checkExcluded,     // sin confirmar, pero con opción «comprobar»
 *   checkExcludedCount,// recuento de los anteriores, para declararlo en la UI
 *   totalCount         // eventos examinados
 * }
 * Con el catálogo actual de watch-options.js no existe ninguna opción
 * gratis + spainAccess "si", así que `events` saldrá vacío y casi todo lo
 * potencialmente gratuito caerá en checkExcluded: la UI debe decirlo así.
 */
export function filterFreeInSpain(events, watchOptionsFor) {
  if (typeof watchOptionsFor !== "function") {
    throw new TypeError("filterFreeInSpain necesita una función watchOptionsFor(event).");
  }
  const confirmed = [];
  const checkExcluded = [];
  const list = Array.isArray(events) ? events : [];
  for (const event of list) {
    const options = watchOptionsOf(watchOptionsFor(event));
    if (options.some(isConfirmedFreeInSpain)) confirmed.push(event);
    else if (options.some(isCheckBeforePromisingFree)) checkExcluded.push(event);
  }
  return {
    events: confirmed,
    checkExcluded,
    checkExcludedCount: checkExcluded.length,
    totalCount: list.length
  };
}
