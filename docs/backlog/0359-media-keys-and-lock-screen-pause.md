---
id: 0359
title: Headset button and lock-screen media controls pause and resume the race (Media Session)
status: shipped       # proposed | ready | in-progress | shipped | dropped
priority: P2
size: S
lens: accessibility
created: 2026-12-16
pr: 415
---

## Why
Scout run 2026-12-16 (re-landed from stale PR #385; gap re-checked on main, `mediaSession` still unused): `navigator.mediaSession` is not used anywhere in `src`. A game that
plays a continuous score is treated by the OS as a media player once audio is running: the
lock screen / notification shade / Bluetooth headset show a generic tab title and the play/pause
key does nothing, or worse the OS pauses the audio element graph while the race keeps going.
Registering a `pause` / `play` action handler lets a headset button, car-stereo key or
keyboard media key stop and resume the race for players who cannot reach the on-screen pause
(motor access, one-handed on a train) and gives the lock screen the game's own title and era
artwork instead of a blank. MDN: https://developer.mozilla.org/en-US/docs/Web/API/Media_Session_API
(supported in Chromium, Firefox and Safari; absent = no-op).

## What
- `src/media-session.js` (tiny, not in `main.js`): when `navigator.mediaSession` exists, set
  `metadata` once (`title: 'OUTATIME 88'`, `artist` = current era name, `artwork` = the existing
  `favicon.svg`/manifest icon, own origin only) and register `pause` -> the same pause path as
  blur (`openSettings(true)` (as `src/output-watch.js`/0358 does) when a solo race is `PLAYING`) and `play` -> `closeSettings` (resume
  through the existing 3-beat resume, 0231). Wrap every call in try/catch (unsupported action names throw).
- Update `metadata.artist` on the era change (the warp banner already knows the era name).
- Set `playbackState` to `'playing'` while racing and `'paused'` while the pause sheet is open.
- No effect in LIVE races or the TV page.

## Acceptance criteria
- [x] Unit: with a fake `navigator.mediaSession`, init registers `pause` and `play` handlers and sets title `OUTATIME 88`; with no `mediaSession`, init does nothing and does not throw; a handler that throws on `setActionHandler` is swallowed.
- [x] E2E (Chromium): start a solo race, invoke the captured `pause` handler: the pause sheet opens; invoke `play`: it closes and the race resumes. Handlers in a LIVE race do nothing.
- [x] No new network host; artwork URLs are same-origin.
- [x] main bundle and the lazy chunks stay inside the budget spec.

## Test plan
Unit test for init/guards; a short e2e using `page.addInitScript` to capture
`setActionHandler` calls (under ~10 s).

## Out of scope
Seek/next-track handlers, notification artwork per era, any audio element.
