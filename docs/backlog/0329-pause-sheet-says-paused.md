---
id: 0329
title: The pause sheet says PAUSED, not just "THE GARAGE"
status: shipped
priority: P1
size: S
lens: player-feel
created: 2026-12-04
pr: 360
---

## Why
Press Escape (or the pause pad) in a race and the sheet that opens is headed "THE GARAGE"
with the track name above it; nowhere on it does the word PAUSED appear (it is only in
the browser tab title, 0309). The player has to infer from a car showroom that the race
is frozen, and a first-time phone player who tapped the pause pad by accident sees a shop
screen. Pillar 3: parse the screen in a glance. Found by playing a race at 390x844 and
pressing Escape: `index.html` line ~564 has a single static `<h2 class="garage-title">THE GARAGE</h2>`.

## What
When the garage sheet is opened from a running race (status PAUSED), the heading reads
`PAUSED` (era-coloured like today's title) and the existing `♪` era-track line and
BACK TO THE TRACK button stay as they are; opened from the title or Events it still reads
`THE GARAGE`. Restore it on close. Set `aria-label`/`aria-labelledby` of the dialog from the
same text so screen readers hear "Paused". Touches `index.html`, the garage/pause open
and close code (`src/home.js` / `src/garage-ui.js`, find where the sheet opens), CSS only if
the longer or shorter word needs it.

## Acceptance criteria
- [x] Pausing a solo race shows a heading with the text PAUSED; opening the garage from the title shows THE GARAGE
- [x] After RESUME and a second pause the heading is PAUSED again; after quitting to the title and opening the garage it is THE GARAGE
- [x] The dialog's accessible name matches the visible heading
- [x] Fits at 320x568, 390x844 and 1280x720 with no wrapping or overlap
- [x] No per-frame work added

## Test plan
e2e: start a race, press Escape, assert the heading text PAUSED and the dialog's accessible
name; resume; quit to the title; open the garage and assert THE GARAGE.

## Out of scope
Redesigning the pause sheet's layout or contents; live races (they cannot pause).
