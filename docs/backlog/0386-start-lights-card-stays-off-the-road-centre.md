---
id: 0386
title: The start-lights card shrinks to a slim strip so the grid, rivals and your car stay visible for the whole countdown
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-28
pr: 459
---

## Why
Scout run 2026-12-25, playing level 1 at 1280x720 (keyboard, 3D view): during the countdown the
lights card (`#rcLights`: two big lamps, the giant "2", and the rocket-start hint) is about
495x225 px, centred over the road at y 283-507. It hides the rivals' rear bumpers, the line-up
road and the horizon landmark for the 3+ seconds before GO, which is the one moment the player
studies the grid. Ticket 0111 slimmed the line-up (`#rcGrid`, test `gridShare <= 0.12`), but
nothing bounds the lights card itself. Readability pillar (AGENTS.md §1.3): the road behind a
prompt stays visible. Reference: Game Accessibility Guidelines, "Ensure no essential information
is conveyed by a part of the screen that blocks play" family of checks,
https://gameaccessibilityguidelines.com/basic/ .

## What
Restyle `#rcLights` (CSS in the race-stage styles, markup built by `src/racestage.js`) as one
horizontal strip: three lamps, the countdown number and the hint on a single row, anchored
above the player car's box (`GameState.carBox`) and below the line-up, with a translucent
backing. No change to timing, sounds, the launch window or the hint wording (`src/racecall.js`).

## Acceptance criteria
- [x] At 1280x720 and 390x844 the lights card's bounding box is <= 14% of the viewport height and <= 60% of its width
- [x] The card's box never intersects the player car's box (`carBox`) at either viewport
- [x] Lamps, number and hint all stay visible and >= 4.5:1 contrast; the hint is not truncated at 320 px wide
- [x] Rocket-start timing/judgement tests unchanged and green; `prefers-reduced-motion` unchanged
- [x] Zero-overlap layout specs (layout.spec.js, grid-banners.spec.js, grid-car-pill.spec.js, touch-layouts.spec.js) green

## Test plan
Extend `tests/e2e/ceremony.spec.js` next to the `gridShare` assertion: read `#rcLights` bounding
box and `carBox`, assert the height share, width share and no intersection, on desktop and the
390x844 phone describe. Screenshot both viewports into the PR body.

## Out of scope
The line-up chips, the finish ceremony, new start animations.
