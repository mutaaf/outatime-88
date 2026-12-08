---
id: 0344
title: Scores, distances and prices read the same in every browser language
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-08
pr: 384
---

## Why
Twenty-odd places format a number with a bare `n.toLocaleString()`, which follows the
player's browser language. Scout checked in Node: `(1234567).toLocaleString()` gives
`١٬٢٣٤٬٥٦٧` in `ar-EG`, `۱٬۲۳۴٬۵۶۷` in `fa-IR` and `1.234.567` in `de-DE`. So for an
Arabic or Persian browser the live score plate (`hud.js` `scoreText`), the distance line,
results, Garage prices, Endless goals and the share text show digits the arcade display
font has no glyphs for (it falls back to a system face, breaking the monospaced HUD), and
for a German browser "1.234 PTS" reads like a decimal. Other call sites already pass
`'en-US'` (`home-hooks.js`, `compete-ui.js`), so the codebase is inconsistent, not decided.
The whole UI is English caps (`<html lang="en" translate="no">`, ticket 0326), so numbers
should match it. Reference: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/toLocaleString
(default locale = host locale).

## What
One shared `fmtInt(n)` (`Number.prototype.toLocaleString('en-US')`, rounding as today) in a
module already in the main bundle (`src/hud.js` or `src/format.js` if main has room;
main is near budget, so the helper must be a few lines and may replace code). Replace every
bare `.toLocaleString()` in `src/` (`grep -rn "toLocaleString()" src`) with it, including
`sharelink.js` and `racestage.js`. Keep existing `'en-US'` calls working or point them at
the helper. No visible change for `en-*` browsers. Do not touch `src/worker/`.

## Acceptance criteria
- [x] `grep -rn "toLocaleString()" src` finds nothing (every call names a locale or uses `fmtInt`)
- [x] With the browser locale set to `ar-EG`, the live score plate, results card score and Garage price show Latin digits with commas (`1,234 PTS`)
- [x] With `de-DE`, a 1,234 score reads `1,234`, not `1.234`
- [x] `en-US` output is byte-identical to today for existing unit and e2e specs
- [x] Main JS and every lazy chunk stay within their gzip budgets (`budget.spec`)

## Test plan
Unit test for `fmtInt` (0, 999, 1234, 1234567, negative, NaN → `0`). One small e2e spec
(own file, short: CI's `check` job has ~1-3 min headroom) using Playwright
`locale: 'ar-EG'` that starts a race, drives score above 1,000 via the sim and asserts the
`#score`-style plate and `#endScoreText` match `/^[0-9,]+/`.

## Out of scope
Translating any text; locale-aware time formats (race times use fixed `m:ss.t`).
