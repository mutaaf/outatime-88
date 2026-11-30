---
id: 0314
title: A second open tab never overwrites the first tab's progress
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-11-30
pr: 337
---

## Why
`SaveStore` (src/save.js) keeps one in-memory `data` object per tab and `save()` writes the whole
object to `localStorage`. Nothing listens for the `storage` event (grep of `src/` finds no
`addEventListener('storage'`), so with the game open in two tabs (a phone browser restoring an old
tab, a desktop player who opened a second window for the leaderboard) the tab that saved last
replaces the other's medals, flux, garage and bests with its stale copy. Progress loss is the one
failure a player never forgives, and the game's whole loop is earning those numbers.
Reference: the `storage` event fires in every *other* same-origin document when localStorage changes
(https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event).

## What
In a small new module (`src/save-sync.js`, imported from `src/save.js` or the boot path without
growing `main.js`), listen for `storage` events whose `key === SaveStore.key`. When another tab
saved: if no race is in progress (`GameState.status !== 'PLAYING'`), re-read the key into
`SaveStore.data` through the same merge `load()` uses (`ensureGarage` and `grantEarnedCars` too),
so the next `save()` writes the merged truth. During a race, remember that a newer save exists and
apply it when the race ends, before the results card saves. Never reload the page and never show a
dialog. `save-backup.js` restore already guards its own writes; keep that guard.

## Acceptance criteria
- [ ] Two pages on the same origin: page A earns flux / a medal, page B (idle on the title) then
      reads A's values without a reload, and B's next `save()` does not lower any of them
- [ ] A save arriving mid-race does not change the live race; it is applied after the race, before
      the results save
- [ ] A junk or deleted key from another tab leaves the in-memory save untouched
- [ ] No new listener cost per frame; main.js stays under its budget (budget.spec.js)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse

## Test plan
E2E (small dedicated spec): open two pages in one browser context, write a save with more flux on
page A via `SaveStore.save()`, `expect.poll` page B's `SaveStore.data.fluxCoins`; then save on B and
read localStorage: still A's flux plus B's change. Unit: the merge helper given junk / null / lower
values.

## Out of scope
Live cross-tab sync of an in-progress race; conflict UI; multi-device sync (needs a server).
