// Ticket 0324: a full-height `100vh` is the browser's *large* viewport on phones (toolbars
// retracted), so with the toolbar showing anything sized by it runs below the fold. Every
// `100vh` in our CSS must be a fallback directly followed by the same property in `100dvh`.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const cssFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []);

const jsFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? jsFiles(join(dir, e.name)) : e.name.endsWith('.js') ? [join(dir, e.name)] : []);
const HTML = ['index.html', 'pad.html', 'guide/index.html'];

/** Declarations using `100vh` that are not followed by the same property using `100dvh`. */
function bareFullVh(css) {
  const decls = css.replace(/\/\*[\s\S]*?\*\//g, '').split(/[;{}]/).map((d) => d.trim()).filter((d) => d.includes(':'));
  const bad = [];
  decls.forEach((d, i) => {
    if (!/(^|[\s(,:])100vh\b/.test(d)) return;
    const prop = d.slice(0, d.indexOf(':')).trim();
    const next = decls[i + 1] || '';
    const ok = next.slice(0, next.indexOf(':')).trim() === prop && /\b100dvh\b/.test(next)
      && next.replace(/100dvh/g, '100vh') === d;
    if (!ok) bad.push(d);
  });
  return bad;
}

describe('full-height sizes follow the visible viewport (0324)', () => {
  it('the scanner tells a fallback pair from a bare 100vh', () => {
    expect(bareFullVh('.a { max-height: calc(100vh - 110px); }')).toEqual(['max-height: calc(100vh - 110px)']);
    expect(bareFullVh('.a { max-height: calc(100vh - 110px); max-height: calc(100dvh - 110px); }')).toEqual([]);
    expect(bareFullVh('.a { height: 100vh; max-height: 100dvh; }')).toEqual(['height: 100vh']);
    expect(bareFullVh('.a { height: 100dvh; } .b { height: 58vh; }')).toEqual([]);
    expect(bareFullVh('.a { transform: translateY(-100vh); }')).toEqual([]);
  });

  it('no stylesheet in src has a 100vh without its dvh twin right after it', () => {
    const found = cssFiles('src').flatMap((f) => bareFullVh(readFileSync(f, 'utf8')).map((d) => `${f}: ${d}`));
    // Inline CSS in the three pages: <style> blocks and style="" attributes.
    for (const f of HTML) {
      const html = readFileSync(f, 'utf8');
      const inline = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g), ...html.matchAll(/style="([^"]*)"/g)].map((m) => `x{${m[1]}}`);
      found.push(...inline.flatMap((css) => bareFullVh(css).map((d) => `${f}: ${d}`)));
    }
    expect(found).toEqual([]);
  });

  it('no Tailwind screen-height class or 100vh string in markup or scripts', () => {
    // Tailwind's h-screen / min-h-screen / max-h-screen and h-[100vh] compile to a bare 100vh.
    const files = [...HTML, ...jsFiles('src')];
    const bad = files.filter((f) => /\b(min-|max-)?h-screen\b|\[100vh\]|['"`]100vh/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });

  it('the landscape share card image is capped by the visible viewport', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/max-height: calc\(100vh - 110px\);\s*max-height: calc\(100dvh - 110px\)/);
  });
});
