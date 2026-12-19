export class SportsService {
  constructor(repository) {
    if (!repository || typeof repository.getEvents !== "function") {
      throw new TypeError("SportsService necesita un SportsRepository.");
    }
    this.repository = repository;
  }

  async getAgenda({ from, to, sport, query, signal, onPartial } = {}) {
    const shape = result => {
    const events = [...result.events].sort((a, b) => {
      const aTime = a.startTime ? Date.parse(a.startTime) : Number.MAX_SAFE_INTEGER;
      const bTime = b.startTime ? Date.parse(b.startTime) : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

      return {
        events,
        providers: result.providers,
        checkedAt: result.checkedAt,
        warnings: result.warnings,
        rejectedRecords: result.rejectedRecords,
        duplicatesRemoved: result.duplicatesRemoved || 0,
        hasConnectedProvider: result.providers.some(provider => provider.status === "ok"),
        allProvidersFailed: result.providers.length > 0
          && result.providers.every(provider => provider.status === "error"),
        isDemoData: false
      };
    };
    const result = await this.repository.getEvents(
      { from, to, sport, query, signal },
      onPartial ? partial => onPartial(shape(partial)) : null
    );
    return shape(result);
  }
}
