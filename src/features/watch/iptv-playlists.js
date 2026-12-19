/**
 * Lista M3U de canales en abierto mantenida por TDTChannels.
 *
 * Mi TV solo incluye esta lista porque el proyecto enlaza emisiones de
 * distribuidores y publica su catálogo/estado. No se incluyen índices
 * comunitarios generales: la presencia de un canal en un índice no basta
 * para afirmar que su emisión esté autorizada en España.
 */
export const iptvPlaylists = [
  {
    id: "tdtchannels-tv",
    name: "España · TDTChannels",
    provider: "TDTChannels",
    region: "España",
    language: "Principalmente español",
    format: "M3U8",
    url: "https://www.tdtchannels.com/lists/tv.m3u8",
    catalogUrl: "https://www.tdtchannels.com/catalogo/television/",
    description: "Canales de televisión en abierto, con catálogo y comprobación pública del estado de las emisiones.",
    note: "Algunos canales pueden fallar o estar limitados por territorio. Mi TV no garantiza que una emisión concreta esté activa."
  }
];

export function searchIptvPlaylists(query = "") {
  const term = String(query).trim().toLocaleLowerCase("es");
  if (!term) return [...iptvPlaylists];
  return iptvPlaylists.filter(playlist =>
    [playlist.name, playlist.provider, playlist.region, playlist.language, playlist.description]
      .join(" ")
      .toLocaleLowerCase("es")
      .includes(term)
  );
}
