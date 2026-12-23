---
id: 0376
title: A backdrop billboard's text never reads through the progress strip and gap pill on the desktop grid
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-22
pr: 444
---

## Why
On a 1280x720 first-race grid (Clock Hollow 2026) the big backdrop sign "A NEW ROAD EVERY DAY"
sits exactly behind the race-progress strip and the "RIN +1.1s" / "0:00.0" pills: its letters
run through the strip and between the pills, so the top HUD has a second line of text under
it. Pillar 3 says one text channel at a glance; 0373 and 0374 already fixed the same family
of ghosting on the title and at screen edges, but not behind the in-race top HUD.

## What
Find the backdrop sign draw (`src/backdrop.js`, `src/billboards.js`, `src/board-fade.js`) and
fade a sign's face (as `board-fade.js` already does elsewhere) when its text rect overlaps
the top-HUD band (the strip plus gap pill plus timer box, measured from the DOM or the
existing HUD layout numbers). Reuse the existing fade helper; do not add a per-frame
`getBoundingClientRect` in the hot path (cache on resize / HUD relayout).

## Acceptance criteria
- [x] At 1280x720 on the first grid, no sign glyph is drawn inside the strip or pill boxes
      (sample the canvas under their rects: sign alpha is 0 there).
- [x] Signs that do not overlap the HUD are unchanged.
- [x] Holds at 390x844 and 844x390 and in the 3D view; honours reduced motion (no new motion). (Builder: e2e at all three sizes; the 3D view has no strip rule and its grid board stands well below the strip, checked by screenshot only. A 3D board rising into the strip would need its own ticket.)
- [x] No per-frame allocation added; perf probe within budget; backdrop chunk budget passes.

## Test plan
`tests/unit` for the overlap predicate (rect vs band); an e2e that loads the grid at 1280x720
and asserts the sign-alpha probe is 0 under the strip.

## Out of scope
Redesigning the HUD or the sign art, or moving the strip.
