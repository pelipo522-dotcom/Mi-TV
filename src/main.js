import "./styles.css";
import { createSportsServices } from "./data/providers/index.js";
import { fetchWithTimeout } from "./data/providers/http-cache.js";
import { eventLocalDay as getEventLocalDay, scorersByTeam } from "./domain/sports.js";
import { SportsSearchService } from "./features/search/search-service.js";
import { theSportsDbProvider } from "./data/providers/thesportsdb.js";
import { detectFavoriteEventUpdates, mergeEventSnapshot, detectPreMatchAlerts, normalizePreMatchLead, PRE_MATCH_LEAD_OPTIONS } from "./features/alerts/alert-service.js";
import { CLUBS, clubById, clubScreen, standingsContext } from "./features/club/club-mode-model.js";
import { efemeridesForDay, nextEfemeride, upcomingEfemerides, anniversaryLabel, EFEMERIDES_NOTE } from "./features/extras/efemerides.js";
import { LOTERIAS_RESULTS_URL, LOTERIAS_QUINIELA_URL, QUINIELA_NOTE, parseLoteriasResults, CLUB_HISTORY_NOTE, clubHistory, clubTrophyCount } from "./features/extras/tanda2-2026-model.js";
import { STADIUM_DISTANCE_NOTE, TICKETS_NOTE, TICKETS_UNVERIFIED, stadiumsByDistance, officialTicketsForEvent } from "./features/extras/tanda3-2026-model.js";
import { searchWatchSources, searchRadioSources } from "./features/watch/source-catalog.js";
import { searchIptvPlaylists } from "./features/watch/iptv-playlists.js";
import { parseM3U } from "./features/watch/m3u-parser.js";
import { watchOptionsMarkup } from "./features/watch/watch-options-view.js";
import { addDays, escapeHtml, formatDate, localDate, sportLabel, statusLabel } from "./ui/format.js";
import { filterAgendaEvents, groupAgendaByDay, competitionsPresent, homeHighlights, isFeatured } from "./features/agenda/agenda-model.js";
import { officialLinksFor } from "./features/agenda/official-links.js";
import { loadNews } from "./features/news/news-service.js";
import { groupNews, NEWS_SPORTS, NEWS_SPORT_LABELS } from "./features/news/news-model.js";
import { ESPN_STATS_COMPETITIONS, fetchEspnStandings, fetchEspnLeaders } from "./features/stats/espn-stats.js";
import { buildEventIcs, buildWhatsAppText, buildWhatsAppUrl, countdownLabel } from "./features/share/event-share.js";
import { eventsForDay, filterFreeInSpain, localDayISO } from "./features/agenda/today-model.js";
import { safeYesterdayMarkup } from "./features/agenda/yesterday-view.js";
import { getWatchOptions } from "./features/watch/watch-options.js";
import { nextMatchPerFavorite, teamCalendar, headToHead, freeMatchesThisWeek, dailyQuiz, settlePrediction, porraStats, toggleFavoriteCompetition, normalizeHomeOrder, moveHomeBlock, normalizedName } from "./features/extras/extras-model.js";
import { lineupsAndSubstitutions, teamStreak, teamFormAndSplits, standingsZone, standingsZoneLegend, leadersForTeam, unavailablePlayers, matchReferee, teamSeasonStats, compareTeams, filterMatchesWithStakes, matchStatistics } from "./features/extras/match-insights.js";
import { buildPorraShare, porraHistory, monthlyPorraRanking, SAVED_ITEMS_KEY, toggleSavedItem, removeSavedItem, hasSavedItem, listSavedItems, dailySportPhrase, QUIZ_HISTORY_KEY, recordQuizAnswer, quizStreaks, buildQuizStreakCalendar, buildSeasonSummary, STADIUM_VISITS_KEY, addStadiumVisit, removeStadiumVisit, hasStadiumVisit, listStadiumVisits, stadiumVisitStats, followedTeamCrests, serializeBackup, importBackup } from "./features/extras/personal-model.js";
import { detectGoalAlerts, searchTeams, nextMatchCard, monthCalendar, onlyMyTeam, freeMatchAlerts, buildFavoritesIcs, motorSessions, alcarazEvents, liveFavoritesScoreboard, quickActionsForEvent } from "./features/extras/agenda-extras.js";
import { filterNewsForTeam, filterTransferNews, filterUnicajaNews, unicajaMatches, venueCoordinates, buildOpenMeteoUrl, parseOpenMeteoForKickoff, stadiumDirectionsLinks, officialTicketsLink, officialHighlightsLink, officialPreviewLink, clubAnthemLink, academyAndWomensLinks, parseSquadsForEvent, NULL_LINK_NOTE } from "./features/extras/links-model.js";
import { RFEF_COVERAGE_NOTICE, RFEF_OFFICIAL_LINKS, RFEF_STATS_ENTRIES, isPrimeraFederacionCompetition } from "./features/extras/rfef-model.js";
import { NEW_COMPETITIONS_NOTE, fetchTeamSeasonCalendar, fetchLiveMatchStats, provisionalStandings } from "./features/extras/tanda2a-model.js";
import { radioForEvent, upcomingByChannel, compareFormAndH2H, favoritePlayerDigest, transferAlerts, derbyMatch, monthlyHistory, weekendAgendaText, resultsSpeechText, normalizeContrast } from "./features/extras/tanda2b-model.js";
import { PUSH_LIMIT_NOTE, PUSH_SERVER_NEEDED, WIDGET_LIMIT_NOTE, pushCapability, buildPushSubscriptionRequest, badgeCountFor, upcomingSummary, upcomingSummaryText, upcomingWhatsAppUrl, summaryViewFromSearch, secondScreenPick, secondScreenStats, secondScreenIncidents, daySpeechText, buildSeasonPdf } from "./features/extras/tanda1-2026-model.js";

import {
  RADIO_FAVORITES_KEY, RADIO_RECENTS_KEY, VIDEO_VOLUME_KEY, RADIO_VOLUME_KEY,
  readPlaybackMode, savePlaybackMode, readLastRadioId, readRadioDelay, saveRadioDelay,
  readStoredVolume, writeStoredVolume, readLocalList, writeLocalList,
  rememberRadioSource, radioSourceIsFavorite, getFavorites, setFavorites,
  getAlertSetting, saveAlertSetting, getAlerted, saveAlerted,
  getAlertSnapshot, saveAlertSnapshot, getMatchToasted, saveMatchToasted,
  getPreMatchLead, savePreMatchLead,
  readThemeMode, readTextSize, readLocalArray, readLocalObject, readLocalBoolean, readPlainPreference
} from "./core/local-storage.js";

const APP_VERSION = "0.12.2";

const navigation = [
  { id: "home", label: "Inicio", icon: "⌂" },
  { id: "agenda", label: "Agenda", icon: "▦" },
  { id: "search", label: "Buscar", icon: "⌕" },
  { id: "watch", label: "Ver", icon: "▷" },
  { id: "more", label: "Más", icon: "•••" }
];
const sportsServices = createSportsServices();
const searchService = new SportsSearchService(theSportsDbProvider);

let alertPoller=null;
let playerMatchPoller=null;
let playerMatchPolling=false;
let radioStartTimer=null;
const today = localDate(new Date());
let agendaRequestId = 0;
const state = {
  active: "home",
  loadingSports: false,
  sportsResult: null,
  sportsError: null,
  selectedDate: today,
  selectedSport: "all",
  agendaMode: "featured",
  agendaQuery: "",
  agendaStatus: "all",
  agendaDaysShown: 7,
  news: null,
  newsError: null,
  newsLoading: false,
  newsTab: "futbol",
  agendaTab: "proximos",
  todayFreeOnly: false,
  statsCompetition: "esp.1",
  statsStandings: null,
  statsLeaders: null,
  statsLoading: false,
  shareEventKey: null,
  shareText: "",
  shareError: null,
  theme: readPlainPreference("mi-tv-theme", ["dark", "light"], "dark"),
  textSize: readTextSize(),
  homeOrder: (() => { try { return normalizeHomeOrder(JSON.parse(localStorage.getItem("mi-tv-home-order") || "[]")); } catch { return normalizeHomeOrder([]); } })(),
  favCompetitions: readLocalArray("mi-tv-fav-competitions").filter(name => typeof name === "string" && name.trim()),
  porra: readLocalObject("mi-tv-porra"),
  quizAnswer: (() => { const value = readLocalObject("mi-tv-quiz"); return value.day ? value : null; })(),
  stadiumEventKey: null,
  savedItems: readLocalArray("mi-tv-saved-items").filter(item => item && typeof item === "object"),
  quizHistory: readLocalArray("mi-tv-quiz-history").filter(item => item && typeof item === "object"),
  stadiumVisits: readLocalArray("mi-tv-stadium-visits").filter(item => item && typeof item === "object"),
  themeMode: readThemeMode(),
  nightMode: readLocalBoolean("mi-tv-night-mode"),
  vibrateOnGoal: readLocalBoolean("mi-tv-vibrate"),
  onlyTeam: readLocalBoolean("mi-tv-only-team"),
  onlyTeamName: "Málaga CF",
  stakesOnly: false,
  collapsedYesterday: [],
  goalAlertedIds: readLocalArray("mi-tv-goal-alerted").filter(id => typeof id === "string"),
  freeAlertedIds: readLocalArray("mi-tv-free-alerted").filter(id => typeof id === "string"),
  teamSearchQuery: "",
  monthOffset: 0,
  newsFilter: "todas",
  readingMode: readLocalBoolean("mi-tv-reading"),
  weatherByEvent: {},
  backupMsg: null,
  contrast: (() => { try { return normalizeContrast(localStorage.getItem("mi-tv-contrast")); } catch { return "normal"; } })(),
  transferSeen: readLocalArray("mi-tv-transfer-seen").filter(id => typeof id === "string"),
  speechMsg: null,
  pushMsg: null,
  summaryShareMsg: null,
  seasonPdfMsg: null,
  quiniela: { status: "idle", data: null, message: "" },
  secondScreenOpen: false,
  secondScreenKey: "",
  liveStatsByEvent: {},
  seasonCalendar: null,
  compareA: "",
  compareB: "",
  leadersTeam: "",
  rfefStandings: null,
  expandedEvent:null,searchType:"team",searchQuery:"",searchSport:"all",searchLoading:false,searchError:null,searchResult:null,profileResult:null,profileLoading:false,profileError:null,competitionResult:null,competitionLoading:false,competitionError:null,competitionAnalyticsTeamId:null,comparisonSelection:[],comparisonResult:null,comparisonLoading:false,comparisonError:null,favorites:getFavorites(),alertsEnabled:getAlertSetting(),alertedEventKeys:getAlerted(),alertSnapshot:getAlertSnapshot(),matchToastedKeys:getMatchToasted(),matchToasts:[],alertError:null,preMatchLead:normalizePreMatchLead(getPreMatchLead()),clubTab:"malaga",clubStandings:{},watchQuery:"",watchSport:"all",watchTab:"video",iptvImportedChannels:[],iptvImportError:"",iptvRejectedCount:0,iptvTruncatedCount:0,iptvLoadingId:"",iptvLoadedName:"",playbackMode:readPlaybackMode(),videoUrl:"",radioUrl:"",radioDelaySeconds:readRadioDelay(),selectedRadioSource:null,showRadioPortal:false,playbackError:"",playerEventKey:"",playerMatchCheckedAt:null,playerMatchRefreshState:"idle"
};
const restoredRadioId=readLastRadioId();
state.selectedRadioSource=restoredRadioId?searchRadioSources("").find(source=>source.id===restoredRadioId)||null:null;

function eventLocalDay(event) {
  return getEventLocalDay(event);
}
function agendaFilters() {
  return {
    mode: state.agendaMode,
    sport: state.selectedSport,
    query: state.agendaQuery,
    status: state.agendaStatus
  };
}
function currentEvents() {
  const events = state.sportsResult?.events || [];
  return filterAgendaEvents(events, agendaFilters())
    .filter(event => eventLocalDay(event) === state.selectedDate);
}
function rangeEvents() {
  const end = addDays(state.selectedDate, 29);
  let events = filterAgendaEvents(state.sportsResult?.events || [], agendaFilters())
    .filter(event => {
      const day = eventLocalDay(event);
      return day && day >= state.selectedDate && day <= end;
    });
  if (state.onlyTeam) events = onlyMyTeam({ events, teamName: state.onlyTeamName }).events || events.filter(e => [e.home?.name, e.away?.name].some(n => n && normalizedName(n) === normalizedName(state.onlyTeamName)));
  if (state.stakesOnly) {
    const rows = state.statsStandings?.rows || [];
    events = rows.length ? filterMatchesWithStakes(events, rows) : events;
  }
  return events;
}
function allRangeCount() {
  const end = addDays(state.selectedDate, 29);
  return (state.sportsResult?.events || []).filter(event => {
    const day = eventLocalDay(event);
    return day && day >= state.selectedDate && day <= end;
  }).length;
}
function sourcesFailed() {
  const providers = state.sportsResult?.providers || [];
  return providers.length > 0 && providers.every(provider => provider.status === "error");
}
function agendaRangeMarkup() {
  if (state.loadingSports && !state.sportsResult) return resultsMarkup();
  if (state.sportsError && !state.sportsResult) return resultsMarkup();
  if (!state.sportsResult) return resultsMarkup();
  const events = rangeEvents();
  if (!events.length) {
    if (sourcesFailed()) {
      return '<div class="empty-state compact"><div class="empty-icon">⚠</div><h2>Las fuentes no han respondido</h2><p>No es que no haya partidos: ESPN y el resto de fuentes han fallado en esta consulta. Revisa la conexión y reintenta.</p><button class="secondary-button" type="button" data-retry-agenda>Reintentar</button></div>';
    }
    const total = allRangeCount();
    return `<div class="empty-state compact"><div class="empty-icon">◷</div><h2>Sin eventos con este filtro</h2><p>Las fuentes han respondido, pero no han devuelto eventos para este filtro en los próximos 30 días${total ? ` (hay ${total} eventos en total; prueba con «Todas» o quita la búsqueda)` : ""}. Esto no confirma que no haya competiciones.</p></div>`;
  }
  const groups = groupAgendaByDay(events);
  const shown = groups.slice(0, state.agendaDaysShown);
  const hiddenDays = groups.length - shown.length;
  const daysMarkup = shown.map(group => `
    <section class="agenda-day-group">
      <button class="agenda-day-heading" type="button" data-agenda-day="${escapeHtml(group.day)}">
        <strong>${escapeHtml(formatDate(group.day + "T12:00:00"))}</strong>
        <span>${group.total} ${group.total === 1 ? "evento" : "eventos"} · Ver día →</span>
      </button>
      ${group.competitions.map(competition => `
        <div class="agenda-competition-group">
          <h3 class="agenda-competition-heading">${escapeHtml(competition.name)}${isFeatured({ competition: competition.name }) ? ' <span class="featured-badge">Destacada</span>' : ""}</h3>
          ${competition.events.map(eventMarkup).join("")}
        </div>`).join("")}
    </section>`).join("");
  const more = hiddenDays > 0
    ? `<button class="secondary-button agenda-more-days" type="button" id="agenda-more-days">Ver más días (${hiddenDays} ${hiddenDays === 1 ? "día más" : "días más"})</button>`
    : "";
  return daysMarkup + more;
}
function eventAnalysisMarkup(event){
 const statistics=Array.isArray(event.statistics)?event.statistics:[];
 const stats=statistics.length
  ?'<section class="player-match-statistics event-analysis-block"><h3>Estadísticas disponibles</h3><div class="player-stat-head"><span>'+escapeHtml(event.home?.shortName||event.home?.name||"Local")+'</span><span>Dato</span><span>'+escapeHtml(event.away?.shortName||event.away?.name||"Visitante")+'</span></div>'+statistics.map(item=>'<div class="player-stat-row"><strong>'+escapeHtml(item.home??"–")+(item.unit||"")+'</strong><span>'+escapeHtml(item.label||"Estadística")+'</span><strong>'+escapeHtml(item.away??"–")+(item.unit||"")+'</strong></div>').join("")+'</section>'
  :'<section class="player-match-statistics player-match-statistics-empty event-analysis-block"><h3>Estadísticas</h3><p>La fuente no ha facilitado estadísticas para este encuentro.</p><small>No se estiman ni se generan valores.</small></section>';
 const incidentLabels={"goal":"Gol","yellow-card":"Amarilla","red-card":"Roja","substitution":"Sustitución","period":"Periodo","var":"VAR","other":"Incidencia"};
 const incidents=Array.isArray(event.incidents)?event.incidents:[];
 const timeline=incidents.length
  ?'<section class="player-match-timeline event-analysis-block"><h3>Incidencias</h3>'+incidents.map(item=>'<p><b>'+(item.minuteLabel?escapeHtml(item.minuteLabel)+"′":item.minute!==null?escapeHtml(item.minute)+"′":"—")+'</b> · '+escapeHtml(incidentLabels[item.type]||"Incidencia")+' · '+escapeHtml(item.player||item.team||"Detalle no disponible")+(item.detail&&item.player?' <small>('+escapeHtml(item.detail)+')</small>':"")+'</p>').join("")+'</section>'
  :(event.sport==="football"&&["live","finished"].includes(event.status)
    ?'<section class="player-match-timeline event-analysis-block"><h3>Goleadores</h3><p>La fuente no ha publicado los goleadores de este partido en los datos cargados; no se deducen del marcador.</p></section>'
    :'');
 const lineups=event.lineups;
 const lineupsMarkup=lineups
  ?'<section class="player-match-lineups event-analysis-block"><h3>Alineaciones disponibles</h3><div class="player-lineup-columns">'+["home","away"].map(side=>'<div><b>'+escapeHtml(event[side]?.name||side)+'</b><ul>'+(lineups[side]||[]).map(player=>'<li>'+escapeHtml(player.name)+(player.number!==null?' · #'+escapeHtml(player.number):"")+(player.position?' <small>('+escapeHtml(player.position)+')</small>':"")+'</li>').join("")+'</ul></div>').join("")+'</div></section>'
  :'';
 return '<div class="event-analysis">'+stats+timeline+lineupsMarkup+'</div>';
}
// Goleadores en la propia lista (0.7.0, mejora 7): solo si la fuente ya
// los trae en el payload. Sin goleadores publicados no se muestra línea
// alguna (el detalle expandido lo declara); nunca se deducen del marcador.
function scorersLineMarkup(event) {
  if (event.sport !== "football") return "";
  const scorers = scorersByTeam(event);
  if (!scorers.total) return "";
  const format = goal => `${goal.player ? escapeHtml(goal.player) : "Gol"}${goal.minuteLabel ? " " + escapeHtml(goal.minuteLabel) + "′" : ""}${goal.detail ? " (" + escapeHtml(goal.detail.toLowerCase()) + ")" : ""}`;
  const parts = [];
  if (scorers.home.length) parts.push(`<span>⚽ ${escapeHtml(event.home?.name || "Local")}: ${scorers.home.map(format).join(", ")}</span>`);
  if (scorers.away.length) parts.push(`<span>⚽ ${escapeHtml(event.away?.name || "Visitante")}: ${scorers.away.map(format).join(", ")}</span>`);
  if (scorers.unknown.length) parts.push(`<span>⚽ ${scorers.unknown.map(format).join(", ")}</span>`);
  return `<div class="event-scorers">${parts.join("")}</div>`;
}
function eventMarkup(event) {
  const isExpanded = state.expandedEvent === event.providerId + ":" + event.id;
  const hasTeams = event.home?.name && event.away?.name;
  const title = hasTeams
    ? `${escapeHtml(event.home.name)} <span class="versus">vs</span> ${escapeHtml(event.away.name)}`
    : escapeHtml(event.title);
  const score = event.score && (event.score.home !== null || event.score.away !== null)
    ? `<strong class="event-score">${escapeHtml(event.score.home ?? "–")} : ${escapeHtml(event.score.away ?? "–")}</strong>`
    : "";
  const detail = isExpanded ? `
    <div class="event-detail">
      <div><span>Deporte</span><strong>${escapeHtml(sportLabel(event.sport))}</strong></div>
      <div><span>Competición</span><strong>${escapeHtml(event.competition || "No disponible")}</strong></div>
      <div><span>País</span><strong>${escapeHtml(event.country || "No disponible")}</strong></div>
      <div><span>Lugar</span><strong>${escapeHtml(event.venue || "No disponible")}</strong></div>
      <div><span>Fuente</span><strong>${escapeHtml((event.providerIds||[event.providerId]).join(" + "))}</strong></div>
      <div><span>Última modificación del evento</span><strong>${event.updatedAt ? escapeHtml(formatDate(event.updatedAt,{time:true})) : "No indicada por la fuente"}</strong></div>
      ${event.sourceUrl ? `<a href="${escapeHtml(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">Consultar fuente del evento ↗</a>` : ""}
      ${officialLinksFor(event.competition).map(link => `<a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)} ↗</a>`).join("")}
    </div>
    ${watchOptionsMarkup(event)}
    ${eventShareMarkup(event)}
    ${eventAnalysisMarkup(event)}${liveStatsMarkup(event)}${radioForEventMarkup(event)}${eventExtrasMarkup(event)}` : "";
  return `
    <article class="event-card">
      <button class="event-toggle" type="button" data-event="${escapeHtml(event.providerId + ":" + event.id)}" aria-expanded="${isExpanded}">
        <div class="event-main">
          <div class="event-competition">${escapeHtml(event.competition || sportLabel(event.sport))}</div>
          <div class="event-teams">${title}</div>
          <div class="event-meta">${escapeHtml(event.startTime ? formatDate(event.startTime, {time:true}) : event.eventDate ? formatDate(event.eventDate + "T12:00:00") + " · Hora no disponible" : "Fecha pendiente")} · ${escapeHtml(statusLabel(event.status))}${eventMatchesFavorite(event) && ["scheduled","live"].includes(event.status) ? ` · <span class="countdown-chip">⏳ ${escapeHtml(countdownLabel(event))}</span>` : ""}</div>
          ${scorersLineMarkup(event)}
        </div>
        <div class="event-trailing">${score}<span class="expand-chevron">${isExpanded ? "−" : "+"}</span></div>
      </button>
      ${detail}
    </article>`;
}
const PROVIDER_LABELS = {
  espn: "ESPN",
  thesportsdb: "TheSportsDB",
  openf1: "OpenF1",
  jolpica: "Jolpica F1",
  openligadb: "OpenLigaDB"
};
function providerLabel(id) { return PROVIDER_LABELS[id] || id; }
function providerBannerMarkup() {
  const providers = state.sportsResult?.providers || [];
  if (!providers.length) return "";
  const failed = providers.filter(provider => provider.status === "error");
  const partial = providers.filter(provider => provider.status === "ok" && provider.coverage && !provider.coverage.complete);
  if (!failed.length && !partial.length) return "";
  const lines = [];
  for (const provider of failed) {
    lines.push(`<p><strong>${escapeHtml(providerLabel(provider.id))} no ha respondido.</strong> ${escapeHtml(provider.error || "La fuente ha fallado en esta consulta.")}</p>`);
  }
  for (const provider of partial) {
    const names = provider.coverage.failed?.length ? `: ${provider.coverage.failed.join(", ")}` : "";
    lines.push(`<p><strong>${escapeHtml(providerLabel(provider.id))} con cobertura parcial.</strong> No respondieron ${provider.coverage.failed?.length || 0} de ${provider.coverage.requested} competiciones${escapeHtml(names)}.</p>`);
  }
  return `<div class="provider-banner" role="alert">${lines.join("")}<button class="secondary-button" type="button" data-retry-agenda>Reintentar</button></div>`;
}
function providerStatusMarkup() {
  const providers = state.sportsResult?.providers || [];
  if (!providers.length) return "";
  const details = providers.map(provider => {
    const label = providerLabel(provider.id);
    const stateText = provider.status === "ok" ? "disponible"
      : provider.status === "loading" ? "consultando…" : "sin conexión";
    const count = provider.status === "ok" && typeof provider.eventCount === "number"
      ? ` · ${provider.eventCount} eventos` : "";
    const checked = provider.checkedAt
      ? ` · ${formatDate(provider.checkedAt, { time: true })}` : "";
    const note = provider.attribution?.limitation;
    return `<span class="provider-pill ${provider.status === "ok" ? "ok" : provider.status === "loading" ? "" : "error"}">${escapeHtml(label)} · ${stateText}${escapeHtml(count)}${escapeHtml(checked)}</span>`
      + (note ? `<small class="provider-note">${escapeHtml(provider.attribution?.name || label)}: ${escapeHtml(note)}</small>` : "");
  }).join("");
  return `<div class="provider-status">Fuentes consultadas: ${details}</div>`;
}
function resultsMarkup(limit = Infinity) {
  if (state.loadingSports && !state.sportsResult) return '<div class="empty-state compact"><div class="loader"></div><h2>Consultando la agenda…</h2><p>Estamos solicitando información a las fuentes deportivas.</p></div>';
  if (state.sportsError && !state.sportsResult) return `<div class="empty-state compact"><h2>No se pudo actualizar</h2><p>${escapeHtml(state.sportsError)}</p><button class="secondary-button" type="button" data-retry-agenda>Reintentar</button></div>`;
  if (!state.sportsResult) return '<p class="sports-hint">Todavía no se ha consultado ninguna fuente.</p>';
  const events = currentEvents();
  if (!events.length) {
    if (sourcesFailed()) return '<div class="empty-state compact"><div class="empty-icon">⚠</div><h2>Las fuentes no han respondido</h2><p>No es que no haya partidos: la consulta ha fallado. Reinténtalo.</p><button class="secondary-button" type="button" data-retry-agenda>Reintentar</button></div>';
    return '<div class="empty-state compact"><div class="empty-icon">◷</div><h2>Sin eventos con este filtro</h2><p>Las fuentes han respondido, pero no han devuelto eventos para este día y filtro. No significa necesariamente que no haya competiciones.</p></div>';
  }
  return events.slice(0, limit).map(eventMarkup).join("");
}
function homeHighlightsMarkup() {
  if (state.loadingSports && !state.sportsResult) return resultsMarkup(6);
  if (!state.sportsResult) return resultsMarkup(6);
  const highlights = homeHighlights(state.sportsResult.events || [], {
    today: state.selectedDate,
    isFavorite: eventMatchesFavorite,
    limit: 6
  });
  if (!highlights.length) return resultsMarkup(6);
  return highlights.map(eventMarkup).join("");
}

function saveLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* se declara en Más si no se guarda */ } }
function favoritesBlockMarkup() {
  const teams = state.favorites.filter(f => f.type === "team");
  if (!teams.length) return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TUS EQUIPOS</p><h2>Próximo partido de tus favoritos</h2></div></div><p class="sports-hint">Añade equipos desde Buscar y aquí verás su próximo partido con la cuenta atrás.</p></section>`;
  const rows = nextMatchPerFavorite(state.sportsResult?.events || [], state.favorites).map(({ favorite, event }) => {
    if (!event) return `<div class="favorite-row"><strong>${escapeHtml(favorite.name)}</strong><small>Sin próximo partido en la ventana cargada</small></div>`;
    const cal = teamCalendar(state.sportsResult?.events || [], favorite.name).filter(e => ["scheduled","live"].includes(e.status)).length;
    return `<div class="favorite-next"><strong>${escapeHtml(favorite.name)}</strong> <button class="secondary-button" type="button" data-season-calendar="${escapeHtml(favorite.name)}">📅 Calendario de temporada</button><span>${escapeHtml(event.home?.name || "")} vs ${escapeHtml(event.away?.name || "")}</span><small>${escapeHtml(event.competition || "")} · ${event.startTime ? escapeHtml(formatDate(event.startTime, {time:true})) : "Hora no disponible"} · ⏳ ${escapeHtml(countdownLabel(event))} · ${cal} partido(s) en la ventana cargada</small></div>`;
  }).join("");
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TUS EQUIPOS</p><h2>Próximo partido de tus favoritos</h2></div></div>${rows}${seasonCalendarMarkup()}<p class="agenda-disclaimer">Próximo partido según la ventana cargada (unos 30 días). «Calendario de temporada» pide a ESPN el calendario completo del equipo en su competición y declara la ventana real que devuelva.</p></section>`;
}
function seasonCalendarMarkup() {
  const cal = state.seasonCalendar;
  if (!cal) return "";
  if (cal.status === "loading") return `<p class="sports-hint">Consultando el calendario de temporada de ${escapeHtml(cal.team)}…</p>`;
  const rows = (cal.events || []).map(e => `<div class="favorite-row"><strong>${escapeHtml(e.home || "")} vs ${escapeHtml(e.away || "")}</strong><small>${e.date ? escapeHtml(formatDate(e.date, {time:true})) : "Fecha pendiente"}${e.homeScore !== null && e.awayScore !== null ? ` · ${e.homeScore}-${e.awayScore}` : ""} · ${escapeHtml(statusLabel(e.status))}</small></div>`).join("");
  return `<section class="event-analysis-block"><h3>Calendario de ${escapeHtml(cal.team)}${cal.identity?.competition ? " · " + escapeHtml(cal.identity.competition) : ""}</h3>
    <p class="sports-hint">${escapeHtml(cal.message || "")}</p>${rows}
    <button class="secondary-button" type="button" data-season-calendar-close>Cerrar calendario</button></section>`;
}
function liveStatsMarkup(event) {
  const key = event.providerId + ":" + event.id;
  const data = state.liveStatsByEvent[key];
  if (!["live","finished"].includes(event.status)) return "";
  if (!data) return `<section class="event-analysis-block"><h3>Estadísticas del partido</h3><button class="secondary-button" type="button" data-live-stats="${escapeHtml(key)}">📊 Consultar estadísticas ${event.status === "live" ? "en directo" : ""} (fuente)</button><p class="sports-hint">Solo donde la fuente las facilita (ESPN); si no las publica, se declara.</p></section>`;
  if (data.status === "loading") return `<section class="event-analysis-block"><h3>Estadísticas del partido</h3><p class="sports-hint">Consultando estadísticas en la fuente…</p></section>`;
  const rows = (data.rows || []).map(r => `<div class="player-stat-row"><strong>${escapeHtml(r.home)}</strong><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(r.away)}</strong></div>`).join("");
  return `<section class="event-analysis-block"><h3>Estadísticas del partido ${event.status === "live" ? "(en directo)" : ""}</h3>
    ${rows ? `<div class="player-stat-head"><span>${escapeHtml(event.home?.name || "Local")}</span><span>Dato</span><span>${escapeHtml(event.away?.name || "Visitante")}</span></div>${rows}` : ""}
    <p class="sports-hint">${escapeHtml(data.message || "")}</p>
    <button class="secondary-button" type="button" data-live-stats="${escapeHtml(key)}">↻ Actualizar estadísticas</button></section>`;
}
function radioForEventMarkup(event) {
  if (!event.home?.name || !event.away?.name) return "";
  const radio = radioForEvent(event, searchRadioSources(""));
  const links = list => list.map(s => `<a class="secondary-button" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">📻 ${escapeHtml(s.name)} ↗</a>`).join("");
  return `<section class="event-analysis-block"><h3>Radio deportiva legal</h3>
    ${radio.regional.length ? `<p class="sports-hint">Cercana a tus equipos:</p><div class="share-actions">${links(radio.regional)}</div>` : ""}
    <p class="sports-hint">Nacional:</p><div class="share-actions">${links(radio.national)}</div>
    <p class="sports-hint">${escapeHtml(radio.note)}</p></section>`;
}
function derbyMarkup() {
  const derby = derbyMatch(allEvents(), state.favorites);
  if (!derby) return "";
  const e = derby.event;
  return `<section class="section-block derby-block"><div class="section-heading"><div><p class="eyebrow">🔥 MODO DERBI</p><h2>${escapeHtml(e.home.name)} vs ${escapeHtml(e.away.name)}</h2></div><span class="section-note">${derby.live ? "EN DIRECTO" : "DERBI"}</span></div>
    <p class="sports-hint">Juegan dos de tus favoritos${e.competition ? " en " + escapeHtml(e.competition) : ""}.</p>
    <p class="next-countdown">${derby.live ? "🔴 En juego ahora" : "⏳ " + escapeHtml(countdownLabel(e))}${e.startTime ? " · " + escapeHtml(formatDate(e.startTime, {time:true})) : ""}</p>
    ${eventMarkup(e)}</section>`;
}
function transferAlertsMarkup() {
  const alerts = transferAlerts(state.news?.items || [], state.favorites, state.transferSeen);
  if (!alerts.length) return "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">MERCADO</p><h2>Alertas de fichajes de tus equipos</h2></div><span class="section-note">${alerts.length}</span></div>
    ${alerts.slice(0, 6).map(a => `<article class="news-item"><a href="${escapeHtml(a.item.url)}" target="_blank" rel="noopener noreferrer"><strong>🔁 ${escapeHtml(a.team)}: ${escapeHtml(a.item.title)}</strong><small>${escapeHtml(a.item.source || "")}</small></a></article>`).join("")}
    <div class="share-actions"><button class="secondary-button" type="button" data-transfer-seen>Marcar como vistas</button></div>
    <p class="agenda-disclaimer">Titulares del robot de noticias (RSS de Marca, AS, Mundo Deportivo, Diario Sur y Málaga Hoy) que mencionan mercado y a tu equipo; son titulares de prensa, no fichajes confirmados por el club.</p></section>`;
}
function favoritePlayersMarkup() {
  const digest = favoritePlayerDigest(state.favorites, allEvents(), state.news?.items || []);
  if (!digest.length) return "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TUS JUGADORES</p><h2>Jugadores favoritos</h2></div></div>
    ${digest.map(d => `<div class="favorite-next"><strong>★ ${escapeHtml(d.player.name)}</strong>
      ${d.upcoming.map(e => `<span>${escapeHtml(e.home?.name || e.title)} vs ${escapeHtml(e.away?.name || "")} · ${e.startTime ? escapeHtml(formatDate(e.startTime, {time:true})) : "Hora pendiente"}</span>`).join("")}
      ${d.news.map(item => `<small>📰 <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a> (${escapeHtml(item.source || "")})</small>`).join("")}
      ${d.note ? `<small>${escapeHtml(d.note)}</small>` : ""}</div>`).join("")}</section>`;
}
function byChannelMarkup() {
  const groups = upcomingByChannel(allEvents(), e => getWatchOptions(e), { days: 7 });
  if (!groups.length) return "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">PRÓXIMOS 7 DÍAS</p><h2>Partidos por canal</h2></div></div>
    ${groups.slice(0, 8).map(g => `<h3 class="channel-heading">📺 ${escapeHtml(g.channel)} <small>(${escapeHtml(g.access)})</small></h3>${g.events.slice(0, 4).map(e => `<div class="favorite-row"><strong>${escapeHtml(e.home?.name || e.title)} vs ${escapeHtml(e.away?.name || "")}</strong><small>${escapeHtml(e.competition || "")} · ${escapeHtml(formatDate(e.startTime, {time:true}))}</small></div>`).join("")}`).join("")}
    <p class="agenda-disclaimer">Canal según «Dónde verlo» legal en España; «comprobar» significa que depende del partido/paquete y hay que confirmarlo en la plataforma. No se promete ningún canal.</p></section>`;
}
function weekendMarkup() {
  const weekend = weekendAgendaText(allEvents(), { favorites: state.favorites });
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">FIN DE SEMANA</p><h2>Agenda del finde</h2></div><span class="section-note">${weekend.count}</span></div>
    <p class="sports-hint">${weekend.count ? weekend.count + " partido(s) de tus favoritos el sábado y el domingo." : "Sin partidos de tus favoritos este fin de semana en la ventana cargada."}</p>
    <div class="share-actions"><a class="primary-button" href="${escapeHtml(weekend.url)}" target="_blank" rel="noopener noreferrer">Compartir por WhatsApp ↗</a>
    <button class="secondary-button" type="button" data-speak-results>🔊 Escuchar resultados</button></div>
    ${state.speechMsg ? `<p class="sports-hint">${escapeHtml(state.speechMsg)}</p>` : ""}
    <p class="agenda-disclaimer">${escapeHtml(weekend.note)}</p></section>`;
}
function freeBlockMarkup() {
  const free = freeMatchesThisWeek(state.sportsResult?.events || [], e => getWatchOptions(e));
  const body = free.length ? free.slice(0, 5).map(eventMarkup).join("")
    : '<p class="sports-hint">Esta semana no consta ningún partido gratis <strong>confirmado</strong> en España según «Dónde verlo». El partido en abierto de LaLiga lo elige DAZN cada jornada y no se promete hasta confirmarlo.</p>';
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">EN ABIERTO</p><h2>Gratis confirmado esta semana</h2></div><span class="section-note">${free.length}</span></div>${body}</section>`;
}
function quizBlockMarkup() {
  const quiz = dailyQuiz(localDayISO());
  const answered = state.quizAnswer && state.quizAnswer.day === localDayISO() ? state.quizAnswer : null;
  const options = quiz.options.map((option, i) => {
    const mark = answered ? (i === quiz.answer ? " ✓" : (i === answered.choice ? " ✗" : "")) : "";
    return `<button class="secondary-button quiz-option" type="button" data-quiz="${i}" ${answered ? "disabled" : ""}>${escapeHtml(option)}${mark}</button>`;
  }).join("");
  const result = answered ? `<p class="sports-hint">${answered.choice === quiz.answer ? "¡Correcto!" : "No era esa."} ${escapeHtml(quiz.why)} Mañana, otra pregunta.</p>` : "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">QUIZ DIARIO</p><h2>Pregunta deportiva de hoy</h2></div></div><p class="quiz-question">${escapeHtml(quiz.q)}</p><div class="quiz-options">${options}</div>${result}</section>`;
}
function eventExtrasMarkup(event) {
  const key = event.providerId + ":" + event.id;
  const h2h = headToHead(state.sportsResult?.events || [], event);
  const h2hMarkup = h2h.length
    ? `<section class="event-analysis-block"><h3>Enfrentamientos previos (ventana cargada)</h3>${h2h.slice(0,5).map(e => `<p>${escapeHtml(e.home.name)} ${escapeHtml(e.score.home)}-${escapeHtml(e.score.away)} ${escapeHtml(e.away.name)} <small>· ${escapeHtml(e.competition || "")}${e.startTime ? " · " + escapeHtml(formatDate(e.startTime)) : ""}</small></p>`).join("")}</section>`
    : '<section class="event-analysis-block"><h3>Enfrentamientos previos</h3><p class="sports-hint">Sin enfrentamientos finalizados entre ambos en la ventana cargada; no se inventa historial.</p></section>';
  const venueMarkup = `<section class="event-analysis-block"><h3>Estadio</h3><p>${event.venue ? escapeHtml(event.venue) : "La fuente no facilita el estadio de este partido."}${event.country ? " · " + escapeHtml(event.country) : ""}</p></section>`;
  const prediction = state.porra[key];
  const settled = settlePrediction(prediction, event);
  const porraResult = prediction ? `<p class="sports-hint">Tu porra: ${prediction.home}-${prediction.away} · ${settled.state === "pendiente" ? "pendiente del resultado final" : settled.state === "exacto" ? "¡resultado exacto! +3 puntos" : settled.state === "signo" ? "acertaste el signo +1 punto" : "sin acierto"}</p>` : "";
  const porraForm = event.home?.name && event.away?.name && event.status !== "finished"
    ? `<form class="porra-form" data-porra-form="${escapeHtml(key)}"><label>${escapeHtml(event.home.name)} <input name="home" type="number" min="0" max="99" inputmode="numeric" required value="${prediction ? prediction.home : ""}"></label><label>${escapeHtml(event.away.name)} <input name="away" type="number" min="0" max="99" inputmode="numeric" required value="${prediction ? prediction.away : ""}"></label><button class="secondary-button" type="submit">Guardar porra</button></form>`
    : "";
  const favComp = event.competition ? `<button class="secondary-button" type="button" data-fav-competition="${escapeHtml(event.competition)}">${state.favCompetitions.some(n => normalizedName(n) === normalizedName(event.competition)) ? "★ Competición favorita" : "☆ Seguir competición"}</button>` : "";
  const stadium = `<button class="secondary-button" type="button" data-stadium="${escapeHtml(key)}">🏟 Modo estadio</button>`;
  const secondScreen = `<button class="secondary-button" type="button" data-second-screen="${escapeHtml(key)}">📺 Segunda pantalla</button>`;
  return `<div class="event-extras">${h2hMarkup}${venueMarkup}<section class="event-analysis-block"><h3>Tu porra</h3>${porraResult}${porraForm}<div class="share-actions">${favComp}${stadium}${secondScreen}</div></section></div>` + eventInsightsMarkup(event);
}
function stadiumOverlayMarkup() {
  if (!state.stadiumEventKey) return "";
  const event = findEventByKey(state.stadiumEventKey);
  if (!event) return "";
  const score = event.score && (event.score.home !== null || event.score.away !== null)
    ? `${escapeHtml(event.score.home ?? "–")} - ${escapeHtml(event.score.away ?? "–")}` : "– : –";
  return `<div class="stadium-overlay" role="dialog" aria-label="Modo estadio"><button class="secondary-button stadium-close" type="button" data-stadium-close>✕ Salir</button><p class="stadium-competition">${escapeHtml(event.competition || "")} · ${escapeHtml(statusLabel(event.status))}</p><div class="stadium-teams"><span>${escapeHtml(event.home?.name || event.title)}</span><strong class="stadium-score">${score}</strong><span>${escapeHtml(event.away?.name || "")}</span></div><p class="stadium-meta">${event.startTime ? escapeHtml(formatDate(event.startTime, {time:true})) : "Hora no disponible"}${event.venue ? " · " + escapeHtml(event.venue) : ""}</p><p class="sports-hint">Marcador según la fuente cargada; actualiza la agenda para refrescarlo.</p></div>`;
}
function sportsPanelMarkup() {
  return `
    <section class="section-block sports-panel" aria-labelledby="sports-panel-title">
      <div class="section-heading">
        <div><p class="eyebrow">DATOS DEPORTIVOS</p><h2 id="sports-panel-title">Destacados</h2></div>
        <button class="refresh-button" id="refresh-sports" type="button" ${state.loadingSports ? "disabled" : ""}>${state.loadingSports ? "…" : "Actualizar ↻"}</button>
      </div>
      <div class="date-strip">
        <button class="date-arrow" id="home-prev" aria-label="Día anterior">‹</button>
        <div><strong>${escapeHtml(formatDate(state.selectedDate + "T12:00:00"))}</strong><small>${state.selectedDate === today ? "HOY" : state.selectedDate}</small></div>
        <button class="date-arrow" id="home-next" aria-label="Día siguiente">›</button>
      </div>
      ${providerBannerMarkup()}
      <div class="sports-results">${homeHighlightsMarkup()}</div>
      ${providerStatusMarkup()}
      <button class="text-link" type="button" data-go="agenda">Abrir agenda completa →</button>
      <div class="provider-attributions">
        <a href="https://site.api.espn.com/" target="_blank" rel="noopener noreferrer">ESPN · marcador público no oficial</a>
        <a href="https://www.thesportsdb.com/" target="_blank" rel="noopener noreferrer">TheSportsDB</a>
        <a href="https://api.jolpi.ca/" target="_blank" rel="noopener noreferrer">Jolpica F1</a>
        <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">OpenF1</a>
      </div>
    </section>`;
}
function newsSectionMarkup() {
  let body;
  if (state.newsLoading && !state.news) {
    body = '<p class="sports-hint">Cargando titulares…</p>';
  } else if (state.newsError) {
    body = `<div class="empty-state compact"><h2>Noticias no disponibles</h2><p>${escapeHtml(state.newsError)}</p><button class="secondary-button" type="button" id="retry-news">Reintentar</button></div>`;
  } else if (!state.news || !state.news.items.length) {
    body = '<div class="empty-state compact"><h2>Todavía sin titulares</h2><p>El robot de noticias aún no ha publicado titulares. En cuanto lo haga, aparecerán aquí con su medio y enlace.</p></div>';
  } else {
    const grouped = groupNews(state.news.items);
    const itemMarkup = item => `
      <article class="news-item${item.malagaCf ? " news-malaga" : ""}">
        <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
          <strong>${item.malagaCf ? "💙🤍 " : ""}${escapeHtml(item.title)}</strong>
          <small>${escapeHtml(item.source)}${item.publishedAt ? " · " + escapeHtml(formatDate(item.publishedAt, { time: true })) : ""}</small>
        </a>
        <button class="secondary-button save-news" type="button" data-save-news="${escapeHtml(item.url)}" data-save-news-title="${escapeHtml(item.title)}">${hasSavedItem(state.savedItems, { type: "noticia", url: item.url, title: item.title }) ? "★ Guardada" : "☆ Guardar"}</button>
      </article>`;
    const tabs = NEWS_SPORTS.map(sport =>
      `<button class="agenda-tab ${state.newsTab === sport ? "active" : ""}" type="button" data-news-tab="${sport}">${escapeHtml(NEWS_SPORT_LABELS[sport])} (${grouped.porDeporte[sport].length})</button>`).join("");
    const malaga = grouped.destacadosMalaga.length
      ? `<div class="news-malaga-block"><h3>💙🤍 Málaga CF</h3>${grouped.destacadosMalaga.slice(0, 5).map(itemMarkup).join("")}</div>` : "";
    let list = grouped.porDeporte[state.newsTab] || [];
    const allItems = state.news.items;
    if (state.newsFilter === "equipo") list = filterNewsForTeam(allItems, state.onlyTeamName);
    else if (state.newsFilter === "fichajes") list = filterTransferNews(allItems, state.onlyTeamName);
    else if (state.newsFilter === "unicaja") list = filterUnicajaNews(allItems);
    else if (state.onlyTeam) list = filterNewsForTeam(list, state.onlyTeamName);
    const unicajaNews = filterUnicajaNews(allItems);
    const unicajaBlock = unicajaNews.length && state.newsFilter !== "unicaja"
      ? `<div class="news-malaga-block"><h3>💚 Unicaja</h3>${unicajaNews.slice(0, 3).map(itemMarkup).join("")}</div>` : "";
    const filterTabs = [["todas", "Todas"], ["equipo", "Mi equipo"], ["fichajes", "Fichajes"], ["unicaja", "Unicaja"]]
      .map(([id, label]) => `<button class="agenda-tab ${state.newsFilter === id ? "active" : ""}" type="button" data-news-filter="${id}">${label}</button>`).join("");
    body = `${malaga}${unicajaBlock}<div class="agenda-tabs news-tabs" role="tablist" aria-label="Noticias por deporte">${tabs}</div>`
      + `<div class="agenda-tabs news-tabs" aria-label="Filtro de noticias">${filterTabs}<button class="agenda-tab ${state.readingMode ? "active" : ""}" type="button" id="reading-toggle">📖 Lectura ${state.readingMode ? "ON" : "OFF"}</button></div>`
      + (list.length ? list.slice(0, 12).map(itemMarkup).join("")
        : `<p class="sports-hint">Sin titulares con este filtro en la última actualización. La clasificación es automática; no se inventan noticias.</p>`);
  }
  const errors = state.news?.sourceErrors?.length
    ? `<p class="sports-hint">Fuentes que no respondieron en la última actualización: ${escapeHtml(state.news.sourceErrors.join(", "))}.</p>` : "";
  const updated = state.news?.generatedAt
    ? `<span class="section-note">ACTUALIZADO ${escapeHtml(formatDate(state.news.generatedAt, { time: true }))}</span>` : "";
  return `
    <section class="section-block news-section${state.readingMode ? " reading-mode" : ""}" aria-labelledby="news-title">
      <div class="section-heading">
        <div><p class="eyebrow">PRENSA DEPORTIVA</p><h2 id="news-title">Titulares</h2></div>
        ${updated}
      </div>
      ${body}
      ${errors}
      <p class="agenda-disclaimer">Titulares de Marca, AS, Mundo Deportivo, Diario Sur y Málaga Hoy vía sus RSS públicos. Mi TV solo muestra el titular y enlaza al medio.</p>
    </section>`;
}
function eventShareMarkup(event) {
  const key = event.providerId + ":" + event.id;
  const editor = state.shareEventKey === key ? `
    <div class="share-editor">
      <label for="share-text">Texto para WhatsApp (revísalo y edítalo antes de enviar)
        <textarea id="share-text" rows="7">${escapeHtml(state.shareText)}</textarea>
      </label>
      <div class="share-actions">
        <a class="secondary-button" id="share-whatsapp-send" href="${escapeHtml(buildWhatsAppUrl(state.shareText || " "))}" target="_blank" rel="noopener noreferrer">Enviar por WhatsApp ↗</a>
        <button class="secondary-button" type="button" data-share-cancel>Cancelar</button>
      </div>
    </div>` : "";
  return `<div class="event-share">
    <button class="secondary-button" type="button" data-ics="${escapeHtml(key)}" ${event.startTime ? "" : "disabled"}>📅 Añadir a Apple Calendar</button>
    <button class="secondary-button" type="button" data-whatsapp="${escapeHtml(key)}">Compartir por WhatsApp</button>
    ${event.startTime ? '<small>Se genera un archivo .ics con aviso 30 min antes; una app web no puede escribir directamente en Calendario, iOS te pedirá confirmarlo.</small>' : "<small>Sin hora confirmada por la fuente no se puede crear el evento de calendario.</small>"}
    ${state.shareError && state.shareEventKey === key ? `<p class="sports-error">${escapeHtml(state.shareError)}</p>` : ""}
    ${editor}
  </div>`;
}
function findEventByKey(key) {
  return (state.sportsResult?.events || []).find(event => event.providerId + ":" + event.id === key) || null;
}
function agendaTabsMarkup() {
  const tabs = [["proximos", "Próximos"], ["hoy", "Hoy"], ["ayer", "Ayer y resultados"], ["clasificaciones", "Clasificaciones"]];
  return `<div class="agenda-tabs" role="tablist" aria-label="Vistas de la agenda">${tabs.map(([id, label]) =>
    `<button class="agenda-tab ${state.agendaTab === id ? "active" : ""}" type="button" role="tab" aria-selected="${state.agendaTab === id}" data-agenda-tab="${id}">${label}</button>`).join("")}</div>`;
}
function todayMarkup() {
  const events = state.sportsResult?.events || [];
  const todayEvents = eventsForDay(events, localDayISO());
  let shown = todayEvents;
  let freeNote = "";
  if (state.todayFreeOnly) {
    const result = filterFreeInSpain(todayEvents, event => getWatchOptions(event));
    shown = result.events;
    freeNote = `<p class="sports-hint">Solo gratis <strong>confirmado</strong> en España: ${shown.length} de ${result.totalCount}. Hay ${result.checkExcludedCount} evento(s) que podrían ser gratis pero están «a comprobar» y no se prometen como gratuitos.</p>`;
  }
  const body = shown.length
    ? shown.map(eventMarkup).join("")
    : `<div class="empty-state compact"><h2>${state.todayFreeOnly ? "Sin gratis confirmado hoy" : "Sin eventos hoy en las fuentes"}</h2><p>${state.todayFreeOnly ? "Ningún evento de hoy tiene una opción gratuita confirmada en España según los datos de «Dónde verlo»." : "Las fuentes no han devuelto eventos para hoy. No significa que no haya partidos."}</p></div>`;
  return `<section class="section-block agenda-list">
    <div class="section-heading"><h2>Hoy, por hora</h2><span class="section-note">${shown.length} EVENTOS</span></div>
    <label class="free-filter"><input type="checkbox" id="today-free-only" ${state.todayFreeOnly ? "checked" : ""}> Solo gratis en España (confirmado)</label>
    ${freeNote}
    <div class="sports-results">${body}</div>
    ${providerStatusMarkup()}
  </section>`;
}
function leadersTableMarkup(title, rows, emptyMessage) {
  if (!rows?.length) return `<div class="leaders-block"><h3>${escapeHtml(title)}</h3><p class="sports-hint">${escapeHtml(emptyMessage)}</p></div>`;
  return `<div class="leaders-block"><h3>${escapeHtml(title)}</h3><ol class="leaders-list">${rows.slice(0, 10).map(row =>
    `<li><span class="leaders-pos">${escapeHtml(row.position ?? "")}</span><span class="leaders-player">${escapeHtml(row.player)}<small>${escapeHtml(row.team || "")}</small></span><strong>${escapeHtml(row.value)}</strong></li>`).join("")}</ol></div>`;
}
function statsMarkup() {
  const options = ESPN_STATS_COMPETITIONS.map(item =>
    `<option value="${escapeHtml(item.code)}" ${state.statsCompetition === item.code ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")
    + RFEF_STATS_ENTRIES.map(item => `<option value="rfef:${escapeHtml(item.id)}" ${state.statsCompetition === "rfef:" + item.id ? "selected" : ""}>${escapeHtml(item.name)} (top 5)</option>`).join("");
  let body = "";
  if (state.statsLoading) {
    body = '<div class="empty-state compact"><div class="loader"></div><h2>Consultando clasificación…</h2></div>';
  } else if (state.statsStandings || state.statsLeaders) {
    const standings = state.statsStandings;
    const leaders = state.statsLeaders;
    const table = standings?.status === "ok" && standings.rows?.length
      ? `<div class="competition-table-wrap"><table class="competition-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead><tbody>${standings.rows.map(row => { const zone = standingsZone(row, { competition: standings.competition || state.statsCompetition, totalTeams: standings.rows.length }); return `<tr class="${zone?.zone ? "zone-" + escapeHtml(zone.color || zone.zone) : ""}"><td>${escapeHtml(row.position ?? "–")}</td><td>${escapeHtml(row.team?.name || row.team || "")}${zone?.label ? ` <small class="zone-note">${escapeHtml(zone.label)}</small>` : ""}</td><td>${escapeHtml(row.played ?? "–")}</td><td>${escapeHtml(row.won ?? "–")}</td><td>${escapeHtml(row.drawn ?? "–")}</td><td>${escapeHtml(row.lost ?? "–")}</td><td>${escapeHtml(row.gf ?? "–")}</td><td>${escapeHtml(row.ga ?? "–")}</td><td>${escapeHtml(row.gd ?? "–")}</td><td><strong>${escapeHtml(row.points ?? "–")}</strong></td></tr>`; }).join("")}</tbody></table></div>
        ${(() => { const legend = standingsZoneLegend(standings.competition || state.statsCompetition, standings.rows.length); return legend.length ? `<p class="sports-hint zone-legend">${legend.map(z => `<span class="zone-chip zone-${escapeHtml(z.color || z.zone)}">${escapeHtml(z.label)}</span>`).join(" ")} Zonas orientativas según la competición; manda la zona de la fuente si la trae.</p>` : ""; })()}`
      : `<p class="sports-hint">${escapeHtml(standings?.message || "La fuente no ha devuelto clasificación para esta competición.")}</p>`;
    const teamNames = [...new Set([...(leaders?.goals || []), ...(leaders?.assists || [])].map(r => r.team).filter(Boolean))].sort();
    const teamLeaders = state.leadersTeam ? leadersForTeam(leaders, state.leadersTeam) : null;
    const compareRows = standings?.rows || [];
    const compareNames = compareRows.map(r => r.team?.name || r.team).filter(Boolean);
    const comparison = state.compareA && state.compareB && state.compareA !== state.compareB
      ? compareTeams(state.compareA, state.compareB, { standingsRows: compareRows, events: allEvents(), competition: standings?.competition || state.statsCompetition }) : null;
    const seasonA = state.compareA ? teamSeasonStats(compareRows.find(r => (r.team?.name || r.team) === state.compareA)) : null;
    body = `${table}
      ${(() => { const live = allEvents().filter(e => e.status === "live" && e.competition && standings?.competition?.name && normalizedName(e.competition) === normalizedName(standings.competition.name)); if (!live.length || standings?.status !== "ok") return ""; const prov = provisionalStandings(standings.rows, live); if (!prov.applied) return ""; return `<section class="event-analysis-block"><h3>Clasificación provisional (calculada, en vivo)</h3><div class="competition-table-wrap"><table class="competition-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>DG</th><th>Pts</th></tr></thead><tbody>${prov.rows.map(r => `<tr><td>${r.provisionalPosition}</td><td>${escapeHtml(r.name)}${r.live ? " 🔴" : ""}</td><td>${r.played}</td><td>${r.gd}</td><td><strong>${r.points}</strong></td></tr>`).join("")}</tbody></table></div><p class="sports-hint">${escapeHtml(prov.note)}</p></section>`; })()}
      ${String(state.statsCompetition).startsWith("rfef:") ? `<p class="sports-hint">${escapeHtml(RFEF_COVERAGE_NOTICE)} ${RFEF_OFFICIAL_LINKS.map(l => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)} ↗</a>`).join(" · ")}</p>` : ""}
      <label class="filter-label">Goleadores/asistentes de un equipo<select id="leaders-team"><option value="">Todos los equipos</option>${teamNames.map(n => `<option value="${escapeHtml(n)}" ${state.leadersTeam === n ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}</select></label>
      ${teamLeaders ? `<p class="sports-hint">${escapeHtml(state.leadersTeam)}: ${(teamLeaders.goals || []).length} goleador(es) y ${(teamLeaders.assists || []).length} asistente(s) en las tablas de la fuente${(teamLeaders.goals || []).length ? " · " + teamLeaders.goals.slice(0, 3).map(r => `${escapeHtml(r.player)} (${escapeHtml(r.value)})`).join(", ") : ""}.</p>` : ""}
      <div class="compare-grid">
        <label class="filter-label">Comparar equipo A<select id="compare-a"><option value="">Elige equipo</option>${compareNames.map(n => `<option value="${escapeHtml(n)}" ${state.compareA === n ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}</select></label>
        <label class="filter-label">Comparar equipo B<select id="compare-b"><option value="">Elige equipo</option>${compareNames.map(n => `<option value="${escapeHtml(n)}" ${state.compareB === n ? "selected" : ""}>${escapeHtml(n)}</option>`).join("")}</select></label>
      </div>
      ${comparison ? `<div class="competition-table-wrap"><table class="competition-table"><thead><tr><th>Dato</th><th>${escapeHtml(state.compareA)}</th><th>${escapeHtml(state.compareB)}</th></tr></thead><tbody>${(comparison.rows || comparison).map(r => `<tr><td>${escapeHtml(r.label)}</td><td>${r.better === "a" ? "<strong>" : ""}${escapeHtml(r.a ?? "–")}${r.better === "a" ? "</strong>" : ""}</td><td>${r.better === "b" ? "<strong>" : ""}${escapeHtml(r.b ?? "–")}${r.better === "b" ? "</strong>" : ""}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${state.compareA && state.compareB && state.compareA !== state.compareB ? (() => { const cmp = compareFormAndH2H(allEvents(), state.compareA, state.compareB); return `<section class="event-analysis-block"><h3>Forma y enfrentamientos</h3><p>${escapeHtml(cmp.a.name)}: ${escapeHtml(cmp.a.form || "sin resultados en ventana")} · ${escapeHtml(cmp.b.name)}: ${escapeHtml(cmp.b.form || "sin resultados en ventana")}</p><p class="sports-hint">Enfrentamientos en ventana: ${cmp.summary.played} jugado(s) · ${cmp.summary.winsA} victoria(s) de ${escapeHtml(cmp.a.name)}, ${cmp.summary.draws} empate(s), ${cmp.summary.winsB} de ${escapeHtml(cmp.b.name)}. ${escapeHtml(cmp.note)}</p>${cmp.h2h.slice(0, 4).map(e => `<div class="favorite-row"><strong>${escapeHtml(e.home?.name || "")} ${e.score ? e.score.home + "-" + e.score.away : "vs"} ${escapeHtml(e.away?.name || "")}</strong><small>${e.startTime ? escapeHtml(formatDate(e.startTime, {time:true})) : ""} · ${escapeHtml(statusLabel(e.status))}</small></div>`).join("")}</section>`; })() : ""}
      ${seasonA ? `<p class="sports-hint">Temporada de ${escapeHtml(state.compareA)}: ${seasonA.played} PJ · ${seasonA.points} pts · ${seasonA.pointsPerMatch ?? "–"} pts/partido · ${seasonA.winPercent ?? "–"}% victorias (desde la clasificación de la fuente).</p>` : ""}
      <div class="leaders-grid">
        ${leadersTableMarkup("⚽ Goleadores", leaders?.goals, leaders?.message || "La fuente no publica goleadores para esta competición.")}
        ${leadersTableMarkup("🎯 Asistencias", leaders?.assists, leaders?.message || "La fuente no publica asistencias para esta competición.")}
        ${leadersTableMarkup("🧤 Porterías a cero", leaders?.cleanSheets, "ESPN no publica porterías a cero en esta competición (verificado); no se deducen del marcador.")}
      </div>
      <p class="agenda-disclaimer">Clasificación y líderes de ESPN (marcador público no oficial), verificados el 19-12-2026. La ACB no está en ESPN: su clasificación no se muestra aquí para no inventarla. Una tabla vacía significa que la fuente no ha devuelto datos.</p>`;
  } else {
    body = '<p class="sports-hint">Elige una competición para ver su clasificación y sus goleadores.</p>';
  }
  return `<section class="section-block agenda-list">
    <div class="section-heading"><h2>Clasificaciones y goleadores</h2></div>
    <label class="filter-label">Competición<select id="stats-competition">${options}</select></label>
    ${body}
  </section>`;
}
async function loadStats() {
  const code = state.statsCompetition;
  state.statsLoading = true;
  render();
  if (String(code).startsWith("rfef:")) {
    const entry = RFEF_STATS_ENTRIES.find(item => "rfef:" + item.id === code);
    try {
      const details = await searchService.competition({ id: entry.id, season: "2026-2027" });
      if (state.statsCompetition !== code) return;
      const rows = (details?.standings || []).map(row => ({ ...row, team: { name: row.team }, gf: row.goalsFor, ga: row.goalsAgainst, gd: row.goalDifference }));
      state.statsStandings = rows.length
        ? { status: "ok", competition: entry.name, rows: rows.slice(0, 5) }
        : { status: "empty", competition: entry.name, rows: [], message: "TheSportsDB no ha devuelto la clasificación de " + entry.name + " ahora. " + RFEF_COVERAGE_NOTICE };
    } catch (error) {
      state.statsStandings = { status: "error", competition: entry.name, rows: [], message: "No se pudo consultar TheSportsDB para " + entry.name + ". " + RFEF_COVERAGE_NOTICE };
    }
    if (state.statsCompetition !== code) return; // cambió mientras cargaba
    state.statsLeaders = { goals: [], assists: [], cleanSheets: [], message: "La fuente no publica goleadores ni asistencias de Primera Federación; no se inventan." };
    state.statsLoading = false;
    render();
    return;
  }
  let standings, leaders;
  try {
    [standings, leaders] = await Promise.all([fetchEspnStandings(code), fetchEspnLeaders(code)]);
  } catch (error) {
    if (state.statsCompetition !== code) return;
    state.statsStandings = { status: "error", rows: [], message: "No se pudo consultar la clasificación. Comprueba la conexión e inténtalo de nuevo." };
    state.statsLeaders = { goals: [], assists: [], cleanSheets: [], message: "No se pudieron consultar los goleadores." };
    state.statsLoading = false;
    render();
    return;
  }
  if (state.statsCompetition !== code) return;
  state.statsStandings = standings;
  state.statsLeaders = leaders;
  state.statsLoading = false;
  render();
}
function agendaView() {
  const competitions = competitionsPresent(state.sportsResult?.events || []);
  const modeOptions = [
    `<option value="featured" ${state.agendaMode === "featured" ? "selected" : ""}>⭐ Destacadas</option>`,
    `<option value="all" ${state.agendaMode === "all" ? "selected" : ""}>Todas las competiciones</option>`,
    ...competitions.map(name =>
      `<option value="${escapeHtml(name)}" ${state.agendaMode === name ? "selected" : ""}>${escapeHtml(name)}</option>`)
  ].join("");
  const filtered = rangeEvents().length;
  const total = allRangeCount();
  const header = `
    <section class="welcome-row"><div><p class="eyebrow">TU CALENDARIO DEPORTIVO</p><h1>Agenda</h1></div><span class="section-note">MI TV</span></section>
    ${agendaTabsMarkup()}`;
  if (state.agendaTab === "hoy") return header + providerBannerMarkup() + todayMarkup();
  if (state.agendaTab === "ayer") return header + providerBannerMarkup() + safeYesterdayMarkup({
    events: state.sportsResult?.events || [],
    collapsedIds: state.collapsedYesterday,
    eventMarkup,
    escapeHtml,
    providerMarkup: providerStatusMarkup()
  });
  if (state.agendaTab === "clasificaciones") return header + statsMarkup();
  const rfefNotice = (state.sportsResult?.events || []).some(e => isPrimeraFederacionCompetition(e.competition))
    ? `<section class="section-block"><p class="sports-hint">⚽ ${escapeHtml(RFEF_COVERAGE_NOTICE)} ${RFEF_OFFICIAL_LINKS.map(l => `<a href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)} ↗</a>`).join(" · ")}</p></section>` : "";
  return `
    ${header}
    ${rfefNotice}
    <section class="agenda-toolbar">
      <div class="date-navigation">
        <button class="date-arrow" id="agenda-prev" aria-label="Día anterior">‹</button>
        <label class="date-picker-label">Selecciona el día<input id="agenda-date" type="date" value="${escapeHtml(state.selectedDate)}"></label>
        <button class="date-arrow" id="agenda-next" aria-label="Día siguiente">›</button>
      </div>
      <button class="today-button" id="agenda-today" type="button">Hoy</button>
      <label class="free-filter"><input type="checkbox" id="stakes-only" ${state.stakesOnly ? "checked" : ""}> Solo partidos con algo en juego (orientativo; usa la clasificación cargada en Clasificaciones)</label>
      ${state.onlyTeam ? `<p class="sports-hint">Modo «solo mi equipo» activo: ${escapeHtml(state.onlyTeamName)}. Se desactiva en Más.</p>` : ""}
      <label class="filter-label">Competición
        <select id="agenda-mode">${modeOptions}</select>
      </label>
      <label class="filter-label">Deporte
        <select id="sport-filter">
          <option value="all" ${state.selectedSport === "all" ? "selected" : ""}>Todos los deportes</option>
          <option value="football" ${state.selectedSport === "football" ? "selected" : ""}>Fútbol</option>
          <option value="basketball" ${state.selectedSport === "basketball" ? "selected" : ""}>Baloncesto</option>
          <option value="tennis" ${state.selectedSport === "tennis" ? "selected" : ""}>Tenis</option>
          <option value="formula1" ${state.selectedSport === "formula1" ? "selected" : ""}>Fórmula 1</option>
          <option value="motogp" ${state.selectedSport === "motogp" ? "selected" : ""}>MotoGP</option>
          <option value="cycling" ${state.selectedSport === "cycling" ? "selected" : ""}>Ciclismo</option>
          <option value="golf" ${state.selectedSport === "golf" ? "selected" : ""}>Golf</option>
          <option value="american-football" ${state.selectedSport === "american-football" ? "selected" : ""}>Fútbol americano</option>
          <option value="baseball" ${state.selectedSport === "baseball" ? "selected" : ""}>Béisbol</option>
          <option value="hockey" ${state.selectedSport === "hockey" ? "selected" : ""}>Hockey hielo</option>
          <option value="handball" ${state.selectedSport === "handball" ? "selected" : ""}>Balonmano</option>
          <option value="mma" ${state.selectedSport === "mma" ? "selected" : ""}>UFC / MMA</option>
          <option value="other" ${state.selectedSport === "other" ? "selected" : ""}>Otros</option>
        </select>
      </label>
      <label class="filter-label">Estado
        <select id="agenda-status">
          <option value="all" ${state.agendaStatus === "all" ? "selected" : ""}>Todos</option>
          <option value="live" ${state.agendaStatus === "live" ? "selected" : ""}>En directo</option>
          <option value="scheduled" ${state.agendaStatus === "scheduled" ? "selected" : ""}>Programados</option>
          <option value="finished" ${state.agendaStatus === "finished" ? "selected" : ""}>Finalizados</option>
        </select>
      </label>
      <form class="filter-label agenda-search" id="agenda-search-form">
        <label for="agenda-query">Buscar equipo o competición</label>
        <input id="agenda-query" type="search" value="${escapeHtml(state.agendaQuery)}" placeholder="Málaga, Champions, ACB…" autocomplete="off">
      </form>
    </section>
    ${providerBannerMarkup()}
    <section class="agenda-summary">
      <div><p class="eyebrow">EVENTOS ENCONTRADOS</p><strong>${filtered}</strong><span>de ${total} en los próximos 30 días${state.loadingSports ? " · actualizando…" : ""}</span></div>
      <button class="refresh-button" id="refresh-sports" type="button" ${state.loadingSports ? "disabled" : ""}>${state.loadingSports ? "Consultando…" : "Actualizar fuentes ↻"}</button>
    </section>
    <section class="section-block agenda-list">
      <div class="section-heading"><h2>Próximos 30 días</h2><span class="section-note">${escapeHtml(state.agendaMode === "featured" ? "DESTACADAS" : state.agendaMode === "all" ? "TODAS" : state.agendaMode.toUpperCase())}</span></div>
      <div class="sports-results agenda-range-results">${agendaRangeMarkup()}</div>
      ${providerStatusMarkup()}
    </section>
    <p class="agenda-disclaimer">La disponibilidad depende de la cobertura de cada proveedor. Los horarios se muestran en hora peninsular española cuando la fuente proporciona una hora válida. Un estado desconocido no se interpreta como partido en directo. Una lista vacía significa que la fuente no ha devuelto eventos, no que no haya partidos. ${escapeHtml(NEW_COMPETITIONS_NOTE)}</p>
    <div class="provider-attributions">
      <a href="https://site.api.espn.com/" target="_blank" rel="noopener noreferrer">ESPN · marcador público no oficial</a>
      <a href="https://www.thesportsdb.com/" target="_blank" rel="noopener noreferrer">TheSportsDB</a>
      <a href="https://api.jolpi.ca/" target="_blank" rel="noopener noreferrer">Jolpica F1</a>
      <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">OpenF1</a>
    </div>`;
}

function profileMarkup(){
 const p=state.profileResult?.profile;
 if(state.profileLoading)return '<section class="profile-panel"><p>Consultando ficha…</p></section>';
 if(state.profileError)return '<section class="profile-panel"><p class="sports-error">'+escapeHtml(state.profileError)+'</p><button class="secondary-button" data-profile-close>Cerrar ficha</button></section>';
 if(!p)return "";
 const image=p.image&&/^https?:\/\//i.test(p.image)?'<img class="sports-profile-image" src="'+escapeHtml(p.image)+'" alt="" loading="lazy">':"";
 const fields=p.type==="team"?[["Deporte",p.sport],["País",p.country],["Fundado",p.formed],["Competición",p.league],["Estadio",p.stadium]]:[["Deporte",p.sport],["Nacionalidad",p.country],["Equipo",p.team],["Posición",p.position],["Dorsal",p.number],["Lugar de nacimiento",p.birthLocation]];
 const profileResult=state.profileResult||{};
 const performance=profileResult.recentPerformance;
 const performanceMarkup=p.type==="team"&&performance?'<section class="team-performance"><div class="team-performance-head"><div><p class="eyebrow">RENDIMIENTO RECIENTE</p><h3>Balance de resultados</h3></div><span class="team-performance-sample">'+escapeHtml(performance.matches)+' partidos con marcador</span></div><div class="team-performance-grid">'+[[performance.wins,"Victorias"],[performance.draws,"Empates"],[performance.losses,"Derrotas"],[performance.goalsFor,"Goles a favor"],[performance.goalsAgainst,"Goles en contra"],[performance.goalDifference>0?"+"+performance.goalDifference:performance.goalDifference,"Diferencia"]].map(item=>'<div><strong>'+escapeHtml(item[0])+'</strong><small>'+escapeHtml(item[1])+'</small></div>').join("")+'</div><div class="team-form-row"><span>Racha disponible</span><strong>'+escapeHtml(performance.form.join(" · "))+'</strong></div><p class="search-disclaimer">Cálculo propio a partir de los últimos marcadores que devuelve el proveedor; no representa necesariamente toda la temporada.</p></section>':(p.type==="team"?'<section class="team-performance"><h3>Rendimiento reciente</h3><p class="competition-empty">No hay suficientes marcadores verificables para calcular estadísticas. No se estiman resultados.</p></section>':"");
 const eventList=(items,empty)=>items?.length?'<div class="team-fixture-list">'+items.map(event=>'<article class="team-fixture"><span>'+escapeHtml(event.startTime?formatDate(event.startTime,{short:true,time:true}):event.eventDate?formatDate(event.eventDate+"T12:00:00",{short:true}):"Fecha pendiente")+'</span><strong>'+escapeHtml(event.home?.name&&event.away?.name?event.home.name+" vs "+event.away.name:event.title)+'</strong><small>'+escapeHtml(event.status==="finished"&&event.score?event.score.home+" - "+event.score.away:statusLabel(event.status))+'</small></article>').join("")+'</div>':'<p class="competition-empty">'+empty+'</p>';
 const teamSchedule=p.type==="team"?'<div class="team-schedule"><section class="competition-section"><h3>Próximos encuentros</h3>'+eventList(profileResult.upcomingEvents,"La fuente no ha facilitado próximos encuentros.")+'</section><section class="competition-section"><h3>Últimos resultados</h3>'+eventList(profileResult.recentEvents,"La fuente no ha facilitado resultados anteriores.")+'</section><p class="search-disclaimer">La API gratuita de TheSportsDB limita el calendario de equipo y puede mostrar solo partidos como local. La lista puede estar incompleta.</p></div>':"";
 return '<section class="profile-panel"><div class="profile-panel-head">'+image+'<div><p class="eyebrow">'+(p.type==="team"?"FICHA DEL EQUIPO":"FICHA DEL DEPORTISTA")+'</p><h2>'+escapeHtml(p.name||"Perfil sin nombre")+'</h2></div><button class="secondary-button" data-profile-close>Cerrar</button></div><div class="profile-fields">'+fields.filter(x=>x[1]).map(x=>'<div><small>'+escapeHtml(x[0])+'</small><strong>'+escapeHtml(x[1])+'</strong></div>').join("")+'</div>'+performanceMarkup+(p.description?'<div class="profile-description"><h3>Información</h3><p>'+escapeHtml(p.description)+'</p></div>':'<p class="search-disclaimer">El proveedor no facilita una descripción biográfica.</p>')+(p.website&&/^https?:\/\//i.test(p.website)?'<a class="watch-open-link" href="'+escapeHtml(p.website)+'" target="_blank" rel="noopener noreferrer">Web oficial ↗</a>':"")+teamSchedule+'<p class="search-disclaimer">Fuente: TheSportsDB · Datos sujetos a disponibilidad del catálogo.</p></section>';
}
function competitionAnalyticsMarkup(rows){
 if(!rows.length)return "";
 const selected=rows.find(row=>String(row.teamId||row.team)===String(state.competitionAnalyticsTeamId))||rows[0];
 const m=selected.seasonMetrics||{};
 const options=rows.map(row=>'<option value="'+escapeHtml(row.teamId||row.team)+'" '+(row===selected?"selected":"")+'>'+escapeHtml(row.team)+'</option>').join("");
 const pct=v=>v===null||v===undefined?"—":v.toFixed(1)+" %";
 const avg=v=>v===null||v===undefined?"—":v.toFixed(2);
 const cards=[[m.played,"Partidos"],[m.points,"Puntos"],[avg(m.pointsPerGame),"Puntos / partido"],[avg(m.goalsForPerGame),"Goles a favor / partido"],[avg(m.goalsAgainstPerGame),"Goles en contra / partido"],[avg(m.goalDifferencePerGame),"Diferencia / partido"]];
 const bars=[["Victorias",m.winRate],["Empates",m.drawRate],["Derrotas",m.lossRate]];
 return '<section class="competition-analytics"><div class="competition-analytics-head"><div><p class="eyebrow">ANÁLISIS DE TEMPORADA</p><h3>Rendimiento por equipo</h3></div><label>Equipo<select id="competition-team-analytics">'+options+'</select></label></div><div class="competition-analytics-grid">'+cards.map(x=>'<div><strong>'+escapeHtml(x[0]??"—")+'</strong><small>'+escapeHtml(x[1])+'</small></div>').join("")+'</div><div class="competition-rate-list">'+bars.map(([label,value])=>'<div class="competition-rate"><div><span>'+label+'</span><b>'+pct(value)+'</b></div><div class="competition-rate-track"><span data-bar-width="'+Math.max(0,Math.min(100,value||0))+'"></span></div></div>').join("")+'</div><p class="search-disclaimer">Cálculos derivados de la clasificación devuelta por TheSportsDB. Los porcentajes usan partidos jugados como denominador.</p></section>';
}
function competitionEvolutionMarkup(result,rows){
 if(!rows.length)return "";
 const selected=rows.find(row=>String(row.teamId||row.team)===String(state.competitionAnalyticsTeamId))||rows[0];
 const key=String(selected.teamId||selected.team);
 const team=(result.evolution?.teams||[]).find(item=>String(item.teamId||item.team)===key);
 const snapshots=(team?.snapshots||[]).slice(-6);
 if(!snapshots.length)return '<section class="competition-evolution"><p class="eyebrow">EVOLUCIÓN POR JORNADAS</p><h3>'+escapeHtml(selected.team)+'</h3><p class="competition-empty">No hay suficientes resultados completos y verificables para construir una evolución. No se estiman jornadas ni puntos.</p></section>';
 const max=Math.max(1,...snapshots.map(item=>item.points));
 const first=snapshots[0],last=snapshots[snapshots.length-1];
 const delta=last.points-first.points;
 const trend=snapshots.length>1?(delta>0?"+":"")+delta+" puntos en el tramo mostrado":"Solo hay una jornada verificable";
 const rowsMarkup=snapshots.map(item=>'<div class="evolution-row"><span>'+escapeHtml(item.label)+'</span><div class="evolution-track"><i data-bar-width="'+Math.max(0,Math.min(100,(item.points/max)*100))+'"></i></div><strong>'+escapeHtml(item.points)+' pt</strong><small>'+escapeHtml(item.played)+' PJ</small></div>').join("");
 return '<section class="competition-evolution"><div class="competition-evolution-head"><div><p class="eyebrow">EVOLUCIÓN POR JORNADAS</p><h3>'+escapeHtml(selected.team)+'</h3></div><strong class="evolution-trend">'+escapeHtml(trend)+'</strong></div><div class="evolution-list">'+rowsMarkup+'</div><p class="search-disclaimer">Últimas '+escapeHtml(snapshots.length)+' jornadas con marcador completo · '+escapeHtml(result.evolution?.matches||0)+' partidos procesados en '+escapeHtml(result.evolution?.rounds||0)+' jornadas verificables. Puntos acumulados calculados desde los resultados disponibles; no es una clasificación oficial ni garantiza cobertura completa.</p></section>';
}
function competitionMarkup(){
 if(state.competitionLoading)return '<section class="competition-panel"><p>Preparando el centro de competición…</p></section>';
 if(state.competitionError)return '<section class="competition-panel"><p class="sports-error">'+escapeHtml(state.competitionError)+'</p><button class="secondary-button" data-competition-close>Cerrar</button></section>';
 const result=state.competitionResult;
 if(!result)return "";
 const league=result.competition||{};
 const logo=league.image&&/^https?:\/\//i.test(league.image)?'<img class="competition-logo" src="'+escapeHtml(league.image)+'" alt="" loading="lazy">':"";
 const seasonOptions=(result.seasons||[]).map(season=>'<option value="'+escapeHtml(season)+'" '+(season===result.selectedSeason?"selected":"")+'>'+escapeHtml(season)+'</option>').join("");
 const table=result.standings||[];
 const standings=table.length?'<div class="competition-table-wrap"><table class="competition-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>Pts</th></tr></thead><tbody>'+table.map(row=>'<tr><td>'+escapeHtml(row.position)+'</td><td>'+(row.teamId?'<button class="competition-team-link" data-team-profile="'+escapeHtml(row.teamId)+'">'+escapeHtml(row.team)+'</button>':escapeHtml(row.team))+'</td><td>'+escapeHtml(row.played)+'</td><td>'+escapeHtml(row.won)+'</td><td>'+escapeHtml(row.drawn)+'</td><td>'+escapeHtml(row.lost)+'</td><td>'+escapeHtml(row.goalsFor)+'</td><td>'+escapeHtml(row.goalsAgainst)+'</td><td>'+escapeHtml(row.goalDifference)+'</td><td><strong>'+escapeHtml(row.points)+'</strong></td></tr>').join("")+'</tbody></table></div>':'<p class="competition-empty">Esta competición no ofrece una clasificación en el nivel gratuito o el proveedor no ha devuelto una tabla para esta temporada. No se muestran posiciones estimadas.</p>';
 const analytics=table.length?competitionAnalyticsMarkup(table):'';
 const evolution=table.length?competitionEvolutionMarkup(result,table):'';
 const events=result.events||[];
 const fixtures=events.length?'<div class="competition-fixtures">'+events.map(event=>'<article class="competition-fixture"><span>'+escapeHtml(event.startTime?formatDate(event.startTime,{short:true,time:true}):event.eventDate?formatDate(event.eventDate+"T12:00:00",{short:true}):"Fecha pendiente")+'</span><strong>'+escapeHtml(event.home?.name&&event.away?.name?event.home.name+" vs "+event.away.name:event.title)+'</strong><small>'+escapeHtml(event.status==="finished"&&event.score?event.score.home+" - "+event.score.away:statusLabel(event.status))+'</small></article>').join("")+'</div>':'<p class="competition-empty">El proveedor no ha facilitado partidos de esta temporada. Puede que el calendario esté incompleto o no esté disponible para esta competición.</p>';
 return '<section class="competition-panel"><div class="competition-head">'+logo+'<div><p class="eyebrow">CENTRO DE COMPETICIÓN</p><h2>'+escapeHtml(league.name||"Competición")+'</h2><p>'+escapeHtml([league.country,league.sport].filter(Boolean).join(" · "))+'</p></div><button class="secondary-button" data-competition-close>Cerrar</button></div><div class="competition-season-row"><label>Temporada<select id="competition-season" '+(result.seasons?.length?"":"disabled")+'>'+seasonOptions+'</select></label><span>Fuente: TheSportsDB</span></div><section class="competition-section"><h3>Clasificación</h3>'+standings+'</section>'+analytics+evolution+'<section class="competition-section"><h3>Calendario y resultados</h3>'+fixtures+'</section>'+(league.description?'<details class="competition-description"><summary>Información de la competición</summary><p>'+escapeHtml(league.description)+'</p></details>':"")+'<p class="search-disclaimer">Cobertura sujeta al catálogo gratuito. La tabla está disponible solo para determinadas ligas de fútbol; no se generan datos cuando la fuente no los facilita.</p></section>';
}
function comparisonMarkup(){
 const selected=state.comparisonSelection||[];
 const selectedMarkup=selected.map((team,index)=>'<div class="comparison-selected-team"><span>'+escapeHtml(index===0?"A":"B")+'</span><strong>'+escapeHtml(team.name)+'</strong></div>').join("");
 if(state.comparisonLoading)return '<section class="comparison-panel"><p>Consultando enfrentamientos directos…</p></section>';
 if(state.comparisonError)return '<section class="comparison-panel"><p class="sports-error">'+escapeHtml(state.comparisonError)+'</p><button class="secondary-button" data-compare-clear>Limpiar comparador</button></section>';
 if(!selected.length)return '<section class="comparison-panel"><div class="section-heading"><div><p class="eyebrow">CARA A CARA</p><h2>Comparador de equipos</h2></div></div><p class="sports-hint">Selecciona dos equipos desde los resultados de búsqueda para comparar sus enfrentamientos directos.</p></section>';
 const result=state.comparisonResult;
 const summary=result?.summary;
 const metrics=summary?.played?[[summary.winsA,"Victorias · "+result.teams.a.name],[summary.draws,"Empates"],[summary.winsB,"Victorias · "+result.teams.b.name],[summary.goalsA,"Goles · "+result.teams.a.name],[summary.goalsB,"Goles · "+result.teams.b.name]]:[];
 const coverageNote=result&&(!result.coverage.teamA||!result.coverage.teamB)?"No se pudo consultar el historial de uno o ambos equipos. Los datos pueden estar incompletos.":"";
 const matches=result?.matches||[];
 const matchMarkup=matches.length?'<div class="comparison-matches">'+matches.map(match=>'<article class="comparison-match"><span>'+escapeHtml(match.startTime?formatDate(match.startTime,{short:true}):"Fecha no disponible")+'</span><strong>'+escapeHtml(match.home?.name||"Equipo local")+' '+escapeHtml(match.score?.home??"–")+' - '+escapeHtml(match.score?.away??"–")+' '+escapeHtml(match.away?.name||"Equipo visitante")+'</strong><small>'+escapeHtml(match.competition||"Competición no indicada")+'</small></article>').join("")+'</div>':'<p class="competition-empty">No se han encontrado enfrentamientos con marcador verificable en la muestra gratuita consultada. No significa que nunca se hayan enfrentado.</p>';
 return '<section class="comparison-panel"><div class="section-heading"><div><p class="eyebrow">CARA A CARA</p><h2>Comparador de equipos</h2></div><button class="secondary-button" data-compare-clear>Limpiar</button></div><div class="comparison-selected">'+selectedMarkup+'</div>'+(summary?.played?'<div class="comparison-metrics">'+metrics.map(item=>'<div><strong>'+escapeHtml(item[0])+'</strong><small>'+escapeHtml(item[1])+'</small></div>').join("")+'</div>':'')+(result?'<section class="competition-section"><h3>Enfrentamientos encontrados · '+escapeHtml(matches.length)+'</h3>'+matchMarkup+'</section>'+(coverageNote?'<p class="search-disclaimer">'+escapeHtml(coverageNote)+'</p>':"")+'<p class="search-disclaimer">Fuente: TheSportsDB. La modalidad gratuita limita el historial por equipo y puede mostrar solo su último partido como local; esta comparación es parcial, no un historial completo. Última consulta: '+escapeHtml(formatDate(result.checkedAt))+'</p>': '<p class="sports-hint">Selecciona un segundo equipo para iniciar la comparación.</p>')+'</section>';
}
function searchView(){
 const tabs=[["team","Equipos"],["player","Deportistas"],["league","Competiciones"],["country","Países"]];
 const r=state.searchResult;
 const cards=(r?.results||[]).map(x=>{
  const key=x.type+":"+x.id,saved=state.favorites.some(f=>f.key===key);
  const compareSelected=state.comparisonSelection.some(team=>team.id===String(x.id));
  const compareAction=x.type==="team"&&/^\d+$/.test(String(x.id))?'<button class="profile-open-button" data-compare-team="'+escapeHtml(x.id)+'" data-compare-name="'+escapeHtml(x.name)+'" '+(state.comparisonSelection.length>=2&&!compareSelected?"disabled":"")+'>'+(compareSelected?"Seleccionado para comparar":"Seleccionar para comparar")+'</button>':"";
  const action=["team","player"].includes(x.type)&&/^\d+$/.test(String(x.id))?'<button class="profile-open-button" data-profile-type="'+escapeHtml(x.type)+'" data-profile-id="'+escapeHtml(x.id)+'">Ver ficha completa →</button>'+compareAction:x.type==="league"&&/^\d+$/.test(String(x.id))?'<button class="profile-open-button" data-competition-id="'+escapeHtml(x.id)+'">Abrir centro de competición →</button>':"";
  return '<article class="search-result-card"><div class="search-result-mark">'+(x.type==="team"?"⚽":x.type==="player"?"★":x.type==="league"?"🏆":"◎")+'</div><div class="search-result-info"><strong>'+escapeHtml(x.name)+'</strong><small>'+escapeHtml([x.sport,x.country].filter(Boolean).join(" · ")||x.type)+'</small>'+(x.description?'<p>'+escapeHtml(x.description)+'</p>':"")+'<span>Fuente: TheSportsDB</span>'+action+'</div><button class="favorite-toggle" data-favorite="'+escapeHtml(key)+'">'+(saved?"★":"☆")+'</button></article>';
 }).join("");
 const placeholder=state.searchType==="team"?"Ej. Real Madrid":state.searchType==="player"?"Ej. Carlos Alcaraz":state.searchType==="league"?"País, ej. Spain":"País, ej. Spain";
 return '<section class="welcome-row"><div><p class="eyebrow">DESCUBRE EL DEPORTE</p><h1>Buscar</h1></div></section><section class="search-panel"><div class="search-tabs">'+tabs.map(([id,label])=>'<button data-search-type="'+id+'" class="'+(state.searchType===id?"selected":"")+'">'+label+'</button>').join("")+'</div><form id="sports-search-form" class="sports-search-form"><label class="search-input-wrap">¿Qué quieres encontrar?<input id="sports-search-query" value="'+escapeHtml(state.searchQuery)+'" minlength="2" placeholder="'+placeholder+'" required></label>'+(state.searchType==="league"?'<label class="filter-label">Deporte<select id="search-sport"><option value="all">Todos</option><option value="football" '+(state.searchSport==="football"?"selected":"")+' >Fútbol</option><option value="basketball" '+(state.searchSport==="basketball"?"selected":"")+' >Baloncesto</option><option value="tennis" '+(state.searchSport==="tennis"?"selected":"")+' >Tenis</option></select></label>':"")+'<button class="primary-button search-submit" type="submit" '+(state.searchLoading?"disabled":"")+'>'+(state.searchLoading?"Buscando…":"Buscar →")+'</button></form><p class="search-disclaimer">Para competiciones, introduce el país asociado (por ejemplo, Spain, England o Germany). Resultados sujetos al catálogo gratuito de TheSportsDB.</p></section>'+comparisonMarkup()+profileMarkup()+competitionMarkup()+'<section class="section-block"><div class="section-heading"><h2>'+(r?"Resultados: "+escapeHtml(r.query):"Explora el catálogo")+'</h2></div>'+(state.searchLoading?'<p>Consultando…</p>':state.searchError?'<p class="sports-error">'+escapeHtml(state.searchError)+'</p>':r?(cards||"<p>No hay coincidencias disponibles.</p>"):'<p class="sports-hint">Busca equipos, deportistas, competiciones por país o países.</p>')+(r?.limitation?'<p class="search-limitation">'+escapeHtml(r.limitation)+'</p>':"")+'</section><section class="section-block"><div class="section-heading"><h2>Tus favoritos</h2><span class="section-note">EN ESTE DISPOSITIVO</span></div>'+(state.favorites.map(x=>'<div class="favorite-row"><strong>'+escapeHtml(x.name)+'</strong><small>'+escapeHtml(x.type)+'</small><button data-favorite="'+escapeHtml(x.key)+'">×</button></div>').join("")||'<p class="sports-hint">Aún no tienes favoritos guardados.</p>')+'</section>'+teamSearchMarkup()+'<div class="provider-attributions"><a href="https://www.thesportsdb.com/docs/api" target="_blank" rel="noopener noreferrer">Documentación de TheSportsDB ↗</a></div>';
}
async function compareSelectedTeams(){
 const [teamA,teamB]=state.comparisonSelection;
 if(!teamA||!teamB)return;
 state.comparisonLoading=true;state.comparisonError=null;state.comparisonResult=null;render();
 try{state.comparisonResult=await searchService.compare({teamA,teamB});}
 catch(error){state.comparisonError=error.message||"No se pudieron consultar los enfrentamientos.";}
 finally{state.comparisonLoading=false;render();}
}
async function openProfile(type,id){state.profileResult=null;state.profileLoading=true;state.profileError=null;render();try{state.profileResult=await searchService.details({type,id});if(!state.profileResult.profile)state.profileError="No hay una ficha disponible para este elemento."; }catch(e){state.profileError=e.message||"No se pudo cargar la ficha.";}finally{state.profileLoading=false;render();}}
async function doSearch(){state.competitionResult=null;state.competitionError=null;state.searchLoading=true;state.searchError=null;render();try{state.searchResult=await searchService.search({type:state.searchType,query:state.searchQuery,sport:state.searchSport});}catch(e){state.searchError=e.message||"Error de búsqueda";}finally{state.searchLoading=false;render();}}
async function openCompetition(id,season){
 state.competitionResult=null;state.competitionLoading=true;state.competitionError=null;render();
 try{state.competitionResult=await searchService.competition({id,season});state.competitionAnalyticsTeamId=state.competitionResult.standings?.[0]?.teamId||state.competitionResult.standings?.[0]?.team||null;if(!state.competitionResult.competition)state.competitionError="No hay una ficha de competición disponible para este identificador.";}
 catch(error){state.competitionError=error.message||"No se pudo consultar la competición.";}
 finally{state.competitionLoading=false;render();}
}
function favoriteClick(key){const item=state.searchResult?.results.find(x=>x.type+":"+x.id===key),exists=state.favorites.some(x=>x.key===key);state.favorites=exists?state.favorites.filter(x=>x.key!==key):item?[...state.favorites,{key,id:item.id,type:item.type,name:item.name}]:state.favorites;setFavorites(state.favorites);render();}


function eventMatchesFavorite(event){
 const followed=state.favorites.filter(item=>item.type==="team").map(item=>normalizedName(item.name));
 return [event.home?.name,event.away?.name].some(name=>name&&followed.includes(normalizedName(name)));
}
async function deliverAlert(title,body,tag){
 if(!("Notification" in window)||Notification.permission!=="granted")return false;
 try{const options={body,tag};if("serviceWorker" in navigator){const registration=await navigator.serviceWorker.ready;await registration.showNotification(title,options);}else{new Notification(title,options);}return true;}catch(error){console.warn("No se pudo mostrar el aviso:",error);return false;}
}
// Globo en el icono (item 2): solo si el navegador lo expone; cuenta los
// directos de tus favoritos. Sin API no se simula nada.
async function updateAppBadge(){
 const count=badgeCountFor(state.sportsResult?.events||[],state.favorites);
 try{
  if(count>0&&"setAppBadge" in navigator)await navigator.setAppBadge(count);
  else if("clearAppBadge" in navigator)await navigator.clearAppBadge();
 }catch(error){console.warn("No se pudo actualizar el globo del icono:",error);}
}
function pushEnvironment(){
 return {
  notification:"Notification" in window,
  serviceWorker:"serviceWorker" in navigator,
  pushManager:"PushManager" in window,
  standalone:Boolean(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true,
  badge:"setAppBadge" in navigator,
  permission:("Notification" in window)?Notification.permission:"unsupported"
 };
}
function matchToastMarkup(toast){
 const icon=toast.type==="started"?"▶":toast.type==="finished"?"✓":toast.type==="prematch"?"⏰":"↗";
 return '<article class="match-toast match-toast-'+escapeHtml(toast.type)+'" role="status">'+
  '<span class="match-toast-icon" aria-hidden="true">'+icon+'</span>'+
  '<div class="match-toast-copy"><strong>'+escapeHtml(toast.title)+'</strong><span>'+escapeHtml(toast.body)+'</span></div>'+
  '<button type="button" class="match-toast-close" data-dismiss-match-toast="'+escapeHtml(toast.id)+'" aria-label="Cerrar aviso">×</button></article>';
}
function renderMatchToasts(){
 const host=document.querySelector("#match-toast-region");
 if(!host)return;
 host.innerHTML=state.matchToasts.map(matchToastMarkup).join("");
 host.querySelectorAll("[data-dismiss-match-toast]").forEach(button=>button.addEventListener("click",()=>{
  state.matchToasts=state.matchToasts.filter(item=>item.id!==button.dataset.dismissMatchToast);
  renderMatchToasts();
 }));
}
function pushMatchToast(update){
 const title=update.type==="started"?"Encuentro iniciado":update.type==="finished"?"Encuentro finalizado":update.type==="prematch"?"Empieza en "+update.minutesUntil+" min":"Marcador actualizado";
 const teams=update.home&&update.away?update.home+" – "+update.away:update.title;
 const score=update.score&&update.score.home!==null&&update.score.away!==null?" · "+update.score.home+"-"+update.score.away:"";
 const kickoff=update.type==="prematch"&&update.startTime?" · "+formatDate(update.startTime,{time:true}):"";
 const toast={id:update.dedupeKey,title,body:teams+score+kickoff+(update.competition?" · "+update.competition:""),type:update.type};
 state.matchToasts=[toast,...state.matchToasts.filter(item=>item.id!==toast.id)].slice(0,3);
 renderMatchToasts();
 window.setTimeout(()=>{
  state.matchToasts=state.matchToasts.filter(item=>item.id!==toast.id);
  renderMatchToasts();
 },9000);
}
async function checkFavoriteAlerts(){
 const current=state.sportsResult?.events||[];
 const updates=detectFavoriteEventUpdates(state.alertSnapshot,current,state.favorites);
 // Aviso previo (0.7.0): toast dentro de la app siempre que esté abierta;
 // notificación del sistema solo con alertas activadas y permiso. Conjuntos
 // separados para que conceder el permiso después no pierda la notificación.
 const preMatchToast=detectPreMatchAlerts(current,state.favorites,{leadMinutes:state.preMatchLead,emittedKeys:state.matchToastedKeys});
 const toasted=new Set(state.matchToastedKeys);
 for(const update of [...preMatchToast,...updates]){if(!toasted.has(update.dedupeKey)){pushMatchToast(update);toasted.add(update.dedupeKey);}}
 state.matchToastedKeys=[...toasted];saveMatchToasted(state.matchToastedKeys);
 if(state.alertsEnabled){
  const notified=new Set(state.alertedEventKeys);
  const preMatchNotify=detectPreMatchAlerts(current,state.favorites,{leadMinutes:state.preMatchLead,emittedKeys:state.alertedEventKeys});
  for(const update of preMatchNotify){
   const teams=update.home&&update.away?update.home+" vs "+update.away:update.title;
   const body=teams+" · "+formatDate(update.startTime,{time:true})+(update.competition?" · "+update.competition:"");
   if(await deliverAlert("Mi TV · empieza en "+update.minutesUntil+" min",body,update.dedupeKey))notified.add(update.dedupeKey);
  }
  for(const update of updates){
   if(notified.has(update.dedupeKey))continue;
   const teams=update.home&&update.away?update.home+" vs "+update.away:update.title;
   const score=update.score&&update.score.home!==null&&update.score.away!==null?" · "+update.score.home+"-"+update.score.away:"";
   const title=update.type==="started"?"Mi TV · empieza el partido":update.type==="finished"?"Mi TV · resultado final":"Mi TV · cambia el marcador";
   const body=teams+score+(update.competition?" · "+update.competition:"");
   if(await deliverAlert(title,body,update.dedupeKey))notified.add(update.dedupeKey);
  }
  state.alertedEventKeys=[...notified];saveAlerted(state.alertedEventKeys);
 }
 checkGoalAndFreeAlerts(state.alertSnapshot?.events||state.alertSnapshot||[],current);
 state.alertSnapshot=mergeEventSnapshot(state.alertSnapshot,current);
 saveAlertSnapshot(state.alertSnapshot);
 updateAppBadge();
}
// Cada minuto mientras la app vive (visible o en segundo plano sin que
// iOS la suspenda): si hay notificaciones o la segunda pantalla abierta
// se refrescan los datos; si no, al menos se comprueba el aviso previo
// sobre los eventos ya cargados. Sin servidor push, con la app cerrada
// o suspendida iOS no ejecuta esto y no llega ningún aviso: declarado
// en Más (item 1). El navegador puede limitar los temporizadores en
// segundo plano; tampoco se promete lo contrario.
function startAlertPoller(){
 if(alertPoller)clearInterval(alertPoller);
 alertPoller=setInterval(()=>{
  if((state.alertsEnabled||state.secondScreenOpen)&&!state.loadingSports)refreshSports();
  else checkFavoriteAlerts().catch(error => console.warn("No se pudieron comprobar los avisos:", error));
 },60000);
}
async function toggleAlerts(){
 if(!("Notification" in window)){state.alertError="Este navegador no permite notificaciones web.";render();return;}
 if(!state.alertsEnabled){
  let permission;
  try{permission=await Notification.requestPermission();}
  catch{state.alertError="No se pudo pedir permiso de notificaciones en este navegador.";render();return;}
  if(permission!=="granted"){state.alertError=permission==="denied"?"Has bloqueado las notificaciones en el navegador. Habilítalas en los ajustes del sitio.":"No se ha concedido permiso para notificaciones.";render();return;}
  state.alertsEnabled=true;state.alertError=null;saveAlertSetting(true);
  startAlertPoller();
  await refreshSports();
 }else{
  // Sin notificaciones, el aviso previo sigue saliendo como aviso dentro
  // de la app mientras esté abierta; el control cada minuto continúa.
  state.alertsEnabled=false;saveAlertSetting(false);startAlertPoller();render();
 }
}
function moreView(){
 const permission=("Notification" in window)?Notification.permission:"unsupported";
 const teams=state.favorites.filter(item=>item.type==="team");
 const matched=(state.sportsResult?.events||[]).filter(eventMatchesFavorite);
 return "<section class=\"welcome-row\"><div><p class=\"eyebrow\">PERSONALIZA TU EXPERIENCIA</p><h1>Más</h1></div></section>"+
 "<section class=\"section-block alert-settings-card\"><div class=\"section-heading\"><div><p class=\"eyebrow\">AVISOS DEPORTIVOS</p><h2>Alertas de tus equipos</h2></div><span class=\"section-note\">"+(state.alertsEnabled?"ACTIVAS":"DESACTIVADAS")+"</span></div>"+
 "<p class=\"sports-hint\">Antes de que empiece un partido de tus equipos verás un aviso dentro de Mi TV con la antelación que elijas, siempre que la app esté abierta y la fuente traiga la hora confirmada. Con las notificaciones activadas también llegan avisos de inicio, cambios de marcador y resultado final, si el proveedor entrega esos cambios.</p>"+
 "<div class=\"share-actions\" role=\"group\" aria-label=\"Antelación del aviso previo\">"+PRE_MATCH_LEAD_OPTIONS.map(minutes=>"<button class=\"secondary-button\" type=\"button\" data-prematch-lead=\""+minutes+"\" aria-pressed=\""+(state.preMatchLead===minutes)+"\">Avisar "+minutes+" min antes</button>").join("")+"</div>"+
 "<button class=\"primary-button alert-toggle\" id=\"toggle-alerts\" type=\"button\">"+(state.alertsEnabled?"Desactivar notificaciones":"Activar notificaciones")+"</button>"+
 "<p class=\"search-disclaimer\">Permiso del navegador: "+(permission==="unsupported"?"no compatible":permission==="granted"?"concedido":permission==="denied"?"bloqueado":"pendiente")+".</p>"+
 (state.alertError?"<p class=\"sports-error\">"+escapeHtml(state.alertError)+"</p>":"")+
 "<p class=\"search-disclaimer\">"+escapeHtml(PUSH_LIMIT_NOTE)+"</p>"+
 "<p class=\"search-disclaimer\">"+escapeHtml(PUSH_SERVER_NEEDED)+"</p>"+
 (()=>{const cap=pushCapability(pushEnvironment());return "<div class=\"push-capability\"><h3>Qué puede hacer este dispositivo</h3>"+cap.lines.map(line=>"<p class=\"sports-hint\">"+escapeHtml(line)+"</p>").join("")+"</div>";})()+
 "<div class=\"share-actions\"><button class=\"secondary-button\" type=\"button\" data-push-check>Comprobar suscripción push</button>"+
 "<button class=\"secondary-button\" type=\"button\" data-push-test>Probar aviso ahora</button></div>"+
 (state.pushMsg?"<p class=\"sports-hint\">"+escapeHtml(state.pushMsg)+"</p>":"")+"</section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Equipos que sigues</h2><span class=\"section-note\">"+teams.length+" EQUIPOS</span></div>"+
 (teams.map(item=>"<div class=\"favorite-row\"><strong>"+escapeHtml(item.name)+"</strong><small>Equipo</small></div>").join("")||"<p class=\"sports-hint\">Añade equipos desde Buscar para recibir avisos relacionados.</p>")+"</section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Eventos relacionados</h2><span class=\"section-note\">"+matched.length+" EN ESTA CONSULTA</span></div>"+
 (matched.map(event=>"<div class=\"favorite-row\"><strong>"+escapeHtml(event.title)+"</strong><small>"+escapeHtml(event.startTime?formatDate(event.startTime,{time:true}):"Hora no disponible")+"</small></div>").join("")||"<p class=\"sports-hint\">Todavía no hay eventos de tus equipos en los datos consultados.</p>")+
 "<button class=\"secondary-button\" id=\"refresh-alert-events\" type=\"button\">Actualizar agenda ↻</button></section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Orden de Inicio</h2></div>"+
 "<p class=\"sports-hint\">Sube o baja los bloques de la pantalla de Inicio; se guarda en este dispositivo.</p>"+
 state.homeOrder.map((block,i)=>"<div class=\"favorite-row\"><strong>"+escapeHtml({favoritos:"Próximo partido de tus favoritos",gratis:"Gratis confirmado esta semana",quiz:"Quiz diario",destacados:"Destacados",noticias:"Titulares"}[block])+"</strong><span><button class=\"secondary-button\" type=\"button\" data-home-move=\""+block+":-1\" "+(i===0?"disabled":"")+">↑</button> <button class=\"secondary-button\" type=\"button\" data-home-move=\""+block+":1\" "+(i===state.homeOrder.length-1?"disabled":"")+">↓</button></span></div>").join("")+"</section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Competiciones que sigues</h2><span class=\"section-note\">"+state.favCompetitions.length+"</span></div>"+
 (state.favCompetitions.map(name=>"<div class=\"favorite-row\"><strong>★ "+escapeHtml(name)+"</strong><button class=\"secondary-button\" type=\"button\" data-fav-competition=\""+escapeHtml(name)+"\">Dejar de seguir</button></div>").join("")||"<p class=\"sports-hint\">Sigue una competición desde la ficha de cualquier partido.</p>")+"</section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Tu porra</h2></div>"+
 (()=>{const byKey={};(state.sportsResult?.events||[]).forEach(e=>{byKey[e.providerId+":"+e.id]=e;});const st=porraStats(state.porra,byKey);return "<p class=\"sports-hint\">Puntos: <strong>"+st.points+"</strong> · Exactos: "+st.exact+" · Signo: "+st.sign+" · Fallos: "+st.fail+" · Pendientes: "+st.pending+". Se resuelve solo cuando la fuente trae el resultado final.</p>";})()+"</section>"+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Apariencia</h2></div>"+
 "<p class=\"sports-hint\">Tema y tamaño de texto se guardan en este dispositivo.</p>"+
 "<div class=\"share-actions\"><button class=\"secondary-button\" type=\"button\" data-theme=\"dark\" aria-pressed=\""+(state.theme==="dark")+"\">🌙 Oscuro</button>"+
 "<button class=\"secondary-button\" type=\"button\" data-theme=\"light\" aria-pressed=\""+(state.theme==="light")+"\">☀️ Claro</button>"+
 "<button class=\"secondary-button\" type=\"button\" data-text-size=\"normal\" aria-pressed=\""+(state.textSize==="normal")+"\">Texto normal</button>"+
 "<button class=\"secondary-button\" type=\"button\" data-text-size=\"large\" aria-pressed=\""+(state.textSize==="large")+"\">Texto grande</button></div></section>"+
 moreExtrasMarkup()+
 "<section class=\"section-block\"><div class=\"section-heading\"><h2>Privacidad</h2></div><p class=\"sports-hint\">Tus equipos favoritos, porras, guardados y preferencias se guardan en este dispositivo. Mi TV no los envía a un servidor.</p></section>";
}


function playerEventKey(event){return event?event.providerId+":"+event.id:"";}
function playerMatchFreshnessMarkup(){
  const checkedAt=state.playerMatchCheckedAt;
  if(!checkedAt)return '<span class="player-match-freshness is-unknown">Sin actualización automática todavía</span>';
  const parsed=Date.parse(checkedAt);
  if(!Number.isFinite(parsed))return '<span class="player-match-freshness is-unknown">Hora de actualización no disponible</span>';
  const age=Math.max(0,Date.now()-parsed);
  const seconds=Math.floor(age/1000);
  const freshness=age<=90000?"fresh":age<=180000?"delayed":"stale";
  const label=freshness==="fresh"?"Actualizado hace "+seconds+" s":freshness==="delayed"?"Datos posiblemente retrasados · "+seconds+" s":"Datos antiguos · "+Math.floor(seconds/60)+" min";
  return '<span class="player-match-freshness is-'+freshness+'">'+escapeHtml(label)+'</span>';
}
function playerMatchOverlayMarkup(event){
  if(!event)return '<div class="player-match-empty">Elige un encuentro de la agenda para mostrar su información.</div>';
  const live=event.status==="live";
  const score=event.score&&(event.score.home!==null&&event.score.home!==undefined||event.score.away!==null&&event.score.away!==undefined)
    ? '<div class="player-match-score">'+escapeHtml(event.score.home??"–")+' <span>–</span> '+escapeHtml(event.score.away??"–")+'</div>'
    : '<div class="player-match-score player-match-score-pending">Marcador no disponible</div>';
  const statistics=Array.isArray(event.statistics)?event.statistics:[];
  const statisticsMarkup=statistics.length
    ? '<section class="player-match-statistics" aria-label="Estadísticas del encuentro"><h3>Estadísticas</h3><div class="player-stat-head"><span>'+escapeHtml(event.home?.shortName||event.home?.name||"Local")+'</span><span>Dato</span><span>'+escapeHtml(event.away?.shortName||event.away?.name||"Visitante")+'</span></div>'+statistics.map(item=>'<div class="player-stat-row"><strong>'+escapeHtml(item.home??"–")+(item.unit||"")+'</strong><span>'+escapeHtml(item.label||"Estadística")+'</span><strong>'+escapeHtml(item.away??"–")+(item.unit||"")+'</strong></div>').join("")+'</section>'
    : '<section class="player-match-statistics player-match-statistics-empty"><h3>Estadísticas</h3><p>Esta fuente todavía no facilita estadísticas detalladas para este encuentro.</p><small>No se muestran estimaciones ni datos inventados.</small></section>';
  const incidents=Array.isArray(event.incidents)?event.incidents:[];
  const incidentsMarkup=incidents.length?'<section class="player-match-timeline"><h3>Cronología</h3>'+incidents.map(item=>'<p><b>'+(item.minuteLabel?escapeHtml(item.minuteLabel)+"′":item.minute!==null?escapeHtml(item.minute)+"′":"—")+'</b> · '+escapeHtml(item.type==="goal"?"Gol":item.type)+' · '+escapeHtml(item.player||item.team||'Detalle no disponible')+(item.detail&&item.player?' <small>('+escapeHtml(item.detail)+')</small>':"")+'</p>').join('')+'</section>':'<section class="player-match-timeline player-match-statistics-empty"><h3>Cronología</h3><p>La fuente no facilita acontecimientos detallados.</p></section>';
  const lineups=event.lineups;
  const lineupsMarkup=lineups?'<section class="player-match-lineups"><h3>Alineaciones</h3>'+['home','away'].map(side=>'<p><b>'+escapeHtml(event[side]?.name||side)+'</b></p><ul>'+(lineups[side]||[]).map(player=>'<li>'+escapeHtml(player.name)+'</li>').join('')+'</ul>').join('')+'</section>':'<section class="player-match-lineups player-match-statistics-empty"><h3>Alineaciones y banquillo</h3><p>La fuente no facilita esta información.</p></section>';
  return '<div class="player-match-card '+(live?"is-live":"")+'">'+
    '<div class="player-match-top"><span class="player-match-state">'+(live?'<i></i> EN DIRECTO':escapeHtml(statusLabel(event.status)).toUpperCase())+'</span><span class="player-match-sport">'+escapeHtml(sportLabel(event.sport))+'</span></div>'+
    '<div class="player-match-competition">'+escapeHtml(event.competition||"Competición no disponible")+'</div>'+
    '<div class="player-match-contest">'+
      '<div class="player-match-team">'+(event.home?.logoUrl?'<img src="'+escapeHtml(event.home.logoUrl)+'" alt="" loading="lazy">':"")+'<strong>'+escapeHtml(event.home?.name||event.title)+'</strong></div>'+
      score+
      '<div class="player-match-team">'+(event.away?.logoUrl?'<img src="'+escapeHtml(event.away.logoUrl)+'" alt="" loading="lazy">':"")+'<strong>'+escapeHtml(event.away?.name||"")+'</strong></div>'+
    '</div>'+
    '<div class="player-match-foot"><span>'+escapeHtml(event.startTime?formatDate(event.startTime,{time:true}):"Hora no disponible")+'</span><span>'+escapeHtml(event.providerId||"Fuente no disponible")+'</span></div>'+
    (live?'<div class="player-match-clock-note">En directo · el proveedor no facilita cronómetro de partido.</div>':"")+
    statisticsMarkup+
    incidentsMarkup+
    lineupsMarkup+
    '<div class="player-match-update-row">'+playerMatchFreshnessMarkup()+'<button type="button" class="player-match-refresh" data-player-match-refresh>Actualizar</button></div>'+
  '</div>';
}
function iptvImportMarkup(){
  const channels=state.iptvImportedChannels||[];
  const groups=new Map();
  channels.forEach((channel,index)=>{
    const name=String(channel.group||"Sin categoría").trim()||"Sin categoría";
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push({channel,index});
  });
  const groupMarkup=[...groups.entries()].map(([group,items],groupIndex)=>{
    const channelRows=items.map(({channel,index})=>'<button type="button" class="iptv-channel-row" data-iptv-channel="'+index+'" aria-label="Seleccionar '+escapeHtml(channel.name)+'">'+
      (channel.logo?'<img class="iptv-channel-logo" src="'+escapeHtml(channel.logo)+'" alt="" loading="lazy" referrerpolicy="no-referrer" data-hide-on-error="true">':'<span class="iptv-channel-logo-placeholder">▶</span>')+
      '<span class="iptv-channel-info"><strong>'+escapeHtml(channel.name)+'</strong></span>'+
      '<span class="iptv-channel-action">Seleccionar</span></button>').join("");
    return '<details class="iptv-channel-group" '+(groupIndex===0?"open":"")+'><summary><span>'+escapeHtml(group)+'</span><small>'+items.length+' '+(items.length===1?"canal":"canales")+'</small></summary><div class="iptv-channel-list" role="list">'+channelRows+'</div></details>';
  }).join("");
  return '<section class="section-block iptv-import-panel"><div class="section-heading"><div><p class="eyebrow">CANALES DISPONIBLES</p><h2>Canales por grupo</h2></div><span class="section-note">LOCAL · PRIVADO</span></div>'+
    '<p class="sports-hint">Carga una lista del directorio o selecciona un archivo M3U. Los canales se ordenan por el grupo indicado por la lista; abre cada grupo para ver sus canales y elegir uno. Ningún canal se reproduce automáticamente.</p>'+
    '<label class="iptv-file-label">Seleccionar archivo M3U<input id="iptv-m3u-file" type="file" accept=".m3u,.m3u8,audio/x-mpegurl,application/vnd.apple.mpegurl"></label>'+
    (state.iptvLoadingId?'<p class="player-status" role="status">Cargando '+escapeHtml(state.iptvLoadedName||"lista de canales")+'…</p>':"")+
    (state.iptvImportError?'<p class="player-error" role="alert">'+escapeHtml(state.iptvImportError)+'</p>':"")+
    (channels.length?'<p class="sports-hint"><strong>'+escapeHtml(state.iptvLoadedName||"Lista cargada")+'</strong> · '+channels.length+' canales en '+groups.size+' grupos. Abre un grupo para consultar sus canales.</p><div class="iptv-channel-groups">'+groupMarkup+'</div><p class="search-disclaimer">Se han omitido '+state.iptvRejectedCount+' direcciones no HTTPS.'+(state.iptvTruncatedCount?' La lista traía '+state.iptvTruncatedCount+' canales más y se han recortado por seguridad (máximo 3000).':'')+' La reproducción depende del stream, territorio y compatibilidad del dispositivo. Tras seleccionar un canal, tendrás que pulsar ▶ en el reproductor.</p><button type="button" class="secondary-button" data-iptv-clear>Vaciar lista</button>': '<p class="search-disclaimer">Todavía no has cargado ninguna lista. Al cargarla, sus canales aparecerán agrupados aquí para que puedas elegirlos.</p>')+
    '</section>';
}
function playbackView() {
  const availablePlayerEvents=(state.sportsResult?.events||[]).filter(event=>["live","scheduled","finished"].includes(event.status)).slice(0,100);
  const selectedPlayerEvent=availablePlayerEvents.find(event=>playerEventKey(event)===state.playerEventKey)||null;
  const mode = state.playbackMode;
  const showVideo = mode !== "radio";
  const showRadio = mode === "video-radio" || mode === "radio";
  const videoMuted = mode === "video-radio" || mode === "video-muted";
  return `
    <div class="watch-mode-tabs" role="tablist" aria-label="Tipo de fuente"><button type="button" data-watch-tab="video">▶ Vídeo</button><button type="button" data-watch-tab="radio">♫ Radio española</button><button type="button" data-watch-tab="player" class="selected" aria-selected="true">▣ Reproductor</button></div>
    <section class="welcome-row"><div><p class="eyebrow">REPRODUCTOR MULTIMEDIA</p><h1>Mi reproductor</h1></div><span class="section-note">FUENTES AUTORIZADAS</span></section>
    ${state.selectedRadioSource ? `<section class="watch-safety-note selected-radio-notice"><strong>Emisora seleccionada: ${escapeHtml(state.selectedRadioSource.name)}</strong><p>Puedes intentar cargar el portal oficial dentro de Mi TV. Algunos medios bloquean la reproducción integrada; en ese caso, utiliza el acceso externo. Esto no es una señal directa propia de Mi TV.</p><button class="secondary-button radio-portal-toggle" type="button" data-radio-portal-toggle>${state.showRadioPortal?"Cerrar visor oficial":"Abrir portal dentro de Mi TV"}</button><a class="watch-open-link" href="${escapeHtml(state.selectedRadioSource.url)}" target="_blank" rel="noopener noreferrer">Abrir ${escapeHtml(state.selectedRadioSource.provider)} fuera de Mi TV <span>↗</span></a>${state.selectedRadioSource.sportsProgramUrl ? `<a class="watch-open-link radio-program-link" href="${escapeHtml(state.selectedRadioSource.sportsProgramUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(state.selectedRadioSource.sportsProgramLabel || "Abrir programa deportivo")} <span>↗</span></a>` : ""}</section>` : ""}
    <section class="watch-safety-note player-notice"><strong>Cómo funciona</strong><p>Introduce direcciones directas de vídeo o audio que tengas autorización para reproducir. Las páginas normales de emisoras o plataformas no son enlaces multimedia directos. Mi TV no extrae señales ni evita DRM, suscripciones o restricciones territoriales.</p></section>
    <section class="player-stage">
      ${showVideo ? (state.videoUrl ? `<div class="player-media-block"><div class="player-media-label"><span>VÍDEO ${videoMuted?"· SILENCIADO":""}</span><button type="button" class="player-fullscreen-button" data-player-cinema aria-pressed="false" aria-label="Activar modo cine">▣ Modo cine</button><button type="button" class="player-fullscreen-button" data-player-fullscreen aria-label="Ver vídeo a pantalla completa">⛶ Pantalla completa</button></div><video id="mi-tv-video" controls playsinline webkit-playsinline preload="none" ${videoMuted?"muted":""} src="${escapeHtml(state.videoUrl)}"></video></div>` : `<div class="player-placeholder"><span>▶</span><strong>Vídeo pendiente</strong><small>Añade una dirección directa autorizada para reproducirlo.</small></div>`) : ""}
      ${showRadio ? (state.radioUrl ? `<div class="player-media-block"><div class="player-media-label">RADIO DEPORTIVA</div><audio id="mi-tv-audio" controls preload="none" src="${escapeHtml(state.radioUrl)}"></audio></div>` : state.selectedRadioSource && state.showRadioPortal ? `<div class="official-radio-frame-wrap"><div class="player-media-label">PORTAL OFICIAL · ${escapeHtml(state.selectedRadioSource.provider)}</div><iframe class="official-radio-frame" src="${escapeHtml(state.selectedRadioSource.sportsProgramUrl || state.selectedRadioSource.url)}" title="Portal oficial de ${escapeHtml(state.selectedRadioSource.name)}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe><p class="search-disclaimer">Este visor muestra una web de terceros. Mi TV no puede confirmar si el audio ha empezado ni controlar el reproductor del medio. Si no carga o no se oye, abre la emisión fuera de Mi TV.</p></div>` : `<div class="player-placeholder radio-placeholder"><span>♫</span><strong>${state.selectedRadioSource?"Emisora seleccionada":"Radio pendiente"}</strong><small>${state.selectedRadioSource?"Pulsa «Abrir portal dentro de Mi TV» para intentar cargar su reproductor oficial.":"Selecciona una emisora del directorio o añade una dirección directa autorizada de audio."}</small></div>`) : ""}
    </section>
    <section class="player-match-overlay" aria-label="Marcador del encuentro">
      <div class="player-match-overlay-heading"><strong>Marcador en pantalla</strong><span>Auto: 60 s · app visible</span></div>
      <label class="player-match-picker">Encuentro
        <select id="player-match-pick"><option value="">Sin encuentro seleccionado</option>${availablePlayerEvents.map(event=>`<option value="${escapeHtml(playerEventKey(event))}" ${playerEventKey(event)===state.playerEventKey?"selected":""}>${escapeHtml((event.home?.name&&event.away?.name?event.home.name+" – "+event.away.name:event.title)+" · "+(event.competition||sportLabel(event.sport)))}</option>`).join("")}</select>
      </label>
      <div id="player-match-card" aria-live="polite">${playerMatchOverlayMarkup(selectedPlayerEvent)}</div>
      <p class="search-disclaimer">El marcador y el estado proceden de la fuente deportiva disponible. No se inventa el cronómetro: si el proveedor no lo facilita, se indica expresamente.</p>
    </section>
    <section class="player-quick-switch" aria-label="Cambio rápido de fuentes">
      <div class="player-quick-switch-heading"><div><p class="eyebrow">ACCESO RÁPIDO</p><h2>Cambiar fuente</h2></div><button type="button" class="secondary-button" data-player-browse-radio>Directorio de radio</button></div>
      <label for="player-radio-pick">Emisora de radio
        <select id="player-radio-pick">
          <option value="">${state.selectedRadioSource?"Elegir otra emisora…":"Seleccionar emisora…"}</option>
          ${(()=>{
            const all=searchRadioSources("");
            const favorites=readLocalList(RADIO_FAVORITES_KEY);
            const recents=readLocalList(RADIO_RECENTS_KEY);
            const renderOptions=ids=>all.filter(source=>ids.includes(source.id)).map(source=>`<option value="${escapeHtml(source.id)}" ${state.selectedRadioSource?.id===source.id?"selected":""}>${escapeHtml(source.name)} · ${escapeHtml(source.scope)}</option>`).join("");
            return (favorites.length?`<optgroup label="★ Favoritas">${renderOptions(favorites)}</optgroup>`:"")+(recents.length?`<optgroup label="Últimas utilizadas">${renderOptions(recents)}</optgroup>`:"")+ `<optgroup label="Todas las emisoras">${all.map(source=>`<option value="${escapeHtml(source.id)}" ${state.selectedRadioSource?.id===source.id?"selected":""}>${escapeHtml(source.name)} · ${escapeHtml(source.scope)}</option>`).join("")}</optgroup>`;
          })()}
        </select>
      </label>
      <div class="player-radio-favorite-row">
        <span class="player-radio-current">${state.selectedRadioSource?escapeHtml(state.selectedRadioSource.name):"Ninguna emisora seleccionada"}</span>
        <button type="button" class="secondary-button player-radio-favorite" data-player-radio-favorite ${state.selectedRadioSource?"":"disabled"} aria-pressed="${state.selectedRadioSource&&radioSourceIsFavorite(state.selectedRadioSource.id)?"true":"false"}">${state.selectedRadioSource&&radioSourceIsFavorite(state.selectedRadioSource.id)?"★ En favoritas":"☆ Añadir a favoritas"}</button>
      </div>
      <div class="player-quick-actions">
        <button type="button" class="secondary-button" data-player-clear-radio ${state.selectedRadioSource?"":"disabled"}>Quitar emisora</button>
        <button type="button" class="secondary-button" data-player-browse-video>Explorar vídeo</button>
      </div>
      <p class="search-disclaimer">Cambiar de emisora selecciona su portal oficial; no crea una señal directa de audio ni garantiza que el medio permita reproducirlo integrado.</p>
    </section>
    <section class="player-mode-panel">
      <h2>Modo de reproducción</h2>
      <div class="player-mode-grid">
        <button type="button" data-playback-mode="radio" class="${mode==="radio"?"selected":""}">♫ <span>Solo radio</span></button>
        <button type="button" data-playback-mode="video-radio" class="${mode==="video-radio"?"selected":""}">▣♫ <span>Vídeo + radio</span></button>
        <button type="button" data-playback-mode="video-original" class="${mode==="video-original"?"selected":""}">▣ <span>Vídeo y sonido original</span></button>
        <button type="button" data-playback-mode="video-muted" class="${mode==="video-muted"?"selected":""}">▣̸ <span>Vídeo sin sonido</span></button>
      </div>
    </section>
    <form id="playback-source-form" class="player-source-form">
      <label>Enlace directo de vídeo (HTTPS)
        <input id="player-video-url" type="url" inputmode="url" placeholder="https://…/directo.m3u8 o .mp4" value="${escapeHtml(state.videoUrl)}" autocomplete="off">
      </label>
      <label>Enlace directo de radio (HTTPS)
        <input id="player-radio-url" type="url" inputmode="url" placeholder="https://…/radio.mp3 o .aac" value="${escapeHtml(state.radioUrl)}" autocomplete="off">
      </label>
      <button class="primary-button" type="submit">Cargar fuentes</button>
    </form>
    ${iptvImportMarkup()}
    ${state.playbackError ? `<p class="player-error" role="alert">${escapeHtml(state.playbackError)}</p>` : ""}
    <p id="player-status" class="player-status" role="status" aria-live="polite">Listo para cargar una fuente multimedia.</p>
    ${(state.videoUrl||state.radioUrl)?`<div class="player-retry-actions" aria-label="Herramientas de fuentes">${state.videoUrl?`<button type="button" class="secondary-button" data-player-retry="video">↻ Reintentar vídeo</button><button type="button" class="secondary-button" data-player-diagnose="video">ⓘ Diagnosticar vídeo</button>`:""}${state.radioUrl?`<button type="button" class="secondary-button" data-player-retry="radio">↻ Reintentar radio</button><button type="button" class="secondary-button" data-player-diagnose="radio">ⓘ Diagnosticar radio</button>`:""}</div>`:""}
    <section id="player-diagnostic" class="player-diagnostic" aria-live="polite" hidden></section>
    ${mode==="video-radio" && state.videoUrl && state.radioUrl ? `<div class="player-sync-actions"><label class="radio-delay-control">Retrasar la radio respecto al vídeo<select id="radio-delay"><option value="0" ${state.radioDelaySeconds===0?"selected":""}>Sin retraso</option><option value="3" ${state.radioDelaySeconds===3?"selected":""}>3 segundos</option><option value="5" ${state.radioDelaySeconds===5?"selected":""}>5 segundos</option><option value="10" ${state.radioDelaySeconds===10?"selected":""}>10 segundos</option><option value="15" ${state.radioDelaySeconds===15?"selected":""}>15 segundos</option><option value="20" ${state.radioDelaySeconds===20?"selected":""}>20 segundos</option><option value="30" ${state.radioDelaySeconds===30?"selected":""}>30 segundos</option></select></label><button type="button" class="primary-button" data-playback-action="play-both">▶ Iniciar vídeo + radio</button><button type="button" class="secondary-button" data-playback-action="pause-both">Ⅱ Pausar ambos</button><button type="button" class="secondary-button" data-playback-action="resync-radio">↻ Reajustar radio</button><p class="player-sync-hint">Retraso añadido: <strong>${state.radioDelaySeconds} s</strong>. El ajuste retrasa el inicio de la radio; no mide ni corrige automáticamente el desfase real de la emisión.</p></div>` : ""}

    <section class="player-bottom-dock" id="player-bottom-dock" aria-label="Controles rápidos del reproductor">
      <div class="player-dock-expanded" id="player-dock-expanded" hidden>
        <div class="player-dock-section player-dock-transport">
          <h3>Controles inmediatos</h3>
          <div class="player-dock-transport-grid">
            ${state.videoUrl?`<button type="button" class="secondary-button" data-dock-media="play-video">▶ Vídeo</button><button type="button" class="secondary-button" data-dock-media="pause-video">Ⅱ Vídeo</button>`:""}
            ${state.radioUrl?`<button type="button" class="secondary-button" data-dock-media="play-radio">▶ Radio</button><button type="button" class="secondary-button" data-dock-media="pause-radio">Ⅱ Radio</button>`:""}
            ${state.videoUrl&&state.radioUrl?`<button type="button" class="primary-button" data-dock-media="play-both">▶ Iniciar ambos</button><button type="button" class="secondary-button" data-dock-media="pause-both">Ⅱ Pausar ambos</button><button type="button" class="secondary-button" data-dock-media="resync-radio">↻ Reajustar radio</button>`:""}
          </div>
          <p class="search-disclaimer">Puedes controlar cada señal por separado sin salir de la pantalla del partido.</p>
        </div>
        <div class="player-dock-section">
          <h3>Modo de reproducción</h3>
          <div class="player-dock-modes">
            <button type="button" data-playback-mode="radio" class="${mode==="radio"?"selected":""}">♫ Radio</button>
            <button type="button" data-playback-mode="video-radio" class="${mode==="video-radio"?"selected":""}">▣ + ♫</button>
            <button type="button" data-playback-mode="video-original" class="${mode==="video-original"?"selected":""}">▣ Sonido</button>
            <button type="button" data-playback-mode="video-muted" class="${mode==="video-muted"?"selected":""}">▣ Mudo</button>
          </div>
        </div>
        <div class="player-dock-section">
          <h3>Emisoras favoritas</h3>
          <select id="player-dock-favorite" aria-label="Elegir emisora favorita">
            <option value="">${readLocalList(RADIO_FAVORITES_KEY).length?"Seleccionar favorita…":"Aún no tienes favoritas"}</option>
            ${searchRadioSources("").filter(source=>readLocalList(RADIO_FAVORITES_KEY).includes(source.id)).map(source=>`<option value="${escapeHtml(source.id)}" ${state.selectedRadioSource?.id===source.id?"selected":""}>${escapeHtml(source.name)}</option>`).join("")}
          </select>
        </div>
        <div class="player-dock-volumes">
          <label>Vídeo <input id="player-video-volume" type="range" min="0" max="1" step="0.05" value="${readStoredVolume(VIDEO_VOLUME_KEY)}"></label>
          <label>Radio <input id="player-radio-volume" type="range" min="0" max="1" step="0.05" value="${readStoredVolume(RADIO_VOLUME_KEY)}"></label>
        </div>
        <div class="player-dock-actions">
          <button type="button" class="secondary-button" data-player-dock-directory>Buscar emisoras</button>
          <button type="button" class="secondary-button" data-player-dock-close>Cerrar panel</button>
        </div>
        <p class="search-disclaimer">Los controles de volumen afectan únicamente a las señales directas reproducidas por Mi TV. No controlan el sonido dentro de portales externos.</p>
      </div>
      <button type="button" class="player-dock-toggle" id="player-dock-toggle" aria-expanded="false" aria-controls="player-dock-expanded">
        <span><strong>Controles del partido</strong><small>${mode==="radio"?"Solo radio":mode==="video-radio"?"Vídeo + radio":mode==="video-muted"?"Vídeo sin sonido":"Vídeo original"}</small></span>
        <span class="player-dock-chevron" aria-hidden="true">⌃</span>
      </button>
    </section>
    <p class="player-footnote">La reproducción depende de que el proveedor permita el acceso directo desde Safari/iOS y de los formatos admitidos. HLS puede funcionar de forma nativa en Safari; otros formatos o emisiones protegidas pueden no ser compatibles. Mi TV no puede medir el desfase real entre vídeo y radio: el ajuste de retraso de la radio es manual y orientativo.</p>
  `;
}

function watchView() {
  if (state.watchTab === "player") return playbackView();
  const videoMode = state.watchTab === "video";
  const sources = videoMode ? searchWatchSources({ query: state.watchQuery, sport: state.watchSport }) : searchRadioSources(state.watchQuery);
  const cards = videoMode ? sources.map(source => `
    <article class="watch-source-card">
      <div class="watch-source-top"><span class="watch-source-icon">▶</span><span class="watch-official">✓ Portal oficial</span></div>
      <h2>${escapeHtml(source.name)}</h2>
      <p class="watch-source-meta">${escapeHtml(source.provider)} · ${escapeHtml(source.country)} · ${escapeHtml(source.language)}</p>
      <p class="watch-source-description">${escapeHtml(source.description)}</p>
      <p class="watch-source-access"><strong>Acceso:</strong> ${escapeHtml(source.access)}</p>
      <p class="watch-source-limit"><strong>Disponibilidad:</strong> ${escapeHtml(source.limitation)}</p>
      <a class="watch-open-link" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">Abrir fuente oficial <span>↗</span></a>
      <small class="watch-source-foot">Portal oficial identificado · no confirma la emisión de un partido concreto</small>
    </article>`).join("") : sources.map(source => `
    <article class="watch-source-card radio-source-card">
      <div class="watch-source-top"><span class="watch-source-icon">♫</span><span class="watch-official">✓ Emisora oficial</span></div>
      <h2>${escapeHtml(source.name)}</h2>
      <p class="watch-source-meta">${escapeHtml(source.provider)} · ${escapeHtml(source.scope)} · ${escapeHtml(source.language)}</p>
      <p class="watch-source-description">${escapeHtml(source.description)}</p>
      <p class="watch-source-limit"><strong>Disponibilidad:</strong> ${escapeHtml(source.limitation)}</p>
      <button class="watch-open-link radio-select-player" type="button" data-radio-source="${escapeHtml(source.id)}">Ver opciones de escucha <span>▣</span></button>
      <a class="watch-open-link" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">Abrir portal oficial <span>↗</span></a>
      ${source.sportsProgramUrl ? `<a class="watch-open-link radio-program-link" href="${escapeHtml(source.sportsProgramUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.sportsProgramLabel || "Abrir programa deportivo")} <span>↗</span></a>` : ""}
      <small class="watch-source-foot">Portal oficial identificado · no hay una URL directa de audio autorizada y verificada para insertar en Mi TV.</small>
    </article>`).join("");
  return `
    <section class="welcome-row"><div><p class="eyebrow">RETRANSMISIONES Y FUENTES</p><h1>Ver</h1></div><span class="section-note">CATÁLOGO SEGURO</span></section>
    <div class="watch-mode-tabs" role="tablist" aria-label="Tipo de fuente">
      <button type="button" data-watch-tab="video" class="${videoMode?"selected":""}" aria-selected="${videoMode}">▶ Vídeo</button>
      <button type="button" data-watch-tab="radio" class="${state.watchTab==="radio"?"selected":""}" aria-selected="${state.watchTab==="radio"}">♫ Radio española</button>
      <button type="button" data-watch-tab="player" class="player-tab">▣ Reproductor</button>
    </div>
    <section class="watch-intro"><div class="watch-intro-mark">${videoMode?"▶":"♫"}</div><div><h2>${videoMode?"Encuentra dónde verlo":"Escucha la narración deportiva"}</h2><p>${videoMode?"Directorio de portales oficiales y opciones deportivas. Mi TV te lleva al titular; no suplanta su reproductor ni promete que un partido esté disponible.":"Emisoras nacionales, autonómicas y locales. Abrimos la web oficial de cada medio; no simulamos una señal de audio propia."}</p></div></section>
    <form id="watch-search-form" class="watch-filters">
      <label class="search-input-wrap">${videoMode?"Buscar fuente, canal o deporte":"Buscar emisora, zona o programa"}
        <input id="watch-query" value="${escapeHtml(state.watchQuery)}" placeholder="${videoMode?"Ej. Teledeporte, tenis, fútbol":"Ej. Marbella, Andalucía, RNE"}">
      </label>
      ${videoMode?`<label class="filter-label">Deporte
        <select id="watch-sport">
          <option value="all" ${state.watchSport==="all"?"selected":""}>Todos los deportes</option>
          <option value="football" ${state.watchSport==="football"?"selected":""}>Fútbol</option>
          <option value="basketball" ${state.watchSport==="basketball"?"selected":""}>Baloncesto</option>
          <option value="tennis" ${state.watchSport==="tennis"?"selected":""}>Tenis</option>
          <option value="cycling" ${state.watchSport==="cycling"?"selected":""}>Ciclismo</option>
          <option value="other" ${state.watchSport==="other"?"selected":""}>Otros deportes</option>
        </select>
      </label>`:""}
      <button class="primary-button search-submit" type="submit">Aplicar filtros</button>
    </form>
    <section class="section-block"><div class="section-heading"><h2>${videoMode?"Fuentes de vídeo":"Emisoras deportivas"}</h2><span class="section-note">${sources.length} RESULTADOS</span></div>
      <div class="watch-source-list">${cards || '<p class="sports-hint">No hay resultados que coincidan. Prueba con otro término.</p>'}</div>
    </section>

    ${videoMode ? `
    <section class="section-block iptv-playlists-section">
      <div class="section-heading"><div><p class="eyebrow">CANALES EN ABIERTO</p><h2>TDTChannels</h2></div><span class="section-note">SIN SUSCRIPCIÓN</span></div>
      <p class="sports-hint">Carga la lista de TDTChannels y Mi TV mostrará sus canales en abierto para que elijas uno. Si Safari bloquea la lectura desde el origen (CORS), importa el archivo M3U desde Archivos. No se inicia la reproducción automáticamente.</p>
      <div class="iptv-playlist-list">${searchIptvPlaylists(state.watchQuery).map(playlist => `
        <article class="watch-source-card iptv-playlist-card">
          <div class="watch-source-top"><span class="watch-source-icon">▤</span><span class="watch-official">✓ Canales en abierto</span></div>
          <h3>${escapeHtml(playlist.name)}</h3>
          <p class="watch-source-meta">${escapeHtml(playlist.provider)} · ${escapeHtml(playlist.region)} · ${escapeHtml(playlist.language)}</p>
          <p class="watch-source-description">${escapeHtml(playlist.description)}</p>
          <p class="watch-source-limit"><strong>Importante:</strong> ${escapeHtml(playlist.note)}</p>
          <button class="watch-open-link iptv-load-playlist" type="button" data-iptv-load="${escapeHtml(playlist.id)}" ${state.iptvLoadingId===playlist.id?"disabled":""}>${state.iptvLoadingId===playlist.id?"Cargando canales…":"▶ Cargar canales en Mi TV"}</button>
          <a class="watch-playlist-catalog" href="${escapeHtml(playlist.catalogUrl)}" target="_blank" rel="noopener noreferrer">Ver catálogo y proyecto de origen</a>
        </article>`).join("") || '<p class="sports-hint">No hay listas en abierto que coincidan con la búsqueda.</p>'}</div>
      <p class="search-disclaimer">Mi TV enlaza el archivo original de TDTChannels: no aloja canales, no convierte emisiones privadas y no garantiza que cada stream esté activo en España.</p>
    </section>` : ""}
    <section class="watch-safety-note"><strong>Información importante</strong><p>${videoMode?"“Portal oficial” identifica al titular o distribuidor legítimo, no confirma que una competición concreta esté emitiéndose ahora. Los derechos y territorios pueden cambiar.":"Las emisoras pueden emitir programación general cuando no hay partidos. La disponibilidad de cada narración depende de la parrilla, los derechos y posibles restricciones territoriales."} Mi TV no extrae enlaces privados ni sortea bloqueos, DRM o suscripciones.</p></section>`;
}
function homeView() {
  return `
    <section class="welcome-row">
      <div><p class="eyebrow">TU CENTRO DEPORTIVO</p><h1>Todo el deporte.<br><span class="muted-heading">En un solo lugar.</span></h1></div>
      <span class="live-indicator"><i></i> FUENTES PÚBLICAS</span>
    </section>
    <section class="feature-card" aria-labelledby="feature-title">
      <div class="feature-glow"></div><div class="feature-content">
        <span class="feature-kicker">MI TV · DEPORTE Y ACTUALIDAD</span>
        <h2 id="feature-title">Tu próxima emoción<br>empieza aquí.</h2>
        <p>Consulta eventos deportivos, fechas y fuentes de información en un solo sitio.</p>
        <button class="primary-button" type="button" data-go="agenda">Explorar agenda <span>→</span></button>
      </div><div class="feature-ball" aria-hidden="true">⚽</div>
    </section>
    ${homeExtrasMarkup()}
    ${state.homeOrder.map(block => block === "favoritos" ? favoritesBlockMarkup() : block === "gratis" ? freeBlockMarkup() : block === "quiz" ? quizBlockMarkup() : block === "noticias" ? newsSectionMarkup() : sportsPanelMarkup()).join("")}
    ${stadiumOverlayMarkup()}
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">A TU MANERA</p><h2>Tu deporte, tu centro</h2></div><span class="section-note">MI TV</span></div>
      <div class="quick-grid">
        <button class="quick-card" data-go="agenda"><span class="quick-icon green">▦</span><strong>Agenda</strong><small>Próximos eventos</small></button>
        <button class="quick-card" data-go="search"><span class="quick-icon blue">⌕</span><strong>Buscar</strong><small>Equipos y deportes</small></button>
        <button class="quick-card" data-go="watch"><span class="quick-icon purple">▷</span><strong>Ver</strong><small>Opciones autorizadas</small></button>
        <button class="quick-card" data-go="more"><span class="quick-icon orange">✦</span><strong>Alertas</strong><small>Avisos de tus equipos</small></button>
      </div>
    </section>
    <section class="section-block coming-section"><div class="section-heading"><div><p class="eyebrow">YA EN MI TV</p><h2>La experiencia Mi TV</h2></div><span class="section-note">0.12.2</span></div>
      <p class="muted-copy">Nuevo en 0.12.2: aviso «gratis en DAZN con registro» en «Dónde verlo» y en el filtro «Solo gratis en España» para la Premier League (26, 27, 29 y 30-12-2026, jornadas 17 y 18) y la Liga Endesa (27 y 30-12-2026), verificado en DAZN/ACB y con caducidad al terminar cada día. Y lo de antes: mapa de estadios con distancias en línea recta desde Marbella y ruta en Mapas/Google, y entradas oficiales de 14 clubes verificadas (en Inicio y en Más; Marbella FC declarado sin portal verificado). Y lo de antes: Quiniela y Quinigol con resultados oficiales de Loterías y Apuestas del Estado (intento de lectura de su página oficial y enlace oficial siempre visible), efemérides ampliadas con aniversarios («hace X años») y próximas fechas, e historia y palmarés verificados de Málaga CF y Unicaja en Modo Club. Y lo de antes: tarjeta de próximos partidos compartible con acceso directo para atajo de iOS, segunda pantalla de estadísticas, resumen hablado del día, tu temporada en PDF y avisos locales con el límite push de iOS declarado sin fingir servidor. Y lo de antes: radio legal por partido, modo derbi, alertas de fichajes, jugadores favoritos, agenda del finde por WhatsApp, partidos por canal, calendario de temporada, estadísticas en directo, provisional en vivo y nuevas competiciones: Segunda Federación, ASOBAL, UFC, LPGA y NWSL. Y lo de antes: aviso previo, goleadores, modo Málaga CF y Unicaja y efemérides verificadas. Y como siempre: competiciones y clasificaciones, perfiles, dónde verlo por vías autorizadas y radio deportiva española.</p>
      <div class="quick-grid">
        <button class="quick-card" data-go="agenda"><span class="quick-icon green">▦</span><strong>Competiciones</strong><small>Agenda y clasificaciones</small></button>
        <button class="quick-card" data-go="search"><span class="quick-icon blue">⌕</span><strong>Perfiles</strong><small>Equipos y deportistas</small></button>
        <button class="quick-card" data-go="watch"><span class="quick-icon purple">▷</span><strong>Dónde verlo</strong><small>Vídeo autorizado y radio</small></button>
        <button class="quick-card" data-go="more"><span class="quick-icon orange">✦</span><strong>Alertas</strong><small>Avisos de tus equipos</small></button>
      </div>
      <div class="status-line"><span class="status-dot"></span> Agenda conectada a fuentes deportivas públicas; si una fuente no facilita un dato, la app lo declara y no lo inventa</div>
    </section>`;
}
function render() {
  applyThemeMode();
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.dataset.night = state.nightMode ? "on" : "off";
  document.documentElement.dataset.text = state.textSize;
  document.documentElement.dataset.contrast = state.contrast;
  const app = document.querySelector("#app");
  // render() reconstruye todo el DOM: sin esto, cualquier refresco cortaba
  // el vídeo/radio en reproducción y robaba el foco del teclado/lector.
  const mediaSnapshot = ["#mi-tv-video", "#mi-tv-audio"].map(selector => {
    const media = app.querySelector(selector);
    return media ? { selector, src: media.getAttribute("src"), time: media.currentTime,
      paused: media.paused, ended: media.ended, duration: media.duration } : null;
  }).filter(Boolean);
  const focusedId = document.activeElement?.id || null;
  const content = state.active === "home" ? homeView()
    : state.active === "agenda" ? agendaView()
    : state.active === "search" ? searchView()
    : state.active === "more" ? moreView()
    : state.active === "watch" ? watchView()
    : state.active === "club" ? clubView()
    : homeView();
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="Mi TV, inicio" data-go="home"><span class="brand-mark">M</span><span>mi<span class="brand-accent">TV</span></span></a>
        <div class="topbar-actions"><button class="icon-button" type="button" aria-label="Buscar" data-go="search">⌕</button><button class="avatar-button" type="button" aria-label="Mi perfil" data-go="more">JT</button></div>
      </header>
      <main class="main-content">${content}</main>
      <div id="match-toast-region" class="match-toast-region" aria-live="polite" aria-relevant="additions"></div>
      <nav class="bottom-nav" aria-label="Navegación principal">
        ${navigation.map(item => `<button class="nav-item ${state.active === item.id ? "active" : ""}" type="button" data-go="${item.id}" ${state.active === item.id ? 'aria-current="page"' : ""}><span class="nav-icon">${item.icon}</span><span>${item.label}</span></button>`).join("")}
      </nav>
    </div>`;
  renderMatchToasts();
  app.querySelectorAll("[data-bar-width]").forEach(bar => {
    const width = Number(bar.dataset.barWidth);
    bar.style.width = `${Number.isFinite(width) ? Math.max(0, Math.min(100, width)) : 0}%`;
  });
  app.querySelectorAll("img[data-hide-on-error]").forEach(image => {
    image.addEventListener("error", () => { image.hidden = true; }, { once: true });
  });
  app.querySelector("#toggle-alerts")?.addEventListener("click",toggleAlerts);
  app.querySelectorAll("[data-prematch-lead]").forEach(button=>button.addEventListener("click",()=>{
    state.preMatchLead=normalizePreMatchLead(button.dataset.prematchLead);
    savePreMatchLead(state.preMatchLead);
    render();
    checkFavoriteAlerts().catch(error => console.warn("No se pudieron comprobar los avisos:", error));
  }));
  app.querySelectorAll("[data-watch-tab]").forEach(button=>button.addEventListener("click",()=>{state.watchTab=button.dataset.watchTab;state.watchQuery="";render();}));
  app.querySelector("#watch-search-form")?.addEventListener("submit",event=>{event.preventDefault();state.watchQuery=app.querySelector("#watch-query")?.value||"";state.watchSport=app.querySelector("#watch-sport")?.value||state.watchSport;render();});
  app.querySelectorAll("[data-iptv-load]").forEach(button=>button.addEventListener("click",async()=>{
    const playlist=searchIptvPlaylists("").find(item=>item.id===button.dataset.iptvLoad);
    if(!playlist)return;
    state.iptvLoadingId=playlist.id;state.iptvLoadedName=playlist.name;state.iptvImportError="";render();
    try{
      const response=await fetchWithTimeout(playlist.url,{headers:{Accept:"application/x-mpegURL, application/vnd.apple.mpegurl, text/plain"}},20000);
      if(!response.ok)throw new Error("La lista no está disponible ahora (HTTP "+response.status+").");
      const text=await response.text();
      if(text.length>10*1024*1024)throw new Error("La lista supera el límite de 10 MB para proteger el iPhone.");
      const parsed=parseM3U(text);
      if(!parsed.channels.length)throw new Error("La lista respondió, pero no contiene canales HTTPS reproducibles o el servidor impide leerla desde Safari.");
      state.iptvImportedChannels=parsed.channels;state.iptvRejectedCount=parsed.rejected;state.iptvTruncatedCount=parsed.truncated||0;state.iptvImportError="";
      state.watchTab="player";state.playbackMode="video";savePlaybackMode(state.playbackMode);
    }catch(error){state.iptvImportError=(error.message||"No se pudo cargar la lista.")+" Si el servidor bloquea el acceso desde Safari (CORS), prueba otra lista o impórtala desde Archivos.";}
    finally{state.iptvLoadingId="";render();}
  }));
  app.querySelector("#iptv-m3u-file")?.addEventListener("change",async event=>{
    const file=event.target.files?.[0];
    if(!file)return;
    try{
      if(file.size>10*1024*1024)throw new Error("El archivo supera el límite local de 10 MB.");
      const parsed=parseM3U(await file.text());
      if(!parsed.channels.length)throw new Error("No se encontraron canales con direcciones HTTPS reproducibles en el archivo.");
      state.iptvImportedChannels=parsed.channels;
      state.iptvRejectedCount=parsed.rejected;
      state.iptvTruncatedCount=parsed.truncated||0;
      state.iptvImportError="";
    }catch(error){state.iptvImportError=error.message||"No se pudo leer la lista M3U.";}
    render();
  });
  app.querySelectorAll("[data-iptv-channel]").forEach(button=>button.addEventListener("click",()=>{
    const channel=state.iptvImportedChannels[Number(button.dataset.iptvChannel)];
    if(!channel)return;
    state.videoUrl=channel.url;
    state.playbackMode="video";savePlaybackMode(state.playbackMode);
    state.playbackError="";
    render();
  }));
  app.querySelector("[data-iptv-clear]")?.addEventListener("click",()=>{
    state.iptvImportedChannels=[];state.iptvRejectedCount=0;state.iptvTruncatedCount=0;state.iptvImportError="";render();
  });
  app.querySelectorAll("[data-radio-source]").forEach(button=>button.addEventListener("click",()=>{
    const source=searchRadioSources("").find(item=>item.id===button.dataset.radioSource);
    if(!source)return;
    state.selectedRadioSource=source;state.radioUrl="";
    rememberRadioSource(source.id);
    state.showRadioPortal=false;
    state.watchTab="player";
    state.playbackMode="radio";savePlaybackMode(state.playbackMode);
    state.playbackError="";
    render();
  }));
  app.querySelector("[data-radio-portal-toggle]")?.addEventListener("click",()=>{state.showRadioPortal=!state.showRadioPortal;render();});
  const updatePlayerMatchCard=()=>{
    const event=(state.sportsResult?.events||[]).find(item=>playerEventKey(item)===state.playerEventKey)||null;
    const card=app.querySelector("#player-match-card");
    if(card)card.innerHTML=playerMatchOverlayMarkup(event);
    const picker=app.querySelector("#player-match-pick");
    if(picker)picker.value=state.playerEventKey;
  };
  const refreshPlayerMatch=async()=>{
    if(playerMatchPolling||document.visibilityState!=="visible"||state.active!=="watch"||state.watchTab!=="player"||!state.playerEventKey)return;
    const selected=(state.sportsResult?.events||[]).find(item=>playerEventKey(item)===state.playerEventKey);
    if(!selected||!["live","scheduled"].includes(selected.status))return;
    playerMatchPolling=true;
    try{
      const result=await sportsServices.sports.getAgenda({from:state.selectedDate,to:addDays(state.selectedDate,29),sport:"all"});
      const latest=result.events.find(item=>playerEventKey(item)===state.playerEventKey);
      const providerStatus=result.providers.find(provider=>provider.id===state.playerEventKey.split(":")[0]);
      if(providerStatus?.status==="ok")state.playerMatchCheckedAt=providerStatus.checkedAt||result.checkedAt||state.playerMatchCheckedAt;
      if(latest){
        state.sportsResult={...state.sportsResult,events:[...state.sportsResult.events.filter(item=>playerEventKey(item)!==state.playerEventKey),latest],providers:result.providers,checkedAt:result.checkedAt,warnings:result.warnings};
        updatePlayerMatchCard();
        await checkFavoriteAlerts();
      }else{
        const card=app.querySelector("#player-match-card");
        if(card)card.insertAdjacentHTML("beforeend",'<p class="player-match-warning">La fuente no ha devuelto este encuentro en la última consulta. Conservamos el último dato conocido.</p>');
      }
    }catch(error){
      const card=app.querySelector("#player-match-card");
      if(card)card.insertAdjacentHTML("beforeend",'<p class="player-match-warning">No se pudo actualizar. Se conserva el último dato disponible.</p>');
      console.warn("No se pudo actualizar el marcador:",error);
    }finally{playerMatchPolling=false;}
  };
  app.querySelector("#player-match-card")?.addEventListener("click",event=>{if(event.target.closest("[data-player-match-refresh]"))refreshPlayerMatch();});
  if(playerMatchPoller)clearInterval(playerMatchPoller);
  playerMatchPoller=setInterval(refreshPlayerMatch,60000);
  const playerMatchPick=app.querySelector("#player-match-pick");
  playerMatchPick?.addEventListener("change",()=>{
    state.playerEventKey=playerMatchPick.value;
    const event=(state.sportsResult?.events||[]).find(item=>playerEventKey(item)===state.playerEventKey)||null;
    state.playerMatchCheckedAt=state.sportsResult?.providers?.find(provider=>provider.id===event?.providerId)?.checkedAt||state.sportsResult?.checkedAt||null;
    const card=app.querySelector("#player-match-card");
    if(card)card.innerHTML=playerMatchOverlayMarkup(event);
  });
  const playerDock=app.querySelector("#player-bottom-dock");
  const dockToggle=app.querySelector("#player-dock-toggle");
  const dockPanel=app.querySelector("#player-dock-expanded");
  let dockHideTimer=null;
  const clearDockHideTimer=()=>{
    if(dockHideTimer){clearTimeout(dockHideTimer);dockHideTimer=null;}
  };
  const revealPlayerDock=()=>{
    if(!playerDock)return;
    clearDockHideTimer();
    playerDock.classList.remove("is-auto-hidden");
    playerDock.setAttribute("aria-hidden","false");
    playerDock.removeAttribute("inert");
  };
  const schedulePlayerDockHide=()=>{
    clearDockHideTimer();
    if(!playerDock||!dockToggle||!dockPanel)return;
    const video=app.querySelector("#mi-tv-video");
    if(!video||video.paused||video.ended||dockToggle.getAttribute("aria-expanded")==="true")return;
    if(playerDock.contains(document.activeElement))return;
    dockHideTimer=setTimeout(()=>{
      if(video.paused||video.ended||dockToggle.getAttribute("aria-expanded")==="true"||playerDock.contains(document.activeElement))return;
      playerDock.classList.add("is-auto-hidden");
      playerDock.setAttribute("aria-hidden","true");
      playerDock.setAttribute("inert","");
    },3500);
  };
  const setDockOpen=open=>{
    if(!playerDock||!dockToggle||!dockPanel)return;
    playerDock.classList.toggle("is-open",open);
    dockPanel.hidden=!open;
    dockToggle.setAttribute("aria-expanded",String(open));
    if(open)revealPlayerDock();
    else schedulePlayerDockHide();
  };
  dockToggle?.addEventListener("click",()=>setDockOpen(dockToggle.getAttribute("aria-expanded")!=="true"));
  const playerStage=app.querySelector(".player-stage");
  const cinemaButton=app.querySelector("[data-player-cinema]");
  const setCinemaMode=enabled=>{
    if(!playerStage||!cinemaButton)return;
    playerStage.classList.toggle("player-cinema-mode",enabled);
    cinemaButton.setAttribute("aria-pressed",String(enabled));
    cinemaButton.textContent=enabled?"✕ Salir de cine":"▣ Modo cine";
    cinemaButton.setAttribute("aria-label",enabled?"Salir del modo cine":"Activar modo cine");
    if(enabled){revealPlayerDock();schedulePlayerDockHide();}
    else{revealPlayerDock();clearDockHideTimer();}
  };
  cinemaButton?.addEventListener("click",()=>setCinemaMode(!playerStage?.classList.contains("player-cinema-mode")));
  playerStage?.addEventListener("pointerdown",()=>{
    revealPlayerDock();
    const video=app.querySelector("#mi-tv-video");
    if(video&&!video.paused&&!video.ended)schedulePlayerDockHide();
  });
  const playerStatus=app.querySelector("#player-status");
  const setPlayerStatus=(message,tone="info")=>{
    if(!playerStatus)return;
    playerStatus.textContent=message;
    playerStatus.dataset.state=tone;
  };
  const mediaErrorMessage=media=>{
    const code=media?.error?.code;
    if(code===1)return "Reproducción cancelada.";
    if(code===2)return "Error de red al recibir la emisión. Comprueba tu conexión o la dirección.";
    if(code===3)return "No se puede decodificar este formato multimedia en Safari.";
    if(code===4)return "Fuente no compatible o formato no admitido por el navegador.";
    return "No se ha podido reproducir la fuente. Comprueba el enlace y su disponibilidad.";
  };
  const bindMediaStatus=(media,label)=>{
    if(!media)return;
    media.addEventListener("loadstart",()=>setPlayerStatus(label+": conectando con la fuente…","loading"));
    media.addEventListener("loadedmetadata",()=>setPlayerStatus(label+": fuente detectada; esperando reproducción.","ready"));
    media.addEventListener("canplay",()=>setPlayerStatus(label+": lista para reproducir.","ready"));
    media.addEventListener("playing",()=>setPlayerStatus(label+": reproduciendo.","playing"));
    media.addEventListener("waiting",()=>setPlayerStatus(label+": esperando datos de la emisión…","loading"));
    media.addEventListener("stalled",()=>setPlayerStatus(label+": la recepción se ha detenido temporalmente.","loading"));
    media.addEventListener("pause",()=>{if(!media.ended)setPlayerStatus(label+": pausada.","paused");});
    media.addEventListener("ended",()=>setPlayerStatus(label+": reproducción finalizada.","ended"));
    media.addEventListener("error",()=>setPlayerStatus(mediaErrorMessage(media),"error"));
  };
  app.querySelectorAll("[data-player-diagnose]").forEach(button=>button.addEventListener("click",()=>{
    const kind=button.dataset.playerDiagnose;
    const label=kind==="video"?"Vídeo":"Radio";
    const media=app.querySelector(kind==="video"?"#mi-tv-video":"#mi-tv-audio");
    const url=kind==="video"?state.videoUrl:state.radioUrl;
    const panel=app.querySelector("#player-diagnostic");
    if(!panel||!media||!url)return;
    let parsed=null;
    try{parsed=new URL(url);}catch{}
    const extension=parsed?.pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()||"sin extensión reconocible";
    const formats={mp4:"Vídeo MP4",m3u8:"Lista HLS",mp3:"Audio MP3",aac:"Audio AAC",m4a:"Audio M4A",ogg:"Audio OGG",webm:"WebM"};
    const code=media.error?.code||0;
    const errors={1:"La reproducción fue cancelada.",2:"El navegador informa de un error de red.",3:"El navegador no pudo decodificar los datos.",4:"El recurso o formato no es compatible."};
    const network=["Sin solicitud","En espera","Descargando","No hay más datos disponibles"];
    const ready=["Sin datos","Metadatos disponibles","Datos actuales disponibles","Se pueden reproducir algunos datos","Se puede reproducir hasta el final sin interrupción"];
    const findings=[];
    if(!parsed)findings.push("La dirección no se puede interpretar como URL.");
    else if(parsed.protocol!=="https:")findings.push("La dirección no usa HTTPS.");
    else findings.push("La dirección tiene sintaxis HTTPS válida.");
    findings.push("Formato detectado: "+(formats[extension]||extension)+".");
    if(!navigator.onLine)findings.push("El dispositivo indica que no tiene conexión a Internet.");
    else findings.push("El dispositivo indica que está conectado a Internet; esto no garantiza acceso al servidor.");
    findings.push("Estado de red del reproductor: "+(network[media.networkState]||"desconocido")+".");
    findings.push("Datos multimedia: "+(ready[media.readyState]||"estado desconocido")+".");
    if(code)findings.push("Error del navegador: "+(errors[code]||"código "+code));
    else if(media.readyState>=2)findings.push("El navegador ha recibido datos multimedia.");
    else findings.push("Todavía no hay datos suficientes para confirmar la reproducción.");
    findings.push("No se puede confirmar desde aquí si el servidor exige permisos, bloquea el acceso, aplica restricciones territoriales o rechaza solicitudes externas.");
    panel.hidden=false;
    panel.innerHTML="<strong>Diagnóstico de "+label+"</strong><ul>"+findings.map(item=>"<li>"+escapeHtml(item)+"</li>").join("")+"</ul>";
    panel.scrollIntoView({behavior:"smooth",block:"nearest"});
  }));
  app.querySelectorAll("[data-player-retry]").forEach(button=>button.addEventListener("click",async()=>{
    const kind=button.dataset.playerRetry;
    const media=app.querySelector(kind==="video"?"#mi-tv-video":"#mi-tv-audio");
    if(!media)return;
    setPlayerStatus((kind==="video"?"Vídeo":"Radio")+": reintentando conexión…","loading");
    try{
      media.pause();
      media.load();
      await media.play();
      setPlayerStatus((kind==="video"?"Vídeo":"Radio")+": reproduciendo.","playing");
    }catch(error){
      if(error?.name==="NotAllowedError")setPlayerStatus("El navegador ha bloqueado el inicio automático. Pulsa reproducir en los controles multimedia.","ready");
      else setPlayerStatus("No se ha podido iniciar la fuente. Comprueba la conexión y vuelve a intentarlo.","error");
    }
  }));
  const playerVideo=app.querySelector("#mi-tv-video");
  if(playerVideo)playerVideo.volume=readStoredVolume(VIDEO_VOLUME_KEY);
  const playerAudio=app.querySelector("#mi-tv-audio");
  if(playerAudio)playerAudio.volume=readStoredVolume(RADIO_VOLUME_KEY);
  bindMediaStatus(playerVideo,"Vídeo");
  bindMediaStatus(playerAudio,"Radio");
  playerVideo?.addEventListener("playing",schedulePlayerDockHide);
  playerVideo?.addEventListener("pause",revealPlayerDock);
  playerVideo?.addEventListener("ended",revealPlayerDock);
  playerVideo?.addEventListener("error",revealPlayerDock);
  app.querySelectorAll("[data-dock-media]").forEach(button=>button.addEventListener("click",async()=>{
    const action=button.dataset.dockMedia;
    const video=app.querySelector("#mi-tv-video");
    const audio=app.querySelector("#mi-tv-audio");
    const status=app.querySelector("#player-status");
    const media=action.endsWith("video")?video:action.endsWith("radio")?audio:null;
    const label=action.endsWith("video")?"Vídeo":"Radio";
    if(action==="play-video"||action==="play-radio"){
      if(!media)return;
      try{await media.play();setPlayerStatus(label+": reproduciendo.","playing");}
      catch(error){setPlayerStatus(error?.name==="NotAllowedError"?"Safari necesita que pulses reproducir en los controles de la señal.":label+": no se ha podido iniciar; revisa la fuente.","error");}
      return;
    }
    if(action==="pause-video"||action==="pause-radio"){
      if(!media)return;media.pause();setPlayerStatus(label+": pausada.","paused");return;
    }
    if(action==="pause-both"){
      if(radioStartTimer){clearTimeout(radioStartTimer);radioStartTimer=null;}
      video?.pause();audio?.pause();setPlayerStatus("Vídeo y radio pausados.","paused");return;
    }
    if(action==="resync-radio"){
      if(!audio){setPlayerStatus("No hay una señal directa de radio cargada.","ready");return;}
      if(radioStartTimer){clearTimeout(radioStartTimer);radioStartTimer=null;}
      audio.pause();
      const resume=async()=>{radioStartTimer=null;try{await audio.play();setPlayerStatus("Radio reanudada. Comprueba la sincronía; Mi TV no mide el desfase real.","playing");}catch{setPlayerStatus("Pulsa reproducir en los controles de radio para reanudarla.","ready");}};
      if(state.radioDelaySeconds){setPlayerStatus("Radio pausada; reanudación en "+state.radioDelaySeconds+" segundos.","loading");radioStartTimer=setTimeout(resume,state.radioDelaySeconds*1000);}else await resume();
      return;
    }
    if(action==="play-both"){
      if(radioStartTimer){clearTimeout(radioStartTimer);radioStartTimer=null;}
      if(!video||!audio){setPlayerStatus("Falta cargar el vídeo o la radio.","error");return;}
      try{await video.play();}catch{setPlayerStatus("No se ha podido iniciar el vídeo. Comprueba sus controles.","error");return;}
      if(state.radioDelaySeconds){setPlayerStatus("Vídeo iniciado; radio en "+state.radioDelaySeconds+" segundos.","loading");radioStartTimer=setTimeout(async()=>{radioStartTimer=null;try{await audio.play();setPlayerStatus("Ambas señales iniciadas. El retraso es orientativo, no una sincronización automática.","playing");}catch{setPlayerStatus("Pulsa reproducir en los controles de radio para iniciar el audio.","ready");}},state.radioDelaySeconds*1000);}
      else{try{await audio.play();setPlayerStatus("Vídeo y radio iniciados sin retraso añadido.","playing");}catch{setPlayerStatus("Vídeo iniciado; Safari requiere iniciar la radio manualmente.","ready");}}
    }
  }));
  app.querySelector("[data-player-dock-close]")?.addEventListener("click",()=>setDockOpen(false));
  app.querySelector("[data-player-dock-directory]")?.addEventListener("click",()=>{
    state.watchTab="radio";state.watchQuery="";render();
  });
  app.querySelector("#player-dock-favorite")?.addEventListener("change",event=>{
    const source=searchRadioSources("").find(item=>item.id===event.target.value);
    if(!source)return;
    state.selectedRadioSource=source;state.radioUrl="";rememberRadioSource(source.id);state.showRadioPortal=false;state.playbackMode="radio";savePlaybackMode(state.playbackMode);render();
  });
  app.querySelector("#player-video-volume")?.addEventListener("input",event=>{
    const media=app.querySelector("#mi-tv-video");if(media)media.volume=Number(event.target.value);writeStoredVolume(VIDEO_VOLUME_KEY,event.target.value);
  });
  app.querySelector("#player-radio-volume")?.addEventListener("input",event=>{
    const media=app.querySelector("#mi-tv-audio");if(media)media.volume=Number(event.target.value);writeStoredVolume(RADIO_VOLUME_KEY,event.target.value);
  });

  app.querySelector("#player-radio-pick")?.addEventListener("change",event=>{
    const source=searchRadioSources("").find(item=>item.id===event.target.value);
    if(!source)return;
    state.selectedRadioSource=source;state.radioUrl="";
    state.showRadioPortal=false;
    state.playbackMode="radio";savePlaybackMode(state.playbackMode);
    state.playbackError="";
    render();
  });
  app.querySelector("[data-player-radio-favorite]")?.addEventListener("click",()=>{
    const source=state.selectedRadioSource;
    if(!source)return;
    const favorites=readLocalList(RADIO_FAVORITES_KEY);
    writeLocalList(RADIO_FAVORITES_KEY,favorites.includes(source.id)?favorites.filter(id=>id!==source.id):[...favorites,source.id]);
    render();
  });
  app.querySelector("[data-player-clear-radio]")?.addEventListener("click",()=>{
    state.selectedRadioSource=null;state.showRadioPortal=false;render();
  });
  app.querySelector("[data-player-browse-radio]")?.addEventListener("click",()=>{
    state.watchTab="radio";state.watchQuery="";render();
  });
  app.querySelector("[data-player-browse-video]")?.addEventListener("click",()=>{
    state.watchTab="video";state.watchQuery="";render();
  });

  app.querySelectorAll("[data-playback-mode]").forEach(button=>button.addEventListener("click",()=>{state.playbackMode=button.dataset.playbackMode;savePlaybackMode(state.playbackMode);state.playbackError="";render();}));
  app.querySelector("#radio-delay")?.addEventListener("change",event=>{state.radioDelaySeconds=Number(event.target.value)||0;saveRadioDelay(state.radioDelaySeconds);const hint=app.querySelector(".player-sync-hint");if(hint)hint.innerHTML=`Retraso añadido: <strong>${state.radioDelaySeconds} s</strong>. El ajuste retrasa el inicio de la radio; no mide ni corrige automáticamente el desfase real de la emisión.`;});
  app.querySelector('[data-playback-action="play-both"]')?.addEventListener("click",()=>{
    if(radioStartTimer)clearTimeout(radioStartTimer);
    const video=app.querySelector("#mi-tv-video");
    const audio=app.querySelector("#mi-tv-audio");
    const status=app.querySelector("#player-status");
    const videoPlay=video?.play();
    if(state.radioDelaySeconds>0){
      if(status)status.textContent="Vídeo iniciado. La radio comenzará dentro de "+state.radioDelaySeconds+" segundos.";
      radioStartTimer=setTimeout(()=>{
        radioStartTimer=null;
        audio?.play().then(()=>{if(status)status.textContent="Vídeo y radio iniciados. El retraso aplicado es orientativo; comprueba la sincronía y reajusta si hace falta.";}).catch(()=>{if(status)status.textContent="Safari ha bloqueado el inicio retardado de la radio. Pulsa reproducir en sus controles.";});
      },state.radioDelaySeconds*1000);
      Promise.resolve(videoPlay).catch(()=>{if(status)status.textContent="No se pudo iniciar el vídeo. Comprueba el enlace.";});
    }else{
      const audioPlay=audio?.play();
      Promise.all([videoPlay,audioPlay].filter(Boolean)).then(()=>{if(status)status.textContent="Vídeo y radio reproduciéndose sin retraso añadido.";}).catch(()=>{if(status)status.textContent="Safari ha bloqueado una de las reproducciones o la fuente no está disponible. Prueba los controles de cada señal.";});
    }
  });
app.querySelector('[data-playback-action="resync-radio"]')?.addEventListener("click",()=>{
    if(radioStartTimer){clearTimeout(radioStartTimer);radioStartTimer=null;}
    const audio=app.querySelector("#mi-tv-audio");
    const status=app.querySelector("#player-status");
    if(!audio){if(status)status.textContent="No hay una señal directa de radio cargada para reajustar.";return;}
    audio.pause();
    const delay=state.radioDelaySeconds;
    if(status)status.textContent=delay?`Radio pausada. Se reanudará en ${delay} segundos; el vídeo seguirá reproduciéndose.`:"Radio pausada. Reanudando ahora; el vídeo seguirá reproduciéndose.";
    const resume=()=>{radioStartTimer=null;audio.play().then(()=>{if(status)status.textContent="Radio reanudada. Comprueba si la narración queda sincronizada; Mi TV no puede medir el desfase real.";}).catch(()=>{if(status)status.textContent="El navegador ha bloqueado la reanudación automática. Pulsa reproducir en los controles de radio.";});};
    if(delay)radioStartTimer=setTimeout(resume,delay*1000);else resume();
  });
  app.querySelector('[data-playback-action="pause-both"]')?.addEventListener("click",()=>{
    if(radioStartTimer){clearTimeout(radioStartTimer);radioStartTimer=null;}
    app.querySelector("#mi-tv-video")?.pause();
    app.querySelector("#mi-tv-audio")?.pause();
    const status=app.querySelector("#player-status");if(status)status.textContent="Vídeo y radio pausados.";
  });
  app.querySelector("[data-player-fullscreen]")?.addEventListener("click",()=>{
    const video=app.querySelector("#mi-tv-video");
    const status=app.querySelector("#player-status");
    if(!video){if(status)status.textContent="No hay ningún vídeo cargado.";return;}
    try{
      if(typeof video.webkitEnterFullscreen==="function"){video.webkitEnterFullscreen();return;}
      if(typeof video.requestFullscreen==="function"){video.requestFullscreen().catch(()=>{if(status)status.textContent="No se pudo activar la pantalla completa en este navegador.";});return;}
      if(status)status.textContent="Este navegador no ofrece pantalla completa integrada. Usa el control del propio vídeo.";
    }catch{if(status)status.textContent="No se pudo activar la pantalla completa. Usa el control del propio vídeo.";}
  });
  app.querySelector("#playback-source-form")?.addEventListener("submit",event=>{
    event.preventDefault();
    const video=app.querySelector("#player-video-url")?.value.trim()||"";
    const radio=app.querySelector("#player-radio-url")?.value.trim()||"";
    const valid=url=>{if(!url)return true;try{return new URL(url).protocol==="https:";}catch{return false;}};
    if(!valid(video)||!valid(radio)){state.playbackError="Por seguridad, utiliza enlaces HTTPS válidos. No se admiten direcciones locales ni protocolos ejecutables.";render();return;}
    state.videoUrl=video;state.radioUrl=radio;state.playbackError="";
    if(video||radio){state.watchTab="player";}
    render();
  });
  app.querySelector("#refresh-alert-events")?.addEventListener("click",refreshSports);
  app.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => {
    state.active = button.dataset.go;
    render();
    if (state.active === "agenda" && !state.sportsResult) refreshSports();
  }));
  app.querySelectorAll("[data-search-type]").forEach(b=>b.addEventListener("click",()=>{state.searchType=b.dataset.searchType;state.searchResult=null;state.searchError=null;state.competitionResult=null;state.competitionError=null;render();}));
  app.querySelector("#sports-search-form")?.addEventListener("submit",e=>{e.preventDefault();state.searchQuery=app.querySelector("#sports-search-query")?.value||"";state.searchSport=app.querySelector("#search-sport")?.value||"all";doSearch();});
  app.querySelectorAll("[data-favorite]").forEach(b=>b.addEventListener("click",()=>favoriteClick(b.dataset.favorite)));
  app.querySelectorAll("[data-profile-type]").forEach(b=>b.addEventListener("click",()=>openProfile(b.dataset.profileType,b.dataset.profileId)));
  app.querySelectorAll("[data-compare-team]").forEach(b=>b.addEventListener("click",()=>{
   const id=String(b.dataset.compareTeam),name=b.dataset.compareName;
   if(state.comparisonSelection.some(team=>team.id===id)){state.comparisonSelection=state.comparisonSelection.filter(team=>team.id!==id);state.comparisonResult=null;state.comparisonError=null;render();return;}
   if(state.comparisonSelection.length>=2)return;
   state.comparisonSelection=[...state.comparisonSelection,{id,name}];
   state.comparisonResult=null;state.comparisonError=null;
   if(state.comparisonSelection.length===2)compareSelectedTeams();else render();
  }));
  app.querySelector("[data-compare-clear]")?.addEventListener("click",()=>{state.comparisonSelection=[];state.comparisonResult=null;state.comparisonError=null;render();});
  app.querySelectorAll("[data-team-profile]").forEach(b=>b.addEventListener("click",()=>openProfile("team",b.dataset.teamProfile)));
  app.querySelectorAll("[data-competition-id]").forEach(b=>b.addEventListener("click",()=>openCompetition(b.dataset.competitionId)));
  app.querySelector("[data-competition-close]")?.addEventListener("click",()=>{state.competitionResult=null;state.competitionError=null;render();});
  app.querySelector("#competition-season")?.addEventListener("change",event=>openCompetition(state.competitionResult?.competition?.id,event.target.value));
  app.querySelector("#competition-team-analytics")?.addEventListener("change",event=>{state.competitionAnalyticsTeamId=event.target.value;render();});
  app.querySelector("[data-profile-close]")?.addEventListener("click",()=>{state.profileResult=null;state.profileError=null;render();});
  app.querySelectorAll("[data-event]").forEach(button => button.addEventListener("click", () => {
    state.expandedEvent = state.expandedEvent === button.dataset.event ? null : button.dataset.event;
    render();
  }));
  app.querySelector("#refresh-sports")?.addEventListener("click", refreshSports);
  app.querySelectorAll("[data-retry-agenda]").forEach(button => button.addEventListener("click", refreshSports));
  app.querySelector("#retry-news")?.addEventListener("click", refreshNews);
  app.querySelector("#agenda-mode")?.addEventListener("change", event => {
    state.agendaMode = event.target.value;
    state.expandedEvent = null;
    state.agendaDaysShown = 7;
    render();
  });
  app.querySelector("#agenda-status")?.addEventListener("change", event => {
    state.agendaStatus = event.target.value;
    state.expandedEvent = null;
    render();
  });
  app.querySelector("#agenda-search-form")?.addEventListener("submit", event => {
    event.preventDefault();
    state.agendaQuery = app.querySelector("#agenda-query")?.value || "";
    state.expandedEvent = null;
    render();
  });
  app.querySelector("#agenda-query")?.addEventListener("change", event => {
    state.agendaQuery = event.target.value;
    state.expandedEvent = null;
    render();
  });
  app.querySelector("#agenda-more-days")?.addEventListener("click", () => {
    state.agendaDaysShown += 7;
    render();
  });
  const changeDate = value => {
    if (!value) return;
    state.selectedDate = value;
    state.expandedEvent = null;
    render();
    refreshSports();
  };
  app.querySelectorAll("[data-agenda-day]").forEach(button => button.addEventListener("click", () => changeDate(button.dataset.agendaDay)));
  app.querySelector("#agenda-date")?.addEventListener("change", event => changeDate(event.target.value));
  app.querySelector("#agenda-prev")?.addEventListener("click", () => changeDate(addDays(state.selectedDate, -1)));
  app.querySelector("#agenda-next")?.addEventListener("click", () => changeDate(addDays(state.selectedDate, 1)));
  app.querySelector("#agenda-today")?.addEventListener("click", () => changeDate(today));
  app.querySelector("#home-prev")?.addEventListener("click", () => changeDate(addDays(state.selectedDate, -1)));
  app.querySelector("#home-next")?.addEventListener("click", () => changeDate(addDays(state.selectedDate, 1)));
  app.querySelector("#sport-filter")?.addEventListener("change", event => {
    state.selectedSport = event.target.value;
    state.expandedEvent = null;
    render();
  });
  app.querySelectorAll("[data-agenda-tab]").forEach(button => button.addEventListener("click", () => {
    state.agendaTab = button.dataset.agendaTab;
    state.expandedEvent = null;
    render();
    if (state.agendaTab === "clasificaciones" && !state.statsStandings && !state.statsLoading) loadStats();
    if (state.agendaTab !== "clasificaciones" && !state.sportsResult) refreshSports();
  }));
  app.querySelector("#today-free-only")?.addEventListener("change", event => {
    state.todayFreeOnly = event.target.checked;
    render();
  });
  app.querySelector("#stats-competition")?.addEventListener("change", event => {
    state.statsCompetition = event.target.value;
    state.statsStandings = null;
    state.statsLeaders = null;
    loadStats();
  });
  app.querySelectorAll("[data-news-tab]").forEach(button => button.addEventListener("click", () => {
    state.newsTab = button.dataset.newsTab;
    render();
  }));
  app.querySelectorAll("[data-theme]").forEach(button => button.addEventListener("click", () => {
    // Un solo ajuste manda: el modo (auto/oscuro/claro). Sin esto, render()
    // reaplicaba el modo guardado y este botón parecía no hacer nada.
    state.themeMode = button.dataset.theme === "light" ? "light" : "dark";
    state.theme = state.themeMode;
    try {
      localStorage.setItem("mi-tv-theme", state.theme);
      localStorage.setItem("mi-tv-theme-mode", state.themeMode);
    } catch { /* preferencia no guardada: se declara en Más */ }
    render();
  }));
  app.querySelectorAll("[data-text-size]").forEach(button => button.addEventListener("click", () => {
    state.textSize = button.dataset.textSize;
    try { localStorage.setItem("mi-tv-text-size", state.textSize); } catch { /* idem */ }
    render();
  }));
  app.querySelectorAll("[data-ics]").forEach(button => button.addEventListener("click", () => {
    const event = findEventByKey(button.dataset.ics);
    if (!event) return;
    try {
      const ics = buildEventIcs(event, { watchOptions: getWatchOptions(event) });
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "mi-tv-evento.ics";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      state.shareError = null;
    } catch (error) {
      state.shareEventKey = button.dataset.ics;
      state.shareError = "No se pudo crear el archivo de calendario: " + (error.message || "error desconocido");
      render();
    }
  }));
  app.querySelectorAll("[data-whatsapp]").forEach(button => button.addEventListener("click", () => {
    const event = findEventByKey(button.dataset.whatsapp);
    if (!event) return;
    state.shareEventKey = button.dataset.whatsapp;
    state.shareText = buildWhatsAppText(event, getWatchOptions(event));
    state.shareError = null;
    render();
  }));
  app.querySelector("#share-text")?.addEventListener("input", event => {
    state.shareText = event.target.value;
    const send = app.querySelector("#share-whatsapp-send");
    if (send) send.href = state.shareText.trim() ? buildWhatsAppUrl(state.shareText) : "#";
  });
  app.querySelector("[data-share-cancel]")?.addEventListener("click", () => {
    state.shareEventKey = null;
    state.shareText = "";
    render();
  });
  app.querySelectorAll("[data-quiz]").forEach(button => button.addEventListener("click", () => {
    state.quizAnswer = { day: localDayISO(), choice: Number(button.dataset.quiz) };
    saveLocal("mi-tv-quiz", state.quizAnswer);
    try { state.quizHistory = recordQuizAnswer(state.quizHistory, { day: localDayISO(), choice: Number(button.dataset.quiz), correct: Number(button.dataset.quiz) === dailyQuiz(localDayISO()).answer }); saveLocal(QUIZ_HISTORY_KEY, state.quizHistory); } catch { /* historial no guardado */ }
    render();
  }));
  app.querySelectorAll("[data-home-move]").forEach(button => button.addEventListener("click", () => {
    const [block, dir] = button.dataset.homeMove.split(":");
    state.homeOrder = moveHomeBlock(state.homeOrder, block, Number(dir));
    saveLocal("mi-tv-home-order", state.homeOrder);
    render();
  }));
  app.querySelectorAll("[data-fav-competition]").forEach(button => button.addEventListener("click", () => {
    state.favCompetitions = toggleFavoriteCompetition(state.favCompetitions, button.dataset.favCompetition);
    saveLocal("mi-tv-fav-competitions", state.favCompetitions);
    render();
  }));
  app.querySelectorAll("[data-porra-form]").forEach(form => form.addEventListener("submit", event => {
    event.preventDefault();
    const home = Number(form.elements.home.value), away = Number(form.elements.away.value);
    if (!Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0) return;
    state.porra = { ...state.porra, [form.dataset.porraForm]: { home, away } };
    saveLocal("mi-tv-porra", state.porra);
    render();
  }));
  app.querySelectorAll("[data-stadium]").forEach(button => button.addEventListener("click", () => {
    state.stadiumEventKey = button.dataset.stadium;
    render();
  }));
  app.querySelector("[data-stadium-close]")?.addEventListener("click", () => {
    state.stadiumEventKey = null;
    render();
  });
  bindExtras(app);
  for (const snap of mediaSnapshot) {
    const media = app.querySelector(snap.selector);
    if (!media || media.getAttribute("src") !== snap.src || snap.paused || snap.ended) continue;
    if (Number.isFinite(snap.duration) && snap.time > 0) {
      try { media.currentTime = snap.time; } catch { /* directo sin seek */ }
    }
    media.play().catch(() => { /* Safari puede exigir gesto: quedan los controles */ });
  }
  if (focusedId && document.activeElement === document.body) {
    app.querySelector("#" + CSS.escape(focusedId))?.focus({ preventScroll: true });
  }
}
function playerIsActive() {
  return state.active === "watch" && state.watchTab === "player"
    && Boolean(state.videoUrl || state.radioUrl || state.showRadioPortal);
}
async function refreshSports() {
  const requestId = ++agendaRequestId;
  state.loadingSports = true;
  state.sportsError = null;
  if (!playerIsActive()) render();
  try {
    const result = await sportsServices.sports.getAgenda({
      // Desde ayer para que «Ayer y resultados» tenga datos también el
      // día 1 de mes y en TheSportsDB; la agenda sigue mostrando desde
      // el día seleccionado.
      from: addDays(state.selectedDate, -1),
      to: addDays(state.selectedDate, 29),
      sport: "all",
      onPartial: partial => {
        if (requestId !== agendaRequestId) return;
        state.sportsResult = partial;
        if (!playerIsActive()) render();
      }
    });
    if (requestId !== agendaRequestId) return;
    state.sportsResult = result;
    if (result.allProvidersFailed) {
      state.sportsError = "Ninguna fuente deportiva ha respondido. Comprueba la conexión e inténtalo de nuevo.";
    }
    await checkFavoriteAlerts();
  } catch (error) {
    if (requestId !== agendaRequestId) return;
    state.sportsError = "No se han podido consultar las fuentes. Comprueba la conexión e inténtalo de nuevo.";
    console.warn("Sports providers unavailable:", error);
  } finally {
    if (requestId === agendaRequestId) {
      state.loadingSports = false;
      if (!playerIsActive()) render();
    }
  }
}
async function refreshNews() {
  state.newsLoading = true;
  state.newsError = null;
  if (!playerIsActive()) render();
  try {
    state.news = await loadNews();
  } catch (error) {
    state.newsError = "No se han podido leer los titulares publicados. El robot de noticias puede no haber publicado todavía.";
    console.warn("News unavailable:", error);
  } finally {
    state.newsLoading = false;
    if (!playerIsActive()) render();
  }
}
/* ===== Mi-TV 0.6.0 · Mejoras 1-50 + Primera Federación (integración UI) ===== */
function loadJsonLocal(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch { return fallback; } }
function allEvents() { return state.sportsResult?.events || []; }
function eventsByKey() { const m = {}; allEvents().forEach(e => { m[e.providerId + ":" + e.id] = e; }); return m; }
function linkBtn(link, label) { return link?.url ? `<a class="secondary-button" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label || link.label || "Enlace oficial")} ↗</a>` : ""; }
function streakChips(streak) {
  if (!streak?.form) return '<small>Sin resultados en la ventana cargada</small>';
  return `<span class="streak-chips" aria-label="Racha ${escapeHtml(streak.form)}">${[...streak.form].map(c => `<i class="streak-${c.toLowerCase()}">${c}</i>`).join("")}</span>`;
}
function phraseBlockMarkup() {
  const phrase = dailySportPhrase(new Date());
  return `<section class="section-block phrase-block"><p class="eyebrow">FRASE DEPORTIVA DEL DÍA</p><p class="phrase-text">“${escapeHtml(phrase.text)}”</p></section>`;
}
function nextMatchBigMarkup() {
  const card = nextMatchCard(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions });
  if (card.empty || !card.event) return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">PRÓXIMO PARTIDO</p><h2>Tu próximo partido</h2></div></div><p class="sports-hint">${escapeHtml(card.message || "Sin próximo partido en la ventana cargada.")} Sigue un equipo desde Buscar.</p></section>`;
  const e = card.event;
  return `<section class="section-block next-match-big"><p class="eyebrow">PRÓXIMO PARTIDO${card.teamName ? " · " + escapeHtml(card.teamName.toUpperCase()) : ""}</p>
    <h2>${escapeHtml(e.home?.name || e.title)} <span class="versus">vs</span> ${escapeHtml(e.away?.name || "")}</h2>
    <p class="sports-hint">${escapeHtml(e.competition || "")} · ${e.startTime ? escapeHtml(formatDate(e.startTime, { time: true })) : "Hora no disponible"}${e.venue ? " · " + escapeHtml(e.venue) : ""}</p>
    <p class="next-countdown">⏳ ${escapeHtml(card.countdownLabel || countdownLabel(e))}${card.stateLabel ? " · " + escapeHtml(card.stateLabel) : ""}</p>
    ${eventMarkup(e)}</section>`;
}
function liveScoreboardMarkup() {
  const board = liveFavoritesScoreboard(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, limit: 4 });
  const items = board.items || board || [];
  if (!items.length) return "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">EN JUEGO · TUS FAVORITOS</p><h2>Marcadores simultáneos</h2></div><span class="section-note">${items.length}</span></div>
    <div class="live-grid">${items.map(item => { const e = item.event || item; return `<div class="live-cell"><small>${escapeHtml(e.competition || "")}${item.minute ? " · " + escapeHtml(item.minute) + "′" : ""}</small><strong>${escapeHtml(e.home?.name || e.title)}</strong><span class="live-score">${escapeHtml(item.scoreLabel || `${e.score?.home ?? "–"}-${e.score?.away ?? "–"}`)}</span><strong>${escapeHtml(e.away?.name || "")}</strong>${scorersLineMarkup(e)}</div>`; }).join("")}</div>
    ${board.hiddenCount ? `<p class="sports-hint">Y ${board.hiddenCount} partido(s) más en juego de tus favoritos.</p>` : ""}</section>`;
}
function motorBlockMarkup() {
  const motor = motorSessions(allEvents());
  const sessions = motor.sessions || [];
  if (!sessions.length) return "";
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">MOTOR</p><h2>Sesiones MotoGP y F1</h2></div></div>
    ${sessions.slice(0, 6).map(s => `<div class="favorite-row"><strong>${escapeHtml(s.grandPrix || s.competition || "Gran Premio")} · ${escapeHtml(s.label || "")}</strong><small>${s.startTime ? escapeHtml(formatDate(s.startTime, { time: true })) : "Hora no disponible"} · ⏳ ${escapeHtml(s.countdownLabel || "")}</small></div>`).join("")}
    <p class="agenda-disclaimer">Sesiones según la ventana cargada; Moto2/Moto3 pueden venir sin hora confirmada y se declara.</p></section>`;
}
function alcarazBlockMarkup() {
  const result = alcarazEvents(allEvents());
  const upcoming = result.upcoming || [], results = result.results || [];
  if (!upcoming.length && !results.length) return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TENIS</p><h2>Carlos Alcaraz</h2></div></div><p class="sports-hint">Sin partidos de Alcaraz en la ventana cargada; no se rellena con otros tenistas.</p></section>`;
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TENIS</p><h2>Carlos Alcaraz</h2></div></div>${[...upcoming.slice(0, 3), ...results.slice(0, 2)].map(eventMarkup).join("")}</section>`;
}
function efemeridesBlockMarkup() {
  const now = new Date();
  const todayEntries = efemeridesForDay(now);
  const entryMarkup = entry => {
    const anniversary = anniversaryLabel(entry, now);
    return `<article class="efemeride-item">
      <strong>${escapeHtml(entry.title)} <span class="efemeride-year">(${escapeHtml(entry.year)})</span>${anniversary ? ` <span class="efemeride-anniversary">${escapeHtml(anniversary)}</span>` : ""}</strong>
      <p>${escapeHtml(entry.text)}</p>
      <small>Fuente: <a href="${escapeHtml(entry.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.sourceName)} ↗</a></small>
    </article>`;
  };
  let body;
  if (todayEntries.length) {
    body = todayEntries.map(entryMarkup).join("");
  } else {
    const next = nextEfemeride(now);
    const nextDate = next ? formatDate(new Date(Date.now() + next.daysUntil * 86_400_000).toISOString()) : "";
    body = `<p class="sports-hint">Hoy no hay efeméride curada en la lista; no se inventa ninguna.</p>`
      + (next ? `<p class="sports-hint">Próxima efeméride curada: <strong>${escapeHtml(next.entry.title)}</strong> (${escapeHtml(next.entry.year)}), el ${escapeHtml(nextDate)}.</p>` : "");
  }
  const upcoming = upcomingEfemerides(now, 3);
  const upcomingMarkup = upcoming.length
    ? `<h3 class="efemerides-upcoming-title">Próximos aniversarios</h3>` + upcoming.map(item => {
        const when = formatDate(new Date(Date.now() + item.daysUntil * 86_400_000).toISOString());
        const anniversary = anniversaryLabel(item.entry, new Date(Date.now() + item.daysUntil * 86_400_000));
        return `<div class="favorite-row"><strong>${escapeHtml(item.entry.title)} <span class="efemeride-year">(${escapeHtml(item.entry.year)})</span></strong><small>${escapeHtml(when)} · en ${item.daysUntil} día(s)${anniversary ? " · " + escapeHtml(anniversary.toLowerCase()) : ""} · Fuente: <a href="${escapeHtml(item.entry.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.entry.sourceName)} ↗</a></small></div>`;
      }).join("")
    : "";
  return `<section class="section-block efemerides-block"><div class="section-heading"><div><p class="eyebrow">EFEMÉRIDES</p><h2>Un día como hoy</h2></div></div>${body}${upcomingMarkup}<p class="agenda-disclaimer">${escapeHtml(EFEMERIDES_NOTE)}</p></section>`;
}
/* ===== Mi-TV 0.11.0 · Tanda 2 (items 3, 4, 5) ===== */
function quinielaGameMarkup(title, game, isQuiniela) {
  const rows = game.matches.map(item => `<div class="favorite-row quiniela-row"><strong>${item.number}. ${escapeHtml(item.home)} - ${escapeHtml(item.away)}</strong><small>${escapeHtml(item.score)} · <strong class="quiniela-sign">${escapeHtml(item.sign)}</strong></small></div>`).join("");
  const pleno = isQuiniela && game.pleno15
    ? `<div class="favorite-row quiniela-row"><strong>P-15. ${escapeHtml(game.pleno15.home)} - ${escapeHtml(game.pleno15.away)}</strong><small>${escapeHtml(game.pleno15.score)} · <strong class="quiniela-sign">${escapeHtml(game.pleno15.sign)}</strong></small></div>` : "";
  const prizes = game.prizes?.length
    ? `<p class="sports-hint">Escrutinio oficial: ${game.prizes.map(prize => `${escapeHtml(prize.category)}: ${escapeHtml(prize.winners)} acertante(s), ${escapeHtml(prize.prize)}`).join(" · ")}.</p>` : "";
  return `<h3 class="quiniela-game-title">${escapeHtml(title)}${game.jornada ? ` · Jornada ${game.jornada}` : ""}${game.dateLabel ? ` · ${escapeHtml(game.dateLabel)}` : ""}</h3>
    <p class="quiniela-column">${escapeHtml(game.column)}${isQuiniela && game.pleno15 ? ` · Pleno al 15: ${escapeHtml(game.pleno15.sign)}` : ""}</p>${rows}${pleno}${prizes}`;
}
function quinielaBlockMarkup() {
  const q = state.quiniela;
  let body;
  if (q.status === "loading") {
    body = '<p class="sports-hint">Consultando la página oficial de resultados de Loterías y Apuestas del Estado…</p>';
  } else if (q.status === "ok" && q.data) {
    body = quinielaGameMarkup("La Quiniela", q.data.quiniela, true)
      + quinielaGameMarkup("El Quinigol", q.data.quinigol, false)
      + `<p class="sports-hint">Leído de la página oficial de SELAE en esta consulta. Comprueba tu boleto en la fuente oficial antes de darlo por bueno.</p>`;
  } else if (q.status === "error") {
    body = `<p class="sports-hint">${escapeHtml(q.message)}</p>`;
  } else {
    body = '<p class="sports-hint">Consulta la última jornada oficial de La Quiniela y El Quinigol. Mi TV intenta leer la página oficial de Loterías y Apuestas del Estado; si tu navegador lo bloquea, te lo dirá y podrás abrirla directamente.</p>';
  }
  return `<section class="section-block quiniela-block"><div class="section-heading"><div><p class="eyebrow">LOTERÍAS Y APUESTAS DEL ESTADO</p><h2>Quiniela y Quinigol</h2></div><span class="section-note">OFICIAL</span></div>
    ${body}
    <div class="share-actions">
      <button class="secondary-button" type="button" data-quiniela-load ${q.status === "loading" ? "disabled" : ""}>${q.status === "loading" ? "Consultando…" : q.status === "ok" ? "Actualizar resultados oficiales" : "Consultar resultados oficiales"}</button>
      <a class="secondary-button" href="${escapeHtml(LOTERIAS_RESULTS_URL)}" target="_blank" rel="noopener noreferrer">Resultados oficiales SELAE ↗</a>
      <a class="secondary-button" href="${escapeHtml(LOTERIAS_QUINIELA_URL)}" target="_blank" rel="noopener noreferrer">La Quiniela oficial ↗</a>
    </div>
    <p class="agenda-disclaimer">${escapeHtml(QUINIELA_NOTE)}</p></section>`;
}
async function loadQuinielaResults() {
  if (state.quiniela.status === "loading") return;
  state.quiniela = { status: "loading", data: null, message: "" };
  render();
  try {
    const response = await fetchWithTimeout(LOTERIAS_RESULTS_URL, { headers: { Accept: "text/html" } }, 15000);
    if (!response.ok) throw new Error("La página oficial respondió HTTP " + response.status + ".");
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const parsed = parseLoteriasResults(doc.body?.textContent || "");
    if (!parsed) throw new Error("La página oficial respondió, pero Mi TV no reconoció la estructura de la Quiniela y el Quinigol (puede haber cambiado el formato). No se muestra ningún resultado sin verificar: ábrela en el enlace oficial.");
    state.quiniela = { status: "ok", data: parsed, message: "" };
  } catch (error) {
    const detail = error?.message || "error de red";
    state.quiniela = { status: "error", data: null, message: "No se pudieron leer los resultados oficiales dentro de Mi TV (" + detail + "). Loterías y Apuestas del Estado no ofrece una API pública y Safari puede bloquear la lectura entre webs (CORS). Abre los resultados oficiales con el botón de abajo; no se inventa ninguna columna." };
  }
  render();
}
function clubHistoryMarkup(clubId) {
  const history = clubHistory(clubId);
  if (!history) return "";
  const trophies = history.trophies.map(trophy =>
    `<div class="favorite-row"><strong>🏆 ${escapeHtml(trophy.title)} (${trophy.seasons.length})</strong><small>${escapeHtml(trophy.seasons.join(" · "))}</small></div>`).join("");
  const facts = history.facts.map(fact => `<li>${escapeHtml(fact)}</li>`).join("");
  const sources = history.sources.map(source =>
    `<a class="secondary-button" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(source.label)} ↗</a>`).join("");
  return `<section class="section-block club-history"><div class="section-heading"><div><p class="eyebrow">HISTORIA VERIFICADA</p><h2>Historia y palmarés · ${escapeHtml(history.name)}</h2></div><span class="section-note">${clubTrophyCount(clubId)} TÍTULOS</span></div>
    <p class="sports-hint">${escapeHtml(history.summary)}</p>
    ${trophies}
    <ul class="club-history-facts">${facts}</ul>
    <div class="share-actions">${sources}</div>
    <p class="agenda-disclaimer">${escapeHtml(CLUB_HISTORY_NOTE)}${clubId === "malaga" ? " El palmarés listado es el de la denominación Málaga CF; no se cuentan trofeos amistosos." : ""}</p></section>`;
}
function clubEntryMarkup() {
  const malaga = clubScreen(allEvents(), state.news?.items || [], "malaga");
  const unicaja = clubScreen(allEvents(), state.news?.items || [], "unicaja");
  const line = screen => screen.next
    ? `${escapeHtml(screen.next.home?.name || screen.next.title)} vs ${escapeHtml(screen.next.away?.name || "")} · ${screen.next.startTime ? escapeHtml(formatDate(screen.next.startTime, { time: true })) : "Hora no disponible"}`
    : "Sin próximo partido en la ventana cargada";
  return `<section class="section-block club-entry"><div class="section-heading"><div><p class="eyebrow">MODO CLUB</p><h2>Málaga CF y Unicaja</h2></div></div>
    <div class="quick-grid club-entry-grid">
      <button class="quick-card" type="button" data-open-club="malaga"><span class="quick-icon blue">💙🤍</span><strong>Málaga CF</strong><small>${line(malaga)}</small></button>
      <button class="quick-card" type="button" data-open-club="unicaja"><span class="quick-icon green">💚</span><strong>Unicaja</strong><small>${line(unicaja)}</small></button>
    </div>
    <p class="agenda-disclaimer">Pantalla única del primer equipo: próximo partido, resultados, clasificación si la fuente la publica, noticias y dónde verlo por vías legales.</p></section>`;
}
function homeExtrasMarkup() {
  return phraseBlockMarkup() + daySpeechBlockMarkup() + upcomingCardMarkup() + secondScreenMarkup() + derbyMarkup() + efemeridesBlockMarkup() + quinielaBlockMarkup() + stadiumsHomeMarkup() + clubEntryMarkup() + nextMatchBigMarkup() + liveScoreboardMarkup() + transferAlertsMarkup() + favoritePlayersMarkup() + weekendMarkup() + byChannelMarkup() + motorBlockMarkup() + alcarazBlockMarkup();
}
/* ===== Mi-TV 0.7.0 · Modo Málaga CF y Unicaja (mejora 10) ===== */
async function loadClubStandings(clubId) {
  const current = state.clubStandings[clubId];
  if (current && ["loading", "ok", "no-data"].includes(current.status)) return;
  state.clubStandings = { ...state.clubStandings, [clubId]: { status: "loading" } };
  render();
  const club = clubById(clubId);
  try {
    if (clubId === "malaga") {
      let lastError = null;
      for (const code of club.standingsCodes) {
        const result = await fetchEspnStandings(code);
        if (result.status === "ok") {
          const context = standingsContext(result.rows, "malaga");
          if (context) {
            state.clubStandings = { ...state.clubStandings, malaga: { status: "ok", context, competitionName: result.competition?.name || code, message: result.message } };
            render();
            return;
          }
        } else if (result.status === "error") {
          lastError = result;
        }
      }
      state.clubStandings = { ...state.clubStandings, malaga: lastError
        ? { status: "error", message: lastError.message }
        : { status: "no-data", message: "ESPN no ha devuelto al Málaga CF en la clasificación de LaLiga Hypermotion ni en la de LaLiga en esta consulta. No se estima ninguna posición." } };
    } else {
      const details = await theSportsDbProvider.getCompetitionDetails({ id: club.theSportsDbLeagueId });
      const context = standingsContext(details?.standings, "unicaja");
      state.clubStandings = { ...state.clubStandings, unicaja: context
        ? { status: "ok", context, competitionName: details.competition?.name || "Liga ACB", message: "Clasificación de TheSportsDB; puede ir por detrás de la oficial de la ACB." }
        : { status: "no-data", message: "ESPN no ofrece la Liga ACB y TheSportsDB no ha publicado su tabla en esta consulta. La clasificación oficial está en acb.com; no se inventa ninguna posición." } };
    }
  } catch (error) {
    state.clubStandings = { ...state.clubStandings, [clubId]: { status: "error", message: "No se pudo consultar la clasificación: " + (error.message || "error de red") + ". Puedes reintentarlo." } };
  }
  render();
}
function clubStandingsMarkup(clubId) {
  const club = clubById(clubId);
  const data = state.clubStandings[clubId];
  let body;
  if (!data || data.status === "loading") {
    body = '<p class="sports-hint">Consultando la clasificación…</p>';
  } else if (data.status === "ok") {
    const rows = data.context.rows.map(row => {
      const name = row.team?.name || row.team || "";
      const gd = row.gd ?? row.goalDifference;
      return `<tr class="${row.isClub ? "club-row" : ""}"><td>${escapeHtml(row.position ?? "–")}</td><td>${escapeHtml(name)}${row.isClub ? " " + club.emoji : ""}</td><td>${escapeHtml(row.played ?? "–")}</td><td>${escapeHtml(row.won ?? "–")}</td><td>${escapeHtml(row.drawn ?? "–")}</td><td>${escapeHtml(row.lost ?? "–")}</td><td>${escapeHtml(gd ?? "–")}</td><td><strong>${escapeHtml(row.points ?? "–")}</strong></td></tr>`;
    }).join("");
    body = `<p class="sports-hint">${escapeHtml(data.competitionName)} · ${data.context.totalTeams} equipos en la tabla de ${escapeHtml(club.standingsSource)}. Se muestra tu equipo con sus vecinos inmediatos.</p>
      <div class="competition-table-wrap"><table class="competition-table club-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>Dif.</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="agenda-disclaimer">${escapeHtml(data.message || "")}</p>`;
  } else {
    body = `<p class="sports-hint">${escapeHtml(data.message)}</p>`
      + (data.status === "error" ? `<button class="secondary-button" type="button" data-club-standings-retry="${escapeHtml(clubId)}">Reintentar clasificación</button>` : "");
  }
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">CLASIFICACIÓN</p><h2>${escapeHtml(club.name)} en la tabla</h2></div></div>${body}</section>`;
}
function clubView() {
  const club = clubById(state.clubTab);
  const screen = clubScreen(allEvents(), state.news?.items || [], club.id);
  const tabs = Object.values(CLUBS).map(item =>
    `<button class="agenda-tab ${state.clubTab === item.id ? "active" : ""}" type="button" role="tab" aria-selected="${state.clubTab === item.id}" data-club-tab="${item.id}">${item.emoji} ${escapeHtml(item.name)}</button>`).join("");
  const nextMarkup = screen.next
    ? `${eventMarkup(screen.next)}<p class="next-countdown">⏳ ${escapeHtml(countdownLabel(screen.next))}</p>${watchOptionsMarkup(screen.next)}`
    : `<p class="sports-hint">${state.loadingSports && !state.sportsResult ? "Consultando la agenda…" : "Sin próximo partido del primer equipo en la ventana cargada (unos 30 días). No significa que no haya partido: la fuente puede no haberlo publicado todavía."}</p>`;
  const upcomingMarkup = screen.upcoming.length
    ? `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">DESPUÉS</p><h2>Siguientes partidos</h2></div></div>${screen.upcoming.map(eventMarkup).join("")}</section>`
    : "";
  const resultsMarkup = screen.results.length
    ? screen.results.map(eventMarkup).join("")
    : '<p class="sports-hint">Sin resultados finalizados del primer equipo en la ventana cargada. En ACB/Euroliga la fuente gratuita puede no traer el pasado; no se inventan resultados.</p>';
  const newsMarkup = state.newsLoading && !state.news
    ? '<p class="sports-hint">Cargando titulares…</p>'
    : state.newsError
      ? `<p class="sports-hint">${escapeHtml(state.newsError)}</p><button class="secondary-button" type="button" id="retry-news">Reintentar</button>`
      : screen.news.length
        ? screen.news.map(item => `<article class="news-item"><a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer"><strong>${club.emoji} ${escapeHtml(item.title)}</strong><small>${escapeHtml(item.source || "")}${item.publishedAt ? " · " + escapeHtml(formatDate(item.publishedAt, { time: true })) : ""}</small></a></article>`).join("")
        : '<p class="sports-hint">Sin titulares del club en la última actualización de prensa. La clasificación de titulares es automática; no se inventan noticias.</p>';
  return `
    <section class="welcome-row"><div><p class="eyebrow">MODO CLUB</p><h1>${club.emoji} ${escapeHtml(club.name)}</h1></div>
    <button class="secondary-button" type="button" data-go="home">← Inicio</button></section>
    <div class="agenda-tabs club-tabs" role="tablist" aria-label="Club">${tabs}</div>
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">PRÓXIMO PARTIDO</p><h2>${escapeHtml(club.name)}: lo siguiente</h2></div></div>${nextMarkup}</section>
    ${upcomingMarkup}
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">RESULTADOS</p><h2>Últimos resultados</h2></div><span class="section-note">${screen.results.length}</span></div>${resultsMarkup}</section>
    ${clubStandingsMarkup(club.id)}
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">NOTICIAS</p><h2>Titulares del club</h2></div></div>${newsMarkup}
    <p class="agenda-disclaimer">Titulares de Marca, AS, Mundo Deportivo, Diario Sur y Málaga Hoy vía sus RSS públicos; Mi TV solo muestra el titular y enlaza al medio.</p></section>
    ${clubHistoryMarkup(club.id)}
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">OFICIAL</p><h2>Enlaces oficiales</h2></div></div>
    <div class="share-actions">${club.officialLinks.map(link => `<a class="secondary-button" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)} ↗</a>`).join("")}</div>
    <p class="agenda-disclaimer">Solo webs oficiales verificadas; sin reventa. Primer equipo masculino: el femenino y el filial no se mezclan en esta pantalla. Datos según la ventana cargada (unos 30 días) y las fuentes declaradas en cada bloque.</p></section>
    ${providerStatusMarkup()}`;
}
function eventInsightsMarkup(event) {
  if (!event.home?.name || !event.away?.name) return "";
  const events = allEvents();
  const homeStreak = teamStreak(events, event.home.name), awayStreak = teamStreak(events, event.away.name);
  const homeSplits = teamFormAndSplits(events, event.home.name), awaySplits = teamFormAndSplits(events, event.away.name);
  const splitLine = (name, s) => s && (s.home?.played || s.away?.played)
    ? `<p>${escapeHtml(name)}: casa ${s.home.won}V-${s.home.drawn}E-${s.home.lost}D · fuera ${s.away.won}V-${s.away.drawn}E-${s.away.lost}D <small>(ventana cargada)</small></p>` : "";
  const referee = matchReferee(event);
  const lineups = lineupsAndSubstitutions(event);
  const unavailable = unavailablePlayers(event);
  const stats = matchStatistics(event);
  const squads = parseSquadsForEvent(event);
  const directions = stadiumDirectionsLinks(event);
  const weather = state.weatherByEvent[event.providerId + ":" + event.id];
  const coords = venueCoordinates(event);
  const links = [
    linkBtn(officialTicketsForEvent(event) || officialTicketsLink(event), "🎟 Entradas oficiales"),
    linkBtn(officialHighlightsLink(event), "▶ Resumen oficial"),
    linkBtn(officialPreviewLink(event), "📰 Previa oficial"),
    directions?.appleMaps ? `<a class="secondary-button" href="${escapeHtml(directions.appleMaps)}" target="_blank" rel="noopener noreferrer">🧭 Cómo llegar (Mapas) ↗</a>` : "",
    directions?.googleMaps ? `<a class="secondary-button" href="${escapeHtml(directions.googleMaps)}" target="_blank" rel="noopener noreferrer">Cómo llegar (Google) ↗</a>` : ""
  ].join("");
  const clubLinks = [event.home.name, event.away.name].flatMap(name => {
    const anthem = clubAnthemLink(name); const academy = academyAndWomensLinks(name);
    const out = [];
    if (anthem?.url) out.push(linkBtn(anthem, `🎵 Himno/ambiente · ${name}`));
    (Array.isArray(academy) ? academy : academy?.links || []).forEach(l => out.push(linkBtn(l, l.label)));
    return out;
  }).join("");
  const saved = hasSavedItem(state.savedItems, { type: "partido", event });
  const visited = event.venue ? hasStadiumVisit(state.stadiumVisits, { stadium: event.venue, event }) : false;
  const actions = quickActionsForEvent(event, { isSaved: saved }).filter(a => a.enabled).map(a =>
    `<button class="secondary-button" type="button" data-quick="${escapeHtml(a.id)}" data-quick-event="${escapeHtml(event.providerId + ":" + event.id)}">${escapeHtml(a.label)}</button>`).join("");
  return `<div class="event-extras">
    <section class="event-analysis-block"><h3>Racha y forma (ventana cargada)</h3>
      <p>${escapeHtml(event.home.name)} ${streakChips(homeStreak)}</p><p>${escapeHtml(event.away.name)} ${streakChips(awayStreak)}</p>
      ${splitLine(event.home.name, homeSplits)}${splitLine(event.away.name, awaySplits)}</section>
    <section class="event-analysis-block"><h3>Ficha del partido</h3>
      <p>Árbitro: ${referee ? escapeHtml(referee.name || referee) : "la fuente no lo ha anunciado todavía."}</p>
      <p>Alineaciones: ${lineups ? "disponibles arriba si la fuente las trae." : "la fuente aún no las facilita; no se inventan."}</p>
      <p>Sancionados/lesionados: ${unavailable ? "constan en la fuente." : "la fuente no los publica para este partido."}</p>
      <p>Plantilla con dorsales: ${squads ? "disponible en la fuente." : "la fuente no la facilita aquí."}</p>
      ${stats.length ? `<p>Estadísticas: ${stats.map(s => `${escapeHtml(s.label)} ${escapeHtml(s.home ?? "–")}-${escapeHtml(s.away ?? "–")}`).join(" · ")}</p>` : "<p>Posesión/tiros: la fuente no los facilita para este partido.</p>"}
      ${coords ? `<div class="share-actions"><button class="secondary-button" type="button" data-weather="${escapeHtml(event.providerId + ":" + event.id)}">🌤 Tiempo en el estadio</button></div>${weather ? `<p>${escapeHtml(weather)}</p>` : ""}` : "<p>Tiempo en el estadio: sin coordenadas del estadio en la fuente, no se estima.</p>"}
    </section>
    ${links || clubLinks ? `<section class="event-analysis-block"><h3>Enlaces oficiales</h3><div class="share-actions">${links}${clubLinks}</div><p class="sports-hint">Solo webs oficiales verificadas; sin reventa. ${escapeHtml(NULL_LINK_NOTE || "")}</p></section>` : ""}
    <section class="event-analysis-block"><h3>Acciones rápidas</h3><div class="share-actions">${actions}
      <button class="secondary-button" type="button" data-save-event="${escapeHtml(event.providerId + ":" + event.id)}">${saved ? "★ Guardado" : "☆ Guardar partido"}</button>
      ${event.venue ? `<button class="secondary-button" type="button" data-visit="${escapeHtml(event.providerId + ":" + event.id)}">${visited ? "🏟 Estuviste allí ✓" : "🏟 Estuve allí"}</button>` : ""}
    </div><p class="sports-hint">Mantén pulsado un partido en la lista para abrir estas acciones.</p></section>
  </div>`;
}
function teamSearchMarkup() {
  const query = state.teamSearchQuery || "";
  const results = query.trim().length >= 2 ? searchTeams(allEvents(), query, { limit: 12 }) : [];
  const rows = results.map(team => {
    const followed = state.favorites.some(f => f.type === "team" && normalizedName(f.name) === normalizedName(team.name));
    return `<div class="favorite-row"><strong>${team.crestUrl || team.logoUrl ? `<img class="crest-img" src="${escapeHtml(team.crestUrl || team.logoUrl)}" alt="" data-hide-on-error>` : ""}${escapeHtml(team.name)}</strong><small>${escapeHtml((team.competitions || []).join(", "))} · ${team.matchCount ?? team.matches ?? ""} partido(s) en ventana</small><button class="secondary-button" type="button" data-follow-team="${escapeHtml(team.name)}">${followed ? "★ Siguiendo" : "☆ Seguir"}</button></div>`;
  }).join("");
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">DESDE LA AGENDA CARGADA</p><h2>Buscar equipo y seguirlo</h2></div></div>
    <form id="team-search-form" class="sports-search-form"><label class="search-input-wrap">Equipo<input id="team-search-query" value="${escapeHtml(query)}" placeholder="Ej. Málaga, Unicaja, Cádiz" autocomplete="off"></label><button class="primary-button search-submit" type="submit">Buscar</button></form>
    ${query.trim().length >= 2 ? (rows || '<p class="sports-hint">Ningún equipo con ese nombre en la ventana cargada.</p>') : '<p class="sports-hint">Busca entre los equipos de los partidos ya cargados y síguelos con un toque.</p>'}</section>`;
}
function monthCalendarMarkup() {
  const base = new Date(); base.setMonth(base.getMonth() + (state.monthOffset || 0));
  const cal = monthCalendar(allEvents(), { year: base.getFullYear(), month: base.getMonth() + 1, favorites: state.favorites, favoriteCompetitions: state.favCompetitions, teamName: state.onlyTeam ? state.onlyTeamName : null });
  const cells = cal.calendar?.cells || cal.cells || [];
  const title = base.toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">CALENDARIO MENSUAL</p><h2>${escapeHtml(title)}</h2></div>
    <span><button class="secondary-button" type="button" data-month="-1" aria-label="Mes anterior">‹</button> <button class="secondary-button" type="button" data-month="1" aria-label="Mes siguiente">›</button></span></div>
    <div class="month-grid month-head">${["L", "M", "X", "J", "V", "S", "D"].map(d => `<span>${d}</span>`).join("")}</div>
    <div class="month-grid">${cells.map(c => `<span class="month-cell${c.inMonth ? "" : " out"}${c.isToday ? " today" : ""}${c.hasFavorite ? " fav" : ""}" title="${c.favoriteCount || 0} de favoritos">${c.day}${c.hasFavorite ? `<i>${c.favoriteCount}</i>` : ""}</span>`).join("")}</div>
    <p class="sports-hint">Días marcados: partidos de tus favoritos en la ventana cargada.</p></section>`;
}
function porraExtrasMarkup() {
  const byKey = eventsByKey();
  const history = porraHistory(state.porra, byKey);
  const ranking = monthlyPorraRanking(state.porra, byKey);
  const share = buildPorraShare(state.porra, byKey);
  const series = history.chartSeries || [];
  const bars = series.length ? `<div class="porra-chart">${series.map(s => `<div class="porra-bar-row"><span>${escapeHtml(s.label || s.month || "")}</span><div class="porra-bar"><i data-bar-width="${s.barPercent ?? 0}"></i></div><strong>${s.points ?? 0} pts</strong></div>`).join("")}</div>` : '<p class="sports-hint">Aún no hay porras resueltas para la gráfica.</p>';
  const months = (ranking.ranking || []).map(r => `<div class="favorite-row"><strong>${r.isBestMonth ? "🏆 " : ""}${escapeHtml(r.label || r.month)}</strong><small>${r.points} pts · ${r.exact} exactos · ${r.sign} signos · ${r.accuracyPercent ?? "–"}% acierto</small></div>`).join("");
  return `<section class="section-block"><div class="section-heading"><h2>Historial de tu porra</h2></div>${bars}${months}
    ${share.count ? `<div class="share-actions"><a class="secondary-button" href="${escapeHtml(share.url)}" target="_blank" rel="noopener noreferrer">Compartir porra por WhatsApp ↗</a></div><p class="sports-hint">Se comparten ${share.count} pronóstico(s) de partidos próximos; revísalos en WhatsApp antes de enviar.</p>` : '<p class="sports-hint">Haz una porra en un partido próximo para compartirla por WhatsApp.</p>'}</section>`;
}
function quizStreakMarkup() {
  const cal = buildQuizStreakCalendar(state.quizHistory, {});
  const streaks = quizStreaks(state.quizHistory, {});
  const cells = cal.calendar?.cells || cal.cells || [];
  return `<section class="section-block"><div class="section-heading"><h2>Racha del quiz diario</h2><span class="section-note">${streaks.currentStreak ?? 0} DÍAS</span></div>
    <p class="sports-hint">Racha actual: <strong>${streaks.currentStreak ?? 0}</strong> · Mejor racha: <strong>${streaks.bestStreak ?? 0}</strong></p>
    <div class="month-grid">${cells.map(c => `<span class="month-cell quiz-${escapeHtml(c.state || "sin-jugar")}">${c.day}</span>`).join("")}</div>
    <p class="sports-hint">Verde: acierto · Rojo: fallo · Gris: sin jugar.</p></section>`;
}
function seasonSummaryMarkup() {
  const summary = buildSeasonSummary({ porra: state.porra, events: byKeyEventsList(), quizHistory: state.quizHistory, favorites: state.favorites, favoriteCompetitions: state.favCompetitions, today: localDayISO() });
  const crests = followedTeamCrests(state.favorites, allEvents());
  const visits = stadiumVisitStats(state.stadiumVisits);
  return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">TU TEMPORADA EN MI-TV</p><h2>Tu resumen</h2></div></div>
    <p class="sports-hint">Porra: <strong>${summary.porra?.points ?? 0} pts</strong> (${summary.porra?.accuracyPercent ?? "–"}% acierto) · Quiz: <strong>${summary.quiz?.correct ?? 0}/${summary.quiz?.played ?? 0}</strong> · Mejor racha: <strong>${summary.bestStreak?.value ?? 0}</strong> · Sigues ${summary.followed?.teamCount ?? state.favorites.filter(f => f.type === "team").length} equipo(s) y ${summary.followed?.competitionCount ?? state.favCompetitions.length} competición(es).</p>
    ${crests.length ? `<div class="crest-row">${crests.map(c => c.hasCrest && c.crestUrl ? `<img class="crest-img big" src="${escapeHtml(c.crestUrl)}" alt="${escapeHtml(c.name)}" title="${escapeHtml(c.name)}" data-hide-on-error>` : `<span class="crest-initial" title="${escapeHtml(c.name)}">${escapeHtml(c.initial || "?")}</span>`).join("")}</div><p class="sports-hint">Escudos de tus equipos seguidos; si la fuente no trae escudo, se muestra la inicial.</p>` : ""}
    <p class="sports-hint">Estadios visitados: <strong>${visits.distinctStadiums ?? 0}</strong>${visits.stadiums?.length ? " · " + visits.stadiums.map(s => escapeHtml(s.stadium || s.name)).join(", ") : " — marca «Estuve allí» en la ficha de un partido."}</p>
    <div class="share-actions"><button class="secondary-button" type="button" data-season-pdf>⬇ Exportar tu temporada en PDF</button>
    <button class="secondary-button" type="button" data-season-pdf-share>Compartir PDF</button></div>
    ${state.seasonPdfMsg ? `<p class="sports-hint">${escapeHtml(state.seasonPdfMsg)}</p>` : ""}
    <p class="agenda-disclaimer">El PDF se genera en tu iPhone con tus datos locales (porra, quiz, equipos seguidos, estadios y guardados); nada se envía a ningún servidor.</p></section>`;
}
function byKeyEventsList() { return eventsByKey(); }
function savedMarkup() {
  const items = listSavedItems(state.savedItems);
  return `<section class="section-block"><div class="section-heading"><h2>Guardados</h2><span class="section-note">${items.length}</span></div>
    ${items.length ? items.map(item => `<div class="favorite-row"><strong>${item.type === "noticia" ? "📰" : "⚽"} ${escapeHtml(item.title)}</strong><small>${item.url ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">Abrir ↗</a>` : escapeHtml(item.subtitle || "")}</small><button class="secondary-button" type="button" data-unsave="${escapeHtml(item.id)}">Quitar</button></div>`).join("") : '<p class="sports-hint">Guarda partidos y noticias con ☆ para verlos aquí.</p>'}</section>`;
}
function backupMarkup() {
  return `<section class="section-block"><div class="section-heading"><h2>Copia de tus datos</h2></div>
    <p class="sports-hint">Exporta tus favoritos, porras, quiz, guardados y ajustes a un archivo local, o importa una copia anterior. Todo queda en tu dispositivo.</p>
    <div class="share-actions"><button class="secondary-button" type="button" id="backup-export">⬇ Exportar copia</button>
    <label class="secondary-button file-label">⬆ Importar copia<input id="backup-import" type="file" accept="application/json,.json" hidden></label>
    <button class="secondary-button" type="button" id="export-favorites-ics">📅 Agenda de favoritos a Apple Calendar</button></div>
    ${state.backupMsg ? `<p class="sports-hint">${escapeHtml(state.backupMsg)}</p>` : ""}</section>`;
}
function appearanceExtrasMarkup() {
  return `<section class="section-block"><div class="section-heading"><h2>Apariencia y avisos</h2></div>
    <p class="sports-hint">Tema automático: claro de día y oscuro de noche, según la hora de tu dispositivo.</p>
    <div class="share-actions">
      <button class="secondary-button" type="button" data-theme-mode="auto" aria-pressed="${state.themeMode === "auto"}">🕐 Automático</button>
      <button class="secondary-button" type="button" data-theme-mode="dark" aria-pressed="${state.themeMode === "dark"}">🌙 Oscuro</button>
      <button class="secondary-button" type="button" data-theme-mode="light" aria-pressed="${state.themeMode === "light"}">☀️ Claro</button>
      <button class="secondary-button" type="button" data-text-size="normal" aria-pressed="${state.textSize === "normal"}">Texto normal</button>
      <button class="secondary-button" type="button" data-text-size="large" aria-pressed="${state.textSize === "large"}">Texto grande</button>
      <button class="secondary-button" type="button" id="night-mode" aria-pressed="${state.nightMode}">🌃 Modo noche de partido ${state.nightMode ? "ON" : "OFF"}</button>
      <button class="secondary-button" type="button" id="vibrate-toggle" aria-pressed="${state.vibrateOnGoal}">📳 Vibración al gol ${state.vibrateOnGoal ? "ON" : "OFF"}</button>
    </div>
    <p class="sports-hint">Modo noche: pantalla atenuada para el sofá. Vibración: solo si tu iPhone/navegador lo permite y con la app abierta.</p>
    <label class="free-filter"><input type="checkbox" id="only-team" ${state.onlyTeam ? "checked" : ""}> Modo «solo mi equipo» (${escapeHtml(state.onlyTeamName)}) en agenda y noticias</label>
  </section>`;
}
function monthlyHistoryMarkup() {
  const history = porraHistory(state.porra, eventsByKey());
  const rows = monthlyHistory({ porraSeries: history.chartSeries || [], quizHistory: state.quizHistory, months: 6 });
  return `<section class="section-block"><div class="section-heading"><h2>Historial mensual · porras y quiz</h2></div>
    ${rows.map(r => `<div class="porra-bar-row monthly-row"><span>${escapeHtml(r.label)}</span><div class="porra-bar"><i data-bar-width="${r.porraBar}"></i></div><strong>${r.porraPoints} pts porra</strong><div class="porra-bar quiz-bar"><i data-bar-width="${r.quizBar}"></i></div><strong>${r.quizCorrect}/${r.quizPlayed} quiz</strong></div>`).join("")}
    <p class="sports-hint">Últimos 6 meses: puntos de porra (verde) y aciertos del quiz diario (azul), con meses sin actividad a cero. Solo datos guardados en tu dispositivo.</p></section>`;
}
function accessibilityMarkup() {
  return `<section class="section-block"><div class="section-heading"><h2>Accesibilidad</h2></div>
    <p class="sports-hint">Texto grande, contraste alto y lectura en voz alta de los resultados con la voz de tu iPhone.</p>
    <div class="share-actions">
      <button class="secondary-button" type="button" data-text-size="normal" aria-pressed="${state.textSize === "normal"}">Texto normal</button>
      <button class="secondary-button" type="button" data-text-size="large" aria-pressed="${state.textSize === "large"}">Texto grande</button>
      <button class="secondary-button" type="button" data-contrast="normal" aria-pressed="${state.contrast === "normal"}">Contraste normal</button>
      <button class="secondary-button" type="button" data-contrast="alto" aria-pressed="${state.contrast === "alto"}">Contraste alto</button>
      <button class="secondary-button" type="button" data-speak-results>🔊 Escuchar resultados</button>
      <button class="secondary-button" type="button" data-speak-day>🔊 Resumen hablado del día</button>
      <button class="secondary-button" type="button" data-speak-stop>⏹ Parar voz</button>
    </div>
    ${state.speechMsg ? `<p class="sports-hint">${escapeHtml(state.speechMsg)}</p>` : ""}
    <p class="sports-hint">La voz la pone iOS (Ajustes → Accesibilidad → Contenido leído); Mi TV solo le pasa el texto de los marcadores cargados.</p></section>`;
}

/* ===== Mi-TV 0.12.0 · Tanda 3 (ítems 6 y 7) ===== */
function stadiumRowMarkup(item, maxKm) {
  const pct = maxKm > 0 ? Math.max(2, Math.round((item.km / maxKm) * 100)) : 2;
  return `<div class="stadium-row"><div class="stadium-row-head"><strong>${escapeHtml(item.stadium)}</strong><span class="stadium-km">${escapeHtml(item.kmLabel)}</span></div>
    <small>${escapeHtml(item.club)} · ${escapeHtml(item.city)} · en línea recta desde Marbella</small>
    <div class="stadium-bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
    ${item.note ? `<p class="sports-hint">${escapeHtml(item.note)}</p>` : ""}
    <div class="share-actions">
      <a class="secondary-button" href="${escapeHtml(item.route.appleMaps)}" target="_blank" rel="noopener noreferrer">🧭 Ruta en Mapas ↗</a>
      <a class="secondary-button" href="${escapeHtml(item.route.googleMaps)}" target="_blank" rel="noopener noreferrer">Ruta en Google ↗</a>
      ${item.ticketsUrl ? `<a class="secondary-button" href="${escapeHtml(item.ticketsUrl)}" target="_blank" rel="noopener noreferrer">🎟 Entradas oficiales ↗</a>` : '<span class="sports-hint">🎟 Sin portal oficial de entradas verificado (25-12-2026)</span>'}
    </div></div>`;
}
function stadiumsMarkup() {
  const items = stadiumsByDistance();
  const maxKm = items.length ? items[items.length - 1].km : 0;
  const unverified = TICKETS_UNVERIFIED.map(u => `<p class="sports-hint"><strong>${escapeHtml(u.club)}:</strong> ${escapeHtml(u.note)}</p>`).join("");
  return `<section class="section-block stadiums-block" id="mapa-estadios"><div class="section-heading"><div><p class="eyebrow">DESDE MARBELLA · 0.12.0</p><h2>Mapa de estadios y entradas oficiales</h2></div><span class="section-note">${items.length} RECINTOS</span></div>
    <p class="sports-hint">${escapeHtml(STADIUM_DISTANCE_NOTE)}</p>
    ${items.map(item => stadiumRowMarkup(item, maxKm)).join("")}
    <h3>Entradas oficiales</h3>
    <p class="sports-hint">${escapeHtml(TICKETS_NOTE)}</p>
    ${unverified}</section>`;
}
function stadiumsHomeMarkup() {
  const items = stadiumsByDistance();
  const nearest = items.slice(0, 5);
  const maxKm = items.length ? items[items.length - 1].km : 0;
  return `<section class="section-block stadiums-block"><div class="section-heading"><div><p class="eyebrow">DESDE MARBELLA · NUEVO EN 0.12.0</p><h2>Mapa de estadios y entradas oficiales</h2></div><span class="section-note">${items.length} RECINTOS</span></div>
    <p class="sports-hint">Los más cercanos en línea recta desde Marbella. La lista completa, con ruta en Mapas/Google y entradas oficiales verificadas de 14 clubes, está en Más.</p>
    ${nearest.map(item => stadiumRowMarkup(item, maxKm)).join("")}
    <div class="share-actions"><button class="secondary-button" type="button" data-go="more">Ver todos en Más</button></div></section>`;
}
function moreExtrasMarkup() {
  return stadiumsMarkup() + appearanceExtrasMarkup() + accessibilityMarkup() + seasonSummaryMarkup() + monthlyHistoryMarkup() + porraExtrasMarkup() + quizStreakMarkup() + monthCalendarMarkup() + savedMarkup() + backupMarkup();
}
function applyThemeMode() {
  if (state.themeMode === "auto") {
    const hour = new Date().getHours();
    state.theme = hour >= 8 && hour < 20 ? "light" : "dark";
  } else state.theme = state.themeMode === "light" ? "light" : "dark";
}
function downloadTextFile(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
/* ===== Mi-TV 0.10.0 · Tanda 1 (items 1, 2, 8, 9, 10) ===== */
function upcomingCardMarkup() {
  const summary = upcomingSummary(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, limit: 5 });
  const rows = summary.items.map(item => `<div class="favorite-row upcoming-row"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(formatDate(item.startTime, { time: true }))}${item.competition ? " · " + escapeHtml(item.competition) : ""}${item.venue ? " · " + escapeHtml(item.venue) : ""}</small></div>`).join("");
  const when = value => formatDate(value, { time: true });
  return `<section class="section-block upcoming-card" id="proximos-partidos"><div class="section-heading"><div><p class="eyebrow">TARJETA RESUMEN</p><h2>Próximos partidos</h2></div><span class="section-note">${summary.scope === "favoritos" ? "TUS FAVORITOS" : "AGENDA"}</span></div>
    ${rows || '<p class="sports-hint">Sin próximos partidos con hora confirmada en la ventana cargada.</p>'}
    <p class="sports-hint">${escapeHtml(summary.note)}</p>
    <div class="share-actions"><a class="secondary-button" href="${escapeHtml(upcomingWhatsAppUrl(summary, { formatWhen: when }))}" target="_blank" rel="noopener noreferrer">Compartir por WhatsApp ↗</a>
    <button class="secondary-button" type="button" data-share-upcoming>Compartir tarjeta</button>
    <button class="secondary-button" type="button" data-copy-shortcut>Copiar acceso directo</button></div>
    ${state.summaryShareMsg ? `<p class="sports-hint">${escapeHtml(state.summaryShareMsg)}</p>` : ""}
    <p class="agenda-disclaimer">${escapeHtml(WIDGET_LIMIT_NOTE)} Para el atajo: en la app Atajos de iOS crea «Abrir URL» con el acceso directo copiado y añádelo a la pantalla de inicio; abrirá Mi TV justo en esta tarjeta.</p></section>`;
}
function daySpeechBlockMarkup() {
  return `<section class="section-block day-speech"><div class="section-heading"><div><p class="eyebrow">TU DÍA DEPORTIVO</p><h2>Resumen hablado del día</h2></div></div>
    <p class="sports-hint">Directos, resultados recientes, lo próximo de tus favoritos y titulares, leídos con la voz de tu iPhone. Solo datos cargados en la app; lo que la fuente no trae se declara en la propia lectura.</p>
    <div class="share-actions"><button class="primary-button" type="button" data-speak-day>🔊 Escuchar el resumen del día</button>
    <button class="secondary-button" type="button" data-speak-stop>⏹ Parar voz</button></div>
    ${state.speechMsg ? `<p class="sports-hint">${escapeHtml(state.speechMsg)}</p>` : ""}</section>`;
}
function secondScreenMarkup() {
  if (!state.secondScreenOpen) {
    return `<section class="section-block"><div class="section-heading"><div><p class="eyebrow">PARA VER EL PARTIDO</p><h2>Segunda pantalla</h2></div></div>
      <p class="sports-hint">Marcador grande, goleadores e incidencias y estadísticas del partido en directo que elijas, para dejarlo abierto mientras lo ves en la tele. Solo datos de la fuente; se refresca cada minuto con la app abierta.</p>
      <div class="share-actions"><button class="primary-button" type="button" data-second-screen-open>📺 Abrir segunda pantalla</button></div></section>`;
  }
  const pick = secondScreenPick(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, selectedKey: state.secondScreenKey });
  const event = pick.event;
  const options = allEvents()
    .filter(e => ["live", "scheduled"].includes(e.status))
    .sort((a, b) => (a.status === b.status ? String(a.startTime || "").localeCompare(String(b.startTime || "")) : a.status === "live" ? -1 : 1))
    .slice(0, 24)
    .map(e => { const k = e.providerId + ":" + e.id; return `<option value="${escapeHtml(k)}" ${event && k === event.providerId + ":" + event.id ? "selected" : ""}>${e.status === "live" ? "🔴 " : ""}${escapeHtml(e.home?.name || e.title)} vs ${escapeHtml(e.away?.name || "")}${e.competition ? " · " + escapeHtml(e.competition) : ""}</option>`; }).join("");
  if (!event) {
    return `<section class="section-block second-screen" id="segunda-pantalla"><div class="section-heading"><div><p class="eyebrow">SEGUNDA PANTALLA</p><h2>Sin partido que mostrar</h2></div>
      <button class="secondary-button" type="button" data-second-screen-close>✕ Cerrar</button></div>
      <p class="sports-hint">Las fuentes no han devuelto partidos en directo ni próximos en la ventana cargada. No se inventa ningún partido; actualiza la agenda y vuelve.</p>
      <div class="share-actions"><button class="secondary-button" type="button" data-second-screen-refresh>↻ Actualizar datos</button></div></section>`;
  }
  const key = event.providerId + ":" + event.id;
  const liveData = state.liveStatsByEvent[key];
  const rows = secondScreenStats(event, liveData?.rows || []);
  const incidents = secondScreenIncidents(event);
  const score = event.score && (event.score.home !== null || event.score.away !== null)
    ? `${escapeHtml(event.score.home ?? "–")} - ${escapeHtml(event.score.away ?? "–")}` : "– : –";
  const statsBody = rows.length
    ? `<div class="player-stat-head"><span>${escapeHtml(event.home?.name || "Local")}</span><span>Dato</span><span>${escapeHtml(event.away?.name || "Visitante")}</span></div>`
      + rows.map(r => `<div class="player-stat-row"><strong>${escapeHtml(r.home)}${escapeHtml(r.unit)}</strong><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(r.away)}${escapeHtml(r.unit)}</strong></div>`).join("")
    : `<p class="sports-hint">${liveData?.message ? escapeHtml(liveData.message) : "La fuente no ha publicado estadísticas de este partido en los datos cargados; no se estiman."}</p>`;
  return `<section class="section-block second-screen" id="segunda-pantalla"><div class="section-heading"><div><p class="eyebrow">SEGUNDA PANTALLA · ${escapeHtml(statusLabel(event.status).toUpperCase())}</p><h2>${escapeHtml(event.competition || "Partido")}</h2></div>
    <button class="secondary-button" type="button" data-second-screen-close>✕ Cerrar</button></div>
    <label class="filter-label">Partido<select id="second-screen-pick">${options}</select></label>
    <div class="second-screen-score"><span>${escapeHtml(event.home?.name || event.title)}</span><strong>${score}</strong><span>${escapeHtml(event.away?.name || "")}</span></div>
    <p class="sports-hint">${event.startTime ? escapeHtml(formatDate(event.startTime, { time: true })) : "Hora no disponible"}${event.venue ? " · " + escapeHtml(event.venue) : ""} · Se refresca cada minuto mientras Mi TV esté abierta; con la app cerrada iOS la suspende y el marcador se queda en el último dato.</p>
    ${scorersLineMarkup(event)}
    <h3>Estadísticas</h3>${statsBody}
    ${liveData?.status === "loading" ? '<p class="sports-hint">Consultando estadísticas en la fuente…</p>' : ""}
    <h3>Incidencias</h3>
    ${incidents.length ? incidents.map(i => `<div class="favorite-row"><strong>${escapeHtml(i.minute)} · ${escapeHtml(i.who)}</strong><small>${escapeHtml(i.type)}${i.detail ? " · " + escapeHtml(i.detail) : ""}</small></div>`).join("") : '<p class="sports-hint">La fuente no ha publicado incidencias ni goleadores de este partido en los datos cargados; no se deducen del marcador.</p>'}
    <div class="share-actions"><button class="secondary-button" type="button" data-second-screen-refresh>↻ Actualizar ahora</button>
    ${["live", "finished"].includes(event.status) ? `<button class="secondary-button" type="button" data-live-stats="${escapeHtml(key)}">📊 Estadísticas de la fuente (ESPN)</button>` : ""}</div>
    </section>`;
}
async function loadSecondScreenStats() {
  const pick = secondScreenPick(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, selectedKey: state.secondScreenKey });
  const event = pick.event;
  if (!event || !["live", "finished"].includes(event.status)) return;
  const key = event.providerId + ":" + event.id;
  if (state.liveStatsByEvent[key]?.status === "loading") return;
  state.liveStatsByEvent = { ...state.liveStatsByEvent, [key]: { status: "loading", rows: state.liveStatsByEvent[key]?.rows || [] } };
  render();
  const result = await fetchLiveMatchStats(event);
  state.liveStatsByEvent = { ...state.liveStatsByEvent, [key]: result };
  render();
}
function speakText(text) {
  if (!("speechSynthesis" in window)) { state.speechMsg = "Este navegador no ofrece lectura en voz alta; en Safari de iPhone debería estar disponible."; render(); return; }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-ES";
  const voice = window.speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith("es"));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
  state.speechMsg = "Leyendo: " + text;
  render();
}
function seasonPdfFile() {
  const summary = buildSeasonSummary({ porra: state.porra, events: byKeyEventsList(), quizHistory: state.quizHistory, favorites: state.favorites, favoriteCompetitions: state.favCompetitions, today: localDayISO() });
  const history = porraHistory(state.porra, eventsByKey());
  const monthlyRows = monthlyHistory({ porraSeries: history.chartSeries || [], quizHistory: state.quizHistory, months: 6 });
  const result = buildSeasonPdf({
    summary,
    stadiumVisits: listStadiumVisits(state.stadiumVisits),
    savedItems: listSavedItems(state.savedItems),
    monthlyRows,
    generatedAtLabel: formatDate(new Date().toISOString()),
    appVersion: APP_VERSION
  });
  return { ...result, blob: new Blob([result.bytes], { type: "application/pdf" }) };
}
function bindExtras(app) {
  app.querySelectorAll("[data-contrast]").forEach(b => b.addEventListener("click", () => {
    state.contrast = normalizeContrast(b.dataset.contrast);
    try { localStorage.setItem("mi-tv-contrast", state.contrast); } catch { /* declarado en Más */ }
    render();
  }));
  app.querySelector("[data-transfer-seen]")?.addEventListener("click", () => {
    const alerts = transferAlerts(state.news?.items || [], state.favorites, state.transferSeen);
    state.transferSeen = [...state.transferSeen, ...alerts.map(a => a.id)].slice(-200);
    saveLocal("mi-tv-transfer-seen", state.transferSeen); render();
  });
  app.querySelectorAll("[data-speak-results]").forEach(b => b.addEventListener("click", () => {
    if (!("speechSynthesis" in window)) { state.speechMsg = "Este navegador no ofrece lectura en voz alta; en Safari de iPhone debería estar disponible."; render(); return; }
    const text = resultsSpeechText(allEvents());
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "es-ES";
    const voice = window.speechSynthesis.getVoices().find(v => v.lang && v.lang.toLowerCase().startsWith("es"));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
    state.speechMsg = "Leyendo: " + text;
    render();
  }));
  app.querySelectorAll("[data-speak-stop]").forEach(b => b.addEventListener("click", () => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    state.speechMsg = "Lectura parada."; render();
  }));
  app.querySelectorAll("[data-season-calendar]").forEach(b => b.addEventListener("click", async () => {
    const team = b.dataset.seasonCalendar;
    state.seasonCalendar = { status: "loading", team }; render();
    try { state.seasonCalendar = { team, ...(await fetchTeamSeasonCalendar(allEvents(), team)) }; }
    catch (error) { state.seasonCalendar = { team, status: "error", events: [], message: "No se pudo consultar el calendario: " + (error.message || "error de red") + ". Puedes reintentarlo." }; }
    render();
  }));
  app.querySelector("[data-season-calendar-close]")?.addEventListener("click", () => { state.seasonCalendar = null; render(); });
  app.querySelectorAll("[data-live-stats]").forEach(b => b.addEventListener("click", async () => {
    const key = b.dataset.liveStats; const event = findEventByKey(key); if (!event) return;
    state.liveStatsByEvent = { ...state.liveStatsByEvent, [key]: { status: "loading", rows: [] } }; render();
    const result = await fetchLiveMatchStats(event);
    state.liveStatsByEvent = { ...state.liveStatsByEvent, [key]: result }; render();
  }));
  app.querySelectorAll("[data-open-club]").forEach(b => b.addEventListener("click", () => {
    state.clubTab = b.dataset.openClub;
    state.active = "club";
    render();
    loadClubStandings(state.clubTab);
    if (!state.sportsResult) refreshSports();
    if (!state.news && !state.newsLoading) refreshNews();
  }));
  app.querySelectorAll("[data-club-tab]").forEach(b => b.addEventListener("click", () => {
    state.clubTab = b.dataset.clubTab;
    render();
    loadClubStandings(state.clubTab);
  }));
  app.querySelectorAll("[data-quiniela-load]").forEach(b => b.addEventListener("click", () => { loadQuinielaResults(); }));
  app.querySelectorAll("[data-club-standings-retry]").forEach(b => b.addEventListener("click", () => {
    state.clubStandings = { ...state.clubStandings, [b.dataset.clubStandingsRetry]: undefined };
    loadClubStandings(b.dataset.clubStandingsRetry);
  }));
  app.querySelector("#team-search-form")?.addEventListener("submit", e => { e.preventDefault(); state.teamSearchQuery = app.querySelector("#team-search-query")?.value || ""; render(); });
  app.querySelectorAll("[data-follow-team]").forEach(b => b.addEventListener("click", () => {
    const name = b.dataset.followTeam;
    const exists = state.favorites.some(f => f.type === "team" && normalizedName(f.name) === normalizedName(name));
    state.favorites = exists ? state.favorites.filter(f => !(f.type === "team" && normalizedName(f.name) === normalizedName(name)))
      : [...state.favorites, { key: "team:local:" + normalizedName(name), id: "local:" + normalizedName(name), type: "team", name }];
    setFavorites(state.favorites); render();
  }));
  app.querySelectorAll("[data-save-event]").forEach(b => b.addEventListener("click", () => {
    const event = findEventByKey(b.dataset.saveEvent); if (!event) return;
    state.savedItems = toggleSavedItem(state.savedItems, { type: "partido", event, title: event.home?.name && event.away?.name ? `${event.home.name} vs ${event.away.name}` : event.title, subtitle: event.competition || "" });
    saveLocal(SAVED_ITEMS_KEY, state.savedItems); render();
  }));
  app.querySelectorAll("[data-save-news]").forEach(b => b.addEventListener("click", () => {
    state.savedItems = toggleSavedItem(state.savedItems, { type: "noticia", title: b.dataset.saveNewsTitle, url: b.dataset.saveNews });
    saveLocal(SAVED_ITEMS_KEY, state.savedItems); render();
  }));
  app.querySelectorAll("[data-unsave]").forEach(b => b.addEventListener("click", () => {
    state.savedItems = removeSavedItem(state.savedItems, b.dataset.unsave);
    saveLocal(SAVED_ITEMS_KEY, state.savedItems); render();
  }));
  app.querySelectorAll("[data-visit]").forEach(b => b.addEventListener("click", () => {
    const event = findEventByKey(b.dataset.visit); if (!event?.venue) return;
    try {
      state.stadiumVisits = hasStadiumVisit(state.stadiumVisits, { stadium: event.venue, event })
        ? removeStadiumVisit(state.stadiumVisits, { stadium: event.venue, event })
        : addStadiumVisit(state.stadiumVisits, { stadium: event.venue, event, date: event.eventDate || localDayISO() });
      saveLocal(STADIUM_VISITS_KEY, state.stadiumVisits);
    } catch (error) { state.backupMsg = error.message; }
    render();
  }));
  app.querySelectorAll("[data-weather]").forEach(b => b.addEventListener("click", async () => {
    const event = findEventByKey(b.dataset.weather); if (!event) return;
    const key = b.dataset.weather;
    state.weatherByEvent[key] = "Consultando el tiempo…"; render();
    try {
      const url = buildOpenMeteoUrl(event, event.startTime);
      if (!url) throw new Error("Sin coordenadas del estadio en la fuente.");
      const response = await fetchWithTimeout(url, {}, 12000);
      if (!response.ok) throw new Error("Open-Meteo no respondió (HTTP " + response.status + ").");
      const parsed = parseOpenMeteoForKickoff(await response.json(), event.startTime);
      state.weatherByEvent[key] = parsed
        ? `A la hora del partido: ${parsed.temperature ?? "–"} °C · lluvia ${parsed.precipitationProbability ?? "–"}% · viento ${parsed.windSpeed ?? "–"} km/h (Open-Meteo).`
        : "Open-Meteo no trae previsión para la hora del partido.";
    } catch (error) { state.weatherByEvent[key] = "No se pudo consultar el tiempo: " + error.message; }
    render();
  }));
  app.querySelectorAll("[data-quick]").forEach(b => b.addEventListener("click", () => {
    const key = b.dataset.quickEvent, action = b.dataset.quick, event = findEventByKey(key);
    if (!event) return;
    if (action === "calendario") app.querySelector(`[data-ics="${CSS.escape(key)}"]`)?.click();
    else if (action === "compartir") app.querySelector(`[data-whatsapp="${CSS.escape(key)}"]`)?.click();
    else if (action === "guardar" || action === "quitar-guardado") app.querySelector(`[data-save-event="${CSS.escape(key)}"]`)?.click();
    else if (action === "seguir" || action === "dejar-de-seguir") { const name = event.home?.name; if (name) { state.teamSearchQuery = name; } render(); }
    else { state.expandedEvent = key; render(); }
  }));
  app.querySelectorAll("[data-event]").forEach(button => {
    let timer = null;
    button.addEventListener("pointerdown", () => { timer = setTimeout(() => { state.expandedEvent = button.dataset.event; render(); }, 550); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => button.addEventListener(ev, () => clearTimeout(timer)));
  });
  app.querySelectorAll("[data-month]").forEach(b => b.addEventListener("click", () => { state.monthOffset = (state.monthOffset || 0) + Number(b.dataset.month); render(); }));
  app.querySelectorAll("[data-theme-mode]").forEach(b => b.addEventListener("click", () => {
    state.themeMode = b.dataset.themeMode; try { localStorage.setItem("mi-tv-theme-mode", state.themeMode); } catch { /* se avisa en Más si no se guarda */ } applyThemeMode(); render();
  }));
  app.querySelector("#night-mode")?.addEventListener("click", () => { state.nightMode = !state.nightMode; saveLocal("mi-tv-night-mode", state.nightMode); render(); });
  app.querySelector("#vibrate-toggle")?.addEventListener("click", () => { state.vibrateOnGoal = !state.vibrateOnGoal; saveLocal("mi-tv-vibrate", state.vibrateOnGoal); render(); });
  app.querySelector("#only-team")?.addEventListener("change", e => { state.onlyTeam = e.target.checked; saveLocal("mi-tv-only-team", state.onlyTeam); render(); });
  app.querySelector("#stakes-only")?.addEventListener("change", e => { state.stakesOnly = e.target.checked; render(); });
  app.querySelectorAll("[data-collapse-yesterday]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.collapseYesterday;
    state.collapsedYesterday = state.collapsedYesterday.includes(id) ? state.collapsedYesterday.filter(x => x !== id) : [...state.collapsedYesterday, id];
    render();
  }));
  app.querySelectorAll("[data-news-filter]").forEach(b => b.addEventListener("click", () => { state.newsFilter = b.dataset.newsFilter; render(); }));
  app.querySelector("#reading-toggle")?.addEventListener("click", () => { state.readingMode = !state.readingMode; saveLocal("mi-tv-reading", state.readingMode); render(); });
  app.querySelector("#backup-export")?.addEventListener("click", () => {
    try {
      const text = serializeBackup({ favorites: state.favorites, favoriteCompetitions: state.favCompetitions, porra: state.porra, quizAnswer: state.quizAnswer, quizHistory: state.quizHistory, savedItems: state.savedItems, stadiumVisits: state.stadiumVisits, settings: { theme: state.theme, themeMode: state.themeMode, textSize: state.textSize, homeOrder: state.homeOrder, alertsEnabled: state.alertsEnabled } });
      downloadTextFile("mi-tv-copia.json", text, "application/json;charset=utf-8");
      state.backupMsg = "Copia exportada: guárdala donde quieras; contiene solo tus datos locales de Mi-TV.";
    } catch (error) { state.backupMsg = "No se pudo exportar: " + error.message; }
    render();
  });
  app.querySelector("#backup-import")?.addEventListener("change", async e => {
    const file = e.target.files?.[0]; if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("La copia supera el límite local de 5 MB; no se ha aplicado nada.");
      const data = importBackup(await file.text());
      state.favorites = data.favorites || []; setFavorites(state.favorites);
      state.favCompetitions = data.favoriteCompetitions || []; saveLocal("mi-tv-fav-competitions", state.favCompetitions);
      state.porra = data.porra || {}; saveLocal("mi-tv-porra", state.porra);
      state.quizHistory = data.quizHistory || []; saveLocal(QUIZ_HISTORY_KEY, state.quizHistory);
      state.savedItems = data.savedItems || []; saveLocal(SAVED_ITEMS_KEY, state.savedItems);
      state.stadiumVisits = data.stadiumVisits || []; saveLocal(STADIUM_VISITS_KEY, state.stadiumVisits);
      if (data.settings?.homeOrder) { state.homeOrder = normalizeHomeOrder(data.settings.homeOrder); saveLocal("mi-tv-home-order", state.homeOrder); }
      // Texto plano, como lo lee readTextSize: con saveLocal quedaba
      // entrecomillado y el ajuste se perdía al reabrir la app.
      if (data.settings?.textSize) { state.textSize = data.settings.textSize; try { localStorage.setItem("mi-tv-text-size", state.textSize); } catch { /* declarado abajo */ } }
      if (data.settings?.themeMode || data.settings?.theme) {
        state.themeMode = data.settings.themeMode || data.settings.theme;
        try {
          localStorage.setItem("mi-tv-theme-mode", state.themeMode);
          if (data.settings.theme) localStorage.setItem("mi-tv-theme", data.settings.theme);
        } catch { /* declarado abajo */ }
      }
      if (typeof data.settings?.alertsEnabled === "boolean") {
        state.alertsEnabled = data.settings.alertsEnabled;
        saveAlertSetting(state.alertsEnabled);
        startAlertPoller();
      }
      state.backupMsg = "Copia importada correctamente."
        + (state.alertsEnabled && (!("Notification" in window) || Notification.permission !== "granted")
          ? " Las alertas vienen activadas en la copia, pero este dispositivo aún no ha dado permiso de notificaciones: actívalo en «Alertas de tus equipos»."
          : "");
    } catch (error) { state.backupMsg = error.message || "Copia no válida; no se ha aplicado nada."; }
    render();
  });
  app.querySelector("#export-favorites-ics")?.addEventListener("click", () => {
    const result = buildFavoritesIcs(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, watchOptionsFor: e => getWatchOptions(e) });
    if (result.ics) { downloadTextFile(result.filename || "mi-tv-favoritos.ics", result.ics, "text/calendar;charset=utf-8"); state.backupMsg = result.message || `Agenda exportada con ${result.count} partido(s).`; }
    else state.backupMsg = result.message || "Sin partidos próximos de favoritos con hora confirmada para exportar.";
    render();
  });
  app.querySelectorAll("[data-speak-day]").forEach(b => b.addEventListener("click", () => {
    speakText(daySpeechText(allEvents(), {
      favorites: state.favorites, favoriteCompetitions: state.favCompetitions,
      newsItems: state.news?.items || [],
      formatWhen: value => formatDate(value, { time: true })
    }));
  }));
  app.querySelectorAll("[data-share-upcoming]").forEach(b => b.addEventListener("click", async () => {
    const summary = upcomingSummary(allEvents(), { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, limit: 5 });
    const text = upcomingSummaryText(summary, { formatWhen: value => formatDate(value, { time: true }) });
    try {
      if (navigator.share) { await navigator.share({ title: "Mi TV · Próximos partidos", text }); state.summaryShareMsg = "Tarjeta compartida."; }
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); state.summaryShareMsg = "Este navegador no ofrece hoja de compartir aquí: tarjeta copiada al portapapeles."; }
      else state.summaryShareMsg = "Compartir no está disponible en este navegador; usa el botón de WhatsApp.";
    } catch (error) {
      state.summaryShareMsg = error?.name === "AbortError" ? "Compartir cancelado; no se ha enviado nada." : "No se pudo compartir: " + (error.message || "error desconocido") + ". Prueba con WhatsApp.";
    }
    render();
  }));
  app.querySelectorAll("[data-copy-shortcut]").forEach(b => b.addEventListener("click", async () => {
    const url = new URL("./?vista=proximos", document.baseURI).href;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); state.summaryShareMsg = "Acceso directo copiado: " + url + " — pégalo en un atajo «Abrir URL» de iOS y añádelo a la pantalla de inicio."; }
      else state.summaryShareMsg = "Copia este acceso directo para tu atajo de iOS: " + url;
    } catch { state.summaryShareMsg = "Copia este acceso directo para tu atajo de iOS: " + url; }
    render();
  }));
  app.querySelectorAll("[data-second-screen-open]").forEach(b => b.addEventListener("click", () => {
    state.secondScreenOpen = true; render(); loadSecondScreenStats();
    document.querySelector("#segunda-pantalla")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  app.querySelectorAll("[data-second-screen]").forEach(b => b.addEventListener("click", () => {
    state.secondScreenKey = b.dataset.secondScreen;
    state.secondScreenOpen = true;
    state.active = "home";
    render(); loadSecondScreenStats();
    document.querySelector("#segunda-pantalla")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  app.querySelectorAll("[data-second-screen-close]").forEach(b => b.addEventListener("click", () => { state.secondScreenOpen = false; render(); }));
  app.querySelectorAll("[data-second-screen-refresh]").forEach(b => b.addEventListener("click", async () => {
    b.disabled = true;
    await refreshSports();
    await loadSecondScreenStats();
  }));
  app.querySelector("#second-screen-pick")?.addEventListener("change", e => {
    state.secondScreenKey = e.target.value; render(); loadSecondScreenStats();
  });
  app.querySelectorAll("[data-season-pdf]").forEach(b => b.addEventListener("click", () => {
    try {
      const file = seasonPdfFile();
      const url = URL.createObjectURL(file.blob);
      const link = document.createElement("a");
      link.href = url; link.download = file.filename;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      state.seasonPdfMsg = `PDF generado en tu dispositivo (${file.pages} página(s)): guárdalo en Archivos. Contiene solo tus datos locales de Mi-TV.`;
    } catch (error) { state.seasonPdfMsg = "No se pudo generar el PDF: " + (error.message || "error desconocido") + ". Tus datos no se han tocado."; }
    render();
  }));
  app.querySelectorAll("[data-season-pdf-share]").forEach(b => b.addEventListener("click", async () => {
    try {
      const file = seasonPdfFile();
      const pdfFile = new File([file.blob], file.filename, { type: "application/pdf" });
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({ files: [pdfFile], title: "Mi TV · Tu temporada" });
        state.seasonPdfMsg = "PDF compartido desde tu dispositivo.";
      } else {
        state.seasonPdfMsg = "Este navegador no permite compartir el archivo aquí; usa «Exportar tu temporada en PDF» para descargarlo en Archivos.";
      }
    } catch (error) {
      state.seasonPdfMsg = error?.name === "AbortError" ? "Compartir cancelado; no se ha enviado nada." : "No se pudo compartir el PDF: " + (error.message || "error desconocido") + ".";
    }
    render();
  }));
  app.querySelectorAll("[data-push-check]").forEach(b => b.addEventListener("click", async () => {
    b.disabled = true;
    try {
      const cap = pushCapability(pushEnvironment());
      if (!cap.pushManager || !cap.serviceWorker) {
        state.pushMsg = "Este navegador no expone PushManager aquí: no puede haber suscripción push desde esta ventana. " + PUSH_LIMIT_NOTE;
      } else {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          state.pushMsg = "Existe una suscripción push en este dispositivo, pero Mi TV no tiene servidor que le envíe avisos: sin servidor VAPID no llegará ningún push con la app cerrada. " + PUSH_SERVER_NEEDED;
        } else {
          const request = buildPushSubscriptionRequest("");
          state.pushMsg = "Sin suscripción push (correcto: no se crea ninguna falsa). " + request.message;
        }
      }
    } catch (error) {
      state.pushMsg = "No se pudo comprobar la suscripción: " + (error.message || "error desconocido") + ". Los avisos locales con la app abierta no se ven afectados.";
    }
    render();
  }));
  app.querySelectorAll("[data-push-test]").forEach(b => b.addEventListener("click", async () => {
    if (!("Notification" in window)) { state.pushMsg = "Este navegador no permite notificaciones web aquí. En iPhone: iOS 16.4+ y Mi TV en la pantalla de inicio."; render(); return; }
    if (Notification.permission !== "granted") { state.pushMsg = "Primero activa las notificaciones con el botón de arriba y concede el permiso; sin permiso no se puede probar el aviso."; render(); return; }
    const ok = await deliverAlert("Mi TV · aviso de prueba", "Así se vería un aviso local de gol o comienzo mientras Mi TV vive en tu iPhone. Con la app cerrada no hay push real sin servidor.", "mi-tv-prueba");
    state.pushMsg = ok ? "Aviso de prueba enviado a las notificaciones del sistema. Es un aviso local, no push de servidor." : "El sistema no ha mostrado el aviso de prueba; revisa el permiso de notificaciones de Mi TV en Ajustes de iOS.";
    render();
  }));
  app.querySelector("#compare-a")?.addEventListener("change", e => { state.compareA = e.target.value; render(); });
  app.querySelector("#compare-b")?.addEventListener("change", e => { state.compareB = e.target.value; render(); });
  app.querySelector("#leaders-team")?.addEventListener("change", e => { state.leadersTeam = e.target.value; render(); });
}
function checkGoalAndFreeAlerts(previousEvents, currentEvents) {
  const goals = detectGoalAlerts(previousEvents, currentEvents, { favorites: state.favorites, favoriteCompetitions: state.favCompetitions, emittedIds: state.goalAlertedIds });
  for (const goal of goals) {
    pushMatchToast({ dedupeKey: goal.id, type: "score", title: goal.title || "¡Gol!", home: goal.home, away: goal.away, score: goal.score, competition: goal.competition });
    if (state.vibrateOnGoal && navigator.vibrate) navigator.vibrate([120, 60, 120]);
    if (state.alertsEnabled) deliverAlert("Mi TV · ¡Gol!", goal.text || goal.title || "Gol de tu equipo", goal.id);
    state.goalAlertedIds = [...state.goalAlertedIds, goal.id];
  }
  saveLocal("mi-tv-goal-alerted", state.goalAlertedIds.slice(-200));
  const free = freeMatchAlerts(currentEvents, e => getWatchOptions(e), { emittedIds: state.freeAlertedIds });
  for (const alert of free) {
    pushMatchToast({ dedupeKey: alert.id, type: "score", title: "Partido en abierto confirmado", home: alert.home, away: alert.away, competition: alert.competition });
    if (state.alertsEnabled) deliverAlert("Mi TV · partido en abierto", alert.text || "Hay un partido gratis confirmado en España", alert.id);
    state.freeAlertedIds = [...state.freeAlertedIds, alert.id];
  }
  saveLocal("mi-tv-free-alerted", state.freeAlertedIds.slice(-200));
}

// Acceso directo del atajo de iOS (item 2): ?vista=proximos abre Inicio
// justo en la tarjeta de próximos partidos.
const summaryView = summaryViewFromSearch(window.location.search);
if (summaryView === "proximos") state.active = "home";
render();
if (summaryView === "proximos") {
  window.setTimeout(() => document.querySelector("#proximos-partidos")?.scrollIntoView({ block: "start" }), 350);
}
refreshSports();
refreshNews();

// Refresco periódico de datos y comprobación de nuevas versiones.
// En iOS solo puede ejecutarse mientras la PWA está activa; al volver a primer plano
// se comprueba si han pasado 15 minutos desde la última consulta.
const AUTO_REFRESH_MS = 15 * 60 * 1000;
let lastAutomaticRefresh = Date.now();
let serviceWorkerRegistration = null;
async function checkApplicationUpdate() {
  if (!("serviceWorker" in navigator) || !import.meta.env.PROD) return;
  try {
    serviceWorkerRegistration = serviceWorkerRegistration || await navigator.serviceWorker.ready;
    await serviceWorkerRegistration.update();
  } catch (error) {
    console.warn("No se pudo comprobar si hay una versión nueva:", error);
  }
}
function runAutomaticRefresh() {
  if (document.visibilityState !== "visible") return;
  if (state.loadingSports) return;
  lastAutomaticRefresh = Date.now();
  refreshSports();
  checkApplicationUpdate();
}
setInterval(runAutomaticRefresh, AUTO_REFRESH_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  // Al volver a primer plano, el aviso previo se comprueba enseguida con
  // los datos ya cargados; iOS pudo suspender la app mientras tanto.
  checkFavoriteAlerts().catch(error => console.warn("No se pudieron comprobar los avisos:", error));
  if (Date.now() - lastAutomaticRefresh >= AUTO_REFRESH_MS) {
    runAutomaticRefresh();
  }
});

// Aviso previo de favoritos: control cada minuto con la app abierta,
// haya o no permiso de notificaciones (sin permiso, aviso dentro de la app).
startAlertPoller();
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register(new URL("./sw.js", document.baseURI)).then(async registration => {
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController) window.location.reload();
      hadController = true;
    });
    serviceWorkerRegistration = registration;
    await checkApplicationUpdate();
  }).catch(error => {
    console.warn("No se pudo registrar o actualizar la aplicación:", error);
  }));
}
