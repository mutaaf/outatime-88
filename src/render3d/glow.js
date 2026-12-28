// Pickup glow size and draw order in the 3D view (0387). A pickup's glow is a camera-facing
// 3x3 plane; close up it grew to ~150 px at 720 px tall and covered the rival beside it.

/** Most of the view's height a glow may cover: 90 px at 1280x720. */
export const GLOW_FRAC = 90 / 720;
/** Glows draw after the road and props, rival cars after glows, so a rival always reads over one. */
export const GLOW_ORDER = 1;
export const CAR_ORDER = 2;

/**
 * Scale for a glow plane `size` world units wide whose wanted scale is `base`, `dist` world
 * units deep along the view axis of a camera with vertical field of view `fovDeg`: `base`, shrunk with proximity so
 * the glow never projects wider than GLOW_FRAC of the view height.
 */
export function glowScale(base, dist, fovDeg, size = 3) {
  return Math.min(base, GLOW_FRAC * 2 * dist * Math.tan(fovDeg * Math.PI / 360) / size);
}
