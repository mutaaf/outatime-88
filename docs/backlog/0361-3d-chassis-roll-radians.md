---
id: 0361
title: The 3D view rolls the body by radians, not degrees, so cornering lean actually shows
status: shipped        # proposed | ready | in-progress | shipped | dropped
priority: P2
size: S
lens: player-feel
created: 2026-12-16
pr: 417
---

## Why
`GameState.chassisRoll` is a spring in **radians**: `race-step.js` rests it at
`lateral.load * 0.09` (about 5 degrees at full load) and `src/render/player.js` adds it to the
2D rotation as radians. `src/render3d/view.js` (lines ~896 and ~978) multiplies the same value
by `DEG` as if it were degrees, so in 3D mode a full-load corner rolls the body by ~0.09 degrees:
the car stays flat where the 2D car leans, and side-hit wobbles (roll velocity kicks of 16-22)
barely register. The 2026-12-15 LESSONS row flagged it for the Scout. Pillar 2 (game feel):
the lean into a corner is half of what makes a turn feel physical.

## What
In `src/render3d/view.js` treat `chassisRoll` as radians (drop the `* DEG` on that term in both
places), then retune the 0.6 and 0.35 factors so the visible lean peaks near 6-8 degrees in a
hard corner and a side-slam wobble stays under ~15 degrees. `stuntSpinAngle` stays in degrees.
The lazy 3D view is within ~60 B of its budget (LESSONS 2026-12-07): the change must not add
bytes; it removes a multiply, so expect it to be neutral. No change to the 2D renderer or sim.

## Acceptance criteria
- [ ] Unit/e2e (`?debug`, 3D mode): setting `GameState.chassisRoll = 0.09` rotates the player car mesh by 4-6 degrees about its roll axis; `0` is flat.
- [ ] A hard corner on a 3D run shows a lean in a before/after screenshot pair in the PR body.
- [ ] A side-hit wobble never rolls the 3D car past 20 degrees.
- [ ] `budget.spec` passes with the 3D view chunk not larger than on main.
- [ ] 2D render and sim values are unchanged (balance harness untouched).

## Test plan
Small new spec of its own (LESSONS: never extend a heavy spec): switch to 3D with
`__OT.setView`, force `chassisRoll`, read the car mesh rotation, assert degrees.

## Out of scope
Retuning the spring constants in race-step.js, camera roll, tilt.
