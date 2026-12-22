// Mi TV 0.5.0 · Extras locales: todo se calcula con los eventos ya
// cargados de las fuentes y preferencias del dispositivo. Nada se inventa:
// si la ventana cargada no trae un dato, las funciones devuelven vacío y la
// interfaz lo declara.

export function normalizedName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function eventTime(event) {
  const t = Date.parse(event?.startTime || "");
  return Number.isFinite(t) ? t : null;
}

export function eventInvolvesTeam(event, teamName) {
  const target = normalizedName(teamName);
  return [event?.home?.name, event?.away?.name].some(name => name && normalizedName(name) === target);
}

// 13 · Próximo partido de cada equipo favorito (solo ventana cargada).
export function nextMatchPerFavorite(events, favorites, now = Date.now()) {
  return (favorites || []).filter(f => f.type === "team").map(fav => {
    const upcoming = (events || [])
      .filter(e => eventInvolvesTeam(e, fav.name) && ["scheduled", "live"].includes(e.status))
      .filter(e => { const t = eventTime(e); return t === null || t >= now - 4 * 3600_000; })
      .sort((a, b) => (eventTime(a) ?? Infinity) - (eventTime(b) ?? Infinity));
    return { favorite: fav, event: upcoming[0] || null };
  });
}

// 3 · Calendario del equipo dentro de la ventana cargada (no es la
// temporada completa si la fuente no la trae; la UI lo declara).
export function teamCalendar(events, teamName) {
  return (events || []).filter(e => eventInvolvesTeam(e, teamName))
    .sort((a, b) => (eventTime(a) ?? Infinity) - (eventTime(b) ?? Infinity));
}

// 4 · Enfrentamientos previos entre los dos equipos en la ventana cargada.
export function headToHead(events, event) {
  if (!event?.home?.name || !event?.away?.name) return [];
  const pair = [normalizedName(event.home.name), normalizedName(event.away.name)].sort().join("|");
  return (events || []).filter(e => {
    if (e === event || !e.home?.name || !e.away?.name) return false;
    if ([normalizedName(e.home.name), normalizedName(e.away.name)].sort().join("|") !== pair) return false;
    return e.status === "finished" && e.score && e.score.home !== null && e.score.away !== null;
  }).sort((a, b) => (eventTime(b) ?? 0) - (eventTime(a) ?? 0));
}

// 5 · Partido en abierto de la semana: solo gratis CONFIRMADO en España
// según «Dónde verlo». Sin confirmación no se promete nada.
export function freeMatchesThisWeek(events, watchOptionsFor, now = Date.now()) {
  const week = now + 7 * 24 * 3600_000;
  return (events || []).filter(e => {
    const t = eventTime(e);
    if (t === null || t < now - 4 * 3600_000 || t > week) return false;
    if (!["scheduled", "live"].includes(e.status)) return false;
    const options = watchOptionsFor(e);
    const list = Array.isArray(options) ? options : (options?.options || []);
    return list.some(o => o?.accessType === "gratis" && o?.spainAccess === "si" && o?.recommended !== false);
  }).sort((a, b) => eventTime(a) - eventTime(b));
}

// 7 · Quiz deportivo diario: banco local verificado, misma pregunta todo
// el día sin servidor (determinista por fecha local).
export const QUIZ_QUESTIONS = [
  { q: "¿Cuántos jugadores de cada equipo juegan a la vez en fútbol?", options: ["9", "10", "11", "12"], answer: 2, why: "Son 11 por equipo, portero incluido." },
  { q: "¿Cada cuántos años se celebran los Juegos Olímpicos de verano?", options: ["2", "3", "4", "5"], answer: 2, why: "Cada cuatro años." },
  { q: "¿En qué deporte se usa el término «mate» para anotar?", options: ["Baloncesto", "Voleibol", "Tenis", "Golf"], answer: 0, why: "El mate o dunk es del baloncesto." },
  { q: "¿Cuánto dura un partido de fútbol reglamentario sin prórroga?", options: ["80 minutos", "90 minutos", "100 minutos", "120 minutos"], answer: 1, why: "Dos tiempos de 45 minutos." },
  { q: "¿Qué país ha ganado más Mundiales de fútbol?", options: ["Alemania", "Argentina", "Brasil", "Italia"], answer: 2, why: "Brasil suma cinco títulos." },
  { q: "¿Cuántos sets como máximo se juegan en un partido masculino de Grand Slam?", options: ["3", "4", "5", "7"], answer: 2, why: "Al mejor de cinco sets." },
  { q: "¿Cómo se llama la máxima categoría del fútbol español?", options: ["LaLiga", "Copa del Rey", "Supercopa", "Segunda Federación"], answer: 0, why: "LaLiga es la Primera División." },
  { q: "¿Cuántos puntos vale un triple en baloncesto?", options: ["2", "3", "4", "5"], answer: 1, why: "Tres puntos desde más allá del arco." },
  { q: "¿En qué ciudad está el estadio Santiago Bernabéu?", options: ["Barcelona", "Madrid", "Valencia", "Sevilla"], answer: 1, why: "En Madrid." },
  { q: "¿Qué color de maillot lleva el líder del Tour de Francia?", options: ["Verde", "Rojo", "Amarillo", "Blanco"], answer: 2, why: "El maillot amarillo." },
  { q: "¿Cuántas vueltas tiene un maratón en kilómetros, aproximadamente?", options: ["26 km", "32 km", "42 km", "50 km"], answer: 2, why: "42,195 km." },
  { q: "¿Qué significa «pole position» en Fórmula 1?", options: ["Salir último", "Salir primero", "Parar en boxes", "Vuelta rápida"], answer: 1, why: "Es la primera posición de salida." },
  { q: "¿Cuántos hoyos tiene un recorrido estándar de golf?", options: ["9", "12", "18", "24"], answer: 2, why: "18 hoyos." },
  { q: "¿En qué deporte compite un «pívot»?", options: ["Balonmano", "Baloncesto", "Rugby", "Hockey"], answer: 1, why: "Es una posición de baloncesto." },
  { q: "¿Qué selección ganó el Mundial de fútbol de 2022?", options: ["Francia", "Croacia", "Argentina", "Marruecos"], answer: 2, why: "Argentina, en Catar." },
  { q: "¿Cuánto mide una canasta de baloncesto desde el suelo?", options: ["2,75 m", "3,05 m", "3,50 m", "2,50 m"], answer: 1, why: "3,05 metros." },
  { q: "¿Cómo se llama el torneo de tenis sobre hierba más famoso?", options: ["Roland Garros", "Wimbledon", "US Open", "Open de Australia"], answer: 1, why: "Wimbledon, en Londres." },
  { q: "¿Cuántos jugadores por equipo hay en voleibol en pista?", options: ["5", "6", "7", "11"], answer: 1, why: "Seis por equipo." },
  { q: "¿Qué prueba de atletismo se corre en 100 metros?", options: ["Medio fondo", "Velocidad", "Marcha", "Maratón"], answer: 1, why: "Es la prueba reina de velocidad." },
  { q: "¿En qué año se celebraron los Juegos Olímpicos de Barcelona?", options: ["1988", "1992", "1996", "2000"], answer: 1, why: "Barcelona 1992." },
  { q: "¿Qué equipo juega en La Rosaleda?", options: ["Granada CF", "Málaga CF", "Cádiz CF", "Almería"], answer: 1, why: "El Málaga CF." },
  { q: "¿Cuántos tiempos tiene un partido de baloncesto FIBA?", options: ["2", "3", "4", "5"], answer: 2, why: "Cuatro cuartos de 10 minutos." },
  { q: "¿Qué significa la tarjeta roja en fútbol?", options: ["Aviso", "Expulsión", "Penalti", "Cambio"], answer: 1, why: "El jugador es expulsado." },
  { q: "¿En qué deporte se anota un «ensayo»?", options: ["Rugby", "Fútbol americano", "Béisbol", "Cricket"], answer: 0, why: "En rugby." },
  { q: "¿Cuántas medallas de oro ganó España en Barcelona 92?", options: ["5", "9", "13", "22"], answer: 2, why: "Trece oros, récord español entonces." },
  { q: "¿Qué distancia se nada en la prueba de 50 libre?", options: ["25 m", "50 m", "100 m", "200 m"], answer: 1, why: "50 metros." },
  { q: "¿Cómo se llama el trofeo de la liga de baloncesto española?", options: ["Liga ACB", "Euroliga", "Copa Korac", "Liga EBA"], answer: 0, why: "La Liga ACB." },
  { q: "¿Qué piloto español ha ganado dos Mundiales de Fórmula 1?", options: ["Carlos Sainz", "Fernando Alonso", "Pedro de la Rosa", "Jaime Alguersuari"], answer: 1, why: "Fernando Alonso, 2005 y 2006." },
  { q: "¿Cuánto dura cada parte en balonmano?", options: ["20 minutos", "25 minutos", "30 minutos", "45 minutos"], answer: 2, why: "Dos tiempos de 30 minutos." },
  { q: "¿Qué significa «hat-trick» en fútbol?", options: ["Tres goles de un jugador", "Tres penaltis", "Tres expulsiones", "Tres asistencias"], answer: 0, why: "Tres goles del mismo jugador en un partido." }
];

export function dailyQuiz(dateISO) {
  const seed = String(dateISO || "").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const index = ((seed % QUIZ_QUESTIONS.length) + QUIZ_QUESTIONS.length) % QUIZ_QUESTIONS.length;
  return { index, ...QUIZ_QUESTIONS[index] };
}

// 8 · Porra local: pronóstico guardado en el dispositivo; se resuelve solo
// cuando la fuente trae el resultado final. Nunca se inventa un marcador.
export function settlePrediction(prediction, event) {
  if (!prediction || !event || event.status !== "finished") return { state: "pendiente" };
  const { home, away } = event.score || {};
  if (home === null || home === undefined || away === null || away === undefined) return { state: "pendiente" };
  const exact = prediction.home === home && prediction.away === away;
  const sign = Math.sign(prediction.home - prediction.away) === Math.sign(home - away);
  return { state: exact ? "exacto" : sign ? "signo" : "fallo", home, away };
}

export function porraStats(predictions, eventsByKey) {
  let exact = 0, sign = 0, fail = 0, pending = 0;
  for (const [key, prediction] of Object.entries(predictions || {})) {
    const result = settlePrediction(prediction, eventsByKey?.[key]);
    if (result.state === "exacto") exact++;
    else if (result.state === "signo") sign++;
    else if (result.state === "fallo") fail++;
    else pending++;
  }
  const resolved = exact + sign + fail;
  return { exact, sign, fail, pending, resolved, points: exact * 3 + sign };
}

// 11 · Competiciones favoritas (lista local de nombres).
export function toggleFavoriteCompetition(list, name) {
  const current = Array.isArray(list) ? list : [];
  return current.some(n => normalizedName(n) === normalizedName(name))
    ? current.filter(n => normalizedName(n) !== normalizedName(name))
    : [...current, name];
}

// 14 · Orden de bloques de Inicio.
export const HOME_BLOCKS = ["favoritos", "gratis", "quiz", "destacados", "noticias"];
export function normalizeHomeOrder(order) {
  const valid = (Array.isArray(order) ? order : []).filter(id => HOME_BLOCKS.includes(id));
  return [...new Set([...valid, ...HOME_BLOCKS])];
}
export function moveHomeBlock(order, id, direction) {
  const list = normalizeHomeOrder(order);
  const index = list.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= list.length) return list;
  [list[index], list[target]] = [list[target], list[index]];
  return list;
}
