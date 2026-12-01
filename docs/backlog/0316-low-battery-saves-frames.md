---
id: 0316
title: A phone below 20% battery (not charging) drops AUTO frame rate to 30 and says so once
status: shipped
priority: P1
size: S
lens: performance
created: 2026-12-01
pr: 340
---

## Why
Players are mostly on phones. FRAME RATE 30 (0302) already exists but is a setting a child
will never find while the battery is at 12%. Browsers that expose the Battery Status API
(Chromium on Android/desktop) let the game choose the cooler option on its own, for the
players who would otherwise lose the device mid-race. Reference:
https://developer.mozilla.org/en-US/docs/Web/API/Battery_Status_API (read-only, local,
no network; Safari and Firefox do not expose it, so it is a progressive enhancement).

## What
In `src/frame-cap.js` (pure) add `batterySaver({level, charging})` → true when
`level <= 0.2 && !charging`. A small effect in `src/main.js` (or a lazy module) calls
`navigator.getBattery?.()` once, listens for `levelchange` / `chargingchange`, and feeds
the result to the existing cap only while the setting is AUTO. An explicit FRAME RATE 30
or AUTO choice by the player is never overridden upward. On the first activation per
session show one line through the existing announcer channel: "BATTERY LOW — 30 FPS".
Nothing is stored or sent anywhere.

## Acceptance criteria
- [ ] `batterySaver` is true at 0.2/not charging, false at 0.21, false when charging
- [ ] With a stubbed `getBattery` at 0.15 and AUTO, the loop skips alternate frames
- [ ] With the stub charging, or `getBattery` undefined, behaviour is unchanged
- [ ] The notice appears once per session and never during the 3-2-1 countdown overlap
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no new network host

## Test plan
Unit test for `batterySaver` in the frame-cap test file; e2e stubs
`navigator.getBattery` via `addInitScript` and asserts the cap and the single notice.

## Out of scope
Thermal throttling detection, a battery readout in the HUD, any setting UI.
