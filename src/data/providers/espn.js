import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const BASE = "https://site.api.espn.com/apis/site/v2/sports";
const TTL = 60_000;

// ESPN's public site scoreboard endpoints are undocumented and may change.
// This adapter is best-effort, not an official SLA-backed API.
const LEAGUES = {
  football: [
    ["soccer", "esp.1", "LaLiga", "España"],
    ["soccer", "esp.2", "LaLiga Hypermotion", "España"],
    ["soccer", "esp.copa_del_rey", "Copa del Rey", "España"],
    ["soccer", "esp.super_cup", "Supercopa de España", "España"],
    ["soccer", "esp.w.1", "Liga F", "España"],
    ["soccer", "eng.1", "Premier League", "Inglaterra"],
    ["soccer", "eng.2", "Championship", "Inglaterra"],
    ["soccer", "eng.fa", "FA Cup", "Inglaterra"],
    ["soccer", "eng.w.1", "Women's Super League", "Inglaterra"],
    ["soccer", "ger.1", "Bundesliga", "Alemania"],
    ["soccer", "ita.1", "Serie A", "Italia"],
    ["soccer", "fra.1", "Ligue 1", "Francia"],
    ["soccer", "ned.1", "Eredivisie", "Países Bajos"],
    ["soccer", "por.1", "Primeira Liga", "Portugal"],
    ["soccer", "bel.1", "Belgian Pro League", "Bélgica"],
    ["soccer", "sco.1", "Scottish Premiership", "Escocia"],
    ["soccer", "tur.1", "Süper Lig", "Turquía"],
    ["soccer", "sau.1", "Saudi Pro League", "Arabia Saudí"],
    ["soccer", "uefa.champions", "UEFA Champions League", "Europa"],
    ["soccer", "uefa.europa", "UEFA Europa League", "Europa"],
    ["soccer", "uefa.europa.conf", "UEFA Conference League", "Europa"],
    ["soccer", "uefa.wchampions", "UEFA Women's Champions League", "Europa"],
    ["soccer", "uefa.nations", "UEFA Nations League", "Europa"],
    ["soccer", "uefa.euro", "UEFA Euro", "Europa"],
    ["soccer", "fifa.world", "FIFA World Cup", "Mundial"],
    ["soccer", "fifa.wwc", "FIFA Women's World Cup", "Mundial"],
    ["soccer", "fifa.cwc", "FIFA Club World Cup", "Mundial"],
    ["soccer", "usa.1", "MLS", "Estados Unidos"],
    ["soccer", "mex.1", "Liga MX", "México"],
    ["soccer", "bra.1", "Brasileirão", "Brasil"],
    ["soccer", "arg.1", "Liga Profesional", "Argentina"],
    ["soccer", "conmebol.libertadores", "Copa Libertadores", "Sudamérica"],
    ["soccer", "conmebol.sudamericana", "Copa Sudamericana", "Sudamérica"],
    ["soccer", "conmebol.america", "Copa América", "Sudamérica"],
    ["soccer", "concacaf.champions", "Concacaf Champions Cup", "Norteamérica"],
    ["soccer", "concacaf.gold", "Copa Oro", "Norteamérica"]
  ],
  basketball: [
    ["basketball", "nba", "NBA", "Estados Unidos"],
    ["basketball", "wnba", "WNBA", "Estados Unidos"],
    ["basketball", "mens-college-basketball", "NCAA masculina", "Estados Unidos"],
    ["basketball", "womens-college-basketball", "NCAA femenina", "Estados Unidos"]
  ]
};

function dateOnly(value, fallback = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value ? new Date(value) : fallback;
  return Number.isNaN(date.getTime()) ? fallback.toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
}

function dateRange(from, to) {
  const start = dateOnly(from);
  const end = dateOnly(to, new Date(start + "T12:00:00Z"));
  const startDate = new Date(start + "T12:00:00Z");
  const endDate = new Date(end + "T12:00:00Z");
  if (endDate < startDate) return { start, end: start };
  const maxEnd = new Date(startDate);
  maxEnd.setUTCDate(maxEnd.getUTCDate() + 29);
  const boundedEnd = endDate > maxEnd ? maxEnd : endDate;
  const compact = value => value.replaceAll("-", "");
  return { start, end: boundedEnd.toISOString().slice(0, 10), query: compact(start) === compact(boundedEnd.toISOString().slice(0, 10)) ? compact(start) : compact(start) + "-" + compact(boundedEnd.toISOString().slice(0, 10)) };
}

function numericScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function statusOf(event) {
  const type = event?.status?.type || {};
  const raw = [type.name, type.description, type.detail].filter(Boolean).join(" ").toLowerCase();
  if (/postpon|delay/.test(raw)) return "postponed";
  if (/cancel|abandon/.test(raw)) return "cancelled";
  if (type.state === "in") return "live";
  if (type.state === "post" || type.completed === true) return "finished";
  if (type.state === "pre") return "scheduled";
  return "unknown";
}

function mapEvent(event, league) {
  const competition = Array.isArray(event?.competitions) ? event.competitions[0] : null;
  const competitors = Array.isArray(competition?.competitors) ? competition.competitors : [];
  const home = competitors.find(item => item.homeAway === "home") || null;
  const away = competitors.find(item => item.homeAway === "away") || null;
  const date = event?.date && !Number.isNaN(Date.parse(event.date))
    ? new Date(event.date).toISOString()
    : null;
  const homeScore = numericScore(home?.score);
  const awayScore = numericScore(away?.score);
  const score = homeScore === null && awayScore === null
    ? null
    : { home: homeScore, away: awayScore };

  return normalizeEvent({
    id: String(event?.id || ""),
    sport: league[0] === "soccer" ? "football" : "basketball",
    competition: league[2],
    country: league[3],
    title: event?.name || event?.shortName || null,
    home: home?.team ? {
      id: String(home.team.id || ""),
      name: home.team.displayName || home.team.name || "",
      shortName: home.team.abbreviation || null,
      logoUrl: home.team.logo || null
    } : null,
    away: away?.team ? {
      id: String(away.team.id || ""),
      name: away.team.displayName || away.team.name || "",
      shortName: away.team.abbreviation || null,
      logoUrl: away.team.logo || null
    } : null,
    startTime: date,
    eventDate: date ? date.slice(0, 10) : null,
    status: statusOf(event),
    score,
    venue: competition?.venue?.fullName || null,
    round: event?.week?.text || null,
    updatedAt: null
  }, "espn");
}

async function mapWithConcurrency(items, limit, worker) {
  const output = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      output[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return output;
}

export const espnProvider = {
  id: "espn",
  capabilities: ["football", "basketball", "fixtures", "results", "public-scoreboards"],
  async getEvents({ from, to, sport = "all", signal } = {}) {
    const selected = sport === "all"
      ? [...LEAGUES.football, ...LEAGUES.basketball]
      : (LEAGUES[sport] || []);
    if (!selected.length) {
      return {
        events: [],
        checkedAt: new Date().toISOString(),
        attribution: { name: "ESPN public scoreboard", url: "https://www.espn.com/" }
      };
    }

    const range = dateRange(from, to);
    const results = await mapWithConcurrency(selected, 4, async league => {
      const url = new URL(`${BASE}/${league[0]}/${league[1]}/scoreboard`);
      url.searchParams.set("dates", range.query);
      try {
        const data = await fetchJsonCached(url, { signal }, TTL);
        const events = Array.isArray(data?.events) ? data.events : [];
        return { events: events.map(event => mapEvent(event, league)).filter(Boolean), failed: false };
      } catch {
        return { events: [], failed: true };
      }
    });

    const events = results.flatMap(result => result.events);
    const failed = results.filter(result => result.failed).length;
    if (failed === selected.length) {
      throw new Error("No se pudo consultar ningún marcador de ESPN.");
    }

    return {
      events,
      checkedAt: new Date().toISOString(),
      attribution: {
        name: "ESPN public scoreboard (integración comunitaria no oficial)",
        url: "https://www.espn.com/",
        limitation: `Cobertura ${failed ? "parcial" : "consultada"}: ${failed} de ${selected.length} competiciones no respondieron. Periodo solicitado: ${range.start} a ${range.end}. El endpoint público no ofrece SLA y su esquema puede cambiar.`
      }
    };
  }
};
