// Mi-TV 0.12.0 · Tanda 3 (ítems 6 y 7 de la lista aprobada el 2026-12-25).
// Modelo puro: sin fetch, sin DOM, sin localStorage.
//
// Ítem 6 · Mapa de estadios con distancias desde Marbella.
//   - Coordenadas de cada recinto consultadas el 2026-12-25 (fichas de
//     Wikipedia/Wikidata de cada estadio; Banús Football Center, ficha de
//     lugar). Son coordenadas del recinto, no de ninguna vivienda.
//   - Origen: punto de referencia de Marbella (36.511364, -4.883442,
//     coordenadas de la ficha de Marbella consultada el 2026-12-25), nunca
//     la casa de Josemi.
//   - La distancia es EN LÍNEA RECTA (haversine) y se declara como tal;
//     la ruta real por carretera, con su distancia y tiempo, la calcula la
//     app de mapas al abrir el enlace (Apple Maps / Google Maps) con origen
//     Marbella y destino las coordenadas del recinto. Mi TV no inventa
//     kilómetros por carretera ni tiempos de viaje.
//   - Recintos provisionales declarados: Marbella FC juega en el Banús
//     Football Center mientras se construye su nuevo estadio (el Antonio
//     Lorenzo Cuevas fue demolido en 2025) y el Real Betis juega en La
//     Cartuja desde 2025/26 mientras se remodela el Benito Villamarín
//     (web oficial del Betis, consultada el 2026-12-25). El Spotify Camp
//     Nou tiene aforo parcial por obras en 2026/27 (web oficial del Barça)
//     y 2026/27 es la última temporada en Mestalla antes del Nou Mestalla:
//     comprueba siempre la sede del partido concreto.
//
// Ítem 7 · Entradas oficiales de más clubes.
//   - Solo portales de venta oficiales verificados el 2026-12-25 en la web
//     oficial de cada club (o el propio portal oficial abierto ese día).
//     Nada de reventa ni de intermediarios no oficiales.
//   - Marbella FC: el 2026-12-25 no se encontró un portal general oficial
//     de entradas verificable, así que se declara SIN enlace verificado y
//     no se enlaza ninguno supuesto. Igual para cualquier club no listado:
//     la función devuelve null y la UI lo declara.

export const TANDA3_VERIFIED_AT = "2026-12-25";

export const MARBELLA_REFERENCE = {
  name: "Marbella (punto de referencia)",
  lat: 36.511364,
  lon: -4.883442
};

export const STADIUM_DISTANCE_NOTE =
  "Distancias calculadas en línea recta desde el punto de referencia de Marbella hasta las coordenadas de cada recinto (consultadas el 25-12-2026). No son kilómetros por carretera: la ruta real, su distancia y el tiempo los calcula tu app de mapas al abrir «Ruta». Comprueba siempre la sede del partido concreto, porque hay recintos provisionales por obras.";

export const TICKETS_NOTE =
  "Solo portales de venta oficiales de cada club, verificados el 25-12-2026. Mi TV no vende entradas ni enlaza reventa: la compra, el precio y la disponibilidad son del club. Si un club no aparece, es que no se ha verificado su portal oficial y no se inventa ninguno.";

// Recintos: club, ciudad, coordenadas y nota de sede cuando aplica.
// ticketsUrl solo cuando el portal oficial está verificado (ítem 7).
export const STADIUMS = [
  {
    id: "banus", stadium: "Banús Football Center (La Dama de Noche)", club: "Marbella FC",
    city: "Marbella", lat: 36.502217, lon: -4.949875, ticketsUrl: null,
    note: "Sede provisional del Marbella FC mientras se construye su nuevo estadio (el Antonio Lorenzo Cuevas fue demolido en 2025). Coordenada aproximada de la ficha del recinto."
  },
  {
    id: "rosaleda", stadium: "Estadio La Rosaleda", club: "Málaga CF",
    city: "Málaga", lat: 36.73409, lon: -4.42642,
    ticketsUrl: "https://entradas.malagacf.com/", note: null
  },
  {
    id: "carpena", stadium: "Palacio de Deportes José María Martín Carpena", club: "Unicaja Baloncesto",
    city: "Málaga", lat: 36.682467, lon: -4.460628,
    ticketsUrl: "https://venta.unicajabaloncesto.com/proximos-partidos", note: null
  },
  {
    id: "pizjuan", stadium: "Estadio Ramón Sánchez-Pizjuán", club: "Sevilla FC",
    city: "Sevilla", lat: 37.383878, lon: -5.970467,
    ticketsUrl: "https://entradas.sevillafc.es/",
    note: "Hay una remodelación completa prevista con traslado temporal futuro: comprueba la sede de cada partido."
  },
  {
    id: "cartuja", stadium: "Estadio La Cartuja", club: "Real Betis",
    city: "Sevilla", lat: 37.417236, lon: -6.004564,
    ticketsUrl: "https://www.realbetisbalompie.es/entradas/",
    note: "Casa provisional del Real Betis desde 2025/26 mientras se remodela el Benito Villamarín (web oficial del club)."
  },
  {
    id: "mirandilla", stadium: "Estadio Nuevo Mirandilla", club: "Cádiz CF",
    city: "Cádiz", lat: 36.502778, lon: -6.273056,
    ticketsUrl: "https://entradas.cadizcf.com/", note: null
  },
  {
    id: "carmenes", stadium: "Estadio Nuevo Los Cármenes", club: "Granada CF",
    city: "Granada", lat: 37.152967, lon: -3.595736,
    ticketsUrl: "https://www.entradas.granadacf.es/", note: null
  },
  {
    id: "almeria", stadium: "UD Almería Stadium", club: "UD Almería",
    city: "Almería", lat: 36.84, lon: -2.435278,
    ticketsUrl: "https://tickets.udalmeriasad.com/",
    note: "En reforma por fases sin cambiar de sede."
  },
  {
    id: "arcangel", stadium: "Estadio Nuevo Arcángel", club: "Córdoba CF",
    city: "Córdoba", lat: 37.872294, lon: -4.764642,
    ticketsUrl: "https://entradas.cordobacf.com/", note: null
  },
  {
    id: "mestalla", stadium: "Estadio de Mestalla", club: "Valencia CF",
    city: "Valencia", lat: 39.474722, lon: -0.358333,
    ticketsUrl: "https://entradas.valenciacf.com/",
    note: "2026/27 es la última temporada en Mestalla antes del Nou Mestalla: comprueba la sede según la fecha."
  },
  {
    id: "bernabeu", stadium: "Estadio Santiago Bernabéu", club: "Real Madrid",
    city: "Madrid", lat: 40.45306, lon: -3.68835,
    ticketsUrl: "https://www.realmadrid.com/es-ES/entradas", note: null
  },
  {
    id: "metropolitano", stadium: "Riyadh Air Metropolitano", club: "Atlético de Madrid",
    city: "Madrid", lat: 40.436111, lon: -3.599444,
    ticketsUrl: "https://atleticodemadrid.com/entradas", note: null
  },
  {
    id: "campnou", stadium: "Spotify Camp Nou", club: "FC Barcelona",
    city: "Barcelona", lat: 41.38083, lon: 2.12278,
    ticketsUrl: "https://www.fcbarcelona.es/es/tickets/football",
    note: "En 2026/27 se juega allí con aforo parcial por las obras (web oficial del club)."
  },
  {
    id: "sanmames", stadium: "Estadio de San Mamés", club: "Athletic Club",
    city: "Bilbao", lat: 43.264205, lon: -2.949369,
    ticketsUrl: "https://www.athletic-club.eus/entradas/", note: null
  },
  {
    id: "anoeta", stadium: "Estadio de Anoeta", club: "Real Sociedad",
    city: "San Sebastián", lat: 43.301378, lon: -1.973617,
    ticketsUrl: "https://ticketing.realsociedad.eus/", note: null
  }
];

// Clubes declarados sin portal oficial de entradas verificado el 2026-12-25.
export const TICKETS_UNVERIFIED = [
  {
    club: "Marbella FC",
    note: "Sin portal general oficial de entradas verificado el 25-12-2026: no se enlaza ninguno supuesto. Consulta los canales oficiales del club para cada partido."
  }
];

const toRad = deg => (deg * Math.PI) / 180;

// Distancia en línea recta (haversine) en km. null si faltan coordenadas.
export function straightLineKm(from, to) {
  if (!from || !to) return null;
  const lat1 = Number(from.lat), lon1 = Number(from.lon);
  const lat2 = Number(to.lat), lon2 = Number(to.lon);
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatKm(km) {
  if (!Number.isFinite(km)) return null;
  const rounded = Math.round(km * 10) / 10;
  return `${String(rounded.toFixed(1)).replace(".", ",")} km`;
}

// Enlaces de ruta con origen Marbella (referencia) y destino el recinto.
// La app de mapas calcula la ruta real por carretera.
export function stadiumRouteLinks(stadium, origin = MARBELLA_REFERENCE) {
  if (!stadium || !Number.isFinite(Number(stadium.lat)) || !Number.isFinite(Number(stadium.lon))) return null;
  const from = `${origin.lat},${origin.lon}`;
  const to = `${stadium.lat},${stadium.lon}`;
  return {
    appleMaps: `https://maps.apple.com/?saddr=${encodeURIComponent(from)}&daddr=${encodeURIComponent(to)}`,
    googleMaps: `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(from)}&destination=${encodeURIComponent(to)}`
  };
}

// Lista ordenada de más cercano a más lejano, con distancia declarada.
export function stadiumsByDistance(origin = MARBELLA_REFERENCE) {
  return STADIUMS
    .map(stadium => {
      const km = straightLineKm(origin, stadium);
      return {
        ...stadium,
        km,
        kmLabel: formatKm(km),
        route: stadiumRouteLinks(stadium, origin)
      };
    })
    .filter(item => item.km !== null)
    .sort((a, b) => a.km - b.km);
}

// --- Entradas oficiales por club (ítem 7) ---
// Reconocimiento prudente: nombre de club reconocible, sin falsos positivos
// con filiales (Sevilla Atlético, Real Madrid Castilla, Barça Atlètic,
// Betis Deportivo) ni con «Atlético»/«Real» a secas.
function plainName(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const TICKET_CLUBS = [
  { club: "Málaga CF", url: "https://entradas.malagacf.com/", aliases: ["malaga cf", "malaga"] },
  { club: "Unicaja Baloncesto", url: "https://venta.unicajabaloncesto.com/proximos-partidos", aliases: ["unicaja"] },
  { club: "Sevilla FC", url: "https://entradas.sevillafc.es/", aliases: ["sevilla fc", "sevilla"] },
  { club: "Real Betis", url: "https://www.realbetisbalompie.es/entradas/", aliases: ["real betis", "betis"] },
  { club: "Cádiz CF", url: "https://entradas.cadizcf.com/", aliases: ["cadiz cf", "cadiz"] },
  { club: "Granada CF", url: "https://www.entradas.granadacf.es/", aliases: ["granada cf", "granada"] },
  { club: "UD Almería", url: "https://tickets.udalmeriasad.com/", aliases: ["ud almeria", "almeria"] },
  { club: "Córdoba CF", url: "https://entradas.cordobacf.com/", aliases: ["cordoba cf", "cordoba"] },
  { club: "Real Madrid", url: "https://www.realmadrid.com/es-ES/entradas", aliases: ["real madrid"] },
  { club: "FC Barcelona", url: "https://www.fcbarcelona.es/es/tickets/football", aliases: ["fc barcelona", "barcelona"] },
  { club: "Atlético de Madrid", url: "https://atleticodemadrid.com/entradas", aliases: ["atletico de madrid", "atletico madrid"] },
  { club: "Athletic Club", url: "https://www.athletic-club.eus/entradas/", aliases: ["athletic club", "athletic bilbao", "athletic"] },
  { club: "Real Sociedad", url: "https://ticketing.realsociedad.eus/", aliases: ["real sociedad"] },
  { club: "Valencia CF", url: "https://entradas.valenciacf.com/", aliases: ["valencia cf", "valencia"] }
];

export function officialTicketsForClub(name) {
  const plain = plainName(name);
  if (!plain) return null;
  if (plain.includes("marbella")) return null; // declarado sin verificar
  for (const entry of TICKET_CLUBS) {
    if (entry.aliases.includes(plain)) {
      return { url: entry.url, label: `Entradas oficiales ${entry.club}`, club: entry.club, verifiedAt: TANDA3_VERIFIED_AT };
    }
  }
  // Nombre con sufijos habituales («Sevilla FC Femenino» no: eso es otro
  // equipo; solo se acepta el alias al principio seguido de nada o de «cf»/«fc»).
  for (const entry of TICKET_CLUBS) {
    for (const alias of entry.aliases) {
      if (plain === `${alias} cf` || plain === `${alias} fc` || plain === `cd ${alias}` || plain === `sd ${alias}`) {
        return { url: entry.url, label: `Entradas oficiales ${entry.club}`, club: entry.club, verifiedAt: TANDA3_VERIFIED_AT };
      }
    }
  }
  return null;
}

// En un evento manda el equipo local (es quien vende las entradas).
export function officialTicketsForEvent(event) {
  if (!event || typeof event !== "object") return officialTicketsForClub(event);
  return officialTicketsForClub(event.home?.name || event.homeName || "");
}

export const TICKET_CLUBS_COUNT = TICKET_CLUBS.length;
