---
id: 0319
title: The screen stays awake mid-race for gamepad and desktop players, not only on phones
status: ready
priority: P1
size: S
lens: accessibility
created: 2026-12-01
pr:
---

## Why
Scout run 2026-12-01: the Screen Wake Lock lives only in `src/touch/device.js`
(`createWakeKeeper`, created in `src/touch/bridge.js`), and the touch kit loads only on touch
devices or on a first touch. A player on a laptop, Chromebook, Steam Deck or console browser who
drives with a gamepad sends no keyboard or mouse input for minutes, so the OS can dim or sleep
the screen mid-race (the Gamepad API does not count as user activity everywhere). The race then
shows a black screen with the engine still running. Phones already avoid this; everyone else
does not. Reference: https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API
(the lock is released when the tab is hidden and must be requested again).

## What
Reuse `createWakeKeeper`. Importing it from `src/touch/device.js` would pull the touch kit, so
first extract it into its own import-free `src/wake-keeper.js`, which `src/touch/device.js`
re-exports unchanged. Add a tiny lazy chunk `src/wake-run.js`, fetched by
`race-late` (that chunk has ~22 B free: the fetch is one `import()` line), whose per-frame hook
calls `keeper.set(racing)` where `racing` is "a race is stepping" (not PAUSED, not results). It
does nothing when the touch kit already holds the lock (`bridge.js` keeps its own keeper; the
two must not both request). Silent: no UI, no text.

## Acceptance criteria
- [ ] On a non-touch desktop context a race start requests `navigator.wakeLock` `'screen'`; pause, results and the title release it
- [ ] Hiding then showing the tab re-requests it while racing, and never while paused
- [ ] On a touch context only one lock is ever requested (no double request)
- [ ] A browser without `navigator.wakeLock`, or a refused request, is silent: zero console errors
- [ ] `race-late` stays ≤ its 3 kB budget and main stays ≤ 57 kB gz (`budget.spec.js`)

## Test plan
Unit: `tests/unit/wake-keeper.test.js` with a fake `navigator.wakeLock` and `document` covering
set(true/false), visibilitychange, refused request, unsupported. E2E: stub `navigator.wakeLock`
via `addInitScript`, start a race, `racing(page)`, assert one request; pause, assert release.

## Out of scope
A setting to turn it off (the lock is released when the race isn't running); TV mode (`src/tv/pad.js` already has its own); changing the touch kit's keeper.
