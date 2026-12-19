# Mi TV — Sports core architecture

## Current implementation

The sports domain, provider registry, repository boundary and agenda service are implemented. The repository deduplicates exact provider records and conservatively merges the same fixture when two providers agree on sport, home/away teams, date and compatible competition; merged events retain all provider IDs. The default registry connects ESPN's public scoreboards, TheSportsDB and OpenF1. OpenLigaDB is optional and disabled by default because its current adapter is focused on German Bundesliga data, not international coverage. SportScore remains inactive until its endpoint, schema and access conditions can be verified against reliable documentation.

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
   |---- ESPN public scoreboard (best-effort, undocumented; football and basketball)
   |---- TheSportsDB (limited free daily multi-sport schedule and catalog)
   |---- OpenF1 (Grand Prix meeting calendar, not live timing)
   |---- OpenLigaDB (optional German football supplement)
   |---- SportScore (inactive / unverified)
```

## ESPN public scoreboard integration

The ESPN adapter queries public website scoreboard endpoints for LaLiga, Premier League, Bundesliga, Serie A, Ligue 1, UEFA Champions League, Europa League, Conference League, MLS, Liga MX, Brasileirão, Argentina's Liga Profesional, Copa Libertadores, NBA and WNBA.

- The agenda sends a bounded date range of up to 30 days per configured league.
- Requests are limited to four in parallel and cached locally for 60 seconds.
- A failed competition does not discard successful responses from other competitions.
- The endpoints are undocumented public website endpoints, not a stable developer API with an SLA. Schema, availability, CORS and permitted reuse may change.
- Automated tests use controlled fixtures. They validate normalization and failure handling, not live upstream availability.
- Actual responses and browser CORS must be verified in deployed Safari before relying on the feed.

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

- The PWA uses relative paths so it can be served at a domain root or a GitHub Pages project subpath.
- The service worker caches the application shell; sports data and third-party media still require a network connection.
- Favorites, preferences and playback settings are stored locally in the browser.
- The player accepts user-supplied direct HTTPS media URLs; official directory entries link to broadcaster pages and are not represented as direct streams.
- Third-party portals may refuse iframe embedding. iOS media behavior and notification availability require real-device testing.
- Do not bypass authentication, DRM, paywalls, geoblocks or access restrictions.
- Keep credentials out of browser code and Git.

## Current limitations

- The agenda loads and groups a rolling 30-day window from the selected date. ESPN uses one date-range request per league; TheSportsDB is queried once per day, with partial failures isolated.
- Free provider coverage is incomplete and differs by sport and competition.
- ESPN is best-effort only; live endpoint/CORS compatibility has not been verified from deployed Safari.
- TheSportsDB free daily schedule has a small result limit; the next-30-day view is best-effort and does not provide paid live-score functionality.
- OpenLigaDB is community-maintained German football data and is not a universal or authoritative fixture source.
- OpenF1 integration supplies meeting dates, not live timing or telemetry.
- Browser notifications are polled only while the app is active/visible; this is not a background push service and is not guaranteed after iOS suspends the app.
- A green CI build validates automated tests and compilation, not CORS, provider uptime, iPhone installation, iframe compatibility or real media playback.
- Automatic video/radio synchronization, an AI assistant and VPN functionality are not implemented.

## Deployment and PWA assets

Vite is configured with `base: "./"`. The web app manifest, service worker and icons live in `public/`, so they are copied to stable relative paths in `dist/` instead of being hashed as bundled assets. The service worker precaches only files that exist in the build output. GitHub Pages deployment runs tests before building and publishes `dist/` through the official Pages artifact/deploy actions.

## Legal viewing options

`src/features/watch/watch-options.js` is the editable data boundary for legal viewing options. Rules distinguish free, paid, highlights and per-match checks; include territory, Spain access, registration, verification date and source type; and omit links when an official URL has not been verified. Blocked-in-Spain free options may be labelled informatively without a playable link or any suggestion to bypass territorial restrictions.
