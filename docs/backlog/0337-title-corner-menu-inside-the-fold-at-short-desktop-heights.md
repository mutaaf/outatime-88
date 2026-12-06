---
id: 0337
title: Title corner menu (EVENTS, RANKS, GARAGE, SOUND, SETTINGS) is cut off by the window edge between 521 and 599 px tall
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-06
pr: 371
---

## Why
Scout probe (headless Chromium, `npm run preview`, `#btnOpenSettings` rect against the viewport at width
1280, only the height changed). The bottom corner buttons end this far past the bottom edge:

| viewport height | button bottom minus viewport height |
|---|---|
| 700, 640, 600 | -22 px (22 px of clear space, correct) |
| 580 | +14 px (cut off) |
| 560 | +32 px |
| 540 | +49 px |
| 520, 500, 420 | -10 px (correct again) |

At 1024x560 the round icons are visibly sliced by the window edge and their EVENTS / RANKS /
GARAGE / SOUND / SETTINGS labels are gone. The cause is a gap between two layouts: the roomy
desktop title rule needs `min-height: 600px` (src/styles.css:726, src/home.css:73), the compact
one needs `max-height: 520px` (src/styles.css:271), so 521-599 px gets the roomy markup with
the compact room. A laptop browser window with bookmarks and a download bar open, a 1280x600
netbook or a split-screen window lands in that band; for those players half the menu is
unreachable by mouse. Touch targets and reachability are WCAG 2.2 basics
(https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html; content must not be
lost at small viewports: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

## What
Close the 521-599 px gap in the title layout CSS (src/styles.css, src/home.css only): make the
compact rules cover up to 599 px tall (or give the 521-599 band its own tightened spacing: smaller
wordmark, PLAY CTA, and chips gap) so the corner row keeps `max(10px, safe-area)` of clear space.
Prefer one shared breakpoint constant in a comment over three copies of the number. No JS.

## Acceptance criteria
- [x] At 1280 wide and every height from 480 to 760 in steps of 10, each of `#btnOpenEvents`, `#btnOpenLeaderboard`, `#btnOpenGarageFromTitle`, `#btnMuteStartModal`, `#btnOpenSettings` has its whole rect inside the viewport
- [x] The hero car is not covered by the PLAY button, nor the hook cards by the corner row, at 1280x560 and 1024x560 (screenshot checked)
- [x] 1280x720 and 1366x768 title layouts are pixel-identical to today (screenshot diff)
- [x] 390x844 and 844x390 unchanged

## Test plan
New e2e (e.g. tests/e2e/title-short-desktop.spec.js): loop the heights above with `setViewportSize`,
assert the five rects are inside `innerHeight`, and that PLAY and the corner row do not intersect.

## Out of scope
Redesigning the title, the 5/4 aspect-ratio rule, the phone-landscape layout (0226).
