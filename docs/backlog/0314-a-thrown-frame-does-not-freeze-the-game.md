---
id: 0314
title: A frame that throws no longer freezes the game: the loop keeps going and a persistent fault offers RELOAD
status: ready
priority: P1
size: S
lens: tech-health
created: 2026-11-29
pr:
---

## Why
`mainLoop` (src/main.js ~1458) re-arms itself with `requestAnimationFrame` only at its very end (line ~1510), and nothing in src or index.html registers `error` / `unhandledrejection` handlers (grep, 2026-11-28). So one exception in any frame (a renderer edge case, a hostile extension, a bad save field) stops the loop for good: a frozen screen with live audio and no way out except a manual reload, on a game kids play on phones. Invariant 1 (it must boot and stay playable).

## What
Re-arm first, work second: call `requestAnimationFrame(mainLoop)` at the top of the frame (keeping the early-return paths intact) or wrap the body in `try { ... } catch { fault() }`. `fault()` counts consecutive faulting frames: one-off faults are swallowed (the next frame runs normally); 30 in a row pauses a solo race and shows a small 'SOMETHING BROKE · RELOAD' sheet (reuse an existing sheet style and `focus-scope`), no data sent anywhere (no reporting, invariant 3). The counting and sheet live in a tiny lazy chunk fetched on the first fault; main only gets the try/catch hook (aim <= 60 B gz; free the bytes first per the 0285/0306 pattern if needed). Never swallow errors in tests: expose `window.__faults` only under `?debug`.

## Acceptance criteria
- [ ] A single injected throw in `renderScene` for one frame: the next frame draws and the race continues
- [ ] 30 consecutive throws: the sheet appears, has a focusable RELOAD button, and Enter reloads
- [ ] A race that never throws behaves identically (frame times within the perf probe budget)
- [ ] main <= 57 kB gz (`budget.spec.js`); no new network request
- [ ] Works at 1280x720 and 390x844

## Test plan
E2E `tests/e2e/frame-fault.spec.js`: under `?debug`, monkey-patch a render function to throw once, then for 30 frames; assert `requestAnimationFrame` kept running (frame counter advances), the sheet shows only in the second case. Unit test for the consecutive-fault counter (pure).

## Out of scope
Reporting errors to a server; fixing whatever caused a fault; the Worker.
