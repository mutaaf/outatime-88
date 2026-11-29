// LOOK BACK on the keyboard and the gamepad (ticket 0310). main.js fetches this chunk the first
// time the L key (rebindable, src/keybinds.js) or the right-stick click is pressed in a race, then
// calls frame() once per frame, after the touch kit's sample(). While held it sets
// InputState.lookBack: the 3D chase camera orbits back (src/render3d/view.js), and the 2D road gets
// the same rear-view mirror the touch kit draws (src/touch/mirror.js). With the touch kit on
// screen the kit draws its own mirror, so this one stays hidden. No sim change.
import { GameState } from './state.js';
import { InputState, pollGamepad } from './input.js';
import { ROAD_CFG } from './data.js';
import { drawRearMirror } from './touch/mirror.js';

/** Whether LOOK BACK is held this frame: only in a race (a pause or the results clear it). */
export const lookHeld = (racing, key, pad) => racing && (key || pad);

/**
 * @param game { traffic: () => LiveTraffic, is3D: () => boolean }
 * @param doc, win the page (tests may pass stand-ins)
 */
export function createLookBack(game, doc = document, win = window) {
  const root = doc.documentElement;
  const canvas = doc.createElement('canvas');
  canvas.id = 'lookMirror';
  canvas.width = 360; canvas.height = 96;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);width:300px;max-width:calc(100vw - 32px);height:80px;'
    + 'border-radius:14px;border:3px solid #cbd5e1;box-shadow:0 0 0 2px #0f172a,0 8px 24px rgba(0,0,0,.6);pointer-events:none;z-index:30;display:none';
  doc.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const player = { z: 0, x: 0 };
  const groups = [null, null];
  let open = false;

  // A key let go while the page had no focus never sends its keyup: drop it on blur and hide.
  const drop = () => { InputState.lookKey = false; };
  win.addEventListener('blur', drop);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) drop(); });

  function show(on) {
    open = on;
    if (on) {
      // Just under the HUD header, read once per opening (no per-frame layout).
      const header = doc.querySelector('header');
      const top = header ? Math.max(8, header.getBoundingClientRect().bottom + 8) : 8;
      canvas.style.top = `${Math.round(top)}px`;
    }
    canvas.style.display = on ? 'block' : 'none';
  }

  function frame() {
    const racing = GameState.status === 'PLAYING';
    if (!racing) InputState.lookKey = false; // held through a pause or a crash: press again
    const held = lookHeld(racing, !!InputState.lookKey, racing && !!pollGamepad().look);
    const kit = root.classList.contains('touch-ui');
    // The kit wrote its REAR pad / look-drag into lookBack this frame; add ours on top.
    InputState.lookBack = kit ? (InputState.lookBack || held) : held;
    const want = held && !kit && !game.is3D();
    if (want !== open) show(want);
    if (!want) return;
    const t = game.traffic();
    player.z = GameState.trackPos + ROAD_CFG.playerZOffset;
    player.x = GameState.playerX;
    groups[0] = t.racers;
    groups[1] = t.traffic;
    drawRearMirror(ctx, canvas.width, canvas.height, player, groups);
  }

  return { frame, canvas, isOpen: () => open };
}
