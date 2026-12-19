/**
 * Provider adapter contract.
 *
 * A provider is an integration boundary, not a source of truth by itself.
 * Implementations must:
 * - identify the upstream source in attribution;
 * - return the actual time the upstream was checked when available;
 * - return an empty events array when there are no results;
 * - throw on network/API errors (the registry records the failure);
 * - respect upstream terms, rate limits, privacy and access restrictions.
 *
 * Required shape:
 * {
 *   id: string,
 *   capabilities: string[],
 *   getEvents({ from, to, sport, query, signal }): Promise<{
 *     events: Normalized-or-raw event objects[],
 *     checkedAt?: string,
 *     attribution?: { name: string, url?: string }
 *   }>
 * }
 *
 * An adapter's presence does not imply complete coverage, real-time data,
 * official status, or a service-level availability guarantee.
 */
export const SPORTS_PROVIDER_CONTRACT_VERSION = "1.0.0";
