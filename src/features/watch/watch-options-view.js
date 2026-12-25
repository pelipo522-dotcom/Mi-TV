import { getWatchOptions } from "./watch-options.js";
import { escapeHtml } from "../../ui/format.js";


const ACCESS_LABELS = {
  gratis: "Gratis",
  pago: "Pago",
  resumen: "Resumen",
  diferido: "Diferido",
  comprobar: "Comprobar partido"
};

function badgeClass(option) {
  if (option.spainAccess === "no" || option.recommended === false) return "blocked";
  if (option.accessType === "gratis") return "free";
  if (option.accessType === "pago") return "paid";
  return "check";
}

function spainLabel(option) {
  if (option.spainAccess === "si") return "Disponible en España";
  if (option.spainAccess === "no") return `Gratis en ${option.territory}, no disponible en España`;
  return "Acceso desde España: comprobar";
}

function registrationLabel(option) {
  if (option.registration === "si") return "Registro/suscripción";
  if (option.registration === "no") return "Sin registro indicado";
  return "Registro: comprobar";
}

export function watchOptionsMarkup(event) {
  const { options, note } = getWatchOptions(event);
  if (!options.length) {
    return `<section class="watch-options" aria-label="Dónde verlo">
      <h3>Dónde verlo</h3>
      <p class="watch-options-empty">${escapeHtml(note)}</p>
    </section>`;
  }

  const ordered = [...options].sort((a, b) =>
    Number(b.recommended !== false) - Number(a.recommended !== false)
  );
  const items = ordered.map(option => `
    <article class="watch-option">
      <div class="watch-option-main">
        <strong class="watch-option-service">${escapeHtml(option.service)}</strong>
        <div class="watch-option-badges">
          <span class="watch-option-badge ${badgeClass(option)}">${escapeHtml(ACCESS_LABELS[option.accessType] || "Comprobar")}</span>
          <span class="watch-option-badge ${option.spainAccess === "no" ? "blocked" : "check"}">${escapeHtml(spainLabel(option))}</span>
          <span class="watch-option-badge check">${escapeHtml(option.territory)} · ${escapeHtml(registrationLabel(option))}</span>
        </div>
        <p class="watch-option-note">${escapeHtml(option.note)}</p>
        <p class="watch-option-note">Datos verificados el ${escapeHtml(option.verifiedAt)} · fuente ${escapeHtml(option.sourceType)}${option.expiresAt ? ` · aviso con caducidad: ${escapeHtml(option.expiresAt.slice(0, 10))}` : ""}.</p>
      </div>
      ${option.url && option.recommended !== false
        ? `<a class="watch-option-link" href="${escapeHtml(option.url)}" target="_blank" rel="noopener noreferrer">Abrir servicio oficial ↗</a>`
        : ""}
    </article>`).join("");

  return `<section class="watch-options" aria-label="Dónde verlo">
    <h3>Dónde verlo</h3>
    <div class="watch-option-list">${items}</div>
    <p class="watch-options-note">${escapeHtml(note)}</p>
  </section>`;
}
