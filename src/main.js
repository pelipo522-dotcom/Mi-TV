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
const state = { active: "home", loadingSports: false, sportsResult: null, sportsError: null };

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function formatDate(value) {
  if (!value) return "Hora pendiente";
  return new Intl.DateTimeFormat("es-ES", {
    weekday: "short", day: "2-digit", month: "short",
    hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid"
  }).format(new Date(value));
}

function eventMarkup(event) {
  const home = event.home?.name;
  const away = event.away?.name;
  const score = event.score && (event.score.home !== null || event.score.away !== null)
    ? `<strong class="event-score">${escapeHtml(event.score.home ?? "–")} : ${escapeHtml(event.score.away ?? "–")}</strong>`
    : "";
  const names = home && away
    ? `<span>${escapeHtml(home)}</span><span class="versus">vs</span><span>${escapeHtml(away)}</span>`
    : `<span>${escapeHtml(event.title)}</span>`;
  return `
    <article class="event-row">
      <div class="event-main">
        <div class="event-competition">${escapeHtml(event.competition || "Fútbol")}</div>
        <div class="event-teams">${names}</div>
        <div class="event-meta">${escapeHtml(formatDate(event.startTime))} · ${escapeHtml(event.status)}</div>
      </div>
      ${score}
    </article>
  `;
}

function sportsPanelMarkup() {
  const result = state.sportsResult;
  const providers = result?.providers || [];
  const events = result?.events || [];
  let body = '<p class="sports-hint">Consulta fuentes públicas para obtener eventos. No mostramos marcadores inventados.</p>';

  if (state.loadingSports) {
    body = '<p class="sports-hint">Consultando proveedores deportivos…</p>';
  } else if (state.sportsError) {
    body = `<p class="sports-error">${escapeHtml(state.sportsError)}</p>`;
  } else if (result && events.length) {
    body = events.slice(0, 8).map(eventMarkup).join("");
  } else if (result) {
    body = '<p class="sports-hint">Las fuentes consultadas no han devuelto eventos para esta consulta. Prueba más tarde o consulta otra competición.</p>';
  }

  const sourceLine = result
    ? `<p class="provider-status">Consulta: ${escapeHtml(formatDate(result.checkedAt))}. ${providers.map(provider => `${escapeHtml(provider.id)}: ${escapeHtml(provider.status)}`).join(" · ")}</p>`
    : "";

  return `
    <section class="section-block sports-panel" aria-labelledby="sports-panel-title">
      <div class="section-heading">
        <div><p class="eyebrow">DATOS DEPORTIVOS</p><h2 id="sports-panel-title">Agenda y marcadores</h2></div>
        <button class="refresh-button" id="refresh-sports" type="button" ${state.loadingSports ? "disabled" : ""}>${state.loadingSports ? "…" : "Actualizar ↻"}</button>
      </div>
      <div class="sports-results">${body}</div>
      ${sourceLine}
      <div class="provider-attributions">
        <a href="https://www.thesportsdb.com/" target="_blank" rel="noopener noreferrer">TheSportsDB</a>
        <a href="https://www.openligadb.de/en/license" target="_blank" rel="noopener noreferrer">OpenLigaDB · ODbL 1.0</a>
        <a href="https://openf1.org/" target="_blank" rel="noopener noreferrer">OpenF1 · calendario F1</a>
      </div>
    </section>
  `;
}

function render() {
  const app = document.querySelector("#app");
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="Mi TV, inicio">
          <span class="brand-mark">M</span><span>mi<span class="brand-accent">TV</span></span>
        </a>
        <div class="topbar-actions">
          <button class="icon-button" type="button" aria-label="Buscar" data-go="search">⌕</button>
          <button class="avatar-button" type="button" aria-label="Mi perfil">JT</button>
        </div>
      </header>
      <main class="main-content">
        <section class="welcome-row">
          <div><p class="eyebrow">TU CENTRO DEPORTIVO</p><h1>Todo el deporte.<br><span class="muted-heading">En un solo lugar.</span></h1></div>
          <span class="live-indicator"><i></i> FUENTES PÚBLICAS</span>
        </section>
        <section class="feature-card" aria-labelledby="feature-title">
          <div class="feature-glow"></div>
          <div class="feature-content">
            <span class="feature-kicker">MI TV · DEPORTE EN VIVO</span>
            <h2 id="feature-title">Tu próxima emoción<br>empieza aquí.</h2>
            <p>Fútbol, baloncesto, tenis y más deportes, con información y procedencia visibles.</p>
            <button class="primary-button" type="button" data-go="agenda">Explorar agenda <span>→</span></button>
          </div>
          <div class="feature-ball" aria-hidden="true">⚽</div>
        </section>
        ${sportsPanelMarkup()}
        <section class="section-block">
          <div class="section-heading"><div><p class="eyebrow">A TU MANERA</p><h2>Tu deporte, tu centro</h2></div><span class="section-note">MI TV</span></div>
          <div class="quick-grid">
            <button class="quick-card" data-go="agenda"><span class="quick-icon green">▦</span><strong>Agenda</strong><small>Próximos eventos</small></button>
            <button class="quick-card" data-go="search"><span class="quick-icon blue">⌕</span><strong>Buscar</strong><small>Equipos y deportes</small></button>
            <button class="quick-card" data-go="watch"><span class="quick-icon purple">▷</span><strong>Ver</strong><small>Opciones disponibles</small></button>
            <button class="quick-card" data-go="more"><span class="quick-icon orange">✦</span><strong>Mi TV AI</strong><small>Asistente deportivo</small></button>
          </div>
        </section>
        <section class="section-block coming-section">
          <div class="section-heading"><div><p class="eyebrow">EN CONSTRUCCIÓN</p><h2>La experiencia Mi TV</h2></div></div>
          <p class="muted-copy">Estamos preparando calendario ampliado, seguimiento de eventos, búsqueda de retransmisiones autorizadas y radio española.</p>
          <div class="status-line"><span class="status-dot"></span> Núcleo deportivo y proveedores iniciales conectados</div>
        </section>
      </main>
      <nav class="bottom-nav" aria-label="Navegación principal">
        ${navigation.map(item => `
          <button class="nav-item ${state.active === item.id ? "active" : ""}" type="button" data-go="${item.id}" ${state.active === item.id ? 'aria-current="page"' : ""}>
            <span class="nav-icon">${item.icon}</span><span>${item.label}</span>
          </button>
        `).join("")}
      </nav>
    </div>
  `;

  app.querySelector("#refresh-sports")?.addEventListener("click", refreshSports);
  app.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => {
      state.active = button.dataset.go;
      if (state.active !== "home") {
        const labels = { agenda: "Agenda deportiva", search: "Buscar deporte", watch: "Ver eventos", more: "Más de Mi TV" };
        const title = labels[state.active] || "Mi TV";
        const main = app.querySelector(".main-content");
        main.innerHTML = `
          <section class="welcome-row"><div><p class="eyebrow">MI TV</p><h1>${title}</h1></div></section>
          <section class="empty-state"><div class="empty-icon">✦</div><h2>Estamos preparando esta sección</h2><p>La estructura está creada. Aquí incorporaremos funciones reales y datos contrastados, sin inventar eventos ni retransmisiones.</p><button class="secondary-button" type="button" data-home>Volver a Inicio</button></section>
        `;
        main.querySelector("[data-home]").addEventListener("click", () => { state.active = "home"; render(); });
      } else render();
      app.querySelectorAll(".nav-item").forEach(item => {
        item.classList.toggle("active", item.dataset.go === state.active);
        if (item.dataset.go === state.active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
    });
  });
}

async function refreshSports() {
  state.loadingSports = true;
  state.sportsError = null;
  render();
  try {
    state.sportsResult = await sportsServices.sports.getAgenda({ sport: "all" });
  } catch (error) {
    state.sportsError = "No se han podido consultar las fuentes. Comprueba la conexión e inténtalo de nuevo.";
    console.warn("Sports providers unavailable:", error);
  } finally {
    state.loadingSports = false;
    render();
  }
}

render();
refreshSports();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(error => {
      console.warn("No se pudo registrar el modo offline:", error);
    });
  });
}
