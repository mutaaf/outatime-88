// The player car's screen box (GameState.carBox) for floating labels and the docked coach chip to
// stay clear of: the exact bounds of the car's rect turned by its roll about the pivot drawPlayerCar
// rotates around. Padding every side by |sin(roll)| x half-width instead blew the box up to the
// header and past the screen's bottom on a hit wobble (main CI, 2026-12-15).

/** Writes into `b` the bounds of the rect x in [-hx, hx], y in [top, bottom] around (px, py),
 *  rotated by `rad`. Allocation-free (called every frame); returns `b`. */
export function rolledCarBox(b, px, py, hx, top, bottom, rad) {
  const c = Math.cos(rad), s = Math.sin(rad), ac = Math.abs(c), as = Math.abs(s);
  const yc = (top + bottom) * 0.5, hy = (bottom - top) * 0.5;
  const cx = px - yc * s, cy = py + yc * c; // the rect's centre after the turn
  const ex = hx * ac + hy * as, ey = hx * as + hy * ac;
  b.x0 = cx - ex; b.x1 = cx + ex; b.y0 = cy - ey; b.y1 = cy + ey;
  return b;
}
