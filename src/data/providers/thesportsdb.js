import { normalizeEvent, buildStandingsEvolution } from "../../domain/sports.js";
import { RFEF_THESPORTSDB_DAY_LEAGUES } from "../../features/extras/rfef-model.js";
import { fetchJsonCached } from "./http-cache.js";

const BASE = "https://www.thesportsdb.com/api/v1/json/123";
// Nombres de TheSportsDB que hay que presentar de otra forma.
const LEAGUE_NAMES = {
  "Spanish Liga ACB": "Liga ACB",
  "EuroLeague Basketball": "Euroliga",
  "SBK": "WorldSBK",
  "ATP World Tour": "ATP",
  "WTA Tour": "WTA"
};
// Ligas por eventsday (verificadas en vivo 2026-12-19). La clave gratuita
// capa cada respuesta a 3 eventos: en ACB apenas muerde (3-4 partidos/día),
// en Euroliga puede dejar fuera partidos de última hora; se declara.
// ACB/Euroliga: próximos 12 días. Motor y ciclismo: próxima cita por liga
// (eventsnextleague) para no agotar el límite de 30 peticiones/minuto.
const DAY_LEAGUES = [
  { id: 4408, name: "Liga ACB", sport: "basketball", days: 12 },
  { id: 4546, name: "Euroliga", sport: "basketball", days: 12 },
  // Primera Federación (verificado 2026-12-22): ESPN no la publica;
  // TheSportsDB sí, por grupos, capada a 3 partidos/día/grupo. 8 días
  // para no disparar peticiones (caché de 6 h); cobertura parcial declarada.
  ...RFEF_THESPORTSDB_DAY_LEAGUES.map(league => ({ ...league, days: 8 })),
  // 0.8.0 verificado 2026-12-24 en páginas de liga de TheSportsDB:
  // ASOBAL 4534 y Segunda Federación grupos 1-5 (5087/5089/5090/5091/5092).
  // Ventanas cortas para no agotar 30 peticiones/min; cap 3/día/liga.
  { id: 4534, name: "Liga ASOBAL", sport: "handball", days: 6 },
  { id: 5087, name: "Segunda Federación · Grupo 1", sport: "football", days: 4 },
  { id: 5089, name: "Segunda Federación · Grupo 2", sport: "football", days: 4 },
  { id: 5090, name: "Segunda Federación · Grupo 3", sport: "football", days: 4 },
  { id: 5091, name: "Segunda Federación · Grupo 4", sport: "football", days: 4 },
  { id: 5092, name: "Segunda Federación · Grupo 5", sport: "football", days: 4 }
];
const NEXT_LEAGUES = [
  { id: 4407, name: "MotoGP", sport: "motogp" },
  { id: 4436, name: "Moto2", sport: "motogp", noTime: true },
  { id: 4437, name: "Moto3", sport: "motogp", noTime: true },
  { id: 4454, name: "WorldSBK", sport: "motogp" },
  { id: 4465, name: "UCI World Tour", sport: "cycling" }
];

function dateOnly(value) {
  if (!value) return new Date().toISOString().slice(0, 10);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 10);
  return date.toISOString().slice(0, 10);
}

function buildDateRange(from, to) {
  const start = dateOnly(from);
  const end = dateOnly(to || start);
  const first = new Date(start + "T12:00:00Z");
  const last = new Date(end + "T12:00:00Z");
  if (last < first) return [start];
  const boundedLast = new Date(Math.min(last.getTime(), first.getTime() + 29 * 86_400_000));
  const days = [];
  for (const cursor = new Date(first); cursor <= boundedLast; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    days.push(cursor.toISOString().slice(0, 10));
  }
  return days;
}

async function mapWithConcurrency(items, limit, worker) {
  const output = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      output[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return output;
}

function sportOf(event) {
  const sport = String(event.strSport || "").toLowerCase();
  const league = String(event.strLeague || "").toLowerCase();
  // "American Football" contiene "football": clasificar antes que el fútbol.
  if (sport.includes("american football")) return "american-football";
  if (sport.includes("baseball")) return "baseball";
  if (sport.includes("ice hockey") || sport.includes("hockey")) return "hockey";
  if (sport.includes("golf")) return "golf";
  if (sport.includes("soccer") || sport === "football") return "football";
  if (sport.includes("basketball")) return "basketball";
  if (sport.includes("tennis")) return "tennis";
  if (sport.includes("cycling")) return "cycling";
  if (sport.includes("handball")) return "handball";
  if (sport.includes("fighting") || sport.includes("mma")) return "mma";
  if (sport.includes("motorsport") || sport.includes("motor")) {
    return /moto.?gp/.test(league) ? "motogp" : "formula1";
  }
  return "other";
}

function eventDate(event) {
  const date = event.dateEvent || event.date;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(date + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

function eventStartTime(event, day, noTime = false) {
  // strTimestamp viene en UTC sin sufijo Z (verificado 2026-12-19): sin
  // añadirla, el navegador lo interpretaría como hora local.
  const raw = typeof event.strTimestamp === "string" ? event.strTimestamp.trim() : "";
  if (raw) {
    if (noTime && /T00:00:00$/.test(raw)) return null; // centinela "sin hora"
    const iso = /Z$|[+-]\d{2}:?\d{2}$/.test(raw) ? raw : raw + "Z";
    if (!Number.isNaN(Date.parse(iso))) return new Date(iso).toISOString();
  }
  if (!day || typeof event.strTime !== "string" || !/^\d{2}:\d{2}:\d{2}$/.test(event.strTime)) return null;
  const parsed = new Date(`${day}T${event.strTime}Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
function eventStatus(event, startTime) {
  const raw = String(event.strStatus || "").toLowerCase();
  if (/finished|full.?time|ft|final/.test(raw)) return "finished";
  if (/live|in.?progress|1st|2nd|half|quarter/.test(raw)) return "live";
  if (/postpon/.test(raw)) return "postponed";
  if (/cancel|abandon/.test(raw)) return "cancelled";
  if (event.intHomeScore != null || event.intAwayScore != null) {
    return !startTime || Date.parse(startTime) < Date.now() ? "unknown" : "scheduled";
  }
  return startTime && Date.parse(startTime) < Date.now() ? "unknown" : "scheduled";
}

// Goleadores que ya vienen en el payload (0.7.0, mejora 7): campos
// strHomeGoalDetails/strAwayGoalDetails con formato tipo
// "Jugador A 23'; Jugador B 67'" (verificado por búsqueda 2026-12-24).
// Parser defensivo: cada fragmento debe traer nombre y minuto al final;
// lo que no encaje se descarta, nunca se inventa un goleador. En
// baloncesto/motor esos campos no aplican y quedan vacíos.
function parseGoalDetails(value, teamName) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(";").map(part => {
    const match = part.trim().match(/^(.+?)\s+(\d{1,3}(?:\+\d{1,2})?)'?$/);
    if (!match) return null;
    const player = match[1].trim();
    if (!player) return null;
    return {
      type: "goal",
      minute: Number(match[2].split("+")[0]),
      minuteLabel: match[2],
      team: teamName || null,
      player,
      detail: null
    };
  }).filter(Boolean);
}

function goalIncidents(event, sport) {
  if (sport !== "football") return Array.isArray(event.incidents) ? event.incidents : null;
  const incidents = [
    ...parseGoalDetails(event.strHomeGoalDetails, event.strHomeTeam),
    ...parseGoalDetails(event.strAwayGoalDetails, event.strAwayTeam)
  ];
  if (incidents.length) return incidents;
  return Array.isArray(event.incidents) ? event.incidents : null;
}

function mapEvent(event, leagueConfig = null) {
  const sport = leagueConfig?.sport || sportOf(event);
  const eventDay = eventDate(event);
  const startTime = eventStartTime(event, eventDay, Boolean(leagueConfig?.noTime));
  const homeScore = event.intHomeScore;
  const awayScore = event.intAwayScore;
  const score = homeScore == null && awayScore == null
    ? null
    : { home: homeScore, away: awayScore, period: event.strProgress || null };

  return normalizeEvent({
    id: String(event.idEvent || ""),
    sport,
    competition: leagueConfig?.name || LEAGUE_NAMES[event.strLeague] || event.strLeague || null,
    country: event.strCountry || null,
    title: event.strEvent || null,
    home: event.strHomeTeam ? { id: event.idHomeTeam, name: event.strHomeTeam } : null,
    away: event.strAwayTeam ? { id: event.idAwayTeam, name: event.strAwayTeam } : null,
    startTime,
    eventDate: eventDay,
    status: eventStatus(event, startTime),
    score,
    statistics: event.statistics || null,
    lineups: event.lineups || null,
    incidents: goalIncidents(event, sport),
    venue: event.strVenue || null,
    round: event.intRound || null,
    sourceUrl: event.strVideo || null,
    updatedAt: event.dateModified || null
  }, "thesportsdb");
}

export const theSportsDbProvider = {
  id: "thesportsdb",
  capabilities: ["basketball", "football", "motogp", "cycling", "handball", "fixtures", "teams", "leagues"],
  async getEvents({ from, to, sport = "all", signal } = {}) {
    // Por liga, no genérico: el eventsday sin liga devuelve solo 3 eventos
    // al día (casi siempre NFL/NCAA) y entierra ACB, Euroliga y el motor.
    const days = buildDateRange(from, to);
    const jobs = [];
    for (const league of DAY_LEAGUES) {
      if (sport !== "all" && sport !== league.sport) continue;
      for (const day of days.slice(0, league.days)) {
        jobs.push({ league, day, url: `${BASE}/eventsday.php?d=${day}&l=${league.id}` });
      }
    }
    for (const league of NEXT_LEAGUES) {
      if (sport !== "all" && sport !== league.sport) continue;
      jobs.push({ league, day: null, url: `${BASE}/eventsnextleague.php?id=${league.id}` });
    }
    if (!jobs.length) {
      return {
        events: [], checkedAt: new Date().toISOString(),
        coverage: { requested: 0, responded: 0, failed: [], complete: true, period: `${days[0]} a ${days[days.length - 1]}` },
        attribution: { name: "TheSportsDB", url: "https://www.thesportsdb.com/", limitation: "TheSportsDB no cubre este deporte en Mi-TV; lo cubren ESPN, OpenF1 o Jolpica." }
      };
    }
    const results = await mapWithConcurrency(jobs, 3, async job => {
      // Un reintento con pausa: la clave gratuita limita a 30 peticiones
      // por minuto y una ráfaga puede recibir 429 en alguna consulta.
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const data = await fetchJsonCached(job.url, { signal }, 21_600_000);
          const rawEvents = Array.isArray(data?.events) ? data.events : [];
          return { ...job, events: rawEvents.map(event => mapEvent(event, job.league)), failed: false };
        } catch {
          if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 1500));
        }
      }
      return { ...job, events: [], failed: true };
    });
    const failedJobs = results.filter(result => result.failed);
    if (failedJobs.length === jobs.length) throw new Error("No se pudo consultar TheSportsDB (ACB, Euroliga, Primera Federación, motor y ciclismo).");
    const failedLeagues = [...new Set(failedJobs.map(job => job.league.name))];
    const seen = new Set();
    const events = results.flatMap(result => result.events).filter(event => {
      const key = event.id || `${event.title}|${event.startTime || event.eventDate}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const limitation = [
      "ACB y Euroliga: próximos 12 días; Primera Federación: 8 días por grupo; Liga ASOBAL: 6 días; Segunda Federación (5 grupos): 4 días por grupo. La clave gratuita de TheSportsDB devuelve máximo 3 partidos por día y liga/grupo, así que pueden faltar partidos de la jornada; cobertura parcial declarada.",
      "MotoGP, Moto2, Moto3, WorldSBK y UCI World Tour: solo la próxima cita de cada uno.",
      failedJobs.length ? `No respondieron ${failedJobs.length} de ${jobs.length} consultas (${failedLeagues.join(", ")}); la cobertura es parcial.` : "Todas las consultas respondieron."
    ].join(" ");
    return {
      events,
      checkedAt: new Date().toISOString(),
      coverage: {
        requested: jobs.length,
        responded: jobs.length - failedJobs.length,
        failed: failedLeagues,
        complete: failedJobs.length === 0,
        period: `${days[0]} a ${days[days.length - 1]}`
      },
      attribution: {
        name: "TheSportsDB",
        url: "https://www.thesportsdb.com/",
        license: "Free API tier; artwork may be fan-created and requires separate rights review.",
        limitation
      }
    };
  },

  async getEntityDetails({type,id,signal}={}) {
    if (!["team","player"].includes(type) || !/^\d+$/.test(String(id||""))) {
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
    let recentEvents=[];
    let upcomingEvents=[];
    let scheduleAvailability={recent:false,upcoming:false};
    if(type==="team"){
      const nextUrl=new URL(`${BASE}/eventsnext.php`);
      nextUrl.searchParams.set("id",String(profile.id));
      const lastUrl=new URL(`${BASE}/eventslast.php`);
      lastUrl.searchParams.set("id",String(profile.id));
      const [nextResult,lastResult]=await Promise.allSettled([
        fetchJsonCached(nextUrl,{signal},600000),
        fetchJsonCached(lastUrl,{signal},600000)
      ]);
      if(nextResult.status==="fulfilled"){
        upcomingEvents=(Array.isArray(nextResult.value?.events)?nextResult.value.events:[]).map(mapEvent).filter(Boolean).sort((a,b)=>(a.startTime||a.eventDate||"").localeCompare(b.startTime||b.eventDate||""));
        scheduleAvailability.upcoming=upcomingEvents.length>0;
      }
      if(lastResult.status==="fulfilled"){
        recentEvents=(Array.isArray(lastResult.value?.results)?lastResult.value.results:Array.isArray(lastResult.value?.events)?lastResult.value.events:[]).map(mapEvent).filter(Boolean).sort((a,b)=>(b.startTime||b.eventDate||"").localeCompare(a.startTime||a.eventDate||""));
        scheduleAvailability.recent=recentEvents.length>0;
      }
    }
    let recentPerformance=null;
    if(type==="team"){
      const played=recentEvents.filter(event=>{
        if(!event.score||event.score.home===null||event.score.away===null||event.status==="live"||event.status==="scheduled")return false;
        const same=(a,b)=>String(a||"").trim().toLocaleLowerCase()===String(b||"").trim().toLocaleLowerCase();
        const isHome=(event.home?.id&&String(event.home.id)===String(profile.id))||same(event.home?.name,profile.name);
        const isAway=(event.away?.id&&String(event.away.id)===String(profile.id))||same(event.away?.name,profile.name);
        return isHome!==isAway;
      }).map(event=>{
        const isHome=(event.home?.id&&String(event.home.id)===String(profile.id))||String(event.home?.name||"").trim().toLocaleLowerCase()===String(profile.name||"").trim().toLocaleLowerCase();
        const goalsFor=Number(isHome?event.score.home:event.score.away);
        const goalsAgainst=Number(isHome?event.score.away:event.score.home);
        if(!Number.isFinite(goalsFor)||!Number.isFinite(goalsAgainst))return null;
        return {result:goalsFor>goalsAgainst?"W":goalsFor<goalsAgainst?"L":"D",goalsFor,goalsAgainst};
      }).filter(Boolean);
      recentPerformance=played.length?{
        matches:played.length,
        wins:played.filter(item=>item.result==="W").length,
        draws:played.filter(item=>item.result==="D").length,
        losses:played.filter(item=>item.result==="L").length,
        goalsFor:played.reduce((sum,item)=>sum+item.goalsFor,0),
        goalsAgainst:played.reduce((sum,item)=>sum+item.goalsAgainst,0),
        goalDifference:played.reduce((sum,item)=>sum+item.goalsFor-item.goalsAgainst,0),
        form:played.map(item=>item.result)
      }:null;
    }
    return {profile,recentEvents,upcomingEvents,scheduleAvailability,recentPerformance,checkedAt:new Date().toISOString(),provider:"TheSportsDB"};
  },
  async getHeadToHead({teamA,teamB,signal}={}) {
    const validTeam=team=>team&&/^\d+$/.test(String(team.id||""))&&String(team.name||"").trim();
    if(!validTeam(teamA)||!validTeam(teamB)||String(teamA.id)===String(teamB.id)) {
      throw new TypeError("Selecciona dos equipos distintos y válidos.");
    }
    const same=(a,b)=>String(a||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase()===String(b||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLocaleLowerCase();
    const [aResult,bResult]=await Promise.allSettled([teamA,teamB].map(team=>{
      const url=new URL(`${BASE}/eventslast.php`);
      url.searchParams.set("id",String(team.id));
      return fetchJsonCached(url,{signal},600000);
    }));
    const eventsFrom=result=>result.status==="fulfilled"?(Array.isArray(result.value?.results)?result.value.results:Array.isArray(result.value?.events)?result.value.events:[]):[];
    const raw=[...eventsFrom(aResult),...eventsFrom(bResult)];
    const seen=new Set();
    const matches=raw.map(mapEvent).filter(event=>{
      const key=event.providerId+":"+event.id;
      if(!event.id||seen.has(key))return false;
      seen.add(key);
      const matchesSide=(side,team)=>side?.id?String(side.id)===String(team.id):same(side?.name,team.name);
      const isA=matchesSide(event.home,teamA)||matchesSide(event.away,teamA);
      const isB=matchesSide(event.home,teamB)||matchesSide(event.away,teamB);
      return isA&&isB&&event.score&&event.score.home!==null&&event.score.away!==null&&!["live","scheduled","postponed","cancelled"].includes(event.status);
    }).map(event=>{
      const aIsHome=event.home?.id?String(event.home.id)===String(teamA.id):same(event.home?.name,teamA.name);
      const goalsA=Number(aIsHome?event.score.home:event.score.away);
      const goalsB=Number(aIsHome?event.score.away:event.score.home);
      if(!Number.isFinite(goalsA)||!Number.isFinite(goalsB))return null;
      return {...event,goalsA,goalsB,result:goalsA>goalsB?"W":goalsA<goalsB?"L":"D"};
    }).filter(Boolean).sort((a,b)=>(b.startTime||b.eventDate||"").localeCompare(a.startTime||a.eventDate||""));
    return {
      teams:{a:{id:String(teamA.id),name:String(teamA.name)},b:{id:String(teamB.id),name:String(teamB.name)}},
      matches,
      summary:{
        played:matches.length,
        winsA:matches.filter(match=>match.result==="W").length,
        draws:matches.filter(match=>match.result==="D").length,
        winsB:matches.filter(match=>match.result==="L").length,
        goalsA:matches.reduce((sum,match)=>sum+match.goalsA,0),
        goalsB:matches.reduce((sum,match)=>sum+match.goalsB,0)
      },
      coverage:{teamA:aResult.status==="fulfilled",teamB:bResult.status==="fulfilled"},
      checkedAt:new Date().toISOString(),
      provider:"TheSportsDB"
    };
  },
  async getCompetitionDetails({id,season,signal}={}) {
    if(!/^\d+$/.test(String(id||""))) throw new TypeError("Identificador de competición no válido.");
    const leagueUrl=new URL(`${BASE}/lookupleague.php`);
    leagueUrl.searchParams.set("id",String(id));
    const seasonsUrl=new URL(`${BASE}/search_all_seasons.php`);
    seasonsUrl.searchParams.set("id",String(id));
    const [leagueResult,seasonsResult]=await Promise.allSettled([
      fetchJsonCached(leagueUrl,{signal},600000),
      fetchJsonCached(seasonsUrl,{signal},600000)
    ]);
    const leagueRecord=leagueResult.status==="fulfilled"&&Array.isArray(leagueResult.value?.leagues)?leagueResult.value.leagues[0]:null;
    if(!leagueRecord) return {competition:null,seasons:[],selectedSeason:null,standings:[],events:[],availability:{details:false,seasons:false,standings:false,fixtures:false},checkedAt:new Date().toISOString(),provider:"TheSportsDB"};
    const seasonRecords=seasonsResult.status==="fulfilled"&&Array.isArray(seasonsResult.value?.seasons)?seasonsResult.value.seasons:[];
    const seasons=seasonRecords.map(item=>String(item.strSeason||"").trim()).filter(Boolean);
    const currentSeason=String(leagueRecord.strCurrentSeason||"").trim();
    const selectedSeason=season&&seasons.includes(String(season))?String(season):currentSeason||seasons[0]||null;
    const competition={
      id:String(leagueRecord.idLeague||id),
      name:leagueRecord.strLeague||null,
      sport:leagueRecord.strSport||null,
      country:leagueRecord.strCountry||null,
      currentSeason:currentSeason||null,
      description:leagueRecord.strDescriptionEN||null,
      image:leagueRecord.strBadge||leagueRecord.strLogo||null,
      website:leagueRecord.strWebsite||null
    };
    let tableResult={status:"rejected"};
    let scheduleResult={status:"rejected"};
    if(selectedSeason){
      const requests=[];
      // Tabla: fútbol y baloncesto (0.7.0: se intenta también la ACB; si
      // TheSportsDB no la publica, standings queda vacío y la UI lo declara
      // con enlace oficial, nunca se rellena).
      if(/soccer|basketball/.test(String(competition.sport||"").toLowerCase())){
        const tableUrl=new URL(`${BASE}/lookuptable.php`);
        tableUrl.searchParams.set("l",String(id));
        tableUrl.searchParams.set("s",selectedSeason);
        requests.push(fetchJsonCached(tableUrl,{signal},600000).then(value=>{tableResult={status:"fulfilled",value};}).catch(error=>{tableResult={status:"rejected",reason:error};}));
      }
      const scheduleUrl=new URL(`${BASE}/eventsseason.php`);
      scheduleUrl.searchParams.set("id",String(id));
      scheduleUrl.searchParams.set("s",selectedSeason);
      requests.push(fetchJsonCached(scheduleUrl,{signal},600000).then(value=>{scheduleResult={status:"fulfilled",value};}).catch(error=>{scheduleResult={status:"rejected",reason:error};}));
      await Promise.all(requests);
    }
    const rawTable=tableResult.status==="fulfilled"&&Array.isArray(tableResult.value?.table)?tableResult.value.table:[];
    const standings=rawTable.map((row,index)=>({
      position:Number(row.intRank??row.intPosition??index+1)||index+1,
      team:row.strTeam||row.strTeamName||null,
      played:Number(row.intPlayed??row.played)||0,
      won:Number(row.intWin??row.intWins??row.won)||0,
      drawn:Number(row.intDraw??row.intDraws??row.drawn)||0,
      lost:Number(row.intLoss??row.intLosses??row.lost)||0,
      goalsFor:Number(row.intGoalsFor??row.goalsFor)||0,
      goalsAgainst:Number(row.intGoalsAgainst??row.goalsAgainst)||0,
      goalDifference:Number(row.intGoalDifference??row.goalDifference)||0,
      points:Number(row.intPoints??row.points)||0,
      badge:row.strBadge||null,
      teamId:row.idTeam?String(row.idTeam):null
    })).filter(row=>row.team).map(row=>{
      const played=Math.max(0,row.played);
      const rate=value=>played?Math.round((value/played)*1000)/10:null;
      return {...row,seasonMetrics:{pointsPerGame:played?Math.round((row.points/played)*100)/100:null,winRate:rate(row.won),drawRate:rate(row.drawn),lossRate:rate(row.lost),goalsForPerGame:played?Math.round((row.goalsFor/played)*100)/100:null,goalsAgainstPerGame:played?Math.round((row.goalsAgainst/played)*100)/100:null,goalDifferencePerGame:played?Math.round((row.goalDifference/played)*100)/100:null,points:row.points,played}};
    });
    const rawEvents=scheduleResult.status==="fulfilled"&&Array.isArray(scheduleResult.value?.events)?scheduleResult.value.events:[];
    const events=rawEvents.map(mapEvent).filter(Boolean).sort((a,b)=>(a.startTime||"").localeCompare(b.startTime||""));
    const evolution=buildStandingsEvolution(events);
    return {
      competition,seasons,selectedSeason,standings,events,evolution,
      availability:{
        details:true,seasons:seasons.length>0,
        standings:standings.length>0,
        fixtures:events.length>0,
        standingsUnsupported:tableResult.status==="rejected",
        fixturesUnsupported:scheduleResult.status==="rejected"
      },
      checkedAt:new Date().toISOString(),provider:"TheSportsDB"
    };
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
    const key={team:"teams",player:"player",league:"leagues",country:"countries"}[type];
    const records=Array.isArray(data?.[key])?data[key]:[];
    const items=type==="country"?records.filter(x=>String(x.name_en||x.name||"").toLowerCase().includes(q.toLowerCase())).map(x=>({strCountry:x.name_en||x.name})):records;
    return {items,checkedAt:new Date().toISOString(),provider:"TheSportsDB",limitation:type==="team"||type==="player"?"La API gratuita devuelve como máximo un resultado para estas búsquedas.":type==="league"?"Las competiciones se consultan por país y deporte; el proveedor limita los resultados.":"Listado de países sujeto al límite del catálogo gratuito."};
  }
};