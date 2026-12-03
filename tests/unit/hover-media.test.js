// Ticket 0323: every `:hover` rule in our CSS sits inside `@media (hover: hover)`, so a tap on a
// phone (which leaves `:hover` stuck on the last tapped element) never leaves a control lit.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import tailwind from '../../tailwind.config.js';

const cssFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []);

/** Selectors with `:hover` that are not nested inside a `@media (hover: hover)` block. */
function bareHovers(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const stack = []; // one entry per open brace: is this block (or a parent) a hover media block?
  const bad = [];
  let head = '';
  for (const ch of src) {
    if (ch === '{') {
      const h = head.trim();
      const guarded = (stack.length && stack[stack.length - 1]) || /^@media[^{]*\(\s*hover\s*:\s*hover\s*\)/.test(h);
      if (!guarded && !h.startsWith('@') && h.includes(':hover')) bad.push(h);
      stack.push(guarded);
      head = '';
    } else if (ch === '}') { stack.pop(); head = ''; } else if (ch === ';') head = '';
    else head += ch;
  }
  return bad;
}

describe('hover rules only apply on devices that can hover (0323)', () => {
  it('the scanner tells guarded from bare hover rules', () => {
    expect(bareHovers('.a:hover { color: red; } .b:focus-visible { x: y; }')).toEqual(['.a:hover']);
    expect(bareHovers('@media (hover: hover) { .a:hover { color: red; } }')).toEqual([]);
    expect(bareHovers('@media (max-width: 5px) { .a:hover > span { c: d; } }')).toEqual(['.a:hover > span']);
  });

  it('no stylesheet in src has a bare :hover', () => {
    const files = cssFiles('src');
    expect(files.length).toBeGreaterThan(3);
    const found = files.flatMap((f) => bareHovers(readFileSync(f, 'utf8')).map((s) => `${f}: ${s}`));
    expect(found).toEqual([]);
  });

  it('Tailwind hover: utilities are hover-device only too', () => {
    expect(tailwind.future?.hoverOnlyWhenSupported).toBe(true);
  });
});
