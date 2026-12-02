// Ticket 0322: the text fields a phone keyboard types into say what they are, so iOS
// doesn't autocorrect three arcade letters and the return key names its action.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');

function attrsOf(id) {
  const m = html.match(new RegExp(`<(?:input|textarea)\\b[^>]*\\bid="${id}"[^>]*>`));
  expect(m, `#${id} in index.html`).toBeTruthy();
  const attrs = {};
  for (const [, k, v] of m[0].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[k] = v;
  return attrs;
}

describe('keyboard hints on text fields (0322)', () => {
  it('#initialsInput turns off autocorrect and autocomplete and sends on return', () => {
    expect(attrsOf('initialsInput')).toMatchObject({
      autocorrect: 'off', autocomplete: 'off', enterkeyhint: 'send',
      autocapitalize: 'characters', spellcheck: 'false',
    });
  });

  it('#saveCodeIn turns off autocorrect and says done on return', () => {
    expect(attrsOf('saveCodeIn')).toMatchObject({
      autocorrect: 'off', autocomplete: 'off', enterkeyhint: 'done',
      autocapitalize: 'off', spellcheck: 'false',
    });
  });
});
