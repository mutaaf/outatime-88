// "Something went wrong" (ticket 0313): main's frame loop fetches this chunk only after 30 bad
// frames in a row. The loop is already doing nothing (no sim, no render); this pauses a solo
// race, quiets the engine and offers RESTART (reload) and TITLE (back home, the loop runs again).
// Keyboard (Tab / Enter), touch and pad (A = the focused button, B = TITLE, d-pad ◀ ▶) all work.
// Inline styles, like index.html's boot note (centred: the game behind it has stopped): it must show even if a stylesheet is the fault.
// Nothing is reported anywhere (no network).

const BTN = 'min-width:44px;min-height:44px;margin-left:8px;padding:0 16px;border:0;border-radius:8px;background:#fbbf24;color:#0b0618;font:800 14px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation';

let card = null;

/** Show the card (once). deps: { state, sound, live(), title(), again() } from main. */
export function showFault({ state, sound, live, title, again }) {
  if (card) return;
  if (state.status === 'PLAYING' && state.mode !== 'LIVE') state.status = 'PAUSED'; // live races can't pause
  try { sound.updateEngine(0, false); } catch { /* the engine may be what broke */ }
  card = document.createElement('div');
  card.id = 'frameFault';
  card.setAttribute('role', 'alert');
  card.style.cssText = 'display:flex;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9999;align-items:center;flex-wrap:wrap;justify-content:center;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;padding:6px 6px 6px 14px;gap:8px 6px;border:2px solid #fbbf24;border-radius:12px;background:#0b0618;color:#fff;font:600 14px/1.3 system-ui,sans-serif';
  const msg = document.createElement('span');
  msg.textContent = 'Something went wrong.';
  const row = document.createElement('span'); // the two buttons wrap together, under the line on a phone
  row.style.cssText = 'display:flex;margin:0 auto';
  card.append(msg, row);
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
    try { const l = live(); if (state.mode === 'LIVE' && l && l.leave) l.leave(); } catch { /* leaving is best effort */ }
    title();
    again();
  });
  // While the card is up, keys belong to it: the game's own handlers (Enter starts a race on the
  // title, Escape pauses) must not run under it. Tab / Enter / Space keep their default actions.
  const keys = (e) => {
    e.stopImmediatePropagation();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); (document.activeElement === restart ? home : restart).focus(); }
  };
  window.addEventListener('keydown', keys, true);
  // The pad: main's loop (and with it the menu pad nav) is stopped, so read it here. Only fresh
  // presses count: a button already held (A as gas) must be let go first.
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
    else if (fresh & (3 << 14)) (document.activeElement === restart ? home : restart).focus(); // d-pad ◀ ▶
  };
  raf = requestAnimationFrame(pad);
  function close() {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', keys, true);
    card.remove();
    card = null;
  }
  document.body.append(card);
  restart.focus();
}
