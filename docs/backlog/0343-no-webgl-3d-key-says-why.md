---
id: 0343
title: Pressing T (or the 3D toggle) with WebGL off says why instead of doing nothing
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-07
pr: 381
---

## Why
Scout run 2026-12-07: with `getContext('webgl')` returning null (a browser or school
Chromebook policy that disables WebGL), the VIEW pill dims but pressing `T` on the title
silently stays 2D. `setRenderMode('3d')` in `src/main.js` just falls back (`webglOk`
false). Settings has the line "3D needs WebGL, which this browser has turned off", but
the key and the dimmed pill give no message at the moment of the press. A silent key reads
as broken, and a player who cannot see the settings row never learns why.

## What
When 3D is requested (`T`, the title pill, the garage 3D link, `?view=3d` or similar deep
link) and `webglOk` is false, show the existing announcer or a short toast: "3D needs
WebGL, which this browser has turned off." once per session, and keep 2D. Reuse the
settings string so there is one source of copy. Touches `src/main.js` (`toggleRenderMode`
/ `setRenderMode`) only.

## Acceptance criteria
- [ ] With WebGL stubbed to null, pressing T on the title shows the message once, view stays 2D, no console error
- [ ] A second press in the same session does not repeat the message
- [ ] With WebGL available nothing changes
- [ ] Message readable at 390x844 and 1280x720, and exposed to screen readers via the existing live region

## Test plan
e2e with an init script that nulls WebGL contexts (see `tests/e2e`), asserting the message
and that `activeView` stays 2D; unit-test the once-per-session guard if extracted.

## Out of scope
Detecting a lost WebGL context mid-race; the Settings row copy.
