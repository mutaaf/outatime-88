---
id: 0381
title: Each near-miss in a chain rings one step higher, and the ladder falls when the chain lapses
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-25
pr: 449
---

## Why
Today a near-miss chain is told by the score plate and multiplier only (`src/race-step.js`
near the `dodgeStreak` code); the sound of the 5th dodge is the sound of the 1st, so the
player has to look away from the road to know the chain is alive. Arcade racers and
rhythm games teach "streak is alive" by ear with a rising pitch ladder that resets on a miss;
game-feel writing calls this audio feedback that rewards sustained skill
(https://www.gamedeveloper.com/design/game-feel-the-secret-ingredient, general principle;
Game Accessibility Guidelines also ask that important state have a non-visual channel:
https://gameaccessibilityguidelines.com/). It also helps players on mute-less glances at the
road (pillar 3, readability) and costs no screen space.

## What
In the audio layer, give the near-miss/dodge chime a `step` argument: a pentatonic ladder
(8 steps, then hold at the top) mapped from `GameState.dodgeStreak`. Reset to step 0 when the
chain lapses or ends (crash). Logic lives in a lazy chunk (the race-step or the audio SFX
module that is already lazy); the main startup closure has only ~9 B free (docs/LESSONS.md
2026-12-23), so do not add code to `src/main.js`. Mono and mute settings stay honoured
(it is just a pitch change on an existing voice).

## Acceptance criteria
- [ ] Pure helper `chainStep(streak)` returns 0..7 and holds at 7; unit-tested.
- [ ] The chime for dodge N uses a strictly higher frequency than dodge N-1 up to step 7.
- [ ] The first dodge after a lapse or crash is back at step 0.
- [ ] No new audio nodes created per chime beyond the existing voice (no allocation growth).
- [ ] Works muted (no-op), mono, and with reduced motion on; budget.spec passes unchanged.

## Test plan
Unit test for `chainStep` (monotonic, clamped, reset on 0). E2E or unit with a stub
AudioContext asserting the oscillator frequency sequence for 3 consecutive dodges rises and
the one after a forced lapse is back at the base.

## Out of scope
New sound assets, music changes, changes to scoring or the multiplier.
