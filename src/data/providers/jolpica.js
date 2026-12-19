import { normalizeEvent } from "../../domain/sports.js";
import { fetchJsonCached } from "./http-cache.js";

// Jolpica (sucesor de Ergast): calendario oficial de F1 con sesiones.
// CORS abierto verificado el 2026-12-19 desde el origen de GitHub Pages
// (access-control-allow-origin: *). Sin clave. "current" puede seguir
// devolviendo la temporada terminada hasta que se publique la siguiente;
// se tolera y se declara, nunca se inventa un calendario.
const BASE = "https://api.jolpi.ca/ergast/f1";

const SESSIONS = [
  ["FirstPractice", "Entrenamientos libres 1"],
  ["SecondPractice", "Entrenamientos libres 2"],
  ["ThirdPractice", "Entrenamientos libres 3"],
  ["SprintQualifying", "Clasificación sprint"],
  ["Sprint", "Carrera sprint"],
  ["Qualifying", "Clasificación"]
];

function sessionTime(session) {
  if (!session?.date) return null;
  const iso = session.time ? `${session.date}T${session.time}` : `${session.date}T00:00:00Z`;
  return Number.isNaN(Date.parse(iso)) ? null : new Date(iso).toISOString();
}

export function mapJolpicaRaces(races, { fromMs = -Infinity, toMs = Infinity } = {}) {
  const events = [];
  for (const race of Array.isArray(races) ? races : []) {
    const venue = [race?.Circuit?.circuitName, race?.Circuit?.Location?.locality]
      .filter(Boolean).join(", ") || null;
    const country = race?.Circuit?.Location?.country || null;
    const push = (suffix, label, session) => {
      const startTime = sessionTime(session);
      const ms = startTime ? Date.parse(startTime) : NaN;
      if (!Number.isFinite(ms) || ms < fromMs || ms > toMs) return;
      events.push(normalizeEvent({
        id: `jolpica-${race.season}-${race.round}-${suffix}`,
        sport: "formula1",
        competition: "Fórmula 1",
        country,
        title: `${race.raceName} · ${label}`,
        home: null,
        away: null,
        startTime,
        eventDate: session.date,
        status: ms < Date.now() ? "finished" : "scheduled",
        score: null,
        venue,
        round: race.round ? `Ronda ${race.round}` : null,
        sourceUrl: race.url || null
      }, "jolpica"));
    };
    for (const [key, label] of SESSIONS) {
      if (race?.[key]) push(key, label, race[key]);
    }
    push("race", "Carrera", { date: race?.date, time: race?.time });
  }
  return events;
}

export const jolpicaProvider = {
  id: "jolpica",
  capabilities: ["formula1", "fixtures"],
  async getEvents({ from, to, sport = "all", signal } = {}) {
    if (sport !== "all" && sport !== "formula1") {
      return {
        events: [], checkedAt: new Date().toISOString(),
        coverage: { requested: 0, responded: 0, failed: [], complete: true },
        attribution: { name: "Jolpica (F1)", url: "https://api.jolpi.ca/", limitation: "Jolpica solo cubre Fórmula 1." }
      };
    }
    const fromMs = from ? Date.parse(from) - 36 * 3600_000 : -Infinity;
    const toMs = to ? Date.parse(to) + 36 * 3600_000 : Infinity;
    const years = new Set();
    if (Number.isFinite(fromMs)) years.add(new Date(fromMs).getUTCFullYear());
    if (Number.isFinite(toMs)) years.add(new Date(toMs).getUTCFullYear());
    if (!years.size) years.add(new Date().getUTCFullYear());
    const jobs = [...years].map(year => ({ year, url: `${BASE}/${year}.json?limit=100` }));
    const results = await Promise.all(jobs.map(async job => {
      try {
        const data = await fetchJsonCached(job.url, { signal }, 21_600_000);
        const races = data?.MRData?.RaceTable?.Races;
        return { ...job, races: Array.isArray(races) ? races : [], failed: false };
      } catch {
        return { ...job, races: [], failed: true };
      }
    }));
    const failed = results.filter(result => result.failed);
    if (failed.length === jobs.length) {
      throw new Error("No se pudo consultar el calendario de F1 de Jolpica.");
    }
    const events = results.flatMap(result => mapJolpicaRaces(result.races, { fromMs, toMs }));
    const emptySeasons = results.filter(result => !result.failed && result.races.length === 0)
      .map(result => result.year);
    const notes = ["Calendario F1 con sesiones (libres, clasificación, sprint y carrera)."];
    if (emptySeasons.length) {
      notes.push(`Jolpica aún no ha publicado el calendario ${emptySeasons.join(", ")}; no se muestran carreras inventadas.`);
    }
    if (failed.length) notes.push(`No respondió el calendario ${failed.map(result => result.year).join(", ")}; cobertura parcial.`);
    return {
      events,
      checkedAt: new Date().toISOString(),
      coverage: {
        requested: jobs.length,
        responded: jobs.length - failed.length,
        failed: failed.map(result => `F1 ${result.year}`),
        complete: failed.length === 0
      },
      attribution: {
        name: "Jolpica (F1)",
        url: "https://api.jolpi.ca/",
        limitation: notes.join(" ")
      }
    };
  }
};
