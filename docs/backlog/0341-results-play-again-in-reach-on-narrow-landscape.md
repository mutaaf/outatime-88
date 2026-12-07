---
id: 0341
title: PLAY AGAIN is 160 px below the fold at 740x560 (one-column results card, no sticky strip)
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-07
pr: 378
---

## Why
Between the phone-portrait strip (0291) and the two-column strip (0338) sits a gap: a 521-759 px wide
landscape window (small tablet split view, resized desktop window) gets one column and no strip. Probe
at 740x560, Endless finish: `#btnPlayAgain` rect 675-723 with innerHeight 560 and 245 px of modal
scroll. 600x800 Arcade is fine (740-788 in an 800 px viewport) but sits right on the edge.

## What
Apply the sticky bottom actions strip in the one-column layout at every width, not only on phone
portrait, by widening the media query that 0291 uses (src/styles.css, `#gameOverModal` blocks).

## Acceptance criteria
- [ ] At 740x560 and 640x480 `#btnPlayAgain` is inside `innerHeight` at scrollTop 0 (Endless and Arcade)
- [ ] The strip never covers initials, POST or the Share banner when scrolled to them
- [ ] 390x844, 320x568, 844x390, 1024x560 and 1280x720 unchanged

## Test plan
Add 740x560 and 640x480 to tests/e2e/results-wide-reach.spec.js.

## Out of scope
Content changes to the card.
