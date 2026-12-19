/**
 * Provider adapters must expose:
 * { id, capabilities, getEvents({ from, to, sport, query, signal }) }
 * Adapters return { events: [], checkedAt, attribution }.
 * No adapter may manufacture data when an upstream source is unavailable.
 */
export class ProviderRegistry {
  #providers = new Map();

  register(provider) {
    if (!provider || typeof provider.id !== "string" || !provider.id.trim()) {
      throw new TypeError("Cada proveedor necesita un identificador.");
    }
    if (typeof provider.getEvents !== "function") {
      throw new TypeError(`El proveedor ${provider.id} no implementa getEvents().`);
    }
    if (this.#providers.has(provider.id)) {
      throw new Error(`El proveedor ${provider.id} ya está registrado.`);
    }
    this.#providers.set(provider.id, Object.freeze({ ...provider }));
    return this;
  }

  list() {
    return [...this.#providers.values()].map(({ id, capabilities = [] }) => ({
      id,
      capabilities: [...capabilities]
    }));
  }

  async getEvents(params = {}) {
    const providers = [...this.#providers.values()];
    if (!providers.length) {
      return {
        events: [],
        providers: [],
        checkedAt: new Date().toISOString(),
        warnings: ["No hay proveedores deportivos conectados."]
      };
    }

    const settled = await Promise.allSettled(
      providers.map(async provider => {
        const response = await provider.getEvents(params);
        if (!response || !Array.isArray(response.events)) {
          throw new TypeError(`Respuesta no válida del proveedor ${provider.id}.`);
        }
        return { provider, response };
      })
    );

    const events = [];
    const statuses = [];
    const warnings = [];

    settled.forEach((result, index) => {
      const provider = providers[index];
      if (result.status === "rejected") {
        statuses.push({ id: provider.id, status: "error", checkedAt: new Date().toISOString() });
        warnings.push(`No se pudieron consultar los datos de ${provider.id}.`);
        return;
      }

      const { response } = result.value;
      statuses.push({
        id: provider.id,
        status: "ok",
        checkedAt: response.checkedAt || new Date().toISOString(),
        attribution: response.attribution || null
      });
      response.events.forEach(event => events.push({ ...event, providerId: provider.id }));
    });

    return {
      events,
      providers: statuses,
      checkedAt: new Date().toISOString(),
      warnings
    };
  }
}
