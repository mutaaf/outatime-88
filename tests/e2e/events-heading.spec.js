// EVENTS track heading (ticket 0330): on phones the "SELECT WORLD TOUR TRACK" heading and the
// difficulty note sit on their own lines, each one line tall (they used to share a row and wrap
// into two crushed columns); from `sm` up they share one tidy row again. Plain words, 10 px floor.
import { test, expect } from '@playwright/test';
import { APP, watchPage } from './helpers.js';

const KEY = 'outatime_cruisn_88_save_v2';

async function measure(page, vp) {
  const problems = watchPage(page);
  await page.setViewportSize(vp);
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ onboarded: true })), KEY);
  await page.goto(APP);
  await page.locator('#btnOpenEvents').click();
  await expect(page.locator('#startModal')).toBeVisible();
  await expect(page.locator('#levelSelectGrid button').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Measure in the real face: a narrower fallback font would hide a wrap.
  expect(await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Orbitron') && f.status === 'loaded'))).toBeTruthy();
  const m = await page.evaluate(() => {
    const one = (id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      // Line boxes of the text itself: one rect per rendered line.
      const range = document.createRange(); range.selectNodeContents(el);
      const tops = new Set([...range.getClientRects()].map((b) => Math.round(b.top)));
      return { text: el.textContent.trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right, lines: tops.size, size: parseFloat(cs.fontSize), color: cs.color };
    };
    const row = document.getElementById('trackHeading').parentElement.getBoundingClientRect();
    return { head: one('trackHeading'), note: one('trackNote'), row: { left: row.left, right: row.right } };
  });
  return { m, problems };
}

for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 640 }]) {
  test(`EVENTS track heading and note get a line each at ${vp.width}x${vp.height}`, async ({ page }) => {
    const { m, problems } = await measure(page, vp);
    expect(m.head.lines, `heading "${m.head.text}" is one line`).toBe(1);
    expect(m.note.lines, `note "${m.note.text}" is one line`).toBe(1);
    expect(m.note.top, 'note sits below the heading, not beside it').toBeGreaterThanOrEqual(m.head.bottom - 0.5);
    expect(Math.abs(m.note.left - m.head.left), 'both left-aligned').toBeLessThanOrEqual(1);
    for (const s of [m.head, m.note]) {
      expect(s.size).toBeGreaterThanOrEqual(10);
      expect(s.right, `${s.text} inside the row`).toBeLessThanOrEqual(m.row.right + 0.5);
    }
    expect(m.note.text).toBe('TRACKS GET HARDER EACH WAVE');
    expect(problems).toEqual([]);
  });
}

test('EVENTS track heading and note share one row at 1280x720', async ({ page }) => {
  const { m, problems } = await measure(page, { width: 1280, height: 720 });
  expect(m.head.lines).toBe(1);
  expect(m.note.lines).toBe(1);
  expect(Math.abs(m.head.top - m.note.top), 'same row').toBeLessThanOrEqual(4);
  expect(m.note.left).toBeGreaterThan(m.head.right);
  expect(problems).toEqual([]);
});
