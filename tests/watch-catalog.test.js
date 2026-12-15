import test from "node:test";
import assert from "node:assert/strict";
import { watchSources, radioSources, searchWatchSources, searchRadioSources } from "../src/features/watch/source-catalog.js";
import { iptvPlaylists, searchIptvPlaylists } from "../src/features/watch/iptv-playlists.js";
import { parseM3U } from "../src/features/watch/m3u-parser.js";

const unique = items => new Set(items.map(item => item.id)).size === items.length;

test("el catálogo audiovisual contiene destinos oficiales variados", () => {
  assert.ok(watchSources.length >= 10);
  assert.ok(unique(watchSources));
  assert.ok(watchSources.every(source => source.kind === "video"));
  assert.ok(watchSources.every(source => source.status === "official"));
  assert.ok(watchSources.every(source => source.url.startsWith("https://")));
  for (const id of ["dazn-espana", "movistar-deportes", "eurosport", "esport3", "canal-sur-tv", "red-bull-tv", "nba-league-pass"]) {
    assert.ok(watchSources.some(source => source.id === id), `Falta el destino ${id}`);
  }
});

test("el catálogo diferencia explícitamente el acceso gratuito y de suscripción", () => {
  const dazn = watchSources.find(source => source.id === "dazn-espana");
  const movistar = watchSources.find(source => source.id === "movistar-deportes");
  const redBull = watchSources.find(source => source.id === "red-bull-tv");
  assert.match(dazn.access, /Mixto/);
  assert.match(movistar.access, /Suscripción/);
  assert.match(redBull.access, /Gratuito/);
});

test("los filtros del directorio audiovisual siguen funcionando", () => {
  assert.ok(searchWatchSources({ query: "DAZN" }).some(source => source.id === "dazn-espana"));
  assert.ok(searchWatchSources({ sport: "basketball" }).every(source => source.sports.includes("basketball")));
  assert.ok(searchWatchSources({ query: "suscripción" }).length > 0);
});

test("las emisoras siguen siendo páginas oficiales y no streams inventados", () => {
  assert.ok(radioSources.length >= 10);
  assert.ok(unique(radioSources));
  assert.ok(radioSources.every(source => source.url.startsWith("https://")));
  assert.ok(searchRadioSources("").every(source => source.directStreamUrl === null));
});

test("FIFA+ aparece como destino oficial gratuito y Teledeporte apunta al directo", () => {
  const fifa = watchSources.find(source => source.id === "fifa-plus-dazn");
  const teledeporte = watchSources.find(source => source.id === "teledeporte");
  assert.ok(fifa);
  assert.match(fifa.access, /Gratuito/);
  assert.equal(fifa.url, "https://www.dazn.com/es-ES/fifaplus");
  assert.equal(teledeporte.url, "https://www.rtve.es/play/teledeporte/directo/");
});

test("el directorio IPTV contiene listas M3U/M3U8 públicas HTTPS y filtros", () => {
  assert.ok(iptvPlaylists.length >= 6);
  for (const id of ["iptv-org-worldwide","iptv-org-europe","iptv-org-africa","iptv-org-asia","iptv-org-americas","iptv-org-oceania","iptv-org-world-countries","iptv-org-world-languages","iptv-org-world-categories"]) assert.ok(iptvPlaylists.some(item => item.id === id));
  assert.ok(unique(iptvPlaylists));
  assert.ok(iptvPlaylists.every(item => item.url.startsWith("https://")));
  assert.ok(iptvPlaylists.every(item => ["M3U", "M3U8"].includes(item.format)));
  assert.ok(iptvPlaylists.every(item => item.catalogUrl.startsWith("https://")));
  assert.ok(searchIptvPlaylists("Marbella").some(item => item.id === "iptv-org-marbella"));
  assert.ok(searchIptvPlaylists("español").some(item => item.id === "iptv-org-spanish"));
  assert.ok(searchIptvPlaylists("no existe ningún filtro").length === 0);
});

test("el importador M3U conserva solo streams HTTPS y elimina duplicados", () => {
  const result = parseM3U('#EXTM3U\n#EXTINF:-1 tvg-name="Canal Uno" tvg-logo="https://logos.example/one.png" group-title="Noticias",Canal Uno\nhttps://media.example/one.m3u8\n#EXTINF:-1 tvg-logo="http://logos.example/two.png",Canal inseguro\nhttp://media.example/two.m3u8\n#EXTINF:-1 tvg-logo="javascript:alert(1)",Duplicado\nhttps://media.example/one.m3u8');
  assert.equal(result.channels.length, 1);
  assert.equal(result.channels[0].name, "Canal Uno");
  assert.equal(result.channels[0].group, "Noticias");
  assert.equal(result.channels[0].logo, "https://logos.example/one.png");
  assert.equal(result.rejected, 1);
  assert.equal(parseM3U('#EXTM3U\n#EXTINF:-1 tvg-logo="http://logos.example/logo.png",Canal\nhttps://media.example/secure.m3u8').channels[0].logo, "");
  assert.equal(parseM3U("#EXTM3U\n#EXT-X-TARGETDURATION:6\nhttps://media.example/segment001.ts").channels.length, 0);
});
