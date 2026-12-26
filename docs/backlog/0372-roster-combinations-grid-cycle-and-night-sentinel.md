---
id: 0372
title: Roster audit - the Grid Cycle and the Night Sentinel read as two film cars by combination
status: ready   
priority: P1
size: S
lens: authenticity
created: 2026-12-20
pr:
---

## Why
This is the operator's call, so it is `proposed`: do not start until the operator promotes it
(see 0189 and the 2026-10-26 lesson). Invariant 7 forbids film references and the 2026-10-17
lesson says a generic piece can become a reference by combination. Two visible roster cars
do, each defensible on one word, not on all of them:
- `GRID_CYCLE`: "Gen-5 Grid Cycle", crew "The Gridline" (Vex & Ion Arden), shape `LIGHTCYCLE`,
  a near-black body with a cyan neon glow, perk "Narrow Cyber-Hitbox • Leaves Neon Light-Ribbon".
  A neon two-wheeler that leaves a light wall on a grid is one specific film's vehicle.
- `NIGHT_SENTINEL`: "Nightwatch Coupe", crew "Night Sentinel Foundation" (Cal Steele), shape
  `SCANNER` (the sprite has a sweeping red scanner), black body, perk "Turbo-Boost Super Jump".
  A black coupe with a red scanner and a "Foundation" is one specific TV car.
Neither is on the denylist (the test lists the film and character names, not these).
Found while reading the roster for the 0370 ticket (Scout, 2026-12-20).

## What
Keep the gameplay (a narrow bike with the ribbon, a high-jump coupe) and change what identifies
it: rename the car, crew and perk wording, change the shape's identifying detail (for the
cycle: a ribbon that reads as a boost trail or exhaust, a different wheel and body silhouette;
for the coupe: an amber beacon bar or a lamp instead of the red sweeping scanner, a different body
colour), and keep ids (`GRID_CYCLE`, `NIGHT_SENTINEL`) for saves. Touches `src/data.js`,
`src/car-shapes.js` / `src/car-paint.js`, `src/render3d/meshes.js`, `docs/EASTER_EGGS.md`
if it lists either.

## Acceptance criteria
- [ ] No "Grid Cycle", "Gridline", "Light-Ribbon", "Nightwatch", "Night Sentinel" or red scanner sweep survives in `src/`
- [ ] Both cars keep their ratings (cars.test.js budget), ids, unlock rules and saved ownership
- [ ] `ip-denylist.test.js` gains the removed strings; 2D and 3D garage thumbnails and in-race sprites checked at 1280x720 and 390x844
- [ ] car-sprite and 3D mesh tests green; chunk budgets held (car-sprite, 3D view closure ~172 kB)

## Test plan
Denylist extension; `car-sprite.test.js` look checks; garage screenshots. Budget spec for the
3D closure (it has almost no headroom: put new mesh code behind the existing lazy chunks).

## Out of scope
The era backdrops (0189). New cars. Rebalancing.
