---
id: 0349
title: GARAGE, SETTINGS, EVENTS and RANKS open again after their chunk failed to download
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-13
pr: 397
---

## Why
Same class of bug 0325 fixed for PLAY, left in four title menus. Scout aborted the lazy
chunk requests in Playwright (390x844, service worker blocked) and tapped each button:
GARAGE and SETTINGS did nothing at all and the console showed an unhandled
`Failed to fetch dynamically imported module .../garage-ui-*.js` (and `settings-panel-*.js`).
Each loader caches its promise and only clears it on success, so one failed download (a
phone leaving a tunnel, a flaky hotspot, or a tab left open across a deploy that replaced
the hashed chunk) leaves the button dead until the tab is reloaded, with no message:
- `src/main.js` `loadGarageUI()`: `garageLoading` stays a rejected promise.
- `src/settings-ui.js` `loadPanel()`: `panelLoading` stays a rejected promise.
- `src/main.js` `renderLevelSelectGrid()` / `renderCharacterRosterGrid()`: `levelSelect`
  stays a rejected promise, so the EVENTS grid never fills.
- `src/racer-ui.js` `loadPanel()` (`panel ||=`): RACE FRIENDS / RANKS panel, same.
`loadResultsUi()` already does it right (`.catch((e) => { resultsLoading = null; throw e; })`)
and is the pattern to copy. The `vite:preloadError` reload in `src/offline.js` is one-shot and
only covers Vite's preload helper, not these calls.

## What
Give each of the four loaders the same reset-on-failure as `loadResultsUi`, and when a tap on
the button hits a failed load show the existing one-line title note (reuse the channel 0325
and 0312 use; no new channel) saying the menu could not load and to try again. The next tap
calls `import()` again. A settings panel opened mid-race must still resume the race on
close (`resumeOnClose`) and must not leave the race paused with nothing on screen when the
load fails: restore the previous status on failure. No change to the success paths.

## Acceptance criteria
- [x] With the garage chunk request aborted, tapping GARAGE shows the note and no unhandled
      rejection; after un-aborting, the next tap opens the garage.
- [x] Same for SETTINGS (title and in-race), EVENTS (grid fills on retry) and RANKS / RACE FRIENDS.
- [x] A failed SETTINGS open from a live race leaves `GameState.status` as it was (not stuck PAUSED).
- [x] Works at 390x844 touch and 1280x720 keyboard/mouse; the note is not covered (test with
      `elementFromPoint`, per the 0343 lesson).
- [x] No chunk grows past its budget (`budget.spec`); put the shared reset in a tiny helper
      only if it fits, otherwise inline the `.catch` per loader.

## Test plan
One short e2e spec of its own (keep it fast, per the CI-time lessons): `page.route` aborts
`garage-ui*`, `settings-panel*`, `level-select*`, `racer-panel*` once, clicks each button,
asserts the note and no `pageerror`, unroutes, clicks again, asserts the panel is visible.

## Out of scope
Prefetching these chunks, a reload button, the PLAY path (0325, shipped), runner-ui / share-ui /
live loaders (a follow-up if the audit finds the same cache there).
