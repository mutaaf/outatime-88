---
id: 0367
title: The last 10 mph before a warp rise in pitch, so reaching 88 is a climb you hear
status: shipped
priority: P1
size: M
lens: player-feel
created: 2026-12-19
pr: 429
---

## Why
Re-landed from stale scout PR #313 (old id 0304); premise re-checked on main 2026-12-19:
`grep -rniE "warpApproach|approach tone" src` finds nothing, and the only riser in `src/` is the
pre-race grid one in `src/street-score.js`. Pillar 2 says the warp is "tension → release". Today
the tension is the READY cue (a tick and a HUD label once the meter is full, `src/warp-cue.js`)
and the release is the warp. Between them the last stretch of speed (78 → 88 mph with a full
meter) has no sound of its own: engine pitch just keeps climbing as it did at 60 mph. Racing-game
audio writing describes using sound to tell the player what the car is about to do
(https://critpoints.net/2016/11/24/feeling-of-speed/). A rising tone tied to mph tells a player,
with eyes on the road, how close 88 is.

## What
While `GameState.warpReady` is true and `speed` is in [78, 88) mph, SoundEngine plays one quiet
sine-plus-sub tone whose pitch maps linearly 78 → 88 onto about 1.0× → 2.0× of a base note. The
rule is a pure function `warpApproach(mph, ready)` → `{ gain, rate }` in
`src/sfx/street-params.js` beside the other pure rules. Gain eases in and out over 150 ms, tops at
about -24 dBFS on the SFX bus (under the music duck), and cuts to silence at the warp, when speed
falls below 78, or when `warpReady` clears. No visual change (the HUD already has READY).
`tuner.frame()` (called once a frame) owns the oscillator: create it lazily on first use, reuse it
(zero per-frame allocation), stop it when not racing, paused or muted like the other layers.

## Acceptance criteria
- [ ] `warpApproach(77, true).gain === 0`; it starts at 78; `rate` is strictly increasing up to 88; `warpApproach(85, false).gain === 0`
- [ ] Silent when muted, paused, on the results card, and on the first frame after a warp
- [ ] One oscillator for the whole session: no node is created per frame
- [ ] Never clips over the music (peak under the SFX bus ceiling the other tuner layers use); MONO output unaffected
- [ ] Reduced motion does not silence it (it is sound, not motion)
- [ ] Main stays under its 58 kB gz budget and the tuner chunk stays in budget (`budget.spec.js`); measure both before pushing

## Test plan
Unit (`tests/unit/street-params.test.js`): the mapping at 77, 78, 83, 88 and with `ready` false.
E2E in its own small spec: with `?debug`, force speed 84 and a full meter and assert the tuner
reports the tone active with a rate between 1 and 2; set speed 70 and assert it is off.

## Out of scope
New visuals at 80+ mph, changing warp rules or the READY cue, a music change.
