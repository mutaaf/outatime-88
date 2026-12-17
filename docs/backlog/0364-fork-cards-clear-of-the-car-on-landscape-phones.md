---
id: 0364
title: SKY-LOOP / TUNNEL fork cards sit on top of your own car on landscape phones
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-17
pr: 422
---

## Why
Pillar 3: at speed the player must parse the screen in a glance, and the fork choice is a
decision with about two seconds to make. Scout probe 2026-12-17 (`?debug`, Endless, key
driving, sampling `#forkLeftCard` / `#forkRightCard` against `GameState.carBox` every
300 ms while the cue was up): at 844x390 all 9 samples overlapped the car (cards y 216-243,
car y 192-349), at 667x375 all 8 did (cards y 216-243, car y 207-331). At 390x844 portrait,
0 of 6 did. In a screenshot the cards cover the car's roof and the coin / NOS-refill plates
that float over it, so the lane choice, the plates and the car are read through each other.
0242 cleared the cards from backdrop signs and 0347/0348 from the banner and steer prompt;
nobody has checked them against the car on a short screen. The slot (`--slot-fork`, set by
`src/layout.js`) is a fixed band mid-screen that is fine when the screen is tall.

## What
On short landscape views (the same `shortView` test the plates use), place the fork cards'
slot above the car's top edge: between the HUD strip's bottom and `GameState.carBox.y0`
(minus a few px), still one card per side and still centred over their lanes. If the gap
is too small for the cards at the smallest sizes (667x375), allow the cards to shrink
(they already have a `scale` rule) rather than overlap. Portrait and desktop keep today's
slot. Touches `src/layout.js` (the fork slot) and, if needed, the CSS that reads
`--slot-fork`; the sim and the board-fade boxes (`forkCueBox`) follow the measured rects
unchanged.

## Acceptance criteria
- [x] At 844x390, 667x375 and 740x360 with a fork cue up, neither card's rect intersects
      `GameState.carBox` in any sample across the whole cue.
- [x] Neither card intersects the HUD strip or the speed meter, and both stay inside the
      view with 44 px touch targets elsewhere untouched.
- [x] 390x844 and 1280x720 slot positions are byte-for-byte unchanged (rects equal to
      main's within 1 px).
- [x] The fork cards still lean (`fork-lean`) with the steer and the board fade still
      uses their rects (existing 0242 spec green).

## Test plan
New small e2e spec of its own (the flake guard repeats changed specs 5x: do NOT add to a
heavy spec): start Endless under `?debug`, drive to the first fork (or set `forkCue`
through `__OT`), then sample the card rects against `GameState.carBox` at the three
landscape sizes, driving the sim with `__OT.sim(1, cb)` per sample rather than wall-clock
timers. One viewport assertion for portrait/desktop equality.

## Out of scope
The fork's rules, the card copy, the banner channel (0347) and the steer prompt (0348).
