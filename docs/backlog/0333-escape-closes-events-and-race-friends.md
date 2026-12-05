---
id: 0333
title: Escape closes the Events screen and the Race Friends menu (it opens the Garage on top today)
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-05
pr: 366
---

## Why
Every keyboard player expects Escape to close a menu (WCAG 2.1.2 / the ARIA dialog pattern:
https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/). Scout play-through at 1280x720,
checking what Escape does on each title screen: Settings, Ranks and Garage close; **Events
(`#startModal`) and Race Friends (`#liveRoot`, menu view) do not. Escape falls through to
main.js's global key handler (`toggleGarageModal`), which opens the pause/Garage sheet on top
of them.** Measured: Events open → Esc → `startModal` and `garageModal` both visible. At
768x1024 the Race Friends card sits over a Garage sheet after one Escape. A pad player
already gets this right (pad B presses `btnCloseEvents`, src/home.js `CLOSE`), so only the
keyboard path is broken. Two more Escapes are then needed to dig out.

## What
- src/home.js (lazy): give `startModal` an `onEscape` in its `scopeFocus` call (`() =>
  $('btnCloseEvents').click()`), as the leaderboard and share sheet already do.
- src/live/controller.js (lazy): while `#liveRoot` shows its menu view, Escape clicks its
  `data-act="close"` button and stops the event reaching main's handler; in lobby/race/results
  views Escape keeps whatever it does today (do not change leave-room behaviour).
- No new chunk, nothing added to main.js.

## Acceptance criteria
- [ ] Title → EVENTS → Escape: Events closes, `garageModal` stays hidden, focus returns to the EVENTS button.
- [ ] Title → RACE FRIENDS → Escape: the menu closes, `garageModal` stays hidden, focus returns to the opener.
- [ ] Escape on the title with nothing open, and mid-race, behaves exactly as before (Garage / pause).
- [ ] Settings, Ranks, Garage, the share sheet and pad B are unchanged.
- [ ] Works at 390x844 touch (hardware keyboard) and 1280x720.

## Test plan
New small spec `tests/e2e/escape-menus.spec.js` (own file, see the flake-guard lesson):
open each of the two menus, press Escape, assert it hidden and `#garageModal` hidden; plus one
regression that Escape on a bare title still opens the Garage. Make it fail on today's code first.

## Out of scope
Closing the sheets with the browser Back button (ticket 0334).
