---
id: 0312
title: When the game can't start (JS off, script blocked or failed), say so instead of showing a dead PLAY button
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-11-30
pr: 333
---

## Why
Invariant 1 is "it must boot", but the failure case is silent. Scout run 2026-11-30: with JavaScript
disabled, and again with every `/assets/*.js` request aborted (a flaky mobile network, a captive
portal, a content blocker, an old WebView without module support), the page renders the full title
markup: PLAY, RACE FRIENDS, GARAGE, SETTINGS, all inert, with no message. The player taps PLAY
repeatedly and concludes the game is broken, or that we are. `index.html` has no `<noscript>` and no
boot watchdog. A kid on a school Chromebook with scripts restricted gets the same dead page.

## What
1. `index.html`: a `<noscript>` block (inside the title overlay, styled by the existing title CSS) with
   one sentence: "OUTATIME 88 needs JavaScript to run. Turn it on and reload." No new host, no script.
2. A boot watchdog: a tiny inline classic script (`index.html`, a few hundred bytes, no new request)
   sets a 10 s timer that, if `window.__otBooted` is still unset, shows a one-line banner "Still
   loading... check your connection, then reload" with a RELOAD button (`location.reload()`).
   `src/main.js` sets `window.__otBooted = true` once the first frame draws (one assignment; check
   main's byte budget in `tests/e2e/budget.spec.js` and keep the delta under ~40 B gz).
   The banner is `role="alert"`, keyboard focusable, ≥ 44 px target, and reduced-motion safe.
3. The title PLAY and menu buttons stay as they are (no re-layout).

## Acceptance criteria
- [ ] With JS disabled, the title shows the NOSCRIPT sentence and no console error
- [ ] With `/assets/*.js` aborted, the banner appears after ~10 s and RELOAD reloads the page
- [ ] A normal boot never shows the banner (checked at 390x844 touch and 1280x720 keyboard)
- [ ] The banner never appears over a running race (the flag is set long before)
- [ ] No new network host; the e2e guard against non-localhost requests still passes
- [ ] main.js gz delta recorded in the PR; budget.spec still passes

## Test plan
E2E (new spec or `smoke.spec.js`): (a) context with `javaScriptEnabled: false`: assert the noscript
text is visible; (b) `page.route('**/assets/*.js', r => r.abort())`, advance with the fake clock
(`page.clock`) 10 s, assert the banner, press its button and assert a navigation; (c) normal load
plus the same clock advance: banner absent.

## Out of scope
Offline caching of the shell (the service worker, 0075/0158, owns that). A custom error page for the
Worker API.
