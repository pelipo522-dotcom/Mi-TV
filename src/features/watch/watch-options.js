// "Dónde verlo" legal por evento/competición para Mi-TV.
//
// Módulo de datos editable + función pura. Criterio conservador:
// - Solo se codifica lo verificado para la temporada 2026-27 (diciembre de 2026).
// - Nunca se promete una emisión gratuita mundial de LaLiga EA Sports ni de
//   la Champions en directo: no existe una opción así verificada.
// - Cuando la emisión depende del partido elegido esa semana se usa
//   accessType "comprobar", no "gratis".
// - Las opciones gratuitas en otros países pero bloqueadas desde España se
//   incluyen solo como etiqueta informativa (url: null, recommended: false)
//   y nunca como recomendación ni sugiriendo formas de saltarse el bloqueo.
// - Si no hay regla para una competición, se devuelve una lista vacía con una
//   nota honesta en lugar de inventar disponibilidad.
//
// Para actualizar derechos en el futuro basta con editar `watchOptionRules`:
// cada regla tiene patrones de texto (sin acentos, en minúsculas) y la lista
// de opciones que se mostrarán si el evento coincide con ella.

import { RFEF_WATCH_RULE } from "../extras/rfef-model.js";

const VERIFIED_AT = "2026-12-19";

const URLS = {
  movistarDeportes: "https://www.movistarplus.es/deportes",
  daznEspana: "https://www.dazn.com/es-ES/home",
  uefaTv: "https://www.uefa.tv/",
  rtveTeledeporteDirecto: "https://www.rtve.es/play/teledeporte/directo/",
  esport3: "https://www.3cat.cat/3cat/directes/esport3/",
  eurosport: "https://www.eurosport.es/",
  nbaLeaguePass: "https://www.nba.com/league-pass-purchase",
  nwslPlus: "https://plus.nwslsoccer.com/",
  fiba3x3Youtube: "https://www.youtube.com/@FIBA3x3",
  redBullTv: "https://www.redbull.tv/en_US",
  daznBoxingDay2026: "https://www.dazn.com/es-ES/news/futbol/boxing-day-partidos-fechas-horarios-canal-tv-donde-ver-online-premier-league-navidad-espana/5njoykah16xx1xz329g5oup06",
  acbDaznNavidad2026: "https://acb.com/es/liga/noticias/dazn-regala-liga-endesa-por-navidad-todos-los-partidos-del-27-y-30-de-diciembre-gratis-146752",
};

// Rellena los campos comunes de una opción. Cada opción devuelta por
// getWatchOptions() incluye siempre: id, service, accessType, territory,
// spainAccess, registration, url, verifiedAt, sourceType, note y recommended.
function option(fields) {
  return {
    url: null,
    verifiedAt: VERIFIED_AT,
    sourceType: "oficial",
    recommended: true,
    ...fields,
  };
}

// Opciones reutilizadas en varias competiciones. Son funciones para que cada
// regla tenga sus propios objetos (con ids únicos) y editar una no afecte a otra.
const movistarPagoEspana = (id, note) =>
  option({
    id,
    service: "Movistar Plus+",
    accessType: "pago",
    territory: "España",
    spainAccess: "si",
    registration: "si",
    url: URLS.movistarDeportes,
    note,
  });

const daznPagoEspana = (id, note) =>
  option({
    id,
    service: "DAZN",
    accessType: "pago",
    territory: "España",
    spainAccess: "si",
    registration: "si",
    url: URLS.daznEspana,
    note,
  });

const uefaTvResumen = (id, competicion) =>
  option({
    id,
    service: "UEFA.tv",
    accessType: "resumen",
    territory: "Internacional",
    spainAccess: "comprobar",
    registration: "comprobar",
    url: URLS.uefaTv,
    note: `Resúmenes de ${competicion} en UEFA.tv; no es el partido sénior en directo.`,
  });

const rtveComprobar = (id, note) =>
  option({
    id,
    service: "RTVE Play / Teledeporte",
    accessType: "comprobar",
    territory: "España",
    spainAccess: "comprobar",
    registration: "comprobar",
    url: URLS.rtveTeledeporteDirecto,
    note,
  });

// Gratis en otro país pero bloqueado desde España: solo información de
// territorio, sin enlace y sin recomendarlo para verlo desde España.
const cazeTvBrasilBloqueado = (id) =>
  option({
    id,
    service: "CazéTV",
    accessType: "gratis",
    territory: "Brasil",
    spainAccess: "no",
    registration: "comprobar",
    url: null,
    recommended: false,
    note: "Gratis en Brasil, no disponible en España.",
  });

const sportyTvBloqueado = (id) =>
  option({
    id,
    service: "SportyTV",
    accessType: "gratis",
    territory: "Nigeria/Ghana",
    spainAccess: "no",
    registration: "comprobar",
    url: null,
    recommended: false,
    note: "Gratis en Nigeria/Ghana, no disponible en España.",
  });

// Deportes que nunca deben caer en una regla de fútbol UEFA/español aunque el
// nombre de la competición se parezca (p. ej. una "Champions" de baloncesto).
const NON_FOOTBALL_SPORTS = [
  "basketball",
  "baloncesto",
  "tennis",
  "tenis",
  "golf",
  "cycling",
  "ciclismo",
  "rugby",
  "handball",
  "balonmano",
  "volleyball",
  "voleibol",
  "hockey",
  "american football",
  "futbol americano",
  "nfl",
  "nba",
  "formula 1",
  "motogp",
  "motor",
];

export const watchOptionRules = [
  RFEF_WATCH_RULE,
  {
    id: "futbol-sala",
    label: "Fútbol sala",
    patterns: ["futbol sala", "futsal"],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      rtveComprobar(
        "futbol-sala-rtve",
        "Partidos seleccionados de fútbol sala en RTVE Play/Teledeporte; comprueba si este partido está en la programación.",
      ),
      option({
        id: "futbol-sala-youtube-rfef",
        service: "YouTube oficial Futsal RFEF",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "no",
        url: null,
        note: "Algunos partidos se emiten en el canal oficial de YouTube de Futsal RFEF; comprueba el canal oficial esa semana (sin URL exacta verificada).",
      }),
    ],
  },
  {
    id: "uefa-youth-league",
    label: "UEFA Youth League",
    patterns: ["youth league", "liga juvenil uefa", "uefa juvenil"],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      option({
        id: "youth-league-uefa-tv",
        service: "UEFA.tv",
        accessType: "gratis",
        territory: "Internacional",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: URLS.uefaTv,
        note: "La UEFA Youth League se emite gratis en UEFA.tv según el partido; comprueba que este encuentro esté en la programación y si pide registro.",
      }),
    ],
  },
  {
    id: "uefa-champions-league",
    label: "UEFA Champions League",
    patterns: ["champions league", "liga de campeones", "champions"],
    excludePatterns: ["baloncesto", "basketball", "rugby", "hockey", "voleibol", "balonmano", "femenina", "women"],
    excludeSports: NON_FOOTBALL_SPORTS,
    note: "No consta una opción gratuita legal mundial confirmada para la Champions sénior en directo.",
    options: [
      movistarPagoEspana(
        "champions-movistar",
        "Champions League de pago en España con Movistar Plus+; comprueba el canal y el paquete contratado.",
      ),
      uefaTvResumen("champions-uefa-tv-resumen", "la Champions League"),
    ],
  },
  {
    id: "uefa-europa-league",
    label: "UEFA Europa League",
    patterns: ["europa league", "liga europa"],
    excludePatterns: ["baloncesto", "basketball", "femenina", "women"],
    excludeSports: NON_FOOTBALL_SPORTS,
    note: "No consta una opción gratuita legal mundial confirmada para la Europa League sénior en directo.",
    options: [
      movistarPagoEspana(
        "europa-league-movistar",
        "Europa League de pago en España con Movistar Plus+; comprueba el canal y el paquete contratado.",
      ),
      uefaTvResumen("europa-league-uefa-tv-resumen", "la Europa League"),
      cazeTvBrasilBloqueado("europa-league-cazetv-brasil"),
    ],
  },
  {
    id: "uefa-conference-league",
    label: "UEFA Conference League",
    patterns: ["conference league", "liga conferencia", "liga de conferencia"],
    excludePatterns: ["baloncesto", "basketball", "femenina", "women"],
    excludeSports: NON_FOOTBALL_SPORTS,
    note: "No consta una opción gratuita legal mundial confirmada para la Conference League sénior en directo.",
    options: [
      movistarPagoEspana(
        "conference-league-movistar",
        "Conference League de pago en España con Movistar Plus+; comprueba el canal y el paquete contratado.",
      ),
      uefaTvResumen("conference-league-uefa-tv-resumen", "la Conference League"),
      cazeTvBrasilBloqueado("conference-league-cazetv-brasil"),
    ],
  },
  {
    id: "laliga-hypermotion",
    label: "LaLiga Hypermotion",
    // "Segunda" a secas no basta: hace falta contexto español verificable
    // (Hypermotion, LaLiga 2 o Segunda División española) para no afirmar
    // derechos de otra liga.
    patterns: [
      "hypermotion",
      "laliga 2",
      "la liga 2",
      "segunda division espana",
      "segunda division espanola",
      "segunda division de espana",
      "spain segunda",
      "spanish segunda",
    ],
    excludeSports: NON_FOOTBALL_SPORTS,
    note: "No consta un partido gratis nacional verificado en LaLiga Hypermotion.",
    options: [
      option({
        id: "hypermotion-movistar",
        service: "Movistar Plus+ (vía operador)",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.movistarDeportes,
        note: "De pago vía operadores en España; depende del operador y del paquete, no consta que un operador concreto emita todos los partidos ni un partido gratis nacional.",
      }),
      option({
        id: "hypermotion-dazn",
        service: "DAZN (vía operador)",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.daznEspana,
        note: "De pago vía operadores en España; depende del operador y del paquete, no consta que un operador concreto emita todos los partidos ni un partido gratis nacional.",
      }),
    ],
  },
  {
    id: "liga-f",
    label: "Liga F",
    patterns: ["liga f", "primera division femenina", "liga femenina de futbol"],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      rtveComprobar(
        "liga-f-rtve",
        "RTVE y TV3 emiten hasta 4 partidos de Liga F por jornada entre ambas; comprueba si este partido es uno de los elegidos.",
      ),
      option({
        id: "liga-f-3cat",
        service: "3Cat / Esport3",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: URLS.esport3,
        note: "RTVE y TV3 emiten hasta 4 partidos de Liga F por jornada entre ambas; comprueba en 3Cat/Esport3 si este partido es uno de los elegidos.",
      }),
    ],
  },
  {
    id: "copa-del-rey",
    label: "Copa del Rey",
    patterns: ["copa del rey"],
    excludePatterns: ["baloncesto", "basketball", "acb"],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      rtveComprobar(
        "copa-del-rey-rtve",
        "RTVE Play/Teledeporte emite gratis en España los partidos seleccionados de Copa del Rey, no todos; comprueba la programación de esa ronda. Del resto de partidos no consta una emisión oficial verificada.",
      ),
    ],
  },
  {
    id: "laliga-ea-sports",
    label: "LaLiga EA Sports",
    patterns: ["laliga ea", "la liga ea", "laliga", "la liga", "primera division"],
    excludePatterns: [
      "argentina",
      "mexico",
      "chile",
      "uruguay",
      "paraguay",
      "peru",
      "colombia",
      "femenina",
      "futsal",
      "futbol sala",
    ],
    excludeSports: NON_FOOTBALL_SPORTS,
    note: "No existe una opción gratuita legal mundial confirmada para LaLiga EA Sports en directo.",
    options: [
      movistarPagoEspana(
        "laliga-movistar",
        "LaLiga EA Sports de pago en España con Movistar Plus+; comprueba el canal y el paquete contratado.",
      ),
      daznPagoEspana(
        "laliga-dazn",
        "LaLiga EA Sports de pago en España con DAZN; comprueba si este partido entra en el paquete contratado.",
      ),
      option({
        id: "laliga-dazn-abierto-comprobar",
        service: "DAZN (partido en abierto de la jornada)",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: URLS.daznEspana,
        note: "DAZN emite un partido en abierto por jornada, pero este partido solo sería gratis si DAZN lo elige esa semana; comprueba la elección y si pide registro antes de darlo por gratis.",
      }),
      cazeTvBrasilBloqueado("laliga-cazetv-brasil"),
      sportyTvBloqueado("laliga-sportytv-nigeria-ghana"),
    ],
  },
  {
    id: "seleccion-espanola",
    label: "Selección española",
    patterns: [
      "seleccion espanola",
      "seleccion de espana",
      "spain national team",
      "espana seleccion",
      "spain",
      "espana",
    ],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      rtveComprobar(
        "seleccion-espanola-rtve",
        "Los partidos de la selección española suelen verse en RTVE Play/Teledeporte según el partido y la competición; comprueba la programación oficial de esa fecha.",
      ),
    ],
  },
  {
    id: "premier-league",
    label: "Premier League",
    patterns: ["premier league"],
    excludePatterns: ["femenina", "women", "womens"],
    excludeSports: NON_FOOTBALL_SPORTS,
    options: [
      daznPagoEspana(
        "premier-league-dazn",
        "Premier League en España en DAZN; comprueba que este partido entra en el paquete contratado.",
      ),
    ],
  },
  {
    id: "liga-endesa-acb",
    label: "Liga Endesa ACB",
    patterns: ["liga endesa", "liga acb", "spanish liga acb"],
    excludePatterns: ["femenina", "women", "minicopa", "copa del rey"],
    options: [
      daznPagoEspana(
        "liga-endesa-dazn",
        "Liga Endesa en España en DAZN; comprueba que este partido entra en el paquete contratado.",
      ),
    ],
  },
  {
    id: "nfl",
    label: "NFL",
    patterns: ["nfl", "national football league"],
    options: [
      option({
        id: "nfl-mediaset",
        service: "Mediaset Infinity / Cuatro / Be Mad",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: null,
        note: "Más de 50 partidos de la NFL en abierto en España entre Mediaset Infinity, Cuatro y Be Mad según la temporada; comprueba si este partido está entre los elegidos (sin URL exacta verificada).",
      }),
    ],
  },
  {
    id: "la-vuelta",
    label: "La Vuelta",
    patterns: ["la vuelta", "vuelta a espana", "vuelta ciclista", "vuelta espana"],
    options: [
      rtveComprobar(
        "la-vuelta-rtve",
        "La Vuelta en RTVE Play/Teledeporte según la etapa y la programación; comprueba el horario de emisión de esta etapa.",
      ),
      option({
        id: "la-vuelta-eurosport",
        service: "Eurosport",
        accessType: "pago",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.eurosport,
        note: "La Vuelta también en Eurosport de pago; comprueba el paquete y la programación de esta etapa.",
      }),
    ],
  },
  {
    id: "formula-1",
    label: "Fórmula 1",
    patterns: ["formula 1", "formula one", "f1"],
    note: "No consta una opción gratuita confirmada para la Fórmula 1 en directo en España.",
    options: [
      option({
        id: "f1-dazn",
        service: "DAZN",
        accessType: "pago",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.daznEspana,
        note: "Fórmula 1 de pago en España con DAZN; comprueba que la sesión esté en el paquete contratado.",
      }),
      option({
        id: "f1-movistar",
        service: "Movistar Plus+",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.movistarDeportes,
        note: "Fórmula 1 de pago vía Movistar Plus+ según el paquete y los canales incluidos; compruébalo antes de la sesión.",
      }),
    ],
  },
  {
    id: "fiba-3x3",
    label: "FIBA 3x3",
    patterns: ["fiba 3x3", "3x3 world tour", "3x3 challenger"],
    options: [
      option({
        id: "fiba-3x3-youtube",
        service: "YouTube oficial FIBA 3x3",
        accessType: "gratis",
        territory: "Internacional",
        spainAccess: "comprobar",
        registration: "no",
        url: URLS.fiba3x3Youtube,
        note: "Eventos FIBA 3x3 gratis en su canal oficial de YouTube según el torneo; comprueba que este evento se emita allí.",
      }),
    ],
  },
  {
    id: "baloncesto-femenino-feb-minicopa",
    label: "Baloncesto femenino / FEB / Minicopa ACB",
    patterns: [
      "baloncesto femenino",
      "liga femenina endesa",
      "liga femenina de baloncesto",
      "minicopa acb",
      "minicopa",
      "feb",
    ],
    options: [
      rtveComprobar(
        "baloncesto-feb-rtve",
        "Partidos seleccionados en RTVE Play/Teledeporte según la competición; comprueba la programación oficial.",
      ),
      option({
        id: "baloncesto-feb-youtube",
        service: "YouTube oficial (FEB/ACB, según competición)",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "no",
        url: null,
        note: "Algunos partidos se emiten en el canal oficial de YouTube de la FEB o la ACB según la competición; comprueba el canal oficial (sin URL exacta verificada).",
      }),
    ],
  },
  {
    id: "nba",
    label: "NBA",
    patterns: ["nba"],
    options: [
      option({
        id: "nba-league-pass",
        service: "NBA League Pass",
        accessType: "pago",
        territory: "Internacional",
        spainAccess: "si",
        registration: "si",
        url: URLS.nbaLeaguePass,
        note: "NBA de pago con NBA League Pass; comprueba el plan y las posibles restricciones del partido.",
      }),
      option({
        id: "nba-movistar",
        service: "Movistar Plus+",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.movistarDeportes,
        note: "Partidos seleccionados de la NBA en Movistar Plus+ según la programación; comprueba si este partido se emite.",
      }),
      option({
        id: "nba-dazn",
        service: "DAZN",
        accessType: "comprobar",
        territory: "España",
        spainAccess: "comprobar",
        registration: "si",
        url: URLS.daznEspana,
        note: "Partidos seleccionados de la NBA en DAZN según la programación; comprueba si este partido se emite.",
      }),
    ],
  },
  {
    id: "nwsl",
    label: "NWSL",
    patterns: ["nwsl", "national womens soccer league"],
    options: [
      option({
        id: "nwsl-plus",
        service: "NWSL+",
        accessType: "gratis",
        territory: "Internacional (variable por país)",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: URLS.nwslPlus,
        note: "Partidos de la NWSL gratis en NWSL+ según el territorio; la disponibilidad varía por país, comprueba el acceso desde España y si pide registro.",
      }),
    ],
  },
  {
    id: "j-league",
    label: "J.League",
    patterns: ["j league", "jleague", "j1 league", "j2 league", "meiji yasuda"],
    options: [
      option({
        id: "j-league-youtube-internacional",
        service: "YouTube internacional J.League",
        accessType: "comprobar",
        territory: "Internacional (fuera de Japón)",
        spainAccess: "comprobar",
        registration: "no",
        url: null,
        note: "Dos partidos de J1 por jornada en el canal internacional de YouTube de la J.League según la jornada; comprueba si este partido es uno de los elegidos (sin URL exacta verificada).",
      }),
    ],
  },
  {
    id: "red-bull-tv",
    label: "Red Bull TV",
    patterns: ["red bull"],
    options: [
      option({
        id: "red-bull-tv-gratis-comprobar",
        service: "Red Bull TV",
        accessType: "comprobar",
        territory: "Internacional",
        spainAccess: "comprobar",
        registration: "comprobar",
        url: URLS.redBullTv,
        note: "Eventos de Red Bull gratis en Red Bull TV según el evento y el territorio; comprueba que este evento se emita allí.",
      }),
    ],
  },
];

// Normaliza texto para comparar sin acentos ni mayúsculas:
// "LaLiga EA Sports" -> "laliga ea sports", "Fútbol sala" -> "futbol sala".
function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// Coincidencia por palabras completas para evitar falsos positivos:
// "liga f" no coincide con "liga femenina" y "feb" no con "febrero".
function containsPattern(normalizedText, normalizedPattern) {
  if (!normalizedText || !normalizedPattern) return false;
  return ` ${normalizedText} `.includes(` ${normalizedPattern} `);
}

function textOf(value) {
  if (value == null) return "";
  if (typeof value === "object") return textOf(value.name ?? value.title ?? value.label ?? "");
  return String(value);
}

function eventTexts(event) {
  if (typeof event === "string") return { haystack: normalizeText(event), sport: "" };
  if (!event || typeof event !== "object") return { haystack: "", sport: "" };

  const haystack = normalizeText(
    [
      event.competition,
      event.competitionName,
      event.league,
      event.leagueName,
      event.tournament,
      event.title,
      event.name,
      event.eventName,
    ]
      .map(textOf)
      .filter(Boolean)
      .join(" "),
  );
  const sport = normalizeText(textOf(event.sport ?? event.sportName ?? event.category ?? ""));
  return { haystack, sport };
}

function ruleMatches(rule, haystack, sport) {
  if (!haystack) return false;
  if (sport && (rule.excludeSports ?? []).some((excluded) => containsPattern(sport, normalizeText(excluded)))) {
    return false;
  }
  if ((rule.excludePatterns ?? []).some((pattern) => containsPattern(haystack, normalizeText(pattern)))) {
    return false;
  }
  return rule.patterns.some((pattern) => containsPattern(haystack, normalizeText(pattern)));
}

function buildNote(rule, options) {
  const parts = [];

  if (options.some((item) => item.accessType === "gratis")) {
    parts.push(
      "Fuente oficial. Gratis en el territorio indicado; la disponibilidad en España puede variar por derechos.",
    );
  }

  const gratisConfirmadoEnEspana = options.some(
    (item) => item.accessType === "gratis" && item.spainAccess === "si",
  );
  if (!gratisConfirmadoEnEspana) {
    parts.push("No consta una opción gratuita en directo confirmada en España para este evento concreto.");
  }

  if (options.some((item) => item.accessType === "comprobar")) {
    parts.push(
      "Las opciones marcadas como «comprobar» dependen del partido o evento elegido esa semana: confírmalas en la fuente oficial antes del inicio.",
    );
  }

  if (options.some((item) => item.spainAccess === "no")) {
    parts.push(
      "Las opciones no disponibles en España son solo información de territorio y no una recomendación para verlo desde España.",
    );
  }

  if (rule?.note) parts.push(rule.note);

  return parts.join(" ");
}


// Promociones gratuitas verificadas y fechadas (Navidad 2026). Cada aviso
// solo se aplica a partidos de su competición en la fecha indicada
// (Europe/Madrid) y caduca al terminar ese día: pasada la caducidad no se
// muestra, para que nunca quede un «gratis» obsoleto en la app.
const DATED_FREE_PROMOS = [
  {
    ruleId: "premier-league",
    dates: ["2026-12-26", "2026-12-27", "2026-12-29", "2026-12-30"],
    option: option({
      id: "premier-league-navidad-dazn-gratis-2026",
      service: "DAZN — gratis con registro",
      accessType: "gratis",
      territory: "España",
      spainAccess: "si",
      registration: "si",
      url: URLS.daznBoxingDay2026,
      verifiedAt: "2026-12-26",
      note: "Premier League gratis en DAZN con registro, sin plan de pago, según DAZN (campaña navideña de 7 días, solo registro): jornadas 17 y 18, 20 partidos del 26 al 30-12-2026. Aviso válido solo para los partidos del 26, 27, 29 y 30-12-2026; caduca al terminar el día del partido.",
    }),
  },
  {
    ruleId: "liga-endesa-acb",
    dates: ["2026-12-27", "2026-12-30"],
    option: option({
      id: "liga-endesa-dazn-gratis-navidad-2026",
      service: "DAZN — gratis con registro",
      accessType: "gratis",
      territory: "España",
      spainAccess: "si",
      registration: "si",
      url: URLS.acbDaznNavidad2026,
      verifiedAt: "2026-12-25",
      note: "Liga Endesa gratis en DAZN con registro, sin suscripción, según la ACB: todos los partidos del 27 y del 30-12-2026. Aviso válido solo para esos días; caduca al terminar el día del partido.",
    }),
  },
];

function madridDateISO(value) {
  const time = value instanceof Date ? value.getTime() : Date.parse(value ?? "");
  if (!Number.isFinite(time)) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(time));
}

function activePromo(rule, event, now) {
  if (!rule || !event || typeof event !== "object") return null;
  const eventDate = madridDateISO(event.startTime ?? event.eventDate);
  if (!eventDate) return null;
  const promo = DATED_FREE_PROMOS.find(
    (item) => item.ruleId === rule.id && item.dates.includes(eventDate),
  );
  if (!promo) return null;
  // Caduca al terminar el día del partido en Madrid (23:59:59 CET = 22:59:59Z).
  const expiresAt = `${eventDate}T22:59:59.000Z`;
  const nowTime = now instanceof Date ? now.getTime() : Date.parse(now ?? "");
  if (Number.isFinite(nowTime) && nowTime > Date.parse(expiresAt)) return null;
  return { ...promo.option, expiresAt };
}

// Devuelve dónde ver un evento de forma legal según su competición/título.
// Función pura: no muta el evento ni las reglas, y devuelve copias de las
// opciones. Sin regla conocida: { options: [], note: <nota honesta> }.
export function getWatchOptions(event, { now = new Date() } = {}) {
  const { haystack, sport } = eventTexts(event);
  const rule = watchOptionRules.find((candidate) => ruleMatches(candidate, haystack, sport));

  if (!rule) {
    return {
      options: [],
      note: "No consta una emisión oficial verificada para ese evento/competición. Comprueba la programación oficial cerca de la fecha; no se ha inventado ninguna disponibilidad.",
    };
  }

  let options = rule.options.map((item) => ({ ...item }));
  const promo = activePromo(rule, event, now);
  if (promo) {
    // La promoción sustituye a la opción DAZN de pago de ese día para no
    // mostrar a la vez «gratis con registro» y «pago» del mismo servicio.
    options = [promo, ...options.filter((item) => item.service !== "DAZN")];
  }
  return { options, note: buildNote(rule, options) };
}
