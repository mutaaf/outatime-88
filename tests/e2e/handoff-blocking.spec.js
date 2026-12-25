// Ticket 0382: no script task in the title-to-race handoff blocks input for over 200 ms.
// Pressing PLAY is when the race step, race-flow, ceremony and backdrop chunks are fetched, parsed
// and run at once; a long task there delays the player's first key or touch (the browser queues
// input behind it; INP guidance: over ~200 ms feels broken). Long Animation Frames (Chromium)
// report `scripts[].duration`: script time, not frame gaps. It is NOT GPU-independent here: the 2D
// canvas is rasterised in software, so drawImage counts as script time and grows with CPU load,
// which is why the gate is @perf (runs alone; docs/PERF.md).
// Two gates, both under 200 ms: the longest single script (one task: the PLAY click handler, one rAF
// callback, one chunk's evaluation; what input waits on) and the ticket's per-entry figure, a long
// frame's summed scripts (the click handler and the next rAF often share one frame).
import { test, expect } from '@playwright/test';
import { APP, watchPage, nextFrames } from './helpers.js';

const LIMIT_MS = 200;
const VIEWS = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'phone', width: 390, height: 844 },
];

/** Records every long-animation-frame entry from page load (buffered) with its script total. */
function installLoafProbe(page) {
  return page.addInitScript(() => {
    const ok = typeof PerformanceObserver !== 'undefined'
      && (PerformanceObserver.supportedEntryTypes || []).includes('long-animation-frame');
    const probe = { ok, entries: [] };
    window.__loaf = probe;
    if (!ok) return;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        let sum = 0, task = 0, worst = '';
        for (const s of e.scripts || []) {
          sum += s.duration;
          if (s.duration > task) { task = s.duration; worst = `${s.invoker || '?'} @ ${(s.sourceURL || '?').split('/').pop()}`; }
        }
        probe.entries.push({ end: e.startTime + e.duration, sum, task, worst });
      }
    }).observe({ type: 'long-animation-frame', buffered: true });
  });
}

// Positive control (not @perf, so the flake guard runs it): a deliberate 120 ms task must show up
// as one long script, or the gate below could pass because the probe sees nothing.
test('the long-animation-frame probe catches a deliberate 120 ms script task', async ({ page }) => {
  const problems = watchPage(page);
  await installLoafProbe(page);
  await page.goto(`${APP}?debug`);
  test.skip(!(await page.evaluate(() => window.__loaf.ok)), 'PerformanceObserver has no long-animation-frame entry type in this browser');
  await page.waitForFunction(() => window.__otBooted && window.__OT && window.__OT.GameState.status === 'TITLE');
  const from = await page.evaluate(() => performance.now());
  await page.evaluate(() => requestAnimationFrame(function busy120() { const t = performance.now(); while (performance.now() - t < 120); }));
  await page.waitForFunction((t) => window.__loaf.entries.some((e) => e.end >= t && e.task >= 110), from, { timeout: 10_000 });
  expect(problems).toEqual([]);
});

for (const v of VIEWS) {
  test(`PLAY to the grid never runs a script task over ${LIMIT_MS} ms (${v.name} ${v.width}x${v.height})`, { tag: '@perf' }, async ({ page }, info) => {
    await page.setViewportSize({ width: v.width, height: v.height });
    const problems = watchPage(page);
    await installLoafProbe(page);
    await page.goto(`${APP}?debug`);
    const supported = await page.evaluate(() => window.__loaf.ok);
    test.skip(!supported, 'PerformanceObserver has no long-animation-frame entry type in this browser');

    await page.waitForFunction(() => window.__otBooted && window.__OT && window.__OT.GameState.status === 'TITLE');
    await expect(page.locator('#btnStartRace')).toBeVisible();
    // Let the boot's own lazy chunks (ceremony, results, music…) land so the window below is the handoff.
    await page.waitForFunction(() => window.__OT.ready && window.__OT.ready());
    await nextFrames(page, 5);

    const clickAt = await page.evaluate(() => performance.now());
    await page.locator('#btnStartRace').click();
    // Through the lights to GO, with the street-tuner chunk (fetched by the PLAY click) in: its first
    // racing frames (voices, then the tunnel room) fall inside the window.
    await page.waitForFunction(() => window.__OT.GameState.status === 'PLAYING' && window.__OT.audio().tuner, null, { timeout: 20_000 });
    // LoAF entries are delivered after their frame ends: a few more frames flush the last ones.
    await nextFrames(page, 10);

    const { entries } = await page.evaluate(() => window.__loaf);
    const boot = entries.filter((e) => e.end < clickAt);
    const handoff = entries.filter((e) => e.end >= clickAt);
    const max = (list, k) => list.reduce((m, e) => (e[k] > m[k] ? e : m), { sum: 0, task: 0, worst: 'none' });
    const worst = max(handoff, 'task');
    const frame = max(handoff, 'sum');
    const note = `handoff: longest task ${worst.task.toFixed(1)} ms (${worst.worst}), longest frame's scripts ${frame.sum.toFixed(1)} ms, `
      + `${handoff.length} long frames; boot: longest task ${max(boot, 'task').task.toFixed(1)} ms`;
    // The numbers this run measured, in the report, so the next run knows the real headroom.
    info.annotations.push({ type: 'loaf', description: note });
    console.log(`[0382] ${v.name}: ${note}`);

    expect(worst.task, `longest script task after PLAY: ${worst.worst}`).toBeLessThan(LIMIT_MS);
    expect(frame.sum, `longest frame's summed scripts after PLAY (worst task: ${frame.worst})`).toBeLessThan(LIMIT_MS);
    expect(problems).toEqual([]);
  });
}
