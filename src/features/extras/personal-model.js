// Mi-TV · Modelos personales locales (mejoras 11, 14, 27, 39-42, 46, 47 y 50).
// Funciones puras y defensivas: no tocan DOM ni localStorage, no mutan sus
// entradas y nunca inventan resultados, horas, estadios ni escudos. Todo se
// calcula con datos que ya están en el dispositivo o que trae la fuente.
// La vista decide cuándo guardar en localStorage y cuándo aplicar una copia
// de seguridad ya validada.

import {
  normalizedName, settlePrediction, dailyQuiz, normalizeHomeOrder, HOME_BLOCKS
} from "./extras-model.js";
import { buildWhatsAppUrl } from "../share/event-share.js";

const TIME_ZONE = "Europe/Madrid";
const DAY_MS = 24 * 3600_000;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function validDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

// Día local del dispositivo (para la frase y el quiz, como localDayISO()).
function localDayISO(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

// Día en hora peninsular de un instante, igual que la agenda de Mi-TV.
function madridDayISO(value) {
  const date = validDate(value);
  if (!date) return validDateOnly(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dayNumber(dateOnly) {
  const [year, month, day] = dateOnly.split("-").map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / DAY_MS);
}

function addDaysISO(dateOnly, days) {
  return new Date((dayNumber(dateOnly) + days) * DAY_MS).toISOString().slice(0, 10);
}

function monthLabel(month) {
  if (!/^\d{4}-\d{2}$/.test(month || "")) return "Sin fecha";
  const [year, monthNumber] = month.split("-").map(Number);
  const label = new Intl.DateTimeFormat("es-ES", {
    month: "long", year: "numeric", timeZone: "UTC"
  }).format(new Date(Date.UTC(year, monthNumber - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Porcentaje 0-100 con un decimal; null si no hay base (no se inventa un 0 %
// cuando todavía no se ha jugado nada).
function percent(part, total) {
  if (!total) return null;
  return Math.round((part / total) * 1000) / 10;
}

function slug(value) {
  return normalizedName(value).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function safeHttpUrl(value) {
  const candidate = text(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function scoreValue(value) {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) value = Number(value);
  return Number.isInteger(value) && value >= 0 && value <= 99 ? value : null;
}

// --- Entradas de porra compartidas (11, 14, 40, 41) -----------------------
// Forma actual de la app: predictions = { "proveedor:id": { home, away } } y
// events = lista de eventos cargados (o mapa clave -> evento). También se
// acepta una lista de entradas { key, home, away, event } por si la vista
// guarda un historial propio; un estado explícito exacto/signo/fallo solo se
// usa si ya consta guardado, nunca se deduce sin resultado final.

function eventKeys(event, fallbackKey) {
  const keys = [];
  if (fallbackKey) keys.push(String(fallbackKey));
  if (event?.key) keys.push(String(event.key));
  if (event?.providerId && event?.id) keys.push(`${event.providerId}:${event.id}`);
  if (event?.id) keys.push(String(event.id));
  return [...new Set(keys)];
}

function eventsByKey(events) {
  const map = new Map();
  if (Array.isArray(events)) {
    for (const event of events) {
      for (const key of eventKeys(event)) if (!map.has(key)) map.set(key, event);
    }
  } else if (isPlainObject(events)) {
    for (const [key, event] of Object.entries(events)) {
      for (const candidate of eventKeys(event, key)) if (!map.has(candidate)) map.set(candidate, event);
    }
  }
  return map;
}

function predictionEntries(predictions, events) {
  const byKey = eventsByKey(events);
  const raw = Array.isArray(predictions)
    ? predictions.map(entry => [entry?.key ?? entry?.eventKey ?? "", entry])
    : isPlainObject(predictions) ? Object.entries(predictions) : [];
  const entries = [];
  for (const [key, entry] of raw) {
    if (!isPlainObject(entry)) continue;
    const nested = isPlainObject(entry.prediction) ? entry.prediction : entry;
    const home = scoreValue(nested.home ?? entry.predictionHome);
    const away = scoreValue(nested.away ?? entry.predictionAway);
    if (home === null || away === null) continue;
    const event = isPlainObject(entry.event) ? entry.event : byKey.get(String(key)) || null;
    const explicit = text(entry.state || entry.result || entry.outcome).toLowerCase();
    entries.push({
      key: String(key || eventKeys(event)[0] || ""),
      prediction: { home, away },
      event,
      explicitState: ["exacto", "signo", "fallo"].includes(explicit) ? explicit : null,
      competition: text(entry.competition) || text(event?.competition) || null,
      dateValue: entry.date ?? entry.startTime ?? entry.eventDate
        ?? event?.startTime ?? event?.eventDate ?? null
    });
  }
  return entries;
}

function entryDay(entry) {
  return validDateOnly(entry.dateValue) || madridDayISO(entry.dateValue);
}

function resolvedPorraEntries(predictions, events) {
  return predictionEntries(predictions, events)
    .map(entry => {
      const settled = settlePrediction(entry.prediction, entry.event);
      const state = settled.state !== "pendiente" ? settled.state : entry.explicitState;
      if (!state) return null;
      const day = entryDay(entry);
      return {
        ...entry,
        state,
        day,
        month: day ? day.slice(0, 7) : null,
        points: state === "exacto" ? 3 : state === "signo" ? 1 : 0,
        hit: state === "exacto" || state === "signo"
      };
    })
    .filter(Boolean)
    .sort((a, b) => String(a.day || "9999").localeCompare(String(b.day || "9999"))
      || a.key.localeCompare(b.key));
}

// 11 · Compartir la porra por WhatsApp: texto editable con los pronósticos
// de partidos próximos (equipos, competición, fecha/hora peninsular y tu
// pronóstico) y enlace wa.me con el texto codificado. Sin evento cargado no
// se inventan equipos ni hora: ese pronóstico simplemente no se incluye.
function formatPorraWhen(event) {
  const start = validDate(event?.startTime);
  if (start) {
    const day = new Intl.DateTimeFormat("es-ES", {
      weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE
    }).format(start);
    const time = new Intl.DateTimeFormat("es-ES", {
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE
    }).format(start);
    return `${day} · ${time} (hora peninsular)`;
  }
  const eventDate = validDateOnly(event?.eventDate);
  if (eventDate) {
    const day = new Intl.DateTimeFormat("es-ES", {
      weekday: "long", day: "numeric", month: "long", timeZone: "UTC"
    }).format(new Date(`${eventDate}T12:00:00Z`));
    return `${day} · hora por confirmar`;
  }
  return "Fecha y hora por confirmar";
}

export function buildPorraWhatsAppText(predictions, events, options = {}) {
  const now = validDate(options.now) || new Date();
  const upcoming = predictionEntries(predictions, events)
    .filter(entry => entry.event?.home?.name && entry.event?.away?.name)
    .filter(entry => ["scheduled", "unknown", undefined, null, ""].includes(entry.event.status))
    .filter(entry => {
      if (options.includePast) return true;
      const start = validDate(entry.event.startTime);
      if (start) return start.getTime() >= now.getTime();
      const day = validDateOnly(entry.event.eventDate);
      return !day || day >= madridDayISO(now);
    })
    .sort((a, b) => (validDate(a.event.startTime)?.getTime() ?? Infinity)
      - (validDate(b.event.startTime)?.getTime() ?? Infinity));
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : Infinity;
  const chosen = upcoming.slice(0, limit);
  const title = text(options.title) || "Mi porra en Mi-TV";
  if (!chosen.length) {
    return `${title}\nTodavía no tengo pronósticos de partidos próximos.`;
  }
  const lines = chosen.map(entry => {
    const { event, prediction } = entry;
    const competition = text(event.competition);
    const when = formatPorraWhen(event);
    const detail = competition ? `${competition} · ${when}` : when;
    return `• ${event.home.name} vs ${event.away.name} — ${detail} — Mi pronóstico: ${prediction.home}-${prediction.away}`;
  });
  return [title, ...lines].join("\n");
}

// 11 · Enlace wa.me listo para abrir WhatsApp con la porra ya escrita (la
// vista puede dejar editar el texto y regenerar el enlace con
// buildWhatsAppUrl de event-share.js).
export function buildPorraWhatsAppUrl(predictions, events, options = {}) {
  return buildWhatsAppUrl(buildPorraWhatsAppText(predictions, events, options));
}

// 11 · Texto + enlace + cuántos pronósticos próximos incluye, de una vez.
export function buildPorraShare(predictions, events, options = {}) {
  const shareText = buildPorraWhatsAppText(predictions, events, options);
  const count = shareText.split("\n").filter(line => line.startsWith("• ")).length;
  return { text: shareText, url: buildWhatsAppUrl(shareText), count };
}

// 14 · Historial de porras por mes y por competición, con serie ordenada
// para pintar barras. Solo cuentan porras resueltas (resultado final de la
// fuente o estado ya guardado); «signo» es acierto de signo sin exacto, como
// en porraStats, y el % de acierto es (exactos + signos) / jugadas.
function aggregatePorra(entries, keyOf, labelOf) {
  const groups = new Map();
  for (const entry of entries) {
    const key = keyOf(entry);
    if (!groups.has(key)) {
      groups.set(key, {
        key, label: labelOf(entry, key),
        played: 0, exact: 0, sign: 0, fail: 0, hits: 0, points: 0
      });
    }
    const group = groups.get(key);
    group.played++;
    if (entry.state === "exacto") group.exact++;
    else if (entry.state === "signo") group.sign++;
    else group.fail++;
    if (entry.hit) group.hits++;
    group.points += entry.points;
  }
  return [...groups.values()].map(group => ({
    ...group,
    accuracyPercent: percent(group.hits, group.played)
  }));
}

export function porraHistoryByMonth(predictions, events) {
  return aggregatePorra(
    resolvedPorraEntries(predictions, events),
    entry => entry.month || "sin-fecha",
    (entry, key) => key === "sin-fecha" ? "Sin fecha" : monthLabel(key)
  ).sort((a, b) => (a.key === "sin-fecha") - (b.key === "sin-fecha")
    || a.key.localeCompare(b.key))
    .map(group => ({ ...group, month: group.key === "sin-fecha" ? null : group.key }));
}

export function porraHistoryByCompetition(predictions, events) {
  return aggregatePorra(
    resolvedPorraEntries(predictions, events),
    entry => normalizedName(entry.competition) || "sin-competicion",
    entry => entry.competition || "Competición no indicada"
  ).sort((a, b) => b.points - a.points || b.played - a.played
    || a.label.localeCompare(b.label, "es"))
    .map(group => ({
      ...group,
      competition: group.key === "sin-competicion" ? null : group.label
    }));
}

// 14 · Serie cronológica para barras: barPercent es el alto relativo al mes
// con más puntos (0 si ningún mes suma), para pintar sin más cálculos.
export function porraChartSeries(historyOrByMonth) {
  const byMonth = Array.isArray(historyOrByMonth)
    ? historyOrByMonth : historyOrByMonth?.byMonth;
  const months = (Array.isArray(byMonth) ? byMonth : [])
    .filter(group => group && group.month);
  const maxPoints = Math.max(0, ...months.map(group => group.points || 0));
  return months.map(group => ({
    month: group.month,
    label: group.label || monthLabel(group.month),
    played: group.played || 0,
    exact: group.exact || 0,
    sign: group.sign || 0,
    hits: group.hits || 0,
    points: group.points || 0,
    accuracyPercent: group.accuracyPercent ?? percent(group.hits || 0, group.played || 0),
    barPercent: maxPoints ? Math.round(((group.points || 0) / maxPoints) * 1000) / 10 : 0
  }));
}

// 14 · Historial completo de una vez: por mes, por competición, serie para
// la gráfica y totales de porras resueltas.
export function porraHistory(predictions, events) {
  const byMonth = porraHistoryByMonth(predictions, events);
  const byCompetition = porraHistoryByCompetition(predictions, events);
  const totals = byMonth.reduce((acc, group) => ({
    played: acc.played + group.played,
    exact: acc.exact + group.exact,
    sign: acc.sign + group.sign,
    fail: acc.fail + group.fail,
    hits: acc.hits + group.hits,
    points: acc.points + group.points
  }), { played: 0, exact: 0, sign: 0, fail: 0, hits: 0, points: 0 });
  totals.accuracyPercent = percent(totals.hits, totals.played);
  return { byMonth, byCompetition, chartSeries: porraChartSeries(byMonth), totals };
}

// 27 · Guardados (partidos y noticias): modelo serializable a localStorage
// con id estable, tipo, título y fecha de guardado. Acepta el evento o el
// titular tal cual ({ type: "partido", event } / { type: "noticia", headline }
// o el propio objeto) y devuelve siempre objetos planos JSON.
export const SAVED_ITEMS_KEY = "mi-tv-saved-items";
export const SAVED_ITEM_TYPES = Object.freeze(["partido", "noticia"]);

const SAVED_TYPE_ALIASES = {
  partido: "partido", event: "partido", match: "partido", evento: "partido",
  noticia: "noticia", news: "noticia", headline: "noticia", titular: "noticia"
};

function savedType(value, source) {
  const alias = SAVED_TYPE_ALIASES[text(value).toLowerCase()];
  if (alias) return alias;
  if (source?.home?.name && source?.away?.name) return "partido";
  if (source?.url && (source?.source || source?.publishedAt)) return "noticia";
  return null;
}

export function normalizeSavedItem(input, now = new Date()) {
  if (!isPlainObject(input)) return null;
  const source = isPlainObject(input.event) ? input.event
    : isPlainObject(input.headline) ? input.headline
    : isPlainObject(input.news) ? input.news
    : isPlainObject(input.item) ? input.item : input;
  const type = savedType(input.type ?? source.type, source);
  if (!type) return null;
  const title = text(input.title) || text(source.title)
    || (source.home?.name && source.away?.name
      ? `${source.home.name} vs ${source.away.name}` : "");
  if (!title) return null;
  const url = safeHttpUrl(input.url || source.url || source.sourceUrl);
  const eventKey = text(input.eventKey)
    || (type === "partido" ? eventKeys(source)[0] || "" : "");
  const explicitId = text(input.id) || (input.id != null && input !== source ? String(input.id) : "");
  const startTime = validDate(input.startTime || source.startTime)?.toISOString() || null;
  const eventDate = validDateOnly(input.eventDate || source.eventDate);
  // El id debe ser el mismo se pase el objeto envuelto o directo: manda la
  // clave del evento o la URL antes que un id suelto de la fuente.
  const identity = (explicitId.startsWith(`${type}:`) ? explicitId : "")
    || eventKey || url || explicitId
    || slug(`${title} ${startTime || eventDate || source.publishedAt || ""}`);
  if (!identity) return null;
  const id = identity.startsWith(`${type}:`) ? identity : `${type}:${identity}`;
  const savedAt = validDate(input.savedAt || input.addedAt)?.toISOString()
    || validDate(now)?.toISOString() || new Date().toISOString();
  const item = { id, type, title, savedAt };
  if (url) item.url = url;
  if (eventKey) item.eventKey = eventKey;
  const competition = text(input.competition || source.competition);
  if (competition) item.competition = competition;
  if (startTime) item.startTime = startTime;
  if (eventDate) item.eventDate = eventDate;
  const sourceName = text(input.sourceName || (typeof source.source === "string" ? source.source : ""));
  if (sourceName) item.source = sourceName;
  const publishedAt = validDate(input.publishedAt || source.publishedAt)?.toISOString();
  if (publishedAt) item.publishedAt = publishedAt;
  const summary = text(input.summary || source.summary);
  if (summary) item.summary = summary;
  return item;
}

// 27 · Lista saneada: descarta entradas inválidas y duplicados por id,
// ordenada de más reciente a más antigua.
export function normalizeSavedItems(list) {
  const byId = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const item = normalizeSavedItem(raw, raw?.savedAt || raw?.addedAt);
    if (item && !byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt)
    || a.title.localeCompare(b.title, "es"));
}

// 27 · Añadir un guardado (idempotente: si ya estaba, actualiza los datos y
// conserva la primera fecha de guardado). Lanza si no se puede identificar.
export function addSavedItem(list, input, now = new Date()) {
  const item = normalizeSavedItem(input, now);
  if (!item) {
    throw new TypeError("No se puede guardar: falta el tipo (partido o noticia) o el título.");
  }
  const current = normalizeSavedItems(list);
  const existing = current.find(saved => saved.id === item.id);
  const merged = existing ? { ...item, savedAt: existing.savedAt } : item;
  return normalizeSavedItems([...current.filter(saved => saved.id !== item.id), merged]);
}

function savedIdOf(idOrItem) {
  if (typeof idOrItem === "string") return idOrItem;
  return normalizeSavedItem(idOrItem, idOrItem?.savedAt)?.id || text(idOrItem?.id);
}

// 27 · Quitar un guardado por id o por el propio objeto/evento/titular.
export function removeSavedItem(list, idOrItem) {
  const id = savedIdOf(idOrItem);
  return normalizeSavedItems(list).filter(saved => saved.id !== id);
}

// 27 · Comprobar si algo ya está guardado.
export function hasSavedItem(list, idOrItem) {
  const id = savedIdOf(idOrItem);
  return Boolean(id) && normalizeSavedItems(list).some(saved => saved.id === id);
}

// 27 · Guardar o quitar según ya estuviera (para el botón de marcador).
export function toggleSavedItem(list, input, now = new Date()) {
  return hasSavedItem(list, input)
    ? removeSavedItem(list, input) : addSavedItem(list, input, now);
}

// 27 · Listar guardados, opcionalmente solo partidos o solo noticias.
export function listSavedItems(list, options = {}) {
  const type = SAVED_TYPE_ALIASES[text(options.type).toLowerCase()];
  const items = normalizeSavedItems(list);
  return type ? items.filter(item => item.type === type) : items;
}

// 27 · Serializar/deserializar para localStorage sin lanzar nunca al leer:
// un contenido corrupto se lee como lista vacía (la copia de seguridad de la
// mejora 50 sí valida en estricto).
export function serializeSavedItems(list) {
  return JSON.stringify(normalizeSavedItems(list));
}

export function parseSavedItems(json) {
  try {
    return normalizeSavedItems(JSON.parse(json || "[]"));
  } catch {
    return [];
  }
}

// 39 · Frase deportiva del día: frases originales en español, sin atribuir a
// nadie. Elección determinista por fecha local con paso 17 sobre 64 frases:
// el mismo día siempre da la misma y dos días seguidos nunca repiten.
export const SPORT_PHRASES = Object.freeze([
  "El marcador se mueve cuando el equipo se mueve junto.",
  "Cada entrenamiento suma aunque nadie lo esté mirando.",
  "La paciencia también juega: espera su momento y aparece.",
  "Un buen pase llega antes de que lo pida el compañero.",
  "Perder un punto no es perder el partido; rendirse, sí.",
  "La grada empuja, pero las piernas deciden.",
  "El esfuerzo de hoy es el titular de mañana.",
  "Jugar en equipo es multiplicar sin hacer cuentas.",
  "La constancia gana partidos que el talento solo empata.",
  "Respira, mira el campo y elige la mejor opción.",
  "El banquillo también forma parte del equipo.",
  "Una defensa ordenada es medio ataque ganado.",
  "El reloj corre igual para todos: úsalo a tu favor.",
  "Celebra el gol, pero vuelve rápido a tu sitio.",
  "La técnica se entrena; la actitud se decide.",
  "Ningún rival es pequeño cuando suena el silbato.",
  "El pase atrás a veces es el camino más corto al gol.",
  "Corre por el compañero que ya no puede correr.",
  "La puntería nace de repetir el gesto mil veces.",
  "Un equipo que se habla, se entiende sin mirarse.",
  "El cansancio avisa; la cabeza manda.",
  "Cada jornada es una página nueva, no una fotocopia.",
  "El respeto al rival también se entrena.",
  "Saltar a por el balón es creer antes de tocarlo.",
  "La estrategia ordena, la valentía ejecuta.",
  "Un mal día no borra una buena temporada.",
  "El portero ve el partido entero: escúchalo.",
  "Ganar sufriendo también enseña a ganar.",
  "La camiseta pesa menos cuando todos empujan.",
  "El primer paso decide muchas carreras.",
  "Aprovecha el contraataque y también el descanso.",
  "La afición recuerda la entrega más que el resultado.",
  "Entrena el gesto fácil hasta que salga solo.",
  "El empate se defiende atacando con cabeza.",
  "Cada error corregido es un punto futuro.",
  "La velocidad sin control solo llega antes al fallo.",
  "Juega simple: lo difícil ya lo pone el rival.",
  "El calentamiento es el primer minuto del partido.",
  "Una buena racha empieza con un buen hábito.",
  "El equipo crece cuando el último se siente parte.",
  "Mira al frente: el siguiente pase importa más.",
  "La disciplina convierte el talento en resultados.",
  "Un tiro bien elegido vale más que tres forzados.",
  "La presión se aguanta mejor compartiéndola.",
  "El vestuario unido se nota en el campo.",
  "Aprende del rival sin dejar de ser tú.",
  "El esfuerzo no garantiza el premio, pero lo acerca.",
  "Cada minuto en pista es una oportunidad de sumar.",
  "La calma en el área vale oro en el marcador.",
  "Corre la banda, pero piensa en el centro.",
  "El partido largo premia al que no se despista.",
  "Una asistencia también merece celebración.",
  "El trabajo invisible sostiene los días de gloria.",
  "Si el plan falla, ajusta sin perder la calma.",
  "La confianza se construye jugada a jugada.",
  "Defiende tu zona y ayuda en la del compañero.",
  "El talento abre la puerta; el trabajo la mantiene.",
  "Termina la jugada aunque el primer intento falle.",
  "La temporada es larga: cuida el cuerpo y la cabeza.",
  "Un buen capitán escucha antes de gritar.",
  "El silbato final llega; que te encuentre intentándolo.",
  "Jugar bonito y competir fuerte pueden ir de la mano.",
  "La próxima oportunidad ya está calentando en la banda.",
  "Hoy toca sumar: un paso, un pase, un punto."
]);

export function dailySportPhrase(dateInput = new Date()) {
  let day;
  if (typeof dateInput === "string") {
    day = validDateOnly(dateInput) || madridDayISO(dateInput);
    if (!day) throw new TypeError("La fecha de la frase del día no es válida.");
  } else {
    const date = validDate(dateInput);
    if (!date) throw new TypeError("La fecha de la frase del día no es válida.");
    day = localDayISO(date);
  }
  const index = ((dayNumber(day) * 17 + 11) % SPORT_PHRASES.length
    + SPORT_PHRASES.length) % SPORT_PHRASES.length;
  return { date: day, index, text: SPORT_PHRASES[index] };
}

// Historial del quiz diario (base de 40 y 42): lista de
// { day: "2026-12-22", choice: 2, correct: true }. Se acepta también el
// mapa día -> respuesta y la respuesta única actual { day, choice }; si solo
// consta la elección, el acierto se deduce de la pregunta de ese día del
// banco local (dailyQuiz), nunca se inventa. Al registrar se guarda
// «correct» explícito para que el historial no dependa de cambios del banco.
export const QUIZ_HISTORY_KEY = "mi-tv-quiz-history";

function quizCorrectOf(entry, day) {
  if (typeof entry.correct === "boolean") return entry.correct;
  if (typeof entry.isCorrect === "boolean") return entry.isCorrect;
  const result = text(entry.result || entry.state).toLowerCase();
  if (["acierto", "correcto", "correct"].includes(result)) return true;
  if (["fallo", "incorrecto", "incorrect"].includes(result)) return false;
  const choice = Number.isInteger(entry.choice) ? entry.choice
    : Number.isInteger(entry.selected) ? entry.selected : null;
  if (choice === null) return null;
  const answer = Number.isInteger(entry.answer) ? entry.answer
    : Number.isInteger(entry.correctAnswer) ? entry.correctAnswer : null;
  if (answer !== null) return choice === answer;
  const quiz = dailyQuiz(day);
  if (Number.isInteger(entry.questionIndex) && entry.questionIndex !== quiz.index) return null;
  if (Number.isInteger(entry.index) && entry.index !== quiz.index) return null;
  return choice === quiz.answer;
}

export function normalizeQuizHistory(history) {
  let raw = [];
  if (Array.isArray(history)) raw = history;
  else if (isPlainObject(history) && (history.day || history.date)) raw = [history];
  else if (isPlainObject(history)) {
    raw = Object.entries(history).map(([day, entry]) => (
      typeof entry === "boolean" ? { day, correct: entry } : { day, ...entry }
    ));
  }
  const byDay = new Map();
  for (const entry of raw) {
    if (!isPlainObject(entry)) continue;
    const day = validDateOnly(entry.day || entry.date);
    if (!day) continue;
    const correct = quizCorrectOf(entry, day);
    if (correct === null) continue;
    const normalized = { day, correct };
    const choice = Number.isInteger(entry.choice) ? entry.choice
      : Number.isInteger(entry.selected) ? entry.selected : null;
    if (choice !== null && choice >= 0 && choice <= 3) normalized.choice = choice;
    if (Number.isInteger(entry.questionIndex)) normalized.questionIndex = entry.questionIndex;
    byDay.set(day, normalized); // si un día se repite, manda el último registro
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

// 42 · Registrar la respuesta de un día en el historial (sustituye la de ese
// día si ya existía) guardando el acierto explícito.
export function recordQuizAnswer(history, answer, now = new Date()) {
  if (!isPlainObject(answer)) throw new TypeError("La respuesta del quiz debe ser un objeto.");
  const day = validDateOnly(answer.day || answer.date) || localDayISO(validDate(now) || new Date());
  const correct = quizCorrectOf(answer, day);
  if (correct === null) {
    throw new TypeError("No se puede registrar el quiz sin la elección o el acierto.");
  }
  const entry = { day, correct, questionIndex: dailyQuiz(day).index };
  if (Number.isInteger(answer.choice)) entry.choice = answer.choice;
  else if (Number.isInteger(answer.selected)) entry.choice = answer.selected;
  return normalizeQuizHistory([...normalizeQuizHistory(history)
    .filter(item => item.day !== day), entry]);
}

// 42 · Rachas del quiz: la actual sigue viva si hoy aún no se ha jugado y
// ayer hubo acierto; si hoy se falló o el último acierto quedó lejos, es 0.
export function quizStreaks(history, options = {}) {
  const entries = normalizeQuizHistory(history);
  const byDay = new Map(entries.map(entry => [entry.day, entry.correct]));
  const today = validDateOnly(options.today)
    || localDayISO(validDate(options.now) || new Date());
  let bestStreak = 0;
  let run = 0;
  let previousDay = null;
  for (const entry of entries) {
    if (entry.correct && previousDay && addDaysISO(previousDay, 1) === entry.day && run > 0) run++;
    else run = entry.correct ? 1 : 0;
    bestStreak = Math.max(bestStreak, run);
    previousDay = entry.day;
  }
  let currentStreak = 0;
  let cursor = byDay.has(today) ? today : addDaysISO(today, -1);
  while (byDay.get(cursor) === true) {
    currentStreak++;
    cursor = addDaysISO(cursor, -1);
  }
  const played = entries.length;
  const correct = entries.filter(entry => entry.correct).length;
  return {
    played, correct, wrong: played - correct,
    accuracyPercent: percent(correct, played),
    currentStreak, bestStreak,
    playedToday: byDay.has(today),
    todayCorrect: byDay.has(today) ? byDay.get(today) : null
  };
}

// 42 · Calendario de aciertos de un mes: una celda por día con estado
// acierto/fallo/sin-jugar/hoy (en «hoy», result guarda si ya se jugó y cómo)
// y firstWeekday (0 = lunes) para alinear la rejilla en la vista.
export function quizCalendar(history, options = {}) {
  const today = validDateOnly(options.today)
    || localDayISO(validDate(options.now) || new Date());
  const month = /^\d{4}-\d{2}$/.test(options.month || "")
    ? options.month : today.slice(0, 7);
  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const byDay = new Map(normalizeQuizHistory(history)
    .map(entry => [entry.day, entry.correct]));
  const cells = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${month}-${pad2(day)}`;
    const result = byDay.has(date) ? (byDay.get(date) ? "acierto" : "fallo") : null;
    const isToday = date === today;
    cells.push({
      date,
      day,
      weekday: (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7,
      state: isToday ? "hoy" : result || "sin-jugar",
      result,
      isToday,
      isFuture: date > today
    });
  }
  return {
    month,
    label: monthLabel(month),
    firstWeekday: cells[0]?.weekday ?? 0,
    cells,
    summary: {
      aciertos: cells.filter(cell => cell.result === "acierto").length,
      fallos: cells.filter(cell => cell.result === "fallo").length,
      sinJugar: cells.filter(cell => !cell.result && !cell.isFuture).length
    }
  };
}

// 42 · Racha actual, mejor racha y calendario del mes en un solo objeto.
export function buildQuizStreakCalendar(history, options = {}) {
  return { ...quizStreaks(history, options), calendar: quizCalendar(history, options) };
}

// 41 · Clasificación de la porra contra ti mismo por meses: tabla mensual
// ordenada por puntos (desempate: aciertos, % y mes más antiguo) con el
// mejor mes destacado; los empates exactos en cabeza se destacan todos.
export function monthlyPorraRanking(predictions, events) {
  const byMonth = porraHistoryByMonth(predictions, events);
  const dated = byMonth.filter(group => group.month);
  const undated = byMonth.find(group => !group.month);
  const ranking = [...dated]
    .sort((a, b) => b.points - a.points || b.hits - a.hits
      || (b.accuracyPercent ?? -1) - (a.accuracyPercent ?? -1)
      || a.month.localeCompare(b.month))
    .map((group, index, sorted) => ({
      ...group,
      rank: index + 1,
      isBestMonth: index === 0
        || (group.points === sorted[0].points && group.hits === sorted[0].hits)
    }));
  return {
    ranking,
    bestMonth: ranking[0] || null,
    undatedPlayed: undated?.played || 0
  };
}

// 40 · Tu temporada en Mi-TV: resumen local desde porras, quiz y seguidos.
// Entrada flexible: { porra|predictions, events|eventsByKey,
// quizHistory|quiz|quizAnswer, favorites, favoriteCompetitions, today|now }.
export function buildSeasonSummary(input = {}) {
  const source = isPlainObject(input) ? input : {};
  const predictions = source.porra ?? source.predictions ?? {};
  const events = source.events ?? source.eventsByKey ?? [];
  const resolved = resolvedPorraEntries(predictions, events);
  const totalPredictions = predictionEntries(predictions, events).length;
  const exact = resolved.filter(entry => entry.state === "exacto").length;
  const sign = resolved.filter(entry => entry.state === "signo").length;
  const fail = resolved.filter(entry => entry.state === "fallo").length;
  const hits = exact + sign;
  const points = resolved.reduce((sum, entry) => sum + entry.points, 0);
  let bestHitStreak = 0;
  let run = 0;
  for (const entry of resolved) {
    run = entry.hit ? run + 1 : 0;
    bestHitStreak = Math.max(bestHitStreak, run);
  }
  let currentHitStreak = 0;
  for (let index = resolved.length - 1; index >= 0 && resolved[index].hit; index--) {
    currentHitStreak++;
  }
  const quiz = quizStreaks(
    source.quizHistory ?? source.quiz ?? source.quizAnswer ?? [],
    { today: source.today, now: source.now }
  );
  const favorites = Array.isArray(source.favorites) ? source.favorites : [];
  const followedTeams = [];
  const followedCompetitions = [];
  const seenTeams = new Set();
  const seenCompetitions = new Set();
  const addFollowed = (list, seen, name) => {
    const clean = text(name);
    const key = normalizedName(clean);
    if (clean && key && !seen.has(key)) { seen.add(key); list.push(clean); }
  };
  for (const favorite of favorites) {
    if (!isPlainObject(favorite)) continue;
    const type = text(favorite.type).toLowerCase();
    if (["league", "competition", "competicion", "competición"].includes(type)) {
      addFollowed(followedCompetitions, seenCompetitions, favorite.name);
    } else if (type === "team" || type === "equipo" || !type) {
      addFollowed(followedTeams, seenTeams, favorite.name);
    }
  }
  for (const name of Array.isArray(source.favoriteCompetitions)
    ? source.favoriteCompetitions : []) {
    addFollowed(followedCompetitions, seenCompetitions, name);
  }
  const bestStreakValue = Math.max(bestHitStreak, quiz.bestStreak);
  return {
    porra: {
      total: totalPredictions,
      played: resolved.length,
      pending: Math.max(0, totalPredictions - resolved.length),
      exact, sign, fail, hits, points,
      accuracyPercent: percent(hits, resolved.length),
      currentHitStreak, bestHitStreak
    },
    quiz: {
      played: quiz.played,
      correct: quiz.correct,
      wrong: quiz.wrong,
      accuracyPercent: quiz.accuracyPercent,
      currentStreak: quiz.currentStreak,
      bestStreak: quiz.bestStreak
    },
    followed: {
      teams: followedTeams,
      competitions: followedCompetitions,
      teamCount: followedTeams.length,
      competitionCount: followedCompetitions.length,
      total: followedTeams.length + followedCompetitions.length
    },
    totals: {
      played: resolved.length + quiz.played,
      hits: hits + quiz.correct,
      points,
      accuracyPercent: percent(hits + quiz.correct, resolved.length + quiz.played)
    },
    bestStreak: {
      value: bestStreakValue,
      source: bestStreakValue === 0 ? null
        : bestHitStreak >= quiz.bestStreak ? "porra" : "quiz"
    }
  };
}

// 46 · Historial de visitas a estadios («estuve allí»): marcar un partido o
// un estadio con fecha, listar visitas y contar estadios distintos. Si la
// fuente no facilita el estadio no se inventa: marcar lanza un error claro.
export const STADIUM_VISITS_KEY = "mi-tv-stadium-visits";

export function normalizeStadiumVisit(input, now = new Date()) {
  if (!isPlainObject(input)) return null;
  const event = isPlainObject(input.event) ? input.event : input;
  const stadium = text(input.stadium || input.venue || event.venue || event.stadium);
  if (!stadium) return null;
  const dateValue = input.date ?? input.visitedAt ?? input.visitDate
    ?? event.startTime ?? event.eventDate ?? null;
  const date = validDateOnly(dateValue) || madridDayISO(dateValue)
    || localDayISO(validDate(now) || new Date());
  const eventTitle = text(input.eventTitle || input.title)
    || (event.home?.name && event.away?.name
      ? `${event.home.name} vs ${event.away.name}` : text(event.title));
  const eventKey = text(input.eventKey) || eventKeys(event)[0] || "";
  // Solo se respeta un id ya de visita; el id de un evento no es id de visita.
  const explicitId = text(input.id).startsWith("visita:") ? text(input.id) : "";
  const identity = explicitId || slug(`${stadium} ${date} ${eventKey || eventTitle}`);
  if (!identity) return null;
  const visit = {
    id: identity.startsWith("visita:") ? identity : `visita:${identity}`,
    stadium,
    date,
    markedAt: validDate(input.markedAt)?.toISOString()
      || validDate(now)?.toISOString() || new Date().toISOString()
  };
  if (eventTitle) visit.eventTitle = eventTitle;
  const competition = text(input.competition || event.competition);
  if (competition) visit.competition = competition;
  if (eventKey) visit.eventKey = eventKey;
  const note = text(input.note);
  if (note) visit.note = note;
  return visit;
}

// 46 · Visitas saneadas sin duplicados, de la más reciente a la más antigua.
export function normalizeStadiumVisits(list) {
  const byId = new Map();
  for (const raw of Array.isArray(list) ? list : []) {
    const visit = normalizeStadiumVisit(raw, raw?.markedAt);
    if (visit && !byId.has(visit.id)) byId.set(visit.id, visit);
  }
  return [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)
    || b.markedAt.localeCompare(a.markedAt)
    || a.stadium.localeCompare(b.stadium, "es"));
}

// 46 · Marcar «estuve allí» (idempotente para el mismo partido/estadio/día).
export function addStadiumVisit(list, input, now = new Date()) {
  const visit = normalizeStadiumVisit(input, now);
  if (!visit) {
    throw new TypeError("No se puede marcar la visita: la fuente no facilita el estadio.");
  }
  const current = normalizeStadiumVisits(list);
  if (current.some(item => item.id === visit.id)) return current;
  return normalizeStadiumVisits([...current, visit]);
}

// 46 · Quitar una visita por id o por el propio objeto/evento.
export function removeStadiumVisit(list, idOrVisit) {
  const id = typeof idOrVisit === "string" ? idOrVisit
    : normalizeStadiumVisit(idOrVisit, idOrVisit?.markedAt)?.id || text(idOrVisit?.id);
  return normalizeStadiumVisits(list).filter(visit => visit.id !== id);
}

// 46 · Comprobar si ese partido/estadio ya está marcado como visitado.
export function hasStadiumVisit(list, idOrVisit) {
  const id = typeof idOrVisit === "string" ? idOrVisit
    : normalizeStadiumVisit(idOrVisit, idOrVisit?.markedAt)?.id || text(idOrVisit?.id);
  return Boolean(id) && normalizeStadiumVisits(list).some(visit => visit.id === id);
}

// 46 · Listar visitas (más recientes primero), opcionalmente de un estadio.
export function listStadiumVisits(list, options = {}) {
  const visits = normalizeStadiumVisits(list);
  const stadium = normalizedName(options.stadium);
  return stadium
    ? visits.filter(visit => normalizedName(visit.stadium) === stadium) : visits;
}

// 46 · Totales de visitas y estadios distintos (sin distinguir mayúsculas
// ni acentos al agrupar), con visitas y última fecha por estadio.
export function stadiumVisitStats(list) {
  const visits = normalizeStadiumVisits(list);
  const byStadium = new Map();
  for (const visit of visits) {
    const key = normalizedName(visit.stadium);
    if (!byStadium.has(key)) {
      byStadium.set(key, { stadium: visit.stadium, visits: 0, lastVisit: visit.date });
    }
    const group = byStadium.get(key);
    group.visits++;
    if (visit.date > group.lastVisit) group.lastVisit = visit.date;
  }
  const stadiums = [...byStadium.values()].sort((a, b) => b.visits - a.visits
    || b.lastVisit.localeCompare(a.lastVisit)
    || a.stadium.localeCompare(b.stadium, "es"));
  return { visits: visits.length, distinctStadiums: stadiums.length, stadiums };
}

// 47 · Colección de escudos de equipos seguidos: lista única de equipos con
// su escudo solo si el favorito o un evento cargado trae la URL (logoUrl /
// badge / crestUrl); si no, inicial como respaldo. Nunca se inventa una URL.
function crestUrlOf(team) {
  if (!isPlainObject(team)) return null;
  return safeHttpUrl(team.logoUrl || team.badge || team.crestUrl || team.crest || team.image);
}

export function followedTeamCrests(favorites, events = []) {
  const teams = new Map();
  const ensure = name => {
    const clean = text(name);
    const key = normalizedName(clean);
    if (!clean || !key) return null;
    if (!teams.has(key)) {
      teams.set(key, {
        name: clean,
        crestUrl: null,
        initial: (clean.match(/[\p{L}\p{N}]/u)?.[0] || "?").toUpperCase(),
        hasCrest: false,
        source: null
      });
    }
    return teams.get(key);
  };
  for (const favorite of Array.isArray(favorites) ? favorites : []) {
    if (typeof favorite === "string") { ensure(favorite); continue; }
    if (!isPlainObject(favorite)) continue;
    const type = text(favorite.type).toLowerCase();
    if (type && !["team", "equipo"].includes(type)) continue;
    const team = ensure(favorite.name);
    const crest = crestUrlOf(favorite);
    if (team && crest && !team.crestUrl) {
      team.crestUrl = crest;
      team.hasCrest = true;
      team.source = "favorito";
    }
  }
  const eventList = Array.isArray(events) ? events
    : isPlainObject(events) ? Object.values(events) : [];
  for (const event of eventList) {
    for (const side of [event?.home, event?.away]) {
      const team = teams.get(normalizedName(side?.name));
      const crest = crestUrlOf(side);
      if (team && crest && !team.crestUrl) {
        team.crestUrl = crest;
        team.hasCrest = true;
        team.source = "evento";
      }
    }
  }
  return [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

// 50 · Copia de seguridad de preferencias y porras: objeto JSON versionado
// con marca de app y fecha. Importar valida toda la estructura antes de
// devolver nada: un archivo ajeno o corrupto lanza un error claro en español
// y no se aplica nada a medias (la vista solo guarda si parseBackup no lanza).
// Formato v1:
// { app: "Mi-TV", format: "mi-tv-backup", version: 1, exportedAt: ISO,
//   data: { favorites, favoriteCompetitions, porra, quizHistory,
//           savedItems, settings, stadiumVisits } }
export const BACKUP_APP = "Mi-TV";
export const BACKUP_FORMAT = "mi-tv-backup";
export const BACKUP_VERSION = 1;

const BACKUP_DATA_KEYS = [
  "favorites", "favoriteCompetitions", "porra", "quizHistory",
  "savedItems", "settings", "stadiumVisits"
];

function backupError(detail) {
  return new Error(`Copia de seguridad no válida: ${detail}`);
}

function cloneJsonSafe(value, seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (Array.isArray(value) || isPlainObject(value)) {
    if (seen.has(value)) throw backupError("contiene referencias circulares.");
    seen.add(value);
    const clone = Array.isArray(value)
      ? value.map(item => cloneJsonSafe(item, seen))
      : Object.fromEntries(Object.entries(value)
        .map(([key, item]) => [key, cloneJsonSafe(item, seen)]));
    seen.delete(value);
    return clone;
  }
  throw backupError("contiene valores que no se pueden guardar en JSON.");
}

function validateSettings(settings) {
  if (settings === undefined) return {};
  if (!isPlainObject(settings)) throw backupError("los ajustes deben ser un objeto.");
  const clone = cloneJsonSafe(settings);
  if (clone.theme !== undefined && !["dark", "light"].includes(clone.theme)) {
    throw backupError("el tema de los ajustes no es válido.");
  }
  if (clone.themeMode !== undefined && !["auto", "dark", "light"].includes(clone.themeMode)) {
    throw backupError("el modo de tema de los ajustes no es válido.");
  }
  if (clone.textSize !== undefined && !["normal", "large"].includes(clone.textSize)) {
    throw backupError("el tamaño de texto de los ajustes no es válido.");
  }
  if (clone.alertsEnabled !== undefined && typeof clone.alertsEnabled !== "boolean") {
    throw backupError("el ajuste de alertas debe ser verdadero o falso.");
  }
  if (clone.homeOrder !== undefined) {
    if (!Array.isArray(clone.homeOrder)
      || clone.homeOrder.some(block => !HOME_BLOCKS.includes(block))
      || new Set(clone.homeOrder).size !== clone.homeOrder.length) {
      throw backupError("el orden de bloques de Inicio no es válido.");
    }
    clone.homeOrder = normalizeHomeOrder(clone.homeOrder);
  }
  return clone;
}

function validateFavorites(favorites, { strict = false } = {}) {
  if (favorites === undefined && !strict) return [];
  if (!Array.isArray(favorites)) throw backupError("los favoritos deben ser una lista.");
  const seen = new Set();
  const result = [];
  for (const favorite of favorites) {
    if (!isPlainObject(favorite) || !text(favorite.name) || !text(favorite.type)) {
      throw backupError("hay un favorito sin nombre o sin tipo.");
    }
    if (favorite.id !== undefined
      && typeof favorite.id !== "string" && typeof favorite.id !== "number") {
      throw backupError("hay un favorito con un identificador no válido.");
    }
    if (favorite.key !== undefined && !text(favorite.key)) {
      throw backupError("hay un favorito con una clave no válida.");
    }
    if (favorite.logoUrl !== undefined && favorite.logoUrl !== null
      && !safeHttpUrl(favorite.logoUrl)) {
      throw backupError("hay un favorito con una URL de escudo no válida.");
    }
    const clone = cloneJsonSafe(favorite);
    clone.name = text(favorite.name);
    clone.type = text(favorite.type);
    clone.key = text(favorite.key)
      || `${clone.type}:${favorite.id ?? slug(clone.name)}`;
    if (seen.has(clone.key)) {
      if (strict) throw backupError("hay favoritos duplicados.");
      continue;
    }
    seen.add(clone.key);
    result.push(clone);
  }
  return result;
}

function validateFavoriteCompetitions(list, { strict = false } = {}) {
  if (list === undefined && !strict) return [];
  if (!Array.isArray(list) || list.some(name => !text(name))) {
    throw backupError("las competiciones favoritas deben ser una lista de nombres.");
  }
  const seen = new Set();
  const result = [];
  for (const name of list) {
    const key = normalizedName(name);
    if (seen.has(key)) {
      if (strict) throw backupError("hay competiciones favoritas duplicadas.");
      continue;
    }
    seen.add(key);
    result.push(text(name));
  }
  return result;
}

function validatePorra(porra, { strict = false } = {}) {
  if (porra === undefined && !strict) return {};
  let entries;
  if (Array.isArray(porra) && !strict) {
    entries = porra.map(entry => [entry?.key ?? entry?.eventKey, entry]);
  } else if (isPlainObject(porra)) {
    entries = Object.entries(porra);
  } else {
    throw backupError("la porra debe ser un objeto de pronósticos.");
  }
  const result = {};
  for (const [key, prediction] of entries) {
    if (!text(key) || !isPlainObject(prediction)) {
      throw backupError("hay un pronóstico sin partido asociado.");
    }
    if (strict && Object.keys(prediction).some(field => !["home", "away"].includes(field))) {
      throw backupError("hay un pronóstico con campos desconocidos.");
    }
    const home = scoreValue(prediction.home);
    const away = scoreValue(prediction.away);
    if (home === null || away === null) {
      throw backupError("hay un pronóstico con un marcador no válido.");
    }
    result[String(key)] = { home, away };
  }
  return result;
}

function validateQuizHistory(history, { strict = false } = {}) {
  if (history === undefined && !strict) return [];
  if (strict && !Array.isArray(history)) {
    throw backupError("el historial del quiz debe ser una lista.");
  }
  let raw;
  if (Array.isArray(history)) raw = history;
  else if (isPlainObject(history) && (history.day || history.date)) raw = [history];
  else if (isPlainObject(history)) {
    raw = Object.entries(history).map(([day, entry]) => (
      typeof entry === "boolean" ? { day, correct: entry } : { day, ...entry }
    ));
  } else {
    throw backupError("el historial del quiz no tiene un formato válido.");
  }
  const seen = new Set();
  for (const entry of raw) {
    if (!isPlainObject(entry)) throw backupError("hay una respuesta del quiz no válida.");
    if (strict && Object.keys(entry)
      .some(field => !["day", "choice", "correct", "questionIndex"].includes(field))) {
      throw backupError("hay una respuesta del quiz con campos desconocidos.");
    }
    const day = validDateOnly(entry.day || entry.date);
    if (!day) throw backupError("hay una respuesta del quiz sin fecha válida.");
    if (entry.choice !== undefined
      && (!Number.isInteger(entry.choice) || entry.choice < 0 || entry.choice > 3)) {
      throw backupError("hay una respuesta del quiz con una elección no válida.");
    }
    if (entry.correct !== undefined && typeof entry.correct !== "boolean") {
      throw backupError("hay una respuesta del quiz con un acierto no válido.");
    }
    if (entry.questionIndex !== undefined && !Number.isInteger(entry.questionIndex)) {
      throw backupError("hay una respuesta del quiz con una pregunta no válida.");
    }
    const correct = quizCorrectOf(entry, day);
    if (correct === null) {
      throw backupError("hay una respuesta del quiz sin elección ni acierto.");
    }
    if (typeof entry.correct === "boolean" && Number.isInteger(entry.choice)
      && correct !== entry.correct) {
      throw backupError("hay una respuesta del quiz incoherente con su elección.");
    }
    if (seen.has(day) && strict) {
      throw backupError("hay respuestas del quiz duplicadas para un mismo día.");
    }
    seen.add(day);
  }
  return normalizeQuizHistory(history);
}

const SAVED_ITEM_FIELDS = [
  "id", "type", "title", "savedAt", "url", "eventKey", "competition",
  "startTime", "eventDate", "source", "publishedAt", "summary"
];

function validateSavedItems(list, { strict = false } = {}) {
  if (list === undefined && !strict) return [];
  if (!Array.isArray(list)) throw backupError("los guardados deben ser una lista.");
  if (strict) {
    const seen = new Set();
    for (const item of list) {
      if (!isPlainObject(item)
        || Object.keys(item).some(field => !SAVED_ITEM_FIELDS.includes(field))
        || !SAVED_ITEM_TYPES.includes(item.type)
        || !text(item.title)
        || !text(item.id).startsWith(`${item.type}:`)
        || !validDate(item.savedAt)) {
        throw backupError("hay un guardado con datos no válidos.");
      }
      if (item.url !== undefined && !safeHttpUrl(item.url)) {
        throw backupError("hay un guardado con una URL no válida.");
      }
      if ((item.startTime !== undefined && !validDate(item.startTime))
        || (item.publishedAt !== undefined && !validDate(item.publishedAt))
        || (item.eventDate !== undefined && !validDateOnly(item.eventDate))) {
        throw backupError("hay un guardado con una fecha no válida.");
      }
      for (const field of ["eventKey", "competition", "source", "summary"]) {
        if (item[field] !== undefined && typeof item[field] !== "string") {
          throw backupError("hay un guardado con un campo de texto no válido.");
        }
      }
      if (seen.has(item.id)) throw backupError("hay guardados duplicados.");
      seen.add(item.id);
    }
  } else if (list.some(item => !normalizeSavedItem(item, item?.savedAt))) {
    throw backupError("hay un guardado que no se puede identificar.");
  }
  return normalizeSavedItems(list);
}

const STADIUM_VISIT_FIELDS = [
  "id", "stadium", "date", "markedAt", "eventTitle", "competition", "eventKey", "note"
];

function validateStadiumVisits(list, { strict = false } = {}) {
  if (list === undefined && !strict) return [];
  if (!Array.isArray(list)) throw backupError("las visitas a estadios deben ser una lista.");
  if (strict) {
    const seen = new Set();
    for (const visit of list) {
      if (!isPlainObject(visit)
        || Object.keys(visit).some(field => !STADIUM_VISIT_FIELDS.includes(field))
        || !text(visit.stadium)
        || !text(visit.id).startsWith("visita:")
        || !validDateOnly(visit.date)
        || !validDate(visit.markedAt)) {
        throw backupError("hay una visita a un estadio con datos no válidos.");
      }
      for (const field of ["eventTitle", "competition", "eventKey", "note"]) {
        if (visit[field] !== undefined && typeof visit[field] !== "string") {
          throw backupError("hay una visita con un campo de texto no válido.");
        }
      }
      if (seen.has(visit.id)) throw backupError("hay visitas a estadios duplicadas.");
      seen.add(visit.id);
    }
  } else if (list.some(visit => !normalizeStadiumVisit(visit, visit?.markedAt))) {
    throw backupError("hay una visita sin estadio identificado.");
  }
  return normalizeStadiumVisits(list);
}

// 50 · Crear la copia desde el estado local (acepta los nombres actuales de
// la app: porra, quizAnswer, favCompetitions, theme/textSize/homeOrder…).
export function createBackup(state = {}, now = new Date()) {
  const source = isPlainObject(state) ? state : {};
  const settings = isPlainObject(source.settings) || isPlainObject(source.ajustes)
    ? (source.settings ?? source.ajustes)
    : {
      ...(source.theme !== undefined ? { theme: source.theme } : {}),
      ...(source.themeMode !== undefined ? { themeMode: source.themeMode } : {}),
      ...(source.textSize !== undefined ? { textSize: source.textSize } : {}),
      ...(source.homeOrder !== undefined ? { homeOrder: source.homeOrder } : {}),
      ...(source.alertsEnabled !== undefined
        ? { alertsEnabled: source.alertsEnabled } : {})
    };
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: (validDate(now) || new Date()).toISOString(),
    data: {
      favorites: validateFavorites(source.favorites),
      favoriteCompetitions: validateFavoriteCompetitions(
        source.favoriteCompetitions ?? source.favCompetitions),
      porra: validatePorra(source.porra ?? source.predictions),
      quizHistory: validateQuizHistory(
        source.quizHistory ?? source.quiz ?? source.quizAnswer),
      savedItems: validateSavedItems(source.savedItems ?? source.saved ?? source.guardados),
      settings: validateSettings(settings),
      stadiumVisits: validateStadiumVisits(
        source.stadiumVisits ?? source.visits ?? source.visitas)
    }
  };
}

// 50 · Copia como texto JSON listo para descargar o compartir como archivo.
export function serializeBackup(state = {}, now = new Date()) {
  return JSON.stringify(createBackup(state, now), null, 2);
}

// 50 · Validar y normalizar una copia (texto JSON u objeto). Si algo no
// encaja lanza un Error en español y no devuelve nada: todo o nada.
export function parseBackup(input) {
  let backup = input;
  if (typeof input === "string") {
    try {
      backup = JSON.parse(input);
    } catch {
      throw backupError("el archivo no es un JSON válido.");
    }
  }
  if (!isPlainObject(backup)) {
    throw backupError("el archivo no contiene una copia de Mi-TV.");
  }
  const topKeys = ["app", "format", "version", "exportedAt", "data"];
  if (Object.keys(backup).some(key => !topKeys.includes(key))
    || topKeys.some(key => !(key in backup))) {
    throw backupError("la estructura del archivo no es la de una copia de Mi-TV.");
  }
  if (backup.app !== BACKUP_APP || backup.format !== BACKUP_FORMAT) {
    throw backupError("el archivo no es una copia de seguridad de Mi-TV.");
  }
  if (backup.version !== BACKUP_VERSION) {
    throw backupError(
      `la versión ${JSON.stringify(backup.version)} no es compatible; se esperaba la ${BACKUP_VERSION}.`);
  }
  const exportedAt = validDate(backup.exportedAt);
  if (!exportedAt) throw backupError("la fecha de exportación no es válida.");
  if (!isPlainObject(backup.data)
    || Object.keys(backup.data).some(key => !BACKUP_DATA_KEYS.includes(key))
    || BACKUP_DATA_KEYS.some(key => !(key in backup.data))) {
    throw backupError("faltan secciones de la copia o sobran datos desconocidos.");
  }
  return {
    app: BACKUP_APP,
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    data: {
      favorites: validateFavorites(backup.data.favorites, { strict: true }),
      favoriteCompetitions: validateFavoriteCompetitions(
        backup.data.favoriteCompetitions, { strict: true }),
      porra: validatePorra(backup.data.porra, { strict: true }),
      quizHistory: validateQuizHistory(backup.data.quizHistory, { strict: true }),
      savedItems: validateSavedItems(backup.data.savedItems, { strict: true }),
      settings: validateSettings(backup.data.settings),
      stadiumVisits: validateStadiumVisits(backup.data.stadiumVisits, { strict: true })
    }
  };
}

// 50 · Importar: devuelve solo los datos ya validados para que la vista los
// guarde de una vez; si la copia es ajena o corrupta, lanza y no hay datos.
export function importBackup(input) {
  return parseBackup(input).data;
}
