---
id: 0356
title: An Endless death names its cause once on the results card, not in two boxes
status: shipped      # proposed | ready | in-progress | shipped | dropped
priority: P1
size: S
lens: player-feel
created: 2026-12-16
pr: 411
---

## Why
Pillar 3 says one announcement channel, never two texts saying the same thing. Scout run
2026-12-10: an Endless run ended by the Time Storm at 1280x720 shows "⛈️ CAUGHT BY THE TIME
STORM!" in the orange badge (`#endModalBadge`, set by `endRaceRun(reason)`) and then, 40 px
below it, "⛈️ CAUGHT BY THE TIME STORM" again in the red `#hzCause` card (`card()` in
`src/hazard-run.js`). Every hazard death does the same: `endOrContinue` passes
`${icon} ${cause}` as the badge text and `noteEnd` prints the same string as the card head.
The card's tip is the useful part; the headline twice is noise at the exact moment a player
is deciding whether to retry.

## What
When `hzCause` is shown for a run, the badge stops repeating the cause. Smallest change: in
`noteEnd`/`card()` (or in `endRaceRun`'s badge write), if the badge text equals the card
head ignoring the trailing `!` and the leading icon, set the badge to the neutral label the
mode already uses (`ENDLESS RUN OVER`, or `EVENT COMPLETE!` for non-hazard ends) instead.
Plain wrecks (cause `WRECK`) and finishes are unchanged. The `role="status"` card keeps the
full cause so screen readers still hear it once.

## Acceptance criteria
- [x] After a Storm death and after a hazard death (e.g. force `S.cause = 'TRAIN'`), the
      results dialog text contains the cause string exactly once (badge + card combined).
- [x] The tip line and "(N× so far)" counter still show.
- [x] A plain crash, a finish and a daily/continue flow render as before.
- [x] Works at 390x844 and 1280x720; no layout shift larger than the removed line.

## Test plan
e2e (extend the existing hazard-deaths spec, no new spec — flake guard runs new specs 5x):
end an Endless run via the Storm and via a forced hazard, then assert
`(await dialog.innerText()).split(cause).length === 2`. Unit: none needed.

## Out of scope
Redesigning the death card; new death causes; touching `src/worker/` or frozen paths.
