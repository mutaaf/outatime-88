---
id: 0374
title: The 2026 backdrop's fire-company ghost emblem is cut in half by the right edge of a portrait phone - draw landmarks whole or not at all
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-21
pr: 441
---

## Why
Scout play-through of the production build (2026-12-21, `npm run preview`, headless Chromium): on
the 390x844 title, a dark box holding a half-cut white disc with a green ghost hangs in the sky at
the right edge (about x 365-390, y 300-345), beside the PLAY button. It reads as a rendering
glitch on the first screen every phone player sees. 0373 traced it (LESSONS 2026-12-21) to the
2026 era backdrop, not to road boards: it is the "HOOK & LADDER 8 / PARANORMAL DIV." shop in
`src/scenes/s2026.js` (a ghost-in-a-jar emblem at `cx + 26u`), a static parallax layer whose
tile is wider than a 9:19 screen, so the building's right half falls off the view. 0373 listed it
out of scope. Apple's layout guidance says decorative backgrounds should bleed to the edges but
anything the player is meant to read should be whole: https://developer-rno.apple.com/design/human-interface-guidelines/foundations/layout

## What
On narrow portrait views, make the backdrop's emblem shops either fully visible or have their
emblem skipped. Simplest: in `s2026.js` pass the shop's emblem callback only when the building's
x-extent at the title's scroll offset lies inside the view, or nudge `focus` / the shop's `cx`
offset so the fire company sits inside a 9:19 frame. Check the other eras' scenes
(`s1955`, `s1985`, `s2015`, `s2061`, `s2088`) with the same screenshot sweep and fix any that
show a half-cut emblem. Touches `src/scenes/*.js` and, if needed, `src/scenes/stage.js` only.

## Acceptance criteria
- [x] 390x844 and 360x780 title screenshots show no half-cut disc, sign or emblem at either screen edge (crop x>340 and x<50, y 250-400 and compare)
- [x] 1280x720 and 844x390 title backdrops are unchanged (same pixel hash for the 2026 backdrop at those sizes, or a visual diff under 0.5%)
- [x] The fire-company building and its sign text are still drawn whole where they fit
- [x] Backdrop render stays within the existing backdrop-quality and frame budgets; no new per-frame allocation

## Test plan
Extend `tests/unit/backdrop-quality.test.js` (or add a scene test) to build the 2026 scene at a
390x844-derived size and assert no emblem rect crosses the tile's visible window; one e2e title
screenshot at 390x844 asserting the sampled edge crop has no emblem colours (#f4f4f5 / #86efac).

## Out of scope
Redesigning the backdrop, other eras' art, and IP wording of the signs (see 0189).
