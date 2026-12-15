---
id: 0352
title: Title corner menu (EVENTS, RANKS, GARAGE, SOUND, SETTINGS) is off the bottom edge on 320 px wide phones (and 1 px short at 390x480)
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-13
pr: 404
---

## Why
Scout probe (headless Chromium, `npm run preview`, touch + mobile emulation, fresh profile):
`#btnOpenSettings` bottom edge minus `innerHeight`, title screen, only the viewport changed.

| viewport | corner row past the bottom edge |
|---|---|
| 320x440 / 320x460 / 320x480 | +84 / +64 / +85 px (whole row off-screen) |
| 320x500 / 320x520 / 320x540 / 320x560 | +65 / +45 / +25 / +5 px |
| 390x480, 430x480 | +1 px |
| 360 wide, every height 440-700; 320x600 and up | in view |

At 320x480 the row's top is at y=507 on a 480 px screen. `body` is `overflow: hidden` and the title
does not scroll, so a Playwright `tap()` on EVENTS times out ("element is not stable / outside
viewport") and a player on a small phone (iPhone SE 1st gen / 5s, many Android budget phones in
landscape-off split view, or a phone with the browser toolbar open: 320x~470) has no way to open
Events, Ranks, Garage, Sound or Settings from the title. 0337 closed this gap for desktop heights and
claims 480-760 tall at 1280 wide; the narrow-width band was never swept. 320x480 is the smallest
phone viewport the repo claims (0348). Reachability and reflow without loss of function:
https://www.w3.org/WAI/WCAG22/Understanding/reflow.html (320 CSS px is the WCAG reflow width).
At 320 the pitch text ("RACE THROUGH TIME. DODGE · DRIFT · JUMP. LEVEL UP FOREVER.") wraps to five
lines and the chips wrap, which is what pushes the stack past the compact room.

## What
CSS only (src/styles.css, src/home.css). For `max-width: 340px` (and the 1 px case at 390x480 /
430x480) tighten the compact title stack so the corner row keeps `max(10px, safe-area)` of clear
space at every height from 440 up: hide or shrink the lowest-value filler first (the pitch text
block, in the same way `.home-hook:nth-child(n + 3)` is hidden at short sizes), then reduce gaps and
the wordmark. PLAY, RACE FRIENDS, TILT, VIEW and the offline pill stay. No JS, no new strings.

## Acceptance criteria
- [ ] At widths 320, 360, 390, 430 and every height from 440 to 700 in steps of 20, each of `#btnOpenEvents`, `#btnOpenLeaderboard`, `#btnOpenGarageFromTitle`, `#btnMuteStartModal`, `#btnOpenSettings` has its whole rect inside the viewport
- [ ] `#btnStartRace` is fully inside the viewport and not covered by any other control at those sizes
- [ ] 390x844, 360x640 and 1280x720 title layouts unchanged (screenshot diff)
- [ ] No horizontal scroll at 320 wide

## Test plan
Extend `tests/e2e/title-short-desktop.spec.js` (it already sweeps heights at 1280 wide; add a phone
sweep over the widths above, one page, `setViewportSize` per step, no new spec file: see the CI budget
lesson in `docs/LESSONS.md`). Assert the five rects against `innerHeight`/`innerWidth`.

## Out of scope
The Events/Garage/Settings sheets themselves at 320x480, landscape phones (0340/0341 cover results),
a scrolling title.
