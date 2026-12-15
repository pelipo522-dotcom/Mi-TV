import test from "node:test";
import assert from "node:assert/strict";
import { espnProvider } from "../src/data/providers/espn.js";
import { clearProviderCache } from "../src/data/providers/http-cache.js";

const response = body => ({ ok: true, json: async () => body });

test("ESPN consulta varias ligas de fútbol y normaliza encuentros", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => {
    const value = String(url);
    urls.push(value);
    const league = value.match(/soccer\/([^/]+)\/scoreboard/)?.[1];
    if (league === "esp.1") {
      return response({ events: [{
        id: "espn-1",
        name: "Real Madrid vs Barcelona",
        date: "2026-12-15T20:00:00Z",
        status: { type: { state: "pre", completed: false, name: "STATUS_SCHEDULED" } },
        competitions: [{
          venue: { fullName: "Estadio de prueba" },
          competitors: [
            { homeAway: "home", score: "2", team: { id: "86", displayName: "Real Madrid", abbreviation: "RMA" } },
            { homeAway: "away", score: "1", team: { id: "83", displayName: "Barcelona", abbreviation: "BAR" } }
          ]
        }]
      }] });
    }
    return response({ events: [] });
  };
  try {
    const result = await espnProvider.getEvents({ from: "2026-12-15", sport: "football" });
    assert.ok(urls.length >= 30);
    assert.ok(urls.some(url => url.includes("/soccer/esp.1/scoreboard?dates=20261215")));
    for (const league of ["esp.2","esp.copa_del_rey","esp.w.1","uefa.wchampions","ned.1","por.1","conmebol.sudamericana","concacaf.champions"]) {
      assert.ok(urls.some(url => url.includes("/soccer/"+league+"/scoreboard")), `Falta la competición ${league}`);
    }
    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].competition, "LaLiga");
    assert.equal(result.events[0].country, "España");
    assert.equal(result.events[0].home.name, "Real Madrid");
    assert.equal(result.events[0].away.name, "Barcelona");
    assert.equal(result.events[0].score.home, 2);
    assert.equal(result.events[0].score.away, 1);
    assert.equal(result.events[0].status, "scheduled");
    assert.equal(result.events[0].providerId, "espn");
    assert.match(result.attribution.limitation, /no ofrece SLA/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("ESPN conserva ligas disponibles cuando una competición falla", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes("/soccer/eng.1/scoreboard")) return { ok: false, status: 404 };
    return response({ events: [] });
  };
  try {
    const result = await espnProvider.getEvents({ from: "2026-12-15", sport: "football" });
    assert.deepEqual(result.events, []);
    assert.match(result.attribution.limitation, /1 de/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("ESPN no solicita ligas de fútbol al filtrar baloncesto", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(String(url));
    return response({ events: [] });
  };
  try {
    const result = await espnProvider.getEvents({ from: "2026-12-15", sport: "basketball" });
    assert.equal(result.events.length, 0);
    assert.equal(urls.length, 4);
    assert.ok(urls.every(url => url.includes("/basketball/")));
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("ESPN no inventa partidos para deportes sin cobertura configurada", async () => {
  const originalFetch = globalThis.fetch;
  let called = false;
  globalThis.fetch = async () => { called = true; return response({ events: [] }); };
  try {
    const result = await espnProvider.getEvents({ sport: "tennis" });
    assert.deepEqual(result.events, []);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import { createSportsServices } from "../src/data/providers/index.js";

test("la agenda registra ESPN por defecto y deja OpenLigaDB como suplemento opcional", () => {
  const defaults = createSportsServices().registry.list().map(provider => provider.id);
  const withGermanSupplement = createSportsServices({ includeOpenLigaDB: true }).registry.list().map(provider => provider.id);
  assert.ok(defaults.includes("espn"));
  assert.ok(defaults.includes("thesportsdb"));
  assert.ok(defaults.includes("openf1"));
  assert.equal(defaults.includes("openligadb"), false);
  assert.ok(withGermanSupplement.includes("openligadb"));
});


test("ESPN consulta un intervalo de hasta 30 días en una sola petición por liga", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => { urls.push(String(url)); return response({ events: [] }); };
  try {
    await espnProvider.getEvents({ from: "2026-12-15", to: "2027-02-01", sport: "basketball" });
    assert.equal(urls.length, 2);
    assert.ok(urls.every(url => url.includes("dates=20261215-20270113")));
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});
