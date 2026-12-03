// Glue for the era-coloured browser bar (0327), merged into the restart-race chunk that race-late
// already fetches (race-late has no room for another import()), so main and the race step carry
// nothing for it. Rules live in src/era-chrome.js.
import { RACE_DEPS } from './main.js';
import { ERA_PALETTES } from './era-palettes.js';
import { createEraChrome } from './era-chrome.js';

let bar = null;
/** Once a frame from race-late: the page's one theme-color meta follows the era (change-only). */
export function eraFrame(G) {
  if (!bar) bar = createEraChrome(document.querySelector('meta[name="theme-color"]'), RACE_DEPS.ERAS, ERA_PALETTES);
  bar.frame(G);
}
