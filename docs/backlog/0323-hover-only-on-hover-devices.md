---
id: 0323
title: Hover glows and lifts only apply on devices that can hover (no stuck glow after a tap)
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-03
pr: 352
---

## Why
Nine rules style `:hover` with a glow or a lift (`.home-hook`, `.title-icon`, `.racer-pill`,
`.friends-cta`, `.rank-ghost`, `.garage-arrow`, `.guide-link`, `.save-notice-x`,
`.live-small`) and none sits inside `@media (hover: hover)` (`grep -rn "hover: hover" src`
is empty). On a phone the last tapped element keeps `:hover` until the next tap elsewhere,
so a button stays lifted and glowing after its sheet closes: the title looks like one
control is "selected". Phones are a first-class platform (pillar 6). Standard fix:
https://developer.mozilla.org/en-US/docs/Web/CSS/@media/hover

## What
Wrap the `:hover` selectors (not the `:focus-visible` ones, which stay for keyboard and pad)
in `@media (hover: hover)`, i.e. split `a:hover, a:focus-visible {…}` into the focus rule
plus a guarded hover rule. CSS only: `src/styles.css`, `src/home.css`, `src/garage.css`,
`src/live/live.css`. No colour or layout change on desktop.

## Acceptance criteria
- [x] On a `hasTouch` + `isMobile` context, after a tap on a title icon and closing its sheet, no
      element in the title has a hover-styled computed `box-shadow` / `transform`
- [x] At 1280x720 with a mouse, hovering each listed control still changes its style as before
- [x] `:focus-visible` styling is unchanged (keyboard and pad still show the glow)
- [x] CSS stays inside its gz budget (`budget.spec`)

## Test plan
New small e2e `tests/e2e/hover-media.spec.js`: (a) mobile context: tap a title icon, close,
assert the icon span's computed box-shadow equals its resting value; (b) desktop context:
`hover()` it, assert the shadow differs. Optionally a unit test that scans the CSS files
and fails on a bare `:hover` outside a `(hover: hover)` block.

## Out of scope
Redesigning any hover effect; adding active/pressed states.
