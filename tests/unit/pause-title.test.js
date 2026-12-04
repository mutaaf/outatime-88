// Ticket 0329: the pause sheet is headed PAUSED over a paused race, THE GARAGE anywhere else.
import { describe, it, expect } from 'vitest';
import { sheetTitle } from '../../src/pause-title.js';

describe('sheetTitle', () => {
  it('reads PAUSED over a paused solo race', () => {
    expect(sheetTitle({ status: 'PAUSED', mode: 'ARCADE' }, true)).toEqual({ text: 'PAUSED', label: 'Paused' });
    expect(sheetTitle({ status: 'PAUSED', mode: 'ENDLESS' }, true).text).toBe('PAUSED');
  });
  it('reads THE GARAGE from the title, the results and a live race', () => {
    for (const status of ['TITLE', 'GAMEOVER', 'PLAYING']) {
      expect(sheetTitle({ status, mode: 'ARCADE' }, true)).toEqual({ text: 'THE GARAGE', label: 'Garage' });
    }
    expect(sheetTitle({ status: 'PAUSED', mode: 'LIVE' }, true).text).toBe('THE GARAGE');
  });
  it('restores THE GARAGE once the sheet is closed', () => {
    expect(sheetTitle({ status: 'PAUSED', mode: 'ARCADE' }, false).text).toBe('THE GARAGE');
    expect(sheetTitle(null, true).text).toBe('THE GARAGE');
  });
});
