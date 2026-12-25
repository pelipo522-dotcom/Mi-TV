// Mi-TV 0.11.0 · Tanda 2 (aprobada por Josemi el 25-12-2026), items 3 y 5
// (el item 4 amplía src/features/extras/efemerides.js).
//
// Item 3 · Quiniela y Quinigol: Loterías y Apuestas del Estado (SELAE) no
// publica una API pública documentada para estos juegos; su página oficial
// de resultados se carga en el navegador. Mi TV intenta leer esa misma
// página oficial (https://www.loteriasyapuestas.es/es/resultados, verificada
// el 25-12-2026: trae La Quiniela y el Quinigol con jornada, fecha, partidos,
// marcadores, signos y escrutinio) y solo muestra lo que el parser reconoce
// con la estructura esperada. Si Safari bloquea la lectura entre orígenes
// (CORS) o la página cambia de formato, se declara el fallo y se enlaza la
// página oficial: nunca se rellena un resultado de otra fuente ni se inventa.
//
// Item 5 · Historia y palmarés de Málaga CF y Unicaja: datos curados a mano
// con su fuente enlazada y fecha de consulta, como las efemérides. Sin
// fuente verificada, el dato no entra; las cifras que dependen de la
// temporada en curso se declaran con su fecha y no se actualizan solas.

export const LOTERIAS_RESULTS_URL = "https://www.loteriasyapuestas.es/es/resultados";
export const LOTERIAS_QUINIELA_URL = "https://www.loteriasyapuestas.es/es/resultados/quiniela";

export const QUINIELA_NOTE =
  "Resultados de Loterías y Apuestas del Estado (SELAE), la única fuente oficial. SELAE no ofrece una API pública para la Quiniela y el Quinigol: Mi TV intenta leer su página oficial de resultados y, si tu navegador lo bloquea o cambia el formato, te lo dice y te enlaza la página oficial. Comprueba siempre tu boleto en la fuente oficial; Mi TV no vende ni valida apuestas.";

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

// Extrae la sección de un juego del texto de la página oficial. La página
// lista los juegos en orden; cada sección empieza con el nombre del juego y
// su jornada («La Quiniela - J31ª Jornada 31 ª - domingo - dom - 20/12/2026»)
// y termina donde empieza el siguiente juego conocido.
function gameSection(text, startPattern, endPatterns) {
  const start = text.search(startPattern);
  if (start < 0) return null;
  let end = text.length;
  for (const pattern of endPatterns) {
    const at = text.slice(start + 10).search(pattern);
    if (at >= 0) end = Math.min(end, start + 10 + at);
  }
  return text.slice(start, end);
}

function parseHeader(section) {
  const match = section.match(/Jornada\s+(\d+)\s*ª?\s*-\s*[a-záéíóúñ]+\s*-\s*[a-záéíóúñ]+\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/i);
  if (!match) return { jornada: null, dateLabel: null };
  return {
    jornada: Number(match[1]),
    dateLabel: `${match[2]}/${match[3]}/${match[4]}`
  };
}

function parsePrizes(section) {
  const prizes = [];
  const pattern = /(Pleno al 15|\d+ª\s*\((?:\d+)\s*[Aa]ciertos\))\s+([\d.]+)\s+([\d.,]+\s*€)/g;
  let match;
  while ((match = pattern.exec(section)) !== null) {
    prizes.push({ category: cleanText(match[1]), winners: match[2], prize: cleanText(match[3]) });
  }
  return prizes;
}

/**
 * Parser estricto del texto de la página oficial de resultados de SELAE.
 * Devuelve null si no reconoce AMBOS juegos con su estructura completa
 * (Quiniela: 14 partidos + Pleno al 15; Quinigol: 6 partidos): ante la duda
 * no se muestra nada y la UI enlaza la fuente oficial.
 */
export function parseLoteriasResults(rawText) {
  const text = cleanText(rawText);
  if (!text) return null;
  const quinielaSection = gameSection(text, /La Quiniela\s*-\s*J\d+/, [/Quinigol\s*-\s*J\d+/, /Lototurf\s*-\s*J\d+/]);
  const quinigolSection = gameSection(text, /Quinigol\s*-\s*J\d+/, [/Lototurf\s*-\s*J\d+/, /Quíntuple Plus/]);
  if (!quinielaSection || !quinigolSection) return null;

  const quinielaMatches = [];
  const quinielaPattern = /(?:^|\s)(\d{1,2})\.\s+(.+?)\s+-\s+(.+?)\s+(\d+-\d+)\s+([1X2])(?=\s|$)/g;
  let match;
  while ((match = quinielaPattern.exec(quinielaSection)) !== null) {
    quinielaMatches.push({
      number: Number(match[1]),
      home: cleanText(match[2]),
      away: cleanText(match[3]),
      score: match[4],
      sign: match[5]
    });
  }
  const plenoMatch = quinielaSection.match(/P-15\.\s+(.+?)\s+-\s+(.+?)\s+(\d+-\d+)\s+([0-2M]-[0-2M])/);
  const quiniela = quinielaMatches
    .filter(item => item.number >= 1 && item.number <= 14)
    .sort((a, b) => a.number - b.number);
  if (quiniela.length !== 14 || !plenoMatch) return null;
  if (quiniela.some((item, index) => item.number !== index + 1)) return null;

  const quinigolMatches = [];
  const quinigolPattern = /(?:^|\s)(\d)\.\s+(.+?)\s+-\s+(.+?)\s+(\d+-\d+)\s+([0-2M]-[0-2M])(?=\s|$)/g;
  while ((match = quinigolPattern.exec(quinigolSection)) !== null) {
    quinigolMatches.push({
      number: Number(match[1]),
      home: cleanText(match[2]),
      away: cleanText(match[3]),
      score: match[4],
      sign: match[5]
    });
  }
  const quinigol = quinigolMatches
    .filter(item => item.number >= 1 && item.number <= 6)
    .sort((a, b) => a.number - b.number);
  if (quinigol.length !== 6) return null;
  if (quinigol.some((item, index) => item.number !== index + 1)) return null;

  return {
    quiniela: {
      ...parseHeader(quinielaSection),
      matches: quiniela,
      pleno15: {
        home: cleanText(plenoMatch[1]),
        away: cleanText(plenoMatch[2]),
        score: plenoMatch[3],
        sign: plenoMatch[4]
      },
      column: quiniela.map(item => item.sign).join(" "),
      prizes: parsePrizes(quinielaSection)
    },
    quinigol: {
      ...parseHeader(quinigolSection),
      matches: quinigol,
      column: quinigol.map(item => item.sign).join(" · "),
      prizes: parsePrizes(quinigolSection)
    },
    sourceName: "Loterías y Apuestas del Estado (SELAE)",
    sourceUrl: LOTERIAS_RESULTS_URL
  };
}

// ---------------------------------------------------------------------------
// Item 5 · Historia y palmarés verificados (consulta: 25-12-2026).
// ---------------------------------------------------------------------------

export const CLUB_HISTORY_NOTE =
  "Historia y palmarés curados a mano desde las webs oficiales de cada club (consulta: 25-12-2026). No se actualizan solos: si un club gana un título nuevo, esta lista se revisará con su fuente antes de cambiarla.";

export const CLUB_HISTORY = Object.freeze({
  malaga: Object.freeze({
    clubId: "malaga",
    name: "Málaga CF",
    summary:
      "El Club Atlético Malagueño se fundó el 25 de mayo de 1948 como filial del CD Málaga y adoptó la denominación Málaga Club de Fútbol, S.A.D. el 29 de junio de 1994. Tras el ascenso de junio de 2026 volvió a Primera División ocho años después.",
    facts: Object.freeze([
      "Temporadas en Primera como Málaga CF: 1999-2006 (7 seguidas), 2008-2018 (10) y la actual 2026-27.",
      "El CD Málaga (denominación anterior, desaparecida en 1992) militó 20 temporadas en Primera, 27 en Segunda y 4 en Tercera.",
      "Mejor clasificación liguera: 4.º en 2011/12, que le dio su primera Champions League (cuartos de final en 2012/13).",
      "En la 2002/03 alcanzó los cuartos de final de la Copa de la UEFA, su mejor actuación en esa competición.",
      "Ascensos a Primera: 14 en la historia del fútbol malagueño, 3 con la denominación Málaga CF (1999, 2008 y 2026)."
    ]),
    trophies: Object.freeze([
      Object.freeze({ title: "Copa Intertoto de la UEFA", seasons: Object.freeze(["2002"]) }),
      Object.freeze({ title: "Campeón de Segunda División", seasons: Object.freeze(["1998/99"]) })
    ]),
    sources: Object.freeze([
      Object.freeze({ label: "Málaga CF oficial · 1994-2001: el regreso a la élite", url: "https://www.malagacf.com/1994-2001-el-regreso-a-la-elite" }),
      Object.freeze({ label: "Málaga CF oficial · 1941-1992: Club Deportivo Málaga", url: "https://www.malagacf.com/1941-1992-club-deportivo-malaga" }),
      Object.freeze({ label: "Málaga CF oficial · Temporada 2025-2026 (ascenso)", url: "https://www.malagacf.com/temporada-2025-2026" }),
      Object.freeze({ label: "Málaga CF oficial · 2001-2006: primera participación europea", url: "https://www.malagacf.com/2001-2006-primera-participacion-europea" })
    ])
  }),
  unicaja: Object.freeze({
    clubId: "unicaja",
    name: "Unicaja",
    summary:
      "Nació en 1977 como Sociedad Deportiva Caja de Ronda; tras fusionarse con el CB Maristas en 1992 es el Baloncesto Málaga S.A.D. Volvió a la máxima categoría en la 1987-88 y desde entonces no la ha abandonado.",
    facts: Object.freeze([
      "Primer título: la Copa Korac 2000/01, primer título europeo de un equipo andaluz en cualquier deporte.",
      "Campeón de la Liga ACB 2005/06 (3-0 al TAU Cerámica en la final).",
      "Final Four de la Euroliga en 2007.",
      "Etapa dorada desde 2022/23: dos Copas del Rey, dos Basketball Champions League, una Supercopa y dos Copas Intercontinentales."
    ]),
    trophies: Object.freeze([
      Object.freeze({ title: "Liga ACB", seasons: Object.freeze(["2005/06"]) }),
      Object.freeze({ title: "Copa del Rey", seasons: Object.freeze(["2004/05", "2022/23", "2024/25"]) }),
      Object.freeze({ title: "Supercopa ACB", seasons: Object.freeze(["2024/25"]) }),
      Object.freeze({ title: "Copa Korac", seasons: Object.freeze(["2000/01"]) }),
      Object.freeze({ title: "EuroCup", seasons: Object.freeze(["2016/17"]) }),
      Object.freeze({ title: "Basketball Champions League", seasons: Object.freeze(["2023/24", "2024/25"]) }),
      Object.freeze({ title: "Copa Intercontinental FIBA", seasons: Object.freeze(["2024/25", "2025/26"]) })
    ]),
    sources: Object.freeze([
      Object.freeze({ label: "Unicaja Baloncesto oficial · Historia y títulos", url: "https://www.unicajabaloncesto.com/club" }),
      Object.freeze({ label: "ACB · Unicaja cumple 50 años", url: "https://acb.com/es/liga/noticias/unicaja-baloncesto-cumple-50-anos-146585" })
    ])
  })
});

export function clubHistory(clubId) {
  return CLUB_HISTORY[clubId] || null;
}

export function clubTrophyCount(clubId) {
  const history = clubHistory(clubId);
  if (!history) return 0;
  return history.trophies.reduce((total, trophy) => total + trophy.seasons.length, 0);
}
