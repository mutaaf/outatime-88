---
id: 0387
title: A pickup's glow disc caps its on-screen size so it never swallows a rival car in the 3D view
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-28
pr: 460
---

## Why
Scout run 2026-12-25, 1280x720 3D view, level 1: a pickup beside the rival lane drew its
`PICKUP_GLOW` billboard (a 3x3 world-unit plane scaled 1.3x, `src/render3d/view.js` ~line 576)
at roughly 150 px across and covered the wheel and half the body of the rival next to it.
At 120 mph the player must parse the screen in a glance (§1.3 Readability): a collectable
should read as a collectable, not occlude the threat beside it.

## What
Clamp the glow's projected size: scale it down with proximity once its projected width would
exceed ~90 px at 1280x720 (use camera distance; no per-frame allocation, reuse the existing
vectors), and draw it behind cars (render order / depthTest) so rivals always read over it.
Keep the pickup itself and the collect radius unchanged. 3D closure has ~0 headroom (172 kB
budget, see 0353): keep the change a few dozen bytes, measure with `budget.spec.js`.

## Acceptance criteria
- [ ] A pickup's glow projects <= 90 px wide at 1280x720 at every distance (unit test on the pure scale function)
- [ ] A rival car's pixels are drawn over a glow that overlaps it (render-order check or screenshot test)
- [ ] Collect radius, pickup values and the 2D view are unchanged
- [ ] `budget.spec.js` green; no per-frame allocation added (alloc probe)

## Test plan
Extract the clamp as a pure function in `src/render3d/` with a unit test (distance -> scale,
monotonic, capped). Screenshot in the PR at the near-pickup moment.

## Out of scope
Pickup art redesign, the 2D view's pickups, other props.
