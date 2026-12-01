import { describe, it, expect } from 'vitest';
import { BREAK_MS, breakTier, createBreakNudge, breakLine } from '../../src/break-nudge.js';

const MIN = 60 * 1000;

describe('stretch-break nudge (ticket 0317)', () => {
  it('is every 30 minutes of racing', () => {
    expect(BREAK_MS).toBe(30 * MIN);
    expect(breakTier(0)).toBe(0);
    expect(breakTier(29 * MIN)).toBe(0);
    expect(breakTier(30 * MIN)).toBe(1);
    expect(breakTier(59 * MIN)).toBe(1);
    expect(breakTier(60 * MIN)).toBe(2);
    for (const junk of [NaN, -5, Infinity, undefined, null, '30']) expect(breakTier(junk)).toBe(0);
  });

  it('is false under 30 min, true at 30 min, then false until 60 min (a fake clock of race time)', () => {
    const n = createBreakNudge();
    n.add(29 * MIN);
    expect(n.due()).toBe(false);
    n.add(1 * MIN); // 30:00
    expect(n.due()).toBe(true);
    expect(n.due()).toBe(false); // shown once per half hour
    n.add(15 * MIN); // 45:00
    expect(n.due()).toBe(false);
    n.add(14 * MIN); // 59:00
    expect(n.due()).toBe(false);
    n.add(1 * MIN); // 60:00
    expect(n.due()).toBe(true);
    expect(n.due()).toBe(false);
    expect(n.total).toBe(60 * MIN);
  });

  it('one long jump past two half hours nudges once, then waits for the next', () => {
    const n = createBreakNudge();
    n.add(75 * MIN);
    expect(n.due()).toBe(true);
    expect(n.due()).toBe(false);
    n.add(14 * MIN); // 89:00
    expect(n.due()).toBe(false);
    n.add(1 * MIN); // 90:00
    expect(n.due()).toBe(true);
  });

  it('a line closed before it was shown stays pending for the next card', () => {
    const n = createBreakNudge();
    n.add(30 * MIN);
    expect(n.pending()).toBe(true);
    expect(n.pending()).toBe(true); // asking changes nothing
    n.add(2 * MIN); // the next card
    expect(n.pending()).toBe(true);
    n.seen();
    expect(n.pending()).toBe(false);
    expect(n.due()).toBe(false);
    n.add(28 * MIN);
    expect(n.pending()).toBe(true);
  });

  it('ignores junk time', () => {
    const n = createBreakNudge();
    for (const junk of [NaN, -MIN, Infinity, undefined, '30']) n.add(junk);
    expect(n.total).toBe(0);
    expect(n.due()).toBe(false);
  });

  it('says how long, that progress is safe, and nothing else', () => {
    expect(breakLine(30 * MIN)).toBe('30 MIN OF RACING — STRETCH BREAK? YOUR PROGRESS IS SAVED');
    expect(breakLine(64 * MIN)).toBe('60 MIN OF RACING — STRETCH BREAK? YOUR PROGRESS IS SAVED');
  });
});
