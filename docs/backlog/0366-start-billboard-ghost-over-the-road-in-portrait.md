---
id: 0366
title: The first billboard ghosts across the road as a giant translucent band on portrait phones
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-18
pr: 427
---

## Why
Pillar 3 (readability: clutter is a bug). Scout probe 2026-12-18 (built `main`, headless
Chromium, 390x844 touch, Enter twice to start, frames at ~1.2 s and ~3.6 s): while the car
covers the first 30 to 40 m, the DAILY CHALLENGE board is drawn so close that it spans the
whole 390 px width and about a quarter of the height (y 365 to 465), washed out at low alpha,
with its text clipped ("DAILY CHALLENG", "A NEW ROAD EVERY D"). It sits right over the
vanishing point, where the rivals and the first obstacles appear. It reads as a rendering
glitch, not set dressing. Landscape and desktop do not show it this large.

## What
In `src/billboards.js` / `src/board-fade.js` (the near-camera and edge fade; see the
existing 0200 near-traffic fade and 0203 board fade), cap a board's drawn width on views
narrower than 500 px (for example to 60% of the canvas width) and fade it out fully before
it crosses that cap, instead of ghosting at partial alpha. Render-only: no change to
sim, scoring or impression counting (a board faded out is not counted as viewed).

## Acceptance criteria
- [ ] At 390x844 during the first 100 m of a race, no board is drawn wider than 60% of the
      canvas, and none is drawn with alpha in the muddy 0.05 to 0.5 band over the road
      centre (it is either clearly a board or gone).
- [ ] At 1280x720 and 844x390 a board is drawn exactly as before (pixel-identical sprite
      size and alpha in the existing `near-fade.spec.js` and `board-fade.spec.js` cases).
- [ ] Ad impressions still only count boards that were fully legible (`boards.spec` green).
- [ ] No frame-time regression; bundle budgets unchanged (`npm run check:fast`).

## Test plan
Extend `tests/e2e/board-fade.spec.js`: record every board `drawImage` at 390x844 for the first
100 m (same capture approach as `near-fade.spec.js`) and assert the width cap and the alpha
band. Add a pure unit case in `tests/unit` for the new cap function in `board-fade.js`.

## Out of scope
New board art, changing the ad rotation, or the title-screen backdrop sign (0274).
