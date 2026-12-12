# Sports data providers — active and pending integrations

## TheSportsDB — active daily multi-sport schedule

Official documentation: https://www.thesportsdb.com/docs/api

- Free V1 API key documented by the provider: `123`.
- Daily schedule endpoint: `eventsday.php?d=YYYY-MM-DD`, with optional sport filter.
- Free API documentation lists a 3-request limit for the day-schedule endpoint and a general free rate limit of 30 requests/minute. The stricter endpoint limit governs our use.
- The provider's own documentation says live scores and selected advanced functions are Premium; this integration is a fixture/day schedule source, not a guaranteed live-score feed.
- Coverage varies by sport, league and event; an empty response does not prove that no event exists.
- The app caches identical responses for 60 seconds and does not poll continuously.
- Fan-created artwork is not assumed to be cleared for reuse.

## OpenLigaDB — active selected football supplement

Official API: https://api.openligadb.de
Terms: https://openligadb.de/en/terms-of-use
License: ODbL 1.0.

- Community-entered football data; there is no editorial review or guarantee of accuracy, completeness or freshness.
- The current adapter requests a selected league (default: Bundesliga / bl1) and filters results to the requested day.
- Terms recommend caching, checking last-change metadata, and during live matches making no more than one request every 30–60 seconds per league across the whole service, not per user or widget.
- For a larger audience, central caching is recommended.
- Team logos and third-party images are not automatically licensed by the database license.

## SportScore — not active

The earlier prototype adapter is retained only as an experimental file. Its endpoint/schema has not been validated against sufficiently clear official API documentation in this project, so it is deliberately not registered or used by the app. It must not be described as a working data connection.

## Other sports

- OpenF1 and other specialist feeds will be evaluated separately for Formula 1, MotoGP and cycling.
- No free, stable and sufficiently documented MotoGP/cycling feed is assumed until verified.
- No paid API, key, subscription or service is activated by this project.

## Technical limits

- A public browser PWA cannot centrally enforce one shared IP quota across all users. Before a large public rollout, introduce a compliant shared cache/backend and review provider terms.
- Current integration uses a daily schedule query; it does not promise minute-by-minute live scores.
- Provider coverage, freshness, accuracy, errors and last-check time must remain visible.
- External API schemas, CORS behavior and real responses still require end-to-end testing in a deployed browser.
