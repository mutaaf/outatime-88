---
id: 0383
title: Settings → SOUND gets an Engine slider, split from effects
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-25
pr: 451
---

## Why
"Engine & effects" is one slider (`#setSfx`), yet the engine is a constant drone while the
warning cues (proximity, siren, impact) are the information. A player who finds the engine
tiring or masking has to turn the cues down with it. The Game Accessibility Guidelines
(https://gameaccessibilityguidelines.com/provide-separate-volume-controls-for-effects-speech-and-music/)
ask for separate levels for effects, speech and music; the Xbox Accessibility Guidelines
make the same point. The audio graph already has `musicBus`, `sfxBus` and `engineBus`
(`src/audio.js` header), so the split is a settings and gain wiring change.

## What
Add `engineVolume` (default = current `sfx` value so nobody's mix changes) to the save
defaults (`SaveStore.data`, add-only, no migration), an "Engine" range row in the SOUND
section of `index.html`, and wire it to `engineBus.gain` where `sfx` is applied today
(src/audio.js and the settings glue). Relabel the old row "Effects".

## Acceptance criteria
- [ ] Two rows: "Engine" and "Effects", each `input[type=range]` with a label, keyboard
      operable (same as the existing rows).
- [ ] Existing saves: engine starts equal to their effects value (unit test with an old-shape save).
- [ ] Moving Engine changes only `engineBus` gain; Effects changes only `sfxBus`.
- [ ] Mute, mono and master still apply on top; value persists across reload.
- [ ] Settings sheet still fits at 390x844 and 844x390 (scrolls inside its own panel, 0021 zero-overlap probes pass).
- [ ] Main startup budget passes (put new code in the lazy settings chunk where possible).

## Test plan
Unit: save defaults and migration-by-default. E2E: set Engine to 0, assert engineBus gain 0
and sfxBus unchanged; reload and assert persistence.

## Out of scope
Per-cue volumes, an announcer volume (the voice already has its own switch).
