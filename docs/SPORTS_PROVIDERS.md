# Sports data providers — initial integrations

## SportScore

Official developer documentation: https://sportscore.com/developers/

- The published free tier requires no API key for open-source and attribution-tier projects.
- The provider documents approximately 10,000 requests per 24 hours per IP.
- A visible dofollow attribution link reading "SportScore" is required on pages using its data.
- The published API overview covers football, basketball, cricket and tennis. The current adapter requests football, basketball and tennis.
- Provider responses are documented as edge-cached for approximately 60 seconds.
- Published quotas are not an uptime or accuracy guarantee.

## OpenLigaDB

- API: https://api.openligadb.de
- Data license: ODbL 1.0; attribution is required.
- Community-entered football data; coverage is selective and data is not editorially verified.
- Its terms recommend caching, polling the last-change endpoint where practical, and limiting live-match polling to one request every 30–60 seconds per league across the whole service.
- The current adapter is a selected-league integration (default: Bundesliga / bl1), not worldwide football coverage.
- Team logos and third-party images are not automatically licensed by the database license.

## Design constraints

- No API credentials or paid services are embedded in the app.
- A public browser PWA cannot centrally enforce one shared IP quota across all users. A larger deployment should use a compliant shared cache/backend before increasing polling.
- Do not poll these providers every minute from every device.
- Provider coverage, freshness, accuracy and failures must remain visible.
- No claim is made that every competition, score or live update is covered.
- Adapters are isolated so additional verified sources can be added without changing the domain model.

## Follow-up verification

The public documentation has been reviewed, but the live API responses have not yet been verified from the current build environment. The first end-to-end deployment check must confirm response schemas, CORS behavior, actual coverage and the provider's attribution display before the feed is treated as production-ready.
