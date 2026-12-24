export function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(value, amount) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return localDate(date);
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export function formatDate(value, options = {}) {
  if (!value) return "Hora pendiente";
  return new Intl.DateTimeFormat("es-ES", {
    weekday: options.short ? "short" : "long",
    day: "2-digit", month: "long",
    ...(options.time ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Europe/Madrid"
  }).format(new Date(value));
}

export function sportLabel(sport) {
  return ({
    football: "Fútbol", basketball: "Baloncesto", tennis: "Tenis",
    formula1: "Fórmula 1", motogp: "MotoGP", cycling: "Ciclismo", golf: "Golf",
    "american-football": "Fútbol americano", baseball: "Béisbol", hockey: "Hockey hielo", handball: "Balonmano", mma: "UFC / MMA", other: "Otros"
  })[sport] || "Deporte";
}

export function statusLabel(status) {
  return ({
    scheduled: "Programado", live: "En directo", finished: "Finalizado",
    postponed: "Aplazado", cancelled: "Cancelado", unknown: "Estado sin confirmar"
  })[status] || "Sin confirmar";
}
