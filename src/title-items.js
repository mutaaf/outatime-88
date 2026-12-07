// Title pickups keep-out (ticket 0342), pure. Pickups are track items fixed to their segment, so
// frameTitle (src/title-frame.js) can't lift them like bodies; both renderers ask here instead.
// Its own module so the main bundle (src/render/sprites.js) and the lazy 3D view share it without
// pulling the title framing out of the home chunk.
import { ROAD_CFG } from './data.js';

/** = TITLE_GAP (src/title-frame.js; a unit test keeps them equal). Not imported, so the title
 *  framing stays in the lazy home chunk. */
const TITLE_GAP = 3000;

/** Past TITLE_GAP, how far a title pickup takes to fade in to full strength (sim Z). */
export const TITLE_ITEM_FADE = 1500;

/**
 * Ticket 0342: pickups are track items (fixed to their segment), so frameTitle can't lift them
 * like bodies. On the title the renderers draw a pickup at this alpha instead: 0 nearer than
 * TITLE_GAP ahead of the hero car (or beside/behind it), easing to 1 over TITLE_ITEM_FADE.
 * Races never call this. Pure, allocation-free.
 */
export function titleItemAlpha(itemZ, playerZ) {
  const k = (itemZ - playerZ - TITLE_GAP) / TITLE_ITEM_FADE;
  return k <= 0 ? 0 : k >= 1 ? 1 : k;
}

/**
 * The draw scale for a pickup at world Z `z` this frame: 1 in a race, titleItemAlpha on the
 * title (hero car at trackPos + playerZOffset). With `stats`, keeps stats.titleNear = the
 * nearest title pickup drawn (Z ahead of the hero car), a debug running minimum.
 */
export function titleItemScale(z, state, stats) {
  if (state.status !== 'TITLE') return 1;
  const d = z - state.trackPos - ROAD_CFG.playerZOffset;
  const a = titleItemAlpha(d, 0);
  if (a > 0 && stats && d < stats.titleNear) stats.titleNear = d;
  return a;
}
