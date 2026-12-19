// Boards on a portrait phone (ticket 0366), pure. Lazy: it rides in the title-row chunk, which
// src/billboard-art.js fetches the first time it draws a board on a race view narrower than
// NARROW.view (the board-art chunk rides along with the 3D view, whose budget has no room for
// this). It imports nothing; until it lands boards draw as before.

// Ticket 0366: on a portrait phone the road is so narrow that an overhead board (the start arch
// over the grid, a gantry) spans the whole view right over the vanishing point, and the see-through
// fades of src/board-fade.js (0203, 0244) turned it into a giant washed-out band with clipped text that read as a
// glitch. On a view narrower than `view` CSS px a board is either clearly a board or gone: growing
// from `ease` to `maxW` of the screen it dims to `solid`, wider it isn't drawn, and one over the road
// centre that would draw fainter than `solid` isn't either (the car behind it reads in full).
// Views `view` px and wider keep every fade as it was.
export const NARROW = {
  view: 500,   // CSS px: narrower than this is a portrait phone
  ease: 0.5,   // share of the screen where a growing board starts to dim …
  maxW: 0.6,   // … to `solid` at this share; any wider and it isn't drawn
  solid: 0.5,  // fainter than this over the road centre: not drawn at all
};

/**
 * Opacity multiplier for a face [l, r] on a road buffer `vw` px wide whose middle 1/`crop` reaches
 * the screen: 1 at `vw` ≥ NARROW.view or up to NARROW.ease of the screen, easing to NARROW.solid at
 * NARROW.maxW, 0 (not drawn) beyond it.
 */
export function narrowFade(l, r, vw, crop = 1) {
  if (!(vw < NARROW.view)) return 1;
  const share = ((r - l) * crop) / vw;
  if (share > NARROW.maxW) return 0;
  if (share <= NARROW.ease) return 1;
  return 1 - (1 - NARROW.solid) * (share - NARROW.ease) / (NARROW.maxW - NARROW.ease);
}

/**
 * True if a face [l, r] drawn at `alpha` (narrowFade already applied) on a road buffer `vw` px wide
 * should not be drawn on a narrow view: too wide, or faint over the road centre. Always false at `vw` ≥ NARROW.view.
 */
export function narrowGone(l, r, alpha, vw, crop = 1) {
  if (!(vw < NARROW.view)) return false;
  if ((r - l) * crop > vw * NARROW.maxW) return true;
  return alpha < NARROW.solid && l < vw / 2 && r > vw / 2;
}

// ?debug (window.__OT.narrowBoards): boards left out on a narrow view; `covered` = of those, ones with
// a car or fork card behind them.
export const narrow = { gone: 0, covered: 0 };
if (typeof window !== 'undefined' && window.__OT) window.__OT.narrowBoards = narrow;

/**
 * The opacity a board face [l, r] meant to draw at `alpha` draws at on a narrow view, or -1 if it
 * isn't drawn there (counted in `narrow`; `behind`: a car or fork card is behind it).
 */
export function fit(l, r, alpha, vw, crop, behind) {
  const a = alpha * narrowFade(l, r, vw, crop);
  if (!narrowGone(l, r, a, vw, crop)) return a;
  narrow.gone++;
  if (behind) narrow.covered++;
  return -1;
}
