// Engine slider (ticket 0383): Settings → SOUND splits "Engine & effects" into Engine and
// Effects. The engine drone rides engineBus, the cues ride sfxBus; each slider moves only its own.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FakeAudioContext } from './fake-audio.js';
import { normalizeSettings } from '../../src/settings.js';

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

describe('engineVolume setting (0383)', () => {
  it('an old save without it starts the engine at its effects level', () => {
    // A real pre-0383 settings blob (the 0375 build's keys).
    const old = { tilt: false, tiltInvert: false, musicVolume: 0.8, sfxVolume: 0.35, musicStyle: 'auto', voice: true, proximity: true, coach: true, hud: 'normal', motion: 'auto', cameraFx: 'full', difficulty: 'normal', pace: '100', rivals: 'pack', graphics: 'auto', steer: '', assist: '', nos: 'hold', keys: null, padMap: null, start: 'relaxed' };
    expect(normalizeSettings(old).engineVolume).toBe(0.35);
    expect(normalizeSettings().engineVolume).toBe(1); // a first visit: the effects default
  });

  it('a saved engine level is kept apart from effects, clamped, and survives a round trip', () => {
    const s = normalizeSettings({ sfxVolume: 0.9, engineVolume: 0.2 });
    expect(s.engineVolume).toBe(0.2);
    expect(s.sfxVolume).toBe(0.9);
    expect(normalizeSettings(JSON.parse(JSON.stringify(s))).engineVolume).toBe(0.2);
    expect(normalizeSettings({ engineVolume: 7 }).engineVolume).toBe(1);
    expect(normalizeSettings({ engineVolume: -3 }).engineVolume).toBe(0);
    expect(normalizeSettings({ sfxVolume: 0.5, engineVolume: 'loud' }).engineVolume).toBe(0.5); // junk → effects level
  });
});

describe('SoundEngine engine and effects levels (0383)', () => {
  let created;
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', memoryStorage());
    created = [];
    vi.stubGlobal('window', {
      AudioContext: class extends FakeAudioContext { constructor() { super(); created.push(this); } },
      setInterval: () => 1, clearInterval: () => {}, addEventListener: () => {},
    });
    vi.stubGlobal('document', { hidden: false, addEventListener: () => {} });
  });

  it('Engine moves only engineBus; Effects moves only sfxBus', async () => {
    const { SoundEngine } = await import('../../src/audio.js');
    SoundEngine.init();
    SoundEngine.setMix(0.8, 1, 1);
    SoundEngine.updateEngine(80, true);
    const sfx = SoundEngine.sfxBus.gain.value;
    const eng = SoundEngine.engineBus.gain.value;
    expect(eng).toBeGreaterThan(0.01);

    SoundEngine.setMix(0.8, 1, 0); // Engine to 0
    SoundEngine.updateEngine(80, true);
    expect(SoundEngine.engineBus.gain.value).toBeLessThan(0.001);
    expect(SoundEngine.sfxBus.gain.value).toBe(sfx);

    SoundEngine.setMix(0.8, 0, 1); // Effects to 0, engine back up
    SoundEngine.updateEngine(80, true);
    expect(SoundEngine.sfxBus.gain.value).toBe(0);
    expect(SoundEngine.engineBus.gain.value).toBeCloseTo(eng, 6);

    SoundEngine.setMix(0.8, 1, 0.5); // half engine is half the drone
    SoundEngine.updateEngine(80, true);
    expect(SoundEngine.engineBus.gain.value).toBeCloseTo(eng / 2, 6);
  });

  it('the electric whine follows Engine too, and a two-argument setMix keeps the old shared level', async () => {
    const { SoundEngine } = await import('../../src/audio.js');
    SoundEngine.init();
    SoundEngine.setEngineVoice('ROADSTER');
    SoundEngine.setMix(0.8, 1, 0);
    SoundEngine.updateEngine(60, true);
    expect(SoundEngine.engineBus.gain.value).toBeLessThan(0.001);
    SoundEngine.setMix(0.8, 0.4);
    expect(SoundEngine.engineMix).toBe(0.4);
  });
});
