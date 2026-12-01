---
id: 0320
title: A hard drift leaves skid marks on the road that scroll away behind you
status: ready
priority: P2
size: M
lens: player-feel
created: 2026-12-01
pr:
---

## Why
Scout run 2026-12-01: driving a desktop race with the real build, drifts and wall scrapes
make tyre smoke (`src/smoke2d.js`, 0133) but the asphalt stays clean: nothing on the road
records that you slid. Drift is the core skill of the game (52 files touch it), and a mark that
stays put while the road flows past is the cheapest strong cue of speed and of a slide you
caused. `grep -ri "skid\|tireMark" src` finds no road decal at all. Pseudo-3D racers draw such
marks as road-anchored strips: see Lou's Pseudo 3d Page,
http://www.extentofthejam.com/pseudo/ (sprites and road decals are placed by segment distance
and lateral offset, then projected like any road object).

## What
A lazy chunk `src/skids.js` (imported through the 2D frame the way `smoke2d` is, so main only
gets a null-checked hook). A fixed ring buffer (e.g. 96 entries, preallocated typed arrays: z,
lateral x, strength) is written by the race step while `tyreSmokeLevel` or wall scrub is over a
threshold, one entry per ~1.5 m of travel. The 2D road draw (`src/render/road.js`) draws each
visible entry as a thin dark quad pair at its road z, fading with age and distance, through
`projectPoint`. Allocation-free. Honors `prefers-reduced-motion` only by drawing the same marks
(they are static on the road, no flashing); skipped at graphics tier LOW (`gfxQ.particles`).
The sim never reads it. 3D view: out of scope.

## Acceptance criteria
- [ ] Holding a drift for 1 s at speed adds marks at the car's wheel offsets; driving straight adds none
- [ ] Marks stay at their road position as the car moves on (their projected y changes, their z does not)
- [ ] Ring buffer is fixed size: 60 s of drifting allocates nothing per frame (unit test counts entries and checks typed-array reuse)
- [ ] Marks are drawn under cars and sprites, and never over the HUD
- [ ] Screenshots at 1280x720 and 390x844 show readable marks without clutter; frame-time probe within budget
- [ ] Main stays ≤ 57 kB gz; the new chunk < 1.5 kB gz

## Test plan
Unit `tests/unit/skids.test.js`: ring write/wrap, threshold, fade by age, no growth. E2E in a
render spec: force a drift via the debug hook, `nextFrames`, assert the chunk's mark count > 0
and a screenshot pixel diff in the road region vs a no-drift run.

## Out of scope
3D view marks; marks on era surfaces other than asphalt (e.g. snow tracks, a later ticket); audio.
