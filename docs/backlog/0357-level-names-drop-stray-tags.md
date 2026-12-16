---
id: 0357
title: Level names lose the stray "3D", "HEAT 5", "EXPRESS" and "DUB" tags
status: shipped
priority: P2
size: S
lens: content
created: 2026-12-16
pr: 412
---

## Why
Playing a fresh build in 2D view (the default), the race banner reads
"LVL 1: CLOCK HOLLOW 2026 3D" and the grid sheet repeats it. "3D" is a view toggle the
player controls (TITLE → VIEW 2D/3D, key T), not part of the place, so the banner is wrong
whenever the view is 2D and redundant when it is 3D. The same prototype-era suffixes sit on
the other levels: "CEDAR RIDGE 2088 HEAT 5" (heat is a live HUD value that changes), "RED
ROCK CANYON EXPRESS", "NEO-2015 SKYWAY DUB". They read as placeholder text next to the
invented district names the vision asks for (pillar 1, original identity). `src/data.js`
`WORLD_LEVELS[*].name` / `subtitle` are the single source.

## What
In `src/data.js` rename: LVL 1 → `LVL 1: CLOCK HOLLOW 2026`, LVL 2 → `LVL 2: RED ROCK
CANYON`, LVL 3 → `LVL 3: NEO-2015 SKYWAY`, LVL 4 → `LVL 4: CEDAR RIDGE 2088`; subtitle of
LVL 1 `3D Orange Toy-Track • Town Square Clock Tower` → `Orange Toy-Track • Town Square Clock
Tower`. Levels 5 and 6 unchanged. No id, index or save field changes (ids are the keys).
`src/live/controller.js:60` strips the "LVL n:" prefix with a regex; check it still holds.
Update any test or doc that quotes the old strings.

## Acceptance criteria
- [x] No `WORLD_LEVELS[*].name` or `subtitle` contains `3D`, `HEAT`, `EXPRESS` or `DUB`
- [x] Banner, grid sheet, pause sheet and event cards show the new names (screenshot 1280x720 and 390x844)
- [x] Ids, indices and the save key are untouched; old saves still load
- [x] No name is longer than before, so no new wrapping on the 390 px phone banner

## Test plan
Unit test over `WORLD_LEVELS` asserting the forbidden words are absent and every name still
matches `/^LVL \d: /`; run the existing e2e smoke and phone-layout specs.

## Out of scope
Renaming the levels' ids, rewriting the legacy named homages (ticket 0189), era names.
