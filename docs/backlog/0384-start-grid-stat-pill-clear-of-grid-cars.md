---
id: 0384
title: Start-grid car-stat pill and roster strip never cover the rival cars
status: ready
priority: P2
size: S
lens: player-feel
created: 2026-12-26
pr:
---

## Why
Scout playthrough at 1280x720 (first seconds, still on the grid): the dark pill
"'88 Flux Coupe Gull-Wing · ALL-ROUNDER · SPD 6 · ACC 6 …" and the P1..P6 roster strip sit
at mid-screen, directly over the roofs and tail lights of the cars you are about to race.
The grid is the first image of every race and the strip hides it. Readability is pillar 3:
the information belongs beside the scene, not on it.

## What
Move the roster strip and stat pill (src/racestage.js / the grid-intro DOM in `index.html`
and its CSS) so their boxes do not intersect the rival car boxes on the grid, e.g. dock
them under the top HUD row or just above the bottom touch zone, whichever the
`GameState.carBox` data says is clear. Keep the single-announcement-channel rule.

## Acceptance criteria
- [ ] At 1280x720 and 390x844, on the grid, the roster strip and stat pill rects do not
      intersect the player car box or any rival car box.
- [ ] No overlap with the top HUD panels or touch pads (0021 zero-overlap probes pass).
- [ ] Still readable at 844x390 landscape phone (may collapse to the strip only).
- [ ] Main startup budget unchanged (CSS/lazy-chunk change only).

## Test plan
E2E: start a race, during the grid phase read `getBoundingClientRect` of both elements and
the car boxes exposed by the existing debug hook; assert no intersection at three viewports.

## Out of scope
Redesigning the roster content; the countdown itself.
