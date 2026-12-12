---
id: 0347
title: The fork cards and an announcer banner are never on screen together
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-12
pr: 393
---

## Why
Scout play-through (headless Chromium, `?debug`, `window.__OT.startRace({mode:'INFINITE'})`,
holding ArrowUp, sampling `#announcerMain` and `#forkChoiceBanner` every 250 ms at 390x844):
at 7.3 s the "😈 NEMESIS: VEX" banner and the SKY-LOOP / TUNNEL fork cards are both visible,
and at 8.8 s the "88 MPH TIME WARP" banner is up over the cards. Ticket 0249 only gates the
nemesis intro on `GameState.forkCue` at the moment it fires (`introBlocked()` in
`src/race-flow.js`). If the cards appear on the same or a later frame, or a different
announcement (warp, mission, position call) is already up, the two channels still overlap in
the 250 px band where the player must pick a lane. Pillar 3: one announcement channel; the
fork choice is the most time-critical text on screen.

## What
Make the rule hold from both sides, in one place:
- A fork card cue that begins while an announcement is visible waits for it to expire (cards
  may be delayed up to 1.0 s, never past the fork decision point; if the window would be
  missed the announcement is cut short instead), or the announcement is hidden when the cards
  show. Pick one and apply it to every announcement kind (nemesis, warp, mission, position).
- Keep the 0249 behaviour for the nemesis intro.
Touches `src/race-flow.js` and the fork-cue code in `src/race-step.js` (~line 1462).

## Acceptance criteria
- [ ] Over a scripted 25 s Endless run on a fork track, no sampled frame has `#announcerMain` and `#forkChoiceBanner` both visible
- [ ] The fork cards still appear early enough to steer (cue time unchanged within 1.0 s)
- [ ] Time-warp announcement still shows; it is not lost when it loses to the cards (shown after, or the cards yield)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse
- [ ] No frame-time regression (e2e perf probe within budget)

## Test plan
Unit: the arbitration helper returns "wait" / "cut" correctly for each announcement kind.
E2E (small new spec, not an addition to a heavy one): sample both elements per frame in a
debug Endless run and assert never both visible; repeat at both viewports.

## Out of scope
Redesigning the cards or banner copy; the nemesis wording.
