---
id: 0315
title: A tab left open across a deploy says "NEW VERSION READY" and reloads at a safe moment
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-11-30
pr: 338
---

## Why
The service worker (scripts/sw-template.js) calls `skipWaiting()` and `clients.claim()`, so a tab
that stays open across a deploy keeps running the old JS while the worker serves the new files.
src/offline.js recovers only after the fact: a `vite:preloadError` (an old page asking for a chunk
the new deploy removed) triggers one blind `location.reload()`, which can land mid-menu or mid-race
setup. There is no `controllerchange` handler anywhere in `src/`. An installed phone PWA stays
resident for days, so this is the common case, and the player sees either a stale game or a sudden
reload. Reference: https://web.dev/articles/service-worker-lifecycle (the update flow).

## What
In `src/offline.js` (already loaded at boot, so keep the code to a few lines), note when
`navigator.serviceWorker` fires `controllerchange` after the page already had a controller (first
install is not an update). Set a flag `offline.updateReady`. Show a small pill on the title (reuse
the offline pill's slot and styles, no new CSS budget beyond a few bytes) reading "NEW VERSION —
TAP TO RELOAD". Tapping or pressing Enter on it reloads. Never reload by itself and never show it
during PLAYING, the countdown or results; the preload-error recovery stays as is.

## Acceptance criteria
- [ ] First-ever SW install does not show the pill; a controller change on a page that already had
      one does
- [ ] The pill is a real button: keyboard and pad reachable, labelled, ≥ 24 px target
- [ ] Activating it reloads once and the pill is gone on the new page
- [ ] Not shown while a race is running or on the results card
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no overlap with the offline pill

## Test plan
E2E (small dedicated spec): load the built app, dispatch a synthetic `controllerchange` on
`navigator.serviceWorker` after a controller exists (stub `controller`), assert the pill appears on
the title and not during a started race; click it and wait for the navigation. Unit: the
"was this an update" predicate.

## Out of scope
Auto-reloading; changelog text; a prompt on the 10 s boot-failure path (0312).
