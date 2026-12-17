// One announcement channel (pillar 3, ticket 0002): exactly one message is visible; a more
// important one preempts, an equal one waits its turn, a repeat refreshes instead of
// flickering, and anything that waited too long is dropped rather than shown late.
// The fork cards outrank every announcement (0347): while `blocked()` is true the channel is held,
// the message on it hidden at once with its time left paused, and it comes back when the cards go
// (a priority-3 one, like the time warp, however long it waited; anything else only if still fresh).
// A crash line where the banner would draw holds it too (0354; any plate on a landscape phone, 0363): `blocked()` answers 2 for that one,
// and its hold stops the staleness clock, so a call it held back (a 0.7 s plate) is still fresh after;
// at most FREEZE_MS of it is credited, so a run of crashes never brings back a call long out of date.
// `blocked(priority)` gets the priority of the call on the channel (0 = none), so a hold can spare
// the important ones (0363). It may answer a boolean (true = the fork kind, 1) or 0 / 1 / 2.

const MAX_QUEUE = 3;
const STALE_MS = 2500;
const FREEZE_MS = 3000;

/** Rough importance from the text, so the ~30 existing call sites need no changes. */
export function priorityFor(main) {
  if (/WARP|ERA SHIFT|WRECKED/i.test(main)) return 3;
  if (/TAKEDOWN|CHECKPOINT|WAVE|FINISH|LAP/i.test(main)) return 2;
  return 1;
}

export function createAnnouncer({ now, show, hide, blocked = () => false }) {
  let current = null; // { main, sub, until, priority, at, left }
  let held = false;
  let frozenAt = -1; // when the crash-line hold began, -1 when it isn't on
  const queue = [];

  function display(msg) {
    current = { main: msg.main, sub: msg.sub, priority: msg.priority, until: now() + msg.duration, at: msg.at, left: msg.duration };
    if (!held) show(current);
  }

  function hold(kind) {
    if (kind === 2) { if (frozenAt < 0) frozenAt = now(); }
    else if (frozenAt >= 0) { // the time it held a call doesn't age it
      const t = now();
      if (current) current.at += Math.min(FREEZE_MS, t - Math.max(current.at, frozenAt));
      for (const q of queue) q.at += Math.min(FREEZE_MS, t - Math.max(q.at, frozenAt));
      frozenAt = -1;
    }
    const on = kind > 0;
    if (on === held) return;
    held = on;
    if (!current) return;
    const t = now();
    if (on) { current.left = Math.max(0, current.until - t); hide(true); return; } // true = at once, no fade
    // A priority-3 call waiting behind it (a warp behind a lap split) does not go stale behind the cards.
    for (const q of queue) if (q.priority >= 3) q.at = t;
    if (current.left <= 0 || (current.priority < 3 && t - current.at > STALE_MS)) { next(); return; }
    current.until = t + current.left;
    show(current);
  }

  function next() {
    const t = now();
    while (queue.length && t - queue[0].at > STALE_MS) queue.shift();
    if (queue.length) display(queue.shift());
    else { current = null; hide(); }
  }

  return {
    push(main, sub = '', duration = 950, priority = priorityFor(main)) {
      hold(+blocked(current ? current.priority : 0) || 0);
      const msg = { main, sub, duration, priority, at: now() };
      if (current && current.main === main) { // refresh, don't flicker
        current.until = Math.max(current.until, now() + duration);
        current.left = Math.max(current.left, duration);
        current.at = msg.at; // re-pushed: fresh again
        // Repaint only a new sub line: the banner is a live region, so a rewrite is re-read (0030).
        if (current.sub !== sub) { current.sub = sub; if (!held) show(current); }
        return;
      }
      if (!current || priority > current.priority) { display(msg); hold(+blocked(priority) || 0); return; }
      // Wait in line: higher priority first, then arrival order.
      let i = queue.length;
      while (i > 0 && queue[i - 1].priority < priority) i--;
      queue.splice(i, 0, msg);
      if (queue.length > MAX_QUEUE) queue.pop();
    },
    update() {
      hold(+blocked(current ? current.priority : 0) || 0);
      if (!held && current && now() >= current.until) next();
    },
    /** Takes `main` down if it is the one showing; the queue waits on (0231's resume beat). */
    dismiss(main) {
      hold(+blocked(current ? current.priority : 0) || 0);
      if (current && current.main === main) next();
    },
    /** A message holds the channel (shown, or waiting out the fork cards). */
    isVisible() { return current !== null; },
    pending() { return queue.length; },
    clear() { queue.length = 0; current = null; frozenAt = -1; hide(); },
  };
}
