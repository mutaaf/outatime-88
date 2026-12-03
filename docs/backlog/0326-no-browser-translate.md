---
id: 0326
title: Tell browsers not to auto-translate the game
status: shipped
priority: P1
size: S
lens: tech-health
created: 2026-12-03
pr: 356
---

## Why
The game is English-only, but a lot of players are not (kids on school Chromebooks and
phones with a non-English system language). Chrome and Edge then offer, or silently apply,
page translation. Translation rewrites the DOM text nodes the HUD updates every frame
(`textContent` writes in `src/hud.js`), can break change-only writes, and mangles invented
names that are the identity of the game (OUTATIME, CHRONO CREW, era and track names,
nameplates) and the 3-letter initials field. `index.html` has `<html lang="en">` but no
`translate="no"` and no `notranslate` meta, so the browser is free to try (grep: zero hits
in `src/` and `index.html`). Reference: the HTML `translate` attribute, and Google's
documented `<meta name="google" content="notranslate">`:
https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/translate and
https://developers.google.com/search/docs/crawling-indexing/special-tags

## What
Add `translate="no"` to `<html>` and `<meta name="google" content="notranslate">` to
`index.html` and to `pad.html` (the TV controller, which also shows live-updated text).
Leave `guide/index.html` translatable: it is plain reading text with no script. No JS.

## Acceptance criteria
- [ ] `index.html` and `pad.html` carry `translate="no"` on `<html>` and the notranslate meta
- [ ] `guide/index.html` is unchanged and still translatable
- [ ] Zero new requests, zero console errors; startup CSS/JS budgets unchanged
- [ ] The built `dist/outatime/index.html` contains both after `npm run build`

## Test plan
Unit test `tests/unit/no-translate.test.js` reads the built or source HTML and asserts the
attribute and meta on the two game pages and their absence on the guide. Existing boot
smoke stays green.

## Out of scope
Actually translating the game (a localisation project, needs its own design); the guide.
