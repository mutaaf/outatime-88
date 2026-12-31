---
id: 0385
title: Bring the e2e suite back under the 30-minute CI cap by finding and trimming the slowest specs
status: ready
priority: P1
size: M
lens: tech-health
created: 2026-12-27
pr:
---

## Why
`docs/LESSONS.md` (2026-12-27) records that the 1077-test e2e suite now takes 20 to 28 minutes on
3 workers and has been cancelled at the frozen 30-minute `check` cap with everything green, on
main's own push CI too. `.github/workflows/` is frozen, so the cap cannot move: the suite has to
shrink. Playwright's own guidance is to cut wall time by removing waits, reusing setup and
parameterising instead of duplicating (https://playwright.dev/docs/test-parallel and
https://playwright.dev/docs/best-practices). Every new feature adds specs, so without a fix
the Builder's PRs start failing on runner speed alone.

## What
1. Measure first: run `npx playwright test --reporter=json` (desktop project, 3 workers) and write the
   per-test durations to a small committed note `docs/E2E-TIMING.md` (top 25 slowest tests and
   per-file totals; no tooling added to the build).
2. Cut at least 25% of summed test time from the slowest files without removing an assertion's
   coverage: replace fixed `waitForTimeout` with condition waits, share one page/boot across tests
   that only read state (`test.describe.serial` + `beforeAll` page), and merge data-driven loops
   that each boot a fresh race into one race that checks every case.
3. Where two specs assert the same behaviour, keep the stronger one and say which was merged in
   the PR body. Never skip, fixme or delete a test for time (common.md hard rule).

## Acceptance criteria
- [ ] `docs/E2E-TIMING.md` lists before and after summed durations for the desktop project
- [ ] After: summed desktop-project duration is at least 25% lower than before
- [ ] Test count may drop only by merging; every removed `test(` has its assertions present in another
- [ ] `npm run check:fast` and the full e2e (all projects) stay green; no gate weakened
- [ ] No source under `src/` changes behaviour (test-only plus the timing note)

## Test plan
The e2e suite is the artifact: compare the JSON reporter totals before and after on the same
machine, and confirm CI `check` finishes in under 22 minutes in the PR run.

## Out of scope
Changing `ci.yml`, worker counts or the 30-minute cap (frozen: operator paths); new test tooling.
