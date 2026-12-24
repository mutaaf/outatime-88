// Ticket 0380: a rival closing from behind gets one chevron at the bottom of its lane.
import { describe, it, expect, vi } from 'vitest';
import { CLOSE_BEHIND, REAR, rearThreat, rearGap, laneX, placeChevron, rearPulse, drawChevron } from '../../src/rear-threat.js';
import { ROAD_CFG } from '../../src/data.js';
import { LABEL } from '../../src/popups.js';

// You at z 10000 doing 1000 world units/s, 105 long.
const me = { x: 0, z: 10000, vz: 1000, halfL: 105 };
// A rival whose front bumper is `gap` behind your rear bumper, doing `vz`.
const car = (gap, vz = 2000, extra = {}) => ({ id: `R${gap}`, worldZ: me.z - me.halfL - gap - 115, halfL: 115, offset: 0.48, vz, ...extra });

describe('rearThreat', () => {
  it('returns the nearest closing body behind you', () => {
    const far = car(2000), near = car(600);
    expect(rearThreat(me, [far, near])).toBe(near);
    expect(rearGap(me, near)).toBeCloseTo(600);
  });

  it('ignores a car falling back or holding station, even the nearest', () => {
    const slow = car(300, 900), same = car(400, 1000), fast = car(1500, 2000);
    expect(rearThreat(me, [slow, same, fast])).toBe(fast);
    expect(rearThreat(me, [slow, same])).toBe(null);
  });

  it('has a range edge at CLOSE_BEHIND', () => {
    expect(rearThreat(me, [car(CLOSE_BEHIND, 3000)])).not.toBe(null);
    expect(rearThreat(me, [car(CLOSE_BEHIND + 1, 3000)])).toBe(null);
  });

  it('shows only a car that would reach you within REAR.ttc, closing at REAR.minMph or more', () => {
    // 1000 u/s faster: reaches 2500 within 2.5 s, not 2600.
    expect(rearThreat(me, [car(1000 * REAR.ttc)])).not.toBe(null);
    expect(rearThreat(me, [car(1000 * REAR.ttc + 100)])).toBe(null);
    // 125 world units/s per mph: a car 2 mph faster right behind you is not a threat, 3 mph is.
    expect(rearThreat(me, [car(100, 1000 + 2 * 125)], 125)).toBe(null);
    expect(rearThreat(me, [car(100, 1000 + REAR.minMph * 125)], 125)).not.toBe(null);
    // The pace setting scales world units per mph: the same rule in mph.
    expect(rearThreat(me, [car(100, 1000 + 2 * 40)], 40)).toBe(null);
    expect(rearThreat(me, [car(100, 1000 + 4 * 40)], 40)).not.toBe(null);
  });

  it('drops it once it is level with you (or ahead), parked or taken down', () => {
    expect(rearThreat(me, [car(0)])).toBe(null);
    expect(rearThreat(me, [car(-200)])).toBe(null); // beside you
    expect(rearThreat(me, [car(500, 2000, { takenDown: true })])).toBe(null);
    expect(rearThreat(me, [car(500, 2000, { idle: true })])).toBe(null);
    expect(rearThreat(me, [null, undefined])).toBe(null);
    expect(rearThreat(null, [car(500)])).toBe(null);
    expect(rearThreat(me, null)).toBe(null);
  });
});

describe('laneX', () => {
  it('matches the 2D road projection at the car row (src/projection.js)', () => {
    const rw = 800, rh = 600, y = rh * 0.86;
    // Half the road at the player's segment: cameraDepth / playerZOffset · roadWidth / 2 · rw.
    const half = (ROAD_CFG.cameraDepth / ROAD_CFG.playerZOffset) * (ROAD_CFG.roadWidth / 2) * rw;
    expect(laneX(1, 0, 400, y, rw, rh, 60) - 400).toBeCloseTo(half, 3);
    expect(laneX(0.2, 0.2, 333, y, rw, rh, 60)).toBe(333); // your own lane: under you
  });

  it('maps left lanes left and right lanes right, wider toward the bottom edge', () => {
    const rw = 800, rh = 600;
    const l = laneX(-0.48, 0, 400, rh * 0.93, rw, rh, 80), r = laneX(0.48, 0, 400, rh * 0.93, rw, rh, 80);
    expect(l).toBeLessThan(400);
    expect(r).toBeGreaterThan(400);
    expect(r - 400).toBeGreaterThan(laneX(0.48, 0, 400, rh * 0.86, rw, rh, 80) - 400);
  });
});

describe('placeChevron', () => {
  const rw = 400, rh = 300, out = { x: 0, y: 0, s: 0 };
  const visBottom = rh * (0.46 + 0.54 / LABEL.fovMax);

  it('sits at the bottom of what stays on screen, in its lane', () => {
    expect(placeChevron(out, 320, 16, rw, rh, null, [], 0)).toBe(true);
    expect(out.x).toBe(320);
    expect(out.y + 16 * 0.55 / 2).toBeLessThanOrEqual(visBottom - REAR.gap + 1e-9);
    expect(out.y).toBeGreaterThan(rh * 0.8);
  });

  it('is kept inside the cropped screen edges', () => {
    placeChevron(out, -50, 16, rw, rh, null, [], 0);
    expect(out.x - 8).toBeGreaterThanOrEqual(rw * (1 - 1 / LABEL.fovMax) * 0.5);
    placeChevron(out, rw + 50, 16, rw, rh, null, [], 0);
    expect(out.x + 8).toBeLessThanOrEqual(rw - rw * (1 - 1 / LABEL.fovMax) * 0.5);
  });

  it('slides off the side of the car its lane clips', () => {
    const carBox = { x0: 160, y0: 200, x1: 240, y1: rh };
    expect(placeChevron(out, 172, 16, rw, rh, carBox, [], 0)).toBe(true);
    expect(out.x + 8).toBeLessThan(carBox.x0);
    expect(placeChevron(out, 232, 16, rw, rh, carBox, [], 0)).toBe(true);
    expect(out.x - 8).toBeGreaterThan(carBox.x1);
  });

  it('lifts over a touch pad in the way, never onto one', () => {
    const pads = [300, 230, 380, rh];
    expect(placeChevron(out, 340, 16, rw, rh, null, pads, 1)).toBe(true);
    expect(out.y + 16 * 0.55 / 2).toBeLessThan(230);
  });

  it('draws nothing when no clear spot is left in the lower half', () => {
    const pads = [0, rh * 0.45, rw, rh];
    expect(placeChevron(out, 200, 16, rw, rh, null, pads, 1)).toBe(false);
  });

  it('a lane under the car\'s middle (your own) lifts over its roof, never beside it', () => {
    const carBox = { x0: 160, y0: 200, x1: 240, y1: rh };
    for (const x of [195, 200, 205]) {
      expect(placeChevron(out, x, 16, rw, rh, carBox, [], 0)).toBe(true);
      expect(out.x).toBe(x);
      expect(out.y + 16 * 0.55 / 2).toBeLessThan(carBox.y0);
    }
  });
});

describe('rearPulse and drawChevron', () => {
  it('pulses at REAR.hz (≤ 2 Hz) and holds still under reduced motion', () => {
    expect(REAR.hz).toBeLessThanOrEqual(2);
    const period = 1 / REAR.hz;
    expect(rearPulse(0.1, false)).toBeCloseTo(rearPulse(0.1 + period, false), 9);
    expect(rearPulse(0.125, false)).not.toBeCloseTo(rearPulse(0.375, false), 3);
    for (const t of [0, 0.1, 0.33, 1.7]) expect(rearPulse(t, true)).toBe(1);
    for (let t = 0; t < 2; t += 0.05) { expect(rearPulse(t, false)).toBeGreaterThanOrEqual(0.6); expect(rearPulse(t, false)).toBeLessThanOrEqual(1); }
  });

  it('strokes one chevron (outline + colour) and restores alpha and line style', () => {
    const ctx = { globalAlpha: 1, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn() };
    drawChevron(ctx, 50, 50, 20, '#ff0', 0.7);
    expect(ctx.stroke).toHaveBeenCalledTimes(2);
    expect(ctx.strokeStyle).toBe('#ff0');
    expect(ctx.globalAlpha).toBe(1);
    expect([ctx.lineCap, ctx.lineJoin]).toEqual(['butt', 'miter']); // nothing leaks into the rest of the pass
  });
});
