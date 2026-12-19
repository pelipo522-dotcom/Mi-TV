/**
 * Modelo puro de noticias: pestañas por deporte y destacados del Málaga CF.
 *
 * Clasificación HEURÍSTICA, declarada como tal: no hay una fuente que diga
 * el deporte de cada titular salvo las secciones de AS. El orden de señales
 * es: 1) campo `section` del robot, 2) sección en el nombre de la fuente
 * ("AS · Motor", así venía en los news.json antiguos), 3) sección en la ruta
 * del enlace (p. ej. /malagacf/ de Diario Sur), 4) palabras clave en español
 * sobre título y resumen, con pesos. Si ninguna señal convence, el titular
 * va a "otros": es una pestaña honesta y visible, no un cajón oculto donde
 * esconder lo que no encaja. Nada se descarta por no clasificar.
 *
 * Límites conocidos: una palabra ambigua ("liga", "fichaje", "copa del rey")
 * pesa poco y necesita compañía; un titular sin contexto ("Confirmado el
 * horario del sábado") caerá en "otros" aunque el medio lo supiera. Es
 * preferible eso a inventar un deporte.
 */

export const NEWS_SPORTS = Object.freeze([
  "futbol", "baloncesto", "motor", "tenis", "otros"
]);

export const NEWS_SPORT_LABELS = Object.freeze({
  futbol: "Fútbol",
  baloncesto: "Baloncesto",
  motor: "Motor",
  tenis: "Tenis",
  otros: "Otros"
});

// Sin acentos y en minúsculas, para comparar con las palabras clave igual.
function plain(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_/]+/g, " ");
}

function headlineText(headline) {
  return plain(`${headline?.title || ""} ${headline?.summary || ""}`);
}

// Segmentos de la ruta del enlace, sin acentos: /deportes/malagacf/... ->
// ["deportes", "malagacf", ...]. Solo segmentos exactos, nunca subcadenas
// del slug, para no clasificar por una palabra casual del titular en la URL.
function urlSegments(headline) {
  try {
    return new URL(headline?.url || "").pathname
      .split("/")
      .map(segment => plain(segment).trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Palabras clave por deporte con peso: 2 = señal casi inequívoca
// (competición, nombre propio), 1 = término compartido entre deportes que
// solo decide si no hay nada mejor. Se buscan como palabra completa (con
// plural opcional), así "gol" no salta dentro de "golpe".
const KEYWORDS = {
  futbol: [
    ["laliga", 2], ["hypermotion", 2], ["champions league", 2],
    ["liga de campeones", 2], ["europa league", 2], ["conference league", 2],
    ["premier league", 2], ["serie a", 2], ["bundesliga", 2], ["ligue 1", 2],
    ["liga f", 2], ["primera federacion", 2], ["segunda division", 2],
    ["real madrid", 1], ["barca", 1], ["atletico de madrid", 2], ["sevilla fc", 2],
    ["real betis", 2], ["athletic club", 2], ["real sociedad", 1], ["villarreal", 1],
    ["malaga cf", 2], ["penalti", 2], ["fuera de juego", 2], ["delantero", 1],
    ["centrocampista", 2], ["portero", 1], ["gol", 1], ["champions", 1],
    ["fichaje", 1], ["banquillo", 1], ["derbi", 1], ["liga", 1]
  ],
  baloncesto: [
    ["acb", 2], ["euroliga", 2], ["eurocup", 2], ["nba", 2], ["liga endesa", 2],
    ["unicaja", 2], ["baskonia", 2], ["canasta", 2], ["triple", 1], ["rebote", 2],
    ["pivot", 1], ["alero", 1], ["baloncesto", 2], ["copa del rey de baloncesto", 2],
    ["playoff", 1], ["mate", 1]
  ],
  motor: [
    ["f1", 2], ["formula 1", 2], ["motogp", 2], ["moto2", 2], ["moto3", 2],
    ["gran premio", 2], ["alonso", 2], ["marquez", 2], ["sainz", 2],
    ["verstappen", 2], ["hamilton", 2], ["leclerc", 2], ["monoplaza", 2],
    ["escuderia", 2], ["parrilla", 1], ["pole", 1], ["circuito", 1],
    ["rally", 2], ["dakar", 2], ["superbike", 2], ["ducati", 1], ["ferrari", 1],
    ["motor", 1], ["piloto", 1]
  ],
  tenis: [
    ["atp", 2], ["wta", 2], ["alcaraz", 2], ["nadal", 2], ["djokovic", 2],
    ["sinner", 2], ["raqueta", 2], ["wimbledon", 2], ["roland garros", 2],
    ["grand slam", 2], ["copa davis", 2], ["tie break", 2], ["doble falta", 2],
    ["saque directo", 2], ["tenis", 2], ["set", 1], ["pista central", 1]
  ]
};

// Frases largas primero: al contar "liga endesa" se enmascara el tramo y
// el "liga" suelto de fútbol ya no recuenta esas mismas palabras.
const KEYWORD_PATTERNS = Object.fromEntries(
  Object.entries(KEYWORDS).map(([sport, words]) => [sport,
    [...words]
      .sort((a, b) => b[0].length - a[0].length)
      .map(([word, weight]) => ({
        weight,
        pattern: new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:e?s)?\\b`, "g")
      }))])
);

function keywordScore(sport, text) {
  let rest = text;
  let score = 0;
  for (const { pattern, weight } of KEYWORD_PATTERNS[sport]) {
    const masked = rest.replace(pattern, match => " ".repeat(match.length));
    if (masked !== rest) {
      score += weight;
      rest = masked;
    }
  }
  return score;
}

// Sección declarada por el robot o implícita en la fuente/ruta. Devuelve
// null si no hay señal fiable; nunca adivina desde el nombre del medio
// generalista (MARCA o Mundo Deportivo mezclan deportes en portada).
function sectionSport(headline) {
  const section = plain(headline?.section).trim();
  if (NEWS_SPORTS.includes(section) && section !== "otros") return section;
  const source = plain(headline?.source);
  const fromSource = source.match(/\b(futbol|baloncesto|motor|tenis)\b/);
  if (fromSource) return fromSource[1];
  const segments = urlSegments(headline);
  if (segments.includes("malagacf")) return "futbol";
  const fromUrl = segments.find(segment =>
    ["futbol", "baloncesto", "motor", "tenis"].includes(segment));
  return fromUrl || null;
}

export function categorizeHeadline(headline) {
  const bySection = sectionSport(headline);
  if (bySection) return bySection;
  // Un titular del Málaga CF es fútbol aunque no traiga más contexto.
  if (isMalagaCf(headline)) return "futbol";
  const text = headlineText(headline);
  let best = "otros";
  let bestScore = 0;
  let tied = false;
  for (const sport of NEWS_SPORTS.slice(0, 4)) {
    const score = keywordScore(sport, text);
    if (score > bestScore) {
      best = sport;
      bestScore = score;
      tied = false;
    } else if (score === bestScore && score > 0) {
      tied = true;
    }
  }
  // Empate entre deportes: no se elige a cara o cruz, va a "otros".
  return tied ? "otros" : best;
}

// Contexto que convierte un "Málaga" a secas en el club y no en la ciudad.
const CLUB_CONTEXT = /\b(gol|partido|liga|fichaje|entrenador|victoria|derrota|empate|ascenso|descenso|delantero|portero|banquillo|aficion|jornada|clasificacion|playoff|hypermotion|temporada|capitan|vestuario|cesion|renovacion|traspaso|cantera|filial|femenino)\b/;
// Señales de que ese "Málaga" es la ciudad u otro deporte, no el club.
const NOT_CLUB = /\b(unicaja|baloncesto|acb|euroliga|maraton|atletismo|ayuntamiento|alcalde|puerto|aeropuerto|playa|turismo|feria|metro|trafico|incendio|policia|hospital|universidad|provincia)\b/;
// Prensa local: en Diario Sur y Málaga Hoy, "blanquiazul" es el Málaga CF.
// En un medio nacional puede ser el Dépor, el Espanyol o el Tenerife.
const LOCAL_SOURCES = /\b(diario sur|malaga hoy)\b/;

/**
 * ¿Habla el titular del Málaga CF? Exige contexto de club: "Málaga" a secas
 * en la prensa local suele ser la ciudad. Señales suficientes por sí solas:
 * "Málaga CF", "Málaga Club de Fútbol", "La Rosaleda" y la ruta /malagacf/.
 * "Blanquiazul" solo cuenta con contexto malagueño o en prensa local.
 */
export function isMalagaCf(headline) {
  if (urlSegments(headline).includes("malagacf")) return true;
  const text = headlineText(headline);
  if (/\bmalaga (cf|club de futbol)\b/.test(text)) return true;
  if (/\bla rosaleda\b/.test(text)) return true;
  // El Unicaja es el club de baloncesto de la ciudad, no el Málaga CF.
  if (/\bunicaja\b/.test(text)) return false;
  if (/\bblanquiazul(?:es)?\b/.test(text)
    && (/\bmalaga\b/.test(text) || LOCAL_SOURCES.test(plain(headline?.source)))) {
    return true;
  }
  if (!/\bmalaga\b/.test(text) || /\bmalaga hoy\b/.test(text)) return false;
  if (NOT_CLUB.test(text)) return false;
  // "El Málaga gana / del Málaga / al Málaga": referencia al equipo.
  if (/\b(el|del|al) malaga\b/.test(text)) return true;
  return CLUB_CONTEXT.test(text);
}

/**
 * Agrupa titulares para las pestañas por deporte y el bloque de destacados
 * del Málaga CF. Orden: fecha descendente (sin fecha, al final). Duplicados
 * por enlace (sin query ni fragmento) se quedan una sola vez, el más
 * reciente; el robot ya deduplica, esto es defensa ante datos viejos.
 *
 * Decisión: un destacado del Málaga CF SIGUE también en su pestaña de
 * fútbol. Las pestañas deben estar completas y sus contadores sumar el
 * total; destacados es un bloque de realce, no una extracción. Si la vista
 * muestra ambos a la vez, es la vista quien puede no repetirlo visualmente.
 *
 * Cada titular devuelto es una copia con `deporte` y `malagaCf` añadidos;
 * la entrada no se muta. `total` cuenta titulares únicos válidos.
 */
export function groupNews(headlines) {
  const valid = (Array.isArray(headlines) ? headlines : [])
    .filter(item => item && typeof item.title === "string" && item.title.trim()
      && typeof item.url === "string" && item.url.trim());
  const sorted = [...valid].sort((a, b) =>
    String(b.publishedAt || "").localeCompare(String(a.publishedAt || "")));
  const seen = new Set();
  const porDeporte = Object.fromEntries(NEWS_SPORTS.map(sport => [sport, []]));
  const destacadosMalaga = [];
  let total = 0;
  for (const item of sorted) {
    const key = item.url.replace(/[?#].*$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    total += 1;
    const deporte = categorizeHeadline(item);
    const malagaCf = isMalagaCf(item);
    const enriched = { ...item, deporte, malagaCf };
    porDeporte[deporte].push(enriched);
    if (malagaCf) destacadosMalaga.push(enriched);
  }
  return { destacadosMalaga, porDeporte, total };
}
