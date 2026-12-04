---
id: 0328
title: On iPhone the ringer switch no longer silences the game's music and engine
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-04
pr: 359
---

## Why
Safari plays Web Audio in its "ambient" audio session, which the iPhone ringer/silent
switch mutes. A player with the ringer off (most phones, most of the time) taps PLAY and
gets a silent game even though the in-game sound button says ON: pillar 4 (sound) is
lost for the platform we call first-class. iOS 17+ lets the page choose: setting
`navigator.audioSession.type = 'playback'` moves it to the playback session, which
ignores the switch. Nothing in `src/` sets `audioSession` today (grep: 0 hits). Sources:
https://developer.mozilla.org/en-US/docs/Web/API/AudioSession and the WebKit bug
https://bugs.webkit.org/show_bug.cgi?id=237322 (secondary write-up:
https://github.com/Tilagho/haiku-ooo/pull/8).

## What
In `src/audio.js`, where the AudioContext is created or resumed after the first tap, set
`navigator.audioSession.type = 'playback'` when the API exists (feature-detect, wrapped in
try/catch, no-op elsewhere). Respect the player's own mute: while the game's sound is OFF
set it back to `'auto'` so a muted game never takes the audio focus from the player's
podcast or music app; set `'playback'` again when sound is turned on. Re-apply after the
existing interruption-recovery path (ticket 0212). No new setting, no new host, no silent
`<audio>` hack for older iOS (out of scope).

## Acceptance criteria
- [ ] With a stubbed `navigator.audioSession`, the first unlock sets `type` to `'playback'`
- [ ] Turning sound OFF sets it to `'auto'`; turning it back ON sets `'playback'`
- [ ] Re-applied after the interruption-recovery resume (0212)
- [ ] With no `navigator.audioSession` (Chrome, Firefox, desktop) nothing throws and the console stays clean
- [ ] No frame-time regression (this runs on unlock, never per frame)

## Test plan
Unit test around the audio module (or an e2e `addInitScript` stub of
`navigator.audioSession`) asserting the `type` values at unlock, mute, unmute and after a
simulated interruption; plus the existing smoke test staying green with the API absent.

## Out of scope
A silent looping `<audio>` fallback for iOS 16 and older; a "play in silent mode" toggle;
real-device verification (the operator can check on an iPhone with the ringer off).
