// Shared e2e helpers: console-error capture, external-request guard, canvas sampling.
import { expect } from '@playwright/test';

export const APP = '/outatime/';

/** Every race-HUD block that other UI must never cover (mirrors [data-hud-rect] in index.html). */
export const HUD_PANELS = ['#hudPosCard', '#hudTrack', '#hudTimes', '#hudSpeedCard', '#btnHudSettings'];

// Overlay texts that share one lane by design and are never shown together, so the overlap sweeps
// (layout.spec.js, touch-layouts.spec.js) don't pair them. `viewH` is the viewport height in CSS px.
export const SAME_LANE = new Set(['#announcerMain', '#coachCard']);
// On views <= 430 px tall (src/layout.js SHORT_VIEW_MAX_HEIGHT) the fork cards take that lane too (0364):
// the announcer yields to them (main.js blocked), the coach is hidden while they are up (.fork-hold) and
// they step aside for the resume beat (.beat-hold), all checked in fork-cards-landscape.spec.js. They are
// still checked against each other, the drift counter, the HUD panels and every control.
const FORK_CARDS = new Set(['#forkLeftCard', '#forkRightCard']);
export function takeTurns(a, b, viewH) {
  if (a === b) return false;
  if (SAME_LANE.has(a) && SAME_LANE.has(b)) return true;
  return viewH <= 430 && ((SAME_LANE.has(a) && FORK_CARDS.has(b)) || (FORK_CARDS.has(a) && SAME_LANE.has(b)));
}

/** Default leaderboard API stub: vite preview has no Worker, and a 404 would log an error.
 *  Tests that care about the API register their own page.route afterwards (it wins). */
export function stubApi(page) {
  return page.route('**/outatime/api/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    let body;
    if (url.pathname.endsWith('/run')) body = { token: 'test-token' };
    else if (req.method() === 'GET') body = { board: 'all', mode: 'ARCADE', day: '2026-10-17', entries: [] };
    else body = { ok: true, rank: { all: 1, daily: 1 } };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
}

/** Marquee (AGENTS.md §3.3, 2026-10-30): index.html loads the same-origin loader ../ads/v1/ads.js,
 *  which lives in another Worker (mutaafaziz.com/ads) and 404s locally (a console error). Only that
 *  same-origin /ads/ path is answered here, with an empty script: window.marquee stays undefined, so
 *  every ad cue is a no-op, as when the loader is blocked. Any other host still fails the guard. */
export function stubAds(page, body = '/* marquee loader stub */') {
  return page.route(/\/ads\/v1\/ads\.js(\?|$)/, (route) => {
    const u = new URL(route.request().url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname)) return route.continue();
    return route.fulfill({ status: 200, contentType: 'text/javascript', body });
  });
}

export function watchPage(page) {
  const problems = [];
  stubApi(page);
  stubAds(page);
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) {
      problems.push(`external request: ${r.url()}`);
    }
  });
  return problems;
}

/** Fraction of sampled pixels on #gameCanvas that are not near-black. */
export function canvasLitFraction(page) {
  return page.evaluate(() => {
    const c = document.getElementById('gameCanvas');
    const ctx = c.getContext('2d');
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let lit = 0, n = 0;
    for (let i = 0; i < data.length; i += 4 * 97) {
      n++;
      if (data[i] + data[i + 1] + data[i + 2] > 60) lit++;
    }
    return lit / n;
  });
}

export const hudNumber = (page, id) =>
  page.locator(`#${id}`).innerText().then((t) => parseInt(t.replace(/[^0-9]/g, ''), 10) || 0);

/** Real (non-debug) races open with the lineup and lights (ticket 0052): skip the lineup and
 *  wait for green, the way an impatient player would. */
export async function skipToGreen(page, { tap = false } = {}) {
  const skip = page.locator('#rcSkip');
  await skip.waitFor({ state: 'visible', timeout: 3000 });
  if (tap) await skip.tap(); else await skip.click();
  await page.locator('#raceStage').waitFor({ state: 'hidden', timeout: 6000 });
}

/**
 * Frame-cost probe for perf tests on shared CI runners (software GL, noisy neighbours).
 * Waits `warmup` frames (lazy chunks, shader compiles, the first GC), then over `frames`
 * frames records both the rAF interval and the game's own JS time per frame (every rAF
 * callback timed by wrapping requestAnimationFrame). Medians and p90s, not means, so one
 * stall from the runner doesn't fail a run, while a real regression (every frame slower)
 * still does. Returns { interval: { p50, p90 }, js: { p50, p90 } } in ms.
 */
export function frameStats(page, { frames = 120, warmup = 30 } = {}) {
  return page.evaluate(({ frames, warmup }) => new Promise((resolve) => {
    const raf = window.requestAnimationFrame;
    const work = new Map(); // frame timestamp → JS ms spent in its callbacks
    window.requestAnimationFrame = (cb) => raf.call(window, (t) => {
      const t0 = performance.now();
      try { cb(t); } finally { work.set(t, (work.get(t) || 0) + performance.now() - t0); }
    });
    const stamps = [];
    let n = 0;
    (function tick(t) {
      if (n++ >= warmup) stamps.push(t);
      if (stamps.length <= frames) { raf.call(window, tick); return; }
      window.requestAnimationFrame = raf;
      const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
      const gaps = []; for (let i = 1; i < stamps.length; i++) gaps.push(stamps[i] - stamps[i - 1]);
      const js = stamps.map((s) => work.get(s)).filter((v) => v != null);
      resolve({ interval: { p50: q(gaps, 0.5), p90: q(gaps, 0.9) }, js: { p50: q(js, 0.5), p90: q(js, 0.9) } });
    })(performance.now());
  }), { frames, warmup });
}

/**
 * Resolve after the page has drawn `n` more frames. State that the renderer derives each frame
 * (the loop ride blend, what the canvas shows) is only current once a frame has run after you
 * change the game: on a starved CI runner a fixed wall-clock wait can pass with no frame at all.
 */
export function nextFrames(page, n = 2) {
  return page.evaluate((n) => new Promise((done) => {
    let left = n;
    (function tick() { if (left-- <= 0) done(); else requestAnimationFrame(tick); })();
  }), n);
}

/**
 * Wait until `seconds` of race (simulation) time have passed. The sim runs slower than the
 * wall clock on a loaded runner, so `waitForTimeout` can end before the game has moved at all.
 * Also returns early if the race stops running (it ended, or paused): the clock won't move.
 * Resolves true if the time passed while racing.
 */
export async function simWait(page, seconds, { timeout = 20000 } = {}) {
  const t0 = await page.evaluate(() => window.__OT.GameState.raceTime);
  await page.waitForFunction(([t, s]) => { const g = window.__OT.GameState; return g.raceTime - t >= s || g.status !== 'PLAYING'; }, [t0, seconds], { timeout });
  return page.evaluate(([t, s]) => window.__OT.GameState.raceTime - t >= s, [t0, seconds]);
}

/** Wait until a started race is really running: past the lights and its first sim steps. */
export async function racing(page, { minTime = 0.3, timeout = 20000 } = {}) {
  await page.waitForFunction((m) => {
    const g = window.__OT && window.__OT.GameState;
    return g && g.status === 'PLAYING' && g.racePhase !== 'START' && g.raceTime >= m;
  }, minTime, { timeout });
}

/** Touch devices: wait until the lazily loaded touch kit (stick, buttons, gestures) is live. */
export function touchReady(page, { timeout = 20000 } = {}) {
  return page.waitForFunction(() => Boolean(window.__OT && window.__OT.touch && window.__OT.touch()), null, { timeout });
}

/**
 * Flash probe (ticket 0188), test-only: every animation frame it records how strongly each
 * full-screen flash layer is lit — the DOM overlays (`#warpFlash`, `#abilityTintOverlay`:
 * computed opacity × background alpha) and `canvas`: any bright or saturated-red fill (rgba or
 * hex, × globalAlpha) laid across a 2D canvas from its corner, like the storm-bolt and
 * era-lightning washes (a board face swelling past the camera is not one). Call
 * `installFlashProbe` before `goto`, then `startFlashProbe` / `stopFlashProbe` around the moment
 * under test; `flashRises` turns the samples into flashes.
 */
export const FLASH_MIN = 0.1;
export const FLASH_LAYERS = ['canvas', 'warpFlash', 'abilityTintOverlay'];

export function installFlashProbe(page) {
  return page.addInitScript(() => {
    const P = { canvas: 0 };
    window.__flash = P;
    const RGBA = /^rgba\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\s*\)$/, HEX = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i;
    const fill = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      const c = this.canvas, s = this.fillStyle;
      if (typeof s === 'string' && c.width >= 320) {
        let r, g, b, a = 1, m;
        if ((m = RGBA.exec(s))) { r = +m[1]; g = +m[2]; b = +m[3]; a = +m[4]; }
        else if ((m = HEX.exec(s))) { r = parseInt(m[1], 16); g = parseInt(m[2], 16); b = parseInt(m[3], 16); }
        a *= this.globalAlpha;
        // Bright (near white) or saturated red: the two kinds WCAG 2.3.1 counts.
        if (m && a > P.canvas && (r + g + b >= 600 || (r >= 200 && g <= 100 && b <= 100))) {
          const t = this.getTransform(); // in canvas pixels, whatever scale or shake the drawer works in
          const X = t.a * x + t.c * y + t.e, Y = t.b * x + t.d * y + t.f, W = t.a * w, H = t.d * h, tol = c.width * 0.02;
          if (Math.abs(X) < tol && Math.abs(Y) < tol && Math.abs(W - c.width) < c.width * 0.1 && H >= c.height * 0.3) P.canvas = a;
        }
      }
      return fill.call(this, x, y, w, h);
    };
  });
}

export function startFlashProbe(page) {
  return page.evaluate(() => {
    const P = window.__flash;
    const alphaOf = (bg) => {
      const m = /\/\s*([\d.]+)\s*\)$/.exec(bg) || /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(bg);
      return m ? +m[1] : (bg === 'transparent' ? 0 : 1);
    };
    const els = ['warpFlash', 'abilityTintOverlay'].map((id) => document.getElementById(id));
    P.samples = []; P.on = true; P.canvas = 0;
    (function tick() {
      if (!P.on) return;
      const s = { t: performance.now(), canvas: P.canvas };
      P.canvas = 0;
      for (const el of els) {
        const cs = getComputedStyle(el);
        s[el.id] = (parseFloat(cs.opacity) || 0) * alphaOf(cs.backgroundColor);
      }
      P.samples.push(s);
      requestAnimationFrame(tick);
    })();
  });
}

/** Stops the probe; returns its per-frame samples ({ t, canvas, warpFlash, abilityTintOverlay }). */
export function stopFlashProbe(page) {
  return page.evaluate(() => { window.__flash.on = false; return window.__flash.samples; });
}

/**
 * Pure: per-frame samples → flashes. Each layer is tracked on its own, so a long tint never hides
 * a flash on another layer. A flash is a layer rising to `min` and falling back within 1 s (a tint
 * that stays up is a tint, not a flash; one still lit when sampling ends counts if it rose in the
 * last second). Layers rising within 100 ms of each other are one flash, the way a player sees
 * them. Returns { flashes, perSecond: the most in any 1 s window (wall clock), peak per layer }.
 */
export function flashRises(samples, min = FLASH_MIN) {
  const peak = Object.fromEntries(FLASH_LAYERS.map((k) => [k, Math.max(0, ...samples.map((s) => s[k] || 0))]));
  const end = samples.length ? samples[samples.length - 1].t : 0;
  const starts = [];
  for (const k of FLASH_LAYERS) {
    let up = null;
    for (const s of samples) {
      const on = (s[k] || 0) >= min;
      if (on && up === null) up = s.t;
      else if (!on && up !== null) { if (s.t - up <= 1000) starts.push({ t: up, k }); up = null; }
    }
    if (up !== null && end - up <= 1000) starts.push({ t: up, k });
  }
  starts.sort((a, b) => a.t - b.t);
  const flashes = [];
  let last = null; // the flash the next rise may join: same moment, another layer
  for (const r of starts) {
    if (last && r.t - last.t <= 100 && !last.ks.includes(r.k)) { last.ks.push(r.k); continue; }
    last = { t: r.t, ks: [r.k] };
    flashes.push(r.t);
  }
  let perSecond = 0;
  for (let i = 0, j = 0; i < flashes.length; i++) {
    while (flashes[i] - flashes[j] >= 1000) j++;
    perSecond = Math.max(perSecond, i - j + 1);
  }
  return { flashes: flashes.length, perSecond, peak };
}

/**
 * An Endless run ended by a hazard: the results dialog is up and the red death card (#hzCause) names
 * `cause` (a RegExp) with a tip. The cause is said once (0356): the badge says the mode, and the
 * cause appears exactly once in the whole dialog. Shared so a change to what the results card says
 * edits this rule, not every hazard spec (hazards.spec.js).
 */
export async function expectDeathCard(page, cause) {
  await expect(page.locator('#gameOverModal')).toBeVisible();
  await expect(page.locator('#hzCause')).toHaveText(cause);
  await expect(page.locator('#hzCause')).toHaveText(/TIP:/);
  await expect(page.locator('#endModalBadge')).toHaveText('ENDLESS RUN OVER');
  // Count over the two places that name the run's end (goal labels elsewhere in the dialog may
  // legitimately mention a hazard, e.g. "JUMP 3 BROKEN BRIDGES").
  const said = `${await page.locator('#endModalBadge').innerText()}\n${await page.locator('#hzCause').innerText()}`;
  expect(said.match(new RegExp(cause.source, 'g'))).toHaveLength(1);
}
