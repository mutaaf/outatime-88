---
id: 0389
title: Settings → MOVE YOUR PROGRESS: copy or paste a save code to carry medals, cars and best times to another browser
status: ready
priority: P1
size: M
lens: tech-health
created: 2027-01-01
pr:
---

## Why
All progress (medals, unlocks, garage, flux, best times, settings) lives in one
localStorage save, and the game is explicitly account-free (AGENTS.md § Privacy model). So a new phone, a
cleared browser, Safari's storage eviction for unvisited sites, or switching from the
phone to the TV all start the player from zero, with no way back. 0213 warns when saving
is impossible and persist-save asks the browser to keep the data, but nothing lets the
player carry it. A copy/paste save code (the classic idle-game "export save") needs no
server, account or new host. WebKit documents the eviction: https://webkit.org/tracking-prevention/ .

## What
A small lazy module `src/save-transfer.js` (loaded only when the Settings row is opened, so
zero main-bundle bytes) with pure `encodeSave(data)` / `decodeSave(text)`: JSON of the
SaveStore data minus the bulky ghost, deflated with `CompressionStream` when available
(plain base64 otherwise), prefixed `OA88-1:` plus a short checksum. Settings gets a
"MOVE YOUR PROGRESS" row with COPY CODE (clipboard, with a select-all textarea fallback)
and PASTE CODE (textarea + APPLY). APPLY validates, runs the result through the same
normalise/migrate path a normal load uses, shows a one-line summary ("3 cars, level 4,
1 240 flux. Replace this browser's progress?") and only then writes. Never merges silently,
never touches the leaderboard identity key (initials stay per browser).

## Acceptance criteria
- [ ] encode then decode round-trips a populated save exactly (unit test, including an old-schema save that migrates)
- [ ] Garbage, a truncated code, a wrong prefix or a bad checksum is rejected with a readable message and leaves the save untouched
- [ ] APPLY needs an explicit confirm step showing what will be replaced; cancel changes nothing
- [ ] No new host, no network call, no new runtime dependency; main startup closure and chunk budgets unchanged (`budget.spec`)
- [ ] Row is keyboard, gamepad and touch reachable with labels and >= 24 px targets at 390x844 and 1280x720; the pause-sheet rule of the LESSONS 2026-12-28 row still holds (hidden on `[data-from="race"]`)

## Test plan
`tests/save-transfer.test.js` (round trip, corruption cases, migration). An e2e spec fills a
save, copies the code, clears storage, pastes it and asserts the title shows the same
best and garage. Run every spec that opens Settings (see LESSONS 2026-12-28).

## Out of scope
QR or server-side sync, cloud saves, exporting the ghost, merging two saves.
