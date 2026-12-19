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
  async getEvents({ sport = "all", from, to, signal } = {}) {
    if (sport !== "all" && sport !== "formula1") {
      return {
        events: [],
        checkedAt: new Date().toISOString(),
        attribution: { name: "OpenF1", url: "https://openf1.org/" }
      };
    }
    const start = from ? new Date(from + "T12:00:00Z") : new Date();
    const end = to ? new Date(to + "T12:00:00Z") : start;
    const years = [...new Set([start.getUTCFullYear(), end.getUTCFullYear()])];
    const results = await Promise.allSettled(years.map(async year => {
      const url = new URL(`${API}/meetings`);
      url.searchParams.set("year", String(year));
      const data = await fetchJsonCached(url, { signal }, 60 * 60 * 1000);
      return Array.isArray(data) ? data : [];
    }));
    const failedYears = years.filter((_, index) => results[index].status === "rejected");
    if (failedYears.length === years.length) {
      throw new Error("No se pudo consultar el calendario de OpenF1.");
    }
    const fromMs = Date.parse(start.toISOString().slice(0, 10) + "T00:00:00Z") - 36 * 3600_000;
    const toMs = Date.parse(end.toISOString().slice(0, 10) + "T23:59:59Z") + 36 * 3600_000;
    const meetings = results.flatMap(result => result.status === "fulfilled" ? result.value : []);
    const events = meetings.map(toEvent).filter(event => {
      if (!event?.startTime) return false;
      const time = Date.parse(event.startTime);
      return time >= fromMs && time <= toMs;
    });
    return {
      events,
      checkedAt: new Date().toISOString(),
      coverage: {
        requested: years.length,
        responded: years.length - failedYears.length,
        failed: failedYears.map(year => `F1 ${year}`),
        complete: failedYears.length === 0,
        period: { from: from || null, to: to || null }
      },
      attribution: {
        name: "OpenF1",
        url: "https://openf1.org/",
        note: "Calendario de reuniones; los datos en directo requieren plan de pago."
      }
    };
  }
};
