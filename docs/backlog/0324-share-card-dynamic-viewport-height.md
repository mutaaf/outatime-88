---
id: 0324
title: The landscape share card sizes to the visible viewport (dvh), not the browser's large one
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-03
pr: 353
---

## Why
`src/styles.css:1074` caps the share image with `max-height: calc(100vh - 110px)` in the
phone-landscape layout. In mobile Safari and Chrome `100vh` is the *large* viewport (toolbars
retracted), so with the toolbar showing the image and the buttons under it are pushed below
the fold of a modal that cannot scroll the page. It is the only `vh` unit left in the CSS
(`grep -rn "100vh" src index.html`). The `dvh` unit tracks the visible area:
https://developer.mozilla.org/en-US/docs/Web/CSS/length#dynamic_viewport_units

## What
Replace it with `calc(100dvh - 110px)`, keeping the old value as the line before it as the
fallback for browsers without `dvh`. Check the other full-height shells
(`height: 100%` on html/body, results card, settings sheet) still resolve from the same
viewport; change only where a `vh` is used. CSS only.

## Acceptance criteria
- [x] At 844x390 landscape with a simulated 80 px browser toolbar (viewport 844x310), the share
      image's bottom and the share buttons are fully inside the visible viewport
- [x] At 390x844 portrait and 1280x720 the share card is pixel-identical to before (by construction: the change is inside the `max-height: 520px` landscape block; screenshots checked)
- [x] The `100vh` fallback line is present before the `dvh` one

## Test plan
Add an assertion to the existing share spec (or a tiny new one): open the share card at
844x310, `boundingBox()` of the image and the last button must satisfy bottom <= viewport
height. A unit/grep test asserting no `100vh` without a `dvh` sibling is optional.

## Out of scope
Reworking the share card layout; other modals.
