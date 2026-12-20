---
id: 0371
title: Retire the JarvisAI identifiers and delete the unused CAR_POOL table (no behaviour change)
status: shipped
priority: P2
size: S
lens: tech-health
created: 2026-12-20
pr: 435
---

## Why
Invariant 7 calls legacy homage names debt to be replaced, and 0287 already renamed the
roster identifiers. Two pieces are left. The co-pilot is still `JarvisAI`, `JARVIS_MODES`,
`#jarvisStatusText`, `#btnJarvisMode`, `#btnJarvisArToggle`, `jarvisMode`, `jarvisArEnabled`
(about 60 uses in 17 files, including 4 test files), while the player-facing name has been
LUMEN since 0001. And `CAR_POOL` (15 more driver/car/crew names in `src/data.js`, several of
which read as film cars by combination) is not used by the game at all: `src/` only imports it
in `main.js` without a use, and only three unit tests read it. Dead data that keeps the
homage names alive is debt with no upside. Found by grepping every export for a production reader.

## What
- Rename `JarvisAI` to `CoPilot`, `JARVIS_MODES` to `COPILOT_MODES`, and the `jarvis*` state
  fields and DOM ids to `copilot*` across `src/`, `index.html`, `src/styles.css` and the tests
  that name them (`steermode.test.js`, `race-specials.test.js`, `steering.spec.js`,
  `rivals.spec.js`, `render2d.spec.js`). Saved settings keys must not change: check
  `src/save.js` and `src/steermode.js` for a persisted `jarvis*` key and keep its string as is
  (a one-line comment says why), or read the old key as a fallback (invariant 6).
- Delete `CAR_POOL` from `src/data.js`, its unused import in `src/main.js`, and the three tests'
  use of it (`rival-ai.test.js`, `data.test.js`, `ip-strings.test.js`: they keep checking `ROSTER`).
  Update AGENTS.md / docs if they mention either name, and add `JarvisAI`, `jarvisStatusText`
  and `CAR_POOL` to the "legacy identifiers" lines of `tests/unit/ip-denylist.test.js` (as 0287 did).
- Land after 0370 so the two PRs do not touch the same lines.

## Acceptance criteria
- [ ] `grep -rniE "jarvis|CAR_POOL" src tests scripts index.html` returns only the denylist entries and, if needed, one commented persisted-key string
- [ ] `npm run lint` (no-undef) and the full unit suite green; no assertion edited except identifiers
- [ ] Cycling the co-pilot with I, the AR HUD toggle with J and the touch pills still work (existing steering e2e passes unedited apart from ids)
- [ ] Settings and saves load into the same co-pilot mode as before (the scout found no persisted `jarvis*` key; if the Builder finds one, its string stays)
- [ ] Main startup JS is not larger (identifiers cross chunk boundaries as export names, so shorter names are real bytes: 0287 saved ~26 B); `budget.spec.js` green

## Test plan
Existing unit and e2e specs, edited only for the identifier. Edit `steering.spec.js` / `rivals.spec.js`
only where an id is named (grep first); if a heavy spec must change, keep the edit to ids so
the flake guard has little to repeat.

## Out of scope
Any behaviour, copy or stat change (0370 handles strings). Changing a saved key's spelling.
