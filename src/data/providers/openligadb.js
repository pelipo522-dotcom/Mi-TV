import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const API = "https://api.openligadb.de";

function parseMatch(match) {
  const home = match?.team1 || {};
  const away = match?.team2 || {};
  const results = Array.isArray(match?.matchResults) ? match.matchResults : [];
  const finalResult = results.find(item => item.resultTypeID === 2) || results.at(-1) || null;
  const date = match?. matchDateTimeUTC || match?.matchDateTime || null;
  const validDate = date && !Number.isNaN(new Date(date).getTime())
    ? new Date(date).toISOString()
    : null;

  return normalizeEvent({
    id: String(match?.matchID ?? ""),
    sport: "football",
    competition: match?.leagueName || null,
    country: "Alemania",
    title: [home.teamName, away.teamName].filter(Boolean).join(" vs "),
    home: { id: String(home.teamId ?? ""), name: home.teamName, shortName: home.shortName },
    away: { id: String(away.teamId ?? ""), name: away.teamName, shortName: away.shortName },
    startTime: validDate,
    status: match?.matchIsFinished ? "finished" : validDate && Date.parse(validDate) < Date.now() ? "unknown" : "scheduled",
    score: finalResult ? { home: finalResult.pointsTeam1, away: finalResult.pointsTeam2 } : null,
    venue: match?.location?.locationName || null,
    updatedAt: null
  }, "openligadb");
}

/**
 * OpenLigaDB's community-maintained data is useful as a football cross-check.
 * Coverage and correctness vary by competition; never treat it as universal.
 */
export const openLigaDbProvider = {
  id: "openligadb",
  capabilities: ["football", "fixtures", "results", "selected-league-tables"],
  async getEvents({ sport = "football", league = "bl1", season = new Date().getFullYear(), from, signal } = {}) {
    if (sport !== "football" && sport !== "all") return {
      events: [],
      checkedAt: new Date().toISOString(),
      attribution: { name: "OpenLigaDB", url: "https://www.openligadb.de/" }
    };
    const url = `${API}/getmatchdata/${encodeURIComponent(league)}/${encodeURIComponent(season)}`;
    const data = await fetchJsonCached(url, { signal }, 60_000);
    return {
      events: (Array.isArray(data) ? data.map(parseMatch) : []).filter(event => {
        if (!event.startTime) return false;
        const requestedDay = from ? new Date(from).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
        return event.startTime.slice(0, 10) === requestedDay;
      }),
      checkedAt: new Date().toISOString(),
      attribution: { name: "OpenLigaDB (ODbL 1.0)", url: "https://www.openligadb.de/en/license" }
    };
  }
};
