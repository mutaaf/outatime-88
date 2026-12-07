---
id: 0342
title: Title road — pickups keep the same clear gap as traffic (no 300 px coins over the hero car)
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-07
pr: 380
---

## Why
Scout run 2026-12-07, 1280x720 title, 8 frames 3.5 s apart: coins, flux cores and NOS
canisters from the attract road grow to 150-300 px as they pass the camera. In four of
eight frames one covers the hero car, the `LEVEL UP FOREVER` / `RACE THROUGH TIME`
taglines or the corner icons (a gold star coin ~300 px wide beside the car; a NOS bubble
over the left tagline). Ticket 0192 keeps traffic, obstacles and props at least
`TITLE_GAP` ahead of the hero car (`src/title-frame.js`) but never covered pickups, which
are track items. Pillar 1 (title with attitude) and pillar 3 (clutter is a bug): the
title should show the car and the wordmark, not a coin the size of a wheel.

## What
Extend the title cruise so pickups (and any other drawn track items such as signs the
planner put on the road) obey the same keep-out as bodies: while `S.status === 'TITLE'`
skip drawing items nearer than `TITLE_GAP` ahead of the hero car, or fade them out by
the same distance. Do not mutate race items (a race start re-inits the track anyway). Touches
`src/title-frame.js` plus the one draw-path guard for items; do not restructure the
renderer. 3D view included if it draws items on the title.

## Acceptance criteria
- [x] On the title no pickup is drawn nearer than `TITLE_GAP` ahead of the hero car (unit test on the pure rule)
- [x] Across 8 title screenshots 3.5 s apart at 1280x720 and 390x844, no pickup sprite is wider than 80 px (e2e measures the sprite via a debug hook, or screenshots noted in the PR)
- [x] Races are unchanged: pickups draw and collect exactly as before (existing pickup tests green)
- [x] Reduced motion keeps the same rule

## Test plan
Extend `tests/unit/title-frame.test.js` with an item list nearer/farther than the gap;
one e2e title check that no near item is drawn.

## Out of scope
Pickup halo size in races (0235), title tagline layout (0275), traffic keep-out (0192).
