---
id: 0311
title: Enforce a startup CSS budget in budget.spec.js (AGENTS.md says 25 kB, reality is 33 kB)
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-11-29
pr: 330
---

## Why
AGENTS.md § Budgets promises "CSS ≤ 25 kB gzipped (today ~17 kB)". Measured on main today
(`gzip -9` of `dist/outatime/assets/index-*.css`) it is ~32.8 kB, and `tests/e2e/budget.spec.js`
has no CSS check at all (docs/LESSONS.md, 2026-11-28, 0308). A budget nothing enforces drifts
silently, and CSS blocks first paint on a phone. Reference on render-blocking CSS cost:
https://web.dev/articles/critical-rendering-path/render-blocking-css

## What
Add a CSS test to tests/e2e/budget.spec.js that gzips (level 9) the entry CSS the title loads
and fails above a limit set at today's size plus ~1 kB (about 34 kB), logging the number like the
JS budget does. Correct the AGENTS.md budget line to the real figure and say the limit is a
ratchet: lower it whenever a ticket trims CSS, never raise it without a note. Do not change any
CSS in this ticket.

## Acceptance criteria
- [x] budget.spec.js fails if the entry CSS exceeds the limit (prove by temporarily lowering it).
- [x] The CI log prints `[budget] startup css X kB gzipped (limit N)`.
- [x] AGENTS.md's CSS figures match the measured size.
- [x] No source CSS changes; `npm run check` green.

## Test plan
The new assertion in budget.spec.js is the test; run it locally with the limit lowered to see it fail.

## Out of scope
Actually shrinking the CSS (a follow-up once the number is visible), the lazy CSS files.
