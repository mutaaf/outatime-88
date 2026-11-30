---
id: 0313
title: One thrown error in a frame must not freeze the game for good
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-11-30
pr: 335
---

## Why
`mainLoop` (src/main.js ~L1471) calls `requestAnimationFrame(mainLoop)` only at its END (~L1524).
Any exception earlier in a frame (a lazy chunk that resolved half-initialised, a bad value from a
stale save, a rare renderer edge case) stops the loop forever: the canvas freezes on the last frame,
the HUD stays up and every button still looks alive, with no message. The page has no global
`error` / `unhandledrejection` handler either (grep of `src/` and `index.html`). One bug in one rare
frame should cost a frame, not the session, and a player who hits a real bug should get a way out
(not a frozen race). Reference: MDN `requestAnimationFrame` notes that the callback must schedule
the next frame itself: https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame

## What
In `mainLoop`, schedule the next frame FIRST (or wrap the body in try/finally) so a throw cannot
break the chain, and count consecutive failing frames. After 30 in a row (half a second of nothing
but errors), stop stepping the sim, pause the race if one is on, and show a one-line `role="alert"`
card: "Something went wrong. [RESTART] [TITLE]" (RESTART reloads, TITLE returns to the title). A
single bad frame is swallowed with `console.error` once (rate-limited) so e2e still sees it.
Keep it in the smallest possible form in main (< 150 B gz); put the card markup/wording in a lazy
chunk fetched only on failure. No telemetry, no network call.

## Acceptance criteria
- [ ] A forced one-frame throw (test hook under `?debug`) does not stop the next frame: frames keep advancing
- [ ] 30 consecutive throws show the alert card; RESTART and TITLE both work by keyboard, touch and pad
- [ ] The race is paused (not continuing to sim) while the card is up; best time and save are untouched
- [ ] A normal run adds no per-frame allocation (check `try/finally` leaves the hot path alloc-free)
- [ ] main.js gz delta recorded in the PR; budget.spec passes at 390x844 and 1280x720

## Test plan
E2E in `smoke.spec.js` or a small new spec: `page.evaluate` patches a render function (via the
`?debug` handle) to throw once, then asserts `frames` still increments; patch it to always throw and
assert the alert card, then click TITLE and assert the title is back. Unit: not needed.

## Out of scope
Reporting errors anywhere (no analytics, ever). Fixing whatever the underlying bug is.
