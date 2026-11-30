// "Something went wrong" (ticket 0313): main's frame loop fetches this chunk only after 30 bad
// frames in a row. The loop is already doing nothing (no sim, no render); this pauses a solo
// race, quiets the engine and offers RESTART (reload) and TITLE (back home, the loop runs again).
// It is modal: a backdrop takes every tap, focus-scope keeps Tab on its two buttons (and lets
// Enter press them even in a live race, which stays PLAYING), Escape = TITLE, and padCapture
// stands the menu and pause pads down while the card reads the pad itself (A = the focused
// button, START = A, B = TITLE, d-pad ◀ ▶ = the other button; a held button must be let go first).
// Inline styles, like index.html's boot note: it must show even if a stylesheet is the fault.
// Nothing is reported anywhere (no network).

const BTN = 'min-width:44px;min-height:44px;padding:0 16px;border:0;border-radius:8px;background:#fbbf24;color:#0b0618;font:800 14px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation';

let screen = null;

/** Show the card (once). deps: { state, input, sound, live(), title(), again() } from main. */
export function showFault({ state, input, sound, live, title, again }) {
  if (screen) return;
  if (state.status === 'PLAYING' && state.mode !== 'LIVE') state.status = 'PAUSED'; // live races can't pause
  try { sound.updateEngine(0, false); } catch { /* the engine may be what broke */ }
  const capture = input.padCapture;
  input.padCapture = true;
  screen = document.createElement('div');
  screen.setAttribute('role', 'dialog');
  screen.setAttribute('aria-modal', 'true');
  screen.setAttribute('aria-label', 'Something went wrong');
  screen.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(11,6,24,.55);touch-action:none';
  const card = document.createElement('div');
  card.id = 'frameFault';
  card.setAttribute('role', 'alert');
  card.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:8px 6px;max-width:calc(100vw - 32px);box-sizing:border-box;padding:6px 6px 6px 14px;border:2px solid #fbbf24;border-radius:12px;background:#0b0618;color:#fff;font:600 14px/1.3 system-ui,sans-serif';
  const msg = document.createElement('span');
  msg.textContent = 'Something went wrong.';
  const row = document.createElement('span'); // the two buttons wrap together, under the line on a phone
  row.style.cssText = 'display:flex;gap:8px;margin:0 auto';
  card.append(msg, row);
  screen.append(card);
  const button = (label, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = BTN;
    b.addEventListener('click', act);
    row.append(b);
    return b;
  };
  const restart = button('RESTART', () => location.reload());
  const home = button('TITLE', () => {
    close();
    try {
      const l = live();
      if (state.mode === 'LIVE' && l && l.leave) l.leave(); // leaving a room goes home itself…
      if (state.status !== 'TITLE') title(); // …and everything else goes home here
    } catch { /* a fault that persists brings the card back in 30 frames */ } finally { again(); }
  });
  const other = () => (document.activeElement === restart ? home : restart);
  // While the card is up, keys belong to it: the game's own handlers (Enter starts a race on the
  // title, the race keys) must not run under it. Tab, Enter and Space keep their default actions.
  const keys = (e) => {
    e.stopImmediatePropagation();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); other().focus(); }
  };
  let prev = -1, raf = 0;
  const pad = () => {
    raf = requestAnimationFrame(pad);
    let pads = null;
    try { pads = navigator.getGamepads ? navigator.getGamepads() : null; } catch { /* blocked */ }
    let now = 0;
    for (const p of pads || []) {
      if (!p || !p.connected) continue;
      const b = p.buttons;
      for (let i = 0; i < 16; i++) if (b[i] && b[i].pressed) now |= 1 << i;
    }
    const fresh = prev < 0 ? 0 : now & ~prev;
    prev = now;
    if (fresh & 2) home.click(); // B
    else if (fresh & (1 | 512)) (document.activeElement === home ? home : restart).click(); // A, START
    else if (fresh & (3 << 14)) other().focus(); // d-pad ◀ ▶
  };
  function close() {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys, true);
    input.padCapture = capture;
    screen.classList.add('hidden'); // focus-scope lets go of it (its observer sees the class)
    screen.remove();
    screen = null;
  }
  document.body.append(screen);
  // A scope like the menus' (src/focus-scope.js): Tab loops on the two buttons, Escape = TITLE,
  // and home.js's mid-race "let go of a focused button" leaves the top scope's buttons alone.
  // Fetched, not imported: a static import would put a preload list for it into main.
  import('./focus-scope.js').then((f) => { if (screen) f.scopeFocus(screen, { canRestore: () => false, onEscape: () => home.click() }); }).catch(() => {});
  window.addEventListener('keydown', keys, true);
  restart.focus();
  raf = requestAnimationFrame(pad);
}
