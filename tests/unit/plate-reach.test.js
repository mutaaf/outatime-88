// Ticket 0354: how high the floating plates reach on screen while a crash line is up, so the
// announcer can hold its slot instead of drawing on top of them (src/main.js `blocked`).
import { describe, it, expect } from 'vitest';
import { LABEL, layoutLabels, fallbackBox, labelSlots, plateReach } from '../../src/popups.js';

const measure = (s) => s.length * 8;
const F = LABEL.fovMax, crop = (1 - 1 / F) * 0.46;

function lay(list, rw, rh, still = false) {
  const out = labelSlots();
  const box = fallbackBox(rw, rh, { x0: 0, y0: 0, x1: 0, y1: 0 });
  const n = layoutLabels(list, box, rw, rh, measure, out, still);
  return { out, n };
}

describe('plateReach', () => {
  it('is 2 (nothing) with no plates or only pickup plates', () => {
    expect(plateReach([], labelSlots(), 0, 390, false)).toBe(2);
    const list = [{ label: '💚 HP FULL!', life: 0.6, maxLife: 0.7 }];
    const { out, n } = lay(list, 844, 390);
    expect(n).toBe(1);
    expect(plateReach(list, out, n, 390, false)).toBe(2);
  });

  it('reports the topmost plate (crash line or the pill above it) at the FOV crop that lifts it most', () => {
    const rw = 844, rh = 390;
    const list = [
      { label: '💥 BLOCKED! HOLD DRIFT TO SLIDE UNDER!', hit: true, life: 0.7, maxLife: 0.7 },
      { label: '💚 HP FULL!', life: 0.7, maxLife: 0.7 },
    ];
    const { out, n } = lay(list, rw, rh);
    expect(n).toBe(2);
    let top = Infinity;
    for (let k = 0; k < n; k++) top = Math.min(top, out[k * LABEL.stride + 1]);
    const r = plateReach(list, out, n, rh, false);
    // Its whole float is counted (still to rise), and the deepest crop lifts a plate above the middle.
    const f = (top - LABEL.rise) / rh;
    expect(r).toBeCloseTo(Math.min(f, (f - crop) * F), 6);
    expect(r).toBeLessThan(top / rh);
    // Reduced motion: no float.
    const s = lay(list.map((e) => ({ ...e })), rw, rh, true);
    let topS = Infinity;
    for (let k = 0; k < s.n; k++) topS = Math.min(topS, s.out[k * LABEL.stride + 1]);
    const fs = topS / rh;
    expect(plateReach(list, s.out, s.n, rh, true)).toBeCloseTo(Math.min(fs, (fs - crop) * F), 6);
  });

  it('counts only what is left of the float', () => {
    const rw = 844, rh = 390;
    const list = [{ label: '💥 BLOCKED!', hit: true, life: 0.35, maxLife: 0.7 }];
    const { out, n } = lay(list, rw, rh);
    const f = (out[1] - LABEL.rise * 0.5) / rh;
    expect(plateReach(list, out, n, rh, false)).toBeCloseTo(Math.min(f, (f - crop) * F), 6);
  });

  // 0363: on a short landscape phone a chain or coin plate reaches the banner's slot too.
  it('with `any`, reports chain and pickup plates as well (and still 2 with none drawn)', () => {
    const rw = 844, rh = 390;
    const list = [
      { label: '⚡ NEAR MISS x3', chain: true, life: 0.7, maxLife: 0.7 },
      { label: '🪙 +50', life: 0.7, maxLife: 0.7 },
    ];
    const { out, n } = lay(list, rw, rh);
    expect(n).toBe(2);
    expect(plateReach(list, out, n, rh, false)).toBe(2);
    let top = Infinity;
    for (let k = 0; k < n; k++) top = Math.min(top, out[k * LABEL.stride + 1]);
    const f = (top - LABEL.rise) / rh;
    expect(plateReach(list, out, n, rh, false, true)).toBeCloseTo(Math.min(f, (f - crop) * F), 6);
    expect(plateReach([], labelSlots(), 0, rh, false, true)).toBe(2);
  });
});
