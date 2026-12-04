---
id: 0332
title: Settings → PACE: slow the whole race to 80% or 60% for players who need more time (practice, not ranked)
status: shipped
priority: P2
size: M
lens: accessibility
created: 2026-12-04
pr: 364
---

## Why
The game has difficulty (rival pace and damage) and a co-pilot, but nothing that gives a
player more *time*: at 100+ mph the road, signs and traffic all arrive at a fixed rate. The
Game Accessibility Guidelines list "include an option to adjust the game speed" as a basic
motor and an intermediate cognitive item, for players who need more time to react or to
process the screen:
https://gameaccessibilityguidelines.com/include-an-option-to-adjust-the-game-speed/ .
Racing games such as F1 24 ship assists and proficiency presets for the same reason
(https://www.ea.com/able/resources/f1-24). Kids, motor-impaired players and first-timers on a
phone are all in this game's audience. It is cheap here: the sim is a fixed 120 Hz step, so
scaling the wall time fed to the clock changes how fast play runs without touching sim maths.

## What
A `pace` setting (`src/settings.js`: `'100' | '80' | '60'`, default `'100'`, junk reads as
`'100'`) with a three-button row in the settings panel (lazy settings-panel chunk, next to
difficulty). In `main.js` mainLoop, `simClock.advance(frameSeconds * pace)` for a solo race
only (not live rooms, not TV mode, not the daily). The sim step, physics and the server's
run recompute never see a different dt. Audio and effects follow the sim, so engine pitch
and music tempo stay tied to speed, not to pace. A run at pace below 100 is **practice**:
the results card says "PRACTICE PACE — NOT POSTED" and does not post to the leaderboard
(client-side skip in `src/results-ui.js`; do not touch `src/worker/`), but progress, flux and
medals are saved as normal. The HUD shows a small "80%" chip beside the timer while it is on.
Keep `main.js` to the one-line scale and the chip's hook; put the rest in a lazy module.

Shipped note: the practice skip lives in main's run getter (`postableRun`), not in `src/results-ui.js`,
which had ~34 B of its 6 kB budget left. The 3D view's effects still animate on wall-clock time.

## Acceptance criteria
- [ ] Default is 100 and a fresh save changes nothing; an old save without the key loads
- [ ] At 60%, the same fixed seed and the same input script cover the same distance in about 1/0.6 of the wall time (unit test on the scaled clock) and reach identical sim state per step
- [ ] Live rooms, TV mode and the daily ignore the setting; the pace row says so
- [ ] A sub-100 run never posts a score and says so on the results card; 100 still posts
- [ ] The HUD chip does not overlap other HUD elements at 390x844 and 1280x720; text ≥ 10 px
- [ ] Main JS stays under its 57 kB gz budget; no per-frame allocation added

## Test plan
Unit: `pace` normalisation (junk, missing) and the scaled-step count over N frames. E2E:
choose 60%, start Endless, assert `simWait`-measured distance after fixed wall time is lower
than at 100 and the chip shows; finish a short race and assert no score POST (route spy) and
the practice line; reload and assert the setting persisted.

## Out of scope
Per-corner assists, the rival pace slider (difficulty already covers it), changing the sim
rate, and any leaderboard or Worker change.
