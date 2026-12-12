import { ProviderRegistry } from "../../core/provider-registry.js";
import { SportsRepository } from "../repositories/sports-repository.js";
import { SportsService } from "../../features/sports/sports-service.js";

/**
 * The registry starts empty intentionally.
 * Real providers are added only after their terms, reliability, coverage
 * and cost have been reviewed. The UI must show an unavailable state rather
 * than substituting fictional fixtures or scores.
 */
export function createSportsServices() {
  const registry = new ProviderRegistry();
  const repository = new SportsRepository(registry);
  const sports = new SportsService(repository);
  return { registry, repository, sports };
}
