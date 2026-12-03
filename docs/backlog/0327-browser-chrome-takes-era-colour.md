---
id: 0327
title: The phone's browser bar takes the colour of the era you warped into
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-03
pr: 357
---

## Why
The whole point of the game is that a warp changes the world around you, but on a phone the
address bar and status area stay one flat near-black (`<meta name="theme-color"
content="#05050d">`, never changed in `src/`). Letting that bar follow the era sky makes
every warp reach the edges of the screen, costs nothing at runtime, and is one more
original-identity touch (pillar 1) with no new assets. `theme-color` is read live by
Chrome/Android and Safari 15+ when the meta changes:
https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/theme-color

## What
A tiny lazy module (race-late chunk or the stage chunk, NOT main: main has no headroom,
see AGENTS.md budgets) that, when the era changes, sets the `theme-color` meta content to
that era's `horizon` or darkest sky stop from `src/era-palettes.js`, and puts `#05050d`
back on the title and in menus. It sets one attribute, only on change, and never in the
hot path. Respect `prefers-reduced-motion` and the flash budget: it is a single colour
change per warp with no animation, so no extra gating beyond not firing during the warp
flash frames (set it after the flash).

## Acceptance criteria
- [x] After a warp to an era, `meta[name=theme-color]` content equals that era's chosen
      palette colour; going back to the title restores `#05050d`
- [x] Colours come from `ERA_PALETTES` (no second palette table) and every era resolves
- [x] The meta is written only when the value changes (no per-frame DOM write)
- [x] Startup JS budget unchanged (the module is a lazy chunk; `budget.spec.js` green)
- [x] No console errors at 390x844 and 1280x720

## Test plan
Unit test for the era -> colour pure function (every era id maps to a valid `#rrggbb`,
title maps to the default). E2E: start a race, force a warp through the existing debug
hook used by `warp.spec.js`, assert the meta content changed, return to the title and
assert it reset.

## Out of scope
Changing `manifest.webmanifest` theme_color (static by design); tinting any in-page UI.
