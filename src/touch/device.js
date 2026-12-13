// Phone/tablet niceties for a race (mobile pass): keep the screen awake while you're racing,
// and on Android phones go fullscreen when the race starts so the browser bars give the road
// back. Lives in the touch chunk, so desktops never load it. Every API is optional: a browser
// without it (or one that says no) simply keeps today's behaviour.

/**
 * Should starting a race ask for fullscreen? Pure, so unit tests cover every case.
 * Phones only (tablets have room to spare), only from a normal browser tab (an installed app
 * is already fullscreen), never under automation (it would resize the test viewport), and
 * only when the browser can do it for a page element (iPhone Safari can't).
 */
export function wantsFullscreen({ enabled, vw, vh, canRequest, displayMode, webdriver, inFullscreen }) {
  if (!enabled || !canRequest || webdriver || inFullscreen) return false;
  if (displayMode && displayMode !== 'browser') return false;
  return Math.min(vw, vh) < 600;
}

// Screen wake lock (createWakeKeeper) lives in src/wake.js since 0350, shared with TV mode.
export { createWakeKeeper } from '../wake.js';

/** Fullscreen on race start (Android phones), called from inside the tap that starts it. */
export function maybeFullscreen(enabled, win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false;
  const doc = win.document;
  const el = doc.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  let displayMode = 'browser';
  try {
    if (win.matchMedia('(display-mode: fullscreen)').matches) displayMode = 'fullscreen';
    else if (win.matchMedia('(display-mode: standalone)').matches) displayMode = 'standalone';
  } catch (e) { /* old browser */ }
  const go = wantsFullscreen({
    enabled, vw: win.innerWidth, vh: win.innerHeight, canRequest: typeof req === 'function',
    displayMode, webdriver: !!(win.navigator && win.navigator.webdriver),
    inFullscreen: !!(doc.fullscreenElement || doc.webkitFullscreenElement),
  });
  if (!go) return false;
  try {
    const p = req.call(el, { navigationUI: 'hide' });
    if (p && p.catch) p.catch(() => {});
  } catch (e) { return false; }
  return true;
}
