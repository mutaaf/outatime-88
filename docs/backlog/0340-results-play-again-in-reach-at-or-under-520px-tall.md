---
id: 0340
title: PLAY AGAIN is below the fold on the Endless results card at 500 px tall (laptop windows and landscape phones)
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-07
pr: 377
---

## Why
0338 pinned the actions on wide cards from 521 px tall up; its own review left the shorter case open.
Scout probe (finish an Endless run with `__OT.finishRun()`, measure `#btnPlayAgain`):

| viewport | PLAY AGAIN rect | modal scroll |
|---|---|---|
| 1366x500 | 494-538 (bottom off screen) | 104 px |
| 932x430 (landscape phone) | 494-538 (bottom off screen) | 174 px |

At 932x430 the whole card is the right column with the initials form on the bottom edge and no sign
that the retry button exists below it. "One more run" must never need a scroll.

## What
Extend the 0338 sticky actions strip (src/styles.css, the `#gameOverModal` wide-layout rules) so it also
applies at `max-height: 520px` for wide screens, without matching portrait phones (0291's rule keeps
those). The strip must not cover the initials box, POST or the Share banner when scrolled to them.

## Acceptance criteria
- [ ] At 1366x500 and 932x430, `#btnPlayAgain` rect is inside `innerHeight` at scrollTop 0 after an Endless finish (and Arcade)
- [ ] Scrolled to the end, the strip does not overlap `#initialsInput`, POST or the Share banner
- [ ] Default focus and Tab order unchanged; 1366x600, 1280x720, 1024x560, 390x844 behave as before
- [ ] Buttons stay at least 44 px high (24 px floor for secondary per 0251)

## Test plan
Add the two viewports to the size list in tests/e2e/results-wide-reach.spec.js (same helper, both modes).

## Out of scope
Reworking the results content or the Share banner.
