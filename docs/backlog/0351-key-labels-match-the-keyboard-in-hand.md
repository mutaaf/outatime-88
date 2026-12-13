---
id: 0351
title: Key hints and Settings show the letters printed on the player's keys (AZERTY, QWERTZ, Dvorak), not QWERTY names
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-13
pr: 399
---

## Why
Scout run 2026-12-08: bindings are stored as physical `KeyboardEvent.code` values
(`KeyW`, `KeyA`, ... in `src/keybinds.js`), which is right: WASD stays a left-hand cluster
on every layout. But every on-screen label comes from `keyName()`, which just strips the
`Key` prefix. On a French AZERTY keyboard the car's accelerate key is the physical key
printed **Z**, yet the title hint, controls reference, pause sheet and Settings all say
**W**; steer-left says **A** where the cap reads **Q**. A player who reads the hint and
presses the key printed "W" steers the wrong way. The static copy in `index.html` ("◀ A / D
TO STEER ▶", "Jump (W/Up)") has the same problem. MDN documents exactly this case: `code` is
the physical position, `key` follows layout, and `Keyboard.getLayoutMap()` returns the
printed string for a `code`, "if you want to display the correct keystrokes to the user"
(https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/getLayoutMap). It is Chromium-only
and may throw `SecurityError`, so it must be an enhancement with a safe fallback.

## What
- `src/keybinds.js`: add `setLayoutLabels(map)` holding a module-level `code -> label` table
  (empty by default). `keyName(code)` consults it first for `Key*`, `Digit*`, `Minus`, `Equal`,
  `Slash`, etc., uppercases the label, and otherwise behaves exactly as today. Keep `keyName`
  pure and synchronous.
- Boot (small module, not `main.js`: see 0115/0223 bundle headroom): if
  `navigator.keyboard?.getLayoutMap` exists, call it inside try/catch, copy the entries for the
  codes the game ever names (the bindable letters and digits plus the defaults) into
  `setLayoutLabels`, then re-render the visible key labels (a custom event the controls
  reference and Settings already re-read, or just call their existing refresh). On rejection
  or missing API: do nothing; labels stay QWERTY names.
- `index.html` static hints that spell out W/A/S/D: give them `data-key-code="KeyA"` style
  hooks (or generate them from `keyName`) so the same swap reaches them.
- Never changes what a key *does*, only what it is called. Settings rebind capture still stores `code`.

## Acceptance criteria
- [ ] Unit: with `setLayoutLabels({ KeyW: 'z', KeyA: 'q' })`, `keyName('KeyW') === 'Z'` and `keyName('KeyA') === 'Q'`; with no labels set, `keyName('KeyW') === 'W'` (unchanged); `keyName('Space')` and `ShiftLeft` are untouched.
- [ ] Unit: a non-string or unknown code still returns `'?'`/today's value; a label that is empty or longer than 3 characters (a dead key, a Unicode name) is ignored in favour of the QWERTY name.
- [ ] E2E (Chromium): stub `navigator.keyboard.getLayoutMap` to resolve `new Map([['KeyW','z'],['KeyA','q'],['KeyS','s'],['KeyD','d']])` before load; the title steer hint, the controls reference and the Settings key buttons show Z/Q/S/D; pressing the physical `KeyW` still accelerates.
- [ ] E2E: with `getLayoutMap` rejecting (`SecurityError`) or absent (Firefox/Safari), no console error and the labels read W/A/S/D as today.
- [ ] No new network host, no per-frame work (the table is filled once).

## Test plan
`tests/unit/keybinds.test.js` for `keyName` + `setLayoutLabels`; one short e2e spec using
`page.addInitScript` to stub the API (keep it under ~10 s: see the CI budget lesson in
`docs/LESSONS.md`).

## Out of scope
Layout detection for Firefox/Safari (no API there; QWERTY names remain), remapping defaults
per layout, and gamepad glyphs (0283).
