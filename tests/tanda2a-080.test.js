import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  espnTeamIdentity, parseEspnTeamSchedule, calendarWindow,
  fetchTeamSeasonCalendar, parseEspnSummaryStats, fetchLiveMatchStats,
  provisionalStandings, NEW_COMPETITIONS_NOTE
} from "../src/features/extras/tanda2a-model.js";

const ev = (over = {}) => ({
  providerId: "espn", id: "1", leagueCode: "esp.2", sport: "football",
  competition: "LaLiga Hypermotion", status: "scheduled",
  home: { id: "10", name: "Málaga CF" }, away: { id: "11", name: "Cádiz" },
  score: null, ...over
});

test("identidad ESPN del favorito desde la ventana cargada", () => {
  const id = espnTeamIdentity([ev()], "Malaga CF");
  assert.equal(id.teamId, "10");
  assert.equal(id.leagueCode, "esp.2");
  assert.equal(espnTeamIdentity([ev({ providerId: "thesportsdb" })], "Málaga CF"), null);
  assert.equal(espnTeamIdentity([], "Málaga CF"), null);
});

test("parseo calendario ESPN: solo datos de la fuente", () => {
  const json = { events: [
    { id: 5, date: "2026-09-01T19:00Z", status: { type: { state: "post", completed: true } },
      competitions: [{ venue: { fullName: "La Rosaleda" }, competitors: [
        { homeAway: "home", team: { displayName: "Málaga CF" }, score: { value: 2 } },
        { homeAway: "away", team: { displayName: "Cádiz" }, score: { value: 1 } } ] }] },
    { id: 6, date: "2027-05-01T19:00Z", status: { type: { state: "pre" } },
      competitions: [{ competitors: [
        { homeAway: "home", team: { displayName: "Cádiz" } },
        { homeAway: "away", team: { displayName: "Málaga CF" } } ] }] }
  ]};
  const list = parseEspnTeamSchedule(json, { competition: "LaLiga Hypermotion" });
  assert.equal(list.length, 2);
  assert.equal(list[0].homeScore, 2);
  assert.equal(list[1].homeScore, null);
  const win = calendarWindow(list);
  assert.equal(win.looksComplete, true);
  assert.match(win.note, /Calendario de temporada/);
  const short = calendarWindow(list.slice(0, 1));
  assert.equal(short.looksComplete, false);
  assert.match(short.note, /no consta temporada completa/);
});

test("calendario temporada: fusiona jugados+próximos y declara fallos", async () => {
  const mk = events => ({ ok: true, json: async () => ({ events }) });
  const played = [{ id: 5, date: "2026-09-01T19:00Z", status: { type: { state: "post" } },
    competitions: [{ competitors: [{ homeAway: "home", team: { displayName: "Málaga CF" }, score: 2 }, { homeAway: "away", team: { displayName: "Cádiz" }, score: 1 }] }] }];
  const ok = await fetchTeamSeasonCalendar([ev()], "Málaga CF", { fetchImpl: async url => mk(url.includes("fixture") ? [] : played) });
  assert.equal(ok.status, "ok");
  assert.equal(ok.events.length, 1);
  const fail = await fetchTeamSeasonCalendar([ev()], "Málaga CF", { fetchImpl: async () => { throw new Error("red"); } });
  assert.equal(fail.status, "error");
  assert.match(fail.message, /no se muestra ningún calendario inventado/);
  const noId = await fetchTeamSeasonCalendar([], "Unicaja", { fetchImpl: async () => mk([]) });
  assert.equal(noId.status, "no-data");
  assert.match(noId.message, /no se inventa una temporada completa/);
});

test("estadísticas summary ESPN alineadas y traducidas", () => {
  const rows = parseEspnSummaryStats({ boxscore: { teams: [
    { statistics: [{ name: "possessionPct", label: "Possession", displayValue: "55" }, { name: "totalShots", displayValue: "9" }] },
    { statistics: [{ name: "possessionPct", displayValue: "45" }, { name: "totalShots", displayValue: "4" }] }
  ]}});
  assert.deepEqual(rows.map(r => [r.label, r.home, r.away]), [["Posesión %", "55", "45"], ["Tiros", "9", "4"]]);
  assert.deepEqual(parseEspnSummaryStats({}), []);
});

test("estadísticas en directo: sin ESPN se declara, error visible", async () => {
  const noEspn = await fetchLiveMatchStats(ev({ providerId: "thesportsdb" }), { fetchImpl: async () => { throw new Error("no debe llamar"); } });
  assert.equal(noEspn.status, "no-data");
  assert.match(noEspn.message, /no publica estadísticas en vivo/);
  const err = await fetchLiveMatchStats(ev(), { fetchImpl: async () => ({ ok: false, status: 500 }) });
  assert.equal(err.status, "error");
  const empty = await fetchLiveMatchStats(ev(), { fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
  assert.equal(empty.status, "no-data");
  assert.match(empty.message, /No se inventan/);
});

test("provisional calculada: suma en vivo, reordena y declara", () => {
  const rows = [
    { position: 1, team: { name: "A" }, played: 10, won: 6, drawn: 2, lost: 2, gf: 15, ga: 8, gd: 7, points: 20 },
    { position: 2, team: { name: "B" }, played: 10, won: 6, drawn: 1, lost: 3, gf: 14, ga: 9, gd: 5, points: 19 },
    { position: 3, team: { name: "C" }, played: 10, won: 1, drawn: 1, lost: 8, gf: 5, ga: 20, gd: -15, points: 4 }
  ];
  const live = [{ status: "live", home: { name: "B" }, away: { name: "C" }, score: { home: 2, away: 0 } },
                { status: "finished", home: { name: "A" }, away: { name: "C" }, score: { home: 5, away: 0 } }];
  const prov = provisionalStandings(rows, live);
  assert.equal(prov.applied, 1);
  assert.equal(prov.rows[0].name, "B");
  assert.equal(prov.rows[0].points, 22);
  assert.equal(prov.rows[0].live, true);
  assert.match(prov.note, /PROVISIONAL calculada/);
  assert.match(prov.note, /dos veces/);
  assert.equal(provisionalStandings(rows, []).applied, 0);
});

test("nota de nuevas competiciones declara límites", () => {
  assert.match(NEW_COMPETITIONS_NOTE, /Segunda Federación/);
  assert.match(NEW_COMPETITIONS_NOTE, /ASOBAL/);
  assert.match(NEW_COMPETITIONS_NOTE, /UFC/);
  assert.match(NEW_COMPETITIONS_NOTE, /no se inventan/);
});

test("UI 0.8.0: versión, SW v11 y cableado presente", async () => {
  const [main, pkg, sw, espn, tsdb] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../src/data/providers/espn.js", import.meta.url), "utf8"),
    readFile(new URL("../src/data/providers/thesportsdb.js", import.meta.url), "utf8")
  ]);
  assert.match(JSON.parse(pkg).version, /^0\.(?:[89]|1\d)\./);
  assert.match(sw, /mi-tv-shell-v16/);
  assert.match(main, /section-note">0\.(?:[89]|1\d)\./);
  assert.match(main, /data-season-calendar/);
  assert.match(main, /data-live-stats/);
  assert.match(main, /Clasificación provisional \(calculada, en vivo\)/);
  assert.match(espn, /"mma", "ufc"/);
  assert.match(espn, /usa\.nwsl/);
  assert.match(espn, /"lpga"/);
  assert.match(tsdb, /id: 4534/);
  assert.match(tsdb, /id: 5087/);
  assert.match(tsdb, /id: 5092/);
});
