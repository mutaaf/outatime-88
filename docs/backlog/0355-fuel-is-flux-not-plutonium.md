---
id: 0355
title: The pickup, fuel and perk names say FLUX, not plutonium or 1.88 gigawatts
status: shipped
priority: P1
size: S
lens: authenticity
created: 2026-12-15
pr: 408
---

## Why
Invariant 3.7 says named homages are legacy debt and new content uses invented names. A
sweep of the strings a player reads found the film's own fuel vocabulary still on screen:
the score plate for the blue core reads "+6000 ⚡ 1.88GW!" (seen in a 1280x720 Endless run
at ~10 s), the HUD meter label reads "1.88GW FLUX" on desktop, Endless fuel warnings say
"LOW PLUTONIUM!" / "OUT OF PLUTONIUM!" and the death cause says "RAN OUT OF PLUTONIUM", the
ROAR special announces "1.88 GW ROAR SHOCKWAVE!", an upgrade perk reads "+25% Faster 1.88GW
Flux Charge" and a car is titled "Plutonium Twin-Turbo V6". Gigawatts plus plutonium plus
time travel is the one fuel trope the film is known for. The game already has its own word,
FLUX (the meter, the cash, the charge); the core pickup should just be a FLUX CORE.
Internal ids (`PLUTONIUM`, `flux: 'plutonium'`) are not shown and stay, so saves and the
Worker's run log are untouched.

## What
Change player-visible strings only, to FLUX wording:
- `src/race-step.js` (~501) pickup plate: `+${pts} ⚡ FLUX CORE!`.
- `index.html` (~208) HUD label: `FLUX` (drop the `1.88GW ` span).
- `src/hazard-run.js` (194, 197) and `src/hazards.js` (41): LOW FLUX / OUT OF FLUX / RAN OUT OF FLUX; tip "Grab the glowing blue cores to keep the tank up." stays.
- `src/race-specials.js` (150): `🟣 ROAR SHOCKWAVE!`.
- `src/data.js` (270 perk text, 473 car title): invented wording (`+25% Faster Flux Charge`, a car name with no "Plutonium").
- Update the tests that quote these strings (race-specials, popups, label-pads, crash-line specs) and the matching rows in `docs/ACCESSIBILITY.md` and `docs/BALANCE.md`; keep `guide/` true if it names any of them.

## Acceptance criteria
- [ ] No player-visible string in `src/`, `index.html` or `guide/` contains "plutonium", "1.88GW" or "1.88 GW" (case-insensitive); internal identifiers and comments may.
- [ ] The score plate for a core, the Endless fuel warnings and the death cause all read FLUX wording, and the plate still fits the popup width at 390x844 (label-pads unit test updated, no clipping).
- [ ] Saves, run payloads and unit balance numbers are unchanged (`flux: 'plutonium'` key and `PLUTONIUM` type kept).
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse; no new console errors; no bundle-budget breach (strings only).

## Test plan
Add `tests/unit/ip-strings.test.js`: read `index.html` and the player-facing string tables
(data.js perks and car titles, the hazards cause table) and assert none matches
`/plutonium|1\.88\s?GW/i`; plus a source scan of `triggerAnnouncement(` and popup-label
literals in the files above. Update the existing string assertions. One screenshot of the
plate and the HUD at both sizes for the PR body.

## Out of scope
Renaming internal ids or save fields; the 1955 / 2026 sign work in proposed 0189; any
audio change.
