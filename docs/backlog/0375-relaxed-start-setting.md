---
id: 0375
title: Settings → START: a relaxed launch that never punishes an early press
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-22
pr: 443
---

## Why
The grid's rocket start is a timed button press: a tap from 0.35 s before green to 0.12 s
after is a ROCKET, and a tap earlier than that stalls the car for 0.9 s ("JUMPED THE START").
That is a quick-time event with a penalty, and nothing in Settings lets a player with slower
reactions, a tremor, or a first-time phone player opt out. Steam's accessibility tag asks for
"a way to avoid needing to perform quick time events, such as an option to disable them"
(https://partner.steamgames.com/doc/accessibility_features), and Xbox Accessibility Guideline
107 asks for an alternative or a bypass for timing-critical presses
(https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/107).
The game already has PACE (0332) for more time; this gives the start the same courtesy.

## What
A `start` setting (`src/settings.js`: `'timed' | 'relaxed'`, default `'timed'`, junk reads as
`'timed'`) with a two-button row in the settings panel (lazy settings-panel chunk, next to
PACE). In `src/racecall.js` / `src/race-flow.js`, when `relaxed`: an early press is ignored
(no stall, no "JUMPED THE START"; the player may press again) and a press up to 1.0 s after
green earns the GOOD start. A perfect-window press still earns ROCKET, so nothing is taken
away. If the server's run recompute depends on the launch result, keep the shipped
leaderboard rules intact: a relaxed run is not ranked (same practice rule as PACE) and says
so on the results card. Do not edit `src/worker/`; if that is impossible, write a `proposal/`
note instead of merging.

## Acceptance criteria
- [ ] Default behaviour and the existing launch windows are unchanged when `start` is `'timed'`.
- [ ] With `relaxed`, a press at -0.5 s does not stall (`launchStall` stays 0) and a second press
      at green still launches.
- [ ] With `relaxed`, a press at +0.8 s earns GOOD, not "too late".
- [ ] Junk or missing saved values read as `'timed'`; the setting survives reload.
- [ ] A relaxed-start race is practice (no leaderboard post) and the results card says so.
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no new layout overlap on the grid card.
- [ ] Chunk budgets (`budget.spec`) still pass; no frame-time regression.

## Test plan
`tests/unit/racecall.test.js`: judge/effects tables for both modes at -0.5, 0, +0.1, +0.8, +1.2 s.
`tests/unit/settings.test.js`: default, junk, round trip. `tests/e2e/ceremony.spec.js`: relaxed
early press does not stall; the results card shows the practice note.

## Out of scope
Changing the timed windows, the lights sequence, or auto-launching without any press.
