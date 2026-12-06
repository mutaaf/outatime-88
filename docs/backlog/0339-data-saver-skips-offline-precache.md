---
id: 0339
title: Browser Data Saver is respected, so the 3.6 MB offline precache waits for a tap instead of running on mobile data
status: shipped
priority: P1
size: S
lens: performance
created: 2026-12-06
pr: 375
---

## Why
The service worker's `install` handler (`scripts/sw-template.js`) downloads everything the game needs
(about 3.6 MB: `du -sh dist` after `npm run build`) with several parallel fetches the first time the
page loads, whatever the connection. `grep -r "saveData\|navigator.connection" src scripts` finds
nothing, so a kid on a metered phone plan with Data Saver on pays for the whole game twice (once
for the page, once for the cache) before the first race. Chromium's `navigator.connection.saveData`
and the `Save-Data` request header exist for exactly this: the user told the browser "spend less
data" and the page should listen (https://web.dev/articles/optimize-css-and-js-for-save-data
describes the `saveData` check; MDN: https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation/saveData).
Offline play is a bonus feature, not a reason to ignore that choice.

## What
- `src/offline.js` `registerOffline`: when `navigator.connection?.saveData === true`, do not register
  the worker automatically. Chunks still load on demand through the normal HTTP cache.
- The title's offline pill (already shown by offline.js state) reads `SAVE DATA ON · TAP FOR OFFLINE`
  in that state; tapping it registers the worker (a deliberate opt-in) and then shows the normal
  progress and `READY FOR OFFLINE` states. An already-registered worker is never removed.
- Listen to `navigator.connection` `change`: if Data Saver is turned off mid-session, register then.
- No change to sw-template.js caching logic; no new network hosts.

## Acceptance criteria
- [ ] With `saveData` true (test stubs `navigator.connection`), no `sw.js` request is made on load and the pill shows the opt-in text
- [ ] Tapping the pill registers the worker; the pill then shows progress and `READY FOR OFFLINE`
- [ ] With `saveData` false or `navigator.connection` undefined (Safari, Firefox), behaviour is identical to today
- [ ] A browser that already has the worker keeps it and its pill state
- [ ] Pill text fits and stays tappable (>=44 px target) at 390x844 and 1280x720

## Test plan
Unit test in `src/offline.test.js` with a fake `navigator.connection` for the three states
(true, false, absent) and the `change` event. E2E: add an init script that defines
`navigator.connection = { saveData: true }`, assert no `sw.js` response, tap the pill, assert
registration.

## Out of scope
Throttling audio or 3D by connection type (0041 covers device-adaptive graphics); the `Save-Data`
header on the server side (`src/worker/` is frozen).
