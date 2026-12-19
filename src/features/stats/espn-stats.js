// Clasificaciones y líderes (goleadores / asistencias / porterías a cero)
// desde los endpoints públicos no oficiales de ESPN. Sin claves, sin
// scraping: solo JSON público de site.api.espn.com, el mismo origen que
// ya usa src/data/providers/espn.js para la agenda.
//
// Validación en vivo (2026-12-19, Node fetch contra las APIs reales):
//   - Clasificación: GET /apis/v2/sports/soccer/{liga}/standings
//     LaLiga (20 equipos), Hypermotion (22), Premier (20), Champions (36,
//     fase liga), Europa (36), Conference (36), Serie A (20),
//     Bundesliga (18) y Ligue 1 (18) devuelven tabla real con posición,
//     PJ, G/E/P, GF, GC, diferencia, puntos y nota de zona
//     (Champions League / Relegation / Qualifies for round of 16…).
//     Copa del Rey responde 200 pero sin tabla (eliminatorias: children
//     vacío), así que se declara «sin clasificación», no se inventa.
//   - Líderes: GET /apis/site/v2/sports/soccer/{liga}/statistics
//     OJO: /leaders en site.api devuelve HTTP 404 en las 10 competiciones
//     (verificado); las tablas viven en /statistics, campo `stats`, con
//     exactamente dos categorías: goalsLeaders y assistsLeaders (50
//     jugadores cada una en las 10 competiciones, incluida Copa del Rey).
//   - Porterías a cero: ESPN NO las publica en ninguna de las 10. Ni
//     /statistics (solo goles y asistencias) ni el endpoint core
//     (sports.core.api.espn.com/.../seasons/2026/types/1/leaders, 12
//     categorías: goles, asistencias, tiros, tarjetas, faltas, pases y
//     `saves`/paradas) traen cleanSheets. Las paradas no son porterías a
//     cero y no se deducen del marcador (no sabemos qué portero jugó):
//     la tabla se declara no publicada, igual que hacía Mi Todo.
//   - ACB: ESPN no ofrece la liga ACB. El código basketball/acb es la
//     Copa del Rey de baloncesto (standings sin hijos, scoreboard sin
//     eventos, statistics HTTP 500) y basketball/esp.1 y variantes dan
//     HTTP 400. Se declara sin cobertura; no se consulta ningún endpoint
//     que finja ser la ACB.
//
// Nada de fallos silenciosos: cada fetch devuelve un resultado
// estructurado que distingue «ok», «la fuente no ha devuelto datos»
// (status "no-data", la petición respondió pero sin tabla) y error de
// red/HTTP (status "error"), siempre con mensaje en español.

export const ESPN_STATS_CACHE_TTL_MS = 50 * 60_000; // 50 min (entre 45 y 60)
export const ESPN_STATS_TIMEOUT_MS = 12_000;
export const ESPN_STATS_VALIDATED_AT = "2026-12-19";

const STANDINGS_BASE = "https://site.api.espn.com/apis/v2/sports";
const SITE_BASE = "https://site.api.espn.com/apis/site/v2/sports";

// Cobertura declarada según la validación en vivo de arriba. `coverage`
// dice qué publica ESPN hoy para cada competición; si la fuente cambia,
// el fetch lo refleja en el resultado (status/mensaje), no en silencio.
export const ESPN_STATS_COMPETITIONS = [
  { code: "esp.1", name: "LaLiga", country: "España", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "esp.2", name: "LaLiga Hypermotion", country: "España", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "eng.1", name: "Premier League", country: "Inglaterra", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "uefa.champions", name: "UEFA Champions League", country: "Europa", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "uefa.europa", name: "UEFA Europa League", country: "Europa", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "uefa.europa.conf", name: "UEFA Conference League", country: "Europa", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "ita.1", name: "Serie A", country: "Italia", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "ger.1", name: "Bundesliga", country: "Alemania", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "fra.1", name: "Ligue 1", country: "Francia", sport: "soccer",
    coverage: { standings: true, goals: true, assists: true, cleanSheets: false } },
  { code: "esp.copa_del_rey", name: "Copa del Rey", country: "España", sport: "soccer",
    coverage: { standings: false, goals: true, assists: true, cleanSheets: false },
    coverageNote: "Competición por eliminatorias: ESPN no publica clasificación, pero sí goleadores y asistencias." },
  { code: "acb", name: "Liga ACB", country: "España", sport: "basketball",
    coverage: { standings: false, goals: false, assists: false, cleanSheets: false },
    coverageNote: "ESPN no ofrece la Liga ACB (su código «acb» es la Copa del Rey de baloncesto, sin tabla ni estadísticas); sin cobertura declarada." }
];

export function findEspnStatsCompetition(code) {
  return ESPN_STATS_COMPETITIONS.find(item => item.code === code) || null;
}

export function espnStandingsUrl(competition) {
  return `${STANDINGS_BASE}/${competition.sport}/${competition.code}/standings`;
}

export function espnLeadersUrl(competition) {
  // /statistics, no /leaders: este último devuelve HTTP 404 (verificado).
  return `${SITE_BASE}/${competition.sport}/${competition.code}/statistics`;
}

/* ---------- Parseo puro: clasificación ---------- */

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).replace("+", "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function statValue(entry, name) {
  const stat = (Array.isArray(entry?.stats) ? entry.stats : []).find(item => item?.name === name);
  if (!stat) return null;
  return numeric(stat.value !== null && stat.value !== undefined ? stat.value : stat.displayValue);
}

function parseStandingRow(entry, index, groupName) {
  const team = entry?.team || {};
  const name = String(team.displayName || team.name || "").trim();
  if (!name) return null;
  const gf = statValue(entry, "pointsFor");
  const ga = statValue(entry, "pointsAgainst");
  let gd = statValue(entry, "pointDifferential");
  // La diferencia solo se calcula si la fuente da GF y GC: es aritmética
  // sobre datos reales, nunca un dato inventado.
  if (gd === null && gf !== null && ga !== null) gd = gf - ga;
  return {
    position: statValue(entry, "rank") ?? index + 1,
    team: {
      id: team.id !== null && team.id !== undefined ? String(team.id) : null,
      name,
      shortName: team.abbreviation || team.shortDisplayName || null,
      logoUrl: Array.isArray(team.logos) ? (team.logos[0]?.href || null) : null
    },
    group: groupName || null,
    played: statValue(entry, "gamesPlayed"),
    won: statValue(entry, "wins"),
    drawn: statValue(entry, "ties"),
    lost: statValue(entry, "losses"),
    gf,
    ga,
    gd,
    points: statValue(entry, "points"),
    // Zona tal como la nombra ESPN (en inglés en la fuente: «Champions
    // League», «Relegation», «Qualifies for round of 16»…); la UI decide
    // si la traduce. null si la fuente no marca zona para esa fila.
    zone: entry?.note?.description || null,
    zoneColor: entry?.note?.color || null
  };
}

/**
 * Normaliza la respuesta de standings de ESPN.
 * Devuelve { season, groups: [{ name, rows }], rows } donde cada fila es
 * { position, team: {id,name,shortName,logoUrl}, group, played, won,
 *   drawn, lost, gf, ga, gd, points, zone, zoneColor }.
 * Los campos que la fuente no traiga quedan en null, no se rellenan.
 * Sin tabla (p. ej. Copa del Rey) devuelve groups/rows vacíos.
 */
export function parseEspnStandings(json) {
  const season = json?.season?.displayName || null;
  const groups = [];
  const children = Array.isArray(json?.children) ? json.children : [];
  const sources = children.length
    ? children.map(child => ({ name: child?.name || null, entries: child?.standings?.entries }))
    : [{ name: json?.name || null, entries: json?.standings?.entries }];
  for (const source of sources) {
    const entries = Array.isArray(source.entries) ? source.entries : [];
    const rows = entries
      .map((entry, index) => parseStandingRow(entry, index, source.name))
      .filter(Boolean)
      .sort((a, b) => a.position - b.position);
    if (rows.length) groups.push({ name: source.name, rows });
  }
  return { season, groups, rows: groups.flatMap(group => group.rows) };
}

/* ---------- Parseo puro: goleadores / asistencias / porterías ---------- */

// Categorías tramposas que nunca deben colarse como goles/asistencias/
// porterías: goles en contra o en propia puerta, paradas (no son
// porterías a cero), tarjetas, faltas, tiros, pases y medias por partido.
const EXCLUDED_CATEGORY = /against|conceded|allowed|own ?goals?|saves?|saved|yellow|red ?cards?|cards?|fouls|shots|passes|per ?game|per ?90|average|en contra|propia|paradas|tarjetas/;

function leaderTableKey(category) {
  const label = `${category?.name || ""} ${category?.displayName || ""}`.toLowerCase();
  if (EXCLUDED_CATEGORY.test(label)) return null;
  if (/clean ?sheets?|shutouts?|porter[ií]as a cero/.test(label)) return "cleanSheets";
  if (String(category?.abbreviation || "").toUpperCase() === "CS") return "cleanSheets";
  if (/assists?|asistencias?/.test(label)) return "assists";
  if (/\bgoals?\b|goalsleaders|goles|top ?scorers?|scorers?|goleadores/.test(label)) return "goals";
  return null;
}

function leaderCategories(json) {
  if (!json || typeof json !== "object") return [];
  const candidates = [
    json.stats, // forma real de /statistics (verificada en vivo)
    json.leaders?.categories,
    json.categories,
    json.statistics?.categories,
    Array.isArray(json.leaders) ? json.leaders : null
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length) return list.filter(item => item && typeof item === "object");
  }
  return [];
}

function leaderRow(entry) {
  if (!entry || typeof entry !== "object") return null;
  const athlete = entry.athlete || entry.player || {};
  const player = String(athlete.displayName || athlete.fullName || athlete.shortName || athlete.name || entry.playerName || "").trim();
  const teamObj = athlete.team || entry.team || {};
  const team = String(teamObj.displayName || teamObj.name || teamObj.shortDisplayName || teamObj.abbreviation || entry.teamName || "").trim() || null;
  const value = numeric(entry.value !== null && entry.value !== undefined ? entry.value : entry.displayValue);
  if (!player || value === null) return null;
  return { player, team, value };
}

/**
 * Normaliza las categorías de líderes de ESPN a
 * { season, goals: [{position,player,team,value}], assists: [...],
 *   cleanSheets: [...] }.
 * Si una categoría no viene (hoy: porterías a cero en todas), su lista
 * queda vacía: declararlo es cosa del resultado de fetch, no se rellena.
 * Ante duplicados (el endpoint core trae goalsLeaders y goals) se queda
 * la variante «…Leaders», que es la tabla que publica /statistics.
 */
export function parseEspnLeaders(json, { limit = 20 } = {}) {
  const tables = { goals: [], assists: [], cleanSheets: [] };
  const chosenPriority = { goals: -1, assists: -1, cleanSheets: -1 };
  for (const category of leaderCategories(json)) {
    const key = leaderTableKey(category);
    if (!key) continue;
    const priority = /leaders$/i.test(String(category.name || "")) ? 1 : 0;
    if (tables[key].length && priority <= chosenPriority[key]) continue;
    const entries = category.leaders || category.athletes || category.entries || category.players || [];
    if (!Array.isArray(entries)) continue;
    const seen = new Set();
    const rows = [];
    for (const entry of entries) {
      const row = leaderRow(entry);
      if (!row) continue;
      const id = `${row.player}|${row.team || ""}`.toLowerCase();
      if (seen.has(id)) continue;
      seen.add(id);
      rows.push(row);
    }
    if (!rows.length) continue;
    rows.sort((a, b) => b.value - a.value || a.player.localeCompare(b.player, "es"));
    tables[key] = rows.slice(0, limit).map((row, index) => ({ position: index + 1, ...row }));
    chosenPriority[key] = priority;
  }
  return { season: json?.season?.displayName || null, ...tables };
}

/* ---------- Fetch con caché en memoria y resultado estructurado ---------- */

const cache = new Map(); // clave -> { expiresAt, result }

export function clearEspnStatsCache() {
  cache.clear();
}

async function fetchJson(url, { fetchImpl, timeoutMs, signal }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("timeout")), timeoutMs);
  const onAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" }
    });
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }
    return await response.json();
  } catch (error) {
    if (controller.signal.aborted && controller.signal.reason?.message === "timeout") {
      const timeout = new Error("timeout");
      timeout.isTimeout = true;
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onAbort);
  }
}

function errorMessage(competition, what, error, timeoutMs) {
  if (error?.isTimeout) {
    return `ESPN tardó más de ${Math.round(timeoutMs / 1000)} s en responder al consultar ${what} de ${competition.name}. Comprueba tu conexión e inténtalo de nuevo.`;
  }
  if (error?.status) {
    return `ESPN respondió con un error (HTTP ${error.status}) al consultar ${what} de ${competition.name}. Inténtalo de nuevo más tarde.`;
  }
  return `No se pudo conectar con ESPN para consultar ${what} de ${competition.name}. Comprueba tu conexión e inténtalo de nuevo.`;
}

async function cachedFetch(key, force, load) {
  const hit = cache.get(key);
  if (!force && hit && hit.expiresAt > Date.now()) {
    return { ...hit.result, fromCache: true };
  }
  const result = await load();
  // Solo se cachean respuestas de la fuente (ok / sin datos). Un error de
  // red no se cachea: el siguiente intento debe poder reintentar.
  if (result.status !== "error") {
    cache.set(key, { expiresAt: Date.now() + ESPN_STATS_CACHE_TTL_MS, result });
  }
  return { ...result, fromCache: false };
}

function unknownCompetition(code, extra) {
  return {
    status: "error",
    competition: null,
    fetchedAt: new Date().toISOString(),
    fromCache: false,
    message: `Competición no soportada en clasificaciones y líderes: «${code}».`,
    ...extra
  };
}

/**
 * Clasificación de una competición.
 * -> { status: "ok"|"no-data"|"error", competition, season, groups, rows,
 *      fetchedAt, fromCache, message }
 * "no-data" = ESPN respondió pero no publica tabla (p. ej. Copa del Rey,
 * ACB); "error" = red/HTTP/timeout. Mensaje siempre en español.
 */
export async function fetchEspnStandings(code, { fetchImpl = fetch, timeoutMs = ESPN_STATS_TIMEOUT_MS, signal, force = false } = {}) {
  const competition = findEspnStatsCompetition(code);
  if (!competition) return unknownCompetition(code, { season: null, groups: [], rows: [] });
  if (!competition.coverage.standings && competition.sport !== "soccer") {
    // ACB: no hay endpoint de liga que consultar; se declara sin fingir.
    return {
      status: "no-data", competition, season: null, groups: [], rows: [],
      fetchedAt: new Date().toISOString(), fromCache: false,
      message: `La fuente no publica clasificación de ${competition.name}: ${competition.coverageNote}`
    };
  }
  return cachedFetch(`standings:${code}`, force, async () => {
    const fetchedAt = new Date().toISOString();
    try {
      const json = await fetchJson(espnStandingsUrl(competition), { fetchImpl, timeoutMs, signal });
      const { season, groups, rows } = parseEspnStandings(json);
      if (!rows.length) {
        return {
          status: "no-data", competition, season, groups: [], rows: [], fetchedAt,
          message: competition.coverageNote
            ? `ESPN no ha devuelto clasificación de ${competition.name}. ${competition.coverageNote}`
            : `ESPN no ha devuelto clasificación de ${competition.name} en esta consulta. No se inventa ningún dato; puedes reintentarlo.`
        };
      }
      return {
        status: "ok", competition, season, groups, rows, fetchedAt,
        message: `Clasificación de ${competition.name} actualizada desde ESPN${season ? ` (${season})` : ""}.`
      };
    } catch (error) {
      return {
        status: "error", competition, season: null, groups: [], rows: [], fetchedAt,
        message: errorMessage(competition, "la clasificación", error, timeoutMs)
      };
    }
  });
}

/**
 * Goleadores, asistencias y porterías a cero de una competición.
 * -> { status, competition, season, goals, assists, cleanSheets,
 *      returned: {goals,assists,cleanSheets} (qué tablas trajo ESTA
 *      respuesta), fetchedAt, fromCache, message }
 * Hoy ESPN solo publica goles y asistencias: cleanSheets vendrá vacío y
 * el mensaje lo declara expresamente.
 */
export async function fetchEspnLeaders(code, { fetchImpl = fetch, timeoutMs = ESPN_STATS_TIMEOUT_MS, signal, force = false, limit = 20 } = {}) {
  const competition = findEspnStatsCompetition(code);
  const empty = { season: null, goals: [], assists: [], cleanSheets: [], returned: { goals: false, assists: false, cleanSheets: false } };
  if (!competition) return unknownCompetition(code, empty);
  if (!competition.coverage.goals && !competition.coverage.assists && competition.sport !== "soccer") {
    return {
      status: "no-data", competition, ...empty,
      fetchedAt: new Date().toISOString(), fromCache: false,
      message: `La fuente no publica goleadores, asistencias ni porterías a cero de ${competition.name}: ${competition.coverageNote}`
    };
  }
  return cachedFetch(`leaders:${code}:${limit}`, force, async () => {
    const fetchedAt = new Date().toISOString();
    try {
      const json = await fetchJson(espnLeadersUrl(competition), { fetchImpl, timeoutMs, signal });
      const { season, goals, assists, cleanSheets } = parseEspnLeaders(json, { limit });
      const returned = { goals: goals.length > 0, assists: assists.length > 0, cleanSheets: cleanSheets.length > 0 };
      if (!returned.goals && !returned.assists && !returned.cleanSheets) {
        return {
          status: "no-data", competition, season, goals, assists, cleanSheets, returned, fetchedAt,
          message: `ESPN no ha devuelto goleadores, asistencias ni porterías a cero de ${competition.name} en esta consulta. No se inventa ningún dato; puedes reintentarlo.`
        };
      }
      const missing = [
        returned.goals ? null : "goleadores",
        returned.assists ? null : "asistencias",
        returned.cleanSheets ? null : "porterías a cero"
      ].filter(Boolean);
      return {
        status: "ok", competition, season, goals, assists, cleanSheets, returned, fetchedAt,
        message: missing.length
          ? `Tablas de ${competition.name} actualizadas desde ESPN. La fuente no publica ${missing.join(" ni ")} para esta competición.`
          : `Goleadores, asistencias y porterías a cero de ${competition.name} actualizados desde ESPN.`
      };
    } catch (error) {
      return {
        status: "error", competition, ...empty, fetchedAt,
        message: errorMessage(competition, "goleadores, asistencias y porterías a cero", error, timeoutMs)
      };
    }
  });
}
