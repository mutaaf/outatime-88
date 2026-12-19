// Screen wake lock for keyboard and gamepad racers (0368). The touch kit (src/touch/bridge.js) and
// TV mode (src/tv/tv.js) already hold their own keeper; everyone else (a laptop, a Chromebook, a
// console browser driven by a pad, which the OS may not count as activity) gets this one, merged
// into the restart-race chunk race-late fetches (race-late has no room for another import()).
// Silent: no wakeLock, or a refused request, keeps today's behaviour.
import { createWakeKeeper } from './wake.js';

/** `frame(G, touch, tv)` once a frame: hold the lock while a race is stepping, unless the touch kit (`touch`) or TV mode (`tv`) holds theirs. */
export function createWakeRun(nav, doc) {
  let keeper = null, game = null;
  // A hidden tab runs no frames, so a solo race paused on hide (settings-ui) is not seen until the next frame; the
  // keeper's own listener (added later, so this runs first) would re-ask on show. Read the live status here first.
  if (doc) doc.addEventListener('visibilitychange', () => { if (!doc.hidden && keeper && game && game.status !== 'PLAYING') keeper.set(false); });
  return {
    frame(G, touch, tv) {
      game = G;
      const want = G.status === 'PLAYING' && !touch && !tv;
      if (!keeper) { if (!want) return; keeper = createWakeKeeper(nav, doc); } // nothing until the first race
      keeper.set(want);
    },
  };
}
