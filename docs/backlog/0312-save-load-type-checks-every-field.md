---
id: 0312
title: A damaged or hand-edited save never loads a wrong-typed field into the game
status: ready
priority: P1
size: S
lens: tech-health
created: 2026-11-29
pr:
---

## Why
`SaveStore.load()` (src/save.js) merges the stored object over the defaults with `Object.assign` and normalises only `settings`, `upgrades` and `controls`. Checked in node on 2026-11-28: a stored `{"coins":"9"}` loads `coins` as the string `"9"` (so `coins + 5` becomes `"95"`), and `null`/`[]`/`"x"` blobs are parsed as saves. 0296 type-checks every field for a *restored backup code* only; the everyday load path has no such guard, and storage can be damaged by quota cuts, extensions or old builds. Whatever shape reaches `load()`, the game must boot with sane numbers (invariant 1, invariant 6).

## What
Add a pure `sanitizeSave(parsed, defaults)` (reuse 0296's field checker if one is exported; otherwise move it to its own import-free module, imported by both) and call it in `load()` before the merge: a non-object blob is ignored, and every top-level field whose type differs from its default's type (number/string/boolean/array/object) falls back to the default; numbers must be finite and, for coins/counters, `>= 0`. Unknown keys are kept (forward compatibility). Never rename or reinterpret a field (invariant 6). Main's bundle is near its budget: keep the module tiny or fold it into the existing 0296 chunk and load it only when a field fails a cheap check.

## Acceptance criteria
- [ ] `load()` with `{"coins":"9"}` yields the default numeric coins; with `null`, `[]`, `"x"`, `12` yields all defaults
- [ ] A real old-shape save (fixture from an existing unit test) still loads unchanged, field for field
- [ ] Unknown extra keys survive a load -> save round trip
- [ ] `budget.spec.js` passes (main <= 57 kB gz)
- [ ] No console errors at 1280x720 and 390x844 when booting with each damaged blob in localStorage

## Test plan
Unit test in `tests/unit/save.test.js` with the damaged blobs above plus the old-shape fixture. E2E: seed localStorage with `{"coins":"9","settings":5}` before load, boot, race one lap, assert the results screen shows a numeric coin total and no `pageerror`.

## Out of scope
Cloud/identity saves (src/racer-saves.js); a visible repair notice; backing up the bad blob.
