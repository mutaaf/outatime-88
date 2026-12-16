// Ticket 0359: a headset button, a car-stereo key, a keyboard media key or the lock screen's
// play/pause control pauses and resumes a solo race (Media Session API), and the OS media
// card shows the game's own title, the era and the app icon instead of a bare tab title.
// Merged into the lazy output-watch chunk, armed by settings-ui after the first gesture (audio can
// only play after one).
// No network: the artwork is our own icon on our own origin. No per-frame work: the playback
// state and the era name are checked twice a second and written only when they change.
// Every call is guarded: a browser without mediaSession does nothing, and one that refuses an
// action name throws from setActionHandler, which is swallowed.
import { ERAS } from './data.js';

/** The app icon, on our own origin under the base path (invariant 3.2). */
const ART = [{ src: `${import.meta.env.BASE_URL}icons/icon-192.png`, sizes: '192x192', type: 'image/png' }];

/**
 * ▶ resumes only the sheet ⏸ (or the blur / headphones pause) put up: the settings panel, on a
 * page the player can see. Not under the touch-controls editor (the panel hides while the race
 * stays PAUSED there), not while the phone is locked or the tab hidden (a headset or car stereo
 * can send play on its own when it reconnects), and not the Escape garage sheet.
 */
export function panelUp(doc = globalThis.document) {
  if (!doc || doc.hidden) return false;
  const panel = doc.getElementById('settingsModal');
  return Boolean(panel && !panel.classList.contains('hidden'));
}

/** What the OS should show: 'playing' while a solo race runs, 'paused' under its pause sheet. */
export function playbackFor(state) {
  if (!state || state.mode === 'LIVE') return 'none';
  if (state.status === 'PLAYING') return 'playing';
  if (state.status === 'PAUSED') return 'paused';
  return 'none';
}

/** The era line under the title (e.g. "1985 • CEDAR RIDGE"), '' for an unknown era. */
export function eraLine(state, eras = ERAS) {
  const era = eras[state && state.eraIndex];
  return (era && era.name) || '';
}

/**
 * Registers pause/play with `ms` (navigator.mediaSession) and keeps its metadata and playback
 * state in step with `state` (GameState). `pause()` is the blur pause (opens the panel with
 * RESUME over a solo race); `resume()` closes it, which resumes through the 3-2-1 beat (0231).
 * `canResume()` gates ▶ (panelUp by default). `Meta` is the MediaMetadata
 * constructor (the browser's by default). Returns a stop function (tests), or null.
 */
export function initMediaSession({ ms, Meta = globalThis.MediaMetadata, state, pause, resume, canResume = panelUp, artwork = ART, every = 500 } = {}) {
  if (!ms || typeof ms !== 'object' || !state) return null;
  const on = (action, fn) => { try { ms.setActionHandler(action, fn); } catch { /* unsupported action */ } };
  on('pause', () => { if (state.status === 'PLAYING' && state.mode !== 'LIVE') pause(); sync(); });
  on('play', () => { if (state.status === 'PAUSED' && state.mode !== 'LIVE' && canResume()) resume(); sync(); });
  let shownEra = null;
  let shownState = null;
  const sync = () => {
    const line = eraLine(state);
    if (line !== shownEra && typeof Meta === 'function') {
      shownEra = line;
      try { ms.metadata = new Meta({ title: 'OUTATIME 88', artist: line, artwork }); } catch { /* no metadata */ }
    }
    const p = playbackFor(state);
    if (p !== shownState) {
      shownState = p;
      try { ms.playbackState = p; } catch { /* read-only here */ }
    }
  };
  sync();
  const timer = setInterval(sync, every);
  return () => clearInterval(timer);
}
