---
id: 0345
title: The game canvas gets a role and name so a screen reader doesn't land on an unlabelled graphic
status: shipped
priority: P1
size: S
lens: accessibility
created: 2026-12-11
pr: 390
---

## Why
A DOM sweep of the title found every button, input and image named and the live regions
in place, but `#gameCanvas` (index.html line 55) has no role, name or `aria-hidden`: it
is the one unnamed non-text node in the page and the whole game is drawn on it. The
garage preview canvas already says "Car preview — drag to turn", so this is an
inconsistency, not a policy. A canvas the player can't read should either be named
(`role="img"`) with a pointer to where the race is announced, or hidden from the
accessibility tree; WCAG 4.1.2 (Name, Role, Value) expects named non-text content, and
canvas guidance says to give it a role and name:
https://www.chartjs.org/docs/latest/general/accessibility.html (the `role="img"` +
`aria-label` pattern). The race itself is already narrated through the polite live
regions (`announcerContainer`, `hudPlaceCall`, `raceStage`).

## What
In `index.html`, give `#gameCanvas` `role="img"` and an `aria-label` such as
"OUTATIME 88 road view. Race updates are read out as text." No JS change, no CSS change.
Keep it out of the tab order (no `tabindex`).

## Acceptance criteria
- [ ] `#gameCanvas` has `role="img"` and a non-empty `aria-label`
- [ ] The label does not repeat the title dialog's own label word for word
- [ ] The canvas is not focusable (`tabindex` absent) and the Tab order on title and in a race is unchanged
- [ ] Works at 390x844 touch and 1280x720 keyboard/mouse
- [ ] No console errors; budget spec unchanged (index.html is not a gzip-budgeted chunk)

## Test plan
Add an assertion to an existing small a11y spec (or a new two-line spec): load `/outatime/`,
`expect(page.locator('#gameCanvas')).toHaveAttribute('role', 'img')` and a non-empty
`aria-label`; assert `document.activeElement` never becomes the canvas after pressing Tab 5 times.

## Out of scope
Describing the road scene beyond the label, a canvas fallback subtree, or any new live region.
