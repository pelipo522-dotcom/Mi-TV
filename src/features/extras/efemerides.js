// Mi-TV 0.7.0 · Efemérides deportivas del día (mejora 8 de la tanda 1).
// Mi-TV 0.11.0 · Tanda 2 (item 4): aniversarios calculados («hace X años»),
// próximas efemérides y nuevas entradas verificadas de Málaga CF y Unicaja
// (fuentes oficiales consultadas el 25-12-2026).
//
// No existe una fuente diaria gratuita y fiable de efemérides deportivas,
// así que esta es una lista CURADA a mano y declarada como tal en la UI:
// cada entrada es un hecho comprobable con su fuente citada (nombre y URL
// exacta, verificadas por búsqueda web el 2026-12-24). Si un día no tiene
// efeméride curada, la UI lo dice y muestra la próxima de la lista; nunca
// se genera una efeméride automática ni se rellena el hueco.
//
// Para añadir una entrada: hecho verificable + fuente enlazada. Sin
// fuente, no entra.

export const EFEMERIDES_NOTE =
  "Efemérides curadas a mano con su fuente: no hay una fuente diaria fiable y gratuita, así que solo aparecen los días con un hecho verificado en la lista.";

export const EFEMERIDES = Object.freeze([
  {
    monthDay: "01-30", year: 2022,
    title: "Nadal remonta y gana Australia",
    text: "Rafael Nadal ganó el Abierto de Australia remontando dos sets en contra ante Daniil Medvedev y sumó su 21.º título de Grand Slam.",
    sourceName: "DAZN",
    sourceUrl: "https://www.dazn.com/es-es/news/tenis/rafa-nadal-hace-historia-logrando-su-21-grand-slam-gano-a-daniil-medvedev-con-una-epica-remontada-en-la-final-open-de-australia/1rvd83dyhh6l31k4c38kiuz5ru"
  },
  {
    monthDay: "02-10", year: 1929,
    title: "Primera jornada de la Liga española",
    text: "Rodó por primera vez el balón en la Liga española, con diez equipos; el primer gol lo marcó José «Pitus» Prat, del Español, ante el Real Unión (3-2).",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/news-media/news/019a-0f8453cb8f4d-6e4c823a48f4-1000--la-liga-cumple-75-anos/"
  },
  {
    monthDay: "02-16", year: 2025,
    title: "Unicaja, campeón de Copa en Gran Canaria",
    text: "El Unicaja ganó su tercera Copa del Rey al derrotar al Real Madrid por 93-79 en la final de Las Palmas de Gran Canaria, con Kendrick Perry como MVP.",
    sourceName: "ACB",
    sourceUrl: "https://acb.com/es/liga/noticias/la-copa-vuelve-a-enamorarse-de-un-unicaja-de-leyenda-93-79-142189"
  },
  {
    monthDay: "02-19", year: 2023,
    title: "Unicaja, campeón de Copa en Badalona",
    text: "El Unicaja conquistó la Copa del Rey en Badalona ganando la final al Lenovo Tenerife por 83-80, tras eliminar al Barça y al Real Madrid.",
    sourceName: "ACB",
    sourceUrl: "https://acb.com/es/liga/noticias/la-gran-final-de-la-copa-del-rey-badalona-2023-en-directo-137841"
  },
  {
    monthDay: "03-20", year: 2003,
    title: "El Málaga, a un paso de las semifinales de la UEFA",
    text: "El Málaga CF cayó en los penaltis ante el Boavista en los cuartos de final de la Copa de la UEFA, la mejor actuación europea del club.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/uefachampionsleague/news/0206-0e83694f3bfa-5b16511d4a40-1000--el-malaga-busca-la-remontada/"
  },
  {
    monthDay: "04-05", year: 2017,
    title: "Unicaja, campeón de la EuroCup",
    text: "El Unicaja ganó la EuroCup imponiéndose en Valencia por 58-63 en el partido decisivo de la final.",
    sourceName: "ACB",
    sourceUrl: "https://acb.com/es/liga/noticias/2o-titulo-continental-para-el-unicaja-113900"
  },
  {
    monthDay: "05-02", year: 2016,
    title: "El Leicester gana la Premier League",
    text: "El Leicester City se proclamó campeón de la Premier League tras el empate 2-2 entre Chelsea y Tottenham, culminando una de las mayores sorpresas del fútbol inglés.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/news-media/news/022d-0e94368ab3d5-cc1e07e1ca2e-1000--el-leicester-city-campeon-de-la-premier-league/"
  },
  {
    monthDay: "05-13", year: 1950,
    title: "Primer Gran Premio de Fórmula 1",
    text: "Se disputó en Silverstone la primera carrera del Mundial de Fórmula 1; ganó Giuseppe Farina con Alfa Romeo.",
    sourceName: "ESPN",
    sourceUrl: "https://www.espn.cl/deporte-motor/nota/_/id/6936265/la-primera-vez-a-70-anos-del-nacimiento-de-la-formula-1"
  },
  {
    monthDay: "06-05", year: 2022,
    title: "Nadal, 14 veces campeón en París",
    text: "Rafael Nadal ganó su 14.º Roland Garros derrotando a Casper Ruud por 6-3, 6-3 y 6-0, y sumó su 22.º título de Grand Slam.",
    sourceName: "ESPN",
    sourceUrl: "https://www.espn.cl/tenis/nota/_/id/10472909/lo-mejor-de-lo-gran-final-nadal-ruud-en-roland-garros"
  },
  {
    monthDay: "06-21", year: 2006,
    title: "Unicaja, campeón de la Liga ACB",
    text: "El Unicaja ganó su primera Liga ACB cerrando la final en Vitoria ante el TAU Cerámica (72-76) con un 3-0 en la serie.",
    sourceName: "ACB",
    sourceUrl: "https://acb.com/es/liga/noticias/unicaja-campeon-de-liga-tras-una-remontada-epica-27345"
  },
  {
    monthDay: "06-22", year: 2024,
    title: "Ascenso heroico del Málaga CF",
    text: "El Málaga CF ascendió a Segunda División empatando 2-2 en Tarragona ante el Nàstic, con el gol del ascenso de Antoñito Cordero en el minuto 122 de la prórroga.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/noticias/el-malaga-tira-de-heroica-y-asciende-a-segunda-division-2-2"
  },
  {
    monthDay: "06-29", year: 2008,
    title: "España gana la Eurocopa 2008",
    text: "España ganó la Eurocopa en Viena derrotando a Alemania por 1-0, con gol de Fernando Torres en el minuto 33.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/uefaeuro/history/news/0253-0d7c22c9a823-40fb548fad9f-1000--espana-campeona-de-europa/"
  },
  {
    monthDay: "07-01", year: 2012,
    title: "España revalida la Eurocopa en Kiev",
    text: "España ganó la Eurocopa 2012 goleando a Italia por 4-0 en la final de Kiev, con goles de Silva, Jordi Alba, Torres y Mata.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/uefaeuro/history/news/0253-0d7e1f453285-157c8d848c70-1000--espana-se-hace-eterna-en-kiev/"
  },
  {
    monthDay: "07-08", year: 2014,
    title: "Brasil 1-7 Alemania en el Mundial",
    text: "Alemania goleó a Brasil por 1-7 en la semifinal del Mundial 2014 disputada en Belo Horizonte.",
    sourceName: "FIFA",
    sourceUrl: "https://www.fifa.com/es/articles/brasil-germany-2014-goleada"
  },
  {
    monthDay: "07-11", year: 2010,
    title: "España, campeona del mundo",
    text: "España ganó el Mundial de Sudáfrica derrotando a Países Bajos por 1-0 en la final, con el gol de Andrés Iniesta en el minuto 116 de la prórroga.",
    sourceName: "FIFA",
    sourceUrl: "https://www.fifa.com/es/news/articles/sudafrica-2010-copa-mundial-resumen"
  },
  {
    monthDay: "07-14", year: 2024,
    title: "España gana su cuarta Eurocopa",
    text: "España ganó la Eurocopa 2024 en Berlín derrotando a Inglaterra por 2-1, con goles de Nico Williams y Mikel Oyarzabal.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/uefaeuro/history/news/028f-1b5e5d821e8b-458b6f05f83c-1000--cronica-y-video-del-espana-inglaterra-2-1-de-la-final-de-/"
  },
  {
    monthDay: "07-16", year: 2023,
    title: "Alcaraz gana Wimbledon",
    text: "Carlos Alcaraz ganó Wimbledon derrotando a Novak Djokovic en una final a cinco sets.",
    sourceName: "ATP",
    sourceUrl: "https://www.atptour.com/es/news/wimbledon-2023-final-djokovic-alcaraz"
  },
  {
    monthDay: "07-25", year: 1992,
    title: "Inauguración de Barcelona 92",
    text: "Se inauguraron los Juegos Olímpicos de Barcelona 1992, con el encendido del pebetero mediante la flecha lanzada por Antonio Rebollo.",
    sourceName: "TUDN",
    sourceUrl: "https://www.tudn.com/mas-deportes/un-dia-como-hoy-el-espectacular-recuerdo-de-barcelona-92"
  },
  {
    monthDay: "07-30", year: 1930,
    title: "Uruguay, primer campeón del mundo",
    text: "Uruguay ganó el primer Mundial de fútbol derrotando a Argentina por 4-2 en la final de Montevideo.",
    sourceName: "Historical Soccer",
    sourceUrl: "https://historicalsoccer.com/es/copa-mundial/1930"
  },
  {
    monthDay: "08-09", year: 2024,
    title: "Oro olímpico de España en fútbol",
    text: "España ganó la medalla de oro de fútbol en los Juegos de París 2024 derrotando a Francia por 3-5 en la prórroga en el Parque de los Príncipes.",
    sourceName: "Atlético de Madrid (oficial)",
    sourceUrl: "https://www.atleticodemadrid.com/noticias/el-atletico-protagonista-en-el-oro-de-espana-en-los-jjoo-de-paris"
  },
  {
    monthDay: "08-16", year: 2009,
    title: "Bolt baja de 9,60 en los 100 metros",
    text: "Usain Bolt batió el récord mundial de los 100 metros en Berlín con una marca de 9.58 segundos.",
    sourceName: "ESPN",
    sourceUrl: "https://www.espn.cl/otros-deportes/nota/_/id/5958406/"
  },
  {
    monthDay: "08-20", year: 2023,
    title: "España, campeona del Mundial femenino",
    text: "España ganó el Mundial femenino en Sídney derrotando a Inglaterra por 1-0, con gol de Olga Carmona en el minuto 29.",
    sourceName: "FutbolHorarios",
    sourceUrl: "https://futbolhorarios.com/articulos/final-mundial-femenino-2023-espana-inglaterra/"
  },
  {
    monthDay: "09-03", year: 2006,
    title: "España, campeona del mundo de baloncesto",
    text: "España ganó su primer Mundial de baloncesto en Saitama (Japón) derrotando a Grecia por 70-47 en la final, sin Pau Gasol, lesionado en semifinales.",
    sourceName: "FEB",
    sourceUrl: "https://www.feb.es/2016/9/3/baloncesto/espana-campeona-del-mundo-2006/66507.aspx"
  },
  {
    monthDay: "09-15", year: 2019,
    title: "España gana el Mundial de baloncesto 2019",
    text: "España ganó el Mundial de baloncesto en Pekín derrotando a Argentina por 95-75 en la final.",
    sourceName: "FIBA",
    sourceUrl: "https://www.fiba.basketball/es/news/basketballworldcup-2019-news-spain-overpower-argentina-to-reclaim-world-cup-throne"
  },
  {
    monthDay: "09-18", year: 2022,
    title: "España gana el Eurobasket 2022",
    text: "España ganó el Eurobasket en Berlín derrotando a Francia por 88-76 en la final.",
    sourceName: "FEB",
    sourceUrl: "https://www.feb.es/2022/12/29/baloncesto/eurobasket-mas-que-oro/92752.aspx"
  },
  {
    monthDay: "09-25", year: 2005,
    title: "Alonso, primer español campeón de F1",
    text: "Fernando Alonso se proclamó campeón del mundo de Fórmula 1 en Interlagos (Brasil), el primer piloto español en lograrlo, con 24 años.",
    sourceName: "ESPN",
    sourceUrl: "https://www.espn.cl/deporte-motor/f1/nota/_/id/15727141/fernando-alonso-f1-primer-campeonato-pilotos-que-paso-en-el-mundo"
  },
  {
    monthDay: "11-10", year: 2013,
    title: "Márquez, campeón de MotoGP en su debut",
    text: "Marc Márquez ganó el Mundial de MotoGP en Valencia con 20 años, en su primera temporada en la categoría reina.",
    sourceName: "Superdeporte",
    sourceUrl: "https://www.superdeporte.es/motor/2026/11/27/marc-marquez-tres-mejores-momentos-carrera-valencia-protagonista-historia-leyenda-136928090.html"
  },
  {
    monthDay: "11-17", year: 2024,
    title: "Jorge Martín, campeón de MotoGP",
    text: "Jorge Martín ganó el Mundial de MotoGP en Barcelona, el primer campeón de la era moderna con un equipo independiente.",
    sourceName: "MotoGP (oficial)",
    sourceUrl: "https://www.motogp.com/es/news/2024/11/17/jorge-martin-primer-campeon-del-mundo-con-un-equipo-independiente-en-motogp/512519"
  },
  {
    monthDay: "12-18", year: 2022,
    title: "Argentina gana el Mundial de Catar",
    text: "Argentina ganó el Mundial 2022 empatando 3-3 con Francia en la final y venciendo por 4-2 en la tanda de penaltis.",
    sourceName: "UEFA",
    sourceUrl: "https://es.uefa.com/news/0274-14ce5daa40bb-8e6cfd8187cb-1000--mundial-2022-grupos-y-calendario/"
  },
  {
    monthDay: "12-24", year: 1914,
    title: "La Tregua de Navidad",
    text: "En la Primera Guerra Mundial, soldados de ambos bandos pactaron treguas no oficiales en Navidad; algunos jugaron partidos improvisados de fútbol, aunque no consta ningún partido formal con marcador.",
    sourceName: "Imperial War Museums",
    sourceUrl: "https://www.iwm.org.uk/history/first-world-war/christmas-truce"
  },
  {
    monthDay: "02-20", year: 2005,
    title: "Primera Copa del Rey del Unicaja",
    text: "El Unicaja ganó su primera Copa del Rey en Zaragoza derrotando al Real Madrid por 80-76, con Jorge Garbajosa como MVP.",
    sourceName: "ACB",
    sourceUrl: "https://acb.com/es/liga/noticias/unicaja-campeon-de-la-copa-del-rey-80-76-19737"
  },
  {
    monthDay: "04-09", year: 2013,
    title: "El Málaga roza las semifinales de Champions",
    text: "El Málaga CF cayó 3-2 en Dortmund en la vuelta de cuartos de la Champions League tras ir ganando 1-2 en el minuto 90; fue su debut en la competición.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/noticias/el-futbol-ensena-al-malaga-cf-su-cara-mas-cruel-en-dortmund-3-2"
  },
  {
    monthDay: "04-18", year: 2001,
    title: "Unicaja, campeón de la Copa Korac",
    text: "El Unicaja ganó la Copa Korac, su primer título y el primer título europeo de un club andaluz, superando al Hemofarm Vrsac en la final a doble partido (77-47 y 69-71).",
    sourceName: "Unicaja Baloncesto (oficial)",
    sourceUrl: "https://www.unicajabaloncesto.com/noticia/ver/id/309038/titulo/celebramos-los-25-anos-de-la-copa-korac.html"
  },
  {
    monthDay: "04-28", year: 2024,
    title: "Unicaja, campeón de la BCL en Belgrado",
    text: "El Unicaja ganó su primera Basketball Champions League derrotando al Lenovo Tenerife por 80-75 en la final de Belgrado.",
    sourceName: "FIBA",
    sourceUrl: "https://www.fiba.basketball/es/news/23-24-news-paint-it-green-unicaja-win-maiden-bcl-title-in-belgrade"
  },
  {
    monthDay: "05-11", year: 2025,
    title: "Unicaja revalida la BCL en Atenas",
    text: "El Unicaja ganó su segunda Basketball Champions League consecutiva derrotando al Galatasaray por 67-83 en la final de Atenas.",
    sourceName: "Unicaja (oficial)",
    sourceUrl: "https://www.unicajabanco.com/es/sala-de-comunicacion/buscador-noticias/2025/05/unicaja-baloncesto-hace-historia-al-conquistar-su-segunda-basket"
  },
  {
    monthDay: "05-25", year: 1948,
    title: "Fundación del Club Atlético Malagueño",
    text: "Se fundó el Club Atlético Malagueño como filial del CD Málaga; es la entidad que hoy es el Málaga Club de Fútbol.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/1992-1994-club-atletico-malagueno"
  },
  {
    monthDay: "05-30", year: 1999,
    title: "El Málaga asciende a Primera como campeón",
    text: "El Málaga CF certificó el ascenso a Primera División como campeón de Segunda ganando 3-2 al Albacete en La Rosaleda, con Catanha como pichichi de la categoría (26 goles).",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/1994-2001-el-regreso-a-la-elite"
  },
  {
    monthDay: "06-20", year: 2026,
    title: "El Málaga vuelve a Primera División",
    text: "El Málaga CF selló en Almería el ascenso a Primera División en el playoff, ocho años después de su último descenso; fue el decimocuarto ascenso del fútbol malagueño y el tercero como Málaga CF.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/temporada-2025-2026"
  },
  {
    monthDay: "06-29", year: 1994,
    title: "Nace el Málaga Club de Fútbol, S.A.D.",
    text: "El Club Atlético Malagueño adoptó la denominación Málaga Club de Fútbol, S.A.D., la primera sociedad anónima deportiva del fútbol malagueño.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/1994-2001-el-regreso-a-la-elite"
  },
  {
    monthDay: "08-27", year: 2002,
    title: "El Málaga gana la Copa Intertoto",
    text: "El Málaga CF conquistó la Copa Intertoto de la UEFA ante el Villarreal (0-1 en la ida y 1-1 en La Rosaleda), su primer título internacional y el primero europeo de un club andaluz.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/2001-2006-primera-participacion-europea"
  },
  {
    monthDay: "09-14", year: 1941,
    title: "Inauguración oficial de La Rosaleda",
    text: "La presentación del Club Deportivo Málaga y la inauguración oficial del estadio La Rosaleda llegaron de forma conjunta.",
    sourceName: "Málaga CF (oficial)",
    sourceUrl: "https://www.malagacf.com/1941-1992-club-deportivo-malaga"
  },
].map(entry => Object.freeze(entry)));

function monthDayOf(date) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return null;
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${month}-${day}`;
}

// Efemérides curadas de un día concreto (puede haber más de una o ninguna).
export function efemeridesForDay(date = new Date()) {
  const monthDay = monthDayOf(date);
  if (!monthDay) return [];
  return EFEMERIDES.filter(entry => entry.monthDay === monthDay);
}

/**
 * Próxima efeméride curada estrictamente posterior a hoy, con los días que
 * faltan. Sirve para declarar el hueco cuando hoy no hay ninguna: la UI
 * muestra la fecha real de la siguiente en vez de inventar una para hoy.
 */
export function nextEfemeride(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime()) || !EFEMERIDES.length) return null;
  const todayUtc = Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  let best = null;
  for (const entry of EFEMERIDES) {
    const [month, day] = entry.monthDay.split("-").map(Number);
    let candidate = Date.UTC(value.getFullYear(), month - 1, day);
    if (candidate <= todayUtc) candidate = Date.UTC(value.getFullYear() + 1, month - 1, day);
    const daysUntil = Math.round((candidate - todayUtc) / 86_400_000);
    if (!best || daysUntil < best.daysUntil) {
      best = { entry, monthDay: entry.monthDay, daysUntil };
    }
  }
  return best;
}

/**
 * Años que se cumplen de una efeméride en la fecha dada (aniversario).
 * Solo aritmética sobre el año verificado de la entrada; si el aniversario
 * es de este mismo año devuelve 0 y la UI no lo presenta como «hace 0 años».
 */
export function anniversaryYears(entry, date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (!entry || !Number.isInteger(entry.year) || Number.isNaN(value.getTime())) return null;
  const years = value.getFullYear() - entry.year;
  return years > 0 ? years : null;
}

export function anniversaryLabel(entry, date = new Date()) {
  const years = anniversaryYears(entry, date);
  if (!years) return "";
  return years === 1 ? "Hace 1 año" : `Hace ${years} años`;
}

/**
 * Próximas efemérides curadas estrictamente posteriores a hoy, en orden,
 * con los días que faltan. Sin duplicar el mismo día si hay varias entradas:
 * se devuelven todas las de los próximos días hasta el límite pedido.
 */
export function upcomingEfemerides(date = new Date(), limit = 3) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime()) || !EFEMERIDES.length) return [];
  const todayUtc = Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  return EFEMERIDES
    .map(entry => {
      const [month, day] = entry.monthDay.split("-").map(Number);
      let candidate = Date.UTC(value.getFullYear(), month - 1, day);
      if (candidate <= todayUtc) candidate = Date.UTC(value.getFullYear() + 1, month - 1, day);
      return { entry, monthDay: entry.monthDay, daysUntil: Math.round((candidate - todayUtc) / 86_400_000) };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil || a.entry.year - b.entry.year)
    .slice(0, Math.max(0, limit));
}
