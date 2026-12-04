// Settings → PACE (ticket 0332): a solo race can run at 80% or 60% of wall-clock speed for players
// who need more time to react or read the screen. main.js scales the wall time it feeds the fixed-step
// sim clock by `paceFor()`; the 1/120 s step itself, physics and the server's recompute never change,
// so a paced run reaches the same sim state per step, only slower in real time. Engine pitch and
// music follow the sim's speed, not the pace. Live rooms, TV mode and the daily always run at 100%.
// A run that stepped at all below 100% is practice: the results card skips the leaderboard post.

/** settings.pace ('100' | '80' | '60') as a clock scale; missing or junk reads as 1 (100%). */
export const paceScale = (s) => (s && (s.pace === '80' || s.pace === '60') ? s.pace / 100 : 1);

/** The scale for this frame: 1 in a live room (`G.mode` 'LIVE'), the daily (`G.daily`) or TV mode. */
export const paceFor = (s, G, tv) => (tv || G.mode === 'LIVE' || G.daily ? 1 : paceScale(s));
