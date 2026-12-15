---
id: 0354
title: On a landscape phone the place banner, crash line and pickup pill never stack in the road centre
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-14
pr: 407
---

## Why
Pillar 3 (AGENTS.md § 1): at speed the player must parse the screen in a glance, "one
announcement channel (never two texts on top of each other)". A scout run at 844x390 (a phone
on its side, 78 mph, Endless-style start road) caught three callouts in the road centre at once:
the announcer banner "⬆ YOU'RE 4TH! / KEEP PUSHING" (y≈97–140), the canvas crash line
"💥 BLOCKED! HOLD DRIFT TO SLIDE UNDER! x2" (y≈137–150, touching the banner's bottom edge,
same width band) and a "HP FULL!" pill (y≈165–182) right under them. Together they cover the
band of road where the next obstacle is, in a viewport only 390 px tall. The crash line is the
one the player must read (it names the input that clears the hazard, 0253), yet it is drawn on
the canvas on top of, not instead of, the announcer. 0347 solved the same collision for the fork
cards and 0220 for impact vs pickup labels; this is the announcer vs crash line vs status pill case.
No ticket covers it (grep BLOCKED/KEEP PUSHING in `docs/backlog/`: only 0220/0253/0254, which
check pads and popups, not the announcer).

## What
Reuse the 0347 mechanism (`blocked()` / hold in `src/announcer.js`): while the crash line or a
"HP FULL!"-style status pill is on screen, the announcer holds its slot (the slot already showing
is paused, queued entries keep their priority and stay fresh, per LESSONS 2026-12-12) and resumes
when the crash line fades. Where a hold is not possible (the announcer is mid-warp call), the
crash line is placed below the announcer's measured rect instead of at its fixed y. Confirm in
code first which of the two is the smaller change and take that one only; do not add a third
channel. Touches `src/announcer.js` and the crash-line placement in `src/race-step.js`
/ `src/popups.js`; main's startup budget (57 kB gz) must not grow, so put any new glue in the
existing race chunks.

## Acceptance criteria
- [ ] At 844x390 and 932x430, with the announcer showing "YOU'RE 4TH!" and a hazard crash line
      triggered, the two rects do not intersect (gap ≥ 4 px) in any frame sampled over 3 s
- [ ] The crash line stays on screen for its full existing duration (no shortening to make room)
- [ ] The announcer's queued entry still plays afterwards, not dropped as stale (LESSONS 2026-12-12)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; placement unchanged there if already clear
- [ ] `prefers-reduced-motion` behaviour unchanged; no new per-frame allocations
- [ ] No frame-time regression (e2e perf probe within budget); budget.spec.js green

## Test plan
Extend an existing small overlap spec (not offline/compete/live, per LESSONS 2026-12-11): start a
race at 844x390, force the announcer line through the existing test hook, trigger a HIGH_LIGHT_GATE
impact, sample `#announcerMain`'s rect and the crash-line rect every 100 ms for 3 s via the
`GameState` box the label publishes, assert no intersection. Unit-test any pure placement helper.

## Out of scope
Redesigning the announcer, re-ranking its priorities, other phone sizes (covered by 0220/0254).
