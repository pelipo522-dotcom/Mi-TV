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
    assert.ok(urls.some(url => url.includes("/soccer/esp.1/scoreboard?dates=202612&limit=1000")));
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
    assert.equal(urls.length, 6);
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
    const result = await espnProvider.getEvents({ sport: "cycling" });
    assert.deepEqual(result.events, []);
    assert.equal(called, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import { createSportsServices } from "../src/data/providers/index.js";

test("la agenda registra ESPN y los complementos por defecto", () => {
  const defaults = createSportsServices().registry.list().map(provider => provider.id);
  for (const id of ["espn", "thesportsdb", "openf1", "jolpica", "openligadb"]) {
    assert.ok(defaults.includes(id), `Falta el proveedor ${id}`);
  }
});


test("ESPN pide por meses con limit=1000, nunca rangos que ESPN rechaza con 400", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  const urls = [];
  globalThis.fetch = async url => { urls.push(String(url)); return response({ events: [] }); };
  try {
    await espnProvider.getEvents({ from: "2026-12-15", to: "2027-01-13", sport: "basketball" });
    // 6 competiciones de baloncesto × 2 meses (diciembre y enero)
    assert.equal(urls.length, 12);
    assert.ok(urls.every(url => /dates=20261[2]&limit=1000|dates=202701&limit=1000/.test(url)));
    assert.ok(urls.every(url => !/dates=\d{8}-/.test(url)), "Ningún rango de fechas: ESPN responde 400");
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("ESPN nombra las competiciones que no respondieron en la cobertura", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes("/soccer/esp.1/scoreboard")) return { ok: false, status: 400 };
    return response({ events: [] });
  };
  try {
    const result = await espnProvider.getEvents({ from: "2026-12-15", sport: "football" });
    assert.equal(result.coverage.complete, false);
    assert.deepEqual(result.coverage.failed, ["LaLiga"]);
    assert.match(result.attribution.limitation, /LaLiga/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});

test("ESPN aplana los cuadros de tenis y el golf va solo con título", async () => {
  clearProviderCache();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const value = String(url);
    if (value.includes("/tennis/atp/")) {
      return response({ events: [{
        id: "t1", name: "Torneo de prueba", date: "2026-12-19T10:00:00Z",
        venue: { displayName: "Pista central" },
        groupings: [{ grouping: { displayName: "Individual masculino" }, competitions: [{
          id: "m1", date: "2026-12-19T12:00:00Z",
          round: { displayName: "Semifinal" },
          status: { type: { state: "pre", name: "STATUS_SCHEDULED" } },
          competitors: [
            { homeAway: "home", athlete: { displayName: "Jugador Uno" }, linescores: [{ value: 6, winner: true }] },
            { homeAway: "away", athlete: { displayName: "Jugador Dos" }, linescores: [{ value: 4, winner: false }] }
          ]
        }] }]
      }] });
    }
    if (value.includes("/golf/pga/")) {
      return response({ events: [{
        id: "g1", name: "Open de prueba", date: "2026-12-19T08:00:00Z",
        status: { type: { state: "in", name: "STATUS_IN_PROGRESS" } },
        competitions: [{ competitors: [
          { order: 2, score: "-8", athlete: { displayName: "Segundo" } },
          { order: 1, score: "-10", athlete: { displayName: "Líder" } }
        ] }]
      }] });
    }
    return response({ events: [] });
  };
  try {
    const tennis = await espnProvider.getEvents({ from: "2026-12-19", sport: "tennis" });
    assert.equal(tennis.events.length, 1);
    assert.equal(tennis.events[0].sport, "tennis");
    assert.equal(tennis.events[0].home.name, "Jugador Uno");
    assert.equal(tennis.events[0].score.home, 1);
    const golf = await espnProvider.getEvents({ from: "2026-12-19", sport: "golf" });
    assert.equal(golf.events.length, 1);
    assert.equal(golf.events[0].sport, "golf");
    assert.equal(golf.events[0].home, null);
    assert.match(golf.events[0].venue, /Líder/);
  } finally {
    globalThis.fetch = originalFetch;
    clearProviderCache();
  }
});
