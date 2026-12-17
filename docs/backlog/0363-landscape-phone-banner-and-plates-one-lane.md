---
id: 0363
title: On a landscape phone a crash line and a chain plate never stack in the middle of the road
status: shipped      # proposed | ready | in-progress | shipped | dropped
priority: P2
size: S
lens: player-feel
created: 2026-12-17
pr: 420
---

## Why
The 2026-12-15 LESSONS row (0354) left this open: "on landscape phones a near-miss chain plate
plus a coin plate (no crash line) can also reach the banner's slot". A 844x390 Endless run
(`?debug`, ArrowUp, 9 s) shows it live: "💥 BLOCKED! HOLD DRIFT (S) TO SLIDE UNDER! x2" with
"🎯 CHAIN-REACTION PHYSICS HIT! +1000" directly under it, two wide plates across the middle third
of a 390 px-tall screen, over the traffic the player is trying to read. Pillar 3: at speed the
player must parse the screen in a glance; one announcement channel, never two texts stacked.

## What
Extend the 0354 hold (src/announcer.js `blocked()` and its plate-position check) so that on
landscape phones (viewport height <= 430) any priority-1 banner is held while a chain or pickup
plate occupies its slot, and the reverse: a new plate waits for a showing crash line. Hold, never
drop: the entry keeps its freshness (LESSONS 2026-12-12). Desktop and portrait are untouched.

## Acceptance criteria
- [ ] At 844x390 and 740x360, with a chain plate and a coin plate up, a crash line is held until
      the plates fade; the two never overlap by rect (sample every frame for 3 s).
- [ ] The held crash line still shows afterwards (not dropped as stale) when it is < 4 s old.
- [ ] 1280x720 and 390x844 behave exactly as before (existing announcer specs stay green).
- [ ] No frame-time regression; no new per-frame allocation.

## Test plan
A small spec of its own (not crash-line-banner.spec.js: the flake guard repeats whole files).
Park the car and the traffic so only the plates under test exist (LESSONS 2026-12-15), force the
two texts, sample element rects each frame. Re-run with the hold disabled to prove it fails.

## Out of scope
Rewording the lines, desktop layout, the touch-pad clearances of 0254.
