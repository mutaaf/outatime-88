---
id: 0385
title: Race progress bar rival chips fan out instead of stacking at the start
status: ready
priority: P2
size: S
lens: player-feel
created: 2026-12-26
pr:
---

## Why
Scout playthrough at 1280x720 and 390x844: while the field is bunched (grid and first
seconds), the progress-bar markers "YOU ▲R C V K D" are packed edge to edge and the
rival letters touch, so the bar cannot be parsed in a glance. A progress bar's job is to
say who is ahead; when everyone is within a few percent it says nothing.

## What
In the progress-bar marker layout, when two markers' centres are closer than one chip
width, offset them vertically (stagger over two rows) or nudge horizontally while keeping
true position as a small tick. Keep ordering by distance, the player on top, and no
per-frame allocation (reuse an array).

## Acceptance criteria
- [ ] With all six cars within 2% of the track, no two chips overlap (rect test) at
      390x844 and 1280x720.
- [ ] Chip positions still follow true progress once the field spreads out.
- [ ] Honors `prefers-reduced-motion` (no animated re-fanning; snap).
- [ ] Zero new per-frame allocations (existing allocation probe passes).

## Test plan
Unit: a pure `layoutChips(positions, width)` returns non-overlapping offsets for bunched and
spread inputs. E2E: on the grid, assert chip rects are pairwise disjoint.

## Out of scope
New markers, the live-race roster, changing chip colours.
