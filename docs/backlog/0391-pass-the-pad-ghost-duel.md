---
id: 0391
title: PASS THE PAD: after a finished race, the next racer on the device races your ghost on the same road
status: ready
priority: P1
size: M
lens: content
created: 2027-01-02
pr:
---

## Why
Kids share one iPad or one TV and already switch racers in one tap (AGENTS.md § Privacy
model, "Shared devices"), but every race is still solo against the field: a sibling has no
way to beat *you*. The pieces for a head-to-head already exist and are tested: each finished
campaign race records a ghost (`RS.lastGhost`, src/ghost.js), RESTART RACE re-arms a raced
ghost through `RS.pendingGhost` (src/restart-race.js), and the HUD strip already draws the
ghost and the verdict ("BEAT KAI'S GHOST"). Local pass-and-play needs no server, account or
new host, and it is the cheapest "race a friend" there is. Arcade racers have always leaned on
beating a person's score rather than a number; a named human target is a stronger pull than a
medal ladder (design discussion of challenge in driving games:
https://www.gamedeveloper.com/design/on-driving-games-and-the-challenge-of-challenge).

## What
Results card (campaign ARCADE finish only, not Endless, daily, live or TV) gets a secondary
action PASS THE PAD. It opens the existing racer switcher (lazy `racer-panel`), and when a
different racer is picked (or the same player taps "SAME RACER, TRY TO BEAT IT") the next race
starts on the same track with `RS.pendingGhost = RS.lastGhost`, labelled with the first racer's
initials. Glue lives in a new tiny lazy chunk `src/pass-pad.js` fetched by results-ui on first
show (race-flow and main are at their budgets; see LESSONS 2026-12-23), with a pure helper
`passPadOffer(G, tv)` (like `restart-opts.js`) that returns the offer or null. Nothing is
saved for the duel beyond what a normal finish saves for the racer who played it.

## Acceptance criteria
- [ ] After a finished campaign race the results card shows PASS THE PAD; it is absent for Endless, daily, live rooms, TV mode and a DNF
- [ ] Choosing it starts the same track with the first racer's ghost armed and named on the HUD strip
- [ ] The second racer's finish verdict says whether they beat the ghost; their bests, career and save are their own (no field of the first racer's save is written)
- [ ] No new host or network call; main startup closure, race-flow, race-step and race-late budgets unchanged (`budget.spec`)
- [ ] Button is keyboard, pad and touch reachable, >= 44 px on phones, and does not push PLAY AGAIN below the fold at 390x844 or 1280x720

## Test plan
`tests/unit/pass-pad.test.js`: `passPadOffer` for ARCADE finish, Endless, daily, live, TV, DNF.
An e2e spec finishes a short race (existing helpers), taps PASS THE PAD, asserts the next race
arms a ghost with the first racer's initials and that the first racer's save is unchanged.

## Out of scope
Two cars on screen at once, online duels (RACE FRIENDS covers those), any new leaderboard.
