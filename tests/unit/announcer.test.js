import { describe, it, expect } from 'vitest';
import { createAnnouncer, priorityFor } from '../../src/announcer.js';

function rig() {
  let t = 0;
  const shown = [];
  let visible = null;
  const a = createAnnouncer({
    now: () => t,
    show: (m) => { visible = m; shown.push(m.main); },
    hide: () => { visible = null; },
  });
  return { a, shown, get visible() { return visible; }, advance(ms) { t += ms; a.update(); } };
}

describe('announcer queue (ticket 0002)', () => {
  it('shows one message at a time and hides it after its duration', () => {
    const r = rig();
    r.a.push('A', '', 1000, 1);
    expect(r.visible.main).toBe('A');
    r.advance(999);
    expect(r.visible.main).toBe('A');
    r.advance(2);
    expect(r.visible).toBe(null);
  });

  it('dismiss() takes down only the named message and lets the queue through (0231)', () => {
    const r = rig();
    r.a.push('3', '', 1000, 4);
    r.a.push('3D VIEW', '', 900, 1);
    r.a.dismiss('2'); // not the one showing: nothing changes
    expect(r.visible.main).toBe('3');
    r.a.dismiss('3');
    expect(r.visible.main).toBe('3D VIEW');
    r.a.dismiss('3');
    expect(r.visible.main).toBe('3D VIEW');
  });

  it('equal priority waits its turn instead of drawing on top', () => {
    const r = rig();
    r.a.push('A', '', 1000, 1);
    r.a.push('B', '', 1000, 1);
    expect(r.visible.main).toBe('A');
    r.advance(1001);
    expect(r.visible.main).toBe('B');
  });

  it('higher priority preempts immediately', () => {
    const r = rig();
    r.a.push('tip', '', 3000, 1);
    r.a.push('WARP', '', 2000, 3);
    expect(r.visible.main).toBe('WARP');
  });

  it('re-pushing the visible message refreshes it rather than flickering or queueing', () => {
    const r = rig();
    r.a.push('A', '', 1000, 1);
    r.advance(800);
    r.a.push('A', '', 1000, 1);
    r.advance(800);
    expect(r.visible.main).toBe('A');
    expect(r.a.pending()).toBe(0);
  });

  it('drops stale queued messages and caps the queue', () => {
    const r = rig();
    r.a.push('long', '', 4000, 2);
    for (let i = 0; i < 10; i++) r.a.push('q' + i, '', 500, 1);
    expect(r.a.pending()).toBeLessThanOrEqual(3);
    r.advance(4001); // the queued ones are now older than the staleness window
    expect(r.visible).toBe(null);
  });

  it('isVisible reflects state for the coach to yield', () => {
    const r = rig();
    expect(r.a.isVisible()).toBe(false);
    r.a.push('A', '', 500, 1);
    expect(r.a.isVisible()).toBe(true);
  });

  it('infers priority from the message', () => {
    expect(priorityFor('⚡ 88 MPH TIME WARP! ➔ 1985 ⚡')).toBe(3);
    expect(priorityFor('SIDE-SLAM TAKEDOWN!')).toBe(2);
    expect(priorityFor('💨 SLIPSTREAM TURBO SLINGSHOT!')).toBe(1);
  });
});

describe('announcer writes once per announcement for screen readers (ticket 0030)', () => {
  it('re-pushing the visible message does not repaint it unless its sub line changes', () => {
    const r = rig();
    r.a.push('FINAL LAP', '', 1000, 2);
    r.advance(100);
    r.a.push('FINAL LAP', '', 1000, 2);
    r.a.push('FINAL LAP', '', 1000, 2);
    expect(r.shown).toEqual(['FINAL LAP']);
    expect(r.visible.main).toBe('FINAL LAP');
    r.advance(950); // the refresh still extended it
    expect(r.visible.main).toBe('FINAL LAP');
    r.a.push('FINAL LAP', 'LAST CHANCE', 1000, 2);
    expect(r.shown).toEqual(['FINAL LAP', 'FINAL LAP']);
  });
});

describe('the fork cards hold the channel (ticket 0347)', () => {
  function forkRig() {
    let t = 0, cards = false, instant = null;
    const shown = [];
    let visible = null;
    const a = createAnnouncer({
      now: () => t,
      show: (m) => { visible = m; shown.push(m.main); },
      hide: (now) => { visible = null; instant = !!now; },
      blocked: () => cards,
    });
    return {
      a, shown,
      get visible() { return visible; }, get instant() { return instant; },
      cards(on) { cards = on; a.update(); },
      advance(ms) { t += ms; a.update(); },
    };
  }

  it('a message up when the cards appear is hidden at once and comes back with its time left', () => {
    const r = forkRig();
    r.a.push('88 MPH TIME WARP', '', 1000, 3);
    r.advance(300);
    r.cards(true);
    expect(r.visible).toBe(null);
    expect(r.instant).toBe(true); // no fade: the cards never share a frame with it
    r.advance(3000); // the cards stay up longer than it had left: it does not expire behind them
    expect(r.visible).toBe(null);
    r.cards(false);
    expect(r.visible.main).toBe('88 MPH TIME WARP');
    r.advance(650);
    expect(r.visible.main).toBe('88 MPH TIME WARP');
    r.advance(100); // 300 + 700 = its full 1000 ms on screen
    expect(r.visible).toBe(null);
  });

  it('a push while the cards are up waits for them, for every kind of announcement', () => {
    for (const [main, p] of [['😈 NEMESIS: VEX', 2], ['88 MPH TIME WARP', 3], ['CONTRACT DONE', 1], ['P2', 2]]) {
      const r = forkRig();
      r.cards(true);
      r.a.push(main, '', 1200, p);
      expect(r.visible).toBe(null);
      expect(r.shown).toEqual([]);
      expect(r.a.isVisible()).toBe(true); // it holds the channel, so the radio/coach still wait
      r.advance(800);
      r.cards(false);
      expect(r.visible.main).toBe(main);
    }
  });

  it('a push on the frame the cards appear, before update(), is held too', () => {
    let cards = false;
    const shown = [];
    const a = createAnnouncer({ now: () => 0, show: (m) => shown.push(m.main), hide: () => {}, blocked: () => cards });
    cards = true;
    a.push('WAVE 3', '', 900, 2);
    expect(shown).toEqual([]);
  });

  it('the time warp survives a long fork; a stale low-priority call is dropped instead of shown late', () => {
    const r = forkRig();
    r.cards(true);
    r.a.push('P3', '', 1000, 1);
    r.advance(4000);
    r.cards(false);
    expect(r.visible).toBe(null); // 4 s late: dropped, like a stale queue entry
    r.cards(true);
    r.a.push('88 MPH TIME WARP', '', 1000, 3);
    r.advance(4000);
    r.cards(false);
    expect(r.visible.main).toBe('88 MPH TIME WARP');
  });

  it('a more important push while held still takes the slot, and a refresh while held does not paint', () => {
    const r = forkRig();
    r.a.push('P2', '', 1000, 1);
    r.cards(true);
    r.a.push('P2', 'GAINED', 1000, 1);
    expect(r.shown).toEqual(['P2']);
    r.a.push('88 MPH TIME WARP', '', 1000, 3);
    expect(r.visible).toBe(null);
    r.cards(false);
    expect(r.visible.main).toBe('88 MPH TIME WARP');
  });
});

describe('the fork hold keeps what waits behind it (0347 review)', () => {
  function forkRig() {
    let t = 0, cards = false;
    let visible = null;
    const a = createAnnouncer({ now: () => t, show: (m) => { visible = m; }, hide: () => { visible = null; }, blocked: () => cards });
    return { a, get visible() { return visible; }, cards(on) { cards = on; a.update(); }, advance(ms) { t += ms; a.update(); } };
  }

  it('a warp queued behind another priority-3 banner survives a long fork', () => {
    const r = forkRig();
    r.a.push('FINAL LAP', '', 1000, 3);
    r.cards(true);
    r.a.push('88 MPH TIME WARP', '', 1000, 3);
    r.advance(5000);
    r.cards(false);
    expect(r.visible.main).toBe('FINAL LAP');
    r.advance(1001);
    expect(r.visible.main).toBe('88 MPH TIME WARP');
  });

  it('a message with no time left when the cards came does not come back', () => {
    let t = 0, cards = false;
    const shown = [];
    const a = createAnnouncer({ now: () => t, show: (m) => shown.push(m.main), hide: () => {}, blocked: () => cards });
    a.push('P2', '', 500, 1);
    t = 600; cards = true;
    a.push('P2 AGAIN?', '', 0, 0); // push() takes the hold before update() expired P2
    cards = false; a.update();
    expect(shown.filter((m) => m === 'P2')).toEqual(['P2']); // never re-shown expired
  });

  it('dismiss() while the cards are up does not paint what queued behind', () => {
    let cards = false;
    const shown = [];
    const a = createAnnouncer({ now: () => 0, show: (m) => shown.push(m.main), hide: () => {}, blocked: () => cards });
    a.push('1', '', 1000, 4);
    a.push('WAVE 2', '', 1000, 2);
    cards = true;
    a.dismiss('1');
    expect(shown).toEqual(['1']);
  });
});

describe('crash-line hold (ticket 0354)', () => {
  function held() {
    let t = 0, block = 0, visible = null;
    const a = createAnnouncer({ now: () => t, show: (m) => { visible = m; }, hide: () => { visible = null; }, blocked: () => block });
    return { a, get visible() { return visible; }, set block(v) { block = v; }, advance(ms) { t += ms; a.update(); } };
  }

  it('hides the banner while a crash line is up and brings it back, with its time left, however long the plate stayed', () => {
    const r = held();
    r.a.push("⬆ YOU'RE 4TH!", 'KEEP PUSHING', 1600, 1);
    r.advance(200);
    r.block = 2; // a crash line reaches the banner's slot
    r.advance(16);
    expect(r.visible).toBe(null);
    r.advance(2900); // a starved runner: the 0.7 s plate took 2.9 s of wall clock
    expect(r.visible).toBe(null);
    r.block = 0;
    r.advance(16);
    expect(r.visible && r.visible.main).toBe("⬆ YOU'RE 4TH!"); // not dropped as stale
    r.advance(1600 - 200 - 16 - 1);
    expect(r.visible).not.toBe(null); // its full time left
    r.advance(40);
    expect(r.visible).toBe(null);
  });

  it('keeps calls queued behind it fresh too, but only for the time it held them', () => {
    const r = held();
    r.a.push('TAKEDOWN!', '', 1000, 2);
    r.a.push('CONTRACT DONE', '', 900, 1); // waits behind the takedown
    r.block = 2;
    r.advance(16);
    r.advance(2900);
    r.block = 0;
    r.advance(16);
    expect(r.visible.main).toBe('TAKEDOWN!');
    r.advance(1000);
    expect(r.visible && r.visible.main).toBe('CONTRACT DONE');
  });

  it('credits at most 3 s of hold: a long run of crashes lets an ordinary call go stale', () => {
    const r = held();
    r.a.push("⬆ YOU'RE 4TH!", '', 1600, 1);
    r.block = 2;
    r.advance(16);
    r.advance(6000);
    r.block = 0;
    r.advance(16);
    expect(r.visible).toBe(null);
  });

  it('a call pushed during the hold is fresh when it ends', () => {
    const r = held();
    r.block = 2;
    r.advance(16);
    r.a.push('CONTRACT DONE', '', 900, 1);
    r.advance(2900);
    r.block = 0;
    r.advance(16);
    expect(r.visible && r.visible.main).toBe('CONTRACT DONE');
  });

  it('time under the fork cards ages a call, time under a crash line does not, whichever comes first', () => {
    for (const order of [[1, 2], [2, 1]]) {
      const r = held();
      r.a.push("⬆ YOU'RE 4TH!", '', 1600, 1);
      r.block = order[0];
      r.advance(16);
      r.advance(order[0] === 1 ? 2000 : 2900);
      r.block = order[1];
      r.advance(16);
      r.advance(order[1] === 1 ? 2000 : 2900);
      r.block = 0;
      r.advance(16);
      expect(r.visible && r.visible.main).toBe("⬆ YOU'RE 4TH!"); // ~2 s of fork time: still fresh
    }
    const r = held();
    r.a.push("⬆ YOU'RE 4TH!", '', 1600, 1);
    r.block = 2; r.advance(16); r.advance(2900);
    r.block = 1; r.advance(16); r.advance(2600); // fork time alone past 2.5 s: stale
    r.block = 0; r.advance(16);
    expect(r.visible).toBe(null);
  });

  it('a boolean blocked() is the fork kind', () => {
    let t = 0, block = false, visible = null;
    const a = createAnnouncer({ now: () => t, show: (m) => { visible = m; }, hide: () => { visible = null; }, blocked: () => block });
    a.push('A', '', 1600, 1);
    block = true; t += 16; a.update();
    expect(visible).toBe(null);
    t += 3000; a.update();
    block = false; t += 16; a.update();
    expect(visible).toBe(null); // aged like the fork hold
  });

  it('a fork-card hold still lets an ordinary call go stale (0347 unchanged)', () => {
    const r = held();
    r.a.push("⬆ YOU'RE 4TH!", '', 1600, 1);
    r.block = 1;
    r.advance(4000);
    r.block = 0;
    r.advance(16);
    expect(r.visible).toBe(null);
  });
});

describe('chain / coin plate hold on a landscape phone (ticket 0363)', () => {
  it('passes the priority on the channel to blocked(), so a soft hold spares a priority-2+ call', () => {
    let t = 0, visible = null, plates = false;
    const seen = [];
    // main.js: chain / coin plates hold only a priority-1 call.
    const blocked = (p) => { seen.push(p); return plates && !(p > 1) ? 2 : 0; };
    const a = createAnnouncer({ now: () => t, show: (m) => { visible = m; }, hide: () => { visible = null; }, blocked });
    a.push("⬆ YOU'RE 4TH!", '', 5000, 1);
    plates = true;
    t += 16; a.update();
    expect(visible).toBe(null); // held
    expect(seen).toContain(1);
    a.push('CHECKPOINT!', '+5 S', 1000, 2); // preempts and shows through the plates at once
    expect(visible && visible.main).toBe('CHECKPOINT!');
    t += 16; a.update();
    expect(visible && visible.main).toBe('CHECKPOINT!');
    expect(seen).toContain(2);
    a.clear(); visible = null;
    a.push('⚠ WRECKED', '', 1000, 3);
    t += 16; a.update();
    expect(visible && visible.main).toBe('⚠ WRECKED');
  });
});
