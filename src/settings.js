// Player settings (ticket 0050): tilt steering, sound levels, motion and difficulty. Touch
// control layout is edited by the controls editor, which hooks into the panel's EDIT CONTROLS. Pure rules here (unit-tested); src/settings-ui.js owns the panel and the DOM.
//
// Saved under SaveStore.data.settings (invariant 6): load() merges these defaults under the
// saved object, so adding a key later never breaks an old save. Tilt sensitivity predates
// this module and stays at its original top-level field, SaveStore.data.tiltSensitivity.

export const SETTINGS_DEFAULTS = Object.freeze({
  tilt: false,            // steer by tilting the device (re-asked for permission each visit on iOS)
  tiltInvert: false,      // flip left/right if your device reports the other way round
  musicVolume: 0.8,       // 0..1, on top of the master volume
  sfxVolume: 1,           // 0..1, effects (the cues, hits, NOS…)
  // engineVolume (0383): 0..1, the engine drone (engineBus). Unset or junk = the effects level, so an old
  // save keeps its mix; normalizeSettings fills it in. No default here (main's bundle).
  musicStyle: 'auto',     // 'auto' (synthwave in the '88 eras, street beats elsewhere + Endless tier 3+) | 'synthwave' | 'street' (0193)
  voice: true,            // the race announcer reads names and calls out loud (on-device speech)
  proximity: true,        // a quiet tick panned toward traffic about to hit you (0191, src/proximity-cue.js)
  // laneGuide (0219, src/lane-guide.js): a tone panned toward the open lane. Off unless `true`, so it
  // needs no default here (main's bundle is at its budget); the lazy settings panel writes it.
  // edgeCue (0384, src/edge-cue.js): a soft tick panned toward the wall you near. Off unless `true`, no default here.
  // units (0293, src/units.js): 'mph' | 'kmh'; unset = the device language picks. No default here (main's
  // bundle); the lazy settings panel writes it and src/units.js reads anything else as unset.
  // mono (0303): 'mono' downmixes the output (src/audio.js setMono); unset = STEREO, no default here (main's bundle).
  coach: true,            // in-race tip card, first-run steer prompt and touch thumb guide (0201)
  hud: 'normal',          // HUD text size: 'normal' | 'large' (0195; ~1.3x speed, place, gaps and clock)
  motion: 'auto',         // 'auto' follows the OS; 'reduce' always calms shakes and flashes; 'full'
  cameraFx: 'full',       // camera shake + FOV push-in only (0216, src/camera-fx.js): 'full' | 'gentle' | 'off'
  difficulty: 'normal',   // 'easy' | 'normal' | 'hard'
  pace: '100',            // race clock: '100' | '80' | '60' % of real time, solo races only; below 100 is practice (0332, src/calm-pace.js)
  // start (0375, src/racecall.js relaxedStartFor): 'relaxed' = no jumped start, GOOD to 1 s after green, practice;
  // unset or anything else = TIMED. No default here (main's bundle); the lazy settings panel writes it.
  rivals: 'pack',         // rival catch-up: 'pack' (close pack) | 'fair' (fair field, 0211; not in rooms/dailies)
  graphics: 'auto',       // 'auto' (device-picked tier, src/perf/) | 'low' | 'medium' | 'high' | 'ultra'
  steer: '',              // steering mode (src/steermode.js): '' = this device's natural one
  assist: '',             // co-pilot: 'off' | 'assist' | 'auto'; '' = the touch kit's old switch
  nos: 'hold',            // NOS button: 'hold' | 'toggle' (0222, a tap turns it on and off; src/nos-toggle.js)
  keys: null,             // rebound keyboard keys { left: 'KeyJ', … } (0013, src/keybinds.js); null = defaults
  padMap: null,           // rebound pad buttons { gas: 0, boost: 5, … } (0298, src/padmap.js); null = defaults
});

export const DIFFICULTY = Object.freeze({
  easy: { rivalPace: 0.86, damage: 0.65, label: 'EASY' },
  normal: { rivalPace: 1, damage: 1, label: 'NORMAL' },
  hard: { rivalPace: 1.1, damage: 1.3, label: 'HARD' },
});

const CHOICES = {
  motion: ['auto', 'reduce', 'full'], difficulty: Object.keys(DIFFICULTY), graphics: ['auto', 'low', 'medium', 'high', 'ultra'],
  steer: ['', 'keys', 'mouse', 'stick', 'dpad', 'tilt'], assist: ['', 'off', 'assist', 'auto'],
  musicStyle: ['auto', 'synthwave', 'street'], hud: ['normal', 'large'], rivals: ['pack', 'fair'],
  cameraFx: ['full', 'gentle', 'off'], nos: ['hold', 'toggle'], pace: ['100', '80', '60'],
};
const clamp01 = (v, d) => (Number.isFinite(v = Number(v)) ? Math.max(0, Math.min(1, v)) : d);

/** Defaults merged under whatever was saved, with every value forced back into range. */
export function normalizeSettings(saved) {
  const s = Object.assign({}, SETTINGS_DEFAULTS, saved && typeof saved === 'object' ? saved : {});
  s.tilt = Boolean(s.tilt);
  s.tiltInvert = Boolean(s.tiltInvert);
  s.voice = s.voice !== false;
  s.proximity = s.proximity !== false;
  s.coach = s.coach !== false;
  s.musicVolume = clamp01(s.musicVolume, SETTINGS_DEFAULTS.musicVolume);
  s.sfxVolume = clamp01(s.sfxVolume, SETTINGS_DEFAULTS.sfxVolume);
  s.engineVolume = clamp01(s.engineVolume, s.sfxVolume);
  for (const [k, list] of Object.entries(CHOICES)) if (!list.includes(s[k])) s[k] = SETTINGS_DEFAULTS[k];
  return s;
}

/** MONO AUDIO (0303): settings.mono is 'mono' or unset; anything else (old saves, junk) is STEREO. */
export const monoOf = (s) => Boolean(s && s.mono === 'mono');

export const difficultyOf = (settings) => DIFFICULTY[settings && settings.difficulty] || DIFFICULTY.normal;

/** Reduced motion is on when the player asks for it, or when 'auto' and the OS asks. */
export const reducedMotionFor = (motion, systemReduce) => motion === 'reduce' || (motion !== 'full' && Boolean(systemReduce));
