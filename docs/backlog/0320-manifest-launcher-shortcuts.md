---
id: 0320
title: Home-screen long-press offers DAILY, ENDLESS and THIS WEEK shortcuts
status: shipped
priority: P2
size: S
lens: player-feel
created: 2026-12-02
pr: 346
---

## Why
`public/manifest.webmanifest` lists no `shortcuts`, though deep links already exist
(ticket 0110: `?play=daily`, `?play=infinite`, `?board=week`, see `src/deeplink.js`). An
installed player has to open the title and tap through each time. Long-pressing an installed
app icon is the cheapest "one tap to my daily race" there is, and costs no runtime code.
Reference: https://developer.mozilla.org/en-US/docs/Web/Manifest/shortcuts

## What
Add a `shortcuts` array (three entries, `name` + `short_name` + `url` under the
`/outatime/` scope, existing 192 px icon) for Daily Challenge, Endless Highway and This
Week's board. Deep links never start a race without a tap, so nothing else changes. Check
`src/offline.js` / `sw.js` serve those URLs offline (query strings on a navigation).

## Acceptance criteria
- [x] The manifest has 3 `shortcuts`, each `url` inside `scope`, each matching a param `parseDeepLink` accepts
- [x] Each shortcut URL loads offline (service worker installed, network off) to the right screen
- [x] Manifest still passes the existing manifest/offline specs; no new hosts; names are our own words

## Test plan
Unit test parses the manifest and feeds each `url` search to `parseDeepLink`; extend the
offline e2e with one shortcut URL.

## Out of scope
Screenshots in the manifest, share targets, badges.
