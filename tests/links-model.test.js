import test from "node:test";
import assert from "node:assert/strict";
import {
  headlineMentionsTeam, filterNewsForTeam,
  venueCoordinates, buildOpenMeteoUrl, parseOpenMeteoForKickoff,
  stadiumDirectionsLinks, officialTicketsLink, officialHighlightsLink,
  officialPreviewLink, clubAnthemLink, parseSquad, parseSquadsForEvent,
  isTransferHeadline, filterTransferNews, academyAndWomensLinks,
  isUnicajaBasketball, filterUnicajaNews, isUnicajaMatch, unicajaMatches,
  highlightUnicaja, normalizeReadingPrefs, readingPrefsReducer,
  readingStyleVars, cleanHeadlineForReading, DEFAULT_READING_PREFS
} from "../src/features/extras/links-model.js";

// Datos ficticios de ejemplo, no copiados de ningún medio ni fuente real.
const headline = (title, extra = {}) => ({
  title, url: "https://example.com/noticia", source: "Diario Ejemplo",
  publishedAt: "2026-12-22T08:00:00Z", summary: null, section: null, ...extra
});

// 9 · Noticias de tu equipo
test("9: filtra por equipo con variantes y sin acentos", () => {
  const items = [
    headline("El Sevilla FC gana el derbi con un gol tardío"),
    headline("Sevilla estrena una nueva línea de metro"),
    headline("El conjunto hispalense prepara la jornada",
      { summary: "El Sevilla FC entrena a puerta cerrada" }),
    headline("El Betis empata fuera de casa")
  ];
  const filtered = filterNewsForTeam(items, "Sevilla FC");
  assert.deepEqual(filtered.map(h => h.title), [items[0].title, items[2].title]);
  // Alias declarado por el usuario.
  assert.ok(headlineMentionsTeam(
    headline("El Barça, en racha"), { name: "FC Barcelona", aliases: ["Barça"] }));
  assert.equal(headlineMentionsTeam(headline("Sin equipo aquí"), "Sevilla FC"), false);
  assert.deepEqual(filterNewsForTeam(null, "Sevilla FC"), []);
  assert.deepEqual(filterNewsForTeam(items, ""), []);
});

test("9: Málaga CF exige contexto de club, no la ciudad", () => {
  assert.ok(headlineMentionsTeam(
    headline("El Málaga CF presenta a su delantero"), "Málaga CF"));
  assert.ok(headlineMentionsTeam(
    headline("El Málaga gana en La Rosaleda"), "Málaga CF"));
  assert.equal(headlineMentionsTeam(
    headline("Málaga estrena la nueva línea de metro"), "Málaga CF"), false);
  assert.equal(headlineMentionsTeam(
    headline("El puerto de Málaga recibe tres cruceros"), "Málaga CF"), false);
});

// 19 · Tiempo en el estadio (Open-Meteo)
test("19: URL de Open-Meteo solo con coordenadas que constan", () => {
  const url = buildOpenMeteoUrl(
    { venue: { name: "Estadio Ejemplo", latitude: 36.73, longitude: -4.42 } },
    "2026-12-27T18:30:00Z");
  const parsed = new URL(url);
  assert.equal(parsed.origin + parsed.pathname,
    "https://api.open-meteo.com/v1/forecast");
  assert.equal(parsed.searchParams.get("latitude"), "36.73");
  assert.equal(parsed.searchParams.get("hourly"),
    "temperature_2m,precipitation_probability,wind_speed_10m");
  assert.equal(parsed.searchParams.get("start_date"), "2026-12-26");
  assert.equal(parsed.searchParams.get("end_date"), "2026-12-28");
  // Sin coordenadas: null declarado, no se inventa ubicación.
  assert.equal(buildOpenMeteoUrl({ venue: { name: "Estadio Ejemplo" } }), null);
  assert.equal(buildOpenMeteoUrl({ latitude: 999, longitude: 0 }), null);
  assert.equal(buildOpenMeteoUrl(null), null);
  assert.deepEqual(venueCoordinates({ lat: "36.7", lng: "-4.4" }),
    { latitude: 36.7, longitude: -4.4 });
  assert.equal(venueCoordinates({ venue: { name: "X" } }), null);
});

test("19: parser elige la hora del partido y declara fuera de rango", () => {
  const payload = {
    utc_offset_seconds: 3600,
    hourly: {
      time: ["2026-12-27T18:00", "2026-12-27T19:00", "2026-12-27T20:00"],
      temperature_2m: [14.1, 13.5, 12.9],
      precipitation_probability: [10, 40, 60],
      wind_speed_10m: [8, 12.5, 15]
    }
  };
  // 18:30Z = 19:30 local (UTC+1): la hora más cercana es las 19:00 local.
  const weather = parseOpenMeteoForKickoff(payload, "2026-12-27T18:30:00Z");
  assert.equal(weather.time, "2026-12-27T19:00");
  assert.equal(weather.temperatureC, 13.5);
  assert.equal(weather.precipitationProbabilityPct, 40);
  assert.equal(weather.windSpeedKmh, 12.5);
  assert.equal(weather.source, "Open-Meteo");
  // Fuera de la previsión o respuesta inválida: null.
  assert.equal(parseOpenMeteoForKickoff(payload, "2027-02-01T18:30:00Z"), null);
  assert.equal(parseOpenMeteoForKickoff(null, "2026-12-27T18:30:00Z"), null);
  assert.equal(parseOpenMeteoForKickoff(payload, "no-es-fecha"), null);
  const empty = { utc_offset_seconds: 0, hourly: {
    time: ["2026-12-27T19:00"], temperature_2m: [null],
    precipitation_probability: [null], wind_speed_10m: [null] } };
  assert.equal(parseOpenMeteoForKickoff(empty, "2026-12-27T19:00:00Z"), null);
});

// 20 · Cómo llegar al estadio
test("20: enlaces de mapas por coordenadas o por nombre+ciudad", () => {
  const byCoords = stadiumDirectionsLinks(
    { venue: { name: "Estadio Ejemplo", latitude: 36.73, longitude: -4.42 } });
  assert.equal(byCoords.basis, "coordenadas");
  assert.equal(byCoords.appleMaps,
    "https://maps.apple.com/?daddr=36.73%2C-4.42");
  assert.equal(byCoords.googleMaps,
    "https://www.google.com/maps/dir/?api=1&destination=36.73%2C-4.42");
  const byName = stadiumDirectionsLinks(
    { stadium: "Estadio Ejemplo", city: "Ciudad Ejemplo" });
  assert.equal(byName.basis, "nombre");
  assert.ok(byName.appleMaps.includes(
    encodeURIComponent("Estadio Ejemplo, Ciudad Ejemplo")));
  assert.ok(byName.googleMaps.startsWith(
    "https://www.google.com/maps/dir/?api=1&destination="));
  // Sin estadio: null, aunque haya ciudad.
  assert.equal(stadiumDirectionsLinks({ city: "Ciudad Ejemplo" }), null);
  assert.equal(stadiumDirectionsLinks(null), null);
  assert.equal(stadiumDirectionsLinks(""), null);
});

// 21 · Entradas oficiales
test("21: solo venta oficial verificada, nunca reventa", () => {
  assert.equal(officialTicketsLink("Málaga CF").url,
    "https://entradas.malagacf.com/");
  assert.equal(officialTicketsLink("Unicaja").url,
    "https://venta.unicajabaloncesto.com/proximos-partidos");
  // En un evento manda el local, que es quien vende.
  assert.equal(officialTicketsLink({
    home: { name: "Unicaja Málaga" }, away: { name: "Equipo Ejemplo" }
  }).url, "https://venta.unicajabaloncesto.com/proximos-partidos");
  assert.equal(officialTicketsLink({
    home: { name: "Equipo Ejemplo" }, away: { name: "Málaga CF" }
  }), null);
  // Competición a secas u otro equipo: null declarado.
  assert.equal(officialTicketsLink("LaLiga"), null);
  assert.equal(officialTicketsLink("Equipo Ejemplo FC"), null);
  assert.equal(officialTicketsLink(null), null);
});

// 22 · Resumen en vídeo oficial
test("22: portadas oficiales de resúmenes por competición", () => {
  assert.equal(officialHighlightsLink("LaLiga Hypermotion").url,
    "https://www.laliga.com/videos");
  assert.equal(officialHighlightsLink("UEFA Champions League").url,
    "https://www.uefa.tv/");
  assert.equal(officialHighlightsLink("Liga Endesa ACB").url,
    "https://www.acb.com/");
  assert.equal(officialHighlightsLink("Euroliga").url,
    "https://www.euroleaguebasketball.net/euroleague/");
  assert.equal(officialHighlightsLink("MotoGP").url,
    "https://www.motogp.com/en/videos/latest");
  assert.equal(officialHighlightsLink({ competition: "Formula 1" }).url,
    "https://www.formula1.com/en/video");
  // Champions de baloncesto no es la UEFA: sin enlace verificado, null.
  assert.equal(officialHighlightsLink(
    { competition: "Champions League", sport: "baloncesto" }), null);
  assert.equal(officialHighlightsLink("Liga Ejemplo"), null);
  assert.equal(officialHighlightsLink(null), null);
});

// 29 · Previa / rueda de prensa oficial
test("29: previa en la web oficial del club o de la competición", () => {
  assert.equal(officialPreviewLink("Málaga CF").url,
    "https://www.malagacf.com/");
  assert.equal(officialPreviewLink({
    home: { name: "Equipo Ejemplo" }, away: { name: "Unicaja" },
    competition: "Liga Endesa ACB"
  }).url, "https://www.unicajabaloncesto.com/");
  assert.equal(officialPreviewLink("UEFA Europa League").url,
    "https://www.uefa.com/uefaeuropaleague/");
  assert.equal(officialPreviewLink("LaLiga EA Sports").url,
    "https://www.laliga.com/");
  assert.equal(officialPreviewLink("Equipo Ejemplo"), null);
  assert.equal(officialPreviewLink(null), null);
});

// 30 · Himno / ambiente
test("30: himno oficial del Málaga CF y web oficial declarada en Unicaja", () => {
  const malaga = clubAnthemLink("Málaga CF");
  assert.equal(malaga.url, "https://www.malagacf.com/entidad");
  const unicaja = clubAnthemLink("Unicaja Baloncesto");
  assert.equal(unicaja.url, "https://www.unicajabaloncesto.com/");
  assert.match(unicaja.note, /No consta una página oficial clara del himno/);
  assert.equal(clubAnthemLink("Equipo Ejemplo"), null);
});

// 31 · Plantilla con dorsales
test("31: parser defensivo de plantilla, sin inventar jugadores", () => {
  const squad = parseSquad({ squad: [
    { name: "Jugadora Ejemplo", shirtNumber: 10, position: "Delantera" },
    { displayName: "Portera Ejemplo", dorsal: "1", pos: "Portera" },
    { name: "Sin Dorsal Ejemplo" },
    { shirtNumber: 7, position: "Extremo" },
    { name: "Jugadora Ejemplo", shirtNumber: 10, position: "Delantera" },
    null, "basura"
  ] });
  assert.deepEqual(squad, [
    { name: "Portera Ejemplo", dorsal: 1, position: "Portera" },
    { name: "Jugadora Ejemplo", dorsal: 10, position: "Delantera" },
    { name: "Sin Dorsal Ejemplo", dorsal: null, position: null }
  ]);
  assert.equal(parseSquad({}), null);
  assert.equal(parseSquad([]), null);
  assert.equal(parseSquad(null), null);
  const both = parseSquadsForEvent({
    home: { name: "Local", players: [{ name: "Local Ejemplo", number: 4 }] },
    away: { name: "Visitante" }
  });
  assert.equal(both.home[0].dorsal, 4);
  assert.equal(both.away, null);
  assert.equal(parseSquadsForEvent({ home: {}, away: {} }), null);
});

// 32 · Noticias de fichajes
test("32: filtro de mercado + equipo, sin alta médica", () => {
  const items = [
    headline("El Málaga CF anuncia el fichaje de un delantero"),
    headline("El Málaga CF renueva a su capitán hasta 2028"),
    headline("El delantero del Málaga CF recibe el alta médica tras su lesión"),
    headline("Otro club cierra un traspaso millonario"),
    headline("El Unicaja ficha a un pívot para la Euroliga")
  ];
  assert.deepEqual(
    filterTransferNews(items, "Málaga CF").map(h => h.title),
    [items[0].title, items[1].title]);
  assert.ok(isTransferHeadline(
    headline("Interés del Málaga CF por un extremo cedido"), "Málaga CF"));
  assert.equal(isTransferHeadline(
    headline("El Málaga CF gana el partido del sábado"), "Málaga CF"), false);
  // Sin equipo: solo el término de mercado.
  assert.equal(filterTransferNews(items).length, 4);
});

// 33 · Cantera y femenino
test("33: enlaces oficiales de cantera y femenino o null", () => {
  const malaga = academyAndWomensLinks("Málaga CF");
  assert.deepEqual(malaga.map(l => l.url), [
    "https://www.malagacf.com/plantilla-malaga-cf-femenino",
    "https://www.malagacf.com/academia",
    "https://www.malagacf.com/categorias-inferiores"
  ]);
  const unicaja = academyAndWomensLinks("Unicaja");
  assert.ok(unicaja.some(l => l.url.includes("unicajabaloncesto.com")));
  assert.ok(unicaja.every(l => l.sourceType === "oficial"));
  assert.equal(academyAndWomensLinks("Equipo Ejemplo"), null);
});

// 34 · Unicaja destacado
test("34: Unicaja baloncesto sí, Unicaja banco no", () => {
  assert.ok(isUnicajaBasketball(
    headline("El Unicaja gana en el Carpena con un triple final")));
  assert.ok(isUnicajaBasketball(
    headline("Unicaja Mijas suma su tercera victoria en Liga Femenina")));
  assert.ok(isUnicajaBasketball(headline("Convocatoria cerrada",
    { summary: "El Unicaja Baloncesto viaja mañana" })));
  assert.equal(isUnicajaBasketball(
    headline("Unicaja Banco abre una nueva sucursal y ofrece hipotecas")), false);
  assert.equal(isUnicajaBasketball(
    headline("La Fundación Unicaja presenta su obra social")), false);
  assert.equal(isUnicajaBasketball(headline("El Málaga CF gana en casa")), false);
  assert.equal(isUnicajaBasketball(null), false);

  const events = [
    { home: { name: "Unicaja Málaga" }, away: { name: "Equipo Ejemplo" },
      sport: "baloncesto" },
    { home: { name: "Málaga CF" }, away: { name: "Equipo Ejemplo" },
      sport: "futbol" }
  ];
  assert.ok(isUnicajaMatch(events[0]));
  assert.equal(isUnicajaMatch(events[1]), false);
  assert.equal(unicajaMatches(events).length, 1);
  const block = highlightUnicaja({
    headlines: [headline("El Unicaja vence en la ACB"),
      headline("Unicaja Banco sube en bolsa")],
    events
  });
  assert.equal(block.noticias.length, 1);
  assert.equal(block.partidos.length, 1);
  assert.deepEqual(highlightUnicaja(), { noticias: [], partidos: [] });
});

// 48 · Modo lectura
test("48: preferencias de lectura puras y normalizadas", () => {
  assert.deepEqual(normalizeReadingPrefs(null), { ...DEFAULT_READING_PREFS });
  assert.deepEqual(
    normalizeReadingPrefs({ fontSize: "grande", width: "mal", contrast: "alto" }),
    { fontSize: "grande", width: "normal", contrast: "alto" });
  let state = { ...DEFAULT_READING_PREFS };
  state = readingPrefsReducer(state, { type: "cycle", key: "fontSize" });
  assert.equal(state.fontSize, "grande");
  state = readingPrefsReducer(state,
    { type: "set", key: "contrast", value: "sepia" });
  assert.equal(state.contrast, "sepia");
  // Valor inválido o acción desconocida: sin cambios.
  assert.deepEqual(
    readingPrefsReducer(state, { type: "set", key: "width", value: "mal" }),
    state);
  assert.deepEqual(readingPrefsReducer(state, { type: "otra" }), state);
  assert.deepEqual(readingPrefsReducer(state, { type: "reset" }),
    { ...DEFAULT_READING_PREFS });
  const vars = readingStyleVars({ fontSize: "muy-grande", width: "estrecho" });
  assert.equal(vars.fontSizePx, 22);
  assert.equal(vars.maxWidthCh, 55);
});

test("48: limpieza de titular/resumen sin reescribir el contenido", () => {
  const cleaned = cleanHeadlineForReading({
    title: "  El equipo &quot;ejemplo&quot; gana <b>el derbi</b> - Diario Ejemplo ",
    summary: "Resumen   con\n espacios &amp; entidades.",
    source: "Diario Ejemplo",
    url: "https://example.com/noticia"
  });
  assert.equal(cleaned.title, 'El equipo "ejemplo" gana el derbi');
  assert.equal(cleaned.summary, "Resumen con espacios & entidades.");
  assert.equal(cleaned.url, "https://example.com/noticia");
  // Resumen igual al titular y URL no http: quedan a null.
  const dup = cleanHeadlineForReading({
    title: "Titular ejemplo", summary: "Titular ejemplo",
    source: null, url: "javascript:alert(1)"
  });
  assert.equal(dup.summary, null);
  assert.equal(dup.url, null);
  assert.equal(cleanHeadlineForReading({ title: "   " }), null);
  assert.equal(cleanHeadlineForReading(null), null);
});
