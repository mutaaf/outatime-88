---
id: 0370
title: The co-pilot, the Arc Roadster and its livery stop borrowing an armoured-suit hero's vocabulary
status: shipped
priority: P1
size: S
lens: authenticity
created: 2026-12-20
pr: 434
---

## Why
Pillar 1 and invariant 7: every name is ours. The roster car `ARC_ROADSTER_88` is shown as
"Mark-88 Arc Roadster", driven by "Ada Voss & LUMEN" of "Voss Dynamics", with a red-and-gold
paint, a self-healing hull, and a livery in the garage called "Arc Mark-88". The co-pilot
speaks "Target X neutralized via Mark-88 Arc Pulse Beam" (it is read aloud by the browser's
voice), its AR line says "Holographic Mark-88 AR Visor & Target Lock restored", and the
hidden co-pilot bar says "Mark-88 Arc-Flux online". "Mark-N" + "Arc" + an AI companion + a
holographic visor + red and gold is one specific film hero, by combination (the lesson from
2026-10-17: a reference can come from the combination, not from any one word).
`tests/unit/ip-denylist.test.js` carries `J.A.R.V.I.S` and `Iron Man` but nothing catches
`Mark-88` or `Arc Mark`, so the gap is silent.
Found by reading `src/data.js` and grepping `src/` for what the co-pilot says (Scout, 2026-12-20).

## What
Player-visible strings only. Ids, saves and behaviour do not move (invariant 6: `ARC_ROADSTER_88`
and the livery id `ARC_MK88` stay as saved ids).
- `src/data.js`: `car: 'Mark-88 Arc Roadster'` becomes an invented name with no "Mark-N" and no
  "Arc" (for example "Voss Aurora Roadster"); the livery `name: 'Arc Mark-88'` becomes a colour
  name in the style of its neighbours (for example "Ember Gold"). `driver: 'Ada Voss & LUMEN'`
  and the franchise can stay (LUMEN is already our co-pilot's name).
- `src/race-specials.js` (the beam line), `src/race-step.js` ("Arc-Flux core at maximum
  capacity…"), `src/main.js` (the AR HUD line) and `index.html` (`#jarvisStatusText` default):
  reword to LUMEN, "pulse beam", "AR visor" and "flux core" with no "Mark-88" and no "Arc".
- Comments in `src/race-specials.js`, `src/render/sprites.js`, `src/state.js`: same wording.
- `tests/unit/ip-denylist.test.js`: add `Mark-88`, `Mark 88` and `Arc Mark` so the old strings
  cannot return (the denylist already scans comments, so reword those too).
- Do NOT rename identifiers here (`JarvisAI`, `jarvis*` ids: ticket 0371).

## Acceptance criteria
- [ ] `grep -rniE "\bmark-88|mark 88|arc mark|arc roadster|arc pulse|arc-flux" src index.html` returns nothing (the `\b` skips the title's `.wordmark-88` class)
- [ ] The garage shows the roadster and its livery under the new names; the garage still lists the same cars, a save that owns `ARC_ROADSTER_88` / has `ARC_MK88` painted loads unchanged
- [ ] `ip-denylist.test.js` fails if any removed string is re-added (revert one to prove it)
- [ ] The pulse-beam kill still announces the target by name and still speaks (test asserts the new wording)
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse (garage name fits its card at 320 px too)
- [ ] Main startup JS and the garage chunk not larger by more than a few bytes (`budget.spec.js`)

## Test plan
Unit: denylist additions; a `data.test.js` line that no roster/livery name matches /mark-\d|arc\b/i;
`race-specials.test.js` updated for the new beam line (grep every spec for the old strings first:
`grep -rn "neutralized\|Arc Pulse" tests`). E2E: none new (put any garage-name check in a small
spec of its own; never extend a heavy spec).

## Out of scope
Renaming the identifiers (0371). The other roster entries whose combination reads as a film
reference (0372, operator's call). Changing any id, save key or stat.
