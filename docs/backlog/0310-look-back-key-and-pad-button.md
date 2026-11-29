---
id: 0310
title: LOOK BACK on keyboard and gamepad (hold a key or the right-stick click to see behind)
status: shipped
priority: P1
size: M
lens: accessibility
created: 2026-11-29
pr: 329
---

## Why
The rear view exists but only touch can reach it: `InputState.lookBack` is written in one
place, src/touch/touch-ui.js (~594, the REAR pad and the 2D look-drag). `grep -rn "lookBack ="
src` finds no keyboard or gamepad writer, and the 3D camera (src/render3d/view.js:952) already
reads it. AGENTS.md invariant 8 says every control has a keyboard path; a desktop or pad player
cannot see the rival crews and the patrol closing from behind, which the nemesis and rival-radio
features keep telling them about. The Xbox Accessibility Guidelines ask for equivalent input
paths on every platform input: https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/107

## What
Add a hold-to-look-back action: default key `KeyL` (rebindable through src/keybinds.js, listed in
the pause sheet's controls reference from 0204) and gamepad
right-stick click (R3, remappable through 0298's remap). While held it sets `InputState.lookBack`;
release clears it. In 2D it must show the same mirror the touch kit draws (src/touch/mirror.js);
load it lazily on first use so main's startup bundle (57 kB budget, ~54.7 today) does not grow
beyond the key handler. No sim change; calm motion keeps the mirror but skips any slide animation.

## Acceptance criteria
- [ ] Holding L during a race sets `InputState.lookBack` true; releasing it, pausing, blur or a
      crash-to-results clears it (no stuck mirror).
- [ ] 2D shows the rear mirror while held on a desktop viewport with no touch kit loaded; 3D orbits back.
- [ ] R3 does the same on a pad, and the pad glyph hint (0283) names it.
- [ ] The key appears in Settings → keys and the pause controls reference, and can be rebound.
- [ ] budget.spec.js stays green (main ≤ 57 kB); the mirror code is not in the startup chunk.
- [ ] Works at 390x844 touch (unchanged REAR pad) and 1280x720 keyboard.

## Test plan
Unit: keybinds default + conflict test for the new action. E2E (new small spec): race at 1280x720,
`keyboard.down('KeyL')` → `InputState.lookBack === true` and the mirror canvas visible; `keyup`
and `blur` → false.

## Out of scope
A new camera mode, mirror redesign, rear traffic changes.
