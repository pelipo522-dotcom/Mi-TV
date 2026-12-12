import "./styles.css";
import { createSportsServices } from "./data/providers/index.js";

const navigation = [
  { id: "home", label: "Inicio", icon: "⌂" },
  { id: "agenda", label: "Agenda", icon: "▦" },
  { id: "search", label: "Buscar", icon: "⌕" },
  { id: "watch", label: "Ver", icon: "▷" },
  { id: "more", label: "Más", icon: "•••" }
];
const sportsServices = createSportsServices();
const today = localDate(new Date());
let agendaRequestId = 0;
const state = {
  active: "home",
  loadingSports: false,
  sportsResult: null,
  sportsError: null,
  selectedDate: today,
  selectedSport: "all",
  expandedEvent: null
};

function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function addDays(value, amount) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return localDate(date);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
function formatDate(value, options = {}) {
  if (!value) return "Hora pendiente";
  return new Intl.DateTimeFormat("es-ES", {
    weekday: options.short ? "short" : "long",
    day: "2-digit", month: "long",
    ...(options.time ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Madrid"
  }).format(new Date(value));
}
function sportLabel(sport) {
  return ({
    football: "Fútbol", basketball: "Baloncesto", tennis: "Tenis",
    formula1: "Fórmula 1", motogp: "MotoGP", cycling: "Ciclismo", other: "Otros"
  })[sport] || "Deporte";
}
function statusLabel(status) {
  return ({
    scheduled: "Programado", live: "En directo", finished: "Finalizado",
    postponed: "Aplazado", cancelled: "Cancelado", unknown: "Estado sin confirmar"
  })[status] || "Sin confirmar";
}
function currentEvents() {
  const events = state.sportsResult?.events || [];
  return events.filter(event => {
    const matchesDate = event.startTime
      ? event.startTime.slice(0, 10) === state.selectedDate
      : false;
    const matchesSport = state.selectedSport === "all" || event.sport === state.selectedSport;
    return matchesDate && matchesSport;
  });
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
      <div><span>Fuente</span><strong>${escapeHtml(event.providerId)}</strong></div>
      ${event.sourceUrl ? `<a href="${escapeHtml(event.sourceUrl)}" target="_blank" rel="noopener noreferrer">Consultar fuente del evento ↗</a>` : ""}
    </div>` : "";
  return `
    <article class="event-card">
      <button class="event-toggle" type="button" data-event="${escapeHtml(event.providerId + ":" + event.id)}" aria-expanded="${isExpanded}">
        <div class="event-main">
          <div class="event-competition">${escapeHtml(event.competition || sportLabel(event.sport))}</div>
          <div class="event-teams">${title}</div>
          <div class="event-meta">${escapeHtml(formatDate(event.startTime, {time:true}))} · ${escapeHtml(statusLabel(event.status))}</div>
        </div>
        <div class="event-trailing">${score}<span class="expand-chevron">${isExpanded ? "−" : "+"}</span></div>
      </button>
      ${detail}
    </article>`;
}
function providerStatusMarkup() {
  const providers = state.sportsResult?.providers || [];
  if (!providers.length) return "";
  return `<div class="provider-status">Fuentes consultadas: ${providers.map(provider =>
    `<span class="provider-pill ${provider.status === "ok" ? "ok" : "error"}">${escapeHtml(provider.id)} · ${provider.status === "ok" ? "disponible" : "sin conexión"}</span>`
  ).join("")}</div>`;
}
function resultsMarkup(limit = Infinity) {
  if (state.loadingSports) return '<div class="empty-state compact"><div class="loader"></div><h2>Consultando la agenda…</h2><p>Estamos solicitando información a las fuentes deportivas.</p></div>';
  if (state.sportsError) return `<div class="empty-state compact"><h2>No se pudo actualizar</h2><p>${escapeHtml(state.sportsError)}</p><button class="secondary-button" id="retry-agenda" type="button">Reintentar</button></div>`;
  if (!state.sportsResult) return '<p class="sports-hint">Todavía no se ha consultado ninguna fuente.</p>';
  const events = currentEvents();
  if (!events.length) return '<div class="empty-state compact"><div class="empty-icon">◷</div><h2>No hay eventos disponibles</h2><p>Las fuentes consultadas no han devuelto eventos para este día y filtro. No significa necesariamente que no haya competiciones.</p></div>';
  return events.slice(0, limit).map(eventMarkup).join("");
}
function sportsPanelMarkup() {
  const events = currentEvents();
  return `
    <section class="section-block sports-panel" aria-labelledby="sports-panel-title">
      <div class="section-heading">
        <div><p class="eyebrow">DATOS DEPORTIVOS</p><h2 id="sports-panel-title">Agenda del día</h2></div>
        <button class="refresh-button" id="refresh-sports" type="button" ${state.loadingSports ? "disabled" : ""}>${state.loadingSports ? "…" : "Actualizar ↻"}</button>
      </div>
      <div class="date-strip">
        <button class="date-arrow" id="home-prev" aria-label="Día anterior">‹</button>
        <div><strong>${escapeHtml(formatDate(state.selectedDate + "T12:00:00"))}</strong><small>${state.selectedDate === today ? "HOY" : state.selectedDate}</small></div>
        <button class="date-arrow" id="home-next" aria-label="Día siguiente">›</button>
      </div>
      <div class="sports-results">${state.loadingSports ? resultsMarkup(4) : events.length ? events.slice(0,4).map(eventMarkup).join("") : resultsMarkup(4)}</div>
      ${providerStatusMarkup()}
      <button class="text-link" type="button" data-go="agenda">Abrir agenda completa →</button>
      <div class="provider-attributions">
        <a href="https://www.thesportsdb.com/" target="_blank" rel="noopener noreferrer">TheSportsDB</a>
        <a href="https://www.openligadb.de/en/license" target="_blank" rel="noopener noreferrer">OpenLigaDB · ODbL 1.0</a>
        <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">OpenF1</a>
      </div>
    </section>`;
}
function agendaView() {
  return `
    <section class="welcome-row"><div><p class="eyebrow">TU CALENDARIO DEPORTIVO</p><h1>Agenda</h1></div><span class="section-note">MI TV</span></section>
    <section class="agenda-toolbar">
      <div class="date-navigation">
        <button class="date-arrow" id="agenda-prev" aria-label="Día anterior">‹</button>
        <label class="date-picker-label">Selecciona el día<input id="agenda-date" type="date" value="${escapeHtml(state.selectedDate)}"></label>
        <button class="date-arrow" id="agenda-next" aria-label="Día siguiente">›</button>
      </div>
      <button class="today-button" id="agenda-today" type="button">Hoy</button>
      <label class="filter-label">Deporte
        <select id="sport-filter">
          <option value="all" ${state.selectedSport === "all" ? "selected" : ""}>Todos los deportes</option>
          <option value="football" ${state.selectedSport === "football" ? "selected" : ""}>Fútbol</option>
          <option value="basketball" ${state.selectedSport === "basketball" ? "selected" : ""}>Baloncesto</option>
          <option value="tennis" ${state.selectedSport === "tennis" ? "selected" : ""}>Tenis</option>
          <option value="formula1" ${state.selectedSport === "formula1" ? "selected" : ""}>Fórmula 1</option>
          <option value="motogp" ${state.selectedSport === "motogp" ? "selected" : ""}>MotoGP</option>
          <option value="cycling" ${state.selectedSport === "cycling" ? "selected" : ""}>Ciclismo</option>
          <option value="other" ${state.selectedSport === "other" ? "selected" : ""}>Otros</option>
        </select>
      </label>
    </section>
    <section class="agenda-summary">
      <div><p class="eyebrow">EVENTOS ENCONTRADOS</p><strong>${currentEvents().length}</strong><span>para el día seleccionado</span></div>
      <button class="refresh-button" id="refresh-sports" type="button" ${state.loadingSports ? "disabled" : ""}>${state.loadingSports ? "Consultando…" : "Actualizar fuentes ↻"}</button>
    </section>
    <section class="section-block agenda-list">
      <div class="section-heading"><h2>${escapeHtml(formatDate(state.selectedDate + "T12:00:00"))}</h2><span class="section-note">${escapeHtml(sportLabel(state.selectedSport))}</span></div>
      <div class="sports-results">${resultsMarkup()}</div>
      ${providerStatusMarkup()}
    </section>
    <p class="agenda-disclaimer">La disponibilidad depende de la cobertura de cada proveedor. Los horarios se muestran en hora peninsular española cuando la fuente proporciona una hora válida. Un estado desconocido no se interpreta como partido en directo.</p>
    <div class="provider-attributions">
      <a href="https://www.thesportsdb.com/" target="_blank" rel="noopener noreferrer">TheSportsDB</a>
      <a href="https://www.openligadb.de/en/license" target="_blank" rel="noopener noreferrer">OpenLigaDB · ODbL 1.0</a>
      <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">OpenF1</a>
    </div>`;
}
function placeholderView(id) {
  const content = {
    search: ["Buscar deporte", "Aquí llegará la búsqueda por equipo, deportista, país y competición."],
    watch: ["Ver eventos", "Aquí aparecerán opciones de retransmisión autorizadas y fuentes identificadas."],
    more: ["Más de Mi TV", "Aquí estarán favoritos, alertas, ajustes, privacidad y Mi TV AI."]
  }[id] || ["Mi TV", "Estamos preparando esta sección."];
  return `
    <section class="welcome-row"><div><p class="eyebrow">MI TV</p><h1>${content[0]}</h1></div></section>
    <section class="empty-state"><div class="empty-icon">✦</div><h2>Estamos preparando esta sección</h2><p>${content[1]}</p><button class="secondary-button" type="button" data-go="home">Volver a Inicio</button></section>`;
}
function homeView() {
  return `
    <section class="welcome-row">
      <div><p class="eyebrow">TU CENTRO DEPORTIVO</p><h1>Todo el deporte.<br><span class="muted-heading">En un solo lugar.</span></h1></div>
      <span class="live-indicator"><i></i> FUENTES PÚBLICAS</span>
    </section>
    <section class="feature-card" aria-labelledby="feature-title">
      <div class="feature-glow"></div><div class="feature-content">
        <span class="feature-kicker">MI TV · DEPORTE EN VIVO</span>
        <h2 id="feature-title">Tu próxima emoción<br>empieza aquí.</h2>
        <p>Consulta eventos deportivos, fechas y fuentes de información en un solo sitio.</p>
        <button class="primary-button" type="button" data-go="agenda">Explorar agenda <span>→</span></button>
      </div><div class="feature-ball" aria-hidden="true">⚽</div>
    </section>
    ${sportsPanelMarkup()}
    <section class="section-block"><div class="section-heading"><div><p class="eyebrow">A TU MANERA</p><h2>Tu deporte, tu centro</h2></div><span class="section-note">MI TV</span></div>
      <div class="quick-grid">
        <button class="quick-card" data-go="agenda"><span class="quick-icon green">▦</span><strong>Agenda</strong><small>Próximos eventos</small></button>
        <button class="quick-card" data-go="search"><span class="quick-icon blue">⌕</span><strong>Buscar</strong><small>Equipos y deportes</small></button>
        <button class="quick-card" data-go="watch"><span class="quick-icon purple">▷</span><strong>Ver</strong><small>Opciones autorizadas</small></button>
        <button class="quick-card" data-go="more"><span class="quick-icon orange">✦</span><strong>Mi TV AI</strong><small>Asistente deportivo</small></button>
      </div>
    </section>
    <section class="section-block coming-section"><div class="section-heading"><div><p class="eyebrow">EN DESARROLLO</p><h2>La experiencia Mi TV</h2></div></div>
      <p class="muted-copy">Estamos ampliando competiciones, perfiles, alertas, búsqueda de retransmisiones autorizadas y radio española.</p>
      <div class="status-line"><span class="status-dot"></span> Núcleo deportivo y agenda funcional en desarrollo</div>
    </section>`;
}
function render() {
  const app = document.querySelector("#app");
  const content = state.active === "home" ? homeView()
    : state.active === "agenda" ? agendaView()
    : placeholderView(state.active);
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="Mi TV, inicio" data-go="home"><span class="brand-mark">M</span><span>mi<span class="brand-accent">TV</span></span></a>
        <div class="topbar-actions"><button class="icon-button" type="button" aria-label="Buscar" data-go="search">⌕</button><button class="avatar-button" type="button" aria-label="Mi perfil" data-go="more">JT</button></div>
      </header>
      <main class="main-content">${content}</main>
      <nav class="bottom-nav" aria-label="Navegación principal">
        ${navigation.map(item => `<button class="nav-item ${state.active === item.id ? "active" : ""}" type="button" data-go="${item.id}" ${state.active === item.id ? 'aria-current="page"' : ""}><span class="nav-icon">${item.icon}</span><span>${item.label}</span></button>`).join("")}
      </nav>
    </div>`;
  app.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => {
    state.active = button.dataset.go;
    render();
    if (state.active === "agenda" && !state.sportsResult) refreshSports();
  }));
  app.querySelectorAll("[data-event]").forEach(button => button.addEventListener("click", () => {
    state.expandedEvent = state.expandedEvent === button.dataset.event ? null : button.dataset.event;
    render();
  }));
  app.querySelector("#refresh-sports")?.addEventListener("click", refreshSports);
  app.querySelector("#retry-agenda")?.addEventListener("click", refreshSports);
  const changeDate = value => {
    if (!value) return;
    state.selectedDate = value;
    state.expandedEvent = null;
    render();
    refreshSports();
  };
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
    refreshSports();
  });
}
async function refreshSports() {
  const requestId = ++agendaRequestId;
  state.loadingSports = true;
  state.sportsError = null;
  render();
  try {
    const result = await sportsServices.sports.getAgenda({
      from: state.selectedDate,
      sport: state.selectedSport
    });
    if (requestId !== agendaRequestId) return;
    state.sportsResult = result;
  } catch (error) {
    if (requestId !== agendaRequestId) return;
    state.sportsError = "No se han podido consultar las fuentes. Comprueba la conexión e inténtalo de nuevo.";
    console.warn("Sports providers unavailable:", error);
  } finally {
    if (requestId === agendaRequestId) {
      state.loadingSports = false;
      render();
    }
  }
}
render();
refreshSports();
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(error => {
    console.warn("No se pudo registrar el modo offline:", error);
  }));
}
