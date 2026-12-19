import { describe, it, expect } from 'vitest';
import { createWakeRun } from '../../src/wake-run.js';

// 0368: the screen stays awake mid-race for keyboard / gamepad players, not only on phones.
function fakeNav() {
  const nav = { requests: 0, live: 0, locks: [], wakeLock: { request() {
    nav.requests++; nav.live++;
    let gone = false, onRelease = null;
    const l = { release() { if (!gone) { gone = true; nav.live--; if (onRelease) onRelease(); } return Promise.resolve(); },
      addEventListener(t, f) { if (t === 'release') onRelease = f; } };
    nav.locks.push(l);
    return Promise.resolve(l);
  } } };
  nav.dropAll = () => nav.locks.forEach((l) => l.release()); // what a browser does when the tab hides
  return nav;
}
function fakeDoc() {
  const doc = { hidden: false, fns: [], addEventListener(t, f) { if (t === 'visibilitychange') doc.fns.push(f); } };
  doc.show = (h) => { doc.hidden = h; doc.fns.forEach((f) => f()); };
  return doc;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('wake glue for non-touch racers (0368)', () => {
  it('a race start requests the lock; pause, results and the title release it', async () => {
    const nav = fakeNav(), doc = fakeDoc();
    const run = createWakeRun(nav, doc);
    const G = { status: 'TITLE' };
    run.frame(G, null, false);
    await tick();
    expect(nav.requests).toBe(0); // the title asks for nothing
    G.status = 'PLAYING';
    run.frame(G, null, false); run.frame(G, null, false);
    await tick();
    expect(nav.requests).toBe(1); // once, not once a frame
    expect(nav.live).toBe(1);
    for (const s of ['PAUSED', 'GAMEOVER', 'CONTINUE', 'TITLE']) {
      G.status = 'PLAYING'; run.frame(G, null, false); await tick();
      expect(nav.live).toBe(1);
      G.status = s; run.frame(G, null, false); await tick();
      expect(nav.live).toBe(0);
    }
  });

  it('coming back to the tab re-requests while racing, never while paused', async () => {
    const nav = fakeNav(), doc = fakeDoc();
    const run = createWakeRun(nav, doc);
    const G = { status: 'PLAYING' };
    run.frame(G, null, false);
    await tick();
    expect(nav.requests).toBe(1);
    nav.dropAll(); doc.show(true); // the browser drops the lock on a hidden tab
    doc.show(false);
    await tick();
    expect(nav.requests).toBe(2);
    G.status = 'PAUSED'; run.frame(G, null, false); await tick();
    doc.show(true); doc.show(false); await tick();
    expect(nav.requests).toBe(2);
  });

  it('a race paused while hidden (no frames run) asks for nothing on show', async () => {
    const nav = fakeNav(), doc = fakeDoc();
    const run = createWakeRun(nav, doc);
    const G = { status: 'PLAYING' };
    run.frame(G, null, false);
    await tick();
    expect(nav.requests).toBe(1);
    nav.dropAll(); doc.show(true);
    G.status = 'PAUSED'; // the blur pause, with no frame in between
    doc.show(false);
    await tick();
    expect(nav.requests).toBe(1);
    G.status = 'PLAYING'; run.frame(G, null, false); await tick();
    expect(nav.requests).toBe(2); // resume takes it again
  });

  it('defers to the touch kit or TV mode: never a second lock', async () => {
    const nav = fakeNav(), doc = fakeDoc();
    const run = createWakeRun(nav, doc);
    const G = { status: 'PLAYING' };
    run.frame(G, { wake: {} }, false);
    run.frame(G, null, true);
    await tick();
    expect(nav.requests).toBe(0);
    // The touch kit loading mid-race (a first touch on a laptop) takes over: ours lets go.
    run.frame(G, null, false); await tick();
    expect(nav.live).toBe(1);
    run.frame(G, { wake: {} }, false); await tick();
    expect(nav.live).toBe(0);
  });

  it('no wakeLock, or a refused request, is silent', async () => {
    const G = { status: 'PLAYING' };
    expect(() => createWakeRun({}, fakeDoc()).frame(G, null, false)).not.toThrow();
    expect(() => createWakeRun(null, null).frame(G, null, false)).not.toThrow();
    const nav = { wakeLock: { request: () => Promise.reject(new Error('NotAllowedError')) } };
    const run = createWakeRun(nav, fakeDoc());
    run.frame(G, null, false);
    await tick();
    G.status = 'PAUSED';
    expect(() => run.frame(G, null, false)).not.toThrow();
  });
});
