---
id: 0353
title: Vite 8.4.x grows the race-step and race-late chunks past their budgets; find the cause before upgrading
status: ready
priority: P2
size: S
lens: tech-health
created: 2026-12-13
---

## Why
Keeper run 2026-12-13: `npm outdated` offers vite 8.3.8 → 8.4.2 (a minor). With 8.4.2 and no
source change, `npm run check:fast` is green but `tests/e2e/budget.spec.js` fails two tests:
`race-step-*.js` is 23.67 kB gzipped (limit 23; 8.3.8 builds it under) and `race-late-*.js` is
over its 3 kB limit. The main entry chunk also grew (index ~56.08 kB gzipped before its static
imports, against a 57 kB startup limit). Same source, so the bundler (Rolldown) changed its
minification or chunking. Budgets are a ratchet, so the upgrade was deferred, not forced.

## What
- Reproduce on a clean tree: `npm i vite@8.4.2`, `npm run build`, compare gzipped chunk sizes with 8.3.8.
- Find which 8.4 change causes it (release notes; a `build.rolldownOptions` minify or chunking
  option may restore the old output). Only apply a config tweak if it keeps every budget.
- If it cannot be fixed, wait for a later 8.4.x/8.5 and re-test; do not raise a limit for a tooling bump.

## Acceptance criteria
- [ ] With the newer vite, `npx playwright test tests/e2e/budget.spec.js` passes with no limit raised.
- [ ] `package.json` and the lockfile pin the new vite.

## Test plan
`npm run build` then `npx playwright test tests/e2e/budget.spec.js`.

## Out of scope
Raising any budget; other dependency bumps (vitest 5 and tailwind 4 are majors, separate tickets).
