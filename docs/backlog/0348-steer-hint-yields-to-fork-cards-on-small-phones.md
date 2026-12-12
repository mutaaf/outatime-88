---
id: 0348
title: The "THUMB HERE TO STEER" prompt never sits on the fork cards on small phones
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-12
pr: 395
---

## Why
Scout play-through (headless Chromium, 320x480 touch, `?debug`, fresh profile,
`window.__OT.startRace({mode:'INFINITE'})` + ArrowUp, sampling every 250 ms): on a first
race the steer prompt `.steer-hint` ("👍 THUMB HERE TO STEER") and `#forkChoiceBanner` /
`#forkLeftCard` / `#forkRightCard` overlap for ~0.5 s; in the screenshot the prompt covers
the left card's "SKY-LOOP" label. The fork cards are the most time-critical text on screen
(pillar 3: one channel, clutter is a bug); 0347 fixed announcer vs cards, but the steer
prompt is a third channel it did not cover. 320x480 is the smallest phone viewport we claim
(small iPhone SE class, or any phone at large system zoom); 360x640 and 390x844 were clean.

## What
When the fork cards are showing (`GameState.forkCue`), the steer prompt is hidden (or, if it
is the first thing the player must read, the cue is held until it has faded, never past the
fork decision point; pick the simpler). Apply it in the HUD/layout code that places
`.steer-hint` (see `hintSpot` in `src/touch/layouts.js`, `HINT_W/HINT_H` in
`src/touch/touch-ui.js`) rather than adding a new global rule. Keyboard and pad hints
(`.hint-keys`, `.hint-pad`) follow the same rule since they share the element.

## Acceptance criteria
- [x] At 320x480 touch, over a scripted 25 s Endless run on a fork track, no sampled frame has `.steer-hint` visible and any of `#forkLeftCard` / `#forkRightCard` / `#forkChoiceBanner` visible with overlapping boxes
- [x] The prompt still shows on the first race before any fork (it is not removed)
- [x] Fork cue timing is unchanged
- [x] Works at 390x844 touch and 1280x720 keyboard/mouse
- [x] No frame-time regression; no new main-bundle bytes beyond the 57 kB budget (put glue in an existing lazy chunk)

## Test plan
Unit: the pure rule (fork cards up → prompt hidden) in tests/unit. E2E: add the 320x480
overlap sample to an existing light spec (not offline/compete/live: see LESSONS 2026-12-11),
`racing(page)` + `simWait` waits, no `waitForTimeout`.

## Out of scope
Redesigning the prompt, other viewports, the LEVEL UP badge.
