/**
 * Directorio de listas M3U públicas y gratuitas.
 * Son catálogos de enlaces de terceros; no alojamos ni retransmitimos señales.
 * La presencia de un canal no garantiza que esté disponible, autorizado en
 * todos los territorios o reproducible en Safari/iOS.
 */
export const iptvPlaylists = [
  {
    id: "tdtchannels-tv",
    name: "España · TDTChannels",
    provider: "TDTChannels",
    region: "España e internacional",
    language: "Principalmente español",
    format: "M3U8",
    url: "https://www.tdtchannels.com/lists/tv.m3u8",
    catalogUrl: "https://www.tdtchannels.com/catalogo/television/",
    description: "Canales de televisión en abierto, con catálogo y comprobación pública del estado de las emisiones.",
    note: "El proyecto enlaza emisiones proporcionadas por sus distribuidores; algunos canales pueden fallar o estar limitados por territorio."
  },
  {
    id: "iptv-org-spain",
    name: "España · País",
    provider: "iptv-org",
    region: "España",
    language: "Varios idiomas",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/countries/es.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Selección comunitaria de canales clasificados por país.",
    note: "Lista colaborativa: disponibilidad, permisos, calidad y estabilidad dependen de cada canal y distribuidor."
  },
  {
    id: "iptv-org-spanish",
    name: "Canales en español · Internacional",
    provider: "iptv-org",
    region: "Internacional",
    language: "Español",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/languages/spa.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Canales etiquetados en español de distintos países.",
    note: "Incluye canales internacionales; no todos son españoles ni todos estarán disponibles desde España."
  },
  {
    id: "iptv-org-malaga",
    name: "Málaga · Canales locales",
    provider: "iptv-org",
    region: "Málaga",
    language: "Varios idiomas",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/subdivisions/es-ma.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Canales clasificados para la provincia de Málaga.",
    note: "La lista puede contener pocos canales o quedar vacía si no hay emisiones públicas catalogadas."
  },
  {
    id: "iptv-org-marbella",
    name: "Marbella · Canales locales",
    provider: "iptv-org",
    region: "Marbella",
    language: "Varios idiomas",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/cities/esmqe.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Selección local asociada a Marbella en el catálogo comunitario.",
    note: "Puede estar vacía o no contener una señal local activa en este momento."
  },
  {
    id: "iptv-org-cadiz",
    name: "Cádiz · Canales locales",
    provider: "iptv-org",
    region: "Cádiz",
    language: "Varios idiomas",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/subdivisions/es-ca.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Canales clasificados para la provincia de Cádiz.",
    note: "La presencia en el índice no garantiza que la emisión siga activa."
  },
  {
    id: "iptv-org-latin-america",
    name: "Latinoamérica · Región",
    provider: "iptv-org",
    region: "América Latina",
    language: "Principalmente español y portugués",
    format: "M3U",
    url: "https://iptv-org.github.io/iptv/regions/latam.m3u",
    catalogUrl: "https://github.com/iptv-org/iptv/blob/master/PLAYLISTS.md",
    description: "Canales agrupados por región latinoamericana.",
    note: "Incluye emisiones de distintos países; pueden existir restricciones geográficas."
  }
];

export function searchIptvPlaylists(query = "") {
  const term = String(query).trim().toLocaleLowerCase("es");
  return iptvPlaylists.filter(item => !term ||
    [item.name, item.provider, item.region, item.language, item.description]
      .join(" ").toLocaleLowerCase("es").includes(term));
}
