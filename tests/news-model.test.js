import test from "node:test";
import assert from "node:assert/strict";
import {
  categorizeHeadline, isMalagaCf, groupNews, NEWS_SPORTS
} from "../src/features/news/news-model.js";
import { parseNews } from "../src/features/news/news-service.js";
import { buildNews, FEEDS } from "../scripts/fetch-news.mjs";

// Titulares de ejemplo inventados para los tests, no copiados de ningún medio.
const headline = (title, extra = {}) => ({
  title,
  url: "https://example.com/noticia",
  source: "MARCA",
  publishedAt: "2026-12-19T08:00:00Z",
  summary: null,
  imageUrl: null,
  section: null,
  ...extra
});

test("la sección del robot manda sobre las palabras clave", () => {
  assert.equal(categorizeHeadline(headline(
    "Un gol de penalti decide el derbi benéfico",
    { source: "AS · Motor", section: "motor" }
  )), "motor");
  assert.equal(categorizeHeadline(headline(
    "Horarios confirmados para el fin de semana",
    { source: "AS · Tenis", section: "tenis" }
  )), "tenis");
});

test("news.json antiguo sin section: la sección se lee de la fuente AS", () => {
  const old = headline("Horarios confirmados para el fin de semana",
    { source: "AS · Baloncesto" });
  delete old.section;
  assert.equal(categorizeHeadline(old), "baloncesto");
});

test("la ruta del enlace da la sección cuando la fuente es generalista", () => {
  assert.equal(categorizeHeadline(headline(
    "Convocatoria cerrada para el domingo",
    { source: "Diario Sur", url: "https://www.diariosur.es/deportes/malagacf/convocatoria.html" }
  )), "futbol");
  assert.equal(categorizeHeadline(headline(
    "Convocatoria cerrada para el domingo",
    { source: "Mundo Deportivo", url: "https://www.mundodeportivo.com/baloncesto/convocatoria.html" }
  )), "baloncesto");
});

test("palabras clave por deporte en medios de portada", () => {
  assert.equal(categorizeHeadline(headline(
    "Un gol en el descuento deja al líder sin premio en LaLiga")), "futbol");
  assert.equal(categorizeHeadline(headline(
    "Un triple sobre la bocina decide el duelo de Euroliga")), "baloncesto");
  assert.equal(categorizeHeadline(headline(
    "Márquez firma la pole del Gran Premio de MotoGP")), "motor");
  assert.equal(categorizeHeadline(headline(
    "Alcaraz cierra el partido en dos sets y sigue en el torneo ATP")), "tenis");
});

test("términos ambiguos no arrastran al deporte equivocado", () => {
  // "Liga" a secas es fútbol, pero la Liga Endesa es baloncesto.
  assert.equal(categorizeHeadline(headline(
    "La Liga Endesa ya tiene calendario para la próxima jornada")), "baloncesto");
  assert.equal(categorizeHeadline(headline(
    "Sedes confirmadas para la Copa del Rey de baloncesto")), "baloncesto");
  // "gol" no salta dentro de "golpe".
  assert.equal(categorizeHeadline(headline(
    "Golpe de efecto en la presentación del nuevo proyecto")), "otros");
});

test("sin señal o con empate, el titular va a otros y no se inventa deporte", () => {
  assert.equal(categorizeHeadline(headline(
    "Confirmado el horario de la presentación del sábado")), "otros");
  assert.equal(categorizeHeadline(headline(
    "El piloto y el delantero, protagonistas del fin de semana")), "otros");
  assert.equal(categorizeHeadline(null), "otros");
  assert.equal(categorizeHeadline({}), "otros");
});

test("Málaga CF: señales de club inequívocas", () => {
  assert.ok(isMalagaCf(headline("El Málaga CF presenta a su nuevo delantero",
    { source: "Diario Sur" })));
  assert.ok(isMalagaCf(headline("El Málaga Club de Fútbol renueva a su capitán",
    { source: "Málaga Hoy" })));
  assert.ok(isMalagaCf(headline("La Rosaleda colgará el cartel de no hay billetes",
    { source: "Diario Sur" })));
  assert.ok(isMalagaCf(headline("El Málaga CF Femenino suma su tercera victoria seguida",
    { source: "Málaga Hoy" })));
  assert.ok(isMalagaCf(headline("Convocatoria cerrada para el domingo",
    { source: "Diario Sur", url: "https://www.diariosur.es/deportes/malagacf/convocatoria.html" })));
});

test("Málaga CF: contexto de equipo sin el nombre completo", () => {
  assert.ok(isMalagaCf(headline("El Málaga gana en casa y se acerca al ascenso",
    { source: "Diario Sur" })));
  assert.ok(isMalagaCf(headline("El conjunto blanquiazul prepara el viaje del sábado",
    { source: "Málaga Hoy" })));
  assert.ok(isMalagaCf(headline("El equipo blanquiazul de Málaga, en racha",
    { source: "MARCA" })));
  // Y un titular del club es fútbol aunque no traiga más contexto.
  assert.equal(categorizeHeadline(headline("El Málaga, en racha",
    { source: "Diario Sur" })), "futbol");
});

test("Málaga ciudad u otro club no cuentan como Málaga CF", () => {
  assert.equal(isMalagaCf(headline("Málaga estrena la nueva línea de metro",
    { source: "Diario Sur" })), false);
  assert.equal(isMalagaCf(headline("El puerto de Málaga recibe tres cruceros",
    { source: "Málaga Hoy" })), false);
  assert.equal(isMalagaCf(headline("La feria de Málaga bate su récord de visitantes",
    { source: "Diario Sur" })), false);
  assert.equal(isMalagaCf(headline("El Unicaja Málaga gana en la ACB con un triple final",
    { source: "Diario Sur" })), false);
  // "Blanquiazul" en un medio nacional puede ser otro equipo.
  assert.equal(isMalagaCf(headline("El conjunto blanquiazul visita al líder",
    { source: "MARCA" })), false);
  assert.equal(isMalagaCf(null), false);
  assert.equal(isMalagaCf({}), false);
});

test("groupNews agrupa, ordena por fecha y deduplica por enlace", () => {
  const items = [
    headline("Alcaraz cierra el partido en dos sets", {
      url: "https://example.com/tenis", publishedAt: "2026-12-19T07:00:00Z"
    }),
    headline("El Málaga CF gana en La Rosaleda", {
      source: "Diario Sur", url: "https://example.com/malaga",
      publishedAt: "2026-12-19T09:00:00Z"
    }),
    headline("El Málaga CF gana en La Rosaleda (actualización)", {
      source: "Diario Sur", url: "https://example.com/malaga?utm=rss",
      publishedAt: "2026-12-19T08:30:00Z"
    }),
    headline("Un gol en el descuento decide el derbi de LaLiga", {
      url: "https://example.com/futbol", publishedAt: "2026-12-19T10:00:00Z"
    }),
    headline("Confirmado el horario de la presentación del sábado", {
      url: "https://example.com/otros", publishedAt: "2026-12-19T06:00:00Z"
    }),
    headline("Márquez firma la pole del Gran Premio", {
      source: "AS · Motor", section: "motor",
      url: "https://example.com/motor", publishedAt: null
    })
  ];
  const grouped = groupNews(items);
  assert.equal(grouped.total, 5);
  assert.deepEqual(Object.keys(grouped.porDeporte), [...NEWS_SPORTS]);
  // Las pestañas suman el total: nada se pierde al clasificar.
  assert.equal(
    Object.values(grouped.porDeporte).reduce((sum, list) => sum + list.length, 0),
    grouped.total
  );
  // Orden descendente dentro de fútbol y sin fecha al final de su pestaña.
  assert.deepEqual(grouped.porDeporte.futbol.map(item => item.url),
    ["https://example.com/futbol", "https://example.com/malaga"]);
  assert.equal(grouped.porDeporte.motor[0].publishedAt, null);
  assert.equal(grouped.porDeporte.otros.length, 1);
  // El destacado sigue también en su pestaña de fútbol (decisión documentada).
  assert.equal(grouped.destacadosMalaga.length, 1);
  assert.equal(grouped.destacadosMalaga[0].url, "https://example.com/malaga");
  assert.ok(grouped.porDeporte.futbol.some(item => item.malagaCf));
  assert.equal(grouped.destacadosMalaga[0].deporte, "futbol");
  // La entrada no se muta.
  assert.equal(items[1].deporte, undefined);
});

test("groupNews tolera entrada vacía o inválida sin fallar", () => {
  for (const input of [null, undefined, [], "nope", [{ title: "Sin enlace" }]]) {
    const grouped = groupNews(input);
    assert.equal(grouped.total, 0);
    assert.deepEqual(grouped.destacadosMalaga, []);
    assert.ok(Object.values(grouped.porDeporte).every(list => list.length === 0));
  }
});

test("robot: section solo en los feeds de un deporte, null en portadas", () => {
  const now = Date.parse("2026-12-19T08:00:00Z");
  const doc = buildNews([
    { feed: FEEDS.find(feed => feed.name === "AS · Motor"), status: "fulfilled",
      value: [{ title: "Titular de motor", url: "https://example.com/motor",
        date: "2026-12-19T07:00:00Z", description: "", image: "" }] },
    { feed: FEEDS.find(feed => feed.name === "MARCA"), status: "fulfilled",
      value: [{ title: "Titular de portada", url: "https://example.com/portada",
        date: "2026-12-19T07:30:00Z", description: "", image: "" }] }
  ], now);
  assert.equal(doc.items.find(item => item.source === "AS · Motor").section, "motor");
  assert.equal(doc.items.find(item => item.source === "MARCA").section, null);
});

test("parseNews conserva section y tolera news.json antiguo o inválido", () => {
  const base = { title: "Titular", url: "https://example.com/a", source: "AS · Motor",
    publishedAt: "2026-12-19T07:00:00Z" };
  assert.equal(parseNews({ items: [{ ...base, section: "motor" }] }).items[0].section, "motor");
  assert.equal(parseNews({ items: [base] }).items[0].section, null);
  assert.equal(parseNews({ items: [{ ...base, section: "golf" }] }).items[0].section, null);
});
