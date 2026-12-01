// Stretch-break nudge glue (ticket 0317), part of the results-focus chunk (a static
// import there; a dynamic one would put Vite's preload map in full results-ui), so results-ui doesn't grow. Each results card adds the race's time (GameState.raceTime:
// only steps while racing, so the grid, countdown and pause don't count) to a total held in memory
// for this tab; nothing is saved or sent. Once per half hour the card gets one polite line under its
// actions with SAVE & REST (= HOME). PLAY AGAIN keeps focus and stays the primary action. The line
// lives inside the results card, so it can never show in a race, on the grid or on the pause sheet.
import { createBreakNudge, breakLine } from './break-nudge.js';

const nudge = createBreakNudge();
const $ = (id) => document.getElementById(id);

function build(modal, text) {
  const box = document.createElement('div');
  box.id = 'breakNudge';
  box.style.cssText = 'margin-top:8px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 8px;text-align:center';
  const msg = document.createElement('span');
  msg.setAttribute('role', 'status');
  msg.setAttribute('aria-live', 'polite');
  msg.style.cssText = "font:800 11px/1.35 'Orbitron',sans-serif;color:#fde68a"; // amber-200 on slate-900: ~14:1
  const rest = document.createElement('button');
  rest.type = 'button';
  rest.id = 'btnBreakRest';
  rest.className = 'end-link';
  rest.textContent = 'SAVE & REST';
  rest.addEventListener('click', () => $('btnHomeFromEnd')?.click()); // the race saved at the flag
  box.append(msg, rest);
  const rows = modal.querySelectorAll('.end-actions');
  (rows[rows.length - 1] || modal.querySelector('.res-right') || modal).after(box);
  // The live region is in the tree before its text lands, so screen readers read it once. Closed before
  // then (PLAY AGAIN at once)? It counts as unseen and waits for the next card, like the save notice.
  setTimeout(() => { if (!box.isConnected) return; msg.textContent = text; nudge.seen(); }, 100);
}

/** `S`: GameState (status, raceTime in seconds). */
export function initBreakNudge(S) {
  const modal = $('gameOverModal');
  if (!modal) return;
  let up = false;
  const sync = () => {
    const now = !modal.classList.contains('hidden');
    if (now === up) return;
    up = now;
    $('breakNudge')?.remove(); // one card only: the next half hour earns the next line
    if (!now || S.status !== 'GAMEOVER') return;
    nudge.add(S.raceTime * 1000);
    if (nudge.pending()) build(modal, breakLine(nudge.total));
  };
  new MutationObserver(sync).observe(modal, { attributes: true, attributeFilter: ['class'] });
  sync();
}
