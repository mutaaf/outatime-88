---
id: 0319
title: Menus can be pinch-zoomed; only the racing surface locks the gesture
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-02
pr: 345
---

## Why
`index.html` and `pad.html` ship `maximum-scale=1.0, user-scalable=no`. A low-vision player on
a phone cannot zoom the title, settings, garage, leaderboard or results text at all, even
after the text-size work (0267/0268/0297). Locking zoom is a known failure of WCAG 1.4.4
(Resize Text): https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html and
the viewport advice in
https://dequeuniversity.com/rules/axe/4.10/meta-viewport . The guide page (0261) already
allows zoom; the game shell is the outlier. Scout play-through at 390x844 confirmed the lock.

## What
Drop `maximum-scale=1.0, user-scalable=no` from the viewport meta in `index.html` and
`pad.html` (keep `viewport-fit=cover`). Stop the browser stealing in-race gestures with CSS
instead: the racing canvas and touch kit already use `touch-action: none`
(`src/styles.css:26`, `src/touch/touch.css:14`); confirm the whole in-race surface (HUD
buttons, steer zone, pad buttons) is covered, and set `touch-action: manipulation` on the
menu roots so double-tap does not zoom buttons. Pad page: its pairing code and status lines
stay zoomable, its controller surface is `touch-action: none`.

## Acceptance criteria
- [ ] Neither `index.html` nor `pad.html` contains `user-scalable` or `maximum-scale`
- [ ] Every in-race touch surface computes `touch-action: none` (e2e checks the canvas, steer zone and each touch-kit button)
- [ ] With a touch context, a two-finger drag on the steer zone mid-race does not change `visualViewport.scale`
- [ ] Menu buttons (title PLAY, results PLAY AGAIN) compute `touch-action: manipulation`
- [ ] Budget specs unchanged; screenshots at 390x844 of title and a race show no layout shift

## Test plan
New `tests/e2e/viewport-zoom.spec.js` (static meta check plus computed styles); run
`touch.spec`, `budget.spec` and the phone layout specs.

## Out of scope
An in-game zoom control; changing steering gestures.
