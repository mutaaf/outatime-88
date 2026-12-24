// Rear threat chevron (ticket 0380): a rival closing fast from behind is invisible on the road until
// it is beside you, and the HUD's ▼ gap is a number to read at 120 mph. So while one is within
// CLOSE_BEHIND of your rear bumper and gaining, one small up-pointing chevron sits at the bottom of
// its lane, in its colour, growing as the gap shrinks and pulsing at REAR.hz (static under reduced
// motion). Pure and allocation-free: the drawing glue lives in the lazy pickup-art chunk
// (drawRearCue, called with the power-up hint every racing frame of the 2D road), which reads the
// race step's per-step player snapshot (GameState.proxMe: x, z, vz, halfL; .cars = the rivals).
import { LABEL } from './popups.js';

/** World units between your rear bumper and its front bumper within which a closing car can show. */
export const CLOSE_BEHIND = 3000;

export const REAR = Object.freeze({
  hz: 2,          // pulse rate (the ticket's ceiling)
  min: 0.03,      // chevron width as a share of min(rw, rh): at the edge of CLOSE_BEHIND…
  max: 0.065,     // …and right on your bumper
  gap: 3,         // px kept from the car, the touch pads and the screen edge
  ttc: 2.5,       // s: shows only if it would reach your bumper within this at today's closing speed…
  minMph: 3,      // …and closes at least this fast (a car drifting up at 1 mph is not a threat)
  hold: 0.3,      // s a threat stays shown after it stops qualifying (no flicker at matched speeds)
  same: 0.15,     // road offset: within this of you it is in your lane (drawn on your line, never beside)
});

/**
 * The nearest body in `list` behind the player `p` ({ z, halfL, vz }) closing on it fast enough to
 * matter, or null: none within `range` world units of the rear bumper, none that would reach you
 * within REAR.ttc s or close at REAR.minMph or more (`perMph`: world units/s per mph, which the pace
 * setting scales), all level with you or ahead, falling back or holding station, parked or taken
 * down. Bodies have worldZ, halfL, vz.
 */
export function rearThreat(p, list, perMph = 125, range = CLOSE_BEHIND) {
  if (!p || !list) return null;
  let best = null, bestGap = range;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b || b.takenDown || b.idle) continue;
    const gap = rearGap(p, b), close = (b.vz || 0) - p.vz;
    if (!(gap > 0) || gap > bestGap || !(close >= REAR.minMph * perMph) || gap > close * REAR.ttc) continue;
    best = b; bestGap = gap;
  }
  return best;
}

/** World units from the player's rear bumper back to `b`'s front bumper (≤ 0: level or ahead). */
export const rearGap = (p, b) => p.z - p.halfL - (b.worldZ + (b.halfL || 0));

/**
 * Screen x of road offset `offset` at buffer row `y`, given the player's screen x `px` (at road
 * offset `playerX`), on a road buffer `rw` × `rh` at `speed` mph. The 2D road projects offset 1 to
 * cameraDepth / playerZOffset · roadWidth / 2 · rw from the middle at the car's row (86% down,
 * src/projection.js; depth narrows above 70 mph, src/contact.js), and widens below it toward the
 * screen's bottom edge (horizon about half-way down on the flat). Chase-cam depth: the LOW / HELI /
 * BUMPER cameras (0.82 / 0.78 / 0.92) land within ~9%, still well inside the lane.
 */
export function laneX(offset, playerX, px, y, rw, rh, speed) {
  const depth = Math.max(0.62, 0.86 - Math.max(0, (speed - 70) * 0.0022));
  const w = (depth / 1250) * 1100 * rw;
  const k = Math.max(0.5, (y - rh * 0.5) / (rh * 0.36));
  return px + (offset - playerX) * w * k;
}

// Allocation-free scratch for placeChevron (called every racing frame).
const carArr = [0, 0, 0, 0];
let vx0 = 0, vx1 = 0;
const clampX = (v, s) => Math.max(vx0 + s / 2, Math.min(vx1 - s / 2, v));
/** Whether the s-wide chevron box at (x, top y) comes within `g` of box `b` (x0, y0, x1, y1 at `i`). */
const hits = (x, y, s, b, i, g) => x - s / 2 < b[i + 2] + g && x + s / 2 > b[i] - g && y < b[i + 3] + g && y + s * 0.55 > b[i + 1] - g;
function onPad(x, y, s, pads, n, g) {
  for (let i = 0; i < n * 4; i += 4) if (hits(x, y, s, pads, i, g)) return i;
  return -1;
}

/**
 * Where a chevron of width `s` for a lane at screen x `x` goes: at the bottom of the visible buffer
 * (what the FOV push-in, up to LABEL.fovMax, leaves on screen), clear of the car box `car`
 * ({ x0, y0, x1, y1 } or null) and of the `n` touch pad boxes in `pads` (x0, y0, x1, y1 per pad,
 * buffer px). A lane that runs under the car's middle (your own) lifts over its roof; one that only
 * clips its side slides off that side, away from the middle. Lifts over a pad in the way. Writes
 * out.x, out.y (the chevron's box centre) and out.s; returns false (draw nothing) when no clear
 * spot exists in the road's lower half.
 */
export function placeChevron(out, x, s, rw, rh, car, pads, n) {
  const F = LABEL.fovMax, g = REAR.gap, h = s * 0.55;
  vx0 = rw * (1 - 1 / F) * 0.5 + g; vx1 = rw - vx0;
  let y = rh * (0.46 + 0.54 / F) - g - h; // top edge
  x = clampX(x, s);
  const hasCar = !!car && car.y1 > car.y0;
  if (hasCar) { carArr[0] = car.x0; carArr[1] = car.y0; carArr[2] = car.x1; carArr[3] = car.y1; }
  if (hasCar && hits(x, y, s, carArr, 0, g)) {
    const cx = (car.x0 + car.x1) / 2;
    if (Math.abs(x - cx) < (car.x1 - car.x0) * 0.25) y = car.y0 - g - h - 0.5;
    else x = clampX(x < cx ? car.x0 - g * 2 - s / 2 : car.x1 + g * 2 + s / 2, s);
  }
  for (let guard = 0, i; guard <= n && (i = onPad(x, y, s, pads, n, g)) >= 0; guard++) y = pads[i + 1] - g - h - 0.5;
  if (y < rh * 0.5 || (hasCar && hits(x, y, s, carArr, 0, g)) || onPad(x, y, s, pads, n, g) >= 0) return false;
  out.x = x; out.y = y + h / 2; out.s = s;
  return true;
}

/** Pulse level (0.6..1) at time `t` seconds; 1 when `still` (reduced motion). */
export const rearPulse = (t, still) => (still ? 1 : 0.8 + 0.2 * Math.sin(t * Math.PI * 2 * REAR.hz));

/** One up-pointing chevron s wide, centred on (x, y), in `color` over a dark outline. */
export function drawChevron(ctx, x, y, s, color, alpha) {
  const h = s * 0.55;
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    ctx.strokeStyle = k ? color : 'rgba(5,5,13,0.85)';
    ctx.lineWidth = Math.max(2, s * 0.2) + (k ? 0 : 3);
    ctx.beginPath();
    ctx.moveTo(x - s / 2, y + h / 2);
    ctx.lineTo(x, y - h / 2);
    ctx.lineTo(x + s / 2, y + h / 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt'; // the canvas defaults: the rest of the 2D pass draws as before
  ctx.lineJoin = 'miter';
}
