// Screen wake lock for keyboard and gamepad racers (0368). The touch kit (src/touch/bridge.js) and
// TV mode (src/tv/tv.js) already hold their own keeper; everyone else (a laptop, a Chromebook, a
// console browser driven by a pad, which the OS may not count as activity) gets this one, merged
// into the restart-race chunk race-late fetches (race-late has no room for another import()).
// Silent: no wakeLock, or a refused request, keeps today's behaviour.
import { createWakeKeeper } from './wake.js';

/** `frame(G, touch, tv)` once a frame: hold the lock while a race is stepping, unless the touch kit (`touch`) or TV mode (`tv`) holds theirs. */
export function createWakeRun(nav, doc) {
  let keeper = null;
  return {
    frame(G, touch, tv) {
      const want = G.status === 'PLAYING' && !touch && !tv;
      if (!keeper) { if (!want) return; keeper = createWakeKeeper(nav, doc); } // nothing until the first race
      keeper.set(want);
    },
  };
}
