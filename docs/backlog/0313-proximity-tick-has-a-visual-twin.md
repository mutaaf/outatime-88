---
id: 0313
title: The traffic-about-to-hit-you tick has a visual twin: an edge glow on the side it comes from
status: ready
priority: P2
size: M
lens: accessibility
created: 2026-11-29
pr:
---

## Why
The proximity tick (0191, src/proximity-cue.js) is the only warning of a car about to clip you from the side or behind, and it is audio only; a grep of src/render, src/hud.js and src/race-flow.js finds no visual counterpart. Players on mute (0191's audit), with hearing loss, or on a loud bus miss it. The Xbox Accessibility Guideline 103 asks that key information come through more than one channel, and Game Accessibility Guidelines/Unity's guide suggest a directional marker for a sound that matters: https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/103 , https://unity.com/blog/video-game-accessibility-basics

## What
When `chooseCue` picks a threat, also set `GameState.proxSide` (-1 left, +1 right, 0 none) and its strength; a lazy draw (own tiny chunk fetched by race-late; the race step and main stay untouched) paints a soft 12% wide, 30%-alpha-max gradient on that screen edge, eased in 80 ms and out 200 ms, never over the HUD slots (use src/layout.js rects). One colour channel only, with a left/right *shape* (edge position), so it is not colour-only. Honour `prefers-reduced-motion` (no pulse, static strength) and the 0234 flash budget (it is a steady glow, never a flash). It shows only while Settings -> proximity is on, so players who turned the cue off get no clutter.

## Acceptance criteria
- [ ] A car about to hit from the left lights the left edge only, from the right the right edge only, and nothing when `proximity` is off
- [ ] The glow never overlaps a HUD rect from `hudRects()` at 1280x720 and 390x844 (portrait and landscape)
- [ ] No per-frame allocation (reuse one gradient/colour string per side)
- [ ] It follows the cue, not the audio state: shown while muted too
- [ ] race-step chunk size unchanged; the new chunk < 1 kB gz; `budget.spec.js` green

## Test plan
Unit test for the side/strength mapping (pure function). E2E `tests/e2e/prox-visual.spec.js`: drive a car beside the player via the existing test hooks, assert `GameState.proxSide`, take a pixel sample at each edge, assert left-only / right-only / none.

## Out of scope
A new sound, haptics, a setting of its own (it rides the existing proximity switch), the lane-guide tone's visual.
