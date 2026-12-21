---
id: 0373
title: Title screen billboards ghost behind the menu - a dark empty box at the phone's edge, faded DAILY CHALLENGE text under the VIEW pill
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-21
pr: 438
---

## Why
Scout play-through of the production build (2026-12-21, headless Chromium, `npm run preview`):
- 390x844 title: a dark rectangle with a half-cut round icon hangs in the sky at the right edge
  (about x 365-390, y 290-340), next to the PLAY button. It reads as a rendering glitch, not a board.
- 1280x720 title: the DAILY CHALLENGE board is drawn at low alpha right behind the VIEW 2D / 3D
  pill, so ghost letters sit under a control. Pillar 3 (readability): clutter is a bug, and the
  title is the first thing every player sees.
0366 fixed the same family of problem for the in-race start arch on portrait phones
(src/narrow-board.js); the title's attract road still draws boards through the plain 0203 fade.
Reference: the Game Accessibility Guidelines ask that text over busy backgrounds stays legible
(https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/
is the colour half; the contrast half is Xbox guideline 102,
https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102).

## What
On the title (status not PLAYING/GRID), a board is either fully on screen and clear of every
title control rect, or it is not drawn. Reuse the shape of `narrowFade` (pure, import-free, in the
title-row chunk) with the title control rects from src/layout.js, rather than a new system.
Touches src/narrow-board.js or src/board-fade.js and src/billboard-art.js. Race drawing must not change.

## Acceptance criteria
- [ ] Pure function (unit-tested): a board face clipped by the view edge, or overlapping any given control rect, returns 0 on the title; a clear one returns its normal alpha
- [ ] 390x844 and 320x568 title screenshots show no clipped or empty board shape beside PLAY
- [ ] 1280x720 title: no board text is visible under the VIEW pill or RACE FRIENDS pill
- [ ] Race boards are drawn exactly as before (existing board-fade, narrow-board and billboard tests unchanged and green)
- [ ] Chunk budgets held (3D view closure sits ~172 of 172 kB: all new code in the lazy title-row chunk)

## Test plan
New cases in the narrow-board/board-fade unit tests for the title rule; one e2e title screenshot
assertion is optional (boards are canvas pixels), so lean on the unit test and attach screenshots to the PR.

## Out of scope
Board art, the daily board's copy, era backdrops, in-race board fades.
