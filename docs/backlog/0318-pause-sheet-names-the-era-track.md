---
id: 0318
title: The pause sheet shows the era's own track name ("♪ NOW PLAYING") for the world you are in
status: shipped
priority: P2
size: S
lens: content
created: 2026-12-01
pr: 342
---

## Why
Each era already has its own procedural score (pillar 4), but the music has no identity a
player can name or talk about. An invented track title per era, shown only while paused
(so it adds nothing to the race HUD), gives the universe more voice (pillar 1) the way a
radio dial does in classic arcade racers, with zero new audio. Titles must be our own
invention (invariant 7): no song, band or film names.

## What
Add `trackTitle` per era in `src/data.js` (four to five titles, original wording, e.g.
"CLOCK HOLLOW AFTER DARK"). `src/pause` UI (the pause sheet module) renders a single muted
line "♪ <title>" under the level name, hidden when music is muted. No change to audio.

## Acceptance criteria
- [ ] Every era has a non-empty, original `trackTitle` (unit test, no duplicates)
- [ ] The pause sheet shows the title of the current era and updates after a warp
- [ ] Hidden when MUTE is on; hidden in the race HUD and on the grid
- [ ] Fits one line at 320 px wide at 10px or larger
- [ ] A text audit lists no real-world artist or title

## Test plan
Unit test over `data.js` eras; e2e pauses in era 0, asserts the line, mutes, asserts hidden.

## Out of scope
New music, a jukebox, track selection, now-playing toasts during a race.
