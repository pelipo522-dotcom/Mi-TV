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

Initial project shell only: responsive home screen, five-section bottom navigation, PWA manifest, app icon, and basic offline shell. Sports data, stream discovery, player, Spanish radio, AI, notifications, and VPN are not implemented yet.

## Architecture direction

Keep sports data, stream discovery, playback, radio, AI, and security behind independent adapters. Each integration must expose provenance, last-checked time, availability, and limitations. Do not bypass DRM, paywalls, geoblocks, private groups, or other access controls.
