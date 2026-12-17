---
id: 0362
title: A jump or slide the game has already paid for can't also crash you on the same obstacle
status: shipped       # proposed | ready | in-progress | shipped | dropped
priority: P1
size: S
lens: player-feel
created: 2026-12-17
pr: 419
---

## Why
Playing a 12 s Endless run at 1280x720 and 844x390 (`?debug`, `startRace({mode:'INFINITE'})`)
showed "🔽 SLIDE UNDER! +3300 (x2)" and "💥 BLOCKED! HOLD DRIFT (S) TO SLIDE UNDER! x2" on screen
together: the same gate paid out *and* crashed the car. Cause (src/race-step.js ~1848-1905): an
obstacle overlaps the car over a window of Z, and `jumpedOver` / `slidUnder` are re-evaluated every
step. The first step that qualifies sets `ob.nearMissed` and pays; if the player lets go of drift
(or lands) while the car is still inside the overlap window, the next step falls through to the
`else` branch and applies the full rigid-body hit, with damage, a crash line and a combo break.
Paying for a move and then punishing it reads as a bug, and it is the worst moment of a skill
move: the player did the right thing. Pillar 2 (game feel) and pillar 3 (readable, fair).

## What
Once a jump or slide has been credited on an obstacle, that obstacle is cleared for the rest of
its overlap with this car. Mark it with its own flag (`ob.cleared = true` in the two credit
branches; do NOT reuse `nearMissed`, which the steer branch also sets for a *dodged* obstacle that
can still be steered back into) and skip the hit branch when it is set. A jump or slide that is
not yet credited still crashes as today. No change to the points, flux or sound.

Budget warning: `race-step-*.js` has ~60 B free of 23 kB (AGENTS.md § Budgets). Keep the diff to
a flag write and one extra condition; if it goes over, move something cold to race-late first.

## Acceptance criteria
- [ ] Unit/e2e: a `LOW_LASER_BAR` the player jumps (credited), then lands on while still inside the
      overlap window, takes no damage, shows no crash line and keeps the combo.
- [ ] Same for a `HIGH_LIGHT_GATE`: slide under (credited), release drift mid-overlap, no hit.
- [ ] An uncredited approach (never jumped, never slid) still takes the hit exactly as before.
- [ ] A dodged obstacle (steer branch) that the player then steers back into still hits.
- [ ] `race-step` chunk and main stay within budget (budget.spec).

## Test plan
New small spec (LESSONS 2026-12-07: don't extend a heavy spec) that drives the sim under `?debug`
to the moment: place the obstacle, set `GameState` y / drift, step, assert `ob.hitCount`, HP and
the announcer text. A unit test for the clearance rule is better if it can be extracted without
bytes. Re-run with the fix disabled to prove the test fails.

## Out of scope
Point values, the coach tips, set-piece obstacles, 3D-only rendering.
