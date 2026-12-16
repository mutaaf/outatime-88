// Ticket 0358: headphones out or a Bluetooth headset dropped mid-race pauses a solo race, like
// every media app does, instead of the score and engine jumping to the speaker at full volume.
// `devicechange` on navigator.mediaDevices fires for output changes with no permission prompt;
// enumerateDevices() lists `audiooutput` entries (we only count them: no labels, no ids, nothing
// stored, no network). Support is partial (Safari barely), so this is a silent enhancement:
// any missing API or rejected read does nothing. A lazy chunk, fetched by settings-ui after the
// first gesture; no per-frame work, one enumerateDevices() per devicechange.
// The same chunk arms the media keys / lock screen (0359, src/media-session.js merges in here),
// so main pays for one import() hook, not two.
import { initMediaSession } from './media-session.js';

/** Both device hooks settings-ui arms after the first gesture; each does nothing where unsupported. */
export function armDevices({ mediaDevices, ms, state, pause, resume }) {
  watchOutputs({ mediaDevices, state, pause });
  initMediaSession({ ms, state, pause, resume });
}

/** True only when the output count went down while a solo race is playing. */
export function shouldPauseOnOutputChange(prev, next, state) {
  if (typeof prev !== 'number' || typeof next !== 'number') return false;
  return next < prev && state.status === 'PLAYING' && state.mode !== 'LIVE';
}

/** How many audio outputs a device list holds (null for no list). */
export function countOutputs(list) {
  if (!Array.isArray(list)) return null;
  let n = 0;
  for (const d of list) if (d && d.kind === 'audiooutput') n++;
  return n;
}

/** Counts outputs now, then on each devicechange; calls `pause()` when one goes away. */
export function watchOutputs({ mediaDevices, state, pause }) {
  if (!mediaDevices || typeof mediaDevices.addEventListener !== 'function' || typeof mediaDevices.enumerateDevices !== 'function') return;
  let count = null;
  let seq = 0;
  let applied = 0; // the newest read whose answer is in `count`: an older answer that lands late is stale
  const read = () => {
    const mine = ++seq;
    let p;
    try { p = Promise.resolve(mediaDevices.enumerateDevices()); } catch { return; }
    p.then((list) => {
      if (mine < applied) return; // a newer read already answered
      const next = countOutputs(list);
      if (next === null) return;
      applied = mine;
      const prev = count;
      count = next;
      if (shouldPauseOnOutputChange(prev, next, state)) pause();
    }, () => {});
  };
  try { mediaDevices.addEventListener('devicechange', read); } catch { return; }
  read();
}
