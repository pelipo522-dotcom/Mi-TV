import { ProviderRegistry } from "../../core/provider-registry.js";
import { SportsRepository } from "../repositories/sports-repository.js";
import { SportsService } from "../../features/sports/sports-service.js";
import { theSportsDbProvider } from "./thesportsdb.js";
import { openLigaDbProvider } from "./openligadb.js";
import { openF1Provider } from "./openf1.js";
import { espnProvider } from "./espn.js";
import { jolpicaProvider } from "./jolpica.js";

/**
 * ESPN public scoreboards provide broad football and basketball coverage as
 * a best-effort, undocumented public website feed. It is not SLA-backed.
 * TheSportsDB and OpenF1 supplement the calendar. OpenLigaDB is optional and
 * community-maintained German football data; it is not a global feed.
 */
export function createSportsServices() {
  const registry = new ProviderRegistry();
  registry.register(espnProvider);
  registry.register(theSportsDbProvider);
  registry.register(openF1Provider);
  registry.register(jolpicaProvider);
  registry.register(openLigaDbProvider);
  const repository = new SportsRepository(registry);
  const sports = new SportsService(repository);
  return { registry, repository, sports };
}
