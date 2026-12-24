import test from "node:test";
import assert from "node:assert/strict";
import { normalizeEvent, buildStandingsEvolution, eventLocalDay } from "../src/domain/sports.js";
import { ProviderRegistry } from "../src/core/provider-registry.js";
import { SportsRepository } from "../src/data/repositories/sports-repository.js";
import { SportsService } from "../src/features/sports/sports-service.js";
import { theSportsDbProvider } from "../src/data/providers/thesportsdb.js";

test("la agenda agrupa eventos por fecha peninsular y no por fecha UTC", () => {
  assert.equal(eventLocalDay({ startTime: "2026-12-15T23:30:00.000Z", eventDate: "2026-12-15" }), "2026-12-16");
  assert.equal(eventLocalDay({ startTime: "2026-07-15T22:30:00.000Z", eventDate: "2026-07-15" }), "2026-07-16");
  assert.equal(eventLocalDay({ eventDate: "2026-12-15" }), "2026-12-15");
  assert.equal(eventLocalDay({ startTime: "fecha inválida", eventDate: "2026-12-15" }), "2026-12-15");
});

test("normaliza un evento sin inventar datos ausentes", () => {
  const event = normalizeEvent({
    id: "fixture-1",
    sport: "football",
    competition: "Liga de prueba",
    home: { name: "Equipo A" },
    away: { name: "Equipo B" },
    status: "scheduled"
  }, "test-provider");

  assert.equal(event.title, "Equipo A vs Equipo B");
  assert.equal(event.startTime, null);
  assert.equal(event.eventDate, null);
  assert.equal(event.score, null);
  assert.equal(event.providerId, "test-provider");
});

test("conserva una fecha sin inventar una hora", () => {
  const event = normalizeEvent({
    sport: "football",
    eventDate: "2026-12-12",
    status: "scheduled"
  }, "test-provider");
  assert.equal(event.eventDate, "2026-12-12");
  assert.equal(event.startTime, null);
});

test("rechaza fechas incompletas o inválidas", () => {
  const event = normalizeEvent({ sport: "football", eventDate: "2026-02-31" }, "test-provider");
  assert.equal(event.eventDate, null);
});

test("rechaza deportes no admitidos y URL no seguras", () => {
  assert.throws(() => normalizeEvent({ sport: "unknown" }), /Deporte no admitido/);
  const event = normalizeEvent({ sport: "tennis", sourceUrl: "javascript:alert(1)" });
  assert.equal(event.sourceUrl, null);
});

test("registry informa cuando no hay proveedores", async () => {
  const registry = new ProviderRegistry();
  const result = await registry.getEvents();
  assert.deepEqual(result.events, []);
  assert.equal(result.providers.length, 0);
  assert.ok(result.warnings.length > 0);
});

test("agenda ordena eventos y conserva el origen", async () => {
  const registry = new ProviderRegistry();
  registry.register({
    id: "fixture-test",
    capabilities: ["fixtures"],
    async getEvents() {
      return {
        checkedAt: "2026-12-12T10:00:00.000Z",
        attribution: { name: "Proveedor de prueba" },
        events: [
          { id: "later", sport: "basketball", title: "Partido tarde", startTime: "2026-12-13T20:00:00Z", status: "scheduled" },
          { id: "earlier", sport: "football", title: "Partido temprano", startTime: "2026-12-13T12:00:00Z", status: "scheduled" }
        ]
      };
    }
  });

  const service = new SportsService(new SportsRepository(registry));
  const result = await service.getAgenda();

  assert.deepEqual(result.events.map(event => event.id), ["earlier", "later"]);
  assert.equal(result.events[0].providerId, "fixture-test");
  assert.equal(result.isDemoData, false);
  assert.equal(result.providers[0].status, "ok");
});

test("un proveedor fallido no oculta los demás", async () => {
  const registry = new ProviderRegistry();
  registry.register({ id: "down", async getEvents() { throw new Error("offline"); } });
  registry.register({
    id: "up",
    async getEvents() {
      return { events: [{ id: "ok", sport: "cycling", title: "Etapa", status: "scheduled" }] };
    }
  });

  const result = await new SportsService(new SportsRepository(registry)).getAgenda();
  assert.equal(result.events.length, 1);
  assert.equal(result.providers.find(item => item.id === "down").status, "error");
  assert.equal(result.providers.find(item => item.id === "up").status, "ok");
});

import { fetchJsonCached, clearProviderCache } from "../src/data/providers/http-cache.js";

test("la caché evita llamadas repetidas dentro de la ventana TTL", async () => {
  clearProviderCache();
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    return { ok: true, json: async () => ({ value: "datos" }) };
  };

  const first = await fetchJsonCached("https://example.test/data", { fetchImpl: fakeFetch });
  const second = await fetchJsonCached("https://example.test/data", { fetchImpl: fakeFetch });
  assert.deepEqual(first, { value: "datos" });
  assert.deepEqual(second, { value: "datos" });
  assert.equal(calls, 1);
});

test("la caché no almacena respuestas HTTP fallidas", async () => {
  clearProviderCache();
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    return { ok: false, status: 503, json: async () => ({}) };
  };
  await assert.rejects(fetchJsonCached("https://example.test/failure", { fetchImpl: fakeFetch }), /HTTP 503/);
  await assert.rejects(fetchJsonCached("https://example.test/failure", { fetchImpl: fakeFetch }), /HTTP 503/);
  assert.equal(calls, 2);
});


test("TheSportsDB normaliza eventos del calendario diario sin inventar marcadores", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /eventsday\.php\?d=2026-12-13/);
    return {
      ok: true,
      json: async () => ({
        events: [{
          idEvent: "evt-1",
          strSport: "Soccer",
          strLeague: "Liga de prueba",
          strEvent: "Equipo A vs Equipo B",
          strHomeTeam: "Equipo A",
          strAwayTeam: "Equipo B",
          dateEvent: "2026-12-13",
          strTimestamp: "2026-12-13T19:00:00",
          intHomeScore: null,
          intAwayScore: null,
          dateModified: "2026-12-12 18:30:00",
          statistics: [
            { key: "possession", home: 58, away: 42 },
            { key: "shotsOnTarget", home: 4, away: 2 }
          ],
          incidents: [
            { type: "goal", minute: 34, team: "Equipo A", player: "Jugador A" }
          ],
          lineups: { home: [{ name: "Jugador A", number: 9, position: "Delantero" }], away: [] }
        }]
      })
    };
  };

  try {
    const result = await theSportsDbProvider.getEvents({ from: "2026-12-13", sport: "all" });
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].sport, "basketball");
    assert.equal(result.events[0].competition, "Liga ACB");
    assert.equal(result.events[0].startTime, "2026-12-13T19:00:00.000Z");
    assert.equal(result.events[0].score, null);
    assert.equal(result.events[0].providerId, "thesportsdb");
    assert.deepEqual(result.events[0].statistics.map(item=>item.key), ["possession","shotsOnTarget"]);
    assert.equal(result.events[0].incidents[0].type, "goal");
    assert.equal(result.events[0].lineups.home[0].name, "Jugador A");
    assert.ok(result.events[0].updatedAt);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});


test("TheSportsDB filtra por deporte cuando se solicita uno concreto", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    return { ok: true, json: async () => ({ events: [
      { idEvent: "evt-" + new URL(String(url)).searchParams.get("l"), strSport: "Basketball", strEvent: "A vs B", dateEvent: "2026-12-13" }
    ] }) };
  };
  try {
    const result = await theSportsDbProvider.getEvents({ from: "2026-12-13", sport: "basketball" });
    assert.equal(urls.length, 2);
    assert.ok(urls.every(url => /eventsday\.php\?d=2026-12-13&l=(4408|4546)/.test(url)));
    assert.equal(result.events.length, 2);
    assert.ok(result.events.every(event => event.sport === "basketball"));
    assert.deepEqual(result.events.map(event => event.competition).sort(), ["Euroliga", "Liga ACB"]);
    const football = await theSportsDbProvider.getEvents({ from: "2026-12-13", sport: "football" });
    // Primera Federación y Segunda Federación (5 grupos) vía TheSportsDB, parcial.
    assert.equal(football.events.length, 7);
    assert.deepEqual(football.events.map(event => event.competition).sort(), ["Primera Federación · Grupo 1", "Primera Federación · Grupo 2", "Segunda Federación · Grupo 1", "Segunda Federación · Grupo 2", "Segunda Federación · Grupo 3", "Segunda Federación · Grupo 4", "Segunda Federación · Grupo 5"]);
    assert.match(football.attribution.limitation, /Primera Federación/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});
import { openF1Provider } from "../src/data/providers/openf1.js";
test("OpenF1 ofrece calendario de Grandes Premios sin solicitar telemetría en directo", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /\/meetings\?year=2026/);
    return {
      ok: true,
      json: async () => [{
        meeting_key: 100,
        meeting_name: "Gran Premio de prueba",
        country_name: "España",
        location: "Barcelona",
        date_start: "2026-06-12T10:00:00Z",
        is_cancelled: false
      }]
    };
  };

  try {
    const result = await openF1Provider.getEvents({ sport: "formula1", from: "2026-06-01", to: "2026-06-30" });
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].sport, "formula1");
    assert.equal(result.events[0].title, "Gran Premio de prueba");
    assert.equal(result.events[0].providerId, "openf1");
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("OpenF1 no genera eventos cuando se consulta otro deporte", async () => {
  const result = await openF1Provider.getEvents({ sport: "football", from: "2026-06-01", to: "2026-06-30" });
  assert.deepEqual(result.events, []);
});


import {SportsSearchService} from "../src/features/search/search-service.js";
test("la búsqueda normaliza resultados del proveedor",async()=>{const s=new SportsSearchService({async searchEntities(){return{items:[{idTeam:"1",strTeam:"Real Madrid"}],provider:"TheSportsDB",checkedAt:"2026-12-12",limitation:"limitada"};}});const r=await s.search({type:"team",query:"Real Madrid"});assert.equal(r.results[0].name,"Real Madrid");assert.equal(r.limitation,"limitada");});
test("la búsqueda exige dos caracteres",async()=>{const s=new SportsSearchService({async searchEntities(){throw Error("no");}});await assert.rejects(s.search({type:"team",query:"R"}),/dos caracteres/);});


import { detectFavoriteEventUpdates, mergeEventSnapshot } from "../src/features/alerts/alert-service.js";
test("alertas detectan inicio, cambio de marcador y final solo para favoritos",()=>{
 const favorite=[{type:"team",name:"Equipo Á"}];
 const base={providerId:"feed",id:"m1",title:"Equipo Á vs Equipo B",home:{name:"Equipo Á"},away:{name:"Equipo B"},competition:"Liga",score:{home:0,away:0}};
 const previous=[{...base,status:"scheduled"}];
 const current=[{...base,status:"finished",score:{home:2,away:1}}];
 const updates=detectFavoriteEventUpdates(previous,current,favorite);
 assert.deepEqual(updates.map(x=>x.type),["score_changed","finished"]);
 assert.equal(detectFavoriteEventUpdates(previous,current,[{type:"team",name:"Otro"}]).length,0);
});
test("alertas no interpretan la primera observación como un gol",()=>{
 const event={providerId:"feed",id:"m2",title:"Equipo A vs Equipo B",home:{name:"Equipo A"},away:{name:"Equipo B"},status:"live",score:{home:1,away:0}};
 assert.deepEqual(detectFavoriteEventUpdates([], [event],[{type:"team",name:"Equipo A"}]),[]);
});
test("la instantánea conserva y actualiza eventos por proveedor e identificador",()=>{
 const a={providerId:"a",id:"1",status:"scheduled"},b={providerId:"b",id:"1",status:"live"};
 assert.deepEqual(mergeEventSnapshot([a],[{...a,status:"live"},b]),[{...a,status:"live"},b]);
});


import { searchWatchSources, watchSources, searchRadioSources, radioSources } from "../src/features/watch/source-catalog.js";
test("el directorio Ver solo publica destinos oficiales identificados",()=>{
 assert.ok(watchSources.length>=1);
 for(const source of watchSources){
  assert.equal(source.status,"official");
  assert.match(source.url,/^https:\/\//);
  assert.ok(source.name&&source.provider&&source.description&&source.limitation&&source.access);
  assert.ok(Array.isArray(source.sports)&&source.sports.length>0);
 }
});
test("el directorio Ver filtra por deporte y texto sin alterar el catálogo",()=>{
 assert.ok(searchWatchSources({sport:"football"}).length>0);
 assert.ok(searchWatchSources({query:"teledeporte"}).some(source=>source.id==="teledeporte"));
 assert.equal(searchWatchSources({query:"fuente inexistente"}).length,0);
});

test("el catálogo distingue UEFA.tv y el portal olímpico con límites explícitos",()=>{
 const uefa=searchWatchSources({query:"UEFA.tv"})[0];
 const olympics=searchWatchSources({query:"Olympics"})[0];
 assert.equal(uefa.id,"uefa-tv");
 assert.match(uefa.limitation,/restricciones territoriales|territoriales/i);
 assert.equal(olympics.id,"olympics-channel");
 assert.match(olympics.limitation,/no es un canal permanente/i);
});

test("el directorio de radio contiene emisoras oficiales nacionales, andaluzas y locales",()=>{
 assert.ok(radioSources.length>=4);
 assert.ok(searchRadioSources("Andalucía").some(source=>source.id==="canal-sur-radio"));
 assert.ok(searchRadioSources("Marbella").some(source=>source.id==="onda-cero-marbella"));
 assert.ok(searchRadioSources("Tablero Deportivo").some(source=>source.id==="rne-audio"));
 const rne=searchRadioSources("Tablero Deportivo").find(source=>source.id==="rne-audio");
 assert.equal(rne.sportsProgramUrl,"https://www.rtve.es/play/audios/tablero-deportivo/");
 assert.equal(rne.sportsProgramLabel,"Abrir Tablero Deportivo");
 assert.ok(searchRadioSources("Radio MARCA").some(source=>source.id==="radio-marca"));
 assert.ok(searchRadioSources("Tiempo de Juego").some(source=>source.id==="cope-tiempo-juego"));
 assert.ok(searchRadioSources("RAC1").some(source=>source.id==="rac1"));
 assert.ok(searchRadioSources("Catalunya Ràdio").some(source=>source.id==="catalunya-radio"));
 assert.ok(searchRadioSources("Galicia").some(source=>source.id==="radio-galega"));
 assert.ok(searchRadioSources("País Vasco").some(source=>source.id==="radio-euskadi"));
 assert.ok(searchRadioSources("Aragón").some(source=>source.id==="aragon-radio"));
 for(const source of searchRadioSources("")){
  assert.equal(source.playbackType,"official-portal");
  assert.equal(source.directStreamUrl,null);
 }
 for(const source of radioSources){
  assert.match(source.url,/^https:\/\//);
  assert.ok(source.name&&source.provider&&source.scope&&source.description&&source.limitation);
 }
});


test("normaliza estadísticas conocidas y descarta valores desconocidos o ausentes",()=>{
 const event=normalizeEvent({
  id:"stats-1",sport:"football",status:"live",
  statistics:[
   {key:"possession",home:57,away:43},
   {key:"shotsOnTarget",home:5,away:2},
   {key:"corners",home:null,away:null},
   {key:"inventedMetric",home:99,away:1}
  ]
 },"stats-provider");
 assert.deepEqual(event.statistics,[
  {key:"possession",label:"Posesión",unit:"%",home:57,away:43},
  {key:"shotsOnTarget",label:"Tiros a puerta",unit:"",home:5,away:2}
 ]);
});
test("no inventa estadísticas cuando el proveedor no las entrega",()=>{
 const event=normalizeEvent({id:"no-stats",sport:"basketball"},"stats-provider");
 assert.deepEqual(event.statistics,[]);
});


test("normaliza alineaciones e incidencias con datos explícitos",()=>{
 const event=normalizeEvent({
  sport:"football",
  lineups:{home:[{name:"Jugador A",number:9,position:"Delantero",starter:true}],away:["Jugador B"]},
  incidents:[{type:"goal",minute:34,team:"Equipo A",player:"Jugador A"},{type:"substitution",minute:70,team:"Equipo B",player:"Jugador C"},{type:"unknown",minute:99}]
 },"test-provider");
 assert.deepEqual(event.lineups.home,[{name:"Jugador A",number:9,position:"Delantero",starter:true}]);
 assert.equal(event.lineups.away[0].name,"Jugador B");
 assert.equal(event.incidents.length,2);
 assert.equal(event.incidents[0].type,"goal");
 assert.equal(event.incidents[0].minute,34);
});
test("no inventa alineaciones ni cronología si no hay datos",()=>{
 const event=normalizeEvent({sport:"football"},"test-provider");
 assert.equal(event.lineups,null);
 assert.deepEqual(event.incidents,[]);
});


test("SportsSearchService obtiene fichas de equipo y deportista sin alterar la fuente",async()=>{
 const calls=[];
 const service=new SportsSearchService({searchEntities:async()=>({items:[]}),getEntityDetails:async args=>{calls.push(args);return{profile:{id:args.id,type:args.type,name:"Perfil de prueba"},provider:"TheSportsDB"};}});
 const result=await service.details({type:"team",id:"133604"});
 assert.equal(result.profile.name,"Perfil de prueba");
 assert.deepEqual(calls,[{type:"team",id:"133604",signal:undefined}]);
});
test("SportsSearchService rechaza perfiles de tipos no admitidos",async()=>{
 const service=new SportsSearchService({searchEntities:async()=>({items:[]})});
 await assert.rejects(()=>service.details({type:"league",id:"1"}),/Solo hay perfiles/);
});

test("TheSportsDB busca competiciones por país y normaliza la colección leagues",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  assert.ok(String(url).includes("/search_all_leagues.php?c=Spain&s=Soccer"));
  return {ok:true,json:async()=>({leagues:[{idLeague:"4328",strLeague:"LaLiga",strSport:"Soccer",strCountry:"Spain"}]})};
 };
 try{
  const result=await theSportsDbProvider.searchEntities({type:"league",query:"Spain",sport:"football"});
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].idLeague,"4328");
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB construye el centro de competición con clasificación y calendario reales",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 const urls=[];
 globalThis.fetch=async url=>{
  const value=String(url);urls.push(value);
  if(value.includes("lookupleague.php"))return{ok:true,json:async()=>({leagues:[{idLeague:"4328",strLeague:"LaLiga",strSport:"Soccer",strCountry:"Spain",strCurrentSeason:"2026-2027"}]})};
  if(value.includes("search_all_seasons.php"))return{ok:true,json:async()=>({seasons:[{strSeason:"2026-2027"},{strSeason:"2025-2026"}]})};
  if(value.includes("lookuptable.php"))return{ok:true,json:async()=>({table:[{intRank:"1",strTeam:"Equipo A",intPlayed:"10",intWin:"8",intDraw:"1",intLoss:"1",intGoalsFor:"20",intGoalsAgainst:"5",intGoalDifference:"15",intPoints:"25"}]})};
  if(value.includes("eventsseason.php"))return{ok:true,json:async()=>({events:[{idEvent:"m1",strSport:"Soccer",strLeague:"LaLiga",strEvent:"Equipo A vs Equipo B",strHomeTeam:"Equipo A",strAwayTeam:"Equipo B",dateEvent:"2026-12-20",strTimestamp:"2026-12-20T18:00:00Z"}]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getCompetitionDetails({id:"4328"});
  assert.equal(result.competition.name,"LaLiga");
  assert.equal(result.selectedSeason,"2026-2027");
  assert.equal(result.standings[0].points,25);
  assert.equal(result.events[0].id,"m1");
  assert.equal(result.availability.standings,true);
  assert.ok(urls.some(url=>url.includes("eventsseason.php?id=4328&s=2026-2027")));
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB no inventa clasificación ni calendario cuando no hay datos",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>({ok:true,json:async()=>String(url).includes("lookupleague.php")?{leagues:[{idLeague:"99",strLeague:"Liga sin datos",strSport:"Basketball"}]}:{seasons:[]}});
 try{
  const result=await theSportsDbProvider.getCompetitionDetails({id:"99"});
  assert.deepEqual(result.standings,[]);
  assert.deepEqual(result.events,[]);
  assert.equal(result.availability.standings,false);
  assert.equal(result.availability.fixtures,false);
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB enlaza filas de clasificación con identificadores de equipo",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes("lookupleague.php"))return{ok:true,json:async()=>({leagues:[{idLeague:"4328",strLeague:"LaLiga",strSport:"Soccer"}]})};
  if(value.includes("search_all_seasons.php"))return{ok:true,json:async()=>({seasons:[{strSeason:"2026"}]})};
  if(value.includes("lookuptable.php"))return{ok:true,json:async()=>({table:[{idTeam:"133604",strTeam:"Equipo A",intRank:"1"}]})};
  if(value.includes("eventsseason.php"))return{ok:true,json:async()=>({events:[]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getCompetitionDetails({id:"4328"});
  assert.equal(result.standings[0].teamId,"133604");
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB carga ficha de equipo y sus últimos y próximos encuentros",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 const urls=[];
 globalThis.fetch=async url=>{
  const value=String(url);urls.push(value);
  if(value.includes("lookupteam.php"))return{ok:true,json:async()=>({teams:[{idTeam:"133604",strTeam:"Equipo A",strSport:"Soccer",strCountry:"Spain"}]})};
  if(value.includes("eventsnext.php"))return{ok:true,json:async()=>({events:[{idEvent:"next1",strSport:"Soccer",strEvent:"Equipo A vs Equipo B",strHomeTeam:"Equipo A",strAwayTeam:"Equipo B",dateEvent:"2027-01-03"}]})};
  if(value.includes("eventslast.php"))return{ok:true,json:async()=>({results:[{idEvent:"last1",strSport:"Soccer",strEvent:"Equipo C vs Equipo A",strHomeTeam:"Equipo C",strAwayTeam:"Equipo A",dateEvent:"2026-12-01",intHomeScore:"1",intAwayScore:"2"}]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getEntityDetails({type:"team",id:"133604"});
  assert.equal(result.profile.name,"Equipo A");
  assert.equal(result.upcomingEvents[0].id,"next1");
  assert.equal(result.recentEvents[0].id,"last1");
  assert.equal(result.scheduleAvailability.upcoming,true);
  assert.ok(urls.some(url=>url.includes("eventsnext.php?id=133604")));
  assert.ok(urls.some(url=>url.includes("eventslast.php?id=133604")));
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB conserva ficha de equipo si sus calendarios no están disponibles",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes("lookupteam.php"))return{ok:true,json:async()=>({teams:[{idTeam:"133604",strTeam:"Equipo A"}]})};
  throw Error("Schedule unavailable");
 };
 try{
  const result=await theSportsDbProvider.getEntityDetails({type:"team",id:"133604"});
  assert.equal(result.profile.name,"Equipo A");
  assert.deepEqual(result.upcomingEvents,[]);
  assert.deepEqual(result.recentEvents,[]);
  assert.equal(result.scheduleAvailability.upcoming,false);
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB calcula rendimiento reciente solo desde marcadores completos del equipo",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes("lookupteam.php"))return{ok:true,json:async()=>({teams:[{idTeam:"133604",strTeam:"Equipo A"}]})};
  if(value.includes("eventsnext.php"))return{ok:true,json:async()=>({events:[]})};
  if(value.includes("eventslast.php"))return{ok:true,json:async()=>({results:[
   {idEvent:"w",strSport:"Soccer",strEvent:"Equipo A vs B",strHomeTeam:"Equipo A",idHomeTeam:"133604",strAwayTeam:"B",dateEvent:"2026-12-10",intHomeScore:"3",intAwayScore:"1"},
   {idEvent:"d",strSport:"Soccer",strEvent:"C vs Equipo A",strHomeTeam:"C",idHomeTeam:"2",strAwayTeam:"Equipo A",idAwayTeam:"133604",dateEvent:"2026-12-08",intHomeScore:"2",intAwayScore:"2"},
   {idEvent:"l",strSport:"Soccer",strEvent:"Equipo A vs D",strHomeTeam:"Equipo A",idHomeTeam:"133604",strAwayTeam:"D",idAwayTeam:"4",dateEvent:"2026-12-06",intHomeScore:"0",intAwayScore:"1"}
  ]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getEntityDetails({type:"team",id:"133604"});
  assert.deepEqual(result.recentPerformance,{
   matches:3,wins:1,draws:1,losses:1,goalsFor:5,goalsAgainst:4,goalDifference:1,form:["W","D","L"]
  });
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB no calcula rendimiento si faltan marcadores verificables",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes("lookupteam.php"))return{ok:true,json:async()=>({teams:[{idTeam:"133604",strTeam:"Equipo A"}]})};
  if(value.includes("eventsnext.php"))return{ok:true,json:async()=>({events:[]})};
  if(value.includes("eventslast.php"))return{ok:true,json:async()=>({results:[{idEvent:"x",strSport:"Soccer",strHomeTeam:"Equipo A",strAwayTeam:"B",dateEvent:"2026-12-10"}]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getEntityDetails({type:"team",id:"133604"});
  assert.equal(result.recentPerformance,null);
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});

test("TheSportsDB calcula enfrentamientos directos solo con equipos y marcadores coincidentes",async()=>{
 clearProviderCache();
 const originalFetch=globalThis.fetch;
 const urls=[];
 globalThis.fetch=async url=>{
  const value=String(url);urls.push(value);
  if(value.includes("eventslast.php?id=10"))return{ok:true,json:async()=>({results:[
   {idEvent:"h1",strSport:"Soccer",strHomeTeam:"Equipo A",idHomeTeam:"10",strAwayTeam:"Equipo B",idAwayTeam:"20",strLeague:"Liga",dateEvent:"2026-12-01",intHomeScore:"2",intAwayScore:"1"},
   {idEvent:"not-h2h",strSport:"Soccer",strHomeTeam:"Equipo A",idHomeTeam:"10",strAwayTeam:"Equipo C",idAwayTeam:"30",dateEvent:"2026-11-20",intHomeScore:"1",intAwayScore:"0"}
  ]})};
  if(value.includes("eventslast.php?id=20"))return{ok:true,json:async()=>({results:[
   {idEvent:"h2",strSport:"Soccer",strHomeTeam:"Equipo B",idHomeTeam:"20",strAwayTeam:"Equipo A",idAwayTeam:"10",strLeague:"Copa",dateEvent:"2026-10-01",intHomeScore:"0",intAwayScore:"0"}
  ]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getHeadToHead({teamA:{id:"10",name:"Equipo A"},teamB:{id:"20",name:"Equipo B"}});
  assert.equal(result.summary.played,2);
  assert.equal(result.summary.winsA,1);
  assert.equal(result.summary.draws,1);
  assert.equal(result.summary.winsB,0);
  assert.equal(result.summary.goalsA,2);
  assert.equal(result.summary.goalsB,1);
  assert.equal(result.matches.length,2);
  assert.ok(urls.some(url=>url.includes("eventslast.php?id=10")));
  assert.ok(urls.some(url=>url.includes("eventslast.php?id=20")));
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});
test("TheSportsDB rechaza comparar un equipo consigo mismo",async()=>{
 await assert.rejects(theSportsDbProvider.getHeadToHead({teamA:{id:"10",name:"Equipo A"},teamB:{id:"10",name:"Equipo A"}}),/dos equipos distintos/);
});
test("SportsSearchService delega comparaciones en el proveedor",async()=>{
 const service=new SportsSearchService({searchEntities:async()=>({items:[]}),getHeadToHead:async args=>({summary:{played:1},teams:args})});
 const result=await service.compare({teamA:{id:"1",name:"A"},teamB:{id:"2",name:"B"}});
 assert.equal(result.summary.played,1);
});

test("TheSportsDB calcula métricas de temporada desde la clasificación sin inventar datos",async()=>{
 clearProviderCache();const originalFetch=globalThis.fetch;
 globalThis.fetch=async url=>{
  const value=String(url);
  if(value.includes("lookupleague.php"))return{ok:true,json:async()=>({leagues:[{idLeague:"4328",strLeague:"Liga",strSport:"Soccer"}]})};
  if(value.includes("search_all_seasons.php"))return{ok:true,json:async()=>({seasons:[{strSeason:"2026"}]})};
  if(value.includes("lookuptable.php"))return{ok:true,json:async()=>({table:[
   {idTeam:"1",strTeam:"Equipo A",intPlayed:"10",intWin:"6",intDraw:"2",intLoss:"2",intGoalsFor:"18",intGoalsAgainst:"9",intGoalDifference:"9",intPoints:"20"},
   {idTeam:"2",strTeam:"Equipo B",intPlayed:"0",intWin:"0",intDraw:"0",intLoss:"0",intGoalsFor:"0",intGoalsAgainst:"0",intGoalDifference:"0",intPoints:"0"}
  ]})};
  if(value.includes("eventsseason.php"))return{ok:true,json:async()=>({events:[]})};
  throw Error("Endpoint inesperado "+value);
 };
 try{
  const result=await theSportsDbProvider.getCompetitionDetails({id:"4328"});
  assert.deepEqual(result.standings[0].seasonMetrics,{pointsPerGame:2,winRate:60,drawRate:20,lossRate:20,goalsForPerGame:1.8,goalsAgainstPerGame:0.9,goalDifferencePerGame:0.9,points:20,played:10});
  assert.equal(result.standings[1].seasonMetrics.pointsPerGame,null);
  assert.equal(result.standings[1].seasonMetrics.winRate,null);
 }finally{globalThis.fetch=originalFetch;clearProviderCache();}
});


test("la evolución por jornadas acumula solo resultados completos y no inventa posiciones",()=>{
 const now=Date.parse("2026-12-12T12:00:00Z");
 const events=[
  {id:"1",round:"1",startTime:"2026-11-01T18:00:00Z",status:"finished",home:{id:"a",name:"Equipo A"},away:{id:"b",name:"Equipo B"},score:{home:2,away:0}},
  {id:"2",round:"1",startTime:"2026-11-02T18:00:00Z",status:"finished",home:{id:"c",name:"Equipo C"},away:{id:"a",name:"Equipo A"},score:{home:1,away:1}},
  {id:"3",round:"2",startTime:"2026-11-08T18:00:00Z",status:"unknown",home:{id:"b",name:"Equipo B"},away:{id:"a",name:"Equipo A"},score:{home:0,away:3}},
  {id:"future",round:"3",startTime:"2026-12-20T18:00:00Z",status:"scheduled",home:{id:"a",name:"Equipo A"},away:{id:"c",name:"Equipo C"},score:{home:null,away:null}},
  {id:"incomplete",round:"3",startTime:"2026-11-15T18:00:00Z",status:"finished",home:{id:"a",name:"Equipo A"},away:{id:"c",name:"Equipo C"},score:{home:1,away:null}}
 ];
 const result=buildStandingsEvolution(events,now);
 assert.equal(result.rounds,2);
 assert.equal(result.matches,3);
 const team=result.teams.find(item=>item.teamId==="a");
 assert.deepEqual(team.snapshots.map(item=>item.points),[4,7]);
 assert.deepEqual(team.snapshots.map(item=>item.played),[2,3]);
 assert.deepEqual(team.snapshots.map(item=>item.goalDifference),[2,5]);
});



test("TheSportsDB pide ACB, Euroliga y Primera Federación por día y liga más la próxima cita de motor y ciclismo", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  let active = 0;
  let maxActive = 0;
  globalThis.fetch = async url => {
    const value = new URL(String(url));
    urls.push(value);
    active++;
    maxActive = Math.max(maxActive, active);
    await new Promise(resolve => setTimeout(resolve, 1));
    active--;
    const day = value.searchParams.get("d") || "next";
    const league = value.searchParams.get("l") || value.searchParams.get("id");
    return { ok: true, json: async () => ({ events: [{
      idEvent: league + "-" + day,
      strSport: "Basketball",
      strEvent: "Equipo A vs Equipo B",
      strHomeTeam: "Equipo A",
      strAwayTeam: "Equipo B",
      dateEvent: day === "next" ? "2027-03-06" : day
    }] }) };
  };
  try {
    const result = await theSportsDbProvider.getEvents({ from: "2026-12-15", to: "2027-01-13", sport: "all" });
    const dayJobs = urls.filter(url => url.pathname.endsWith("eventsday.php"));
    const nextJobs = urls.filter(url => url.pathname.endsWith("eventsnextleague.php"));
    assert.equal(dayJobs.length, 66); // ACB+Euroliga 24 + Primera Fed. 16 + ASOBAL 6 + Segunda Fed. 5×4
    assert.equal(nextJobs.length, 5);
    assert.equal(result.events.length, 71);
    assert.ok(maxActive <= 3);
    assert.equal(result.coverage.complete, true);
    assert.match(result.attribution.limitation, /máximo 3 partidos/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("TheSportsDB limita ACB y Euroliga a 12 días aunque se solicite un periodo mayor", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const requestedDays = [];
  globalThis.fetch = async url => {
    const value = new URL(String(url));
    if (value.pathname.endsWith("eventsday.php")) requestedDays.push(value.searchParams.get("d"));
    return { ok: true, json: async () => ({ events: [] }) };
  };
  try {
    await theSportsDbProvider.getEvents({ from: "2026-12-15", to: "2027-03-01", sport: "basketball" });
    assert.equal(requestedDays.length, 24);
    assert.equal(requestedDays[0], "2026-12-15");
    assert.equal([...new Set(requestedDays)].at(-1), "2026-12-26");
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});
