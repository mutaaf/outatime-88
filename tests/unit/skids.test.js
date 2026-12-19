import { describe, it, expect } from 'vitest';
import { createSkids, SKID_CAP, SKID_GAP, SKID_LIFE, SKID_WHEEL, SKID_MIN, SKID_OFF } from '../../src/skids.js';

const STEP = 1 / 120;
const drifting = () => ({ status: 'PLAYING', speed: 80, playerY: 0, playerX: 0.2, wheelSpin: 0, tyreSlip: 0.8, isDrifting: true, braking: false, wallGrind: false, trackPos: 10000, visualPlayerZ: 11250 });
const straight = () => ({ ...drifting(), tyreSlip: 0, isDrifting: false });

/** Drive `secs` of sim steps at `ups` track units per second. */
function drive(sk, s, secs, ups = 3000, on = true) {
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    s.trackPos += ups * STEP; s.visualPlayerZ += ups * STEP;
    sk.step(STEP, s, on);
  }
}

describe('skid marks (ticket 0369)', () => {
  it('a 1 s drift at speed writes marks at the car, ~one per gap of travel; driving straight writes none', () => {
    const sk = createSkids();
    const s = straight();
    drive(sk, s, 2);
    expect(sk.count).toBe(0);
    const d = drifting();
    drive(sk, d, 1);
    expect(sk.count).toBeGreaterThan(3000 / SKID_GAP - 3);
    expect(sk.count).toBeLessThanOrEqual(3000 / SKID_GAP + 1);
    const last = (sk.head + SKID_CAP - 1) % SKID_CAP;
    expect(d.visualPlayerZ - sk.z[last]).toBeLessThan(SKID_GAP); // at the tyres, in track Z
    expect(sk.x[last]).toBeCloseTo(0.2);
    expect(SKID_WHEEL).toBeGreaterThan(0.05); // drawn at both rear wheels either side of x
  });

  it('marks stay at their track position as the car drives on', () => {
    const sk = createSkids();
    drive(sk, drifting(), 0.5);
    const first = sk.z[0];
    drive(sk, straight(), 1);
    expect(sk.z[0]).toBe(first);
  });

  it('links a run into one strip and breaks it when the slide stops', () => {
    const sk = createSkids();
    const d = drifting();
    drive(sk, d, 0.3);
    const n1 = sk.count;
    expect(sk.link[0]).toBe(0);
    expect(sk.link[1]).toBe(1);
    Object.assign(d, { isDrifting: false, tyreSlip: 0 });
    drive(sk, d, 0.3);
    Object.assign(d, { isDrifting: true, tyreSlip: 0.8 });
    drive(sk, d, 0.3);
    expect(sk.link[n1]).toBe(0); // a new strip, not a line across the gap
  });

  it('has hysteresis: a slide dipping just under the start level for a moment stays one strip', () => {
    expect(SKID_OFF).toBeLessThan(SKID_MIN);
    const sk = createSkids();
    const d = { ...drifting(), isDrifting: false, tyreSlip: 0.25 + 0.55 / 1.4 }; // level 0.55
    drive(sk, d, 0.2);
    const n1 = sk.count;
    d.tyreSlip = 0.25 + 0.45 / 1.4; // level 0.45: under SKID_MIN, over SKID_OFF
    drive(sk, d, 0.2);
    expect(sk.count).toBeGreaterThan(n1);
    for (let i = 1; i < sk.count; i++) expect(sk.link[i]).toBe(1);
    d.tyreSlip = 0;
    drive(sk, d, 0.1);
    d.tyreSlip = 0.25 + 0.45 / 1.4; // 0.45 does not start a new mark
    const n2 = sk.count;
    drive(sk, d, 0.2);
    expect(sk.count).toBe(n2);
  });

  it('a hit that shoves the car back mid-drift starts a new strip instead of drawing backwards', () => {
    const sk = createSkids();
    const d = drifting();
    drive(sk, d, 0.2);
    const n = sk.count;
    d.trackPos -= 135; d.visualPlayerZ -= 135;
    sk.step(STEP, d);
    expect(sk.count).toBe(n + 1);
    expect(sk.link[n]).toBe(0);
  });

  it('writes nothing in the air, off (3D view / LOW tier) or when not racing', () => {
    const sk = createSkids();
    drive(sk, { ...drifting(), playerY: 30 }, 1);
    drive(sk, drifting(), 1, 3000, false);
    drive(sk, { ...drifting(), status: 'PAUSED' }, 1);
    expect(sk.count).toBe(0);
  });

  it('the ring is fixed: 60 s of drifting reuses the same typed arrays and never grows', () => {
    const sk = createSkids();
    const arrays = [sk.z, sk.x, sk.a, sk.t, sk.link];
    drive(sk, drifting(), 60);
    expect(sk.count).toBe(SKID_CAP);
    expect([sk.z, sk.x, sk.a, sk.t, sk.link]).toEqual(arrays);
    for (const a of arrays) expect(a.length).toBe(SKID_CAP);
    expect(sk.z).toBe(arrays[0]);
    // The newest entries overwrote the oldest: every live z is from the last stretch of the drive.
    let min = Infinity;
    for (let i = 0; i < SKID_CAP; i++) min = Math.min(min, sk.z[i]);
    expect(min).toBeGreaterThan(11250 + 60 * 3000 - (SKID_CAP + 2) * SKID_GAP * 1.1); // spacing rounds up to whole sim steps
  });

  it('fades with age and is gone after its life; clear() empties it', () => {
    const sk = createSkids();
    const d = drifting();
    drive(sk, d, 0.2);
    const a0 = sk.alpha(0);
    expect(a0).toBeGreaterThan(0.3);
    drive(sk, straight(), SKID_LIFE / 2);
    expect(sk.alpha(0)).toBeLessThan(a0);
    expect(sk.alpha(0)).toBeGreaterThan(0);
    drive(sk, straight(), SKID_LIFE);
    expect(sk.alpha(0)).toBe(0);
    sk.clear();
    expect(sk.count).toBe(0);
  });
});

describe('skid mark drawing', () => {
  // A straight, flat road seen from above: segment i spans z 200i..200(i+1), screen y falls 10 px per segment.
  const segs = [];
  for (let i = 50; i < 70; i++) {
    segs.push({ index: i, trackType: 'ROAD', p1: { world: { z: i * 200 }, screen: { x: 400, y: 700 - (i - 50) * 10, w: 300 - (i - 50) * 5 } }, p2: { world: { z: (i + 1) * 200 }, screen: { x: 400, y: 690 - (i - 50) * 10, w: 295 - (i - 50) * 5 } } });
  }
  const fakeCtx = () => {
    const c = { fills: 0, pts: [], globalAlpha: 1, fillStyle: '' };
    c.save = c.restore = c.beginPath = c.closePath = () => {};
    c.moveTo = c.lineTo = (x, y) => c.pts.push([x, y]);
    c.fill = () => { c.fills++; };
    return c;
  };

  it('draws each linked pair as two thin quads on the road under the marks, none off the visible road', () => {
    const sk = createSkids();
    const d = { ...drifting(), playerX: 0, trackPos: 10000, visualPlayerZ: 10500 };
    drive(sk, d, 0.4); // z 10500 → ~11700, all on segments 52..58
    const ctx = fakeCtx();
    const n = sk.draw(ctx, segs, 200);
    expect(n).toBe(sk.count - 1);
    expect(ctx.fills).toBe(2 * n);
    for (const [x, y] of ctx.pts) {
      expect(y).toBeLessThanOrEqual(700);
      expect(y).toBeGreaterThan(500);
      expect(Math.abs(x - 400)).toBeLessThan(300 * (SKID_WHEEL + 0.05)); // at the wheels, near the centre line
    }
  });

  it('as the road flows on, the same marks draw lower on the screen (z fixed, projected y moves)', () => {
    const sk = createSkids();
    drive(sk, { ...drifting(), playerX: 0, trackPos: 10000, visualPlayerZ: 11000 }, 0.2); // z ~11000..11600
    const ys = (list) => { const c = fakeCtx(); sk.draw(c, list, 200); return c.pts.reduce((m, p) => m + p[1], 0) / c.pts.length; };
    const before = ys(segs);
    // One segment of driving: every segment now draws where the one in front of it did last frame.
    const moved = segs.map((s, k) => (k === 0 ? s : { ...s, p1: { ...s.p1, screen: segs[k - 1].p1.screen }, p2: { ...s.p2, screen: segs[k - 1].p2.screen } }));
    expect(ys(moved)).toBeGreaterThan(before);
  });

  it('skips marks on segments that are not visible this frame (behind the camera, a crest, a jump gap)', () => {
    const sk = createSkids();
    const d = { ...drifting(), trackPos: 1000, visualPlayerZ: 2000 };
    drive(sk, d, 0.3); // z ~2000..2900: segments 10..14, not in `segs`
    const ctx = fakeCtx();
    expect(sk.draw(ctx, segs, 200)).toBe(0);
    const gap = segs.map((s) => ({ ...s, trackType: 'GAP' }));
    const sk2 = createSkids();
    drive(sk2, { ...drifting(), visualPlayerZ: 10500 }, 0.3);
    expect(sk2.draw(fakeCtx(), gap, 200)).toBe(0);
  });
});
