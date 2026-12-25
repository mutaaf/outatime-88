---
id: 0382
title: A script-time guard: no task in the title-to-race handoff blocks input for over 200 ms
status: shipped
priority: P2
size: M
lens: performance
created: 2026-12-25
pr: 450
---

## Why
The race step, race-flow, ceremony and backdrop code are lazy chunks, so the moment the player
presses PLAY is when several chunks are fetched, parsed and run at once. A long script task
there delays the first touch or key press (the browser queues input behind long tasks;
https://www.w3.org/TR/longtasks-1/ and the INP guidance at https://web.dev/articles/inp
say over ~200 ms feels broken, over 100 ms feels slow). Nothing in the test suite measures
main-thread blocking, only bundle bytes (`budget.spec.js`) and frame gaps (`frames.spec.js`),
so a regression there would ship unseen. The Long Animation Frames API reports
`scripts[].duration`, which is script cost only and independent of the software GPU used in
CI, so it is a stable signal.

## What
Add an e2e spec that observes `long-animation-frame` entries (Chromium) from page load,
presses PLAY, waits for the grid, and sums/maxes script duration per entry. No game code
change unless it fails; if it fails, split or defer the offending work in the lazy chunk that
owns it (no change to frozen paths, no change to test thresholds to get green).

## Acceptance criteria
- [ ] New `tests/e2e/handoff-blocking.spec.js` records LoAF entries across PLAY at 1280x720 and
      390x844 and asserts the max single-entry `scripts` duration is under 200 ms.
- [ ] The spec skips cleanly (with a visible reason) when `PerformanceObserver` does not
      support `long-animation-frame`, rather than passing vacuously.
- [ ] If the measured value is already near the limit, the ticket's PR records the number in
      docs/LESSONS.md so the next run knows the real headroom.
- [ ] No runtime code is added to the startup bundle.

## Test plan
The spec itself. Run it 3x locally to confirm it is not flaky before pushing.

## Out of scope
Frame-rate tuning, GPU cost, the in-race hot path (see 0005/0182).
