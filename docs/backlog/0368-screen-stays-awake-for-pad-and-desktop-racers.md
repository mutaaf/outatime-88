---
id: 0368
title: The screen stays awake mid-race for gamepad and desktop players, not only on phones
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-19
pr: 430
---

## Why
Re-landed from stale scout PR #343 (old id 0319), updated for 0350. On main the wake keeper
(`createWakeKeeper`, `src/wake.js`) is created only by the touch kit (`src/touch/bridge.js`, touch
devices only) and TV mode (`src/tv/tv.js`). A player on a laptop, Chromebook, Steam Deck or
console browser who drives with a gamepad sends no keyboard or mouse input for minutes, and the
Gamepad API does not count as user activity everywhere, so the OS can dim or sleep the screen
mid-race while the engine runs. Phones and the TV already avoid this; everyone else does not.
Reference: https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API (the lock is
dropped when the tab is hidden and must be requested again; `wake.js` already does that).

## What
`src/wake.js` is already import-free. Add a tiny lazy chunk (e.g. `src/wake-run.js`) fetched by
`race-late` (re-measure its headroom first; it was 22 B free, so the hook must be one `import()`
line, or ride an existing small chunk such as the one `race-late` already fetches for
`era-chrome-run`). Its per-frame hook calls `keeper.set(racing)`, where `racing` means a race is
stepping (not PAUSED, not results, not the title). It does nothing when the touch kit already
holds a keeper (touch context) or in TV mode, so a lock is never requested twice. Silent: no UI.

## Acceptance criteria
- [x] On a non-touch desktop context a race start requests `navigator.wakeLock` `'screen'`; pause, results and the title release it
- [x] Hiding then showing the tab re-requests it while racing, never while paused
- [x] On a touch context only one lock is ever requested
- [x] A browser without `navigator.wakeLock`, or a refused request, is silent: zero console errors
- [x] `race-late` stays at or under 3 kB gz and main under its budget (`budget.spec.js`)

## Test plan
Unit: reuse the fake-`navigator` pattern of the existing wake keeper tests, covering the new glue
(set on race start/pause/finish, no second request with a touch keeper). E2E in its own small
spec: stub `navigator.wakeLock` via `addInitScript`, start a race, `racing(page)`, assert one
request; pause and assert the release.

## Out of scope
A setting to turn it off; changing TV mode or the touch kit's keeper.
