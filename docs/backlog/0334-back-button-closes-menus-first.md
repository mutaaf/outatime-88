---
id: 0334
title: Browser Back / the Android back gesture closes an open title menu instead of leaving the game
status: shipped
priority: P2
size: M
lens: player-feel
created: 2026-12-05
pr: 367
---

## Why
On a phone the usual way to dismiss a sheet is the back gesture. Scout test at 390x844 with
a touch context: open EVENTS, SETTINGS, RANKS or RACE FRIENDS from the title, call
`page.goBack()`; every time the page left `/outatime/` (the game's whole state is lost, and a
kid mid-menu drops out of the game). src/home.js already pushes one history entry per race
(Back = pause mid-race, home from results) and the touch kit does the same, so the pattern
exists; title menus simply never push an entry. Android's design guidance is that Back
dismisses the topmost transient surface before it navigates away:
https://developer.android.com/design/ui/mobile/guides/patterns/predictive-back .

## What
In src/home.js (lazy, already owns history): when a title menu (`startModal`, `settingsModal`,
`leaderboardModal`, `garageModal` opened from the title, the live menu) opens and the
race-entry rule does not apply, `pushState({ otMenu: 1 })` once; on `popstate` close the top
menu through its own close button (the same one pad B uses, `CLOSE` map) instead of leaving.
Closing a menu by its own button or Escape removes our entry with `history.back()` guarded by
the existing `skipPop` flag so it never double-pops. One entry however many menus stack. A
refresh or a deep link (`?garage`, `?room=`) must still land normally and never trap the user:
if the entry was not pushed this session, Back leaves as before.

## Acceptance criteria
- [ ] Title → EVENTS → Back: Events closes, URL stays `/outatime/`, a second Back leaves.
- [ ] Same for SETTINGS, RANKS and RACE FRIENDS; stacked menus (Settings → Racer panel) close one layer per Back.
- [ ] Opening then closing a menu with its own button leaves the history length as it was.
- [ ] Race start, pause, results → home Back behaviour unchanged (existing resume/home specs green).
- [ ] No console errors; no change to main's startup bundle size.

## Test plan
New spec `tests/e2e/back-menus.spec.js`: load via a prior `about:blank` entry, open each menu,
`goBack()`, assert the menu closed and `location.pathname` is `/outatime/`; assert history
length before/after a button close; one stacked case.

## Out of scope
Escape (0333), deep-link-opened menus, TV mode.
