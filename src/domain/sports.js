export const SPORTS = Object.freeze([
  "football",
  "basketball",
  "tennis",
  "formula1",
  "motogp",
  "cycling",
  "other"
]);

export const EVENT_STATUSES = Object.freeze([
  "scheduled",
  "live",
  "finished",
  "postponed",
  "cancelled",
  "unknown"
]);

const text = value => typeof value === "string" ? value.trim() : "";

export function normalizeTeam(team) {
  if (!team || typeof team !== "object") return null;
  const name = text(team.name);
  if (!name) return null;
  return {
    id: text(team.id) || null,
    name,
    shortName: text(team.shortName) || null,
    country: text(team.country) || null,
    logoUrl: safeHttpUrl(team.logoUrl)
  };
}

export function safeHttpUrl(value) {
  const candidate = text(value);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Converts provider-specific event records into the app's stable event shape.
 * Missing values stay null; this function never invents scores or start times.
 */
export function normalizeEvent(raw, providerId = "unknown") {
  if (!raw || typeof raw !== "object") {
    throw new TypeError("El evento debe ser un objeto.");
  }

  const sport = text(raw.sport).toLowerCase();
  if (!SPORTS.includes(sport)) {
    throw new TypeError(`Deporte no admitido: ${sport || "vacío"}`);
  }

  const status = EVENT_STATUSES.includes(raw.status) ? raw.status : "unknown";
  const startTime = raw.startTime ? new Date(raw.startTime) : null;
  const validStartTime = startTime && !Number.isNaN(startTime.getTime())
    ? startTime.toISOString()
    : null;

  const home = normalizeTeam(raw.home);
  const away = normalizeTeam(raw.away);

  return {
    id: text(raw.id) || null,
    providerId,
    sport,
    competition: text(raw.competition) || null,
    country: text(raw.country) || null,
    title: text(raw.title) || [home?.name, away?.name].filter(Boolean).join(" vs ") || "Evento sin título",
    home,
    away,
    startTime: validStartTime,
    status,
    score: normalizeScore(raw.score),
    statistics: normalizeStatistics(raw.statistics),
    lineups: normalizeLineups(raw.lineups),
    incidents: normalizeIncidents(raw.incidents),
    venue: text(raw.venue) || null,
    round: text(raw.round) || null,
    sourceUrl: safeHttpUrl(raw.sourceUrl),
    updatedAt: raw.updatedAt ? validDate(raw.updatedAt) : null
  };
}

function validDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}


const STAT_LABELS = Object.freeze({
  possession: ["Posesión", "%"],
  shots: ["Tiros", ""],
  shotsOnTarget: ["Tiros a puerta", ""],
  corners: ["Córneres", ""],
  fouls: ["Faltas", ""],
  yellowCards: ["Tarjetas amarillas", ""],
  redCards: ["Tarjetas rojas", ""],
  saves: ["Paradas", ""],
  passes: ["Pases", ""],
  passAccuracy: ["Precisión de pase", "%"]
});


function normalizeLineups(value) {
  if (!value || typeof value !== "object") return null;
  const normalizeSide = side => {
    if (!Array.isArray(side)) return [];
    return side.map(item => {
      if (typeof item === "string") return { name: text(item), number: null, position: null, starter: null };
      if (!item || typeof item !== "object" || !text(item.name)) return null;
      return {
        name: text(item.name),
        number: finiteNumber(item.number),
        position: text(item.position) || null,
        starter: typeof item.starter === "boolean" ? item.starter : null
      };
    }).filter(Boolean).slice(0, 30);
  };
  const home = normalizeSide(value.home);
  const away = normalizeSide(value.away);
  return home.length || away.length ? { home, away } : null;
}

function normalizeIncidents(value) {
  if (!Array.isArray(value)) return [];
  const allowed = new Set(["goal", "yellow-card", "red-card", "substitution", "period", "var", "other"]);
  return value.map(item => {
    if (!item || typeof item !== "object" || !allowed.has(item.type)) return null;
    const minute = finiteNumber(item.minute);
    return {
      type: item.type,
      minute: minute !== null && minute >= 0 && minute <= 200 ? minute : null,
      team: text(item.team) || null,
      player: text(item.player) || null,
      detail: text(item.detail) || null
    };
  }).filter(Boolean).slice(0, 100);
}
\nfunction normalizeStatistics(value) {
  if (!value || typeof value !== "object") return [];
  const entries = Array.isArray(value)
    ? value.map(item => [item?.key, item])
    : Object.entries(value);
  const output = [];
  for (const [rawKey, rawValue] of entries) {
    const key = text(rawKey);
    const definition = STAT_LABELS[key];
    if (!definition || !rawValue || typeof rawValue !== "object") continue;
    const home = finiteNumber(rawValue.home);
    const away = finiteNumber(rawValue.away);
    if (home === null && away === null) continue;
    output.push({ key, label: definition[0], unit: definition[1], home, away });
  }
  return output;
}

function normalizeScore(score) {
  if (!score || typeof score !== "object") return null;
  const home = finiteNumber(score.home);
  const away = finiteNumber(score.away);
  if (home === null && away === null) return null;
  return { home, away, period: text(score.period) || null };
}

function finiteNumber(value) {
  return Number.isFinite(Number(value)) && value !== null && value !== ""
    ? Number(value)
    : null;
}
