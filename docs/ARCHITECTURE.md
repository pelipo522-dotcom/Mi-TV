# Mi TV — Sports core architecture

## Current milestone

The sports domain, provider registry, repository boundary and agenda service are in place. The registry intentionally starts with zero connected providers. Consequently, the app must not show fictional fixtures, scores, tables or stream availability.

## Data flow

1. A provider adapter queries one upstream source.
2. The provider registry fans out requests and records success or failure independently.
3. The sports repository normalizes records into the Mi TV event model and removes duplicate records.
4. The sports service returns sorted agenda data with provider status, check time and warnings.
5. The interface renders the data and its provenance.

```text
Sports UI
   |
SportsService
   |
SportsRepository
   |
ProviderRegistry
   |---- Official / licensed sports data
   |---- Public data providers (reviewed individually)
   |---- Other approved integrations
```

## Normalized event

- Stable provider and event identifiers
- Sport, competition and country
- Title and optional home/away teams
- Start time in ISO 8601 (or null if unknown)
- Status: scheduled, live, finished, postponed, cancelled or unknown
- Optional score, venue, round and source URL
- Optional upstream update timestamp

Unknown data remains null. It is never replaced with an estimate presented as fact.

## Provider requirements

Before connecting a provider, review:
- documented API and permitted use;
- coverage and update frequency;
- quotas, rate limits and operating costs;
- attribution and caching requirements;
- reliability and failure behavior;
- whether the service is genuinely free for the intended use.

Every displayed data set should make its provider and last-check time available. Provider errors must remain visible as warnings and must not be hidden by invented fallback data.

## Security and privacy

- Keep credentials out of browser code and Git.
- Do not request unnecessary personal information.
- Do not bypass authentication, DRM, paywalls, geoblocks or access restrictions.
- External links require independent validation before being presented as playable sources.
- User preferences should remain local unless a separately reviewed feature requires otherwise.

## Not implemented yet

No live sports API, fixtures, scores, standings, match search, stream discovery, radio, notifications, AI or VPN is connected at this stage.
