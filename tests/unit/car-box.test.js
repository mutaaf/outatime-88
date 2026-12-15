// The player car's screen box (GameState.carBox, src/render/car-box.js): the exact bounds of the
// car's rect turned by its roll, so labels and the docked coach chip stay clear of the car without
// a hit wobble (chassisRoll ~ -1.1) blowing the box up to the header and past the screen's bottom.
import { describe, it, expect } from 'vitest';
import { rolledCarBox } from '../../src/render/car-box.js';

const corners = (px, py, hx, top, bottom, rad) => [[-hx, top], [hx, top], [-hx, bottom], [hx, bottom]]
  .map(([x, y]) => [px + x * Math.cos(rad) - y * Math.sin(rad), py + x * Math.sin(rad) + y * Math.cos(rad)]);

describe('rolledCarBox', () => {
  it('is the plain box with no roll', () => {
    const b = { x0: 0, y0: 0, x1: 0, y1: 0 };
    rolledCarBox(b, 370, 270, 135, -90, 52, 0);
    expect(b).toEqual({ x0: 235, y0: 180, x1: 505, y1: 322 });
  });

  for (const rad of [-1.11, -0.5, 0.3, 1.2, Math.PI / 2, Math.PI]) {
    it(`holds every corner of the rolled car and no more (roll ${rad.toFixed(2)})`, () => {
      const b = { x0: 0, y0: 0, x1: 0, y1: 0 };
      rolledCarBox(b, 370, 270, 135, -90, 52, rad);
      const c = corners(370, 270, 135, -90, 52, rad);
      const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
      expect(b.x0).toBeCloseTo(Math.min(...xs), 6);
      expect(b.x1).toBeCloseTo(Math.max(...xs), 6);
      expect(b.y0).toBeCloseTo(Math.min(...ys), 6);
      expect(b.y1).toBeCloseTo(Math.max(...ys), 6);
    });
  }

  it('a 740x360 hit wobble keeps the box under the header chip (main CI, 2026-12-15)', () => {
    // The car on the ground at 740x360 (pivot 270, frame half-width ~135, roof -90, wheels +52)
    // rolled -1.11 rad by a side hit: the old padding put the top at y 84 and the bottom at 462.
    const b = { x0: 0, y0: 0, x1: 0, y1: 0 };
    rolledCarBox(b, 370, 270, 135, -90, 52, -1.11);
    expect(b.y0).toBeGreaterThan(92);
    expect(b.y1).toBeLessThan(462);
  });

  it('writes into the box it is given (no allocation per frame)', () => {
    const b = { x0: 0, y0: 0, x1: 0, y1: 0 };
    expect(rolledCarBox(b, 0, 0, 1, -1, 1, 0.4)).toBe(b);
  });
});
