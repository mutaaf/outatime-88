---
id: 0380
title: A rival closing fast from behind shows a small chevron at the bottom of its lane
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-24
pr: 447
---

## Why
Today the only way to see who is behind you is the gap-behind readout in the HUD
(`src/hud.js`) or holding LOOK BACK for the rear mirror (`src/touch/mirror.js`). A rival
that is about to slam or pass is invisible on the road until it is already beside you, so
the threat is knowable only by reading a number at 120 mph. Xbox Accessibility Guideline 103
asks that any cue that matters be carried by more than one channel
(https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/103);
EA's F1 25 pairs its track-limit tone with a visual counterpart
(https://www.ea.com/games/f1/f1-25/accessibility). Here the cue is currently one channel
(a number), and it is a glance-cost, not a hearing, problem.

## What
In the 2D road pass, when a rival (or a patrol/pursuer) is within `CLOSE_BEHIND` world
units behind the player and closing (relative speed > 0), draw one small chevron at the
bottom edge of that body's lane, tinted with its strip colour, pulsing at most 2 Hz and
growing as the gap shrinks. At most one chevron at a time (nearest threat). Hidden in the
countdown, results, pause, and under `prefers-reduced-motion` it is drawn static (no pulse).
Allocation-free per frame; reuse the body lists the mirror already reads. Touches
`src/render/` (a new draw helper) and the race step's per-frame hook only.

## Acceptance criteria
- [ ] A unit test on a pure `rearThreat(player, bodies)` helper returns the nearest closing body behind, or null when none is closing or all are beyond `CLOSE_BEHIND`.
- [ ] The chevron is drawn in the closing body's lane and disappears once it is level or falls back.
- [ ] No more than one chevron is ever drawn, and none during countdown, results or pause.
- [ ] Reduced motion draws it static; the flash-budget probe is unaffected (no full-screen flash).
- [ ] It never overlaps the HUD strip, touch pads or the car at 390x844 touch and 1280x720 keyboard.
- [ ] Main's startup closure and race-flow stay within budget.spec (put draw code in a lazy chunk if needed; see docs/LESSONS.md 2026-12-23).
- [ ] No per-frame allocations (existing heap probe stays flat).

## Test plan
Unit: `tests/unit/rear-threat.test.js` for the helper (closing vs falling back, range edge, lane mapping). E2E: extend the race smoke to force a rival behind and assert the helper reports it and the draw-call counter shows exactly one chevron; reduced-motion variant asserts no pulse state.

## Out of scope
Audio cues, haptics, a visible rear-view for keyboard players, any change to rival AI.
