# Mi TV

Mi TV is an independent, mobile-first sports PWA project.

## Principles
- iPhone-first responsive experience.
- Dark interface by default.
- Sports-focused product; no general TV channel catalogue.
- Provider-independent sports data architecture.
- No fabricated scores, statistics, stream availability, or quality claims.
- Only authorized streaming destinations may be presented as playable sources.
- No paid services, subscriptions, purchases, or infrastructure are enabled without explicit approval.
- User preferences and favorites remain local to the browser by default.

## Development

```bash
npm install
npm run dev
npm run test
npm run build
npm run preview
```

## Current implementation

The current branch contains a responsive five-section PWA shell (Inicio, Agenda, Buscar, Ver and Más), a normalized multi-provider sports agenda, team/player/competition search, local favorites, and browser notifications for followed teams while the app is open and permitted to run. The agenda combines TheSportsDB's limited free daily schedule, OpenLigaDB's selected football data and OpenF1's Grand Prix meeting calendar. Coverage is incomplete and varies by provider; the app exposes provider status and limitations rather than treating an empty response as proof that no event exists.

The Ver section contains a curated directory of official video portals and Spanish sports-radio destinations. These are links to broadcaster/platform websites, not guarantees that a particular match is being shown or narrated. The integrated media player accepts user-supplied direct HTTPS media URLs that the user is authorized to play. It supports browser-native video/audio controls, separate volume settings, optional combined video/radio playback and a manually adjustable radio delay. This delay is not automatic synchronization. Official broadcaster pages can optionally be opened in an in-app iframe, but many sites block embedding and iOS playback behavior varies; the external official link remains the fallback.

The PWA includes a service worker and an offline app-shell cache. Live provider data still requires a network connection. Installation, third-party API CORS behavior, notifications, iframe behavior and media playback must be verified in Safari on a real iPhone before claiming device-level compatibility.

## Data-provider limits

- TheSportsDB free daily schedule has a small per-response result limit and does not provide the paid live-score functions used by some commercial services.
- OpenLigaDB is community-maintained and currently supplements a selected football league; it is not a universal or authoritative fixture source.
- OpenF1 supplies a meeting calendar in this integration, not live timing or telemetry.
- SportScore is not registered as an active provider because its endpoint, schema and access conditions have not been verified sufficiently.
- Browser-side caching is per installation, not a shared quota-control layer. A larger public deployment would need a compliant shared cache and a review of provider terms.

## Explicitly out of scope

Mi TV does not extract streams, bypass DRM, paywalls, geoblocks, private groups or other access controls. It does not activate paid APIs, subscriptions, a VPN or hosted infrastructure. An official portal listing does not establish that a specific event is available in the user's territory. The app does not claim that notifications work after iOS suspends or closes the browser/PWA.
