# Sports data providers — active and pending integrations

## ESPN — active best-effort public scoreboards

Public website endpoints: `https://site.api.espn.com/apis/site/v2/sports/{sport}/{league}/scoreboard`.

- No API key is configured or paid ESPN service activated.
- The adapter currently queries LaLiga, Premier League, Bundesliga, Serie A, Ligue 1, UEFA Champions League, Europa League, Conference League, MLS, Liga MX, Brasileirão, Argentina's Liga Profesional, Copa Libertadores, NBA and WNBA.
- Requests are limited to four in parallel and cached per browser installation for 60 seconds.
- A failed competition does not discard successful responses from other competitions.
- Important: ESPN does not publish this website endpoint as a stable public developer API. It is an undocumented integration, without an SLA; schema, availability, CORS and permitted reuse may change. Treat it as best-effort, not an authoritative or guaranteed feed.
- Live responses and real browser CORS behavior must be checked in the deployed app. Automated tests use controlled fixtures and do not prove live service availability.

## TheSportsDB — active daily multi-sport supplement

Official documentation: https://www.thesportsdb.com/docs/api

- Free V1 API key documented by the provider: `123`.
- Daily schedule endpoint: `eventsday.php?d=YYYY-MM-DD`, with optional sport filter. Mi TV requests each date in the selected 30-day window, with a maximum of four concurrent requests; partial day failures do not discard successful days.
- The official documentation lists a free result limit of 3 events for the day-schedule endpoint (not 3 requests per day) and a general free rate limit of 30 requests/minute. Premium raises the endpoint result limit substantially. The app must display that free-tier coverage may be incomplete.
- The provider's own documentation says live scores and selected advanced functions are Premium; this integration is a fixture/day schedule source, not a guaranteed live-score feed.
- Coverage varies by sport, league and event; an empty response does not prove that no event exists.
- The app caches identical daily responses for 10 minutes to reduce repeated calls against the free-tier quota. A 30-day window consumes up to 30 daily requests per selected sport/filter; changing filters or repeatedly refreshing after cache expiry can still encounter the provider's 30-requests/minute limit.
- The agenda displays events grouped by date across the next 30 days, but the free tier's limit of three returned events per day can make coverage incomplete (up to 90 returned event records for one 30-day query).
- Fan-created artwork is not assumed to be cleared for reuse.

## OpenLigaDB — optional German football supplement

Official API: https://api.openligadb.de
Terms: https://openligadb.de/en/terms-of-use
License: ODbL 1.0.

- Community-entered football data; there is no editorial review or guarantee of accuracy, completeness or freshness.
- The adapter's default competition is Bundesliga (`bl1`) and its normalized country is Germany. It is therefore not a general international football provider.
- It is no longer enabled by default in the main registry; it can be included explicitly for German football testing.
- Terms recommend caching, checking last-change metadata, and during live matches making no more than one request every 30–60 seconds per league across the whole service, not per user or widget.
- For a larger audience, central caching is recommended.
- Team logos and third-party images are not automatically licensed by the database license.

## SportScore — not active

The earlier prototype adapter is retained only as an experimental file. Its endpoint/schema has not been validated against sufficiently clear official API documentation in this project, so it is deliberately not registered or used by the app. It must not be described as a working data connection.

## OpenF1 — active Formula 1 calendar

Official documentation: https://openf1.org/docs/

- The free, no-authentication tier covers historical session data from 2023 onwards and documents up to 3 requests/second and 30 requests/minute.
- The active adapter uses the meetings endpoint to display Grand Prix weekend dates. It does not request live timing, telemetry or real-time race data.
- OpenF1 states that real-time session data requires its paid supporter plan. Mi TV does not use or activate that plan.
- OpenF1 is an independent community project, not an official Formula 1/FIA feed.

## Other sports

- MotoGP, cycling and tennis specialist feeds remain under evaluation.
- TheSportsDB may return some events for these sports, but coverage is not assumed to be complete or authoritative.
- No paid API, key, subscription or service is activated by this project.

## Technical limits

- A public browser PWA cannot centrally enforce one shared IP quota across all users. Before a large public rollout, introduce a compliant shared cache/backend and review provider terms.
- The agenda requests a bounded 30-day window. ESPN receives a date range per configured league; TheSportsDB is queried once per day with up to four concurrent requests.
- Current integration uses schedule queries; it does not promise minute-by-minute live scores.
- Provider coverage, freshness, accuracy, errors and last-check time must remain visible.
- External API schemas, CORS behavior and real responses still require end-to-end testing in a deployed browser.
