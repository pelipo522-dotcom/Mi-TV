import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const API = "https://api.openf1.org/v1";

function toEvent(meeting) {
  const startTime = meeting.date_start && !Number.isNaN(Date.parse(meeting.date_start))
    ? new Date(meeting.date_start).toISOString()
    : null;
  const cancelled = meeting.is_cancelled === true;
  const status = cancelled
    ? "cancelled"
    : startTime && Date.parse(startTime) < Date.now()
      ? "unknown"
      : "scheduled";

  return normalizeEvent({
    id: String(meeting.meeting_key ?? ""),
    sport: "formula1",
    competition: "FIA Formula One World Championship",
    country: meeting.country_name || null,
    title: meeting.meeting_name || meeting.meeting_official_name || "Gran Premio de Fórmula 1",
    startTime,
    status,
    venue: meeting.location || meeting.circuit_short_name || null,
    sourceUrl: "https://openf1.org/"
  }, "openf1");
}

/**
 * Free public meeting calendar only. Live timing/telemetry is not requested:
 * OpenF1 reserves live session data for its paid supporter tier.
 */
export const openF1Provider = {
  id: "openf1",
  capabilities: ["formula1", "meetings", "historical-data"],
  async getEvents({ sport = "all", year = new Date().getUTCFullYear(), signal } = {}) {
    if (sport !== "all" && sport !== "formula1") {
      return {
        events: [],
        checkedAt: new Date().toISOString(),
        attribution: { name: "OpenF1", url: "https://openf1.org/" }
      };
    }

    const url = new URL(`${API}/meetings`);
    url.searchParams.set("year", String(year));
    const data = await fetchJsonCached(url, { signal }, 60 * 60 * 1000);
    const meetings = Array.isArray(data) ? data : [];

    return {
      events: meetings.map(toEvent),
      checkedAt: new Date().toISOString(),
      attribution: {
        name: "OpenF1",
        url: "https://openf1.org/",
        note: "Calendario de reuniones; los datos en directo requieren plan de pago."
      }
    };
  }
};
