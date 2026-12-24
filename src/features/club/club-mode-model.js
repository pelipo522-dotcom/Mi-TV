// Mi-TV 0.7.0 · Modo Málaga CF y Unicaja (mejora 10 de la tanda 1).
//
// Modelo PURO de la pantalla única de club: próximo partido, últimos
// resultados, noticias y contexto de clasificación, todo calculado con los
// eventos y titulares ya cargados. Nada se inventa: si la ventana cargada
// no trae un dato, se devuelve vacío y la UI lo declara con su límite.
//
// Solo primer equipo masculino: el femenino (Málaga CF Femenino, Unicaja
// Mijas) y el filial se filtran aquí para que la pantalla sea del primer
// equipo; sus enlaces oficiales siguen en la ficha de cada partido.

import { filterNewsForTeam, filterUnicajaNews, isUnicajaMatch } from "../extras/links-model.js";

export const CLUBS = Object.freeze({
  malaga: Object.freeze({
    id: "malaga",
    name: "Málaga CF",
    emoji: "💙🤍",
    sport: "football",
    // Clasificación vía ESPN: primero Hypermotion; si el club no aparece
    // (ascenso/descenso), se prueba LaLiga antes de declarar sin datos.
    standingsCodes: Object.freeze(["esp.2", "esp.1"]),
    standingsSource: "ESPN",
    officialLinks: Object.freeze([
      Object.freeze({ label: "Web oficial del Málaga CF", url: "https://www.malagacf.com/" }),
      Object.freeze({ label: "Entradas oficiales", url: "https://entradas.malagacf.com/" })
    ])
  }),
  unicaja: Object.freeze({
    id: "unicaja",
    name: "Unicaja",
    emoji: "💚",
    sport: "basketball",
    // ESPN no ofrece la ACB (declarado desde 0.4.0): se intenta la tabla
    // de TheSportsDB (liga 4408) y, si no la publica, se declara y se
    // enlaza la clasificación oficial de la ACB.
    theSportsDbLeagueId: 4408,
    standingsSource: "TheSportsDB",
    officialLinks: Object.freeze([
      Object.freeze({ label: "Web oficial del Unicaja", url: "https://www.unicajabaloncesto.com/" }),
      Object.freeze({ label: "Entradas oficiales", url: "https://venta.unicajabaloncesto.com/proximos-partidos" }),
      Object.freeze({ label: "Clasificación oficial ACB", url: "https://www.acb.com/" })
    ])
  })
});

export function clubById(id) {
  return CLUBS[id] || CLUBS.malaga;
}

function plain(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function hasPhrase(text, phrase) {
  return Boolean(text) && ` ${text} `.includes(` ${phrase} `);
}

// Primer equipo del Málaga CF: nombre del club sin femenino/filial/juvenil.
export function isMalagaCfMatch(event) {
  if (!event || typeof event !== "object") return false;
  if (plain(event.sport) === "basketball") return false;
  return [event.home?.name, event.away?.name].some(name => {
    const text = plain(name);
    if (!hasPhrase(text, "malaga")) return false;
    if (/\b(femenino|femenina|filial|juvenil|malagueno|atletico malagueno)\b/.test(text)) return false;
    return text === "malaga" || hasPhrase(text, "malaga cf") || hasPhrase(text, "malaga club de futbol");
  });
}

// Primer equipo del Unicaja: baloncesto sin Mijas (femenino) ni cantera.
export function isUnicajaFirstTeamMatch(event) {
  if (!isUnicajaMatch(event)) return false;
  return ![event.home?.name, event.away?.name].some(name =>
    /\b(mijas|femenino|femenina|cantera|junior|eb|lf2)\b/.test(plain(name)));
}

export function clubMatches(events, clubId) {
  const test = clubId === "unicaja" ? isUnicajaFirstTeamMatch : isMalagaCfMatch;
  return (Array.isArray(events) ? events : []).filter(test);
}

function eventTime(event) {
  const time = Date.parse(event?.startTime || "");
  return Number.isFinite(time) ? time : null;
}

function hasScore(event) {
  return event?.score
    && event.score.home !== null && event.score.home !== undefined
    && event.score.away !== null && event.score.away !== undefined;
}

/**
 * Pantalla de club desde la ventana cargada:
 * - next: próximo partido programado/en juego (el más cercano).
 * - upcoming: siguientes programados tras el próximo (máx. `upcomingLimit`).
 * - results: últimos finalizados con marcador, del más reciente al más
 *   antiguo (máx. `resultsLimit`).
 * - news: titulares del club (contexto verificado: «Málaga» ciudad y
 *   «Unicaja» banco quedan fuera por los detectores existentes).
 */
export function clubScreen(events, headlines, clubId, { now = Date.now(), resultsLimit = 5, upcomingLimit = 3, newsLimit = 6 } = {}) {
  const club = clubById(clubId);
  const matches = clubMatches(events, club.id);
  const upcomingAll = matches
    .filter(event => ["scheduled", "live"].includes(event.status))
    .filter(event => {
      const time = eventTime(event);
      return time === null || time >= now - 4 * 3600_000;
    })
    .sort((a, b) => (eventTime(a) ?? Infinity) - (eventTime(b) ?? Infinity));
  const results = matches
    .filter(event => event.status === "finished" && hasScore(event))
    .sort((a, b) => (eventTime(b) ?? 0) - (eventTime(a) ?? 0))
    .slice(0, resultsLimit);
  const news = (club.id === "unicaja"
    ? filterUnicajaNews(headlines)
    : filterNewsForTeam(headlines, "Málaga CF")
  ).slice(0, newsLimit);
  return {
    club,
    next: upcomingAll[0] || null,
    upcoming: upcomingAll.slice(1, 1 + upcomingLimit),
    results,
    news,
    totalMatches: matches.length
  };
}

/**
 * Contexto de clasificación: la fila del club con sus vecinos inmediatos
 * (uno por encima y uno por debajo) dentro de las filas que trae la
 * fuente. Si el club no aparece, devuelve null y la UI lo declara; no se
 * estima ninguna posición. Las filas pueden venir de ESPN
 * ({position, team:{name}, played, points…}) o de TheSportsDB
 * ({position, team:"Nombre", played, points…}).
 */
export function standingsContext(rows, clubId) {
  const list = (Array.isArray(rows) ? rows : []).filter(row => row && (row.team?.name || row.team));
  if (!list.length) return null;
  // Una tabla con todos los partidos a cero no es una clasificación real
  // (la fuente no la publica o cambió el formato): se declara sin datos
  // en vez de mostrar ceros como si fueran la tabla.
  const anyPlayed = list.some(row => Number(row.played) > 0);
  if (!anyPlayed) return null;
  const isClubRow = row => {
    const name = plain(row.team?.name || row.team);
    return clubId === "unicaja"
      ? hasPhrase(name, "unicaja") && !/\b(mijas|femenino|femenina)\b/.test(name)
      : (name === "malaga" || hasPhrase(name, "malaga cf") || hasPhrase(name, "malaga club de futbol"))
        && !/\b(femenino|femenina|filial)\b/.test(name);
  };
  const index = list.findIndex(isClubRow);
  if (index === -1) return null;
  const from = Math.max(0, index - 1);
  const to = Math.min(list.length, index + 2);
  return {
    totalTeams: list.length,
    clubIndex: index,
    rows: list.slice(from, to).map((row, offset) => ({
      ...row,
      isClub: from + offset === index
    }))
  };
}
