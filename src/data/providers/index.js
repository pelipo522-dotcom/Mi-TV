import { ProviderRegistry } from "../../core/provider-registry.js";
import { SportsRepository } from "../repositories/sports-repository.js";
import { SportsService } from "../../features/sports/sports-service.js";
import { sportScoreProvider } from "./sportscore.js";
import { openLigaDbProvider } from "./openligadb.js";

/**
 * The free providers are complementary, not universal:
 * SportScore documents football, basketball and tennis.
 * OpenLigaDB is a community football database with selective coverage.
 */
export function createSportsServices({ includeOpenLigaDB = true } = {}) {
  const registry = new ProviderRegistry();
  registry.register(sportScoreProvider);
  if (includeOpenLigaDB) registry.register(openLigaDbProvider);
  const repository = new SportsRepository(registry);
  const sports = new SportsService(repository);
  return { registry, repository, sports };
}
