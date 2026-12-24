import { lastRoundByCompetition } from "./today-model.js";
import { yesterdayResultsByCompetition } from "../extras/agenda-extras.js";

/**
 * Render de la pestaña «Ayer y resultados».
 *
 * `yesterdayResultsByCompetition()` devuelve un objeto
 * `{ day, total, groups, empty, message }`, NO un array: los grupos
 * plegables viven en `.groups`. Tratar el objeto como array
 * (`resultado.map(...)`) lanzaba «o.map is not a function» en cuanto
 * había resultados de ayer y la pestaña se quedaba en la vista anterior
 * sin aviso. Por eso el render vive aquí, testeable con datos ficticios,
 * y `safeYesterdayMarkup()` convierte cualquier fallo en un error
 * visible en vez de un fallo silencioso.
 */
export function yesterdayMarkup({ events, now = Date.now(), collapsedIds = [], eventMarkup, escapeHtml, providerMarkup = "" } = {}) {
  const result = yesterdayResultsByCompetition(events, now, { collapsedIds });
  if (!result || !Array.isArray(result.groups)) {
    throw new TypeError("Los resultados de ayer no traen la lista de grupos esperada.");
  }
  const rounds = lastRoundByCompetition(events, { perCompetition: 6 });
  const yesterdayBody = result.total
    ? result.groups.map(group => `<div class="agenda-competition-group"><button class="agenda-day-heading" type="button" data-collapse-yesterday="${escapeHtml(group.id)}" aria-expanded="${!group.collapsed}"><strong>${escapeHtml(group.competition)}</strong><span>${group.count} resultado(s) ${group.collapsed ? "▸" : "▾"}</span></button>${group.collapsed ? "" : group.events.map(eventMarkup).join("")}</div>`).join("")
    : '<div class="empty-state compact"><h2>Sin resultados de ayer en la ventana cargada</h2><p>Las fuentes no han devuelto partidos finalizados de ayer. En deportes de TheSportsDB (ACB, Euroliga, motor) el pasado puede no venir; no se inventan resultados.</p></div>';
  const roundsBody = rounds.length
    ? rounds.map(group => `<div class="agenda-competition-group"><h3 class="agenda-competition-heading">${escapeHtml(group.competition)}</h3>${group.events.map(eventMarkup).join("")}</div>`).join("")
    : '<p class="sports-hint">Todavía no hay resultados finalizados en los datos cargados.</p>';
  return `<section class="section-block agenda-list">
    <div class="section-heading"><h2>Resultados de ayer</h2><span class="section-note">${result.total}</span></div>
    <div class="sports-results">${yesterdayBody}</div>
  </section>
  <section class="section-block agenda-list">
    <div class="section-heading"><h2>Últimos resultados por competición</h2></div>
    <p class="sports-hint">Últimos partidos finalizados que trae la ventana cargada; no es necesariamente la jornada oficial completa.</p>
    <div class="sports-results">${roundsBody}</div>
    ${providerMarkup}
  </section>`;
}

export function yesterdayRenderErrorMarkup(error, escapeHtml) {
  const detail = error?.message ? ` Detalle: ${escapeHtml(error.message)}` : "";
  return `<section class="section-block agenda-list">
    <div class="empty-state compact" role="alert">
      <h2>No se ha podido mostrar «Ayer y resultados»</h2>
      <p class="sports-error">Ha fallado el render de esta vista.${detail} Prueba a cambiar de pestaña y volver, o a actualizar las fuentes; el resto de la agenda sigue disponible.</p>
    </div>
  </section>`;
}

/** Igual que yesterdayMarkup(), pero un fallo se muestra, nunca se traga. */
export function safeYesterdayMarkup(options = {}) {
  try {
    return yesterdayMarkup(options);
  } catch (error) {
    console.error("Fallo al renderizar «Ayer y resultados»:", error);
    return yesterdayRenderErrorMarkup(error, options.escapeHtml);
  }
}
