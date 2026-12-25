// Mi-TV 0.10.0 · Tanda 1 (aprobada por Josemi el 25-12-2026), items
// 1, 2, 8, 9 y 10. Módulo PURO: no toca DOM, Notification, localStorage
// ni red. La UI (main.js) decide cómo entregar cada cosa y declara los
// límites de iOS tal cual son:
//
// 1 · Avisos «push»: Web Push en iOS exige PWA instalada en pantalla de
//     inicio (iOS 16.4+) Y un servidor push con claves VAPID que envíe
//     los mensajes. Mi-TV no tiene backend propio, así que NO hay push
//     real con la app cerrada. Lo viable local: Notification API con la
//     app abierta o en segundo plano mientras iOS no la suspenda, la
//     suscripción preparada (conversión de clave VAPID y manejadores
//     push/notificationclick en el service worker) para cuando exista
//     servidor, y el límite declarado en la UI.
// 2 · Widget de próximos partidos: una PWA no puede crear un widget
//     nativo de iOS (eso exige una app nativa con WidgetKit). Alternativa
//     viable: tarjeta «Próximos partidos» compartible (texto/WhatsApp),
//     acceso directo a la vista resumen (?vista=proximos, para crear un
//     atajo en iOS) y globo (badge) en el icono si el navegador lo expone.
// 8 · Segunda pantalla: pantalla grande de estadísticas del partido en
//     directo elegido, solo con datos que la fuente ya trae.
// 9 · Resumen hablado del día: texto en español construido solo desde
//     los eventos cargados y los titulares del robot; la voz la pone iOS.
// 10 · Exportar tu temporada en PDF: PDF generado en el propio
//     dispositivo (sin librerías) con tus datos locales; nada sale fuera.

const text = value => String(value ?? "").trim();
const plainName = value => text(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const validScore = score => score && score.home !== null && score.home !== undefined
  && score.away !== null && score.away !== undefined
  && Number.isFinite(Number(score.home)) && Number.isFinite(Number(score.away));
const teamsOf = event => event?.home?.name && event?.away?.name
  ? `${event.home.name} vs ${event.away.name}` : text(event?.title) || "Evento deportivo";
const scoreOf = event => validScore(event?.score) ? `${event.score.home}-${event.score.away}` : null;
const startMs = event => {
  const ms = Date.parse(event?.startTime || "");
  return Number.isFinite(ms) ? ms : null;
};

/* ---------- 1 · Avisos: capacidad real y suscripción preparada ---------- */

export const PUSH_LIMIT_NOTE = "Mi TV no tiene servidor de notificaciones push: el push real con la app cerrada exige un servidor con claves VAPID que envíe los avisos, y en iPhone además la app instalada en la pantalla de inicio con iOS 16.4 o posterior. Sin ese servidor, los avisos de gol, comienzo y resultado solo pueden llegar mientras Mi TV está abierta o en segundo plano sin que iOS la suspenda; con la app cerrada no se garantiza ninguno.";
export const PUSH_SERVER_NEEDED = "Para tener push real haría falta: 1) un servidor (aunque sea pequeño) con un par de claves VAPID guardado en secreto, 2) que ese servidor guarde la suscripción de tu iPhone y vigile los marcadores, y 3) que envíe cada aviso firmado con VAPID. Mi TV ya deja preparada la parte del dispositivo (permiso, suscripción y recepción en el service worker); falta solo ese servidor, que hoy no existe y no se finge.";

/**
 * Qué puede hacer ESTE dispositivo/navegador, sin prometer de más.
 * `env` lo rellena la UI con lo que el navegador expone de verdad.
 */
export function pushCapability(env = {}) {
  const notification = Boolean(env.notification);
  const serviceWorker = Boolean(env.serviceWorker);
  const pushManager = Boolean(env.pushManager);
  const standalone = Boolean(env.standalone);
  const badge = Boolean(env.badge);
  const permission = ["granted", "denied", "default"].includes(env.permission)
    ? env.permission : (notification ? "default" : "unsupported");
  const lines = [];
  lines.push(notification
    ? `Notificaciones web: disponibles (permiso: ${permission === "granted" ? "concedido" : permission === "denied" ? "bloqueado" : "pendiente"}).`
    : "Notificaciones web: este navegador no las expone aquí. En iPhone hacen falta iOS 16.4+ y Mi TV instalada en la pantalla de inicio.");
  lines.push(standalone
    ? "Mi TV está abierta como app instalada (pantalla de inicio), que es lo que iOS exige para notificaciones web."
    : "Mi TV no se está ejecutando como app instalada: en iPhone, añádela a la pantalla de inicio para que iOS permita notificaciones web (iOS 16.4+).");
  lines.push(pushManager && serviceWorker
    ? "Suscripción push del dispositivo: el navegador la soporta y Mi TV puede crearla en cuanto exista un servidor con clave VAPID; hoy no hay servidor, así que no se crea ninguna suscripción falsa."
    : "Suscripción push del dispositivo: este navegador no expone PushManager aquí, así que ni con servidor podría suscribirse desde esta ventana.");
  lines.push(badge
    ? "Globo en el icono (badge): el navegador lo expone; Mi TV lo usa para contar partidos en directo de tus favoritos mientras la app vive."
    : "Globo en el icono (badge): este navegador no lo expone aquí; no se simula.");
  return {
    notification, serviceWorker, pushManager, standalone, badge, permission,
    // Push real con app cerrada: imposible sin servidor, siempre false hoy.
    realPushWithAppClosed: false,
    localAlertsWhileAlive: notification && permission === "granted",
    lines,
    limitNote: PUSH_LIMIT_NOTE,
    serverNeeded: PUSH_SERVER_NEEDED
  };
}

/** Convierte la clave pública VAPID (base64url) al formato de subscribe(). */
export function urlBase64ToUint8Array(base64String) {
  const clean = text(base64String);
  if (!/^[A-Za-z0-9_-]+={0,2}$/.test(clean)) return null;
  const padding = "=".repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, "+").replace(/_/g, "/");
  let raw;
  try {
    raw = typeof atob === "function"
      ? atob(base64)
      : Buffer.from(base64, "base64").toString("binary");
  } catch { return null; }
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

/**
 * Petición de suscripción preparada: sin clave VAPID de un servidor real
 * devuelve el motivo, nunca una suscripción inventada. Una clave pública
 * VAPID válida es un punto P-256 sin comprimir: 65 bytes empezando 0x04.
 */
export function buildPushSubscriptionRequest(vapidPublicKey) {
  const key = text(vapidPublicKey);
  if (!key) {
    return { ok: false, reason: "sin-servidor",
      message: "No hay servidor push ni clave VAPID: la suscripción queda preparada pero no se crea. " + PUSH_SERVER_NEEDED };
  }
  const bytes = urlBase64ToUint8Array(key);
  if (!bytes || bytes.length !== 65 || bytes[0] !== 0x04) {
    return { ok: false, reason: "clave-no-valida",
      message: "La clave VAPID facilitada no es una clave pública P-256 válida (65 bytes); no se intenta la suscripción." };
  }
  return { ok: true, options: { userVisibleOnly: true, applicationServerKey: bytes } };
}

/** Globo del icono: partidos EN DIRECTO de equipos favoritos. */
export function badgeCountFor(events, favorites) {
  const followed = new Set((favorites || [])
    .filter(item => item?.type === "team").map(item => plainName(item.name)).filter(Boolean));
  if (!followed.size) return 0;
  return (events || []).filter(event => event?.status === "live"
    && [event.home?.name, event.away?.name].some(name => name && followed.has(plainName(name)))).length;
}

/* ---------- 2 · «Widget»: próximos partidos compartible ---------- */

export const WIDGET_LIMIT_NOTE = "Una PWA no puede crear un widget nativo de iOS: los widgets de la pantalla de inicio exigen una app nativa con WidgetKit, y Mi TV es una web instalada. No se finge un widget. Lo viable y hecho: esta tarjeta de próximos partidos compartible, un acceso directo a la vista resumen (?vista=proximos) para crear un atajo en iOS que abra justo aquí, y el globo en el icono cuando el navegador lo expone.";

const followedEvent = (event, favorites, favoriteCompetitions) => {
  const teams = new Set((favorites || [])
    .filter(item => item?.type === "team").map(item => plainName(item.name)).filter(Boolean));
  const competitions = new Set((favoriteCompetitions || []).map(plainName).filter(Boolean));
  return [event?.home?.name, event?.away?.name].some(name => name && teams.has(plainName(name)))
    || (event?.competition && competitions.has(plainName(event.competition)));
};

/**
 * Próximos partidos para la tarjeta resumen: primero los de tus favoritos
 * (equipos/competiciones seguidas) y, si no hay, los próximos en general,
 * declarándolo. Solo partidos programados con hora confirmada por la
 * fuente; sin hora no se estima ninguna.
 */
export function upcomingSummary(events, { favorites = [], favoriteCompetitions = [], now = Date.now(), limit = 5 } = {}) {
  const upcoming = (events || [])
    .filter(event => event?.status === "scheduled" && startMs(event) !== null && startMs(event) > now)
    .sort((a, b) => startMs(a) - startMs(b));
  const mine = upcoming.filter(event => followedEvent(event, favorites, favoriteCompetitions));
  const chosen = (mine.length ? mine : upcoming).slice(0, Math.max(1, limit));
  return {
    scope: mine.length ? "favoritos" : "general",
    totalUpcoming: upcoming.length,
    totalFavorites: mine.length,
    items: chosen.map(event => ({
      event,
      title: teamsOf(event),
      competition: text(event.competition) || null,
      startTime: event.startTime,
      venue: text(event.venue) || null
    })),
    note: mine.length
      ? "Próximos partidos de tus equipos y competiciones seguidas, con la hora que trae la fuente."
      : upcoming.length
        ? "No hay próximos partidos de tus favoritos en la ventana cargada; se muestran los próximos en general y se declara."
        : "Las fuentes no han devuelto próximos partidos con hora confirmada en la ventana cargada. No significa que no haya partidos."
  };
}

/** Texto compartible de la tarjeta (WhatsApp/hoja de compartir de iOS). */
export function upcomingSummaryText(summary, { formatWhen = value => value } = {}) {
  const items = summary?.items || [];
  if (!items.length) return "Mi TV · Próximos partidos: las fuentes no han devuelto próximos partidos con hora confirmada ahora mismo.";
  const head = summary.scope === "favoritos"
    ? "⚽ Mi TV · Próximos partidos de mis favoritos"
    : "⚽ Mi TV · Próximos partidos";
  const lines = items.map(item =>
    `• ${item.title} — ${formatWhen(item.startTime)}${item.competition ? ` · ${item.competition}` : ""}`);
  return [head, ...lines].join("\n");
}

export function upcomingWhatsAppUrl(summary, options = {}) {
  return `https://wa.me/?text=${encodeURIComponent(upcomingSummaryText(summary, options))}`;
}

/** Vista resumen por URL (?vista=proximos) para el atajo de iOS. */
export function summaryViewFromSearch(search) {
  try {
    const params = new URLSearchParams(String(search || "").replace(/^\?/, ""));
    return params.get("vista") === "proximos" ? "proximos" : null;
  } catch { return null; }
}

/* ---------- 8 · Segunda pantalla de estadísticas ---------- */

/**
 * Partido para la segunda pantalla: el elegido si sigue en la ventana;
 * si no, el primer directo de favoritos; si no, el primer directo.
 * Nunca inventa un partido: sin directos devuelve null y el motivo.
 */
export function secondScreenPick(events, { favorites = [], favoriteCompetitions = [], selectedKey = "" } = {}) {
  const list = events || [];
  const keyOf = event => `${event?.providerId || ""}:${event?.id ?? ""}`;
  const selected = selectedKey ? list.find(event => keyOf(event) === selectedKey) : null;
  if (selected) return { event: selected, reason: "elegido" };
  const live = list.filter(event => event?.status === "live");
  const liveFavorite = live.find(event => followedEvent(event, favorites, favoriteCompetitions));
  if (liveFavorite) return { event: liveFavorite, reason: "directo-favorito" };
  if (live.length) return { event: live[0], reason: "directo" };
  const next = list.filter(event => event?.status === "scheduled" && startMs(event) !== null)
    .sort((a, b) => startMs(a) - startMs(b))[0];
  if (next) return { event: next, reason: "proximo" };
  return { event: null, reason: "sin-partidos" };
}

/** Filas de estadísticas ya presentes en el evento (sin deducir nada). */
export function secondScreenStats(event, liveRows = []) {
  const rows = [];
  const seen = new Set();
  const add = (label, home, away, unit = "") => {
    const cleanLabel = text(label);
    if (!cleanLabel || seen.has(plainName(cleanLabel))) return;
    if ((home === null || home === undefined || home === "")
      && (away === null || away === undefined || away === "")) return;
    seen.add(plainName(cleanLabel));
    rows.push({ label: cleanLabel, home: home ?? "–", away: away ?? "–", unit: text(unit) });
  };
  for (const row of liveRows || []) add(row?.label, row?.home, row?.away, row?.unit);
  for (const stat of Array.isArray(event?.statistics) ? event.statistics : []) {
    add(stat?.label, stat?.home, stat?.away, stat?.unit);
  }
  return rows;
}

/** Incidencias/goleadores tal como los trae la fuente, ordenados. */
export function secondScreenIncidents(event) {
  const incidents = Array.isArray(event?.incidents) ? event.incidents : [];
  return incidents
    .filter(item => item && (item.player || item.team || item.detail))
    .map(item => ({
      minute: item.minuteLabel ? `${item.minuteLabel}′`
        : item.minute !== null && item.minute !== undefined ? `${item.minute}′` : "—",
      minuteValue: Number.isFinite(Number(item.minute)) ? Number(item.minute) : 999,
      type: text(item.type) || "other",
      who: text(item.player) || text(item.team),
      detail: text(item.detail) || null
    }))
    .sort((a, b) => a.minuteValue - b.minuteValue);
}

/* ---------- 9 · Resumen hablado del día deportivo ---------- */

const spokenTeams = event => event?.home?.name && event?.away?.name
  ? `${event.home.name} contra ${event.away.name}` : text(event?.title) || "un evento deportivo";
const spokenScore = event => validScore(event?.score)
  ? `${event.home?.name || "local"} ${event.score.home}, ${event.away?.name || "visitante"} ${event.score.away}` : null;

/**
 * Texto para leer en voz alta: directos, resultados de hoy, próximos de
 * tus favoritos y titulares. Solo datos cargados; lo que falta se declara
 * en la propia lectura, nunca se rellena.
 */
export function daySpeechText(events, {
  favorites = [], favoriteCompetitions = [], newsItems = [],
  now = Date.now(), formatWhen = () => "", dayLabel = "hoy"
} = {}) {
  const list = events || [];
  const parts = [`Resumen deportivo de ${dayLabel} en Mi TV.`];
  const live = list.filter(event => event?.status === "live");
  const liveFavorites = live.filter(event => followedEvent(event, favorites, favoriteCompetitions));
  const liveShown = (liveFavorites.length ? liveFavorites : live).slice(0, 4);
  if (liveShown.length) {
    parts.push(liveFavorites.length
      ? `En directo, de tus favoritos: ${liveShown.map(e => spokenScore(e) || spokenTeams(e)).join("; ")}.`
      : `En directo ahora: ${liveShown.map(e => spokenScore(e) || spokenTeams(e)).join("; ")}.`);
  } else {
    parts.push("Ahora mismo no hay partidos en directo en los datos cargados.");
  }
  const finished = list.filter(event => event?.status === "finished" && validScore(event.score)
    && startMs(event) !== null && startMs(event) <= now)
    .sort((a, b) => startMs(b) - startMs(a));
  const finishedFavorites = finished.filter(event => followedEvent(event, favorites, favoriteCompetitions));
  const finishedShown = (finishedFavorites.length ? finishedFavorites : finished).slice(0, 4);
  if (finishedShown.length) {
    parts.push(`${finishedFavorites.length ? "Resultados recientes de tus favoritos" : "Resultados recientes"}: ${finishedShown.map(e => spokenScore(e)).join("; ")}.`);
  }
  const summary = upcomingSummary(list, { favorites, favoriteCompetitions, now, limit: 3 });
  if (summary.items.length) {
    parts.push(`${summary.scope === "favoritos" ? "Lo próximo de tus favoritos" : "Lo próximo en la agenda"}: ${summary.items.map(item => {
      const when = formatWhen(item.startTime);
      return `${spokenTeams(item.event)}${when ? `, ${when}` : ""}${item.competition ? `, en ${item.competition}` : ""}`;
    }).join("; ")}.`);
  } else {
    parts.push("No hay próximos partidos con hora confirmada en la ventana cargada.");
  }
  const headlines = (newsItems || []).map(item => text(item?.title)).filter(Boolean).slice(0, 3);
  if (headlines.length) {
    parts.push(`Titulares: ${headlines.join(". ")}.`);
  } else {
    parts.push("Sin titulares cargados ahora mismo; el robot de noticias puede no haber publicado todavía.");
  }
  parts.push("Fin del resumen. Todo sale de las fuentes cargadas en la app; lo que la fuente no trae, no se inventa.");
  return parts.join(" ");
}

/* ---------- 10 · Exportar tu temporada en PDF (en el dispositivo) ---------- */

// PDF mínimo y válido (PDF 1.4) sin librerías: texto en Helvetica con
// codificación WinAnsi. Los caracteres fuera de WinAnsi se transliteran
// o se sustituyen por «?» declarándolo en el propio documento.
const WINANSI_EXTRA = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87,
  "‰": 0x89, "‹": 0x8B, "Œ": 0x8C, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94,
  "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99, "›": 0x9B, "œ": 0x9C, "Ÿ": 0x9F };
export function pdfTextBytes(value) {
  const bytes = [];
  for (const char of String(value ?? "")) {
    const code = char.codePointAt(0);
    if (code >= 0x20 && code <= 0x7E) bytes.push(code);
    else if (code >= 0xA0 && code <= 0xFF) bytes.push(code);
    else if (WINANSI_EXTRA[char] !== undefined) bytes.push(WINANSI_EXTRA[char]);
    else {
      const stripped = char.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (stripped && [...stripped].every(c => c.codePointAt(0) >= 0x20 && c.codePointAt(0) <= 0x7E)) {
        for (const c of stripped) bytes.push(c.codePointAt(0));
      } else bytes.push(0x3F); // ?
    }
  }
  return bytes;
}
const pdfEscape = bytes => bytes.map(byte => {
  if (byte === 0x28) return "\\(";
  if (byte === 0x29) return "\\)";
  if (byte === 0x5C) return "\\\\";
  if (byte < 0x20 || byte > 0x7E) return "\\" + byte.toString(8).padStart(3, "0");
  return String.fromCharCode(byte);
}).join("");

/** Parte líneas largas por palabras para que quepan en la página A4. */
export function wrapPdfLine(line, maxChars = 92) {
  const clean = String(line ?? "");
  if (clean.length <= maxChars) return [clean];
  const out = [];
  let current = "";
  for (const word of clean.split(/\s+/)) {
    if (current && (current + " " + word).length > maxChars) { out.push(current); current = word; }
    else current = current ? current + " " + word : word;
    while (current.length > maxChars) { out.push(current.slice(0, maxChars)); current = current.slice(maxChars); }
  }
  if (current) out.push(current);
  return out.length ? out : [""];
}

/**
 * Construye el PDF de «tu temporada» desde el resumen ya calculado por
 * buildSeasonSummary + datos locales (visitas, guardados, historial).
 * Devuelve los bytes (Uint8Array) listos para descargar/compartir.
 */
export function buildSeasonPdf({
  summary = {}, stadiumVisits = [], savedItems = [], monthlyRows = [],
  generatedAtLabel = "", appVersion = ""
} = {}) {
  const porra = summary.porra || {};
  const quiz = summary.quiz || {};
  const followed = summary.followed || {};
  const lines = [
    { text: "Mi TV · Tu temporada", size: 20, bold: true, gap: 10 },
    { text: `Generado en tu dispositivo${generatedAtLabel ? " el " + generatedAtLabel : ""}${appVersion ? " · Mi TV " + appVersion : ""}. Solo tus datos locales: nada se ha enviado a ningún servidor.`, size: 10, gap: 14 },
    { text: "Equipos y competiciones que sigues", size: 13, bold: true, gap: 6 },
    { text: `Equipos (${followed.teamCount ?? (followed.teams || []).length}): ${(followed.teams || []).join(", ") || "ninguno todavía"}.`, size: 11 },
    { text: `Competiciones (${followed.competitionCount ?? (followed.competitions || []).length}): ${(followed.competitions || []).join(", ") || "ninguna todavía"}.`, size: 11, gap: 12 },
    { text: "Tu porra", size: 13, bold: true, gap: 6 },
    { text: `Puntos: ${porra.points ?? 0} · Pronósticos: ${porra.total ?? 0} (${porra.played ?? 0} resueltos, ${porra.pending ?? 0} pendientes).`, size: 11 },
    { text: `Exactos: ${porra.exact ?? 0} · Signo acertado: ${porra.sign ?? 0} · Fallos: ${porra.fail ?? 0} · Acierto: ${porra.accuracyPercent ?? "–"}%.`, size: 11 },
    { text: `Mejor racha de aciertos: ${porra.bestHitStreak ?? 0} · Racha actual: ${porra.currentHitStreak ?? 0}.`, size: 11, gap: 12 },
    { text: "Quiz diario", size: 13, bold: true, gap: 6 },
    { text: `Jugados: ${quiz.played ?? 0} · Aciertos: ${quiz.correct ?? 0} · Fallos: ${quiz.wrong ?? 0} · Acierto: ${quiz.accuracyPercent ?? "–"}%.`, size: 11 },
    { text: `Racha actual: ${quiz.currentStreak ?? 0} día(s) · Mejor racha: ${quiz.bestStreak ?? 0} día(s).`, size: 11, gap: 12 }
  ];
  if ((monthlyRows || []).length) {
    lines.push({ text: "Historial mensual (porra y quiz)", size: 13, bold: true, gap: 6 });
    for (const row of monthlyRows) {
      lines.push({ text: `${row.label}: ${row.porraPoints ?? 0} pts de porra · quiz ${row.quizCorrect ?? 0}/${row.quizPlayed ?? 0}.`, size: 11 });
    }
    lines.push({ text: "", size: 11, gap: 12 });
  }
  const visits = (stadiumVisits || []).filter(Boolean);
  lines.push({ text: "Estadios visitados («estuve allí»)", size: 13, bold: true, gap: 6 });
  if (visits.length) {
    for (const visit of visits.slice(0, 40)) {
      const name = text(visit.stadium || visit.name) || "Estadio sin nombre en la fuente";
      const when = text(visit.date || visit.visitedAt || visit.visitDate);
      lines.push({ text: `- ${name}${when ? " · " + when.slice(0, 10) : ""}`, size: 11 });
    }
  } else {
    lines.push({ text: "Todavía no has marcado ningún estadio como visitado.", size: 11 });
  }
  lines.push({ text: "", size: 11, gap: 12 });
  const saved = (savedItems || []).filter(Boolean);
  lines.push({ text: `Guardados (${saved.length})`, size: 13, bold: true, gap: 6 });
  if (saved.length) {
    for (const item of saved.slice(0, 40)) {
      lines.push({ text: `- ${text(item.title) || "Sin título"}${item.subtitle ? " · " + text(item.subtitle) : ""}`, size: 11 });
    }
    if (saved.length > 40) lines.push({ text: `… y ${saved.length - 40} guardado(s) más en la app.`, size: 11 });
  } else {
    lines.push({ text: "Sin partidos ni noticias guardados todavía.", size: 11 });
  }
  lines.push({ text: "", size: 11, gap: 12 });
  lines.push({ text: "Nota: este PDF se genera en tu iPhone desde los datos guardados en Mi TV. Los resultados de la porra se resuelven solo cuando la fuente trae el marcador final; si un dato no existe, se declara y no se inventa.", size: 10 });

  // Paginar: A4 (595x842), márgenes 48, línea según tamaño.
  const pages = [[]];
  let y = 842 - 56;
  for (const line of lines) {
    const wrapped = wrapPdfLine(line.text, line.size >= 13 ? 62 : 92);
    for (const part of wrapped) {
      const height = line.size + 5;
      if (y - height < 48) { pages.push([]); y = 842 - 56; }
      pages[pages.length - 1].push({ ...line, text: part, y });
      y -= height;
    }
    y -= line.gap || 2;
  }

  const objects = [];
  const addObject = body => { objects.push(body); return objects.length; };
  const fontRegular = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const fontBold = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds = [];
  for (const page of pages) {
    const stream = page.map(line =>
      `BT /${line.bold ? "F2" : "F1"} ${line.size} Tf 48 ${Math.round(line.y)} Td (${pdfEscape(pdfTextBytes(line.text))}) Tj ET`
    ).join("\n");
    const contentId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObject(`<< /Type /Page /Parent PAGES_ID /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  const pagesId = addObject(`<< /Type /Pages /Kids [${pageIds.map(id => id + " 0 R").join(" ")}] /Count ${pageIds.length} >>`);
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body.replace("PAGES_ID", String(pagesId))}\nendobj\n`;
  });
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  // Todo el contenido es ASCII tras escapar: bytes = códigos.
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xFF;
  return { bytes, pages: pages.length, filename: "mi-tv-tu-temporada.pdf" };
}
