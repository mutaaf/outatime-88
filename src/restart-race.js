// RESTART RACE on the pause sheet (0292), its own tiny lazy chunk fetched by src/race-late.js (so
// main and the home chunk carry nothing for it). The button is static markup in index.html,
// hidden until the sheet opens over a race that can restart (src/restart-opts.js decides). A
// press runs the same start the race began with (race-flow's startNewRace, as PLAY AGAIN: score,
// damage, distance, laps and the clock reset, then the lineup and lights) and races the same
// ghost again if there was one. Nothing of the abandoned attempt is recorded: only a finish
// writes the career and bests, and a race past the line offers no restart.
import { RACE_DEPS, RS, touch, DEBUG_MODE } from './main.js';
import { RF, resumeHold } from './race-step.js';
import { restartOpts } from './restart-opts.js';
import { initNowPlaying } from './now-playing.js'; // the sheet's ♪ track line (0318), merged into this chunk
import { eraFrame as barFrame } from './era-chrome-run.js'; // the era-coloured browser bar (0327), merged into this chunk: race-late has no room for another import()

// On the TV (0175) the paired phone is the pad and has its own menu.
const onTv = () => document.body.classList.contains('tv-screen');

// The screen stays awake mid-race off touch devices too (0368): its own tiny chunk fetched from here, so race-late's
// preload list (and its 3 kB budget) is untouched; the touch kit and TV mode hold their own lock.
// A touch-capable device loads the touch kit at boot (main's canTouch), so it defers even before the kit is in.
const touchDevice = (navigator.maxTouchPoints || 0) > 0 || (typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches);
let wake = null;
import('./wake-run.js').then((m) => { wake = m.createWakeRun(navigator, document); }, () => {});
// The opt-in road-edge cue (0384), its own tiny chunk fetched from here for the same reason.
let edge = null;
import('./edge-cue-run.js').then((m) => { edge = m.createEdgeRun(RACE_DEPS.SoundEngine, () => RACE_DEPS.SaveStore.data.settings, DEBUG_MODE); }, () => {});
/** Once a frame from race-late: the era bar colour (0327) and the desktop / gamepad wake lock (0368). */
export function eraFrame(G) {
  barFrame(G);
  if (wake) wake.frame(G, touch || touchDevice, onTv());
  if (edge) edge.frame(G);
}

export function initRestart() {
  const btn = document.getElementById('btnRestartRace');
  const sheet = document.getElementById('garageModal');
  if (!btn || !sheet) return;
  const G = RACE_DEPS.GameState;
  initNowPlaying(G, RACE_DEPS.SoundEngine, RACE_DEPS.ERAS);
  const sync = () => btn.classList.toggle('hidden', sheet.classList.contains('hidden') || !restartOpts(G, onTv()));
  new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  sync();
  btn.addEventListener('click', () => {
    const opts = restartOpts(G, onTv());
    if (!opts || !RF) return;
    if (RS.lastGhost && !opts.daily) RS.pendingGhost = RS.lastGhost;
    btn.blur(); // the race takes the keys; no menu button keeps focus under the lights
    resumeHold(0, false, false); // as main's startNewRace: a new race ends any resume beat (0231)
    RF.startNewRace(opts);
  });
}
