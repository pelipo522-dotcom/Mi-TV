# Mi TV

Mi TV is an independent, mobile-first sports PWA project.

## Principles
- iPhone-first responsive experience.
- Dark interface by default.
- Sports-focused product; no general TV channel catalogue.
- Provider-independent architecture as integrations are added.
- No fabricated scores, statistics, stream availability, or quality claims.
- Only authorized streaming destinations may be presented as playable sources.
- No paid services, subscriptions, purchases, or infrastructure are enabled without explicit approval.
- User preferences should remain local by default.

## Development

```bash
npm install
npm run dev
npm run build
npm run preview
```

## Current status

Current development includes the responsive five-section PWA shell, sports agenda adapters, team/player/competition search, local favorites, browser-based alerts while the app is active, and an initial curated directory of official streaming destinations. The player, Spanish radio integration, AI assistant, and VPN are not implemented. Live provider responses and cross-origin behavior still require browser/device verification.

## Architecture direction

Keep sports data, stream discovery, playback, radio, AI, and security behind independent adapters. Each integration must expose provenance, last-checked time where measured, availability, and limitations. The initial Ver directory links to official portals only; a portal being official does not confirm that a specific event is live or available. Do not bypass DRM, paywalls, geoblocks, private groups, or other access controls.
