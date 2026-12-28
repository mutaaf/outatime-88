// Slim start lights (ticket 0386): through the whole countdown and GO the lights card is a strip at
// most 14% of the screen's height and 60% of its width, its bottom above the road's horizon (46% of
// the height, src/render/road.js), never over the player's car (GameState.carBox),
// with lamps, count and the whole rocket-start prompt visible and readable (≥ 4.5:1 even over a
// white sky), so the grid, the rivals and your car stay in view while you study the line-up.
// At 320 px wide (iPhone SE, the 0281 card between the pad columns) only the prompt is checked: whole.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

/** Every frame from the first red light until the card goes (or 1.2 s after GO): the card, its parts and the car's box. */
function sampleCountdown(page) {
  return page.evaluate(() => new Promise((done) => {
    const rect = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const out = [];
    const t0 = performance.now();
    const tick = () => {
      try {
        const gs = window.__OT.GameState;
        const el = document.getElementById('rcLights');
        const racing = gs.racePhase !== 'START';
        if ((racing && (el.classList.contains('hidden') || gs.raceTime > 1.2)) || performance.now() - t0 > 20_000) { done(out); return; }
        if (!el.classList.contains('hidden') && Number(getComputedStyle(el).opacity) > 0.05) {
          const hint = document.getElementById('rcHint');
          const c = gs.carBox;
          out.push({
            state: el.dataset.state,
            card: rect(el),
            count: rect(document.getElementById('rcCount')),
            bulbs: [...el.querySelectorAll('.rc-bulbs i')].map(rect),
            hint: rect(hint),
            hintText: hint.textContent,
            hintFull: hint.scrollWidth <= hint.clientWidth + 1 && hint.scrollHeight <= hint.clientHeight + 1,
            hintColor: getComputedStyle(hint).color,
            cardBg: getComputedStyle(el).backgroundColor,
            car: { l: c.x0, t: c.y0, r: c.x1, b: c.y1 },
            vw: innerWidth,
            vh: innerHeight,
          });
        }
        requestAnimationFrame(tick);
      } catch (e) { done([{ error: String(e) }]); }
    };
    requestAnimationFrame(tick);
  }));
}

const overlaps = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
const inside = (a, b) => a.l >= b.l - 0.5 && a.r <= b.r + 0.5 && a.t >= b.t - 0.5 && a.b <= b.b + 0.5;
const rgba = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
const lum = ({ r, g, b }) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
function contrastOverWhite(text, plate) {
  const t = rgba(text), p = rgba(plate);
  const bg = { r: p.r * p.a + 255 * (1 - p.a), g: p.g * p.a + 255 * (1 - p.a), b: p.b * p.a + 255 * (1 - p.a) };
  const [a, b] = [lum(t), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

for (const [w, h, phone, slim] of [[1280, 720, false, true], [1920, 1080, false, true], [390, 844, true, true], [320, 568, true, false]]) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });

    test('the lights are a slim strip clear of the car, the prompt whole and readable', async ({ page }) => {
      const problems = watchPage(page);
      await page.goto(`${APP}?debug&intro`);
      await page.evaluate(() => window.__OT.ready());
      await page.evaluate(() => window.__OT.startRace({ mode: 'ARCADE' }));
      await page.locator('#rcSkip').click(); // a mouse: the keyboard prompt, the longest a phone can show
      await expect(page.locator('#rcLights')).toHaveAttribute('data-state', '3', { timeout: 10_000 });
      const frames = await sampleCountdown(page);
      expect(frames[0]?.error).toBeUndefined();
      expect(frames.some((f) => f.state === '3')).toBe(true);
      expect(frames.some((f) => f.state === '1')).toBe(true);
      expect(frames.some((f) => f.state === 'go')).toBe(true);
      for (const f of frames) {
        const at = `${f.state} ${JSON.stringify(f.card)}`;
        if (slim) {
          expect((f.card.b - f.card.t) / f.vh, at).toBeLessThanOrEqual(0.14);
          expect((f.card.r - f.card.l) / f.vw, at).toBeLessThanOrEqual(0.6);
          expect(f.card.b, `${at} below the horizon`).toBeLessThanOrEqual(0.46 * f.vh);
        }
        // the car was drawn (a real box on screen), so the overlap check means something
        expect(f.car.r - f.car.l, JSON.stringify(f.car)).toBeGreaterThan(20);
        expect(f.car.b - f.car.t, JSON.stringify(f.car)).toBeGreaterThan(10);
        expect(f.car.t, JSON.stringify(f.car)).toBeGreaterThanOrEqual(0);
        expect(overlaps(f.card, f.car), `${at} over the car ${JSON.stringify(f.car)}`).toBe(false);
        expect(f.bulbs).toHaveLength(3);
        for (const b of f.bulbs) expect(inside(b, f.card), at).toBe(true);
        expect(inside(f.count, f.card), at).toBe(true);
        expect(inside(f.hint, f.card), at).toBe(true);
        expect(f.hintText).toMatch(/^PRESS SPACE .*ROCKET START$/); // set at 3, kept through GO
        expect(f.hintFull, `${at} prompt clipped`).toBe(true);
        expect(contrastOverWhite(f.hintColor, f.cardBg)).toBeGreaterThanOrEqual(4.5);
      }
      expect(problems).toEqual([]);
    });
  });
}
