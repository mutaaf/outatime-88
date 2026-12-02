---
id: 0321
title: Declare color-scheme dark so scrollbars and native controls match the neon UI
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-02
pr: 348
---

## Why
The game is dark-only, but nothing declares it: `grep color-scheme src index.html` is empty
and there is no `scrollbar-color` anywhere. On desktop Chrome/Edge/Firefox the scrollable
modals (`src/styles.css:614`, the garage, ranks and settings sheets) therefore show a light
OS scrollbar against the dark panels, and the range sliders, the initials field's selection
and autofill and any native popup stay in the light scheme. It reads as unfinished next to
the otherwise cohesive HUD. `color-scheme` is the standard fix:
https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme and
https://developer.mozilla.org/en-US/docs/Web/CSS/scrollbar-color .

## What
Add `<meta name="color-scheme" content="dark" />` to `index.html` (and `pad.html` if it has
the same shell) and `:root { color-scheme: dark; }` in `src/styles.css`. Give the scrolling
modal panels `scrollbar-width: thin; scrollbar-color: <cyan 40%> transparent` using existing
palette variables. Do not change any layout or colour of an existing component.

## Acceptance criteria
- [ ] `getComputedStyle(document.documentElement).colorScheme` is `dark` on the title screen
- [ ] The settings and garage scroll containers compute a `scrollbarColor` that is not `auto`
- [ ] Screenshots of Settings at 1280x720 show no light scrollbar track; no other pixel diff
- [ ] CSS stays inside its gz budget (`budget.spec`); no new network host

## Test plan
Add one e2e assertion (title, then open Settings) on the computed styles above, in the
existing settings or a11y spec.

## Out of scope
A light theme; restyling sliders; `forced-colors` handling (already shipped).
