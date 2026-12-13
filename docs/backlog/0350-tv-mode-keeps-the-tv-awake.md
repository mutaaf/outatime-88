---
id: 0350
title: TV mode asks the TV browser not to sleep while a race or pairing screen is up
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-13
pr: 398
---

## Why
In TV mode (`?tv`, ticket 0175) the phone is the controller, so the TV browser sees no
keyboard, mouse or touch input for the whole race. TV and set-top browsers start their
screensaver or sleep timer on exactly that signal, so a long session can black out mid-race
while the phone is still steering. `src/touch/device.js` already has a tested
`createWakeKeeper()` (Screen Wake Lock) and `src/tv/pad.js` holds a lock on the phone, but
the TV page never requests one: `grep -n wake src/tv/tv.js` is empty, and the touch chunk
that owns the keeper only loads on touch devices. Reference: MDN Screen Wake Lock API
https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API (optional, local,
no network; unsupported browsers keep today's behaviour).

## What
In `src/tv/tv.js` `startTv()`, create a wake keeper (move `createWakeKeeper` into a tiny
shared module, e.g. `src/wake.js`, and re-export it from `src/touch/device.js` so the touch
code and its tests keep working) and call `set(true)` while the pairing screen or a race is
showing, `set(false)` when TV mode ends. Re-acquire on `visibilitychange` (the keeper
already does). Nothing is stored or sent. The TV chunk stays within its size budget.

## Acceptance criteria
- [ ] With `navigator.wakeLock` stubbed, `?tv` requests one screen lock after load and releases it when TV mode stops
- [ ] A rejected or missing `wakeLock` leaves TV mode working with zero console errors
- [ ] The existing touch wake-lock unit tests pass unchanged
- [ ] No new network request; chunk-size and main-bundle budgets still pass

## Test plan
Unit test on the shared keeper (already covered; keep green) plus an e2e in the TV spec that
injects a `navigator.wakeLock` stub via `addInitScript`, opens `?tv`, and asserts one
`request('screen')` call and a `release` after teardown.

## Out of scope
Fullscreen on TV, keeping the controller phone awake (already done in `src/tv/pad.js`),
desktop-keyboard races (the OS counts keyboard input as activity).
