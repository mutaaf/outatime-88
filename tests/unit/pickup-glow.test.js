// Ticket 0387: a pickup's glow never projects wider than 90 px at 1280x720 in the 3D view, and
// draws before cars so a rival beside it always reads over it.
import { describe, it, expect } from 'vitest';
import { glowScale, GLOW_FRAC, GLOW_ORDER, CAR_ORDER } from '../../src/render3d/glow.js';

/** Projected width in px of a `size`-wide plane at `scale`, `dist` away, `h` px tall view. */
const px = (scale, dist, fov, h, size = 3) => (size * scale * h) / (2 * dist * Math.tan((fov * Math.PI) / 360));

describe('pickup glow size cap (0387)', () => {
  it('projects at most 90 px wide at 1280x720 at every distance and FOV', () => {
    for (const fov of [60, 62, 68, 76, 85]) {
      for (const base of [0.9, 1.3]) {
        for (let d = 0.5; d < 1500; d *= 1.07) {
          expect(px(glowScale(base, d, fov), d, fov, 720)).toBeLessThanOrEqual(90 + 1e-9);
        }
      }
    }
  });

  it('the ~150 px close-up the scout saw is now capped', () => {
    // 3 x 1.3 = 3.9 units wide at 60° FOV: 150 px means ~16 units away.
    const d = (3.9 * 720) / (2 * 150 * Math.tan(Math.PI / 6));
    expect(px(1.3, d, 60, 720)).toBeCloseTo(150, 0);
    expect(px(glowScale(1.3, d, 60), d, 60, 720)).toBeCloseTo(90, 6);
  });

  it('is monotonic in distance and leaves far glows at full size', () => {
    let prev = 0;
    for (let d = 0.1; d < 2000; d += 0.7) {
      const s = glowScale(1.3, d, 62);
      expect(s).toBeGreaterThanOrEqual(prev);
      expect(s).toBeLessThanOrEqual(1.3);
      prev = s;
    }
    expect(glowScale(1.3, 200, 62)).toBe(1.3);
    expect(glowScale(0.9, 200, 62)).toBe(0.9);
  });

  it('caps a share of the view height, so a phone gets the same proportion', () => {
    expect(GLOW_FRAC).toBeCloseTo(0.125, 10);
    const d = 5, fov = 80;
    expect(px(glowScale(1.3, d, fov), d, fov, 844) / 844).toBeCloseTo(GLOW_FRAC, 10);
  });

  it('draws glows before cars', () => {
    expect(GLOW_ORDER).toBeLessThan(CAR_ORDER);
    expect(GLOW_ORDER).toBeGreaterThan(0); // after the road and props (renderOrder 0)
  });
});
