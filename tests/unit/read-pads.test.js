import { describe, it, expect, afterEach, vi } from 'vitest';
import { readPads } from '../../src/input.js';

// Ticket 0331: navigator.getGamepads() throws a SecurityError when Permissions Policy blocks it
// (an iframe without `gamepad`, a strict privacy mode). readPads() never throws.
describe('readPads', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is an empty list when the API throws', () => {
    vi.stubGlobal('navigator', { getGamepads: () => { throw new DOMException('blocked', 'SecurityError'); } });
    expect(readPads()).toEqual([]);
  });

  it('is an empty list when the API is missing or returns nothing', () => {
    vi.stubGlobal('navigator', {});
    expect(readPads()).toEqual([]);
    vi.stubGlobal('navigator', { getGamepads: () => null });
    expect(readPads()).toEqual([]);
    vi.stubGlobal('navigator', undefined);
    expect(readPads()).toEqual([]);
  });

  it('passes a working list straight through, calling the API once', () => {
    const list = [null, { connected: true }];
    const getGamepads = vi.fn(() => list);
    vi.stubGlobal('navigator', { getGamepads });
    expect(readPads()).toBe(list);
    expect(getGamepads).toHaveBeenCalledTimes(1);
  });

  it('reuses one frozen empty list (no allocation per call)', () => {
    vi.stubGlobal('navigator', {});
    expect(readPads()).toBe(readPads());
  });
});
