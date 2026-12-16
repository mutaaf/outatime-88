---
id: 0358
title: Unplugging headphones or dropping a Bluetooth headset pauses a solo race instead of blasting the speaker
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-16
pr: 413
---

## Why
Scout run 2026-12-09: the race already pauses when the tab hides (0032), the window blurs
(0304) or the pad disconnects (0272), but not when the audio output changes. Every media app
pauses when the wired headphones come out or the headset disconnects, because the synthwave
score and engine then jump to the phone speaker at full volume on a bus, in a library or
asleep-partner bedroom, and the player is mid-run with a thumb on the pad. Web Audio does not
do this for us. The `devicechange` event on `navigator.mediaDevices` fires for output changes
without any permission prompt, and `enumerateDevices()` lists `audiooutput` entries without
labels, so a drop in the count is detectable
(https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/devicechange_event,
https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/enumerateDevices). Support is
partial (Chromium/Firefox yes, Safari limited), so it must be a silent enhancement.

## What
- A small main-bundle-light module (see 0115/0223/0285 headroom; keep it out of `main.js`)
  `src/output-watch.js`: if `navigator.mediaDevices?.addEventListener` exists, record the
  `audiooutput` count once after the first user gesture (inside try/catch), and on each
  `devicechange` re-count; when the count goes DOWN and a solo race is `PLAYING`, call the same
  `pause()` path `settings-ui.js` uses for blur. A count that goes up, or any rejection, does nothing.
- Never prompts, never reads device labels, never stores anything, no network.
- No effect in LIVE races or on the TV page, same exclusions as the blur pause.

## Acceptance criteria
- [x] Unit: a pure `shouldPauseOnOutputChange(prev, next, state)` returns true only for next < prev while a solo race plays; false for equal/greater counts, for LIVE mode and for a non-PLAYING status.
- [x] E2E (Chromium): stub `navigator.mediaDevices.enumerateDevices` to return 2 then 1 `audiooutput` entries and dispatch `devicechange`; the pause sheet opens. Returning to 2 entries does not resume or pause anything by itself.
- [x] E2E: with `mediaDevices` absent or `enumerateDevices` rejecting, no console error and the race keeps running.
- [x] No per-frame work; at most one `enumerateDevices` call per `devicechange`.

## Test plan
One unit test for the predicate, one very short e2e spec (stub, start a race with
`__OT.startRace`, fire the event, assert the sheet; well under 10 s per the CI-budget lesson).

## Out of scope
Resuming automatically on re-plug, Safari-specific route-change events, volume ducking.
