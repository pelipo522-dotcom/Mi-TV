import { normalizeEvent } from "../../domain/sports.js";

const SPORT_SCORE = "https://sportscore.com/api/widget/matches/";

function first(...values) {
  return values.find(value => value !== undefined && value !== null && value !== "");
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function team(raw, side) {
  const item = raw?.[side] || raw?.[side === "home" ? "homeTeam" : "awayTeam"] || {};
  return {
    id: first(item.id, item.team_id, raw?.[side + "_team_id"]),
    name: first(item.name, item.team_name, raw?.[side + "_team"], raw?.[side + "_name"]),
    shortName: first(item.short_name, item.shortName),
    country: item.country
  };
}

function statusOf(raw) {
  const status = String(first(raw.status, raw.state, raw.match_status, "")).toLowerCase();
  if (/live|in.?play|playing|1st|2nd|half|quarter|period/.test(status)) return "live";
  if (/finish|ended|full.?time|ft|completed/.test(status)) return "finished";
  if (/postpon/.test(status)) return "postponed";
  if (/cancel|abandon/.test(status)) return "cancelled";
  if (/sched|not.?started|upcoming|ns/.test(status)) return "scheduled";
  return "unknown";
}

function mapMatch(raw, sport) {
  const home = team(raw, "home");
  const away = team(raw, "away");
  const date = parseDate(first(raw.start_time, raw.startTime, raw.date, raw.match_date, raw.utc_date, raw.timestamp));
  const scoreHome = first(raw.home_score, raw.homeScore, raw.scores?.home, raw.score?.home);
  const scoreAway = first(raw.away_score, raw.awayScore, raw.scores?.away, raw.score?.away);
  const score = scoreHome == null && scoreAway == null
    ? null
    : { home: scoreHome, away: scoreAway, period: first(raw.period, raw.minute, raw.clock) };

  return normalizeEvent({
    id: String(first(raw.id, raw.match_id, raw.fixture_id, raw.slug, "")) || null,
    sport,
    competition: first(raw.competition?.name, raw.league?.name, raw.competition_name, raw.league_name),
    country: first(raw.country?.name, raw.country, raw.country_name),
    title: first(raw.title, raw.name, raw.match_name),
    home,
    away,
    startTime: date,
    status: statusOf(raw),
    score,
    venue: first(raw.venue?.name, raw.venue),
    sourceUrl: first(raw.url, raw.source_url),
    updatedAt: first(raw.updated_at, raw.updatedAt)
  }, "sportscore");
}

export const sportScoreProvider = {
  id: "sportscore",
  capabilities: ["football", "basketball", "tennis", "live-scores", "fixtures", "standings", "player-stats"],
  async getEvents({ sport = "football", signal, limit = 50 } = {}) {
    const supported = ["football", "basketball", "tennis"];
    const sports = sport === "all" ? supported : [sport];
    const responses = await Promise.all(sports.filter(item => supported.includes(item)).map(async item => {
      const url = new URL(SPORT_SCORE);
      url.searchParams.set("sport", item);
      url.searchParams.set("limit", String(Math.max(1, Math.min(50, limit))));
      const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`SportScore respondió HTTP ${response.status}.`);
      const body = await response.json();
      const matches = Array.isArray(body.matches) ? body.matches : Array.isArray(body.data) ? body.data : [];
      return matches.map(match => mapMatch(match, item));
    }));

    return {
      events: responses.flat(),
      checkedAt: new Date().toISOString(),
      attribution: { name: "SportScore", url: "https://sportscore.com/" }
    };
  }
};
