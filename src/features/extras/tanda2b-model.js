// Tanda 2B (0.9.0): radio legal por partido, directos de favoritos,
// próximos por canal, comparador forma/enfrentamientos, jugadores
// favoritos, alertas de fichajes desde el robot de noticias, modo
// derbi, historial mensual porras/quiz, agenda de fin de semana por
// WhatsApp y accesibilidad (contraste + lectura en voz alta).
// Todo puro y declarado: la radio enlaza emisoras oficiales sin
// garantizar narración de un partido concreto.

const norm = v => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const has = (text, words) => words.some(w => norm(text).includes(w));

/* ---------- Radio deportiva legal por partido ---------- */
const REGIONAL_RADIO = [
  { ids: ["canal-sur-radio"], words: ["malaga", "marbella", "cadiz", "sevilla", "real betis", "granada", "almeria", "cordoba", "recreativo", "xerez", "linares", "estepona", "unicaja", "jaen", "huelva"] },
  { ids: ["onda-cero-marbella"], words: ["marbella", "malaga"] },
  { ids: ["rac1", "catalunya-radio"], words: ["barcelona", "espanyol", "girona", "tarragona", "lleida", "sabadell", "terrassa", "manresa", "olot"] },
  { ids: ["radio-galega"], words: ["celta", "deportivo", "vigo", "coruna", "lugo", "ferrol", "pontevedra", "ourense", "compostela"] },
  { ids: ["radio-euskadi"], words: ["athletic", "real sociedad", "alaves", "eibar", "osasuna", "bidasoa"] },
  { ids: ["aragon-radio"], words: ["zaragoza", "huesca", "teruel"] }
];
const NATIONAL_RADIO = ["rne-audio", "cadena-ser", "cope-tiempo-juego", "onda-cero-directo", "radio-marca"];

export function radioForEvent(event, radioSources) {
  const byId = new Map((radioSources || []).map(s => [s.id, s]));
  const text = `${event?.home?.name || ""} ${event?.away?.name || ""} ${event?.title || ""} ${event?.competition || ""}`;
  const regional = [];
  for (const rule of REGIONAL_RADIO) {
    if (has(text, rule.words)) for (const id of rule.ids) if (byId.has(id) && !regional.includes(id)) regional.push(id);
  }
  const pick = ids => ids.map(id => byId.get(id)).filter(Boolean)
    .map(s => ({ id: s.id, name: s.name, url: s.sportsProgramUrl || s.url, scope: s.scope }));
  return {
    regional: pick(regional),
    national: pick(NATIONAL_RADIO),
    note: "Emisoras oficiales enlazadas: la narración de este partido concreto depende de la parrilla y de los derechos de cada emisora; Mi TV no garantiza que lo narren ni extrae ninguna señal."
  };
}

/* ---------- Próximos partidos por TV, ordenados por canal ---------- */
export function upcomingByChannel(events, watchOptionsFor, { now = Date.now(), days = 7, limitPerChannel = 6 } = {}) {
  const until = now + days * 86_400_000;
  const groups = new Map();
  for (const event of events || []) {
    if (event.status !== "scheduled" || !event.startTime) continue;
    const t = Date.parse(event.startTime);
    if (!(t >= now && t <= until)) continue;
    let channel = "Canal por confirmar";
    let access = "comprobar";
    try {
      const result = watchOptionsFor(event);
      const options = Array.isArray(result) ? result : result?.options || [];
      // Solo vías utilizables desde España: un «gratis» bloqueado en otro
      // territorio (CazéTV, SportyTV) o no recomendado nunca encabeza el
      // grupo, porque se leería como canal disponible aquí.
      const usable = options.filter(o => o && o.recommended !== false && o.spainAccess !== "no");
      const best = usable.find(o => o.accessType === "gratis" && o.spainAccess === "si")
        || usable.find(o => o.accessType === "pago")
        || usable.find(o => o.accessType === "comprobar")
        || usable.find(o => o.accessType === "gratis")
        || usable[0];
      if (best?.service) {
        channel = best.service;
        access = best.accessType === "gratis"
          ? (best.spainAccess === "si" ? "gratis confirmado en España" : "gratis a comprobar en España")
          : best.accessType === "pago" ? "pago" : "comprobar";
      }
    } catch { /* canal por confirmar, declarado */ }
    const groupKey = channel + "|" + access;
    if (!groups.has(groupKey)) groups.set(groupKey, { channel, access, events: [] });
    groups.get(groupKey).events.push(event);
  }
  return [...groups.values()]
    .map(g => ({ ...g, events: g.events.sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).slice(0, limitPerChannel) }))
    .sort((a, b) => (a.channel === "Canal por confirmar") - (b.channel === "Canal por confirmar") || a.channel.localeCompare(b.channel, "es"));
}

/* ---------- Comparador: forma y enfrentamientos ---------- */
function formOf(events, team, limit = 5) {
  const rows = (events || []).filter(e => e.status === "finished" && e.score &&
    e.score.home !== null && e.score.away !== null &&
    (norm(e.home?.name) === norm(team) || norm(e.away?.name) === norm(team)))
    .sort((a, b) => String(b.startTime || "").localeCompare(String(a.startTime || ""))).slice(0, limit);
  const form = rows.map(e => {
    const isHome = norm(e.home?.name) === norm(team);
    const gf = isHome ? e.score.home : e.score.away;
    const ga = isHome ? e.score.away : e.score.home;
    return gf > ga ? "V" : gf < ga ? "D" : "E";
  }).join("");
  return { form, played: rows.length };
}
export function compareFormAndH2H(events, teamA, teamB) {
  const h2h = (events || []).filter(e => {
    const names = [norm(e.home?.name), norm(e.away?.name)];
    return names.includes(norm(teamA)) && names.includes(norm(teamB));
  }).sort((a, b) => String(b.startTime || "").localeCompare(String(a.startTime || "")));
  const finished = h2h.filter(e => e.status === "finished" && e.score && e.score.home !== null);
  let winsA = 0, winsB = 0, draws = 0;
  for (const e of finished) {
    const aHome = norm(e.home?.name) === norm(teamA);
    const ga = aHome ? e.score.home : e.score.away;
    const gb = aHome ? e.score.away : e.score.home;
    if (ga > gb) winsA++; else if (ga < gb) winsB++; else draws++;
  }
  return {
    a: { name: teamA, ...formOf(events, teamA) },
    b: { name: teamB, ...formOf(events, teamB) },
    h2h, summary: { played: finished.length, winsA, winsB, draws },
    note: "Forma y enfrentamientos solo con los partidos de la ventana cargada (unos 30 días y resultados recientes de la fuente); no es el historial completo entre ambos."
  };
}

/* ---------- Jugadores favoritos: próximos y noticias ---------- */
export function favoritePlayerDigest(favorites, events, newsItems, { now = Date.now() } = {}) {
  const players = (favorites || []).filter(f => f.type === "player");
  return players.map(player => {
    const surname = norm(player.name).split(" ").filter(w => w.length > 3).at(-1) || norm(player.name);
    const upcoming = (events || []).filter(e => ["scheduled", "live"].includes(e.status) &&
      has(`${e.home?.name || ""} ${e.away?.name || ""} ${e.title || ""}`, [surname]) &&
      (!e.startTime || Date.parse(e.startTime) >= now - 3 * 3600_000))
      .sort((a, b) => String(a.startTime || "").localeCompare(String(b.startTime || ""))).slice(0, 3);
    const news = (newsItems || []).filter(item => has(`${item.title || ""} ${item.summary || ""}`, [surname])).slice(0, 4);
    return { player, upcoming, news,
      note: upcoming.length || news.length ? null
        : "Sin partidos ni titulares con su nombre en la ventana cargada. Si juega en un equipo, sigue también al equipo para ver sus partidos; no se inventa su calendario." };
  });
}

/* ---------- Alertas de fichajes de tus equipos (robot de noticias) ---------- */
const TRANSFER_WORDS = ["fichaje", "ficha", "fichado", "traspaso", "cesion", "cedido", "renovacion", "renueva", "oferta", "clausula", "mercado", "interesado", "salida", "llegada"];
export function transferAlerts(newsItems, favorites, seenIds = []) {
  const teams = (favorites || []).filter(f => f.type === "team").map(f => f.name);
  const seen = new Set(seenIds || []);
  const alerts = [];
  for (const item of newsItems || []) {
    const id = item.url || item.title;
    if (!id || seen.has(id)) continue;
    const text = `${item.title || ""} ${item.summary || ""}`;
    if (!has(text, TRANSFER_WORDS)) continue;
    const team = teams.find(name => {
      const key = norm(name).replace(/\b(cf|fc|club|deportivo|real)\b/g, "").trim();
      return key && norm(text).includes(key);
    });
    if (team) alerts.push({ id, team, item });
  }
  return alerts;
}

/* ---------- Modo derbi: dos favoritos frente a frente ---------- */
export function derbyMatch(events, favorites, { now = Date.now() } = {}) {
  const teams = new Set((favorites || []).filter(f => f.type === "team").map(f => norm(f.name)));
  if (teams.size < 2) return null;
  const candidates = (events || []).filter(e => ["scheduled", "live"].includes(e.status) &&
    teams.has(norm(e.home?.name)) && teams.has(norm(e.away?.name)) &&
    (!e.startTime || Date.parse(e.startTime) >= now - 3 * 3600_000))
    .sort((a, b) => String(a.startTime || "").localeCompare(String(b.startTime || "")));
  if (!candidates.length) return null;
  const event = candidates[0];
  return { event, live: event.status === "live",
    msUntil: event.startTime ? Date.parse(event.startTime) - now : null };
}

/* ---------- Historial mensual completo porras + quiz ---------- */
export function monthlyHistory({ porraSeries = [], quizHistory = [], months = 6, now = new Date() } = {}) {
  const keys = [];
  const cursor = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(cursor.getFullYear(), cursor.getMonth() - i, 1);
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  const porraByMonth = new Map((porraSeries || []).map(s => [s.month, s]));
  const rows = keys.map(month => {
    const porra = porraByMonth.get(month) || {};
    const quiz = (quizHistory || []).filter(e => String(e.day || "").startsWith(month));
    const label = new Date(month + "-02T12:00:00").toLocaleDateString("es-ES", { month: "short", year: "2-digit" });
    return { month, label,
      porraPoints: porra.points || 0, porraPlayed: porra.played || 0,
      quizPlayed: quiz.length, quizCorrect: quiz.filter(e => e.correct).length };
  });
  const max = Math.max(1, ...rows.map(r => Math.max(r.porraPoints, r.quizCorrect)));
  return rows.map(r => ({ ...r,
    porraBar: Math.round((r.porraPoints / max) * 100),
    quizBar: Math.round((r.quizCorrect / max) * 100) }));
}

/* ---------- Agenda fin de semana WhatsApp un toque ---------- */
export function weekendAgendaText(events, { now = new Date(), favorites = [] } = {}) {
  const day = now.getDay(); // 0 dom … 6 sáb
  const toSaturday = (6 - day + 7) % 7;
  const saturday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (day === 0 ? -1 : toSaturday));
  const monday = new Date(saturday.getFullYear(), saturday.getMonth(), saturday.getDate() + 2);
  const favTeams = new Set((favorites || []).filter(f => f.type === "team").map(f => norm(f.name)));
  const list = (events || []).filter(e => {
    if (!e.startTime || e.status === "finished") return false;
    const t = Date.parse(e.startTime);
    if (!(t >= saturday.getTime() && t < monday.getTime())) return false;
    return !favTeams.size || favTeams.has(norm(e.home?.name)) || favTeams.has(norm(e.away?.name));
  }).sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)).slice(0, 20);
  const fmt = iso => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
  const lines = list.map(e => `• ${fmt(e.startTime)} — ${e.home?.name && e.away?.name ? `${e.home.name} vs ${e.away.name}` : e.title}${e.competition ? ` (${e.competition})` : ""}`);
  const text = lines.length
    ? `⚽ Mi agenda del fin de semana (Mi TV)\n${lines.join("\n")}`
    : "⚽ Mi agenda del fin de semana (Mi TV)\nSin partidos de mis favoritos en la ventana cargada este fin de semana.";
  return { text, count: list.length, url: `https://wa.me/?text=${encodeURIComponent(text)}`,
    note: favTeams.size ? "Solo partidos de tus equipos favoritos del sábado y domingo según la ventana cargada; revísalo en WhatsApp antes de enviar." : "Sin favoritos: se incluyen los próximos del fin de semana de la ventana cargada (máx. 20)." };
}

/* ---------- Lectura en voz alta de resultados ---------- */
export function resultsSpeechText(events, { limit = 8 } = {}) {
  const list = (events || []).filter(e => ["live", "finished"].includes(e.status) && e.score &&
    e.score.home !== null && e.score.away !== null && e.home?.name && e.away?.name).slice(0, limit);
  if (!list.length) return "No hay resultados en directo ni finalizados en la ventana cargada.";
  return list.map(e => `${e.home.name} ${e.score.home}, ${e.away.name} ${e.score.away}${e.status === "live" ? ", en directo" : ", finalizado"}${e.competition ? `, en ${e.competition}` : ""}.`).join(" ");
}
export const CONTRAST_OPTIONS = ["normal", "alto"];
export function normalizeContrast(value) { return value === "alto" ? "alto" : "normal"; }
