/**
 * Enlaces oficiales y de prensa por competición, para contrastar
 * calendario y resultados en la fuente. Solo enlaces salientes:
 * Mi TV no copia datos de estas páginas.
 */
const LINKS = {
  "LaLiga": [["LaLiga oficial", "https://www.laliga.com/"], ["AS · LaLiga", "https://as.com/futbol/primera/"], ["Marca · LaLiga", "https://www.marca.com/futbol/primera-division.html"]],
  "LaLiga Hypermotion": [["LaLiga oficial", "https://www.laliga.com/"], ["AS · Segunda", "https://as.com/futbol/segunda/"]],
  "Copa del Rey": [["RFEF oficial", "https://rfef.es/"], ["AS · Copa del Rey", "https://as.com/futbol/copa_del_rey/"]],
  "Supercopa de España": [["RFEF oficial", "https://rfef.es/"]],
  "Primera Federación · Grupo 1": [["Página oficial RFEF", "https://rfef.es/es/noticias/competiciones-masculinas/primera-federacion-versus-e-learning"], ["Clasificación completa Grupo 1", "https://futboltotal.futbol/league/primera-division-rfef/grupo-1/clasificacion"], ["Clasificación completa Grupo 2", "https://futboltotal.futbol/league/primera-division-rfef/grupo-2/clasificacion"]],
  "Primera Federación · Grupo 2": [["Página oficial RFEF", "https://rfef.es/es/noticias/competiciones-masculinas/primera-federacion-versus-e-learning"], ["Clasificación completa Grupo 1", "https://futboltotal.futbol/league/primera-division-rfef/grupo-1/clasificacion"], ["Clasificación completa Grupo 2", "https://futboltotal.futbol/league/primera-division-rfef/grupo-2/clasificacion"]],
  "Liga F": [["Liga F oficial", "https://ligaf.es/"], ["RFEF oficial", "https://rfef.es/"]],
  "UEFA Champions League": [["UEFA oficial", "https://www.uefa.com/uefachampionsleague/"], ["Mundo Deportivo", "https://www.mundodeportivo.com/futbol/champions-league"]],
  "UEFA Europa League": [["UEFA oficial", "https://www.uefa.com/uefaeuropaleague/"]],
  "UEFA Conference League": [["UEFA oficial", "https://www.uefa.com/uefaconferenceleague/"]],
  "Premier League": [["Premier League oficial", "https://www.premierleague.com/"]],
  "Serie A": [["Serie A oficial", "https://www.legaseriea.it/en"]],
  "Bundesliga": [["Bundesliga oficial", "https://www.bundesliga.com/en/bundesliga"]],
  "Ligue 1": [["Ligue 1 oficial", "https://ligue1.com/"]],
  "NBA": [["NBA oficial", "https://www.nba.com/"]],
  "Liga Endesa ACB": [["ACB oficial", "https://www.acb.com/"]],
  "Euroliga": [["EuroLeague oficial", "https://www.euroleaguebasketball.net/euroleague/"]],
  "FIA Formula One World Championship": [["Fórmula 1 oficial", "https://www.formula1.com/"]],
  "MotoGP": [["MotoGP oficial", "https://www.motogp.com/"]],
  "ATP": [["ATP oficial", "https://www.atptour.com/"]],
  "WTA": [["WTA oficial", "https://www.wtatennis.com/"]]
};

export function officialLinksFor(competition) {
  return (LINKS[competition] || []).map(([label, url]) => ({ label, url }));
}
