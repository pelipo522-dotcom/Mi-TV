# Mi TV — Sports core architecture

## Current implementation

The sports domain, provider registry, repository boundary and agenda service are implemented. The active registry connects TheSportsDB, OpenF1 and (by default) OpenLigaDB. Each adapter is isolated behind the provider contract. SportScore remains inactive until its endpoint, schema and access conditions can be verified against reliable documentation.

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
   |---- TheSportsDB (limited free daily schedule)
   |---- OpenLigaDB (selected community football data)
   |---- OpenF1 (Grand Prix meeting calendar)
   |---- SportScore (inactive / unverified)
```

## Normalized event

- Stable provider and event identifiers
- Sport, competition and country
- Title and optional home/away teams
- Event date in YYYY-MM-DD when the provider supplies a date, even if the exact time is unknown
- Start time in ISO 8601 (or null if unknown); the interface must not invent a default kickoff time
- Status: scheduled, live, finished, postponed, cancelled or unknown
- Optional score, venue, round and source URL
- Optional upstream update timestamp

Unknown data remains null. It is never replaced with an estimate presented as fact. The app must not infer that a fixture is live solely because its scheduled start time has passed.

## Provider requirements

Before connecting a provider, review:
- documented API and permitted use;
- coverage and update frequency;
- quotas, rate limits and operating costs;
- attribution and caching requirements;
- reliability and failure behavior;
- whether the service is genuinely free for the intended use.

Every displayed data set should make its provider and last-check time available. Provider errors remain visible as warnings and must not be hidden by invented fallback data. A successful empty response is not proof of complete coverage.

## Caching and quotas

The current HTTP cache is local to each browser installation and uses short provider-specific TTLs. It reduces repeated requests from one installation but does not enforce a shared quota across all users. Before a larger public rollout, introduce a compliant shared cache/backend and review provider terms. Do not increase polling frequency without checking provider limits.

## PWA, playback and privacy

- The PWA uses relative paths so it can be served from a domain root or a GitHub Pages project subpath.
- The service worker caches the application shell; sports data and third-party media still require network access.
- Favorites, preferences and playback settings are stored locally in the browser.
- The player accepts user-supplied direct HTTPS media URLs; official directory entries link to broadcaster pages and are not represented as direct streams.
- Third-party portals may refuse iframe embedding. iOS media behavior and notification availability require real-device testing.
- Do not bypass authentication, DRM, paywalls, geoblocks or access restrictions.
- Keep credentials out of browser code and Git.

## Current limitations

- Free provider coverage is incomplete and differs by sport and competition.
- TheSportsDB integration uses its limited daily schedule endpoint, not paid live-score functions.
- OpenLigaDB currently supplements a selected football league and is community-maintained.
- OpenF1 integration supplies meeting dates, not live timing or telemetry.
- Browser notifications are polled only while the app is active/visible; this is not a background push service and is not guaranteed after iOS suspends the app.
- A green CI build validates automated tests and compilation, not CORS, provider uptime, iPhone installation, iframe compatibility or real media playback.
- Automatic video/radio synchronization, an AI assistant and VPN functionality are not implemented.
