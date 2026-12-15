// Ticket 0355: the film's fuel vocabulary (plutonium, 1.88 gigawatts) never reaches the
// player. The game's own word is FLUX: the core pickup is a FLUX CORE. Internal ids
// (`PLUTONIUM` item type, `flux: 'plutonium'` payout key) are not shown and stay, so saves
// and run payloads are untouched (AGENTS.md invariants 3.6, 3.7).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UPGRADE_DEFS, ROSTER, CAR_POOL } from '../../src/data.js';
import { CAUSES, causeOf } from '../../src/hazards.js';
import { PICKUPS } from '../../src/pickups.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BANNED = /plutonium|1\.88\s?GW/i;
// A bare identifier literal ('PLUTONIUM', 'plutonium') is an internal id, never shown.
const ID = /^\w+$/;

/** Visible text of an HTML page: no comments, scripts or styles, tags dropped. */
const htmlText = (s) => s
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/<[^>]+>/g, ' ');

/** String and template literals of a JS file, with line comments and block comments removed. */
function literals(src) {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !/^\s*\/\//.test(l))
    .map((l) => l.replace(/(^|[^:'"`\\])\/\/[^'"`]*$/, '$1')).join('\n');
  const out = [];
  for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

const jsFiles = () => readdirSync(join(ROOT, 'src'), { recursive: true })
  .filter((f) => f.endsWith('.js'))
  .map((f) => join('src', f).split('\\').join('/'));

describe('fuel vocabulary is FLUX, not the film\'s (0355)', () => {
  it('index.html, pad.html and the guide show no plutonium or 1.88 GW', () => {
    for (const file of ['index.html', 'pad.html', 'guide/index.html']) {
      const text = htmlText(readFileSync(join(ROOT, file), 'utf8'));
      expect(text.match(BANNED), file).toBeNull();
    }
  });

  it('no string a player can read in src/ says plutonium or 1.88 GW', () => {
    const hits = [];
    for (const file of jsFiles()) {
      for (const s of literals(readFileSync(join(ROOT, file), 'utf8'))) {
        if (BANNED.test(s) && !ID.test(s)) hits.push(`${file}: ${JSON.stringify(s)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('perks, car titles, upgrades and death causes use invented words', () => {
    const tables = [UPGRADE_DEFS, ROSTER, CAR_POOL, Object.values(CAUSES)];
    for (const row of tables.flat()) {
      for (const [k, v] of Object.entries(row)) if (typeof v === 'string') expect(v, k).not.toMatch(BANNED);
    }
    expect(causeOf('FUEL').cause).toBe('RAN OUT OF FLUX');
  });

  it('keeps the internal ids that saves and run payloads use', () => {
    expect(PICKUPS.PLUTONIUM.flux).toBe('plutonium');
    expect(PICKUPS.PLUTONIUM.pts).toBe(500);
  });
});
