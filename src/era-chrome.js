// The phone's browser bar takes the colour of the era you warped into (ticket 0327): Chrome on
// Android and Safari 15+ paint the address bar / status area from <meta name="theme-color">,
// read live. In a race it is the era's horizon glow from ERA_PALETTES (no second table); on the
// title, the results and anything else it is the page's own #05050d. One attribute write per
// change, never per frame; held through the warp flash so the bar changes after it, with no
// animation (a single colour step, so reduced motion and the flash budget need nothing more).
// Pure (tests/unit/era-chrome.test.js); the glue is src/era-chrome-run.js, merged into the
// restart-race chunk that the lazy race-late chunk fetches. Never part of main.

export const DEFAULT_THEME = '#05050d'; // index.html's static value
const RACING = new Set(['GRID', 'PLAYING', 'PAUSED', 'CONTINUE']);

/** The theme colour for this state, or null to hold the current one (the warp flash). Pure. */
export function eraThemeColor(G, eras, palettes) {
  if (!G || !RACING.has(G.status)) return DEFAULT_THEME;
  if (G.warpFxTimer > 0) return null;
  const era = eras && eras[G.eraIndex];
  const pal = era && palettes && palettes[era.id];
  return (pal && pal.horizon) || DEFAULT_THEME;
}

/** `frame(G)` once a frame from race-late: sets the meta's content only when the colour changes. */
export function createEraChrome(meta, eras, palettes) {
  let last = meta ? meta.getAttribute('content') : null;
  return {
    frame(G) {
      if (!meta) return;
      const c = eraThemeColor(G, eras, palettes);
      if (c === null || c === last) return;
      meta.setAttribute('content', (last = c));
    },
  };
}

