import "./styles.css";

const navigation = [
  { id: "home", label: "Inicio", icon: "⌂" },
  { id: "agenda", label: "Agenda", icon: "▦" },
  { id: "search", label: "Buscar", icon: "⌕" },
  { id: "watch", label: "Ver", icon: "▷" },
  { id: "more", label: "Más", icon: "•••" }
];

const state = { active: "home" };

function render() {
  const app = document.querySelector("#app");
  app.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="Mi TV, inicio">
          <span class="brand-mark">M</span>
          <span>mi<span class="brand-accent">TV</span></span>
        </a>
        <div class="topbar-actions">
          <button class="icon-button" type="button" aria-label="Buscar" data-go="search">⌕</button>
          <button class="avatar-button" type="button" aria-label="Mi perfil">JT</button>
        </div>
      </header>

      <main class="main-content">
        <section class="welcome-row">
          <div>
            <p class="eyebrow">TU CENTRO DEPORTIVO</p>
            <h1>Todo el deporte.<br><span class="muted-heading">En un solo lugar.</span></h1>
          </div>
          <span class="live-indicator"><i></i> EN DIRECTO</span>
        </section>

        <section class="feature-card" aria-labelledby="feature-title">
          <div class="feature-glow"></div>
          <div class="feature-content">
            <span class="feature-kicker">MI TV · DEPORTE EN VIVO</span>
            <h2 id="feature-title">Tu próxima emoción<br>empieza aquí.</h2>
            <p>Partidos, competiciones y eventos deportivos con información clara y fuentes verificadas.</p>
            <button class="primary-button" type="button" data-go="agenda">Explorar agenda <span>→</span></button>
          </div>
          <div class="feature-ball" aria-hidden="true">⚽</div>
        </section>

        <section class="section-block">
          <div class="section-heading">
            <div>
              <p class="eyebrow">A TU MANERA</p>
              <h2>Tu deporte, tu centro</h2>
            </div>
            <span class="section-note">MI TV</span>
          </div>
          <div class="quick-grid">
            <button class="quick-card" data-go="agenda"><span class="quick-icon green">▦</span><strong>Agenda</strong><small>Próximos eventos</small></button>
            <button class="quick-card" data-go="search"><span class="quick-icon blue">⌕</span><strong>Buscar</strong><small>Equipos y deportes</small></button>
            <button class="quick-card" data-go="watch"><span class="quick-icon purple">▷</span><strong>Ver</strong><small>Opciones disponibles</small></button>
            <button class="quick-card" data-go="more"><span class="quick-icon orange">✦</span><strong>Mi TV AI</strong><small>Asistente deportivo</small></button>
          </div>
        </section>

        <section class="section-block coming-section">
          <div class="section-heading">
            <div>
              <p class="eyebrow">EN CONSTRUCCIÓN</p>
              <h2>La experiencia Mi TV</h2>
            </div>
          </div>
          <p class="muted-copy">Estamos preparando una plataforma deportiva con calendario, resultados, seguimiento de eventos, búsqueda de retransmisiones autorizadas y radio española.</p>
          <div class="status-line"><span class="status-dot"></span> Base de la aplicación iniciada</div>
        </section>
      </main>

      <nav class="bottom-nav" aria-label="Navegación principal">
        ${navigation.map(item => `
          <button class="nav-item ${state.active === item.id ? "active" : ""}" type="button" data-go="${item.id}" ${state.active === item.id ? 'aria-current="page"' : ""}>
            <span class="nav-icon">${item.icon}</span>
            <span>${item.label}</span>
          </button>
        `).join("")}
      </nav>
    </div>
  `;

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
      } else {
        render();
      }
      app.querySelectorAll(".nav-item").forEach(item => {
        item.classList.toggle("active", item.dataset.go === state.active);
        if (item.dataset.go === state.active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
    });
  });
}

render();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(error => {
      console.warn("No se pudo registrar el modo offline:", error);
    });
  });
}
