// Mi-TV 0.11.0 · Tanda 2 (items 3, 4, 5). Datos ficticios: la estructura
// imita la página oficial de resultados de SELAE verificada el 25-12-2026,
// pero equipos, jornada y premios son inventados para el test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  LOTERIAS_RESULTS_URL, LOTERIAS_QUINIELA_URL, QUINIELA_NOTE,
  parseLoteriasResults, CLUB_HISTORY, clubHistory, clubTrophyCount
} from "../src/features/extras/tanda2-2026-model.js";
import {
  EFEMERIDES, efemeridesForDay, upcomingEfemerides, anniversaryYears, anniversaryLabel
} from "../src/features/extras/efemerides.js";

const QUINIELA_ROWS = Array.from({ length: 14 }, (_, i) =>
  `${i + 1}. Local${i + 1} (M) - Visitante${i + 1} (M) ${i % 3}-${i % 2} ${["1", "X", "2"][i % 3]}`).join(" ");
const QUINIGOL_ROWS = Array.from({ length: 6 }, (_, i) =>
  `${i + 1}. Casa${i + 1} - Fuera${i + 1} ${i % 4}-${i % 3} ${["M-0", "0-2", "1-M", "1-1", "2-0", "0-M"][i]}`).join(" ");
const OFFICIAL_TEXT = `La Quiniela La Quiniela - J99ª Jornada 99 ª - domingo - dom - 01/02/2026 + Info ${QUINIELA_ROWS} P-15. PlenoLocal (M) - PlenoVisitante (M) 2-1 2-1 Categorías Acertantes Premios Pleno al 15 3 1.234,56 € 1ª (14 Aciertos) 10 100,00 € Quinigol Quinigol - J88ª Jornada 88 ª - domingo - dom - 01/02/2026 + Info ${QUINIGOL_ROWS} Categorías Acertantes Premios 1ª (6 Aciertos) 0 0,00 € 2ª (5 Aciertos) 7 50,25 € Lototurf Lototurf - J1ª`;

test("item 3: parser oficial reconoce Quiniela (14 + Pleno) y Quinigol (6)", () => {
  const parsed = parseLoteriasResults(OFFICIAL_TEXT);
  assert.ok(parsed);
  assert.equal(parsed.quiniela.jornada, 99);
  assert.equal(parsed.quiniela.dateLabel, "01/02/2026");
  assert.equal(parsed.quiniela.matches.length, 14);
  assert.equal(parsed.quiniela.matches[0].home, "Local1 (M)");
  assert.equal(parsed.quiniela.column.split(" ").length, 14);
  assert.deepEqual(parsed.quiniela.pleno15, { home: "PlenoLocal (M)", away: "PlenoVisitante (M)", score: "2-1", sign: "2-1" });
  assert.equal(parsed.quiniela.prizes[0].category, "Pleno al 15");
  assert.equal(parsed.quinigol.jornada, 88);
  assert.equal(parsed.quinigol.matches.length, 6);
  assert.equal(parsed.quinigol.matches[0].sign, "M-0");
  assert.equal(parsed.sourceUrl, LOTERIAS_RESULTS_URL);
});

test("item 3: estructura incompleta o desconocida devuelve null (no se inventa)", () => {
  assert.equal(parseLoteriasResults(""), null);
  assert.equal(parseLoteriasResults("La Quiniela sin jornada ni partidos"), null);
  // Falta el Pleno al 15
  assert.equal(parseLoteriasResults(OFFICIAL_TEXT.replace(/P-15\..*?2-1 2-1/, "")), null);
  // Solo 5 partidos de Quinigol
  assert.equal(parseLoteriasResults(OFFICIAL_TEXT.replace(/6\. Casa6.*?0-M/, "")), null);
  // Solo 13 partidos de Quiniela
  assert.equal(parseLoteriasResults(OFFICIAL_TEXT.replace(/14\. Local14.*?2 /, "")), null);
});

test("item 3: enlaces oficiales SELAE y nota de límites sin API", () => {
  assert.equal(LOTERIAS_RESULTS_URL, "https://www.loteriasyapuestas.es/es/resultados");
  assert.equal(LOTERIAS_QUINIELA_URL, "https://www.loteriasyapuestas.es/es/resultados/quiniela");
  assert.match(QUINIELA_NOTE, /no ofrece una API pública/);
  assert.match(QUINIELA_NOTE, /no vende ni valida apuestas/);
});

test("item 4: efemérides ampliadas, todas con fuente https y fecha válida", () => {
  assert.ok(EFEMERIDES.length >= 41, `hay ${EFEMERIDES.length}`);
  for (const entry of EFEMERIDES) {
    assert.match(entry.monthDay, /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, entry.title);
    assert.ok(Number.isInteger(entry.year) && entry.year > 1800, entry.title);
    assert.match(entry.sourceUrl, /^https:\/\//, entry.title);
    assert.ok(entry.sourceName && entry.title && entry.text, entry.title);
  }
  // Nuevas de Málaga/Unicaja verificadas el 25-12-2026
  assert.ok(efemeridesForDay(new Date(2026, 5, 20)).some(e => e.year === 2026 && /Primera/.test(e.title)));
  assert.ok(efemeridesForDay(new Date(2026, 3, 18)).some(e => e.year === 2001 && /Korac/.test(e.title)));
  assert.ok(efemeridesForDay(new Date(2026, 7, 27)).some(e => e.year === 2002 && /Intertoto/.test(e.title)));
});

test("item 4: aniversarios calculados y próximas efemérides en orden", () => {
  const ascenso = EFEMERIDES.find(e => e.monthDay === "06-20" && e.year === 2026);
  assert.equal(anniversaryYears(ascenso, new Date(2027, 5, 20)), 1);
  assert.equal(anniversaryLabel(ascenso, new Date(2027, 5, 20)), "Hace 1 año");
  assert.equal(anniversaryYears(ascenso, new Date(2026, 5, 20)), null);
  const korac = EFEMERIDES.find(e => e.monthDay === "04-18");
  assert.equal(anniversaryLabel(korac, new Date(2026, 3, 18)), "Hace 25 años");
  const upcoming = upcomingEfemerides(new Date(2026, 11, 25), 3);
  assert.equal(upcoming.length, 3);
  assert.ok(upcoming[0].daysUntil < upcoming[1].daysUntil);
  assert.ok(upcoming.every(item => item.daysUntil > 0));
  assert.deepEqual(upcomingEfemerides(new Date("no-es-fecha")), []);
});

test("item 5: palmarés verificado Málaga CF y Unicaja con fuentes oficiales", () => {
  assert.equal(clubTrophyCount("malaga"), 2);
  assert.equal(clubTrophyCount("unicaja"), 11);
  assert.equal(clubHistory("otro"), null);
  for (const history of Object.values(CLUB_HISTORY)) {
    assert.ok(history.summary.length > 40);
    assert.ok(history.facts.length >= 4);
    assert.ok(history.sources.length >= 2);
    for (const source of history.sources) assert.match(source.url, /^https:\/\//);
    for (const trophy of history.trophies) assert.ok(trophy.seasons.length >= 1);
  }
  const malagaTitles = CLUB_HISTORY.malaga.trophies.map(t => t.title).join(" ");
  assert.match(malagaTitles, /Intertoto/);
  assert.match(malagaTitles, /Segunda División/);
  const unicajaTitles = CLUB_HISTORY.unicaja.trophies.map(t => `${t.title} ${t.seasons.join(",")}`).join(" ");
  assert.match(unicajaTitles, /Liga ACB 2005\/06/);
  assert.match(unicajaTitles, /Copa del Rey 2004\/05,2022\/23,2024\/25/);
  assert.match(unicajaTitles, /Basketball Champions League 2023\/24,2024\/25/);
});

test("UI 0.12.0: versión, SW v17, CSP SELAE y cableado de la tanda 2", async () => {
  const [main, sw, pkg, index] = await Promise.all([
    readFile(new URL("../src/main.js", import.meta.url), "utf8"),
    readFile(new URL("../public/sw.js", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../index.html", import.meta.url), "utf8")
  ]);
  assert.equal(JSON.parse(pkg).version, "0.12.0");
  assert.match(main, /const APP_VERSION = "0\.12\.0"/);
  assert.match(main, /section-note">0\.12\.0</);
  assert.match(sw, /mi-tv-shell-v17/);
  assert.match(index, /connect-src[^"]*https:\/\/www\.loteriasyapuestas\.es/);
  assert.match(main, /quinielaBlockMarkup\(\)/);
  assert.match(main, /data-quiniela-load/);
  assert.match(main, /loadQuinielaResults/);
  assert.match(main, /clubHistoryMarkup\(club\.id\)/);
  assert.match(main, /Próximos aniversarios/);
  assert.match(main, /anniversaryLabel/);
  // El robot de noticias no se toca en esta tanda
  assert.doesNotMatch(main, /fetch-news/);
});
