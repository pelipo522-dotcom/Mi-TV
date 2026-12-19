// Compartir un evento de Mi-TV: archivo .ics para Apple Calendar, texto
// listo para revisar antes de enviarlo por WhatsApp y etiqueta de cuenta
// atrás. Funciones puras: no tocan el DOM, no descargan nada y no mutan el
// evento. La integración (botón, Blob, enlace) es de la vista.
//
// Criterio de honestidad, el mismo que en watch-options.js:
// - Nunca se promete una emisión gratuita que solo consta como «comprobar».
// - Si falta la hora de inicio no se inventa: buildEventIcs lanza un error
//   visible y buildWhatsAppText lo dice («hora por confirmar»).
// - El modelo de evento no trae hora de fin, así que la duración del .ics es
//   una estimación declarada por deporte (ver DEFAULT_DURATION_MINUTES) y se
//   avisa de ello en la descripción del propio evento de calendario.

const TIME_ZONE = "Europe/Madrid";

// Duración estimada cuando el evento no trae fin (el modelo actual nunca lo
// trae). Es orientativa: sirve para que el bloque en el calendario tenga un
// tamaño razonable, no afirma cuándo acaba el evento.
export const DEFAULT_DURATION_MINUTES = 120;
export const DEFAULT_DURATION_MINUTES_BY_SPORT = Object.freeze({
  football: 120,
  basketball: 150,
  tennis: 180,
  formula1: 120,
  motogp: 60,
  cycling: 240,
  golf: 300,
  "american-football": 210,
  baseball: 180,
  hockey: 150,
  other: DEFAULT_DURATION_MINUTES
});

export const DEFAULT_ALARM_MINUTES = 30;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Málaga CF vs Real Betis" si hay equipos; si no, el título del evento. */
export function eventTitle(event) {
  const home = text(event?.home?.name);
  const away = text(event?.away?.name);
  if (home && away) return `${home} vs ${away}`;
  return text(event?.title) || home || away || "Evento deportivo";
}

/** Título con competición: "Málaga CF vs Real Betis · LaLiga". */
export function eventSummary(event) {
  const title = eventTitle(event);
  const competition = text(event?.competition);
  if (!competition || title.toLowerCase().includes(competition.toLowerCase())) return title;
  return `${title} · ${competition}`;
}

// Acepta el array de opciones o el objeto completo { options, note } que
// devuelve getWatchOptions(). undefined/null = «no se ha pasado»: se
// distingue de una lista vacía («se consultó y no consta ninguna»).
function normalizeWatchInput(watchOptions) {
  if (watchOptions === undefined || watchOptions === null) {
    return { provided: false, options: [], note: "" };
  }
  if (Array.isArray(watchOptions)) {
    return { provided: true, options: watchOptions.filter(Boolean), note: "" };
  }
  if (typeof watchOptions === "object") {
    return {
      provided: true,
      options: Array.isArray(watchOptions.options) ? watchOptions.options.filter(Boolean) : [],
      note: text(watchOptions.note)
    };
  }
  throw new TypeError("Las opciones de «Dónde verlo» deben ser un array o el resultado de getWatchOptions().");
}

/**
 * Una línea honesta por opción de visionado, p. ej.:
 * "Movistar Plus+ — de pago en España"
 * "DAZN (partido en abierto de la jornada) — comprobar: <nota oficial>"
 * "CazéTV — gratis en Brasil, no disponible en España"
 * Nunca convierte un «comprobar» en un «gratis».
 */
export function describeWatchOption(option, { includeNote = false, includeUrl = false } = {}) {
  const service = text(option?.service) || "Servicio no indicado";
  const territory = text(option?.territory);
  const spainAccess = text(option?.spainAccess);
  let access;
  switch (text(option?.accessType)) {
    case "gratis":
      if (spainAccess === "si") access = "gratis en España";
      else if (spainAccess === "no") access = `gratis en ${territory || "otro territorio"}, no disponible en España`;
      else access = `gratis en ${territory || "el territorio indicado"}; acceso desde España por comprobar`;
      break;
    case "pago":
      if (spainAccess === "si" && territory && territory !== "España") access = "de pago, disponible en España";
      else if (spainAccess === "si") access = "de pago en España";
      else if (spainAccess === "no") access = `de pago en ${territory || "otro territorio"}, no disponible en España`;
      else access = `de pago en ${territory || "España"}; comprueba la disponibilidad y el paquete`;
      break;
    case "resumen":
      access = "resúmenes, no el evento en directo";
      break;
    case "diferido":
      access = spainAccess === "si" ? "en diferido en España" : "en diferido; acceso desde España por comprobar";
      break;
    case "comprobar":
      access = "comprobar: depende del evento elegido esa semana";
      break;
    default:
      access = "disponibilidad por comprobar";
  }
  let line = `${service} — ${access}`;
  // La nota de una opción «comprobar» es la que impide prometer de más, así
  // que se incluye siempre que se pida nota o la opción sea a comprobar.
  const note = text(option?.note);
  if (note && (includeNote || text(option?.accessType) === "comprobar")) line += `. ${note}`;
  const url = text(option?.url);
  if (includeUrl && url && option?.recommended !== false) line += ` ${url}`;
  return line;
}

function watchLines(watchOptions, lineOptions, { fullNote = true } = {}) {
  const { provided, options, note } = normalizeWatchInput(watchOptions);
  if (!provided) return null;
  if (!options.length) {
    return ["Dónde verlo: no consta una emisión oficial verificada para este evento."];
  }
  const lines = ["Dónde verlo:", ...options.map(option => `- ${describeWatchOption(option, lineOptions)}`)];
  if (fullNote) {
    if (note) lines.push(note);
  } else if (!options.some(option => option.accessType === "gratis" && option.spainAccess === "si")) {
    // En WhatsApp la nota completa de getWatchOptions() es un muro de texto;
    // se resume en la única afirmación que no debe perderse al compartir.
    lines.push("Sin opción gratuita confirmada en España para este evento.");
  }
  return lines;
}

// --- .ics (RFC 5545) -------------------------------------------------------

function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

const encoder = new TextEncoder();

// Pliega una línea a un máximo de 75 octetos (RFC 5545 §3.1): continuación
// con CRLF + un espacio, y ese espacio cuenta dentro de los 75 octetos de la
// línea de continuación. Se itera por puntos de código para no partir un
// carácter UTF-8 multibyte.
function foldIcsLine(line) {
  if (encoder.encode(line).length <= 75) return line;
  const chunks = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > limit) {
      chunks.push(current);
      current = char;
      currentBytes = charBytes;
      limit = 74; // 74 octetos de contenido + el espacio inicial = 75
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current) chunks.push(current);
  return chunks.join("\r\n ");
}

function icsUtc(date) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function sanitizeUidPart(value) {
  return String(value ?? "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
}

// Hash determinista (djb2) solo para construir un UID estable cuando el
// evento no trae id: mismo evento -> mismo UID en cada generación.
function stableHash(value) {
  let hash = 5381;
  for (let index = 0; index < value.length; index++) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
}

function eventUid(event) {
  const provider = sanitizeUidPart(event?.providerId) || "mi-tv";
  const id = sanitizeUidPart(event?.id);
  if (id) return `mi-tv-${provider}-${id}@mi-tv`;
  const fingerprint = [event?.sport, event?.competition, eventTitle(event), event?.startTime]
    .filter(Boolean).join("|");
  return `mi-tv-${provider}-${stableHash(fingerprint)}@mi-tv`;
}

/**
 * Genera el contenido .ics de un evento para Apple Calendar.
 * options: {
 *   watchOptions,   // array o resultado de getWatchOptions(); si se pasa,
 *                   // la descripción incluye «Dónde verlo»
 *   now,            // Date|number|string para DTSTAMP (defecto: ahora)
 *   durationMinutes,// duración estimada si no hay fin (defecto por deporte)
 *   alarmMinutes,   // aviso previo (defecto 30; 0 o null = sin aviso)
 *   uid             // UID explícito si la vista quiere fijarlo
 * }
 * Lanza TypeError si el evento no tiene hora de inicio válida: sin hora no
 * hay evento de calendario que crear, y no se inventa una.
 */
export function buildEventIcs(event, options = {}) {
  const start = validDate(event?.startTime);
  if (!start) {
    throw new TypeError("No se puede crear el .ics: el evento no tiene una hora de inicio confirmada.");
  }
  const stamp = validDate(options.now) || new Date();

  const explicitEnd = validDate(event?.endTime);
  const hasRealEnd = explicitEnd && explicitEnd > start;
  const durationMinutes = Number.isFinite(Number(options.durationMinutes)) && Number(options.durationMinutes) > 0
    ? Number(options.durationMinutes)
    : (DEFAULT_DURATION_MINUTES_BY_SPORT[text(event?.sport).toLowerCase()] ?? DEFAULT_DURATION_MINUTES);
  const end = hasRealEnd ? explicitEnd : new Date(start.getTime() + durationMinutes * 60_000);

  const summary = eventSummary(event);
  const descriptionLines = [];
  const competition = text(event?.competition);
  const round = text(event?.round);
  if (competition) descriptionLines.push(round ? `${competition} · ${round}` : competition);
  const lines = watchLines(options.watchOptions, { includeNote: true, includeUrl: true });
  if (lines) descriptionLines.push(...lines);
  if (!hasRealEnd) {
    descriptionLines.push(
      `Hora de fin orientativa: Mi-TV estima ${durationMinutes} minutos porque la fuente no publica la hora de fin.`
    );
  }
  if (text(event?.sourceUrl)) descriptionLines.push(`Fuente: ${text(event.sourceUrl)}`);
  descriptionLines.push("Creado con Mi-TV.");

  const alarmMinutes = options.alarmMinutes === undefined ? DEFAULT_ALARM_MINUTES : options.alarmMinutes;

  const icsLines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mi-TV//Compartir evento//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${escapeIcsText(text(options.uid) || eventUid(event))}`,
    `DTSTAMP:${icsUtc(stamp)}`,
    `DTSTART:${icsUtc(start)}`,
    `DTEND:${icsUtc(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`
  ];
  if (text(event?.venue)) icsLines.push(`LOCATION:${escapeIcsText(text(event.venue))}`);
  icsLines.push(`DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`);
  if (event?.status === "cancelled") icsLines.push("STATUS:CANCELLED");
  else if (event?.status === "postponed") icsLines.push("STATUS:TENTATIVE");
  if (Number.isFinite(Number(alarmMinutes)) && Number(alarmMinutes) > 0) {
    icsLines.push(
      "BEGIN:VALARM",
      `TRIGGER:-PT${Math.round(Number(alarmMinutes))}M`,
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(summary)}`,
      "END:VALARM"
    );
  }
  icsLines.push("END:VEVENT", "END:VCALENDAR");
  return icsLines.map(foldIcsLine).join("\r\n") + "\r\n";
}

// --- WhatsApp --------------------------------------------------------------

function formatEventWhen(event) {
  const start = validDate(event?.startTime);
  if (start) {
    const day = new Intl.DateTimeFormat("es-ES", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TIME_ZONE
    }).format(start);
    const time = new Intl.DateTimeFormat("es-ES", {
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TIME_ZONE
    }).format(start);
    return `${day} · ${time} (hora peninsular)`;
  }
  const eventDate = text(event?.eventDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
    const day = new Intl.DateTimeFormat("es-ES", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
    }).format(new Date(`${eventDate}T12:00:00Z`));
    return `${day} · hora por confirmar`;
  }
  return "Fecha y hora por confirmar";
}

/**
 * Texto listo para revisar y editar antes de enviar por WhatsApp.
 * watchOptions: array, resultado de getWatchOptions(), o undefined/null si
 * no se quiere incluir la sección «Dónde verlo». Una lista vacía sí se
 * declara («no consta una emisión oficial verificada»).
 */
export function buildWhatsAppText(event, watchOptions) {
  const lines = [eventTitle(event)];
  const competition = text(event?.competition);
  const round = text(event?.round);
  if (competition) lines.push(round ? `${competition} · ${round}` : competition);
  lines.push(formatEventWhen(event));
  if (text(event?.venue)) lines.push(text(event.venue));
  if (event?.status === "postponed") lines.push("Aplazado según la fuente.");
  if (event?.status === "cancelled") lines.push("Cancelado según la fuente.");
  const homeScore = event?.score?.home;
  const awayScore = event?.score?.away;
  if (event?.status === "finished" && Number.isFinite(Number(homeScore)) && homeScore !== null
    && Number.isFinite(Number(awayScore)) && awayScore !== null) {
    lines.push(`Resultado: ${homeScore}-${awayScore}`);
  }
  const watch = watchLines(watchOptions, { includeNote: false, includeUrl: true }, { fullNote: false });
  if (watch) {
    // En WhatsApp la viñeta con «•» se lee mejor que el guion del .ics.
    lines.push(...watch.map(line => line.startsWith("- ") ? `• ${line.slice(2)}` : line));
  }
  return lines.join("\n");
}

/** Enlace para abrir WhatsApp con el texto ya escrito (sin enviarlo). */
export function buildWhatsAppUrl(textValue) {
  const value = typeof textValue === "string" ? textValue.trim() : "";
  if (!value) throw new TypeError("No se puede crear el enlace de WhatsApp sin texto.");
  return `https://wa.me/?text=${encodeURIComponent(value)}`;
}

// --- Cuenta atrás ----------------------------------------------------------

/**
 * Etiqueta corta de cuenta atrás: "en 2 días 3 h", "en 45 min", "¡Ahora!",
 * "Finalizado". Pura: el instante actual se pasa en `now` (Date|number|string,
 * defecto ahora). Un evento programado cuya hora ya pasó sin que la fuente
 * confirme directo ni final se declara como tal, no se finge un directo.
 */
export function countdownLabel(event, now = Date.now()) {
  if (event?.status === "finished") return "Finalizado";
  if (event?.status === "cancelled") return "Cancelado";
  if (event?.status === "postponed") return "Aplazado";
  if (event?.status === "live") return "¡Ahora!";

  const start = validDate(event?.startTime);
  if (!start) return "Hora por confirmar";
  const reference = validDate(now) || new Date();
  const diffMs = start.getTime() - reference.getTime();
  if (diffMs <= 0) {
    return diffMs >= -60_000 ? "¡Ahora!" : "Ya debería haber empezado";
  }

  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) return `en ${totalMinutes} min`;
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 24) {
    return minutes ? `en ${totalHours} h ${minutes} min` : `en ${totalHours} h`;
  }
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const dayLabel = days === 1 ? "1 día" : `${days} días`;
  return hours ? `en ${dayLabel} ${hours} h` : `en ${dayLabel}`;
}
