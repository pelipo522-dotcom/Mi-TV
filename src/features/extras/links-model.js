// Mi TV · Extras de enlaces y filtros (mejoras 9, 19-22, 29-34 y 48).
//
// Módulo de modelos PUROS: no hace fetch, no toca el DOM ni localStorage y
// no inventa datos. Cuando no hay enlace/dato verificado devuelve `null`
// (null declarado: la interfaz debe decir «sin enlace oficial verificado»
// o el texto equivalente, nunca rellenar con una URL supuesta).
//
// Dominios oficiales verificados por búsqueda web el 2026-12-22:
// - Málaga CF: www.malagacf.com (web oficial; la venta es
//   entradas.malagacf.com, subdominio del club enlazado desde su web).
//   Ojo: el dominio web es .com, no malagacf.es (ese es de correo).
// - Unicaja Baloncesto: www.unicajabaloncesto.com y su venta oficial
//   venta.unicajabaloncesto.com/proximos-partidos.
// - LaLiga: www.laliga.com (sección /videos con resúmenes de partido).
// - UEFA: uefa.tv (resúmenes) y www.uefa.com/<competición> (ya usados en
//   official-links.js / watch-options.js, verificados 2026-12-19).
// - ACB: www.acb.com · EuroLeague: www.euroleaguebasketball.net
//   (ya en official-links.js; re-verificados 2026-12-22).
// - MotoGP: www.motogp.com/en/videos/latest · F1: www.formula1.com/en/video.
// - Open-Meteo: api.open-meteo.com/v1/forecast, API sin clave; variables
//   hourly temperature_2m, precipitation_probability y wind_speed_10m
//   según su documentación (open-meteo.com/en/docs).
// - Mapas: maps.apple.com/?daddr=… (Apple Map Links) y
//   google.com/maps/dir/?api=1&destination=… (Google Maps URLs).
// Solo se enlazan portadas/secciones oficiales estables, nunca vídeos,
// partidos ni noticias concretas que puedan caducar o no existir.

import { isMalagaCf } from "../news/news-model.js";

export const LINKS_VERIFIED_AT = "2026-12-22";

// Texto honesto sugerido para la UI cuando una función devuelve null.
export const NULL_LINK_NOTE =
  "Sin enlace oficial verificado para esto; no se ha inventado ninguno.";

function link(label, url, note) {
  return { label, url, note, verifiedAt: LINKS_VERIFIED_AT, sourceType: "oficial" };
}

// Sin acentos, minúsculas y solo [a-z0-9 ]: base de todas las comparaciones.
function plain(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// ¿Aparece la frase como palabras completas? («gol» no salta en «golpe»).
function hasPhrase(text, phrase) {
  if (!text || !phrase) return false;
  return ` ${text} `.includes(` ${phrase} `);
}

function headlineText(headline) {
  return plain(`${headline?.title || ""} ${headline?.summary || ""}`);
}

function validHeadlines(headlines) {
  return (Array.isArray(headlines) ? headlines : []).filter(
    item => item && typeof item.title === "string" && item.title.trim());
}

function nameOf(value) {
  if (value == null) return "";
  if (typeof value === "object") return String(value.name ?? value.title ?? "");
  return String(value);
}

// ---------------------------------------------------------------------------
// 34 · Unicaja destacado (se define antes porque la 9 lo reutiliza).
// «Unicaja» también es un banco: exige contexto de baloncesto/deporte y
// descarta el contexto bancario. «Unicaja Baloncesto», «Unicaja Málaga»
// (equipo ACB) y «Unicaja Mijas» (femenino) cuentan por sí solos.
// ---------------------------------------------------------------------------
const UNICAJA_BASKET = /\b(baloncesto|acb|euroliga|euroleague|eurocup|liga endesa|basketball champions|bcl|carpena|canasta|triple|pivot|alero|escolta|rebote|playoff|copa del rey)\b/;
const UNICAJA_SPORT_VERBS = /\b(gana|gano|pierde|perdio|vence|vencio|victoria|derrota|partido|jornada|fichaje|ficha|renueva|renovacion|entrenador|plantilla|temporada|clasificacion|convocatoria|lesion|cantera)\b/;
const UNICAJA_NOT_SPORT = /\b(banco|bancaria|bancario|sucursal|hipoteca|cuenta corriente|prestamo|ahorro|inversion|bolsa|dividendo|accionistas|fundacion unicaja|obra social)\b/;

export function isUnicajaBasketball(headline) {
  if (!headline || typeof headline !== "object") return false;
  const text = headlineText(headline);
  if (!hasPhrase(text, "unicaja")) return false;
  if (hasPhrase(text, "unicaja baloncesto")
    || hasPhrase(text, "unicaja malaga")
    || hasPhrase(text, "unicaja mijas")) return true;
  if (plain(headline.section) === "baloncesto") return true;
  if (UNICAJA_NOT_SPORT.test(text) && !UNICAJA_BASKET.test(text)) return false;
  return UNICAJA_BASKET.test(text) || UNICAJA_SPORT_VERBS.test(text);
}

export function filterUnicajaNews(headlines) {
  return validHeadlines(headlines).filter(isUnicajaBasketball);
}

export function isUnicajaMatch(event) {
  if (!event || typeof event !== "object") return false;
  if (plain(event.sport) === "futbol") return false;
  return [event.home?.name, event.away?.name].some(name =>
    hasPhrase(plain(name), "unicaja"));
}

export function unicajaMatches(events) {
  return (Array.isArray(events) ? events : []).filter(isUnicajaMatch);
}

// Bloque destacado análogo al del Málaga CF: noticias + partidos ya cargados.
export function highlightUnicaja({ headlines, events } = {}) {
  return { noticias: filterUnicajaNews(headlines), partidos: unicajaMatches(events) };
}

// ---------------------------------------------------------------------------
// 9 · Noticias de tu equipo filtradas.
// team: "Sevilla FC" o { name, aliases: ["Barça", …] }. Insensible a
// acentos. El nombre completo basta; la variante corta (sin CF/FC/…) solo
// cuenta con contexto deportivo, para que «Sevilla» ciudad no cuele.
// Málaga CF y Unicaja delegan en sus detectores con contexto (news-model
// y mejora 34): «Málaga» ciudad y «Unicaja» banco quedan fuera.
// ---------------------------------------------------------------------------
const SPORT_CONTEXT = /\b(gol|partido|liga|fichaje|entrenador|victoria|derrota|empate|ascenso|descenso|delantero|portero|banquillo|aficion|jornada|clasificacion|playoff|temporada|capitan|vestuario|cesion|renovacion|traspaso|canasta|triple|acb|euroliga|cantera|filial|femenino|convocatoria|lesion|penalti|derbi)\b/;
const NAME_SUFFIX = /\b(cf|fc|cd|ud|sd|sad|rcd|club de futbol|club de baloncesto|baloncesto)\b/g;

function teamVariants(team) {
  const name = plain(nameOf(team));
  const aliases = (Array.isArray(team?.aliases) ? team.aliases : [])
    .map(plain).filter(Boolean);
  const short = name.replace(NAME_SUFFIX, " ").replace(/\s+/g, " ").trim();
  return { name, short: short && short !== name ? short : null, aliases };
}

export function headlineMentionsTeam(headline, team) {
  if (!headline || typeof headline !== "object") return false;
  const { name, short, aliases } = teamVariants(team);
  if (!name && !aliases.length) return false;
  if (["malaga cf", "malaga club de futbol", "malaga"].includes(name)) {
    return isMalagaCf(headline);
  }
  if (name === "unicaja" || name.startsWith("unicaja ")) {
    return isUnicajaBasketball(headline);
  }
  const text = headlineText(headline);
  if (name && hasPhrase(text, name)) return true;
  if (aliases.some(alias => hasPhrase(text, alias))) return true;
  if (short && hasPhrase(text, short)) {
    const section = plain(headline.section);
    return section === "futbol" || section === "baloncesto"
      || SPORT_CONTEXT.test(text);
  }
  return false;
}

export function filterNewsForTeam(headlines, team) {
  return validHeadlines(headlines).filter(h => headlineMentionsTeam(h, team));
}

// ---------------------------------------------------------------------------
// 19 · Tiempo en el estadio a la hora del partido (Open-Meteo, sin clave).
// CSP: index.html NO incluye api.open-meteo.com en connect-src a fecha
// 2026-12-22; el coordinador debe añadirlo para que el fetch funcione.
// Sin coordenadas del estadio/evento: null declarado, no se geocodifica
// ni se inventa una ubicación.
// ---------------------------------------------------------------------------
function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// Coordenadas solo si la fuente las trae (venue/stadium/evento), en rango.
export function venueCoordinates(source) {
  if (!source || typeof source !== "object") return null;
  const spots = [source, source.venue, source.stadium, source.location]
    .filter(spot => spot && typeof spot === "object");
  for (const spot of spots) {
    const latitude = toNumber(spot.latitude ?? spot.lat);
    const longitude = toNumber(spot.longitude ?? spot.lon ?? spot.lng);
    if (latitude !== null && longitude !== null
      && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
      return { latitude, longitude };
    }
  }
  return null;
}

export function buildOpenMeteoUrl(source, kickoff = null) {
  const coords = venueCoordinates(source)
    || (source && typeof source === "object" && "latitude" in source
      ? venueCoordinates({ venue: source }) : null);
  if (!coords) return null;
  const params = new URLSearchParams({
    latitude: String(coords.latitude),
    longitude: String(coords.longitude),
    hourly: "temperature_2m,precipitation_probability,wind_speed_10m",
    timezone: "auto"
  });
  const when = kickoff ?? source?.startTime ?? source?.kickoff ?? null;
  const time = when ? Date.parse(when) : NaN;
  if (Number.isFinite(time)) {
    // ±1 día para cubrir el desfase entre la fecha UTC y la local del estadio.
    const day = offset => new Date(time + offset * 86400_000)
      .toISOString().slice(0, 10);
    params.set("start_date", day(-1));
    params.set("end_date", day(1));
  } else {
    params.set("forecast_days", "7");
  }
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

// Parser de la respuesta horaria: elige la hora más cercana al inicio.
// Las horas de Open-Meteo vienen en hora local del estadio sin offset;
// se convierten con utc_offset_seconds. Si la hora del partido queda a
// más de 90 minutos de cualquier dato, null (fuera de previsión).
export function parseOpenMeteoForKickoff(payload, kickoff) {
  const hourly = payload?.hourly;
  const times = Array.isArray(hourly?.time) ? hourly.time : null;
  const target = Date.parse(kickoff || "");
  if (!times?.length || !Number.isFinite(target)) return null;
  const offsetSeconds = toNumber(payload.utc_offset_seconds) ?? 0;
  let best = null;
  times.forEach((raw, index) => {
    const text = String(raw || "");
    const parsed = /([zZ]|[+-]\d{2}:?\d{2})$/.test(text)
      ? Date.parse(text)
      : Date.parse(`${text}Z`) - offsetSeconds * 1000;
    if (!Number.isFinite(parsed)) return;
    const diff = Math.abs(parsed - target);
    if (!best || diff < best.diff) best = { index, diff, time: text };
  });
  if (!best || best.diff > 90 * 60_000) return null;
  const at = key => Array.isArray(hourly[key])
    ? toNumber(hourly[key][best.index]) : null;
  const result = {
    time: best.time,
    temperatureC: at("temperature_2m"),
    precipitationProbabilityPct: at("precipitation_probability"),
    windSpeedKmh: at("wind_speed_10m"),
    utcOffsetSeconds: offsetSeconds,
    source: "Open-Meteo"
  };
  if (result.temperatureC === null
    && result.precipitationProbabilityPct === null
    && result.windSpeedKmh === null) return null;
  return result;
}

// ---------------------------------------------------------------------------
// 20 · Cómo llegar al estadio: Apple Maps y Google Maps.
// Destino por coordenadas si constan; si no, «estadio, ciudad». Sin
// estadio ni coordenadas: null (una ciudad a secas no es un destino).
// ---------------------------------------------------------------------------
export function stadiumDirectionsLinks(event) {
  if (!event || (typeof event !== "object" && typeof event !== "string")) {
    return null;
  }
  const venue = typeof event === "string" ? { name: event }
    : (event.venue && typeof event.venue === "object" ? event.venue
      : event.stadium && typeof event.stadium === "object" ? event.stadium
      : event);
  const stadiumName = String(
    venue.name ?? (typeof venue.stadium === "string" ? venue.stadium : null)
    ?? (typeof event.venue === "string" ? event.venue : null)
    ?? event.stadiumName ?? "").trim();
  const city = String(venue.city ?? event.city ?? "").trim();
  const coords = venueCoordinates(event);
  let destination = null;
  let basis = null;
  if (coords) {
    destination = `${coords.latitude},${coords.longitude}`;
    basis = "coordenadas";
  } else if (stadiumName) {
    destination = city ? `${stadiumName}, ${city}` : stadiumName;
    basis = "nombre";
  } else {
    return null;
  }
  const encoded = encodeURIComponent(destination);
  return {
    destination,
    basis,
    appleMaps: `https://maps.apple.com/?daddr=${encoded}`,
    googleMaps: `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
  };
}

// ---------------------------------------------------------------------------
// 21 · Entradas oficiales. Solo venta oficial verificada de Málaga CF y
// Unicaja; nunca reventa. En un evento manda el equipo local (es quien
// vende); LaLiga/ACB no venden entradas de club de forma central
// verificada, así que una competición a secas devuelve null declarado.
// ---------------------------------------------------------------------------
const TICKETS = {
  malaga: () => link("Entradas oficiales Málaga CF",
    "https://entradas.malagacf.com/",
    "Venta oficial del club (portada de entradas.malagacf.com); elige el partido allí."),
  unicaja: () => link("Entradas oficiales Unicaja Baloncesto",
    "https://venta.unicajabaloncesto.com/proximos-partidos",
    "Venta oficial del club; elige el partido en próximos partidos.")
};

function clubKey(name) {
  const text = plain(nameOf(name));
  if (["malaga cf", "malaga club de futbol"].includes(text)
    || hasPhrase(text, "malaga cf")) return "malaga";
  if (text === "unicaja" || text.startsWith("unicaja ")) return "unicaja";
  return null;
}

export function officialTicketsLink(input) {
  if (input && typeof input === "object" && (input.home || input.away)) {
    const key = clubKey(input.home?.name);
    return key ? TICKETS[key]() : null;
  }
  const key = clubKey(input);
  return key ? TICKETS[key]() : null;
}

// ---------------------------------------------------------------------------
// 22 · Resumen en vídeo oficial: portadas/secciones oficiales por
// competición, nunca un vídeo concreto. Sin competición reconocida: null.
// ---------------------------------------------------------------------------
function competitionText(input) {
  if (typeof input === "string") return plain(input);
  if (!input || typeof input !== "object") return "";
  return plain([
    nameOf(input.competition ?? input.competitionName ?? input.league),
    input.title, input.name
  ].filter(Boolean).join(" "));
}

export function officialHighlightsLink(input) {
  const text = competitionText(input);
  if (!text) return null;
  const sport = plain(input?.sport);
  if (hasPhrase(text, "motogp") || hasPhrase(text, "moto2")
    || hasPhrase(text, "moto3")) {
    return link("Vídeos oficiales MotoGP",
      "https://www.motogp.com/en/videos/latest",
      "Sección oficial de vídeos de MotoGP; algunos resúmenes pueden pedir VideoPass.");
  }
  if (hasPhrase(text, "formula 1") || hasPhrase(text, "formula one")
    || hasPhrase(text, "f1")) {
    return link("Vídeos oficiales Fórmula 1",
      "https://www.formula1.com/en/video",
      "Sección oficial de vídeo de la F1, con los resúmenes de cada Gran Premio.");
  }
  if (hasPhrase(text, "euroliga") || hasPhrase(text, "euroleague")
    || hasPhrase(text, "eurocup")) {
    return link("EuroLeague oficial",
      "https://www.euroleaguebasketball.net/euroleague/",
      "Web oficial de la EuroLeague; busca allí el resumen del partido.");
  }
  if (hasPhrase(text, "acb") || hasPhrase(text, "liga endesa")) {
    return link("ACB oficial", "https://www.acb.com/",
      "Web oficial de la ACB; los resúmenes de Liga Endesa se publican allí.");
  }
  if (sport !== "baloncesto" && (hasPhrase(text, "champions league")
    || hasPhrase(text, "europa league") || hasPhrase(text, "conference league")
    || hasPhrase(text, "uefa"))) {
    return link("Resúmenes en UEFA.tv", "https://www.uefa.tv/",
      "Plataforma oficial de la UEFA con resúmenes; puede pedir registro gratuito.");
  }
  if (hasPhrase(text, "laliga") || hasPhrase(text, "la liga")
    || hasPhrase(text, "hypermotion")) {
    return link("Vídeos oficiales LaLiga", "https://www.laliga.com/videos",
      "Sección oficial de vídeos de LaLiga, con el resumen de cada partido.");
  }
  return null;
}

// ---------------------------------------------------------------------------
// 29 · Previa / rueda de prensa oficial: web oficial del club (allí se
// publica la previa) o de la competición. Sin club/competición
// verificados: null declarado.
// ---------------------------------------------------------------------------
const CLUB_HOME = {
  malaga: () => link("Web oficial Málaga CF", "https://www.malagacf.com/",
    "La previa y la rueda de prensa se publican en la web oficial del club."),
  unicaja: () => link("Web oficial Unicaja Baloncesto",
    "https://www.unicajabaloncesto.com/",
    "La previa y la rueda de prensa se publican en la web oficial del club.")
};

export function officialPreviewLink(input) {
  if (input && typeof input === "object" && (input.home || input.away)) {
    const key = clubKey(input.home?.name) || clubKey(input.away?.name);
    if (key) return CLUB_HOME[key]();
  } else {
    const key = clubKey(input);
    if (key) return CLUB_HOME[key]();
  }
  const text = competitionText(input);
  if (!text) return null;
  if (hasPhrase(text, "champions league")) {
    return link("UEFA Champions League oficial",
      "https://www.uefa.com/uefachampionsleague/",
      "Página oficial de la competición en UEFA.com.");
  }
  if (hasPhrase(text, "europa league")) {
    return link("UEFA Europa League oficial",
      "https://www.uefa.com/uefaeuropaleague/",
      "Página oficial de la competición en UEFA.com.");
  }
  if (hasPhrase(text, "conference league")) {
    return link("UEFA Conference League oficial",
      "https://www.uefa.com/uefaconferenceleague/",
      "Página oficial de la competición en UEFA.com.");
  }
  if (hasPhrase(text, "laliga") || hasPhrase(text, "la liga")
    || hasPhrase(text, "hypermotion")) {
    return link("LaLiga oficial", "https://www.laliga.com/",
      "Web oficial de LaLiga; la previa de la jornada se publica allí.");
  }
  if (hasPhrase(text, "euroliga") || hasPhrase(text, "euroleague")) {
    return link("EuroLeague oficial",
      "https://www.euroleaguebasketball.net/euroleague/",
      "Web oficial de la EuroLeague.");
  }
  if (hasPhrase(text, "acb") || hasPhrase(text, "liga endesa")) {
    return link("ACB oficial", "https://www.acb.com/",
      "Web oficial de la ACB.");
  }
  if (hasPhrase(text, "motogp")) {
    return link("MotoGP oficial", "https://www.motogp.com/",
      "Web oficial de MotoGP.");
  }
  if (hasPhrase(text, "formula 1") || hasPhrase(text, "f1")) {
    return link("Fórmula 1 oficial", "https://www.formula1.com/",
      "Web oficial de la Fórmula 1.");
  }
  return null;
}

// ---------------------------------------------------------------------------
// 30 · Himno / ambiente. Málaga CF: su página oficial «Entidad» recoge la
// letra del himno. Unicaja: no consta una página oficial clara del himno,
// se enlaza la web oficial y se declara en la nota. Otro club: null.
// ---------------------------------------------------------------------------
export function clubAnthemLink(team) {
  const key = clubKey(team);
  if (key === "malaga") {
    return link("Himno del Málaga CF (web oficial)",
      "https://www.malagacf.com/entidad",
      "Página oficial del club con la letra del himno «Málaga, la Bombonera».");
  }
  if (key === "unicaja") {
    return link("Web oficial Unicaja Baloncesto",
      "https://www.unicajabaloncesto.com/",
      "No consta una página oficial clara del himno; se enlaza la web oficial del club.");
  }
  return null;
}

// ---------------------------------------------------------------------------
// 31 · Plantilla con dorsales: parser defensivo de lo que traiga la
// fuente (array, o squad/plantilla/roster/players). No inventa jugadores:
// sin nombre se descarta; dorsal/posición ausentes quedan a null.
// Sin plantilla en el detalle: null declarado.
// ---------------------------------------------------------------------------
function parsePlayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(
    raw.name ?? raw.displayName ?? raw.fullName
    ?? (typeof raw.player === "object" ? raw.player?.name : raw.player)
    ?? "").trim();
  if (!name) return null;
  const dorsalRaw = toNumber(
    raw.number ?? raw.shirtNumber ?? raw.jerseyNumber ?? raw.dorsal);
  const dorsal = dorsalRaw !== null && Number.isInteger(dorsalRaw)
    && dorsalRaw >= 0 && dorsalRaw <= 999 ? dorsalRaw : null;
  const position = String(raw.position ?? raw.pos ?? raw.role ?? "").trim()
    || null;
  return { name, dorsal, position };
}

export function parseSquad(detail) {
  const list = Array.isArray(detail) ? detail
    : detail && typeof detail === "object"
      ? (detail.squad ?? detail.plantilla ?? detail.roster ?? detail.players)
      : null;
  if (!Array.isArray(list)) return null;
  const seen = new Set();
  const players = [];
  for (const raw of list) {
    const player = parsePlayer(raw);
    if (!player) continue;
    const key = `${plain(player.name)}|${player.dorsal ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    players.push(player);
  }
  if (!players.length) return null;
  return players.sort((a, b) =>
    (a.dorsal ?? Infinity) - (b.dorsal ?? Infinity)
    || a.name.localeCompare(b.name, "es"));
}

export function parseSquadsForEvent(event) {
  if (!event || typeof event !== "object") return null;
  const home = parseSquad(event.home) ?? parseSquad(event.homeSquad);
  const away = parseSquad(event.away) ?? parseSquad(event.awaySquad);
  if (!home && !away) return null;
  return { home, away };
}

// ---------------------------------------------------------------------------
// 32 · Noticias de fichajes de tu equipo: términos de mercado + equipo.
// «Alta/baja» a secas no cuentan si el contexto es médico (lesión).
// ---------------------------------------------------------------------------
const TRANSFER_STRONG = /\b(fichaje|fichajes|ficha|fichado|fichada|traspaso|traspasado|cesion|cedido|cedida|renovacion|renueva|renovado|interes|interesado|interesada|oferta|clausula|mercado de fichajes)\b/;
const TRANSFER_WEAK = /\b(alta|baja)\b/;
const MEDICAL = /\b(lesion|lesionado|lesionada|medica|medico|recuperacion|quirofano|esguince|rotura)\b/;

export function isTransferHeadline(headline, team = null) {
  if (!headline || typeof headline !== "object") return false;
  const text = headlineText(headline);
  const market = TRANSFER_STRONG.test(text)
    || (TRANSFER_WEAK.test(text) && !MEDICAL.test(text));
  if (!market) return false;
  return team ? headlineMentionsTeam(headline, team) : true;
}

export function filterTransferNews(headlines, team = null) {
  return validHeadlines(headlines).filter(h => isTransferHeadline(h, team));
}

// ---------------------------------------------------------------------------
// 33 · Cantera y femenino: enlaces oficiales verificados de Málaga CF y
// Unicaja. Sin calendarios inventados: solo las páginas oficiales.
// Otro club: null declarado.
// ---------------------------------------------------------------------------
export function academyAndWomensLinks(club) {
  const key = clubKey(club);
  if (key === "malaga") {
    return [
      link("Málaga CF Femenino (oficial)",
        "https://www.malagacf.com/plantilla-malaga-cf-femenino",
        "Página oficial del equipo femenino en la web del club."),
      link("La Academia MCF (oficial)", "https://www.malagacf.com/academia",
        "Página oficial de la cantera del Málaga CF."),
      link("Categorías inferiores MCF (oficial)",
        "https://www.malagacf.com/categorias-inferiores",
        "Equipos de fútbol base de La Academia, según la web oficial.")
    ];
  }
  if (key === "unicaja") {
    return [
      link("Cantera Unicaja (oficial)",
        "https://www.unicajabaloncesto.com/noticia/ver/id/129011/titulo/nuestra-cantera.html",
        "Página «Nuestra Cantera» de la web oficial del club."),
      link("Unicaja femenino (oficial)",
        "https://www.unicajabaloncesto.com/equipo/ver-femenino",
        "Página oficial del equipo femenino (Unicaja Mijas).")
    ];
  }
  return null;
}

// ---------------------------------------------------------------------------
// 48 · Modo lectura de noticias: preferencias puras (tamaño, ancho,
// contraste) + limpieza de titular/resumen sin alterar el contenido.
// ---------------------------------------------------------------------------
export const READING_FONT_SIZES = Object.freeze(["normal", "grande", "muy-grande"]);
export const READING_WIDTHS = Object.freeze(["estrecho", "normal", "ancho"]);
export const READING_CONTRASTS = Object.freeze(["normal", "alto", "sepia"]);
export const DEFAULT_READING_PREFS = Object.freeze({
  fontSize: "normal", width: "normal", contrast: "normal"
});

export function normalizeReadingPrefs(prefs) {
  const pick = (value, allowed, fallback) =>
    allowed.includes(value) ? value : fallback;
  return {
    fontSize: pick(prefs?.fontSize, READING_FONT_SIZES, "normal"),
    width: pick(prefs?.width, READING_WIDTHS, "normal"),
    contrast: pick(prefs?.contrast, READING_CONTRASTS, "normal")
  };
}

const READING_CYCLES = {
  fontSize: READING_FONT_SIZES,
  width: READING_WIDTHS,
  contrast: READING_CONTRASTS
};

// Reducer puro: {type:"set",key,value} | {type:"cycle",key} | {type:"reset"}.
// Acción desconocida o valor inválido: estado normalizado sin cambios.
export function readingPrefsReducer(state, action) {
  const current = normalizeReadingPrefs(state);
  if (!action || typeof action !== "object") return current;
  if (action.type === "reset") return { ...DEFAULT_READING_PREFS };
  const allowed = READING_CYCLES[action.key];
  if (!allowed) return current;
  if (action.type === "set" && allowed.includes(action.value)) {
    return { ...current, [action.key]: action.value };
  }
  if (action.type === "cycle") {
    const next = allowed[(allowed.indexOf(current[action.key]) + 1)
      % allowed.length];
    return { ...current, [action.key]: next };
  }
  return current;
}

// Valores listos para que la UI los aplique (px / ch / interlineado).
export function readingStyleVars(prefs) {
  const { fontSize, width, contrast } = normalizeReadingPrefs(prefs);
  return {
    fontSizePx: { normal: 17, grande: 19, "muy-grande": 22 }[fontSize],
    maxWidthCh: { estrecho: 55, normal: 68, ancho: 82 }[width],
    lineHeight: fontSize === "normal" ? 1.55 : 1.65,
    contrast
  };
}

function cleanText(value) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

// Titular/resumen limpios para lectura sin distracciones: fuera HTML y
// entidades, y fuera el sufijo « - Fuente» si coincide con la fuente.
// No reescribe el contenido. Sin titular válido: null.
export function cleanHeadlineForReading(headline) {
  if (!headline || typeof headline !== "object") return null;
  let title = cleanText(headline.title);
  if (!title) return null;
  const source = cleanText(headline.source) || null;
  if (source) {
    const suffix = new RegExp(
      `\\s*[-|·]\\s*${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i");
    title = title.replace(suffix, "").trim() || title;
  }
  let summary = cleanText(headline.summary) || null;
  if (summary && plain(summary) === plain(title)) summary = null;
  let url = null;
  try {
    const parsed = new URL(String(headline.url || ""));
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      url = parsed.href;
    }
  } catch { /* enlace inválido: queda a null, no se inventa */ }
  return { title, summary, source, url };
}
