---
id: 0353
title: Vite 8.4.x grows the race-step and race-late chunks past their budgets; find the cause before upgrading
status: proposed
priority: P2
size: S
lens: tech-health
created: 2026-12-13
---

## Parked: no config fix on vite 8.4.4 (Builder, 2026-12-15)
Re-tested on vite **8.4.4** (Rolldown 1.5.0) against 8.3.8 (Rolldown 1.2.19), same source,
gzip level 9 as budget.spec. Sent back to `proposed` so the Builder stops picking it; the Keeper
should re-test on the next vite minor (8.5) or a Rolldown bump and set it `ready` once the
numbers fit.

| Budget (budget.spec) | 8.3.8 | 8.4.4 | Limit |
|---|---|---|---|
| main startup (index + static imports) | passes | 56.43 | 57 (passes) |
| race-step | 22.93 | 22.54 | 23 (passes now; failed on 8.4.2) |
| race-late | 2.994 | **3.023** | 3 |
| lazy 3D view closure (view + deps, minus index) | ~171.97 | **172.86** | 172 |

Cause: Rolldown 1.5 now resolves three.js's re-exports through, so `post.js` (bloom, lazy from
view) and `preview.js` import from `three.core.js` alone, and three is split into two chunks:
`three.core-*.js` (59.8 kB) beside `surfaces-*.js` (88.7 kB, which holds `three.module.js`).
On 8.3.8 both were one 147.6 kB `surfaces` chunk; two gzip streams cost ~0.9 kB. The small
`cars` chunk also folded into index (+1.47 kB index, -4.3 kB bridge), and race-late now imports
a new `proximity-cue` chunk instead of race-step, which adds ~30 B of import names.

Tried, none keeps every budget (view3d / race-late):
- `experimental.chunkOptimization: { mergeCommonChunks: false }`: 172.76 / 3.001.
- `experimental.chunkOptimization: { avoidRedundantChunkLoads: false }`: 178.86 / 3.10.
- Any `output.codeSplitting.groups` entry (three alone, three + surfaces.js, with or without
  `includeDependenciesRecursively: false`): 178.86 / 3.10. A group seems to switch off the
  automatic chunk optimizations, so it splits data/save/state out of index and makes it worse.
- `optimization.inlineConst: false`: 174.03 / 3.02.

What is left is a source change, not a config tweak: ~0.9 kB off the 3D view closure and ~30 B
off race-late (or a later Rolldown that keeps three in one chunk again). That would be its own
refactor ticket, not part of a tooling bump.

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
