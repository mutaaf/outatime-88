---
id: 0317
title: After 30 minutes of play the results card suggests a stretch break (never mid-race)
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-01
pr: 341
---

## Why
The players are often kids on a shared tablet, and the game is built to be "one more
run". A gentle, dismissible nudge between races is a wellbeing courtesy, and a repetitive
fast-motion game benefits from it for comfort too. Guidance on breaks and play time:
https://gameaccessibilityguidelines.com/ (see the "Provide pause / breaks" guidance).
No tracking: the timer lives in memory for the tab only.

## What
Track accumulated in-race time in memory (not saved). When a results card opens and the
total passes 30 minutes, add one line under the actions: "30 MIN OF RACING — STRETCH BREAK?
YOUR PROGRESS IS SAVED" with a SAVE & REST button (to the title) and the normal PLAY AGAIN
still primary. Show again only after another 30 minutes. Touches the results UI
(`src/results-ui.js`) and a tiny pure helper `src/break-nudge.js`.

## Acceptance criteria
- [ ] Helper returns false under 30 min, true at 30 min, then false until 60 min
- [ ] The line never appears in a race, the grid or the pause sheet, only on results
- [ ] PLAY AGAIN stays the default focus; the line is announced politely (aria-live)
- [ ] Text is at least 10px and 4.5:1 contrast at 390x844 and 1280x720
- [ ] Nothing is written to localStorage

## Test plan
Unit test for the helper with a fake clock; e2e fakes the clock past 30 minutes and
checks the line on results and its absence at 29 minutes.

## Out of scope
Parental controls, play-time limits, any server or account feature.
