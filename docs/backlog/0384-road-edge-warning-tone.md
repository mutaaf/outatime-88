---
id: 0384
title: An optional road-edge tone pans to the wall you are drifting toward, before you hit it
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-27
pr: 456
---

## Why
The game warns of traffic by ear (0191 proximity tick, 0219 lane guide) but says nothing about the
barrier: the first sound of the wall is the scrape itself. Racing games with blind-driving assists
add a side-panned tone as the car nears the track edge: EA's F1 25 plays a tone toward the edge side
(https://www.ea.com/games/f1/f1-25/accessibility) and Forza Motorsport beeps near the edge
(https://news.yahoo.com/forza-motorsport-will-feature-audio-cues-to-help-players-with-visual-impairments-drive-180043633.html).
It also helps on a glary phone screen where the road edge is hard to see at speed.

## What
A new pure rule `edgeCue(playerX, vx, speedMph)` in a new small module `src/edge-cue.js`, imported only
by the lazy proximity chunk (or its own lazy chunk; never main, race-step has ~46 B free). When the car is
within a margin of the wall line (`MAX_TRACK_X`, race-step.js) and moving toward it, or already grinding
it, a quiet tick on the SFX bus pans to that side, faster the closer it gets (at most ~5 a second), pitched
a different timbre from the 0191 tick (lower, softer) so the two never read as one. In MONO the side is said by pitch
(reuse `sideRate` from proximity-cue.js). Off by default; Settings → Sound → "Road-edge cue" turns it on
(unset = off, like `mono`; no `SETTINGS_DEFAULTS` entry). Mute silences it. Stops past 20 mph less, i.e. silent under 20 mph.
Add the file to the sound-calls block in docs/ACCESSIBILITY.md and name the engine parameter `sound`
so the play-on-mute audit sees it.

## Acceptance criteria
- [ ] With the cue on, holding the car at 60 mph at lane offset 0.9 of the wall plays ticks panned toward that wall; at offset 0 plays none
- [ ] Rate rises as the gap closes and never exceeds 5 ticks in any 1 s window
- [ ] Silent when off (default), muted, paused, not racing, or under 20 mph
- [ ] MONO: left wall pitched down, right wall pitched up
- [ ] sound-audit.test.js still passes; main's startup closure and race-step do not grow beyond budget.spec limits
- [ ] Works at 390x844 touch and 1280x720 keyboard

## Test plan
Unit test for `edgeCue` (gap → rate, direction, thresholds, speed floor, junk input). e2e: with the
setting on, drive left with `__OT.sim(1, cb)` and assert the tick counter pans left and the cue is
silent with the setting off (positive control in the same page).

## Out of scope
A braking or turn cue, changing wall physics, any visual edge marker.
