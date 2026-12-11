---
id: 0346
title: Add screenshots to the web manifest so the browser's install sheet shows the game
status: shipped
priority: P2
size: M
lens: content
created: 2026-12-11
pr: 391
---

## Why
`public/manifest.webmanifest` has `id`, `display_override`, `categories` and icons, but no
`screenshots`. Chrome on Android and desktop show a richer install dialog when the manifest
has them (a screenshot carousel and description instead of a bare name and icon), which is
the moment a player decides whether "Add to home screen" is worth it. The game is offline-ready
and already installable, so this only improves the pitch, it does not add a feature. Reference:
https://developer.chrome.com/docs/capabilities/web-apps/richer-install-ui

## What
Capture 2 narrow (390x844, `form_factor: "narrow"`) and 2 wide (1280x720, `form_factor: "wide"`)
screenshots of the title and a race with a one-off Playwright script (not committed), save them
as optimised PNG/JPEG under `public/icons/` or a new `public/shots/`, and list them in the
manifest with `src` (relative, no root-absolute URL), `sizes`, `type`, `form_factor` and `label`.
Total added weight under 300 kB, and none are precached by the service worker beyond what the
Data Saver rule (0339) already allows: check `src/offline.js` / the precache manifest so the
images are not added to the first-load precache.

## Acceptance criteria
- [x] Manifest has at least 1 `narrow` and 1 `wide` screenshot with `sizes`, `type`, `label`
- [x] Every screenshot URL resolves under `/outatime/` (base path invariant) and returns 200 in the built `dist/`
- [x] Screenshots show only original art (no debug overlay, no trademarked sign text)
- [x] Precache size does not grow (budget / offline spec unchanged)
- [x] Total added size under 300 kB

## Test plan
Extend the existing manifest unit/e2e test: parse the manifest, assert the screenshot entries'
shape and that each `src` exists in `dist/outatime/`; assert none appear in the SW precache list.

## Out of scope
Changing icons, the theme colour, shortcuts, or adding an install button in the UI.
