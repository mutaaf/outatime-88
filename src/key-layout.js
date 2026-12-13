// Key labels for the keyboard in hand (ticket 0351). Bindings are physical KeyboardEvent.code
// values, so WASD stays a left-hand cluster on every layout, but on AZERTY the key at KeyW is
// printed Z. Chromium's navigator.keyboard.getLayoutMap() says what each key is printed; this
// lazy chunk (main fetches it only where that API exists) reads it once, hands it to
// src/keybinds.js keyName(), and relabels everything already on screen. A missing API or a
// rejection (SecurityError in a frame or a hidden tab) leaves the QWERTY names. No per-frame work.
import { applyKeys, keyName, setLayoutLabels } from './keybinds.js';
import { InputState } from './input.js';
import { SaveStore } from './save.js';

/** Writes keyName(code) into every `[data-key-code]` element under `root` (index.html's static hints). */
export function relabel(root = document) {
  for (const el of root.querySelectorAll('[data-key-code]')) el.textContent = keyName(el.dataset.keyCode);
}

/**
 * Reads the layout and applies it. Resolves true when labels were set, false otherwise; never
 * rejects. Fires `ot:keylabels` on window so an open panel can redraw its key names.
 */
export async function loadLayoutLabels(kb = typeof navigator !== 'undefined' ? navigator.keyboard : null) {
  if (!kb || typeof kb.getLayoutMap !== 'function') return false;
  let map;
  try { map = await kb.getLayoutMap(); } catch (e) { return false; }
  if (!map || typeof map.forEach !== 'function') return false;
  const labels = {};
  map.forEach((label, code) => { labels[code] = label; });
  setLayoutLabels(labels);
  // The prompts' BOOST / BRAKE key names (the crash line's "HOLD DRIFT (S)") follow the labels too.
  const s = SaveStore.data && SaveStore.data.settings;
  applyKeys(InputState, s && s.keys);
  relabel();
  window.dispatchEvent(new Event('ot:keylabels'));
  return true;
}

/**
 * Boot entry: loads the labels, and if the browser refused (a tab opened in the background can get
 * a SecurityError), tries once more the next time the page is shown or focused.
 */
export function initLayoutLabels(kb) {
  return loadLayoutLabels(kb).then((ok) => {
    if (ok || !kb && !(typeof navigator !== 'undefined' && navigator.keyboard)) return ok;
    const again = () => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', again);
      window.removeEventListener('focus', again);
      loadLayoutLabels(kb);
    };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('focus', again);
    return ok;
  });
}
