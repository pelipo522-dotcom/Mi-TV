import { ProviderRegistry } from "../../core/provider-registry.js";
import { SportsRepository } from "../repositories/sports-repository.js";
import { SportsService } from "../../features/sports/sports-service.js";
import { theSportsDbProvider } from "./thesportsdb.js";
import { openLigaDbProvider } from "./openligadb.js";
import { openF1Provider } from "./openf1.js";

/**
 * TheSportsDB supplies a limited free multi-sport daily schedule.
 * OpenLigaDB complements it with selected community football competitions.
 * SportScore stays out of the active registry until its endpoint/schema and
 * production access conditions can be verified against official documentation.
 */
export function createSportsServices({ includeOpenLigaDB = true } = {}) {
  const registry = new ProviderRegistry();
  registry.register(theSportsDbProvider);
  registry.register(openF1Provider);
  if (includeOpenLigaDB) registry.register(openLigaDbProvider);
  const repository = new SportsRepository(registry);
  const sports = new SportsService(repository);
  return { registry, repository, sports };
}
