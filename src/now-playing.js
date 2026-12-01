// "♪ NOW PLAYING" on the pause sheet (0318): the invented name of the era score you were racing
// to, one muted line under THE GARAGE while a race is paused. Nothing in the race HUD, nothing on
// the grid or after the line, nothing with the sound or the music off. The titles live on ERAS
// (src/data.js, ~0.1 kB in main); this glue merges into the restart-race chunk (it imports this
// statically), so race-step and race-late carry nothing for it. No audio change.

/** The title to show, or '' to hide the line. Pure (tests/unit/now-playing.test.js).
 *  @param G GameState  @param sound SoundEngine ({ muted, volume, musicMix })  @param eras ERAS */
export function nowPlaying(G, sound, eras) {
  if (!G || G.status !== 'PAUSED' || G.mode === 'LIVE' || G.racePhase !== 'RACING') return '';
  if (!sound || sound.muted || !(sound.volume > 0) || !(sound.musicMix > 0)) return '';
  const era = eras && eras[G.eraIndex];
  return (era && era.trackTitle) || '';
}

/** Keep #nowPlaying in step with the sheet opening, with every mute change (main's syncAudioUI
 *  rewrites #btnAudioToggle's icon on each one) and with Settings closing (its MUSIC slider). */
export function initNowPlaying(G, sound, eras) {
  const line = document.getElementById('nowPlaying');
  const sheet = document.getElementById('garageModal');
  if (!line || !sheet) return;
  const sync = () => {
    const t = sheet.classList.contains('hidden') ? '' : nowPlaying(G, sound, eras);
    if (t) line.textContent = `♪ ${t}`;
    line.classList.toggle('hidden', !t);
  };
  new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  const settings = document.getElementById('settingsModal');
  if (settings) new MutationObserver(sync).observe(settings, { attributes: true, attributeFilter: ['class'] });
  const icon = document.getElementById('btnAudioToggle');
  if (icon) new MutationObserver(sync).observe(icon, { childList: true, characterData: true, subtree: true });
  sync();
}
