/**
 * Directorio de destinos oficiales.
 * El estado official valida al titular del portal, no la emisión concreta.
 * No se incrustan streams ni se garantiza disponibilidad territorial.
 */
export const watchSources = [
  {
    id: "rtve-deportes", name: "RTVE Play · Deportes", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/videos/directo/deportes/",
    status: "official", access: "Gratuito; contenidos sujetos a derechos y territorio",
    description: "Agenda deportiva y acceso a los directos publicados por RTVE.",
    limitation: "Los derechos y la disponibilidad cambian según competición y territorio."
  },
  {
    id: "teledeporte", name: "Teledeporte · Directo", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/teledeporte/directo/",
    status: "official", access: "Gratuito",
    description: "Canal deportivo de RTVE y su programación en directo.",
    limitation: "La programación cambia; no garantiza la emisión de un evento concreto."
  },
  {
    id: "rtve-directos", name: "RTVE Play · Todos los directos", provider: "RTVE",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.rtve.es/play/videos/directo/",
    status: "official", access: "Gratuito; contenidos sujetos a derechos y territorio",
    description: "Listado general de canales y emisiones en directo; permite localizar la señal deportiva cuando esté programada.",
    limitation: "No es un canal exclusivamente deportivo."
  },
  {
    id: "dazn-espana", name: "DAZN España", provider: "DAZN",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.dazn.com/es-ES/home",
    status: "official", access: "Mixto: algunos contenidos seleccionados; la mayoría de competiciones requiere plan de pago",
    description: "Plataforma deportiva con fútbol, baloncesto, motor y otros deportes. FIFA+ trasladó sus contenidos a DAZN; el catálogo FIFA+ existente mantiene contenidos gratuitos según la propia FIFA.",
    limitation: "El acceso depende del plan, derechos, competición y territorio. Mi TV solo abre la plataforma oficial; no incluye ni activa suscripciones."
  },
  {
    id: "fifa-plus-dazn", name: "FIFA+ en DAZN · Gratis", provider: "FIFA / DAZN",
    kind: "video", sports: ["football"],
    country: "Internacional", language: "Multilingüe",
    url: "https://www.dazn.com/es-ES/fifaplus",
    status: "official", access: "Gratuito; puede requerir registro",
    description: "Fútbol internacional en directo seleccionado, archivo histórico y contenidos de FIFA+ disponibles gratuitamente en DAZN.",
    limitation: "No ofrece todos los partidos ni todas las competiciones; la disponibilidad depende del catálogo y territorio."
  },
  {
    id: "movistar-deportes", name: "Movistar Plus+ · Deportes", provider: "Movistar Plus+",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.movistarplus.es/deportes",
    status: "official", access: "Suscripción; consultar planes vigentes",
    description: "Portal deportivo oficial con programación y canales como M+ Vamos, Eurosport 1 y Eurosport 2, además de fútbol, baloncesto, tenis y motor.",
    limitation: "La oferta y los derechos cambian por temporada y plan. Mi TV no incluye ni activa suscripciones."
  },
  {
    id: "eurosport", name: "Eurosport España", provider: "Eurosport",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España", language: "Español",
    url: "https://www.eurosport.es/",
    status: "official", access: "Web con contenidos gratuitos; vídeo en directo sujeto a suscripción y derechos",
    description: "Portal de deportes con noticias, resultados, vídeos y acceso a contenidos de ciclismo, tenis, fútbol, baloncesto, motor y deportes de invierno.",
    limitation: "La disponibilidad de retransmisiones en directo depende del distribuidor, plan y territorio."
  },
  {
    id: "esport3", name: "Esport3 · Directo", provider: "3Cat",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "España · Cataluña", language: "Catalán",
    url: "https://www.3cat.cat/3cat/directes/esport3/",
    status: "official", access: "Gratuito; sujeto a derechos y territorio",
    description: "Canal deportivo de 3Cat con emisiones y cobertura de fútbol, baloncesto, balonmano, motor, hockey, tenis y otros deportes.",
    limitation: "La emisión concreta depende de la programación y de los derechos."
  },
  {
    id: "canal-sur-tv", name: "Canal Sur · Directo TV", provider: "RTVA",
    kind: "video", sports: ["football","basketball","other"],
    country: "España · Andalucía", language: "Español",
    url: "https://www.canalsur.es/television/directo-television/",
    status: "official", access: "Gratuito",
    description: "Acceso oficial a Canal Sur Televisión, Canal Sur 2 Accesible y Andalucía TV; incluye programación y espacios deportivos andaluces.",
    limitation: "No es un canal exclusivamente deportivo y la disponibilidad de partidos depende de derechos."
  },
  {
    id: "red-bull-tv", name: "Red Bull TV", provider: "Red Bull",
    kind: "video", sports: ["cycling","other"],
    country: "Internacional", language: "Multilingüe",
    url: "https://www.redbull.tv/en_US",
    status: "official", access: "Gratuito; disponibilidad según evento y territorio",
    description: "Plataforma oficial con streaming 24/7, eventos seleccionados, deportes de acción, ciclismo, motor y Premier Padel.",
    limitation: "No ofrece todas las competiciones ni todos los eventos en directo."
  },
  {
    id: "nba-league-pass", name: "NBA League Pass", provider: "NBA",
    kind: "video", sports: ["basketball"],
    country: "Internacional", language: "Multilingüe",
    url: "https://www.nba.com/league-pass-purchase",
    status: "official", access: "Suscripción",
    description: "Servicio oficial de la NBA para ver partidos en directo y bajo demanda.",
    limitation: "Servicio de pago; pueden aplicarse restricciones territoriales y bloqueos por mercado."
  },
  {
    id: "uefa-tv", name: "UEFA.tv", provider: "UEFA",
    kind: "video", sports: ["football"],
    country: "Internacional", language: "Multilingüe",
    url: "https://www.uefa.tv/",
    status: "official", access: "Registro gratuito; acceso sujeto al contenido",
    description: "Plataforma oficial con resúmenes, archivo, programas y determinados directos de fútbol juvenil, femenino y fútbol sala, además de sorteos.",
    limitation: "Los partidos principales de las competiciones UEFA normalmente no se emiten aquí en directo. Algunos contenidos tienen restricciones territoriales."
  },
  {
    id: "olympics-channel", name: "Olympics · Vídeos y eventos", provider: "Comité Olímpico Internacional",
    kind: "video", sports: ["football","basketball","tennis","cycling","other"],
    country: "Internacional", language: "Español y otros idiomas",
    url: "https://olympics.com/es/",
    status: "official", access: "Contenidos digitales; condiciones según evento",
    description: "Portal olímpico oficial con vídeos, reportajes, series y cobertura de eventos deportivos seleccionados.",
    limitation: "No es un canal permanente con todos los deportes en directo; consulta la agenda y los derechos de cada evento."
  }
];

export function searchWatchSources({ query = "", sport = "all", kind = "all" } = {}) {
  const term = String(query).trim().toLocaleLowerCase("es");
  return watchSources.filter(source => {
    const matchesText = !term || [source.name, source.provider, source.description, source.country, source.sports.join(" "), source.access]
      .join(" ").toLocaleLowerCase("es").includes(term);
    const matchesSport = sport === "all" || source.sports.includes(sport);
    const matchesKind = kind === "all" || source.kind === kind;
    return matchesText && matchesSport && matchesKind;
  });
}


/**
 * Emisoras españolas con páginas oficiales de escucha o programación.
 * Se enlaza la página del medio; no se extraen streams ni se garantiza
 * que haya narración de un encuentro concreto en ese momento.
 */
export const radioSources = [
  {
    id: "rne-audio", name: "RNE Audio · Tablero Deportivo", provider: "RTVE",
    scope: "Nacional", language: "Español",
    url: "https://www.rtve.es/play/radio/",
    sportsProgramUrl: "https://www.rtve.es/play/audios/tablero-deportivo/",
    sportsProgramLabel: "Abrir Tablero Deportivo",
    description: "Radio Nacional y sus emisoras en directo; incluye Tablero Deportivo, con fútbol, baloncesto, tenis, motor y otros deportes.",
    limitation: "La narración en directo depende de la parrilla; la página del programa también ofrece audios publicados a la carta."
  },
  {
    id: "canal-sur-radio", name: "Canal Sur Radio · La Gran Jugada", provider: "RTVA",
    scope: "Andalucía", language: "Español",
    url: "https://www.canalsur.es/radio/directo-radio/",
    description: "Radio pública andaluza. La Gran Jugada ofrece seguimiento del deporte andaluz y retransmisiones en su programación.",
    limitation: "El programa y los partidos narrados dependen del horario y de los derechos."
  },
  {
    id: "cadena-ser", name: "Cadena SER · Emisoras", provider: "PRISA",
    scope: "Nacional, autonómico y local", language: "Español",
    url: "https://cadenaser.com/ser/emisoras/",
    description: "Directorio oficial para elegir emisoras por comunidad autónoma y acceder a su programación local y deportiva.",
    limitation: "El contenido deportivo y las narraciones varían entre emisoras y franjas horarias."
  },
  {
    id: "onda-cero-marbella", name: "Onda Cero Marbella · Onda Deportiva", provider: "Atresmedia",
    scope: "Local · Marbella", language: "Español",
    url: "https://www.ondacero.es/emisoras/andalucia/marbella/",
    description: "Emisora local con directos, audios y espacios de actualidad deportiva de Marbella.",
    limitation: "No es una señal de narración continua de todos los partidos."
  },
  {
    id: "onda-cero-directo", name: "Onda Cero · Mi Radio", provider: "Atresmedia",
    scope: "Nacional y local", language: "Español",
    url: "https://www.ondacero.es/miradio/",
    description: "Acceso oficial a la escucha en directo, emisoras y programas como Radioestadio.",
    limitation: "La retransmisión deportiva depende de la programación y los derechos."
  },
  {
    id: "cope-tiempo-juego", name: "COPE · Tiempo de Juego", provider: "COPE",
    scope: "Nacional", language: "Español",
    url: "https://www.cope.es/programas/tiempo-de-juego",
    description: "Página oficial del programa deportivo Tiempo de Juego, con emisiones, información y contenidos del equipo de COPE.",
    limitation: "La escucha en directo y la narración de cada encuentro dependen de la programación y de los derechos."
  },
  {
    id: "rac1", name: "RAC1 · Directe", provider: "Grup Godó",
    scope: "Cataluña", language: "Catalán",
    url: "https://www.rac1.cat/directe",
    description: "Emisión oficial en directo de RAC1; incluye programación deportiva y espacios de retransmisión.",
    limitation: "Los partidos y programas disponibles dependen de la parrilla y de los derechos."
  },
  {
    id: "catalunya-radio", name: "Catalunya Ràdio · Directe", provider: "3Cat",
    scope: "Cataluña", language: "Catalán",
    url: "https://www.3cat.cat/3cat/directes/catalunya-radio/",
    description: "Emisión oficial de Catalunya Ràdio; incluye programas deportivos como Tot gira y LaTdT.",
    limitation: "La disponibilidad de partidos por internet puede variar por derechos y territorio."
  },
  {
    id: "radio-galega", name: "Radio Galega · Galicia en Goles", provider: "CRTVG",
    scope: "Galicia", language: "Gallego",
    url: "https://agalegaaudio.gal/",
    description: "Portal oficial de audio de la radio pública gallega. Su programación deportiva incluye Galicia en Goles y A Penaltis.",
    limitation: "Las retransmisiones dependen de la programación y de los derechos de cada competición."
  },
  {
    id: "radio-euskadi", name: "Radio Euskadi · En directo", provider: "EITB",
    scope: "País Vasco", language: "Español",
    url: "https://www.eitb.eus/es/radio/radio-euskadi/",
    description: "Emisión oficial de Radio Euskadi; EITB ofrece programación deportiva y especiales de sus emisoras.",
    limitation: "Algunos contenidos pueden tener restricciones territoriales y la narración depende de la parrilla."
  },
  {
    id: "aragon-radio", name: "Aragón Radio · Directo", provider: "CARTV",
    scope: "Aragón", language: "Español",
    url: "https://www.cartv.es/aragonradio",
    description: "Radio pública aragonesa con emisión en directo y cobertura de actualidad deportiva regional.",
    limitation: "No garantiza narración continua de partidos; depende de la programación."
  },
  {
    id: "radio-marca", name: "Radio MARCA · La radio del deporte", provider: "Unidad Editorial",
    scope: "Nacional", language: "Español",
    url: "https://www.marca.com/radio.html",
    description: "Cadena especializada en deporte, con programas y retransmisiones como Marcador para fútbol, baloncesto, motor y tenis.",
    limitation: "El acceso a la emisión y la cobertura de cada partido dependen de la programación y de los derechos."
  }
];

export function searchRadioSources(query = "") {
  const term = String(query).trim().toLocaleLowerCase("es");
  return radioSources.filter(source => !term ||
    [source.name,source.provider,source.scope,source.language,source.description]
      .join(" ").toLocaleLowerCase("es").includes(term))
    .map(source => ({
      ...source,
      playbackType: "official-portal",
      directStreamUrl: null
    }));
}
