// Title framing (ticket 0192), pure. On the home screen the camera rolls down the road with
// nobody driving the sim, so the race's bodies stood still and the hero car drove up beside
// them: the grid, then a semi filling the right third. Here the title is a cruise instead:
// the race field is parked, and traffic and obstacles ride along with the road, never nearer
// than TITLE_GAP ahead of the hero car. Every race start re-inits the road (initTrack).

import { ROAD_CFG } from './data.js';

/** Nearest any road body may sit ahead of the hero car on the title (sim Z). */
export const TITLE_GAP = 3000;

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

const lists = [];

/**
 * One title frame. road: LiveTraffic ({ racers, traffic, obstacles, props.live });
 * playerZ: the hero car's Z after this frame's roll; dz: how far the road rolled.
 * Parked bodies (takenDown) stay parked. Allocation-free.
 */
export function frameTitle(road, playerZ, dz) {
  for (let i = 0; i < road.racers.length; i++) road.racers[i].takenDown = true;
  lists[0] = road.traffic; lists[1] = road.obstacles; lists[2] = road.props ? road.props.live : null;
  let near = Infinity;
  for (let l = 0; l < 3; l++) {
    const list = lists[l];
    if (!list) continue;
    for (let i = 0; i < list.length; i++) if (!list[i].takenDown) near = Math.min(near, list[i].worldZ + dz - playerZ);
  }
  // Lift the whole scene, not one body, so the spacing the planner chose is kept.
  const move = dz + (near < TITLE_GAP ? TITLE_GAP - near : 0);
  for (let l = 0; l < 3; l++) {
    const list = lists[l];
    if (!list) continue;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.takenDown) continue;
      b.worldZ += move;
      b.prevZ = b.worldZ;
    }
  }
  lists[0] = lists[1] = lists[2] = null; // don't hold the last road after initTrack
}
