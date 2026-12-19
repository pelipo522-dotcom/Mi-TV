import { eventLocalDay, normalizeEvent } from "../../domain/sports.js";

export class SportsRepository {
  constructor(providerRegistry) {
    if (!providerRegistry || typeof providerRegistry.getEvents !== "function") {
      throw new TypeError("SportsRepository necesita un ProviderRegistry.");
    }
    this.providerRegistry = providerRegistry;
  }

  async getEvents(filters = {}, onPartial = null) {
    const shape = result => {
      const normalized = [];
      const invalid = [];
      for (const raw of result.events) {
        try {
          normalized.push(normalizeEvent(raw, raw.providerId));
        } catch {
          invalid.push(raw.providerId || "unknown");
        }
      }
      const deduplicated = deduplicateEvents(normalized);
      return {
        ...result,
        events: deduplicated.events,
        duplicatesRemoved: deduplicated.duplicatesRemoved,
        rejectedRecords: invalid.length
      };
    };
    const result = await this.providerRegistry.getEvents(
      filters,
      onPartial ? partial => onPartial(shape(partial)) : null
    );
    return shape(result);
  }
}

const GENERIC_TEAM_WORDS = new Set([
  "fc", "cf", "sc", "ac", "cd", "ud", "sd", "rcd", "rc", "club", "de", "del",
  "futbol", "football", "soccer", "baloncesto", "basketball", "team"
]);

const TEAM_ALIASES = new Map(Object.entries({
  "atletico madrid": "atletico de madrid",
  "atletico": "atletico de madrid",
  "man united": "manchester united",
  "man utd": "manchester united",
  "man city": "manchester city",
  "psg": "paris saint germain",
  "paris sg": "paris saint germain",
  "inter": "internazionale",
  "inter milan": "internazionale",
  "bayern munich": "bayern munchen",
  "bayern munchen": "bayern munchen",
  "dortmund": "borussia dortmund",
  "bvb": "borussia dortmund",
  "wolves": "wolverhampton wanderers",
  "spurs": "tottenham hotspur",
  "newcastle": "newcastle united",
  "leeds": "leeds united",
  "west ham": "west ham united",
  "brighton": "brighton hove albion",
  "real betis balompie": "real betis",
  "athletic club": "athletic bilbao",
  "athletic": "athletic bilbao"
}));

const COMPETITION_ALIASES = [
  [/^(spanish )?la ?liga( ea sports)?$/, "laliga"],
  [/^(primera division|spanish primera division|la ?liga santander)$/, "laliga"],
  [/^(la ?liga hypermotion|spanish segunda division|segunda division|la ?liga 2)$/, "laliga-hypermotion"],
  [/^(uefa )?champions league$/, "uefa-champions-league"],
  [/^(uefa )?europa league$/, "uefa-europa-league"],
  [/^(uefa )?(europa )?conference league$/, "uefa-conference-league"],
  [/^(uefa )?womens champions league$/, "uefa-womens-champions-league"],
  [/^(english )?premier league$/, "premier-league"],
  [/^(spanish )?copa del rey$/, "copa-del-rey"],
  [/^(spanish )?supercopa( de espana)?$/, "supercopa-espana"],
  [/^(spanish )?liga f$/, "liga-f"],
  [/^(nba)$/, "nba"],
  [/^(wnba)$/, "wnba"]
];

function plain(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function canonicalTeam(value) {
  const words = plain(value).split(" ").filter(word => word && !GENERIC_TEAM_WORDS.has(word));
  const name = words.join(" ");
  return TEAM_ALIASES.get(name) || name;
}

function canonicalCompetition(value) {
  const name = plain(value);
  if (!name) return "";
  for (const [pattern, canonical] of COMPETITION_ALIASES) {
    if (pattern.test(name)) return canonical;
  }
  return name;
}

function sameTeams(a, b) {
  const aHome = canonicalTeam(a.home?.name);
  const aAway = canonicalTeam(a.away?.name);
  const bHome = canonicalTeam(b.home?.name);
  const bAway = canonicalTeam(b.away?.name);
  if (!aHome || !aAway || !bHome || !bAway) return false;
  // La orientación local/visitante debe coincidir: invertirla podría unir
  // partidos distintos o una eliminatoria con ida y vuelta.
  return aHome === bHome && aAway === bAway;
}

function compatibleCompetition(a, b) {
  const left = canonicalCompetition(a.competition);
  const right = canonicalCompetition(b.competition);
  if (!left || !right) return null;
  return left === right;
}

function compatibleDate(a, b) {
  const aTime = a.startTime ? Date.parse(a.startTime) : NaN;
  const bTime = b.startTime ? Date.parse(b.startTime) : NaN;
  if (Number.isFinite(aTime) && Number.isFinite(bTime)) {
    if (Math.abs(aTime - bTime) <= 6 * 60 * 60 * 1000) return true;
    return eventLocalDay(a) !== null && eventLocalDay(a) === eventLocalDay(b);
  }
  const aDay = eventLocalDay(a);
  const bDay = eventLocalDay(b);
  return Boolean(aDay && bDay && aDay === bDay);
}

function isCrossProviderDuplicate(a, b) {
  if (!a.providerId || !b.providerId || a.providerId === b.providerId) return false;
  if (a.sport !== b.sport || !sameTeams(a, b) || !compatibleDate(a, b)) return false;
  const competition = compatibleCompetition(a, b);
  if (competition === true) return true;
  if (competition === false) return false;
  // Sin competición en una fuente solo se fusiona con horas muy cercanas.
  const aTime = a.startTime ? Date.parse(a.startTime) : NaN;
  const bTime = b.startTime ? Date.parse(b.startTime) : NaN;
  return Number.isFinite(aTime) && Number.isFinite(bTime)
    && Math.abs(aTime - bTime) <= 2 * 60 * 60 * 1000;
}

function richness(event) {
  let score = 0;
  if (event.startTime) score += 2;
  if (event.score) score += 4;
  if (event.status === "live" || event.status === "finished") score += 3;
  if (event.statistics?.length) score += 3;
  if (event.lineups) score += 2;
  if (event.incidents?.length) score += 2;
  if (event.venue) score += 1;
  if (event.sourceUrl) score += 1;
  if (event.home?.logoUrl) score += 1;
  if (event.away?.logoUrl) score += 1;
  return score;
}

function mergeEvents(a, b) {
  const [base, extra] = richness(b) > richness(a) ? [b, a] : [a, b];
  const merged = { ...extra, ...base };
  for (const key of ["competition", "country", "venue", "round", "sourceUrl", "startTime", "eventDate", "updatedAt"]) {
    if (!merged[key] && extra[key]) merged[key] = extra[key];
  }
  if (!merged.score && extra.score) merged.score = extra.score;
  if (!merged.statistics?.length && extra.statistics?.length) merged.statistics = extra.statistics;
  if (!merged.lineups && extra.lineups) merged.lineups = extra.lineups;
  if (!merged.incidents?.length && extra.incidents?.length) merged.incidents = extra.incidents;
  if (merged.status === "unknown" && extra.status !== "unknown") merged.status = extra.status;
  merged.home = {
    ...(extra.home || {}),
    ...(base.home || {}),
    logoUrl: base.home?.logoUrl || extra.home?.logoUrl || null
  };
  merged.away = {
    ...(extra.away || {}),
    ...(base.away || {}),
    logoUrl: base.away?.logoUrl || extra.away?.logoUrl || null
  };
  merged.providerIds = [...new Set([
    ...(a.providerIds || [a.providerId]),
    ...(b.providerIds || [b.providerId])
  ].filter(Boolean))];
  return merged;
}

function deduplicateEvents(events) {
  const output = [];
  const exactSeen = new Set();
  let duplicatesRemoved = 0;

  for (const event of events) {
    const exactKey = event.id
      ? `${event.providerId}:${event.id}`
      : [event.sport, event.competition, event.title, event.startTime].join("|");
    if (exactSeen.has(exactKey)) {
      duplicatesRemoved += 1;
      continue;
    }
    exactSeen.add(exactKey);

    const duplicateIndex = output.findIndex(candidate => isCrossProviderDuplicate(candidate, event));
    if (duplicateIndex >= 0) {
      output[duplicateIndex] = mergeEvents(output[duplicateIndex], event);
      duplicatesRemoved += 1;
    } else {
      output.push({ ...event, providerIds: [event.providerId].filter(Boolean) });
    }
  }

  return { events: output, duplicatesRemoved };
}
