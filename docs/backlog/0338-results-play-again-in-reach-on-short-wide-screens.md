---
id: 0338
title: Desktop results card strands PLAY AGAIN below the fold at laptop heights, beside an empty left column
status: shipped
priority: P1
size: M
lens: player-feel
created: 2026-12-06
pr: 372
---

## Why
0291 pinned PLAY AGAIN on portrait phones; the wide two-column results card was left alone. Scout
probe: finish a race, then measure `PLAY AGAIN` against the viewport (`#gameOverModal` scrolls:
scrollHeight 749-752 px at every size tried).

| viewport | PLAY AGAIN bottom | result |
|---|---|---|
| 1280x720 | 663 | visible, but GARAGE / LEVELS are below the fold |
| 1366x600 | 666 | off screen, needs a scroll to find |
| 1024x560 | 666 | off screen |

Meanwhile the left column holds only the title, a tip and one line ("5,285 m · TIER 2") and is
empty for 400 px (screenshot at 1366x600: everything the player acts on is crammed into the right
column, the Share banner is cut in half by the bottom edge). "One more run" is the arcade loop, and
the primary button is the one thing that must never need a scroll. Arcade UX guidance: put the retry
action where the eye lands first, never behind a scroll
(https://www.nngroup.com/articles/sticky-headers/, persistent controls reduce scrolling).

## What
On wide layouts (the cases 0291's portrait rule does not match) make the action row reachable without
scrolling. Either (a) move `.end-actions` (PLAY AGAIN / HOME / RANKS / NEXT) into the empty left
column under the best-run line, or (b) apply the same sticky bottom strip as 0291 to the wide layout.
Pick (a) if the left column has room at 1024x560, otherwise (b). CSS-first (src/styles.css, the
`#gameOverModal` blocks near line 990); touch markup in index.html only if (a) needs a wrapper.
`end-actions-2` (GARAGE / LEVELS) may stay in the flow. Keep the default focus rule unchanged.

## Acceptance criteria
- [ ] At 1366x600, 1280x720 and 1024x560, PLAY AGAIN's rect is inside the viewport at scrollTop 0 after a finished race
- [ ] The strip or column never covers the initials input, POST, or the Share banner (scroll to each and compare rects)
- [ ] Tab order and default focus (initials first when none saved, else PLAY AGAIN) unchanged
- [ ] 390x844, 320x568 (0291 behaviour) and 844x390 unchanged
- [ ] NEXT button, when a level unlocked, still fits in the row at 1024 wide

## Test plan
Extend the 0291 e2e (find it with `grep -l "PLAY AGAIN" tests/e2e`) or add tests/e2e/results-wide-reach.spec.js:
finish a race (use the existing helpers) at the three sizes, assert the rect is inside `innerHeight`,
then scroll the modal to the end and assert no overlap with the initials and Share rects.

## Out of scope
Reordering or removing results content, wording of missions, the Share banner design.
