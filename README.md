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

Current development includes the responsive five-section PWA shell, sports agenda adapters, team/player/competition search, local favorites, browser-based alerts while the app is active, and a curated Ver directory with official video portals plus official Spanish sports-radio destinations at national, autonomous and local levels, including Radio MARCA, COPE Tiempo de Juego, RAC1, Catalunya Ràdio, Radio Galega, Radio Euskadi and Aragón Radio. The radio tab links to the broadcasters' own listening pages; it does not yet mix radio audio with video playback. The integrated player, synchronized audio modes, AI assistant, and VPN are not implemented. Live provider responses and cross-origin behavior still require browser/device verification.

## Architecture direction

Keep sports data, stream discovery, playback, radio, AI, and security behind independent adapters. Each integration must expose provenance, last-checked time where measured, availability, and limitations. The Ver directory links only to identified official video portals and broadcaster pages. Official status does not confirm that a specific event is live or available, and radio links do not confirm a specific match commentary. Do not bypass DRM, paywalls, geoblocks, private groups, or other access controls.


Player update: the dual video/radio mode now supports a configurable manual radio delay (0–30 seconds), combined start/pause controls, and playback status/error messages. This is a manual adjustment, not automatic synchronization. Official radio pages are not treated as direct stream URLs.


Radio directory integration: selecting an official station from the radio directory now opens the integrated player workspace with that station's official portal ready to launch. The catalog explicitly marks these as `official-portal` sources and leaves `directStreamUrl` null until a broadcaster publishes a documented, authorized direct media URL. Mi TV does not scrape or infer stream endpoints, and it does not pretend a normal web page is an embeddable audio stream.


RTVE radio directory: the RNE card links separately to the official `Tablero Deportivo` programme page, where RTVE publishes programme episodes and sports coverage information. This is a programme destination, not a direct live audio stream; live match commentary still depends on the published schedule and rights.


### Visor de portales oficiales de radio

The Mi TV player now offers an explicit, opt-in in-app web view for a selected broadcaster's official portal. This loads the broadcaster page itself in an iframe; it is not a direct audio stream, does not extract media URLs, and may be refused by the broadcaster's framing policy or fail on iOS. The official external link remains available as a fallback. Users activate the iframe only after tapping the in-app viewer button.

The embedded broadcaster portal is sandboxed with only the browser capabilities needed for scripts, forms, pop-ups and media presentation. Mi TV explicitly does not claim it can detect whether a third-party player has started audio; the external official link remains the reliable fallback when framing is blocked or playback is unavailable.
