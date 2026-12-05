---
id: 0336
title: Ask the browser to keep the save once you have earned something
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-05
pr: 369
---

## Why
Coins, unlocked cars, best times and the ghost all live in localStorage. Without a
persistence grant, browsers may evict site data under storage pressure, and Safari clears
script-written storage after 7 days without interaction for sites not added to the Home
Screen. A player who returns after a fortnight to an empty garage loses the whole
career. `grep -ri "storage.persist" src` finds nothing (0158 only planned it), and the
backup code (0296) is opt-in. Sources: MDN `StorageManager.persist()`
https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist and WebKit
"Full Third-Party Cookie Blocking and More" (7-day cap)
https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/.

## What
New tiny module `src/persist-save.js`: after the first finished race (or first purchase),
once per install, call `navigator.storage.persist()` inside try/catch with feature
detection (`navigator.storage?.persist`), skip if `persisted()` is already true, remember
the attempt in the save under a new key so it is not repeated, never prompt or show UI
(Chrome decides silently on engagement; Firefox may ask, which is acceptable only from a
user gesture, so call it from the results screen's button handler, not on a timer).
Settings → career stats sheet may show a quiet "SAVE PROTECTED" / "SAVE MAY BE CLEARED BY
THE BROWSER" line using the result.

## Acceptance criteria
- [x] `persist()` is called at most once per install and only after a race has finished or an item was bought
- [x] Missing API, a rejected promise and a throwing `persist` cause no console error and no behaviour change
- [x] The call is made from a user-gesture handler, not at boot (no request during the first 10 s of the title)
- [x] The line in the stats sheet matches the stored result and meets the 24 px target and contrast floors
- [x] Main bundle budget unchanged (load the module lazily if it would breach `check:budget`)

## Test plan
Unit test with a stubbed `navigator.storage` (resolve true, resolve false, reject, absent)
for the once-only and no-throw rules. E2E: stub `persist` in an init script, finish a race,
assert exactly one call and the stats line text.

## Out of scope
A custom install prompt, cloud save, any server.
