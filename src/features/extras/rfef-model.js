// Primera Federación (1ª RFEF) para Mi-TV: constantes y funciones puras
// listas para que el coordinador las conecte en espn.js, espn-stats.js,
// thesportsdb.js, watch-options.js, official-links.js y main.js.
// Este módulo no hace fetch ni toca la UI.
//
// Evidencia recogida el 2026-12-22 (peticiones reales, sin clave):
//
// ESPN: NO publica la Primera Federación española.
//   - La sospecha «esp.3» se comprobó contra la API pública y devuelve
//     HTTP 400 en los tres endpoints que usa Mi-TV:
//       GET site.api.espn.com/apis/site/v2/sports/soccer/esp.3/scoreboard?dates=202612
//         -> 400 "Failed to get events endpoint."
//       GET site.api.espn.com/apis/v2/sports/soccer/esp.3/standings
//         -> 400 "Unable to retrieve any standings information for esp.3"
//       GET site.api.espn.com/apis/site/v2/sports/soccer/esp.3/statistics
//         -> 400 (la liga esp.3 no existe en el core de ESPN)
//   - La búsqueda web no encuentra página de ESPN de la competición ni
//     documentación con un código alternativo. Conclusión: no se añade
//     ninguna entrada a LEAGUES (espn.js) ni a ESPN_STATS_COMPETITIONS
//     (espn-stats.js); hacerlo fingiría una cobertura que no existe.
//
// TheSportsDB: SÍ la publica, en dos ligas (una por grupo), pero la clave
// gratuita ya usada por Mi-TV capa las respuestas. Verificado en vivo:
//   - lookupleague 5086 = "Spanish Primera Federación Group 1",
//     5088 = "Spanish Primera Federación Group 2", temporada 2026-2027.
//   - eventsday (p. ej. 2026-12-20, grupo 2) devuelve partidos reales con
//     marcador y estado FT, pero máximo 3 por día y grupo: en una jornada
//     con más de 3 partidos del grupo el mismo día faltarán algunos.
//   - eventsnextleague devuelve 1 solo partido por grupo.
//   - lookuptable 2026-2027 devuelve solo las 5 primeras filas de cada
//     grupo (líderes reales: Lugo 39 pts y Real Zaragoza 40 pts tras la
//     jornada 17), no la tabla de 20. Hay que declararlo como «top 5»,
//     nunca presentarlo como clasificación completa.
//   - eventsseason devuelve 15 eventos (no la temporada completa).
// Cobertura real posible: agenda/resultados PARCIALES por día y grupo, y
// clasificación PARCIAL (top 5 por grupo). Sin goleadores/asistencias.
//
// Dónde verlo legal en España 2026-27 (fuentes: guías actualizadas en
// noviembre-diciembre de 2026 y páginas oficiales de las plataformas):
//   - Todos los partidos (20 por jornada + playoff), de pago:
//     FootballClub (footballclub.pro, dominio anunciado por la propia
//     plataforma) y FANPLAY TV (fanplaytves.com/primera-federacion.html).
//   - Canal lineal «Primera Federación» con los 10 partidos destacados de
//     cada jornada, de pago según operador/paquete: DAZN, Movistar Plus+
//     (dial 53), Orange (dial 125) y otros (+Media, ZapiTV, Embou…).
//     Para un partido concreto es «comprobar»: solo si entra en los 10.
//   - En abierto, gratis solo en su territorio y solo el partido elegido
//     de los equipos de la zona: Aragón TV/Aragón Play, TVG, Esport3,
//     La 7 (Murcia) y Betevé. Canal Sur, Telemadrid, EITB y Canal
//     Extremadura no emiten la categoría esta temporada, así que desde
//     Andalucía no consta partido gratis por autonómica.
//   - FEF TV ya no es la vía (la RFEF cortó con ATM Broadcast en 2025) y
//     LaLiga+ cerró el 30 de junio: ninguna de las dos se codifica.
//   - No consta una vía gratuita para ver la competición entera ni un
//     partido gratis nacional garantizado cada jornada.

export const RFEF_VERIFIED_AT = "2026-12-22";
export const RFEF_SEASON = "2026-2027";

export const RFEF_COMPETITION = {
  name: "Primera Federación",
  aliases: ["Primera RFEF", "1ª RFEF", "Primera División RFEF"],
  country: "España",
  sport: "football",
  groups: [1, 2],
  teamsPerGroup: 20
};

// ESPN: sin cobertura verificada. `competition` y `statsEntry` son null a
// propósito: el coordinador NO debe añadir nada a espn.js ni a
// espn-stats.js para esta competición.
export const RFEF_ESPN_COVERAGE = {
  verified: false,
  code: null,
  attemptedCode: "esp.3",
  checkedAt: RFEF_VERIFIED_AT,
  evidence:
    "site.api.espn.com devuelve HTTP 400 para soccer/esp.3 en scoreboard, standings y statistics; no consta código ESPN alternativo ni página de la competición.",
  competition: null,
  statsEntry: null
};

// Ligas de TheSportsDB verificadas en vivo (una por grupo). `name` es el
// nombre a mostrar en Mi-TV; `sourceName` es el nombre literal de la
// fuente, útil para mapear LEAGUE_NAMES en thesportsdb.js si hiciera falta.
export const RFEF_THESPORTSDB_LEAGUES = [
  {
    id: 5086,
    group: 1,
    name: "Primera Federación · Grupo 1",
    sourceName: "Spanish Primera Federación Group 1",
    sport: "football",
    country: "España",
    season: RFEF_SEASON,
    url: "https://www.thesportsdb.com/league/5086-spanish-primera-federaci%c3%b3n-group-1"
  },
  {
    id: 5088,
    group: 2,
    name: "Primera Federación · Grupo 2",
    sourceName: "Spanish Primera Federación Group 2",
    sport: "football",
    country: "España",
    season: RFEF_SEASON,
    url: "https://www.thesportsdb.com/league/5088-spanish-primera-federaci%c3%b3n-group-2"
  }
];

// Entradas con la forma exacta de DAY_LEAGUES en thesportsdb.js
// ({ id, name, sport, days }), listas para concatenar allí. Ojo al coste:
// 2 grupos × 12 días = 24 peticiones más por carga de agenda (con caché
// de 6 h en el proveedor) y cada respuesta viene capada a 3 partidos.
export const RFEF_THESPORTSDB_DAY_LEAGUES = RFEF_THESPORTSDB_LEAGUES.map(league => ({
  id: league.id,
  name: league.name,
  sport: league.sport,
  days: 12
}));

// Entradas de clasificación/estadísticas: NO van en ESPN_STATS_COMPETITIONS
// (ESPN no la publica); se sirven con getCompetitionDetails(id) de
// TheSportsDB, que ya parsea lookuptable. La tabla gratuita trae solo el
// top 5 de cada grupo: `standingsRows` lo declara para que la UI no la
// presente como clasificación completa. Sin goleadores ni asistencias.
export const RFEF_STATS_ENTRIES = RFEF_THESPORTSDB_LEAGUES.map(league => ({
  id: String(league.id),
  code: null,
  name: league.name,
  country: league.country,
  sport: "soccer",
  provider: "thesportsdb",
  coverage: { standings: true, goals: false, assists: false, cleanSheets: false },
  standingsRows: 5,
  coverageNote:
    "TheSportsDB (clave gratuita) devuelve solo las 5 primeras posiciones de cada grupo; no es la clasificación completa de 20 equipos. ESPN no publica la Primera Federación."
}));

// Nivel de cobertura real, para que la UI declare exactamente esto.
export const RFEF_COVERAGE = {
  level: "parcial",
  espn: false,
  thesportsdb: true,
  agenda: "parcial",
  results: "parcial",
  standings: "parcial-top-5",
  scorers: false,
  caps: {
    eventsPerDayPerGroup: 3,
    nextEventsPerGroup: 1,
    standingsRowsPerGroup: 5,
    seasonEventsPerGroup: 15
  },
  checkedAt: RFEF_VERIFIED_AT
};

// Texto honesto para mostrar en la app junto a la competición.
export const RFEF_COVERAGE_NOTICE =
  "Primera Federación con cobertura parcial: la agenda y los resultados vienen de TheSportsDB, cuya clave gratuita devuelve como máximo 3 partidos por día y grupo, así que pueden faltar partidos de la jornada; la clasificación muestra solo las 5 primeras posiciones de cada grupo. ESPN no publica esta competición. Para el calendario y la clasificación completos, consulta la web oficial de la RFEF.";

// Enlaces oficiales verificados (solo salientes; Mi-TV no copia datos).
// Forma { label, url } como devuelve officialLinksFor(); para pegar en el
// mapa LINKS de official-links.js basta mapear a pares [label, url] bajo
// las claves "Primera Federación · Grupo 1" y "… · Grupo 2".
export const RFEF_OFFICIAL_LINKS = [
  {
    label: "Página oficial RFEF",
    url: "https://rfef.es/es/noticias/competiciones-masculinas/primera-federacion-versus-e-learning"
  },
  {
    label: "Clasificación completa Grupo 1",
    url: "https://futboltotal.futbol/league/primera-division-rfef/grupo-1/clasificacion"
  },
  {
    label: "Clasificación completa Grupo 2",
    url: "https://futboltotal.futbol/league/primera-division-rfef/grupo-2/clasificacion"
  }
];

/* ---------- Dónde verlo legal (forma de watch-options.js) ---------- */

const RFEF_URLS = {
  footballClub: "https://footballclub.pro/",
  fanplayTv: "https://www.fanplaytves.com/primera-federacion.html",
  daznEspana: "https://www.dazn.com/es-ES/home",
  movistarDeportes: "https://www.movistarplus.es/deportes"
};

// Misma lista que NON_FOOTBALL_SPORTS en watch-options.js; se duplica para
// no crear un import circular cuando el coordinador pegue la regla allí.
const RFEF_NON_FOOTBALL_SPORTS = [
  "basketball", "baloncesto", "tennis", "tenis", "golf", "cycling",
  "ciclismo", "rugby", "handball", "balonmano", "volleyball", "voleibol",
  "hockey", "american football", "futbol americano", "nfl", "nba",
  "formula 1", "motogp", "motor"
];

function rfefOption(fields) {
  return {
    url: null,
    verifiedAt: RFEF_VERIFIED_AT,
    sourceType: "oficial",
    recommended: true,
    ...fields
  };
}

// Regla lista para insertar en watchOptionRules ANTES de la regla
// "laliga-ea-sports" (cuyo patrón "primera division" no debe capturar
// "Primera División RFEF") y de cualquier regla genérica de fútbol español.
// Los patrones van sin acentos y en minúsculas, como exige watch-options.js.
// «Primera Federación Iberdrola» es la competición femenina: se excluye.
export const RFEF_WATCH_RULE = {
  id: "primera-federacion",
  label: "Primera Federación",
  patterns: [
    "primera federacion",
    "primera rfef",
    "primera division rfef",
    "1 rfef",
    "1a rfef"
  ],
  excludePatterns: ["iberdrola", "femenina", "women", "futsal", "futbol sala"],
  excludeSports: RFEF_NON_FOOTBALL_SPORTS,
  note: "No consta una vía gratuita para ver la Primera Federación entera ni un partido gratis nacional garantizado: en abierto solo se ven los partidos elegidos por las autonómicas en su territorio. FEF TV y LaLiga+ ya no emiten la categoría en 2026-27.",
  options: [
    rfefOption({
      id: "primera-federacion-footballclub",
      service: "FootballClub",
      accessType: "pago",
      territory: "España",
      spainAccess: "si",
      registration: "si",
      url: RFEF_URLS.footballClub,
      note: "Todos los partidos de Primera Federación (20 por jornada, los dos grupos, y el playoff de ascenso) de pago en FootballClub; comprueba el precio vigente en su web oficial antes de suscribirte."
    }),
    rfefOption({
      id: "primera-federacion-fanplay-tv",
      service: "FANPLAY TV",
      accessType: "pago",
      territory: "España",
      spainAccess: "si",
      registration: "si",
      url: RFEF_URLS.fanplayTv,
      note: "Todos los partidos de Primera Federación (20 por jornada, los dos grupos, y el playoff de ascenso) de pago en FANPLAY TV; comprueba el plan y el precio vigentes en su web oficial."
    }),
    rfefOption({
      id: "primera-federacion-dazn",
      service: "DAZN (canal Primera Federación)",
      accessType: "comprobar",
      territory: "España",
      spainAccess: "comprobar",
      registration: "si",
      url: RFEF_URLS.daznEspana,
      note: "El canal Primera Federación emite de pago los 10 partidos destacados de cada jornada en DAZN; este partido solo se verá si entra en esa selección y en tu paquete, compruébalo antes del inicio."
    }),
    rfefOption({
      id: "primera-federacion-movistar",
      service: "Movistar Plus+ (canal Primera Federación, dial 53)",
      accessType: "comprobar",
      territory: "España",
      spainAccess: "comprobar",
      registration: "si",
      url: RFEF_URLS.movistarDeportes,
      note: "El canal Primera Federación emite de pago los 10 partidos destacados de cada jornada en Movistar Plus+ (dial 53) y en otros operadores como Orange (dial 125); este partido solo se verá si entra en esa selección y en tu paquete."
    }),
    rfefOption({
      id: "primera-federacion-autonomicas",
      service: "TV autonómicas en abierto (Aragón TV, TVG, Esport3, La 7, Betevé)",
      accessType: "comprobar",
      territory: "España (solo en su territorio)",
      spainAccess: "comprobar",
      registration: "comprobar",
      url: null,
      note: "Gratis solo si una autonómica elige este partido: Aragón TV/Aragón Play, TVG, Esport3, La 7 y Betevé emiten en abierto un partido de los equipos de su zona por jornada, en su territorio. Canal Sur, Telemadrid, EITB y Canal Extremadura no emiten la categoría en 2026-27 (sin URL exacta verificada)."
    })
  ]
};

// Copias de las opciones + nota, por si la UI quiere mostrarlas sin pasar
// por getWatchOptions(). Función pura: no muta la regla.
export function rfefWatchOptions() {
  return {
    options: RFEF_WATCH_RULE.options.map(item => ({ ...item })),
    note: RFEF_WATCH_RULE.note
  };
}

/* ---------- Reconocimiento de la competición ---------- */

function normalizeRfefText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// ¿Es este nombre de competición la Primera Federación masculina?
// Acepta "Primera Federación", "Primera Federación · Grupo 1/2",
// "Spanish Primera Federación Group 1" (nombre de TheSportsDB),
// "Primera RFEF", "1ª RFEF"… Rechaza la femenina (Iberdrola), el fútbol
// sala y cualquier otra competición (LaLiga, Segunda Federación…).
export function isPrimeraFederacionCompetition(value) {
  const text = normalizeRfefText(
    value && typeof value === "object"
      ? value.competition ?? value.competitionName ?? value.league ?? value.name ?? ""
      : value
  );
  if (!text) return false;
  if (/\b(iberdrola|femenina|women|futsal)\b/.test(text)) return false;
  if (text.includes("futbol sala") || text.includes("segunda federacion")) return false;
  const padded = ` ${text} `;
  return RFEF_WATCH_RULE.patterns.some(pattern => padded.includes(` ${pattern} `));
}

// Grupo (1 o 2) si el nombre lo declara; null si no consta.
export function rfefGroupOf(value) {
  const text = normalizeRfefText(
    value && typeof value === "object"
      ? value.competition ?? value.competitionName ?? value.league ?? value.name ?? ""
      : value
  );
  if (!isPrimeraFederacionCompetition(text)) return null;
  const match = text.match(/\b(?:grupo|group) ([12])\b/);
  return match ? Number(match[1]) : null;
}
