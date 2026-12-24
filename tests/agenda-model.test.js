import test from "node:test";
import assert from "node:assert/strict";
import {
  filterAgendaEvents, groupAgendaByDay, competitionsPresent, homeHighlights, isFeatured
} from "../src/features/agenda/agenda-model.js";
import { parseNews } from "../src/features/news/news-service.js";

const event = (competition, startTime, extra = {}) => ({
  competition,
  sport: "football",
  title: `${competition} partido`,
  home: { name: "Local" },
  away: { name: "Visitante" },
  startTime,
  status: "scheduled",
  ...extra
});

test("destacadas es el filtro por defecto y no esconde el resto en Todas", () => {
  const events = [
    event("LaLiga", "2026-12-19T20:00:00Z"),
    event("NCAA masculina", "2026-12-19T01:00:00Z", { sport: "basketball" }),
    event("Premier League", "2026-12-19T15:00:00Z")
  ];
  assert.equal(filterAgendaEvents(events).length, 2);
  assert.equal(filterAgendaEvents(events, { mode: "all" }).length, 3);
  assert.equal(filterAgendaEvents(events, { mode: "LaLiga" }).length, 1);
  assert.ok(isFeatured(events[0]));
});

test("buscador sin acentos y filtro de estado", () => {
  const events = [
    event("LaLiga", "2026-12-19T20:00:00Z", { home: { name: "Málaga CF" }, status: "live" }),
    event("Serie A", "2026-12-19T20:00:00Z")
  ];
  assert.equal(filterAgendaEvents(events, { mode: "all", query: "malaga" }).length, 1);
  assert.equal(filterAgendaEvents(events, { mode: "all", status: "live" }).length, 1);
  assert.equal(filterAgendaEvents(events, { mode: "all", status: "finished" }).length, 0);
});

test("agrupa por día y competición con prioridad, no solo por hora", () => {
  const events = [
    event("NCAA masculina", "2026-12-19T01:00:00Z", { sport: "basketball" }),
    event("LaLiga", "2026-12-19T20:00:00Z"),
    event("Premier League", "2026-12-19T15:00:00Z"),
    event("LaLiga", "2026-12-20T20:00:00Z")
  ];
  const groups = groupAgendaByDay(events);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].competitions.map(group => group.name),
    ["LaLiga", "Premier League", "NCAA masculina"]);
  assert.deepEqual(competitionsPresent(events),
    ["LaLiga", "Premier League", "NCAA masculina"]);
});

test("Inicio: destacadas y favoritos antes que directos menores, nunca los primeros por hora", () => {
  const events = [
    event("NCAA masculina", "2026-12-19T01:00:00Z", { sport: "basketball" }),
    event("LaLiga", "2026-12-19T20:00:00Z"),
    event("Serie B", "2026-12-19T14:00:00Z", { status: "live" }),
    event("LaLiga", "2026-12-18T20:00:00Z", { status: "finished" })
  ];
  const highlights = homeHighlights(events, { today: "2026-12-19", now: Date.parse("2026-12-19T12:00:00Z") });
  assert.deepEqual(highlights.map(item => item.competition), ["LaLiga", "Serie B"]);
});

test("parseNews descarta items sin título, enlace HTTPS o medio", () => {
  const parsed = parseNews({
    generatedAt: "2026-12-19T08:00:00Z",
    sourceErrors: ["Marca"],
    items: [
      { title: "Titular válido", url: "https://example.com/a", source: "AS", publishedAt: "2026-12-19T07:00:00Z" },
      { title: "", url: "https://example.com/b", source: "AS" },
      { title: "Sin https", url: "http://example.com/c", source: "Marca" },
      { title: "Sin medio", url: "https://example.com/d" }
    ]
  });
  assert.equal(parsed.items.length, 1);
  assert.deepEqual(parsed.sourceErrors, ["Marca"]);
  assert.equal(parseNews(null).items.length, 0);
});

import { buildNews, parseRssFeed, FEEDS } from "../scripts/fetch-news.mjs";

test("robot de noticias: deduplica, ordena y declara fuentes caídas", () => {
  const doc = buildNews([
    { feed: { name: "Marca" }, status: "fulfilled", value: [
      { title: "Titular A", url: "https://example.com/a", date: "2026-12-19T07:00:00Z", description: "Resumen", image: "" },
      { title: "Titular A repetido", url: "https://example.com/a", date: "2026-12-19T06:00:00Z", description: "", image: "" }
    ] },
    { feed: { name: "AS" }, status: "rejected", reason: new Error("HTTP 503") }
  ], Date.parse("2026-12-19T08:00:00Z"));
  assert.equal(doc.items.length, 1);
  assert.equal(doc.items[0].source, "Marca");
  assert.deepEqual(doc.sourceErrors, ["AS"]);
  assert.ok(!FEEDS.some(feed => /relevo/i.test(feed.url)), "Relevo fuera: su RSS devuelve 404");
});

test("parseRssFeed lee titulares CDATA con enlace y fecha", () => {
  const xml = `<rss><channel><item><title><![CDATA[El Málaga gana]]></title><link>https://example.com/malaga</link><pubDate>Sat, 19 Dec 2026 07:00:00 GMT</pubDate><description><![CDATA[Resumen <b>con html</b>]]></description></item></channel></rss>`;
  const items = parseRssFeed(xml);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, "El Málaga gana");
  assert.equal(items[0].url, "https://example.com/malaga");
});

import { mapJolpicaRaces, jolpicaProvider } from "../src/data/providers/jolpica.js";
import { publishDecision } from "../scripts/fetch-news.mjs";
import { clearProviderCache } from "../src/data/providers/http-cache.js";

test("Jolpica mapea sesiones F1 con hora UTC y tolera temporada sin publicar", async () => {
  const races = [{
    season: "2027", round: "1", raceName: "Australian Grand Prix",
    date: "2027-03-14", time: "04:00:00Z",
    Circuit: { circuitName: "Albert Park", Location: { locality: "Melbourne", country: "Australia" } },
    FirstPractice: { date: "2027-03-12", time: "01:30:00Z" },
    Qualifying: { date: "2027-03-13", time: "05:00:00Z" }
  }];
  const events = mapJolpicaRaces(races, {});
  assert.equal(events.length, 3);
  assert.ok(events.every(event => event.sport === "formula1" && event.competition === "Fórmula 1"));
  assert.equal(events.at(-1).title, "Australian Grand Prix · Carrera");
  assert.equal(events.at(-1).startTime, "2027-03-14T04:00:00.000Z");

  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ MRData: { RaceTable: { Races: [] } } }) });
  try {
    const result = await jolpicaProvider.getEvents({ from: "2026-12-19", to: "2027-01-17", sport: "all" });
    assert.equal(result.events.length, 0);
    assert.match(result.attribution.limitation, /aún no ha publicado/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("robot de noticias: tope por fuente y decisión de publicación visible", () => {
  const many = Array.from({ length: 30 }, (_, i) => ({
    title: "Titular " + i, url: "https://example.com/" + i,
    date: "2026-12-19T07:00:00Z", description: "", image: ""
  }));
  const doc = buildNews([
    { feed: { name: "Mundo Deportivo", cap: 20, urls: ["https://example.com/rss"] }, status: "fulfilled", value: many, usedUrl: "https://example.com/rss" }
  ], Date.parse("2026-12-19T08:00:00Z"));
  assert.equal(doc.items.length, 20);
  assert.equal(doc.sources[0].status, "ok");
  assert.equal(publishDecision(doc).publish, false);
  assert.equal(publishDecision({
    sources: [{ status: "ok", items: 5 }, { status: "fallback", items: 4 }, { status: "ok", items: 3 }, { status: "error", items: 0 }],
    items: Array.from({ length: 12 })
  }).publish, true);
});
