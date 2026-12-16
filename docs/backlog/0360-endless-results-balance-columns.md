---
id: 0360
title: Endless results on desktop use the empty left column instead of a 700 px right column
status: shipped      # proposed | ready | in-progress | shipped | dropped
priority: P2
size: M
lens: player-feel
created: 2026-12-16
pr: 416
---

## Why
Scout run 2026-12-16 (re-landed from stale PR #387; re-measured on main), screenshot of an Endless results card at 1280x720: the two-column card
(`.results-card` grid) puts the badge, title and distance in the left
column and then nothing (the finish-order podium `#endPodiumBox` is empty in Endless), while
the right column stacks score, stats, three goal pills, three mission rows, the power-up
shop, initials and SHARE & CHALLENGE until the PLAY AGAIN row sits at y≈630 of 720. The left
~45% of the card is blank for ~500 px. Lessons 2026-12-06/07 already had to pin PLAY AGAIN
with `position: sticky` because this column is the tallest thing in the game; balancing it
removes the cause instead of patching the symptom, and makes the card feel designed, not
overflowing.

## What
Desktop/landscape Endless only (`GameState.mode === 'INFINITE'`): move the goal pills and
mission rows (`.end-goals`, `.end-missions`, or their actual wrappers in `index.html`) into
`.res-left` under the headline, leaving stats, shop, initials and share on the right. Pure
DOM re-parent at show time in `src/race-flow.js` (or a CSS `order`/grid-area rule if the
wrappers allow it); Arcade and phone-portrait layouts are untouched.

## Acceptance criteria
- [ ] At 1280x720 and 1366x600 an Endless results card has no column whose blank space is
      over 40% of the card height (today the left column is ~75% blank at 1280x720); right column height drops by at least the goals block.
- [ ] PLAY AGAIN stays fully on screen at 1366x600, 1366x500 and 740x560 (the sizes 0338,
      0340 and 0341 pinned) and at 390x844.
- [ ] Arcade results and the friend-challenge banner layouts are pixel-identical.
- [ ] Goal and mission text, ids and `aria` labels unchanged (existing selectors still work).

## Test plan
Extend the existing results-layout e2e that already measures PLAY AGAIN in Endless: add an
assertion that goals/missions are children of `.res-left` at >=900 px wide and of `.res-right`
below it. Screenshot before/after in the PR body.

## Out of scope
New results content, restyling the podium, anything in `src/worker/`.
