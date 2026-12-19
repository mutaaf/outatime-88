---
id: 0365
title: The HUD score line is labelled FLUX, the same word as the meter above it; label it SCORE
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-18
pr: 426
---

## Why
Pillar 3 (readability): the speed card foot reads "FLUX 76,929 PTS" directly under a bar
whose own caption is already FLUX. Scout probe 2026-12-18 (built `main`, headless
Chromium, 390x844, 844x390 and 1280x720, Enter to start): at 0 mph and at 120 mph the
foot row is `#hudFluxLabel` = "FLUX" beside `#hudScore` = "N PTS", so the number looks like
the amount of flux. Since 0355 renamed fuel to FLUX this is a real mislabel: the code comment
in `src/hud.js` says the score is "labelled as points so it never reads as flux", but the
word beside it is FLUX. Game Accessibility Guidelines ask for plain, unambiguous
labelling of key numbers: https://gameaccessibilityguidelines.com/

## What
In `src/hud.js` (the `text(el.fluxLabel, ...)` call) and the initial markup in `index.html`
(`#hudFluxLabel`), show `SCORE` when warp is not ready; keep `⚡ WARP READY` when ready.
Keep the element id so existing specs and the 0112 ready styling still work. Update the
stale comment. Update `tests/e2e/warp-ready.spec.js` (lines asserting `'FLUX'`) to
expect `SCORE`.

## Acceptance criteria
- [x] With warp not ready the foot label reads exactly `SCORE` and the meter caption
      (`.flux-meter .cap`) still reads `FLUX`.
- [x] With warp ready the label reads `⚡ WARP READY`, then returns to `SCORE`.
- [x] No overlap or wrap regressions: `hud.spec.js` / `hud-type.spec.js` box checks pass at
      390x844, 844x390 and 1280x720 (SCORE is no longer than FLUX + 1 letter; check 320 px).
- [x] Bundle budgets unchanged (`npm run check:fast`).

## Test plan
Change `tests/e2e/warp-ready.spec.js` expectations from `FLUX` to `SCORE`; add one
assertion in `hud-meters.spec.js` that the label text is not `FLUX`.

## Out of scope
Renaming the meter caption, the results card, or the `scoreText` ` PTS` suffix.
