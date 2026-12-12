import { normalizeEvent } from "../../domain/sports.js";

export class SportsRepository {
  constructor(providerRegistry) {
    if (!providerRegistry || typeof providerRegistry.getEvents !== "function") {
      throw new TypeError("SportsRepository necesita un ProviderRegistry.");
    }
    this.providerRegistry = providerRegistry;
  }

  async getEvents(filters = {}) {
    const result = await this.providerRegistry.getEvents(filters);
    const normalized = [];
    const invalid = [];

    for (const raw of result.events) {
      try {
        normalized.push(normalizeEvent(raw, raw.providerId));
      } catch {
        invalid.push(raw.providerId || "unknown");
      }
    }

    return {
      ...result,
      events: deduplicateEvents(normalized),
      rejectedRecords: invalid.length
    };
  }
}

function deduplicateEvents(events) {
  const seen = new Set();
  return events.filter(event => {
    const key = event.id
      ? `${event.providerId}:${event.id}`
      : [event.sport, event.competition, event.title, event.startTime].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
