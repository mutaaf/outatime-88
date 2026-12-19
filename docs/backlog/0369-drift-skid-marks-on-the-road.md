---
id: 0369
title: A hard drift leaves skid marks on the road that scroll away behind you
status: shipped
priority: P2
size: M
lens: player-feel
created: 2026-12-19
pr: 431
---

## Why
Re-landed from stale scout PR #343 (old id 0320); premise re-checked on main 2026-12-19:
`grep -rniE "skid|tyre ?mark" src` finds only an unused, never-written `skidmarks: []` field in
`src/state.js`, so no road decal exists. Drifts and wall scrapes make tyre smoke
(`src/smoke2d.js`, 0133) but the asphalt stays clean: nothing on the road records that you slid.
Drift is the core skill, and a mark that stays put while the road flows past is a cheap, strong
cue of speed and of a slide you caused. Pseudo-3D racers draw such marks as road-anchored strips
placed by segment distance and lateral offset, then projected like any road object
(http://www.extentofthejam.com/pseudo/).

## What
A lazy chunk `src/skids.js`, reached through the 2D frame the way `smoke2d` is, so main gets only
a null-checked hook. A fixed ring buffer (about 96 entries, preallocated typed arrays: z, lateral
x, strength) is written by the race step while `tyreSmokeLevel(GameState)` (`src/smoke.js`) is
over a threshold, one entry per ~1.5 m of travel. The 2D road draw (`src/render/road.js`) draws
each visible entry as a thin dark quad pair at its road z, fading with age and distance, through
`projectPoint`. Allocation-free; static on the road, so no motion or flash concern; skipped at
graphics tier LOW (`gfxQ.particles`). The sim never reads it. Reuse or delete the dead
`GameState.skidmarks` field rather than leaving two. 3D view: out of scope.

## Acceptance criteria
- [ ] Holding a drift for 1 s at speed adds marks at the car's wheel offsets; driving straight adds none
- [ ] Marks stay at their road position as the car moves on (projected y changes, z does not)
- [ ] The ring is fixed size: 60 s of drifting allocates nothing per frame (unit test checks entry count and typed-array reuse)
- [ ] Marks draw under cars and sprites and never over the HUD
- [ ] Screenshots at 1280x720 and 390x844 show readable marks without clutter; frame-time probe within budget
- [ ] Main stays under its 58 kB gz budget (measure; it has little room); the new chunk is under 1.5 kB gz

## Test plan
Unit `tests/unit/skids.test.js`: ring write and wrap, threshold, fade by age, no growth. E2E in a
small spec of its own: force a drift via the debug hook, `nextFrames`, assert the mark count > 0
and a pixel difference in the road region against a no-drift run.

## Out of scope
3D view marks, marks on non-asphalt era surfaces, audio.
