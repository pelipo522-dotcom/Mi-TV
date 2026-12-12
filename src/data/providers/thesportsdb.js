import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

const BASE = "https://www.thesportsdb.com/api/v1/json/123";
const SPORT_NAMES = {
  football: "Soccer",
  basketball: "Basketball",
  tennis: "Tennis",
  formula1: "Motorsport",
  motogp: "Motorsport",
  cycling: "Cycling",
  other: null
};

function dateOnly(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

function sportOf(event) {
  const sport = String(event.strSport || "").toLowerCase();
  const league = String(event.strLeague || "").toLowerCase();
  if (sport.includes("soccer") || sport.includes("football")) return "football";
  if (sport.includes("basketball")) return "basketball";
  if (sport.includes("tennis")) return "tennis";
  if (sport.includes("cycling")) return "cycling";
  if (sport.includes("motorsport") || sport.includes("motor")) {
    return /moto.?gp/.test(league) ? "motogp" : "formula1";
  }
  return "other";
}

function eventDate(event) {
  const date = event.dateEvent || event.date;
  if (!date) return null;
  const time = event.strTime && /^\d{2}:\d{2}:\d{2}/.test(event.strTime)
    ? event.strTime
    : "12:00:00";
  const utc = event.strTimestamp;
  if (utc && !Number.isNaN(Date.parse(utc))) return new Date(utc).toISOString();
  const parsed = new Date(`${date}T${time}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function eventStatus(event, startTime) {
  const raw = String(event.strStatus || "").toLowerCase();
  if (/finished|full.?time|ft|final/.test(raw)) return "finished";
  if (/live|in.?progress|1st|2nd|half|quarter/.test(raw)) return "live";
  if (/postpon/.test(raw)) return "postponed";
  if (/cancel|abandon/.test(raw)) return "cancelled";
  if (event.intHomeScore != null || event.intAwayScore != null) {
    return startTime && Date.parse(startTime) < Date.now() ? "unknown" : "scheduled";
  }
  return startTime && Date.parse(startTime) < Date.now() ? "unknown" : "scheduled";
}

function mapEvent(event) {
  const sport = sportOf(event);
  const startTime = eventDate(event);
  const homeScore = event.intHomeScore;
  const awayScore = event.intAwayScore;
  const score = homeScore == null && awayScore == null
    ? null
    : { home: homeScore, away: awayScore, period: event.strProgress || null };

  return normalizeEvent({
    id: String(event.idEvent || ""),
    sport,
    competition: event.strLeague || null,
    country: event.strCountry || null,
    title: event.strEvent || null,
    home: event.strHomeTeam ? { id: event.idHomeTeam, name: event.strHomeTeam } : null,
    away: event.strAwayTeam ? { id: event.idAwayTeam, name: event.strAwayTeam } : null,
    startTime,
    status: eventStatus(event, startTime),
    score,
    statistics: event.statistics || null,
    lineups: event.lineups || null,
    incidents: event.incidents || null,
    venue: event.strVenue || null,
    round: event.intRound || null,
    sourceUrl: event.strVideo || null,
    updatedAt: event.dateModified || null
  }, "thesportsdb");
}

export const theSportsDbProvider = {
  id: "thesportsdb",
  capabilities: ["football", "basketball", "tennis", "formula1", "motogp", "cycling", "other", "fixtures", "teams", "leagues"],
  async getEvents({ from, sport = "all", signal } = {}) {
    const day = dateOnly(from);
    const url = new URL(`${BASE}/eventsday.php`);
    url.searchParams.set("d", day);
    const mappedSport = SPORT_NAMES[sport];
    if (mappedSport) url.searchParams.set("s", mappedSport);

    const data = await fetchJsonCached(url, { signal }, 60_000);
    const rawEvents = Array.isArray(data?.events) ? data.events : [];
    const events = rawEvents.map(mapEvent).filter(event => sport === "all" || event.sport === sport);

    return {
      events,
      checkedAt: new Date().toISOString(),
      attribution: {
        name: "TheSportsDB",
        url: "https://www.thesportsdb.com/",
        license: "Free API tier; artwork may be fan-created and requires separate rights review."
      }
    };
  },

  async getEntityDetails({type,id,signal}={}) {
    if (!["team","player"].includes(type) || !/^\\d+$/.test(String(id||""))) {
      throw new TypeError("Perfil no válido.");
    }
    const endpoint=type==="team"?"lookupteam.php":"lookupplayer.php";
    const url=new URL(`${BASE}/${endpoint}`);
    url.searchParams.set("id",String(id));
    const data=await fetchJsonCached(url,{signal},600000);
    const record=Array.isArray(data?.[type==="team"?"teams":"players"])?data[type==="team"?"teams":"players"][0]:null;
    if(!record)return {profile:null,checkedAt:new Date().toISOString(),provider:"TheSportsDB"};
    const profile=type==="team"?{
      id:String(record.idTeam||id),type,name:record.strTeam||null,sport:record.strSport||null,country:record.strCountry||null,
      formed:record.intFormedYear||null,league:record.strLeague||null,stadium:record.strStadium||null,
      description:record.strDescriptionEN||null,image:record.strTeamBadge||record.strTeamLogo||null,
      website:record.strWebsite||null
    }:{
      id:String(record.idPlayer||id),type,name:record.strPlayer||null,sport:record.strSport||null,country:record.strNationality||null,
      team:record.strTeam||null,position:record.strPosition||null,number:record.strNumber||null,
      birthLocation:record.strBirthLocation||null,description:record.strDescriptionEN||null,
      image:record.strThumb||record.strCutout||null,website:record.strWebsite||null
    };
    return {profile,checkedAt:new Date().toISOString(),provider:"TheSportsDB"};
  },
  async searchEntities({type,query,sport="all",signal}={}) {
    const q=String(query||"").trim();
    if(q.length<2) throw new TypeError("La búsqueda necesita al menos dos caracteres.");
    const endpoint={team:"searchteams.php",player:"searchplayers.php",league:"search_all_leagues.php",country:"all_countries.php"}[type];
    if(!endpoint) throw new TypeError("Tipo de búsqueda no admitido.");
    const url=new URL(`${BASE}/${endpoint}`);
    if(type==="team") url.searchParams.set("t",q);
    if(type==="player") url.searchParams.set("p",q);
    if(type==="league"){url.searchParams.set("c",q);if(sport!=="all")url.searchParams.set("s",({football:"Soccer",basketball:"Basketball",tennis:"Tennis",formula1:"Motorsport",motogp:"Motorsport",cycling:"Cycling"})[sport]||"");}
    const data=await fetchJsonCached(url,{signal},600000);
    const key={team:"teams",player:"player",league:"countries",country:"countries"}[type];
    const records=Array.isArray(data?.[key])?data[key]:[];
    const items=type==="country"?records.filter(x=>String(x.name_en||x.name||"").toLowerCase().includes(q.toLowerCase())).map(x=>({strCountry:x.name_en||x.name})):records;
    return {items,checkedAt:new Date().toISOString(),provider:"TheSportsDB",limitation:type==="team"||type==="player"?"La API gratuita devuelve como máximo un resultado para estas búsquedas.":type==="league"?"Las competiciones se consultan por país y deporte; el proveedor limita los resultados.":"Listado de países sujeto al límite del catálogo gratuito."};
  }
};