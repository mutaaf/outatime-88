// Road-edge cue (ticket 0384), pure: the proximity tick (0191) and lane guide (0219) say where the
// traffic is, but nothing said where the barrier is until the scrape. When the car is near the wall
// line and not pulling away from it, the glue (src/edge-cue-run.js) plays a soft low tock panned to
// that wall, faster the closer it gets. Imports nothing, so it merges into whichever chunk uses it.

export const EDGE = Object.freeze({
  wall: 0.72,      // the wall line: race-step.js MAX_TRACK_X (the car's middle can't pass it)
  start: 0.54,     // the cue starts past the outer lanes (traffic and hazards sit at ±0.48)
  away: 0.05,      // pulling away from the wall faster than this (road units / s) stays quiet
  minMph: 20,      // silent under 20 mph
  slow: 0.6,       // seconds between ticks at the start of the zone
  fast: 0.21,      // … and grinding the wall: never more than 5 in any 1 s window
});

/** How near the wall the car is: 0 = no cue; else ±(0, 1], the sign is the wall's side (-1 left,
 *  +1 right) and 1 is touching it. `playerX` is the road offset, `vx` its rate, `speedMph` speed. */
export function edgeCue(playerX, vx, speedMph) {
  const x = Number(playerX), v = Number(vx) || 0, mph = Number(speedMph);
  if (!(mph >= EDGE.minMph) || !Number.isFinite(x)) return 0;
  const side = x < 0 ? -1 : 1;
  const near = (Math.abs(x) - EDGE.start) / (EDGE.wall - EDGE.start);
  if (!(near > 0) || v * side < -EDGE.away) return 0;
  return side * Math.min(1, near);
}

/** Seconds between ticks for a nearness from edgeCue (its size), shorter as the gap closes. */
export const edgeGap = (near) => EDGE.slow - (EDGE.slow - EDGE.fast) * Math.min(1, Math.abs(near) || 0);
