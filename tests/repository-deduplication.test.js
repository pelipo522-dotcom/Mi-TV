import test from "node:test";
import assert from "node:assert/strict";
import { SportsRepository } from "../src/data/repositories/sports-repository.js";

function repositoryWith(events) {
  return new SportsRepository({
    async getEvents() {
      return { events, providers: [], warnings: [], checkedAt: "2026-12-19T00:00:00.000Z" };
    }
  });
}

test("fusiona el mismo partido de ESPN y TheSportsDB sin perder datos", async () => {
  const result = await repositoryWith([
    {
      providerId: "espn", id: "e1", sport: "football", competition: "LaLiga",
      country: "España", home: { name: "Málaga CF" }, away: { name: "Real Madrid" },
      startTime: "2026-12-20T13:00:00.000Z", status: "scheduled"
    },
    {
      providerId: "thesportsdb", id: "t1", sport: "football", competition: "Spanish La Liga",
      home: { name: "Malaga" }, away: { name: "Real Madrid CF" },
      startTime: "2026-12-20T13:00:00.000Z", status: "live",
      score: { home: 1, away: 0 }, venue: "La Rosaleda"
    }
  ]).getEvents();

  assert.equal(result.events.length, 1);
  assert.equal(result.duplicatesRemoved, 1);
  assert.deepEqual(result.events[0].providerIds.sort(), ["espn", "thesportsdb"]);
  assert.deepEqual(result.events[0].score, { home: 1, away: 0, period: null });
  assert.equal(result.events[0].venue, "La Rosaleda");
});

test("no fusiona equipos iguales en competiciones distintas", async () => {
  const base = {
    sport: "football", home: { name: "Equipo A" }, away: { name: "Equipo B" },
    startTime: "2026-12-20T13:00:00.000Z", status: "scheduled"
  };
  const result = await repositoryWith([
    { ...base, providerId: "espn", id: "e1", competition: "LaLiga" },
    { ...base, providerId: "thesportsdb", id: "t1", competition: "Copa del Rey" }
  ]).getEvents();
  assert.equal(result.events.length, 2);
  assert.equal(result.duplicatesRemoved, 0);
});

test("no fusiona ida y vuelta con local y visitante invertidos", async () => {
  const result = await repositoryWith([
    {
      providerId: "espn", id: "e1", sport: "football", competition: "UEFA Champions League",
      home: { name: "Equipo A" }, away: { name: "Equipo B" },
      startTime: "2026-12-20T20:00:00.000Z", status: "scheduled"
    },
    {
      providerId: "thesportsdb", id: "t1", sport: "football", competition: "Champions League",
      home: { name: "Equipo B" }, away: { name: "Equipo A" },
      startTime: "2026-12-20T20:00:00.000Z", status: "scheduled"
    }
  ]).getEvents();
  assert.equal(result.events.length, 2);
});

test("sin competición solo fusiona si la hora es muy cercana", async () => {
  const make = (providerId, id, competition, startTime) => ({
    providerId, id, sport: "football", competition,
    home: { name: "Atlético Madrid" }, away: { name: "Sevilla FC" },
    startTime, status: "scheduled"
  });
  const close = await repositoryWith([
    make("espn", "e1", "LaLiga", "2026-12-20T20:00:00.000Z"),
    make("thesportsdb", "t1", null, "2026-12-20T21:00:00.000Z")
  ]).getEvents();
  assert.equal(close.events.length, 1);

  const far = await repositoryWith([
    make("espn", "e1", "LaLiga", "2026-12-20T12:00:00.000Z"),
    make("thesportsdb", "t1", null, "2026-12-20T20:00:00.000Z")
  ]).getEvents();
  assert.equal(far.events.length, 2);
});
