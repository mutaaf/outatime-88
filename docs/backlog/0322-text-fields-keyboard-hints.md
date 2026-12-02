---
id: 0322
title: The initials and save-code fields tell phone keyboards what they are
status: shipped
priority: P2
size: S
lens: accessibility
created: 2026-12-02
pr: 349
---

## Why
`#initialsInput` (`index.html:997`) sets `autocapitalize` and `spellcheck` but not
`autocorrect="off"`, `enterkeyhint` or `autocomplete="off"` on the input itself, and the
save-code boxes (`#saveCodeIn`, `index.html:786`) lack `autocorrect="off"` and `enterkeyhint`.
On iOS Safari three arcade letters ("DEZ", "KAI") get autocorrected or replaced by a
predictive-text suggestion, and the return key reads "return" instead of the action it
performs. Mobile-first text entry guidance:
https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/enterkeyhint and
https://web.dev/articles/sign-in-form-best-practices (autocomplete, autocorrect).

## What
In `index.html`: on `#initialsInput` add `autocomplete="off" autocorrect="off" enterkeyhint="send"`;
on `#saveCodeIn` add `autocorrect="off" enterkeyhint="done"`. Confirm pressing Enter still
submits `#initialsForm` (it already does through the form). No JS change expected.

## Acceptance criteria
- [x] `#initialsInput` has `autocorrect=off`, `autocomplete=off`, `enterkeyhint=send`
- [x] `#saveCodeIn` has `autocorrect=off` and `enterkeyhint=done`
- [x] Enter in the initials field still posts the score (existing e2e stays green)
- [x] No size change to main bundle beyond the HTML bytes

## Test plan
Unit or e2e attribute assertion on the elements above (the HTML is static, so one
`toHaveAttribute` per field).

## Out of scope
New fields, validation changes, an on-screen keyboard.
