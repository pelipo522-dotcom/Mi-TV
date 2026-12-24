import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const BASE = "https://site.api.espn.com/apis/site/v2/sports";
const TTL = 300_000;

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
    ["soccer", "ksa.1", "Saudi Pro League", "Arabia Saudí"],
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
    ["soccer", "concacaf.gold", "Copa Oro", "Norteamérica"],
    ["soccer", "eng.league_cup", "EFL Cup", "Inglaterra"],
    ["soccer", "eng.3", "League One", "Inglaterra"],
    ["soccer", "eng.4", "League Two", "Inglaterra"],
    ["soccer", "eng.charity", "Community Shield", "Inglaterra"],
    ["soccer", "ger.2", "2. Bundesliga", "Alemania"],
    ["soccer", "ger.dfb_pokal", "Copa de Alemania", "Alemania"],
    ["soccer", "ita.2", "Serie B", "Italia"],
    ["soccer", "ita.coppa_italia", "Coppa Italia", "Italia"],
    ["soccer", "fra.2", "Ligue 2", "Francia"],
    ["soccer", "col.1", "Primera A", "Colombia"],
    ["soccer", "jpn.1", "J1 League", "Japón"],
    ["soccer", "aus.1", "A-League", "Australia"],
    ["soccer", "bra.2", "Brasileirão Serie B", "Brasil"],
    ["soccer", "arg.copa", "Copa Argentina", "Argentina"],
    ["soccer", "usa.nwsl", "NWSL femenina", "Estados Unidos"]
  ],
  basketball: [
    ["basketball", "nba", "NBA", "Estados Unidos"],
    ["basketball", "wnba", "WNBA", "Estados Unidos"],
    ["basketball", "mens-college-basketball", "NCAA masculina", "Estados Unidos"],
    ["basketball", "womens-college-basketball", "NCAA femenina", "Estados Unidos"],
    ["basketball", "nba-development", "NBA G League", "Estados Unidos"],
    ["basketball", "nbl", "NBL", "Australia"]
  ],
  // Euroliga no va por ESPN: su fuente responde sin eventos desde hace
  // meses (verificado 2026-12-19). Se cubre, si se verifica, por TheSportsDB.
  tennis: [
    ["tennis", "atp", "ATP", "Mundial"],
    ["tennis", "wta", "WTA", "Mundial"]
  ],
  golf: [
    ["golf", "pga", "PGA Tour", "Estados Unidos"],
    ["golf", "eur", "DP World Tour", "Europa"],
    ["golf", "lpga", "LPGA Tour femenino", "Estados Unidos"]
  ],
  // Validados en vivo 2026-12-19 (NFL 62, MLB 0 en parón, NHL 214 eventos
  // en diciembre): mejor por ESPN que por TheSportsDB, que capa a 3/día.
  "american-football": [["football", "nfl", "NFL", "Estados Unidos"]],
  baseball: [["baseball", "mlb", "MLB", "Estados Unidos"]],
  hockey: [["hockey", "nhl", "NHL", "Estados Unidos"]],
  // UFC (0.8.0): ESPN lo publica como mma/ufc; veladas, no liga.
  mma: [["mma", "ufc", "UFC", "Mundial"]]
};

function dateOnly(value, fallback = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = value ? new Date(value) : fallback;
  return Number.isNaN(date.getTime()) ? fallback.toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
}

// ESPN rechaza rangos de fechas (dates=YYYYMMDD-YYYYMMDD devuelve HTTP 400,
// verificado en vivo el 2026-12-19: era la causa de que la agenda quedara
// vacía). El formato válido es por mes: dates=YYYYMM&limit=1000, el mismo
// que usa Mi Todo. Se piden los meses que cubren la ventana y se filtra.
function monthsInRange(from, to) {
  const start = dateOnly(from);
  const end = dateOnly(to, new Date(start + "T12:00:00Z"));
  const startDate = new Date(start + "T12:00:00Z");
  let endDate = new Date(end + "T12:00:00Z");
  if (endDate < startDate) endDate = startDate;
  const maxEnd = new Date(startDate);
  maxEnd.setUTCDate(maxEnd.getUTCDate() + 29);
  if (endDate > maxEnd) endDate = maxEnd;
  const months = [];
  const cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1));
  while (cursor <= endDate && months.length < 3) {
    months.push(`${cursor.getUTCFullYear()}${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`);
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return {
    start,
    end: endDate.toISOString().slice(0, 10),
    months,
    // Ventana amplia en UTC; la UI filtra por día local Europe/Madrid.
    fromMs: Date.parse(start + "T00:00:00Z") - 36 * 3600_000,
    toMs: Date.parse(endDate.toISOString().slice(0, 10) + "T23:59:59Z") + 36 * 3600_000
  };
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

// Goleadores que ya vienen en el payload del scoreboard (0.7.0, mejora 7):
// competitions[0].details[] con scoringPlay, team.id, clock.displayValue
// ("45'+2'"), type.text ("Goal", "Penalty - Scored", "Own Goal") y
// athletesInvolved[].displayName (verificado por búsqueda 2026-12-24).
// Solo fútbol y solo goles en juego: la tanda de penaltis (shootout) no
// son goleadores del partido. Si athletesInvolved viene vacío (pasa en
// algún torneo), el gol se conserva sin nombre; no se inventa ninguno.
function espnGoalIncidents(competition, home, away) {
  const details = Array.isArray(competition?.details) ? competition.details : [];
  const teamNameById = new Map();
  for (const competitor of [home, away]) {
    const id = competitor?.team?.id;
    const name = competitor?.team?.displayName || competitor?.team?.name;
    if (id !== undefined && id !== null && name) teamNameById.set(String(id), name);
  }
  const incidents = [];
  for (const detail of details) {
    if (!detail || detail.scoringPlay !== true || detail.shootout === true) continue;
    const clock = String(detail.clock?.displayValue || "").replace(/['’\s]/g, "");
    const minuteLabel = /^\d{1,3}(\+\d{1,2})?$/.test(clock) ? clock : null;
    const minute = minuteLabel ? Number(minuteLabel.split("+")[0]) : null;
    const athletes = Array.isArray(detail.athletesInvolved) ? detail.athletesInvolved : [];
    const player = athletes.map(item => item?.displayName || item?.shortName).find(Boolean) || null;
    const typeText = String(detail.type?.text || "").toLowerCase();
    const detailLabel = detail.ownGoal === true || typeText.includes("own goal")
      ? "En propia puerta"
      : detail.penaltyKick === true || typeText.includes("penalty")
        ? "Penalti"
        : null;
    incidents.push({
      type: "goal",
      minute,
      minuteLabel,
      team: teamNameById.get(String(detail.team?.id ?? "")) || null,
      player,
      detail: detailLabel
    });
  }
  return incidents;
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
    sport: league[0] === "soccer" ? "football" : league[0] === "football" ? "american-football" : league[0],
    competition: league[2],
    leagueCode: league[1],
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
    incidents: league[0] === "soccer" ? espnGoalIncidents(competition, home, away) : null,
    venue: competition?.venue?.fullName || null,
    round: event?.week?.text || null,
    updatedAt: null
  }, "espn");
}

function tennisSetsWon(competitor) {
  const lines = Array.isArray(competitor?.linescores) ? competitor.linescores : [];
  if (!lines.length) return null;
  return lines.filter(line => line.winner === true).length;
}

function mapTennisEvent(event, league) {
  const output = [];
  const tournament = event?.name || league[2];
  for (const grouping of Array.isArray(event?.groupings) ? event.groupings : []) {
    const draw = grouping?.grouping?.displayName || null;
    for (const match of Array.isArray(grouping?.competitions) ? grouping.competitions : []) {
      const competitors = Array.isArray(match.competitors) ? match.competitors : [];
      const home = competitors.find(item => item.homeAway === "home") || competitors[0] || null;
      const away = competitors.find(item => item.homeAway === "away") || competitors[1] || null;
      const nameOf = item => item?.athlete?.displayName || item?.roster?.displayName || null;
      const homeName = nameOf(home);
      const awayName = nameOf(away);
      if (!homeName || !awayName || homeName === "TBD" || awayName === "TBD") continue;
      const date = match.date && !Number.isNaN(Date.parse(match.date))
        ? new Date(match.date).toISOString() : null;
      const homeSets = tennisSetsWon(home);
      const awaySets = tennisSetsWon(away);
      output.push(normalizeEvent({
        id: String(match.id || `${event.id}-${output.length}`),
        sport: "tennis",
        competition: league[2],
        leagueCode: league[1],
        country: league[3],
        title: `${tournament}${draw ? " · " + draw : ""}`,
        home: { name: homeName },
        away: { name: awayName },
        startTime: date,
        eventDate: date ? date.slice(0, 10) : null,
        status: statusOf(match),
        score: homeSets === null && awaySets === null ? null : { home: homeSets, away: awaySets },
        venue: event?.venue?.displayName || null,
        round: match.round?.displayName || null,
        updatedAt: null
      }, "espn"));
    }
  }
  return output.filter(Boolean);
}

function mapGolfEvent(event, league) {
  const date = event?.date && !Number.isNaN(Date.parse(event.date))
    ? new Date(event.date).toISOString() : null;
  const competition = Array.isArray(event?.competitions) ? event.competitions[0] : null;
  const leader = Array.isArray(competition?.competitors)
    ? [...competition.competitors].sort((a, b) => (a.order ?? 999) - (b.order ?? 999))[0]
    : null;
  const leaderName = leader?.athlete?.displayName || null;
  return [normalizeEvent({
    id: String(event?.id || ""),
    sport: "golf",
    competition: league[2],
    leagueCode: league[1],
    country: league[3],
    title: event?.name || league[2],
    home: null,
    away: null,
    startTime: date,
    eventDate: date ? date.slice(0, 10) : null,
    status: statusOf(event),
    score: null,
    venue: leaderName ? `Líder: ${leaderName}${leader.score ? " (" + leader.score + ")" : ""}` : null,
    round: null,
    updatedAt: null
  }, "espn")].filter(Boolean);
}

function mapLeagueEvents(data, league) {
  const events = Array.isArray(data?.events) ? data.events : [];
  if (league[0] === "tennis") return events.flatMap(event => mapTennisEvent(event, league));
  if (league[0] === "golf") return events.flatMap(event => mapGolfEvent(event, league));
  return events.map(event => mapEvent(event, league)).filter(Boolean);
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
  capabilities: ["football", "basketball", "tennis", "golf", "american-football", "baseball", "hockey", "mma", "fixtures", "results", "public-scoreboards"],
  async getEvents({ from, to, sport = "all", signal } = {}) {
    const selected = sport === "all"
      ? Object.values(LEAGUES).flat()
      : (LEAGUES[sport] || []);
    if (!selected.length) {
      return {
        events: [],
        checkedAt: new Date().toISOString(),
        attribution: { name: "ESPN public scoreboard", url: "https://www.espn.com/" }
      };
    }

    const range = monthsInRange(from, to);
    const jobs = selected.flatMap(league => range.months.map(month => ({ league, month })));
    const results = await mapWithConcurrency(jobs, 6, async ({ league, month }) => {
      const url = new URL(`${BASE}/${league[0]}/${league[1]}/scoreboard`);
      url.searchParams.set("dates", month);
      url.searchParams.set("limit", "1000");
      try {
        const data = await fetchJsonCached(url, { signal }, TTL);
        return { league, events: mapLeagueEvents(data, league), failed: false };
      } catch {
        return { league, events: [], failed: true };
      }
    });

    const seen = new Set();
    const events = [];
    for (const result of results) {
      for (const event of result.events) {
        const key = event.id || `${event.competition}|${event.title}|${event.startTime}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const time = event.startTime ? Date.parse(event.startTime) : NaN;
        if (Number.isFinite(time) && (time < range.fromMs || time > range.toMs)) continue;
        events.push(event);
      }
    }
    const failedLeagues = [...new Set(
      results.filter(result => result.failed).map(result => result.league[2])
    )];
    const responded = selected.length - failedLeagues.length;
    if (responded === 0) {
      throw new Error("No se pudo consultar ningún marcador de ESPN.");
    }

    return {
      events,
      checkedAt: new Date().toISOString(),
      coverage: {
        requested: selected.length,
        responded,
        failed: failedLeagues,
        complete: failedLeagues.length === 0,
        period: { from: range.start, to: range.end }
      },
      attribution: {
        name: "ESPN public scoreboard (integración comunitaria no oficial)",
        url: "https://www.espn.com/",
        limitation: `Cobertura ${failedLeagues.length ? "parcial" : "consultada"}: ${failedLeagues.length} de ${selected.length} competiciones no respondieron${failedLeagues.length ? ` (${failedLeagues.join(", ")})` : ""}. Periodo solicitado: ${range.start} a ${range.end}. El endpoint público no ofrece SLA y su esquema puede cambiar.`
      }
    };
  }
};
