export const SPORTS = Object.freeze([
  "football",
  "basketball",
  "tennis",
  "formula1",
  "motogp",
  "cycling",
  "golf",
  "american-football",
  "baseball",
  "hockey",
  "handball",
  "mma",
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
    leagueCode: text(raw.leagueCode) || null,
    country: text(raw.country) || null,
    title: text(raw.title) || [home?.name, away?.name].filter(Boolean).join(" vs ") || "Evento sin título",
    home,
    away,
    startTime: validStartTime,
    eventDate: validDateOnly(raw.eventDate),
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

/**
 * Devuelve el día del evento en la zona horaria usada por la agenda.
 * Si existe una hora válida, prevalece sobre la fecha del proveedor (que
 * puede estar expresada en UTC o en la zona local de otra competición).
 */
export function eventLocalDay(event, timeZone = "Europe/Madrid") {
  const start = event?.startTime ? new Date(event.startTime) : null;
  if (start && !Number.isNaN(start.getTime())) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(start);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }
  return validDateOnly(event?.eventDate);
}

function validDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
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
    // Etiqueta de minuto tal como la publica la fuente ("45+2"); solo se
    // acepta el formato minuto o minuto+descuento, nada de texto libre.
    const minuteLabel = typeof item.minuteLabel === "string" && /^\d{1,3}(\+\d{1,2})?$/.test(item.minuteLabel.trim())
      ? item.minuteLabel.trim()
      : null;
    return {
      type: item.type,
      minute: minute !== null && minute >= 0 && minute <= 200 ? minute : null,
      minuteLabel,
      team: text(item.team) || null,
      player: text(item.player) || null,
      detail: text(item.detail) || null
    };
  }).filter(Boolean).slice(0, 100);
}

/**
 * Goleadores de un partido a partir de las incidencias que ya trae la
 * fuente en su payload (Mi-TV 0.7.0, mejora 7). No se deduce ningún gol
 * del marcador: si la fuente no publica goleadores, las listas quedan
 * vacías y la UI lo declara. `team` es el nombre del equipo del goleador
 * según la fuente; si no coincide con local/visitante va a `unknown`.
 */
export function scorersByTeam(event) {
  const plain = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const homeName = plain(event?.home?.name);
  const awayName = plain(event?.away?.name);
  const result = { home: [], away: [], unknown: [] };
  const goals = (Array.isArray(event?.incidents) ? event.incidents : [])
    .filter(item => item && item.type === "goal" && (item.player || item.detail));
  for (const goal of goals) {
    const entry = {
      player: goal.player || null,
      minute: goal.minute ?? null,
      minuteLabel: goal.minuteLabel || (goal.minute !== null && goal.minute !== undefined ? String(goal.minute) : null),
      detail: goal.detail || null,
      team: goal.team || null
    };
    const team = plain(goal.team);
    if (team && homeName && team === homeName) result.home.push(entry);
    else if (team && awayName && team === awayName) result.away.push(entry);
    else result.unknown.push(entry);
  }
  const byMinute = (a, b) => (a.minute ?? 999) - (b.minute ?? 999);
  result.home.sort(byMinute);
  result.away.sort(byMinute);
  result.unknown.sort(byMinute);
  result.total = result.home.length + result.away.length + result.unknown.length;
  return result;
}

function normalizeStatistics(value) {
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


/**
 * Builds cumulative team snapshots from completed season fixtures only.
 * It deliberately avoids calculating official league positions: tie-break rules
 * vary by competition and may not be present in the free provider feed.
 */
export function buildStandingsEvolution(events, now = Date.now()) {
  const valid = (Array.isArray(events) ? events : []).filter(event => {
    const home = event?.home?.name;
    const away = event?.away?.name;
    const start = event?.startTime ? Date.parse(event.startTime) : NaN;
    const homeScore = event?.score?.home;
    const awayScore = event?.score?.away;
    if (!home || !away || !Number.isFinite(start) || homeScore === null || homeScore === undefined || awayScore === null || awayScore === undefined || homeScore === "" || awayScore === "" || !Number.isFinite(Number(homeScore)) || !Number.isFinite(Number(awayScore))) return false;
    if (event.status === "finished") return true;
    return event.status === "unknown" && start < now;
  }).sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));

  const groups = new Map();
  for (const event of valid) {
    const date = event.startTime.slice(0, 10);
    const round = text(event.round);
    const key = round ? "round:" + round : "date:" + date;
    if (!groups.has(key)) groups.set(key, { key, round, date, events: [], firstTime: event.startTime });
    const group = groups.get(key);
    group.events.push(event);
    if (event.startTime < group.firstTime) group.firstTime = event.startTime;
  }
  const ordered = [...groups.values()].sort((a, b) => a.firstTime.localeCompare(b.firstTime));
  const table = new Map();
  const snapshots = new Map();
  const getTeam = (team) => {
    const id = text(team?.id);
    const name = text(team?.name);
    const key = id ? "id:" + id : "name:" + name.toLocaleLowerCase();
    if (!table.has(key)) {
      table.set(key, { teamId: id || null, team: name, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 });
      snapshots.set(key, []);
    }
    return { key, row: table.get(key) };
  };

  for (const group of ordered) {
    for (const event of group.events) {
      const home = getTeam(event.home).row;
      const away = getTeam(event.away).row;
      const hg = Number(event.score.home);
      const ag = Number(event.score.away);
      home.played++; away.played++;
      home.goalsFor += hg; home.goalsAgainst += ag;
      away.goalsFor += ag; away.goalsAgainst += hg;
      if (hg > ag) { home.won++; home.points += 3; away.lost++; }
      else if (hg < ag) { away.won++; away.points += 3; home.lost++; }
      else { home.drawn++; away.drawn++; home.points++; away.points++; }
    }
    const label = group.round ? (/^\d+$/.test(group.round) ? "Jornada " + group.round : group.round) : new Date(group.date + "T12:00:00Z").toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" });
    for (const [key, row] of table) {
      snapshots.get(key).push({
        label, played: row.played, points: row.points,
        goalsFor: row.goalsFor, goalsAgainst: row.goalsAgainst,
        goalDifference: row.goalsFor - row.goalsAgainst
      });
    }
  }

  return {
    rounds: ordered.length,
    matches: valid.length,
    teams: [...table.entries()].map(([key, row]) => ({
      teamId: row.teamId, team: row.team, snapshots: snapshots.get(key)
    })).sort((a, b) => a.team.localeCompare(b.team, "es"))
  };
}
