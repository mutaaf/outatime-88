// The pause sheet says PAUSED (0329). The sheet that opens over a paused race is #garageModal, so
// without this it read THE GARAGE and a player who tapped pause by accident saw a car shop. Over a
// paused solo race the heading reads PAUSED and the dialog is named "Paused"; anywhere else (the
// title, Events, the results) it is THE GARAGE again. It merges into the garage-ui chunk, which
// main's openGarageModal awaits before it shows the sheet, so even the first pause of a session
// reads PAUSED; main and the race step carry nothing for it. Change-driven only:
// one MutationObserver on the sheet's class, no per-frame work.

const PAUSED = { text: 'PAUSED', label: 'Paused' };
const GARAGE = { text: 'THE GARAGE', label: 'Garage' };

/** The heading and accessible name for the sheet. Pure (tests/unit/pause-title.test.js).
 *  @param G GameState  @param open whether the sheet is showing */
export function sheetTitle(G, open) {
  return open && G && G.status === 'PAUSED' && G.mode !== 'LIVE' ? PAUSED : GARAGE;
}

export function initPauseTitle(G) {
  const sheet = document.getElementById('garageModal');
  const head = document.getElementById('garageTitle');
  if (!sheet || !head) return;
  const sync = () => {
    const t = sheetTitle(G, !sheet.classList.contains('hidden'));
    if (head.textContent !== t.text) head.textContent = t.text;
    if (sheet.getAttribute('aria-label') !== t.label) sheet.setAttribute('aria-label', t.label);
  };
  new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  sync();
}
