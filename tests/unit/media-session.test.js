// Ticket 0359: media keys / lock screen pause and resume a solo race (Media Session API).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { initMediaSession, playbackFor, eraLine, panelUp } from '../../src/media-session.js';

class Meta { constructor(init) { Object.assign(this, init); } }

function fakeSession({ refuse = [] } = {}) {
  const handlers = {};
  return {
    handlers,
    metadata: null,
    playbackState: 'none',
    setActionHandler(action, fn) {
      if (refuse.includes(action)) throw new TypeError(`'${action}' is not a valid MediaSessionAction`);
      handlers[action] = fn;
    },
  };
}

const stops = [];
afterEach(() => { while (stops.length) stops.pop()(); vi.useRealTimers(); });
function init(opts) { const stop = initMediaSession(opts); if (stop) stops.push(stop); return stop; }

describe('playbackFor', () => {
  it('maps a solo race to playing / paused and everything else to none', () => {
    expect(playbackFor({ status: 'PLAYING', mode: 'ARCADE' })).toBe('playing');
    expect(playbackFor({ status: 'PAUSED', mode: 'INFINITE' })).toBe('paused');
    expect(playbackFor({ status: 'MENU', mode: 'ARCADE' })).toBe('none');
    expect(playbackFor({ status: 'PLAYING', mode: 'LIVE' })).toBe('none');
    expect(playbackFor(null)).toBe('none');
  });
});

describe('eraLine', () => {
  it('names the era, or nothing for an unknown index', () => {
    expect(eraLine({ eraIndex: 0 }, [{ name: '2026 • CLOCK HOLLOW' }])).toBe('2026 • CLOCK HOLLOW');
    expect(eraLine({ eraIndex: 9 }, [{ name: 'X' }])).toBe('');
    expect(eraLine({ eraIndex: 0 })).toMatch(/\S/); // the real ERAS table
  });
});

describe('initMediaSession', () => {
  it('does nothing without mediaSession and does not throw', () => {
    expect(() => init({ ms: undefined, Meta, state: {}, pause() {}, resume() {} })).not.toThrow();
    expect(init({ ms: null, Meta, state: {}, pause() {}, resume() {} })).toBe(null);
  });

  it('registers pause and play and sets the title, the era and our own artwork', () => {
    const ms = fakeSession();
    const art = [{ src: '/outatime/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];
    init({ ms, Meta, state: { status: 'MENU', mode: 'ARCADE', eraIndex: 0 }, pause() {}, resume() {}, artwork: art });
    expect(Object.keys(ms.handlers).sort()).toEqual(['pause', 'play']);
    expect(ms.metadata.title).toBe('OUTATIME 88');
    expect(ms.metadata.artist).toBe(eraLine({ eraIndex: 0 }));
    expect(ms.metadata.artwork).toEqual(art);
    expect(ms.playbackState).toBe('none');
  });

  it('swallows a setActionHandler that throws and still registers the rest', () => {
    const ms = fakeSession({ refuse: ['pause'] });
    expect(() => init({ ms, Meta, state: { status: 'MENU' }, pause() {}, resume() {} })).not.toThrow();
    expect(Object.keys(ms.handlers)).toEqual(['play']);
  });

  it('works without MediaMetadata (handlers only)', () => {
    const ms = fakeSession();
    init({ ms, Meta: undefined, state: { status: 'PLAYING', mode: 'ARCADE' }, pause() {}, resume() {} });
    expect(ms.metadata).toBe(null);
    expect(ms.playbackState).toBe('playing');
  });

  it('pause pauses only a playing solo race; play resumes only a paused one', () => {
    const ms = fakeSession();
    const state = { status: 'PLAYING', mode: 'ARCADE', eraIndex: 0 };
    const pause = vi.fn(() => { state.status = 'PAUSED'; });
    const resume = vi.fn(() => { state.status = 'PLAYING'; });
    init({ ms, Meta, state, pause, resume, canResume: () => true });
    ms.handlers.play(); // already playing
    expect(resume).not.toHaveBeenCalled();
    ms.handlers.pause();
    expect(pause).toHaveBeenCalledTimes(1);
    expect(ms.playbackState).toBe('paused');
    ms.handlers.pause(); // already paused
    expect(pause).toHaveBeenCalledTimes(1);
    ms.handlers.play();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(ms.playbackState).toBe('playing');
  });

  it('does nothing in a live race or off the road', () => {
    const ms = fakeSession();
    const state = { status: 'PLAYING', mode: 'LIVE' };
    const pause = vi.fn(), resume = vi.fn();
    init({ ms, Meta, state, pause, resume, canResume: () => true });
    ms.handlers.pause();
    state.status = 'PAUSED';
    ms.handlers.play();
    state.mode = 'ARCADE'; state.status = 'MENU';
    ms.handlers.pause(); ms.handlers.play();
    expect(pause).not.toHaveBeenCalled();
    expect(resume).not.toHaveBeenCalled();
  });

  it('follows the era and the race state on its timer, writing only on change', () => {
    vi.useFakeTimers();
    const ms = fakeSession();
    const state = { status: 'MENU', mode: 'ARCADE', eraIndex: 0 };
    init({ ms, Meta, state, pause() {}, resume() {}, every: 500 });
    const first = ms.metadata;
    vi.advanceTimersByTime(1000);
    expect(ms.metadata).toBe(first); // nothing changed: same object, no rewrite
    state.eraIndex = 1; state.status = 'PLAYING';
    vi.advanceTimersByTime(500);
    expect(ms.metadata).not.toBe(first);
    expect(ms.metadata.artist).toBe(eraLine({ eraIndex: 1 }));
    expect(ms.playbackState).toBe('playing');
  });
});

describe('▶ resumes only the panel ⏸ put up, on a page in view', () => {
  const doc = ({ hidden = false, panel = true, shown = true } = {}) => ({
    hidden,
    getElementById: (id) => (id === 'settingsModal' && panel ? { classList: { contains: (c) => c === 'hidden' && !shown } } : null),
  });
  it('panelUp: the settings panel showing on a visible page', () => {
    expect(panelUp(doc())).toBe(true);
    expect(panelUp(doc({ shown: false }))).toBe(false); // touch-controls editor / Escape garage sheet
    expect(panelUp(doc({ hidden: true }))).toBe(false); // locked phone, hidden tab
    expect(panelUp(doc({ panel: false }))).toBe(false);
    expect(panelUp(null)).toBe(false);
  });
  it('play leaves a paused race alone when canResume says no', () => {
    const ms = fakeSession();
    const resume = vi.fn();
    let ok = false;
    init({ ms, Meta, state: { status: 'PAUSED', mode: 'ARCADE' }, pause() {}, resume, canResume: () => ok });
    ms.handlers.play();
    expect(resume).not.toHaveBeenCalled();
    ok = true;
    ms.handlers.play();
    expect(resume).toHaveBeenCalledTimes(1);
  });
});

describe('armDevices (the one chunk settings-ui loads)', () => {
  it('arms the media keys even where there is no mediaDevices', async () => {
    const { armDevices } = await import('../../src/output-watch.js');
    const ms = fakeSession();
    expect(() => armDevices({ mediaDevices: undefined, ms, state: { status: 'MENU' }, pause() {}, resume() {} })).not.toThrow();
    expect(Object.keys(ms.handlers).sort()).toEqual(['pause', 'play']);
    expect(() => armDevices({ mediaDevices: undefined, ms: undefined, state: {}, pause() {}, resume() {} })).not.toThrow();
  });
});
