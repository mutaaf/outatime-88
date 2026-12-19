// Skid marks (ticket 0369): a hard slide leaves dark rubber on the road that stays where you
// made it while the road flows on behind you. Lazy: part of the tyre-smoke chunk (src/smoke2d.js),
// which the race step already calls once a sim step and the 2D frame once a frame, so main
// carries only one null-checked call. Pure and allocation-free after createSkids(): one fixed
// ring of typed arrays (track z, lateral x in road half-widths, strength, time, linked-to-the-
// previous-entry), drawn as thin quads under everything that stands on the road, projected by
// the segments the 2D road just drew. The sim never reads it. The 3D view has no marks.
import { tyreSmokeLevel } from './smoke.js';

export const SKID_CAP = 96;
export const SKID_GAP = 120;   // track units between entries (~one per 1/40 s at 80 mph)
export const SKID_LIFE = 6;    // seconds of sim time until a mark has faded out
export const SKID_MIN = 0.5;   // tyre smoke level that starts a mark: drifts, real wheelspin, wall grinding
export const SKID_OFF = 0.35;  // ...and the level it must drop under to end it (hysteresis: no dashes at the edge)
export const SKID_WHEEL = 0.11; // rear wheels either side of the car's centre, in road half-widths (as the smoke)
const MAX_ALPHA = 0.5;

export function createSkids(cap = SKID_CAP) {
  const sk = {
    z: new Float64Array(cap), x: new Float32Array(cap), a: new Float32Array(cap),
    t: new Float64Array(cap), link: new Uint8Array(cap),
    head: 0, count: 0, clock: 0, lastZ: -Infinity,
  };
  const pa = { x: 0, y: 0, w: 0 }, pb = { x: 0, y: 0, w: 0 };

  /** One sim step: `on` false (3D view, LOW tier) writes nothing and ends the strip. */
  sk.step = (dt, s, on = true) => {
    sk.clock += dt;
    const lv = on ? tyreSmokeLevel(s) : 0;
    let run = sk.lastZ > -Infinity;
    if (lv < (run ? SKID_OFF : SKID_MIN)) { sk.lastZ = -Infinity; return; }
    const z = s.visualPlayerZ || s.trackPos + 1250;
    if (z < sk.lastZ) run = false; // shoved back by a hit: a new strip, never one drawn backwards
    else if (run && z - sk.lastZ < SKID_GAP) return;
    const i = sk.head;
    sk.z[i] = z; sk.x[i] = s.playerX; sk.a[i] = lv > 1 ? 1 : lv; sk.t[i] = sk.clock;
    sk.link[i] = run ? 1 : 0;
    sk.lastZ = z;
    sk.head = (i + 1) % cap;
    if (sk.count < cap) sk.count++;
  };

  /** How dark entry `i` draws now, 0..1 (strength fading over SKID_LIFE). */
  sk.alpha = (i) => {
    if (i >= sk.count) return 0;
    const k = 1 - (sk.clock - sk.t[i]) / SKID_LIFE;
    return k > 0 ? sk.a[i] * k : 0;
  };

  /** Screen point of track `z`, lateral `x` on the visible road `segs` (index order), or false. */
  function at(z, x, segs, segLen, out) {
    const idx = Math.floor(z / segLen);
    let lo = 0, hi = segs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1, seg = segs[mid];
      if (seg.index < idx) lo = mid + 1;
      else if (seg.index > idx) hi = mid - 1;
      else {
        if (seg.trackType === 'GAP') return false;
        const f = z / segLen - idx, p1 = seg.p1.screen, p2 = seg.p2.screen;
        out.w = p1.w + (p2.w - p1.w) * f;
        out.x = p1.x + (p2.x - p1.x) * f + x * out.w;
        out.y = p1.y + (p2.y - p1.y) * f;
        return true;
      }
    }
    return false;
  }

  /** Draw every linked pair on the visible road; returns how many pairs were drawn. */
  sk.draw = (ctx, segs, segLen) => {
    if (sk.count < 2 || !segs.length) return 0;
    let n = 0;
    ctx.save();
    ctx.fillStyle = '#120804';
    for (let i = 0; i < sk.count; i++) {
      if (!sk.link[i] || (i === sk.head && sk.count === cap)) continue; // the oldest's predecessor is the newest
      const al = sk.alpha(i);
      if (al <= 0) continue;
      const p = (i + cap - 1) % cap;
      if (!at(sk.z[p], sk.x[p], segs, segLen, pa) || !at(sk.z[i], sk.x[i], segs, segLen, pb)) continue;
      ctx.globalAlpha = al * MAX_ALPHA;
      const ha = Math.max(0.6, pa.w * 0.02), hb = Math.max(0.5, pb.w * 0.02);
      for (let side = -1; side <= 1; side += 2) {
        const xa = pa.x + side * SKID_WHEEL * pa.w, xb = pb.x + side * SKID_WHEEL * pb.w;
        ctx.beginPath();
        ctx.moveTo(xa - ha, pa.y);
        ctx.lineTo(xa + ha, pa.y);
        ctx.lineTo(xb + hb, pb.y);
        ctx.lineTo(xb - hb, pb.y);
        ctx.closePath();
        ctx.fill();
      }
      n++;
    }
    ctx.restore();
    return n;
  };

  sk.clear = () => { sk.head = 0; sk.count = 0; sk.lastZ = -Infinity; };
  return sk;
}
