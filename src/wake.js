// Screen wake lock keeper (Screen Wake Lock API), shared by the touch kit (src/touch/device.js,
// held while racing on a phone) and TV mode (src/tv/tv.js, held while the TV shows the game,
// 0350). Optional and local: a browser without it, or one that says no, keeps today's behaviour.

/**
 * Screen wake lock while wanted (a phone race, or TV mode running): requested on set(true), released on set(false),
 * and re-requested when you come back to the tab (the browser drops it when hidden).
 */
export function createWakeKeeper(nav = typeof navigator !== 'undefined' ? navigator : null, doc = typeof document !== 'undefined' ? document : null) {
  let lock = null, want = false, pending = false;
  const supported = !!(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');
  function acquire() {
    if (!supported || lock || pending || (doc && doc.hidden)) return;
    pending = true;
    nav.wakeLock.request('screen').then((l) => {
      pending = false;
      if (!want) { l.release().catch(() => {}); return; }
      lock = l;
      l.addEventListener('release', () => { if (lock === l) lock = null; });
    }, () => { pending = false; });
  }
  function release() {
    if (lock) { const l = lock; lock = null; l.release().catch(() => {}); }
  }
  if (doc) doc.addEventListener('visibilitychange', () => { if (!doc.hidden && want) acquire(); });
  return {
    supported,
    /** Call as often as you like (cheap): `racing` = keep the screen awake right now. */
    set(racing) {
      if (racing === want) return;
      want = racing;
      if (want) acquire(); else release();
    },
    held: () => !!lock,
  };
}
