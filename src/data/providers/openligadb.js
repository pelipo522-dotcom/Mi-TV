import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const API = "https://api.openligadb.de";

// Goleadores que ya vienen en el payload (0.7.0, mejora 7): goals[] con
// goalGetterName, matchMinute, scoreTeam1/scoreTeam2 tras el gol,
// isPenalty e isOwnGoal. El equipo se infiere del cambio de marcador que
// publica la propia fuente; si no se puede inferir, queda sin equipo.
function goalIncidents(match) {
  const goals = Array.isArray(match?.goals) ? match.goals : [];
  let previousHome = 0;
  let previousAway = 0;
  return goals.map(goal => {
    if (!goal || typeof goal !== "object") return null;
    const scoreHome = Number(goal.scoreTeam1);
    const scoreAway = Number(goal.scoreTeam2);
    let team = null;
    if (Number.isFinite(scoreHome) && Number.isFinite(scoreAway)) {
      if (scoreHome > previousHome) team = match?.team1?.teamName || null;
      else if (scoreAway > previousAway) team = match?.team2?.teamName || null;
      previousHome = scoreHome;
      previousAway = scoreAway;
    }
    const minute = Number(goal.matchMinute);
    return {
      type: "goal",
      minute: Number.isFinite(minute) && minute >= 0 ? minute : null,
      minuteLabel: Number.isFinite(minute) && minute >= 0 ? String(minute) : null,
      team,
      player: typeof goal.goalGetterName === "string" && goal.goalGetterName.trim()
        ? goal.goalGetterName.trim()
        : null,
      detail: goal.isOwnGoal ? "En propia puerta" : goal.isPenalty ? "Penalti" : null
    };
  }).filter(Boolean);
}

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
    competition: "Bundesliga",
    country: "Alemania",
    title: [home.teamName, away.teamName].filter(Boolean).join(" vs "),
    home: { id: String(home.teamId ?? ""), name: home.teamName, shortName: home.shortName },
    away: { id: String(away.teamId ?? ""), name: away.teamName, shortName: away.shortName },
    startTime: validDate,
    status: match?.matchIsFinished ? "finished" : validDate && Date.parse(validDate) < Date.now() ? "unknown" : "scheduled",
    score: finalResult ? { home: finalResult.pointsTeam1, away: finalResult.pointsTeam2 } : null,
    incidents: goalIncidents(match),
    venue: match?.location?.locationName || null,
    updatedAt: null
  }, "openligadb");
}

/**
 * Respaldo de Bundesliga: datos comunitarios ODbL. ESPN es la fuente
 * principal; la deduplicación fusiona el mismo partido si ambas responden,
 * y si ESPN cae, OpenLigaDB mantiene la Bundesliga en la agenda.
 */
export const openLigaDbProvider = {
  id: "openligadb",
  capabilities: ["football", "fixtures", "results", "bundesliga-backup"],
  async getEvents({ sport = "all", from, to, signal } = {}) {
    if (sport !== "all" && sport !== "football") return {
      events: [],
      checkedAt: new Date().toISOString(),
      attribution: { name: "OpenLigaDB", url: "https://www.openligadb.de/" }
    };
    const start = from ? new Date(from + "T12:00:00Z") : new Date();
    const season = start.getUTCMonth() >= 6 ? start.getUTCFullYear() : start.getUTCFullYear() - 1;
    const url = `${API}/getmatchdata/bl1/${season}`;
    const data = await fetchJsonCached(url, { signal }, 3_600_000);
    const fromMs = Date.parse((from || start.toISOString().slice(0, 10)) + "T00:00:00Z") - 36 * 3600_000;
    const toMs = Date.parse((to || from || start.toISOString().slice(0, 10)) + "T23:59:59Z") + 36 * 3600_000;
    const events = (Array.isArray(data) ? data.map(parseMatch) : []).filter(event => {
      if (!event?.startTime) return false;
      const time = Date.parse(event.startTime);
      return time >= fromMs && time <= toMs;
    });
    return {
      events,
      checkedAt: new Date().toISOString(),
      coverage: {
        requested: 1,
        responded: 1,
        failed: [],
        complete: true,
        period: { from: from || null, to: to || null }
      },
      attribution: {
        name: "OpenLigaDB (ODbL 1.0)",
        url: "https://www.openligadb.de/en/license",
        limitation: "Respaldo comunitario solo de Bundesliga; la cobertura y exactitud pueden variar."
      }
    };
  }
};
