---
id: 0325
title: PLAY works again after the race chunk failed to download (a failed start no longer sticks)
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-03
pr: 355
---

## Why
`startNewRace()` in `src/main.js` keeps its pending start in `startWait`. It sets it with
`startWait = startWait || loadRaceStep().then(...)`, and the `.then` only has a success
handler, so `startWait` is cleared only when the load works. `loadRaceStep()` itself does
reset `raceStepLoad` on a failure (so a retry would be possible), but if the chunks fail
once (a phone leaving a tunnel, a flaky hotspot, a 5xx during a deploy) `startWait` stays a
rejected promise: every later tap on PLAY / DAILY / RACE FRIENDS gets that same rejected
promise back, nothing loads again, and the title looks alive but does nothing until the tab
is reloaded. The `vite:preloadError` reload in `src/offline.js` only covers Vite's preload
helper and only once per page, so it does not catch this path. A kid on a train sees a
button that silently does nothing.

## What
In `src/main.js` `startNewRace`: clear `startWait` on failure too (`finally`-style: reset
before rethrowing), so the next tap calls `loadRaceStep()` again, and show the existing
one-line title note (the one 0312 / the locked-level path already use, reuse it, do not
invent a second channel) saying the race could not load and to try again. No new strings
outside that note; no change to the success path, the `NO_START` cancel, or `adHeld`.

## Acceptance criteria
- [ ] With the race-step chunk request failing once (route abort), tapping PLAY shows the
      note and the title stays usable; after the route is restored, tapping PLAY again
      starts the race without a reload
- [ ] Going HOME while the load is pending still cancels the queued start (0185 unchanged)
- [ ] Two quick taps during a slow (not failed) load still start exactly one race
- [ ] No console errors on the happy path; main stays within its startup budget
      (`tests/e2e/budget.spec.js`)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse

## Test plan
New e2e `tests/e2e/race-chunk-retry.spec.js`: `page.route('**/race-step-*.js')` aborts the
first request, tap PLAY, assert the note and no race, `unroute`, tap again, `racing(page)`.
A second case delays (not fails) the chunk and taps twice. Use `waitForFunction`, never
fixed sleeps.

## Out of scope
Retry with backoff or a spinner; offline caching of the chunks (0158 owns that).
