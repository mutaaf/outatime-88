---
id: 0330
title: Events: the "SELECT WORLD TOUR TRACK" heading stops wrapping into two crushed columns on phones
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-04
pr: 361
---

## Why
At 360x640 the EVENTS sheet shows "SELECT WORLD / TOUR TRACK" in orange on the left and
"PROGRESSIVE WAVE DIFFICULTY (WAVE 1 -> ∞)" in cyan on the right, each squeezed to half
the row and wrapping to two or three lines at 10px; they read as one jumbled label. The
cyan line is also jargon next to a track picker. `index.html` ~line 509 puts both spans in
one `flex items-center justify-between` row with no wrap or gap. Found by tapping EVENTS
on a 360px phone.

## What
Make that row wrap: heading on its own line, the difficulty note on the next line (or
`flex-wrap` with a `gap`), both left-aligned on phones, side by side again from `sm`.
Reword the note to plain words, e.g. "TRACKS GET HARDER EACH WAVE". Keep 10px as the
minimum text size (0267/0268 floor) and keep the colours. `index.html` and, if needed,
the Tailwind-style class list only; no JS.

## Acceptance criteria
- [x] At 320x568 and 360x640 the two labels never share a line and never wrap mid-phrase into more than one line each
- [x] At 1280x720 the row still reads as one tidy line
- [x] Text stays at or above the 10px floor and meets 4.5:1 contrast on the panel
- [x] The existing menu overlap/size audits stay green

## Test plan
Extend the menus layout spec (or `touch-layouts.spec.js`): open Events at 320x568 and
360x640 and assert the two spans have different `boundingClientRect().top` and neither is
taller than two text lines; at 1280x720 assert they share a row.

## Out of scope
Restyling the level cards, the driver picker or the START RACE bar.
