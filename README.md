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
npm ci
npm run dev
npm run test
npm run build
npm run preview
```

## Current implementation (0.12.2)

0.12.2 extends the dated «gratis en DAZN con registro» notice in «Dónde verlo» and the «Solo gratis en España» filter for Premier League matchdays 17-18 (26, 27, 29 and 30-12-2026, verified on DAZN) and Liga Endesa (27 and 30-12-2026, verified on ACB), expiring at the end of each match day (Europe/Madrid) so no stale free claim remains; outside those dates both competitions show DAZN as paid in Spain.

## Previous implementation (0.12.0)

0.12.0 is tanda 3 of the 2026-12-25 approved list (items 6, 7). Item 6 (stadium map with distances from Marbella): 15 venues (Marbella FC's provisional Banús Football Center, La Rosaleda, Martín Carpena, Sánchez-Pizjuán, La Cartuja as Real Betis' provisional home since 2025/26, Nuevo Mirandilla, Nuevo Los Cármenes, UD Almería Stadium, Nuevo Arcángel, Mestalla, Bernabéu, Metropolitano, Spotify Camp Nou with partial capacity in 2026/27, San Mamés, Anoeta) with coordinates consulted on 2026-12-25, straight-line (haversine) distance from a Marbella reference point declared as such (never road kilometres or travel times, which the maps app computes), and Apple Maps/Google Maps route links from Marbella to each venue; provisional venues are declared. Item 7 (official tickets for more clubs): official club ticket portals verified on 2026-12-25 for 14 clubs (Málaga CF, Unicaja, Sevilla FC, Real Betis, Cádiz CF, Granada CF, UD Almería, Córdoba CF, Real Madrid, FC Barcelona, Atlético de Madrid, Athletic Club, Real Sociedad, Valencia CF), shown in the stadium list and on match cards when the home club matches; Marbella FC is declared without a verified general ticket portal and no link is invented for it or any unlisted club; no resale is linked. Also fixes the match-card "Cómo llegar" buttons, which read the wrong property names and never appeared. The news robot and local data are untouched.

## Previous implementation (0.11.0)

0.11.0 is tanda 2 of the 2026-12-25 approved list (items 3, 4, 5). Item 3 (Quiniela y Quinigol): Loterías y Apuestas del Estado (SELAE) publishes no documented public API for these games, so Mi TV attempts to read SELAE's own official results page (https://www.loteriasyapuestas.es/es/resultados, verified 2026-12-25 with both games, jornada, matches, scores, signs and prize breakdown) with a strict parser that shows nothing unless it recognises the full structure (14 matches + Pleno al 15; 6 Quinigol matches); if Safari blocks the cross-origin read (CORS) or the format changes, the app declares the failure and links the official results pages, which are always visible. No other source fills the gap and no column is invented; Mi TV does not sell or validate bets. Item 4: curated anniversaries expanded from 30 to 41 hand-verified entries (new Málaga CF/Unicaja milestones from official club/ACB/FIBA sources), with computed "hace X años" anniversary labels and the next three upcoming anniversaries on Inicio; days without a curated entry still say so. Item 5: verified history and trophy cabinets for Málaga CF (Intertoto 2002, Segunda División champions 1998/99 under the current denomination; seasons in Primera and CD Málaga record declared separately) and Unicaja (11 titles: Liga ACB, 3 Copas del Rey, Supercopa, Korac, EuroCup, 2 BCL, 2 Intercontinental) in Modo Club, curated from the clubs' official history pages with sources linked and the consultation date declared; they do not update themselves. The news robot and local data are untouched.

## Previous implementation (0.10.0)

0.10.0 is tanda 1 of the 2026-12-25 approved list (items 1, 2, 8, 9, 10). Item 1 (real push for goals/kick-off): Web Push on iOS needs the PWA installed on the home screen (iOS 16.4+) **and** a push server with VAPID keys sending the messages; Mi TV has no backend, so there is no real push with the app closed and the app says so plainly in Más, with a per-device capability check, a local test notification, the subscription request prepared (`buildPushSubscriptionRequest`, no fake subscription without a server key) and `push`/`notificationclick` handlers in the service worker ready for a future server. Local alerts (pre-match, kick-off, score change, final, goal) keep working while the app is open or in the background until iOS suspends it. Item 2 (next-matches widget): a PWA cannot create a native iOS widget (WidgetKit needs a native app), declared in the app; instead there is a shareable "Próximos partidos" card (WhatsApp/iOS share sheet), a `?vista=proximos` deep link to build an iOS Shortcut home-screen access, manifest shortcuts, and the app-icon badge (live favourite matches) where the browser exposes it. Item 8: second-screen mode with big score, scorers/incidents and match statistics from the source only, refreshed every minute while open. Item 9: spoken day summary (live, recent results, next favourites, headlines) via iOS speech synthesis, declaring whatever the sources did not return. Item 10: "Tu temporada" PDF generated on-device (no libraries, no server) with porra, quiz, followed teams/competitions, monthly history, stadium visits and saved items; downloadable to Files or shared as a file where iOS allows.

## Previous implementation (0.9.2)

0.9.2 fixes the "Ayer y resultados" (yesterday & results) tab, which broke whenever yesterday had results: `yesterdayMarkup()` called `.map` on the `{ day, total, groups… }` object returned by `yesterdayResultsByCompetition()` instead of on `.groups`, throwing "o.map is not a function" and silently leaving the previous view on screen. The view render now lives in `src/features/agenda/yesterday-view.js` (using `.groups`, with a regression render test on fictitious data), and any render failure in that tab shows a visible error alert instead of failing silently.

## Previous implementation (0.9.1)

0.9.1 is a full audit fix release over 0.9.0: theme/text-size preferences saved by earlier versions are read back correctly (they were stored JSON-quoted and lost on reopen), malformed local preferences can no longer crash startup, "matches by channel" never groups under a free option blocked outside Spain, every network call has a timeout, the news robot only counts sources that actually contributed headlines towards its 3-source/10-headline fail-red rule, light theme text is readable throughout, the service worker no longer hangs navigation on slow networks or caches headlines, the CSP frame list is restricted to the official radio portals, background refresh no longer interrupts playback or steals focus, and backup import applies theme/alert settings too.

## Previous implementation (0.9.0)

New in 0.9.0 (tanda 2B): legal sports radio per match (official regional + national stations linked, narration never guaranteed), improved live favourites scoreboard with scorers, upcoming matches grouped by TV channel from the legal where-to-watch data, comparator completed with form and head-to-head from the loaded window, favourite players with upcoming matches and headlines, transfer alerts for followed teams from the news robot headlines (press headlines, not confirmed signings), derby mode with countdown when two favourites meet, full 6-month porra/quiz history chart, one-tap WhatsApp weekend agenda, and accessibility: large text, high contrast and spoken results via iOS speech synthesis.

## Previous implementation (0.8.0)

New in 0.8.0 (tanda 2A): season calendar per favourite team from ESPN's team schedule endpoint (played + upcoming merged, with the real window declared and no completeness claim without evidence; TheSportsDB-only teams declared as next/last only), live match statistics from ESPN's summary boxscore where the source publishes them (declared otherwise), provisional live standings calculated from the published table plus live scores with explicit caveats (tie-breaks, possible double-count if the source already included them), and new competitions: Segunda Federación groups 1-5 and Liga ASOBAL handball via TheSportsDB (partial, free-tier cap declared), UFC, LPGA and NWSL via ESPN. Women's football already had Liga F/WSL/UWCL; cycling remains next UCI World Tour event only and no verified source for Primera Federación Femenina — both declared, never faked.

## Previous implementation (0.7.0)

New in 0.7.0 (tanda 1): pre-match alerts for favourite teams 15/30/60 minutes before kick-off (selectable in Más) as an in-app toast while Mi TV is open, plus a system notification when permission is granted; there is no push server, so iOS suspending/closing the PWA can prevent alerts and this is declared in the UI. Goal scorers in result lists when the source already publishes them in its payload (ESPN `competitions[0].details`, TheSportsDB `strHomeGoalDetails`/`strAwayGoalDetails`, OpenLigaDB `goals[]`), with penalty/own-goal labels and stoppage-time minutes; when the source does not publish scorers the detail view declares it instead of deriving them from the score. Club mode for Málaga CF and Unicaja: a single first-team screen with next match, following fixtures, latest results, standings context when the source publishes it (Málaga via ESPN Hypermotion/LaLiga; Unicaja via TheSportsDB ACB table attempt, otherwise declared with the official ACB link), club headlines and legal where-to-watch plus official links. Curated sports anniversaries ("Un día como hoy") on Inicio: 30 hand-verified entries with a cited source each, declared as curated because there is no reliable free daily feed; days without a curated entry say so and show the next one instead of inventing one.

New in 0.6.2: the stale "EN DESARROLLO" block at the bottom of Inicio is finished and closed. Everything it promised (competitions, profiles, alerts, authorised watch search and Spanish radio) already ships in the app, so the block now presents it as available ("YA EN MI TV") with shortcuts to Agenda, Buscar, Ver and Más. The unreachable "Estamos preparando esta sección" placeholder view (including the never-built "Mi TV AI" promise) was removed; unknown sections fall back to Inicio. The player footnote no longer promises automatic video/radio synchronisation: it declares that Mi TV cannot measure the real offset and the radio delay is manual and orientative.

The application contains a responsive five-section PWA shell (Inicio, Agenda, Buscar, Ver and Más), a normalized multi-provider sports agenda, team/player/competition search, local favorites, and browser notifications for followed teams while the app is open and permitted to run.

Agenda presentation: the default view is **Destacadas** (LaLiga, LaLiga Hypermotion, Premier League, Champions, Europa League, Conference League, Serie A, Bundesliga, Ligue 1, Copa del Rey), with "Todas" and per-competition selection, text search, status filter, grouping by day and then by competition priority, and a home selection of favourites/featured upcoming events (never simply the first events by kick-off time). Provider failures are shown in a banner at the top naming the competitions that did not respond, with retry; an empty list means "the source returned no events", never "there are no matches". Each provider declares source, last check, events received and complete/partial coverage.

Data sources, verified live on 2026-12-19:

- **ESPN** public scoreboards, requested **by month** (`dates=YYYYMM&limit=1000`; date ranges return HTTP 400 and were the root cause of the previously empty agenda): 51 football competitions (including EFL Cup, national cups, second divisions, J1, A-League; Saudi Pro League is `ksa.1`, not `sau.1`), NBA/WNBA/NCAA/G League/NBL, ATP/WTA tennis (flattened from tournament groupings), PGA/DP World Tour golf (tournament title only), NFL, MLB and NHL. ESPN's EuroLeague feed returns no events and is not used.
- **TheSportsDB** per league, not the generic daily list: Liga ACB (4408) and EuroLeague (4546) day by day for the next 12 days; next event only for MotoGP, Moto2, Moto3, WorldSBK and UCI World Tour (which includes Vuelta/Tour stages). The free key caps every response at 3 events, so a EuroLeague round may be incomplete; this is declared in the app. Timestamps are UTC without a `Z` suffix and are parsed as such.
- **Jolpica** (Ergast successor) for the Formula 1 calendar with sessions; CORS verified from the GitHub Pages origin. If the season calendar is not published yet, the app says so instead of inventing races. **OpenF1** remains as meeting-calendar detail. **OpenLigaDB** is a Bundesliga backup only (its Champions/Europa feeds returned empty).
- **Press headlines**: a GitHub Actions robot (`scripts/fetch-news.mjs`, workflow in `.github/workflows/fetch-news.yml`) downloads public RSS from MARCA, AS (football/motor/basketball/tennis), Mundo Deportivo, Diario Sur and Málaga Hoy, and publishes a same-origin `news.json` with attribution and links. No scraping, no proxies in the CSP. If fewer than 3 sources or 10 headlines survive, the workflow fails visibly and the previous version stays published. The workflow is live; if no headlines have been published yet, the news section says so visibly.

New in 0.4.0: Agenda tabs **Hoy** (today by kick-off time, with a "solo gratis en España" filter that only counts free options confirmed in Spain; "a comprobar" options are counted and declared, never promised), **Ayer y resultados** (yesterday's finished matches plus latest results per competition from the loaded window, declared as not necessarily the official round), and **Clasificaciones** (ESPN standings plus top scorers and assists for LaLiga, Hypermotion, Premier, Champions, Europa, Conference, Serie A, Bundesliga, Ligue 1 and Copa del Rey leaders, verified live 2026-12-19; ESPN does not publish clean sheets in any of them and does not offer the ACB league, both declared in the app instead of invented). Event detail can add the match to Apple Calendar via a generated .ics with a 30-minute alarm (a PWA cannot write directly to Calendar; iOS confirms) and share it by WhatsApp with editable text including kick-off time and legal "Dónde verlo". Favourite teams' upcoming matches show a countdown. Press headlines are grouped by sport tabs (fútbol/baloncesto/motor/tenis/otros, heuristic classification declared) with Málaga CF headlines highlighted. Light theme and large-text options live in Más and are stored on-device.

New in 0.6.0 (improvements 1-50 + Primera Federación): goal alerts for favourites while the app is open (with optional vibration), lineups/referee/unavailable/squad/match statistics shown only when the source provides them and declared otherwise, last-5 streaks and home/away splits from the loaded window, coloured standings zones with legend, team search-and-follow from loaded events, big next-match card (Málaga CF by default), collapsible yesterday results by competition, team/transfer/Unicaja news filters with reading mode and saved items, monthly calendar with favourites marked, porra sharing by WhatsApp plus history chart and monthly ranking, automatic theme by time of day, large text, season summary with followed-team crests and stadium visits, official tickets/highlights/preview/anthem/academy links (verified domains only, no resale), stadium directions and Open-Meteo weather at kick-off when venue coordinates exist, team comparator and season stats from standings, only-my-team mode, confirmed free-to-air match alerts, bulk favourites .ics export, MotoGP/F1 sessions with countdowns, Alcaraz tracker, match-night dim mode, daily sports phrase, quiz streak calendar, live favourites scoreboard, orientative "something at stake" filter, long-press quick actions, and local backup export/import of preferences/porras. Primera Federación: ESPN does not publish it (esp.3 returns HTTP 400, verified 2026-12-22); TheSportsDB covers both groups partially (max 3 matches/day/group, top-5 standings per group), declared in the app, with legal watch options (FootballClub/FANPLAY TV paid for all matches, DAZN/Movistar Primera Federación channel for featured matches, regional broadcasters free only in their territory; FEF TV and LaLiga+ no longer carry it in 2026-27).

Important: ESPN's public scoreboard endpoint is undocumented and has no service-level guarantee. It may change or become unavailable. Automated tests validate mapping and failure handling, not live availability.

The Ver section contains a curated directory of official video portals and Spanish sports-radio destinations, plus per-match legal "Dónde verlo" guidance. These are links to broadcaster/platform websites, not guarantees that a particular match is being shown or narrated. The integrated media player accepts user-supplied direct HTTPS media URLs that the user is authorized to play. It supports browser-native video/audio controls, separate volume settings, optional combined video/radio playback and a manually adjustable radio delay. This delay is not automatic synchronization. Official broadcaster pages can optionally be opened in an in-app iframe, but many sites block embedding and iOS playback behavior varies; the external official link remains the fallback.

The PWA includes a service worker and an offline app-shell cache. Live provider data still requires a network connection. Installation, third-party API CORS behavior, notifications, iframe behavior and media playback must be verified in Safari on a real iPhone before claiming device-level compatibility.

## Data-provider limits

- ESPN's public site scoreboard endpoints are not a documented stable developer API; use as best-effort only.
- TheSportsDB free tier caps responses at 3 events and 30 requests/minute; ACB/EuroLeague coverage is therefore partial by design and declared.
- OpenLigaDB is community-maintained German football data and is not a universal or authoritative fixture source.
- OpenF1 supplies a meeting calendar in this integration, not live timing or telemetry.
- Jolpica rejects non-browser user agents (HTTP 403); the PWA's browser requests are unaffected.
- Browser-side caching is per installation, not a shared quota-control layer. A larger public deployment would need a compliant shared cache and a review of provider terms.

## Explicitly out of scope

Mi TV does not extract streams, bypass DRM, paywalls, geoblocks, private groups or other access controls. It does not activate paid APIs, subscriptions, a VPN or hosted infrastructure. An official portal listing does not establish that a specific event is available in the user's territory. The app does not claim that notifications work after iOS suspends or closes the browser/PWA.

## Deployment

The repository is public and the Vite build uses relative asset paths, so it can be served from the GitHub Pages project path (`/Mi-TV/`). Deployment is prepared for GitHub Actions: install with `npm ci`, run `npm test`, build with Vite, upload `dist/` as the Pages artifact and deploy it. In repository Settings → Pages, the source must be **GitHub Actions**.

## Where to watch

Event details include a legal “dónde verlo” section backed by editable data in `src/features/watch/watch-options.js`. It separates free, paid, highlights and “check this match” options, records territory and Spain access, and never claims that a competition is free worldwide. The free-to-air channel list is limited to TDTChannels; general community IPTV indexes are not included because inclusion there does not prove broadcast authorization in Spain.
