import { describe, it, expect } from 'vitest';
import { createWakeKeeper } from '../../src/wake.js';
import { createWakeKeeper as touchKeeper } from '../../src/touch/device.js';

// 0350: one keeper, shared by the touch kit and TV mode.
describe('shared wake keeper', () => {
  it('the touch kit re-exports the same keeper TV mode uses', () => {
    expect(touchKeeper).toBe(createWakeKeeper);
  });
  it('a refused request leaves it unheld and quiet', async () => {
    let n = 0;
    const nav = { wakeLock: { request: () => { n++; return Promise.reject(new Error('NotAllowedError')); } } };
    const w = createWakeKeeper(nav, { hidden: false, addEventListener() {} });
    w.set(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(n).toBe(1);
    expect(w.held()).toBe(false);
    expect(() => w.set(false)).not.toThrow();
  });
});
