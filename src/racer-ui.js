// Who's playing (ticket 0090): boots the zero-login identity, keeps this device's save in
// step with the racer, captures friends from links, and opens the RACER panel — whose code
// (and the QR encoder) loads only when it's first opened, so the title stays light. This module
// is itself a lazy chunk (0285): main import()s it right after boot and owns the opener click.

import { initIdentity, profile, onIdentity, setProfile, addFriends, PUB_RE } from './identity.js';
import { mergeServerBests } from './progress.js';
import { startSaveSync } from './save-sync.js';
import { GameState } from './state.js';

let deps = null; // { SaveStore, freshSaveData, levels, reload, onChange, note (main's menuNote, 0349) }
let panel = null;
// A failed download is forgotten, so the next tap fetches it again; that tap's note says so (0349).
const loadPanel = () => (panel ||= import('./racer-panel.js').catch((e) => { panel = null; throw e; }));

export async function openRacer(opts) {
  let m;
  try { m = await loadPanel(); } catch { deps?.note?.('RACER'); return; }
  deps?.note?.();
  m.openPanel(deps, opts);
}

export async function closeRacer() {
  if (panel) (await panel).closeRacer();
}

/**
 * Boot: restore/issue the racer, sync initials and bests with this device's save, and handle a
 * ?link=CODE deep link. Never blocks the game; resolves when done.
 */
export async function initRacer(options) {
  deps = { reload: () => location.reload(), ...options };
  // Another tab's save folds into this one instead of being overwritten by it (0314).
  startSaveSync(deps.SaveStore, GameState, { onFold: () => deps.onChange?.(profile()) });
  const params = new URLSearchParams(location.search);
  const code = params.get('link');
  if (code) {
    params.delete('link');
    const q = params.toString();
    history.replaceState(null, '', `${location.pathname}${q ? `?${q}` : ''}${location.hash}`);
  }
  onIdentity(() => { if (panel) panel.then((m) => m.renderPanel()); deps.onChange?.(profile()); });
  const s = await initIdentity();
  const save = deps.SaveStore.data;
  if (s?.profile) {
    if (s.profile.initials && !save.initials) save.initials = s.profile.initials;
    if (mergeServerBests(save, s.bests, deps.levels) || s.profile.initials) deps.SaveStore.save();
    // Initials chosen before identity existed (or offline) reach the profile now.
    const push = {};
    if (save.initials && !s.profile.initials) push.initials = save.initials;
    if (save.livery && s.profile.car !== save.livery) push.car = save.livery;
    if (Object.keys(push).length) setProfile(push);
  }
  // Any link that carries `from=<public id>` (a challenge, a room invite) makes that racer a
  // friend, so they show up on your FRIENDS board (ticket 0091). The param stays for its owner.
  const from = params.get('from');
  if (s && from && PUB_RE.test(from)) addFriends([from]);
  deps.onChange?.(profile());
  if (code) openRacer({ code });
  return s;
}
