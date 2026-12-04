---
id: 0331
title: A blocked Gamepad API (embedded page, strict privacy mode) no longer throws on every frame
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-04
pr: 363
---

## Why
`navigator.getGamepads()` throws a `SecurityError` when the page is embedded in an iframe
without the `gamepad` permission, or when a privacy setting blocks it. Scout injected exactly
that (an init script making `getGamepads` throw) on a 390x844 phone context: the race still
runs, but the page logged 112 uncaught errors in 14 s. They come from the menu gamepad poll
in `src/home.js` (`pollPad` calls `navigator.getGamepads()` bare at ~line 214, and the
`navigator.getGamepads ? overPanel() : null` checks at ~254) which re-arms itself every
frame and throws every frame. Other call sites (`input.js`, `pad-pause.js`, `pad-glyphs.js`,
`controls-ref.js`, `frame-fault.js`) already wrap the call in try/catch, so the wrapping is
inconsistent, not a decision. Invariant 1 wants zero console errors; an error storm also
buries real faults in any bug report. Reference for the failure mode:
https://developer.mozilla.org/en-US/docs/Web/API/Navigator/getGamepads (SecurityError when
blocked by Permissions Policy).

## What
One tiny shared reader, e.g. `readPads()` exported from `src/input.js` (already in main):
returns the pad list or an empty array, never throws. Replace the bare calls in
`src/home.js` (and any other unguarded call `grep -rn getGamepads src` finds outside
try/catch) with it. Stay allocation-free: `getGamepads()` already allocates, so call it no
more often than today. Behaviour with a working pad must not change. No new chunk: main is
near its 57 kB gz limit, so the helper must be a few lines and may replace code.

## Acceptance criteria
- [ ] With `navigator.getGamepads` throwing, the title, an Endless race, the pause sheet and the results card load and play with zero `pageerror` events and zero console errors (other than the preview-only 404s)
- [ ] With a working (stubbed) pad, menus still navigate and the race still reads the pad (existing pad specs green)
- [ ] `grep -rn "getGamepads()" src` finds no call outside the shared reader or a try/catch
- [ ] Main JS stays under its 57 kB gz budget

## Test plan
New e2e `tests/e2e/pad-blocked.spec.js`: `addInitScript` makes `getGamepads` throw a
`DOMException('...', 'SecurityError')`; record `pageerror`; open the title, start a race,
wait with `racing(page)`, pause, resume; assert no page errors. Unit test for the reader
(throws -> `[]`, missing API -> `[]`, normal list passes through).

## Out of scope
Gamepad features, glyphs, remapping, and the embedding/iframe question itself.
