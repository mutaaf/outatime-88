---
id: 0388
title: Settings → DRIVER LEVEL: one tap sets difficulty, pace, fair field and coach tips together
status: shipped
priority: P1
size: M
lens: accessibility
created: 2026-12-28
pr: 463
---

## Why
The game now has many separate assists (difficulty 0050, pace 0332, fair field 0211, relaxed
start 0375, coach tips 0201, steering assist). A first-timer on a phone has to find and
combine four panels to get a gentle game. F1 25 solves this with Driving Proficiency
presets from Beginner to Elite that set the assists in one choice, plus a "simplified
controls" option: https://www.ea.com/able/resources/f1-25 (and the F1 22 assists pages
https://www.ea.com/able/resources/f1-22/ps4/assists). The Game Accessibility Guidelines also
ask for difficulty levels that bundle several settings and can be changed mid-game:
https://gameaccessibilityguidelines.com/provide-difficulty-levels/ . Nothing new in the sim:
this is a front door to settings that already exist.

## What
A DRIVER LEVEL row at the top of the Settings sheet (lazy settings panel chunk, no main
bytes): ROOKIE / DRIVER / PRO. Choosing one writes the existing keys in one save:
ROOKIE = difficulty `easy`, pace `80`, rivals `fair`, start `relaxed`, coach tips on;
DRIVER = today's defaults; PRO = difficulty `hard`, pace `100`, rivals `pack`, start `timed`.
The row shows the active level when the underlying keys match a preset exactly and reads
CUSTOM otherwise (derived, never stored, so no save migration). Rookie inherits the
"practice, not ranked" rules of pace and relaxed start already in place (results say so,
nothing posts). Pure helper `presetKeys(level)` / `levelOf(settings)` in `src/settings.js`
or a new tiny module imported only by the panel.

## Acceptance criteria
- [ ] Tapping each level sets exactly the listed keys and nothing else; the toggles below it update at once
- [ ] Changing any one underlying toggle afterwards turns the row to CUSTOM; restoring the keys restores the level name
- [ ] Defaults (a fresh save) read DRIVER; no new key in `SETTINGS_DEFAULTS`, old saves load unchanged
- [ ] ROOKIE races are not posted to the leaderboard or daily (same as relaxed start / pace)
- [ ] Row is a labelled radio group, keyboard and gamepad reachable, targets >= 24 px, works at 390x844 and 1280x720
- [ ] Main startup closure and race chunk budgets unchanged (`budget.spec`)

## Test plan
Unit test for `presetKeys`/`levelOf` round-trips and CUSTOM detection. One small e2e: open
Settings, pick ROOKIE, assert the stored settings and the results card's not-posted line;
pick DRIVER, assert defaults.

## Out of scope
New assists, changing what any single setting does, per-race level switching, ranked tiers.
