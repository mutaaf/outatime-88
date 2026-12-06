// Home flow (ticket 0185), a lazy chunk fetched right after boot:
//   · the home screen sells the game: ranked hooks (src/home-hooks.js), or a 3-beat pitch on a
//     first visit, over the attract road, where an AI driver now weaves through the traffic;
//   · every end state comes home: results get PLAY AGAIN + HOME, go home by themselves after
//     20 s untouched, and Escape / browser Back / gamepad B go home too; pause has QUIT TO HOME;
//   · browser history: a race is one history entry, so Back never leaves the game mid-race and
//     never re-launches one.
// main.js owns the state change itself (showTitle); this module only decides when and draws.
import './home.css';
import { HOME_IDLE_MS, PITCH, homeHooks, isFirstVisit, noteNewsSeen } from './home-hooks.js';
import { ROSTER, ROAD_CFG } from './data.js';
import { frameTitle } from './title-frame.js';
import { InputState, setLastInput, readPads } from './input.js';
import { scopeFocus, menuOpen, inTopMenu, tabNavigating, topMenu, tabbables, nextTab, visible } from './focus-scope.js';
import { createNav, resetNav, readNav, padMenuStep } from './pad-nav.js';

/**
 * h: { state (GameState), save (SaveStore), goHome(), play(), daily(), garage(carId), ranks(),
 *      tv(), pause(), leaveLive(), bigScreen, touchActive(), road (LiveTraffic) }
 */
export function createHome(h) {
  const $ = (id) => document.getElementById(id);
  const shown = (id) => { const el = $(id); return !!el && !el.classList.contains('hidden'); };
  const S = h.state;
  const reduced = () => !!S.reducedMotion;
  const names = Object.fromEntries(ROSTER.map((c) => [c.id, c.car.replace(/^'\d+\s+/, '')]));

  // ---------- home screen: hooks or the pitch ----------
  const rail = $('homeHooks');
  const title = $('titleScreen');
  let newsCounted = false;
  const onTv = /[?&](screen=tv|tv)(&|=|$)/.test(location.search); // already on the TV: no "play on a TV" card

  function renderTitle() {
    if (!rail) return;
    const save = h.save.data;
    const first = isFirstVisit(save);
    title.classList.add('has-hooks');
    title.classList.toggle('is-first', first);
    rail.classList.toggle('is-pitch', first);
    rail.textContent = '';
    if (first) {
      const pitch = document.createElement('ol');
      pitch.className = 'home-pitch';
      pitch.setAttribute('aria-label', 'OUTATIME 88 in three beats');
      PITCH.forEach((t, i) => {
        const li = document.createElement('li');
        li.textContent = t;
        li.style.setProperty('--i', i);
        pitch.append(li);
      });
      rail.append(pitch);
      return;
    }
    const rival = ($('titleRival') && $('titleRival').textContent.trim()) || '';
    const hooks = homeHooks(save, { now: Date.now(), names, rival, bigScreen: h.bigScreen && !onTv });
    hooks.forEach((k, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `home-hook hook-${k.id}${k.isNew ? ' is-new' : ''}`;
      b.dataset.hook = k.id;
      b.style.setProperty('--i', i);
      const icon = document.createElement('span');
      icon.className = 'hook-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = k.icon;
      const text = document.createElement('span');
      text.className = 'hook-text';
      const t = document.createElement('b');
      t.textContent = k.title;
      const l = document.createElement('small');
      l.textContent = k.line;
      text.append(t, l);
      b.append(icon, text);
      if (k.progress != null) {
        const bar = document.createElement('i');
        bar.className = 'hook-bar';
        bar.style.setProperty('--p', Math.max(0.03, Math.min(1, k.progress)).toFixed(3));
        b.append(bar);
      }
      b.setAttribute('aria-label', `${k.title}. ${k.line}`);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (k.isNew) { noteNewsSeen(save, k.id, true); h.save.save(); }
        act(k);
      });
      rail.append(b);
      if (k.isNew && !newsCounted) { noteNewsSeen(save, k.id); h.save.save(); newsCounted = true; }
    });
  }

  function act(k) {
    if (k.act === 'daily') h.daily();
    else if (k.act === 'garage') h.garage(k.car);
    else if (k.act === 'ranks') h.ranks();
    else if (k.act === 'tv') h.tv();
    else h.play();
  }

  // The rival line arrives later (identity, then the boards): redraw when it lands.
  const rivalEl = $('titleRival');
  if (rivalEl) new MutationObserver(() => { if (!title.classList.contains('hidden')) renderTitle(); }).observe(rivalEl, { childList: true, characterData: true, subtree: true });

  // ---------- the attract road: an AI driver ----------
  // Only on the home screen; every race start resets playerX/carYaw, so the sim never sees it.
  // The road's bodies cruise along, clear of the hero car (src/title-frame.js, ticket 0192).
  let t = 0, x = 0, vx = 0, lastPos = -1;
  function attract(dt) {
    if (S.status !== 'TITLE') { t = 0; lastPos = -1; return; }
    t += dt;
    if (h.road) {
      // Back from a race (attract doesn't run mid-race) the step is the whole race: count it as 0.
      const step = S.trackPos - lastPos;
      const dz = lastPos < 0 || step < 0 || step > 4000 ? 0 : step;
      lastPos = S.trackPos;
      frameTitle(h.road, S.trackPos + ROAD_CFG.playerZOffset, dz);
    }
    // A lazy weave across the lanes, two sine waves so it never looks like a metronome.
    const target = reduced() ? 0 : 0.42 * Math.sin(t * 0.55) + 0.16 * Math.sin(t * 1.37 + 1.1);
    const ax = (target - x) * 6 - vx * 3.2;
    vx += ax * dt;
    x += vx * dt;
    S.playerX = x;
    S.carYaw = Math.max(-0.25, Math.min(0.25, vx * 0.7));
  }

  // ---------- results: PLAY AGAIN / HOME, idle home, keys, pad ----------
  const modal = $('gameOverModal');
  const homeBtn = $('btnHomeFromEnd');
  let idleTimer = 0, idleAt = 0;
  const q = new URLSearchParams(location.search);
  const idleMs = (q.has('debug') && Number(q.get('homeIdle'))) || HOME_IDLE_MS; // e2e: ?debug&homeIdle=ms

  // Reading the board, sharing, or half-way through typing initials (an empty, auto-focused
  // initials box doesn't count) holds the results on screen.
  const typing = () => { const a = document.activeElement; return !!a && a.tagName === 'INPUT' && a.value !== ''; };
  const blocking = () => ['shareSheet', 'leaderboardModal', 'garageModal', 'settingsModal', 'startModal'].some(shown) || typing();

  function armIdle() {
    clearTimeout(idleTimer);
    if (!shown('gameOverModal')) { if (homeBtn) homeBtn.style.removeProperty('--idle'); return; }
    idleAt = Date.now();
    if (homeBtn) { homeBtn.classList.remove('is-idle'); void homeBtn.offsetWidth; homeBtn.style.setProperty('--idle', `${idleMs}ms`); homeBtn.classList.add('is-idle'); }
    idleTimer = setTimeout(idleHome, idleMs);
  }
  function idleHome() {
    if (!shown('gameOverModal') || S.status !== 'GAMEOVER') return;
    if (blocking()) { armIdle(); return; } // reading the board or typing initials: wait
    goHome();
  }
  function goHome() {
    clearTimeout(idleTimer);
    h.goHome();
    // The race's history entry is spent: step back over it so Back from home leaves cleanly.
    if (history.state && history.state.otRace) { skipPop = true; history.back(); }
  }
  if (homeBtn) homeBtn.addEventListener('click', goHome);
  if (modal) {
    new MutationObserver(() => { armIdle(); padPrev = null; }).observe(modal, { attributes: true, attributeFilter: ['class'] });
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) modal.addEventListener(ev, () => { if (Date.now() - idleAt > 400) armIdle(); }, { passive: true });
  }
  // The share sheet and boards open over the results: their activity counts as not idle.
  for (const id of ['shareSheet', 'leaderboardModal']) {
    const el = $(id);
    if (el) el.addEventListener('pointerdown', () => armIdle(), { passive: true });
  }

  // Pause menus: QUIT TO HOME (solo races only; a live race has its own LEAVE).
  document.addEventListener('click', (e) => {
    const q = e.target.closest && e.target.closest('[data-home]');
    if (!q) return;
    e.preventDefault();
    for (const id of ['garageModal', 'settingsModal']) { const el = $(id); if (el) el.classList.add('hidden'); }
    goHome();
  });
  const syncQuit = () => {
    const can = (S.status === 'PAUSED' || S.status === 'PLAYING') && S.mode !== 'LIVE';
    document.querySelectorAll('[data-home]').forEach((b) => b.classList.toggle('hidden', !can));
  };
  for (const id of ['garageModal', 'settingsModal']) {
    const el = $(id);
    if (el) new MutationObserver(syncQuit).observe(el, { attributes: true, attributeFilter: ['class'] });
  }
  syncQuit();

  // Escape on the results = home (it would open the garage); Enter = play again.
  window.addEventListener('keydown', (e) => {
    if (!shown('gameOverModal') || S.status !== 'GAMEOVER') return;
    const inInput = !!(e.target && e.target.tagName === 'INPUT');
    // A boost / Enter held across the line repeats onto the focused PLAY AGAIN, and Space (boost) never
    // presses the PLAY AGAIN the card focused itself (data-auto, src/results-ui.js, 0294).
    if (!inInput && (e.code === 'Space' || (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter')))
      && (e.repeat || (e.target && e.target.dataset && e.target.dataset.auto != null))) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (blocking()) return;
    // In the (auto-focused) initials box only Escape means home; Backspace and Enter edit/post.
    if (e.code === 'Escape' || (e.code === 'Backspace' && !inInput)) { e.preventDefault(); e.stopImmediatePropagation(); goHome(); }
    else if (inInput) return;
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !(e.target && e.target.closest && e.target.closest('button, a, input'))) {
      e.preventDefault(); e.stopImmediatePropagation(); clickIf('btnPlayAgain');
    }
  }, true);

  const clickIf = (id) => { const b = $(id); if (b && b.offsetParent) b.click(); };

  // Gamepad on menus: A / START = play (again), B = home. Only fresh presses count, so the gas
  // held across the finish line never skips the results.
  let padPrev = null;
  function pollPad(ts) {
    requestAnimationFrame(pollPad);
    if (padNav(ts)) { padPrev = null; return; }
    const onResults = shown('gameOverModal') && S.status === 'GAMEOVER';
    const onTitle = S.status === 'TITLE' && !title.classList.contains('hidden');
    if ((!onResults && !onTitle) || blocking() || !navigator.getGamepads) { padPrev = null; return; }
    const pads = readPads(); // never throws: a blocked API was an error every frame (0331)
    let a = false, b = false, y = false;
    for (const p of pads) {
      if (!p) continue;
      a = a || !!(p.buttons[0] && p.buttons[0].pressed) || !!(p.buttons[9] && p.buttons[9].pressed);
      b = b || !!(p.buttons[1] && p.buttons[1].pressed);
      y = y || !!(p.buttons[3] && p.buttons[3].pressed);
    }
    if (a || b || y) setLastInput('pad'); // the grid's prompts name the pad's buttons (0111)
    if (padPrev) {
      if (a && !padPrev.a) { if (onResults) clickIf('btnPlayAgain'); else h.play(); }
      else if (b && !padPrev.b && onResults) goHome();
      // NEW VERSION (0315) / SAVE DATA ON (0339): Y on the title presses the pill (only while it offers a tap).
      else if (y && !padPrev.y && onTitle && $('offlinePill') && /\bis-(update|optin)\b/.test($('offlinePill').className)) clickIf('offlinePill');
    }
    padPrev = { a, b, y };
  }

  // Gamepad in menus (0273): while a scoped menu is open and no race is driving, D-pad / stick
  // move focus like Tab, A presses the focused control and B is the menu's own close button.
  // While PAUSED, A belongs to the race-late pad pause (src/pad-pause.js): it presses a control
  // marked data-pad-focus (one the pad moved to), else it resumes as before (0271).
  const CLOSE = { settingsModal: 'btnSettingsDone', garageModal: 'btnCloseGarage', startModal: 'btnCloseEvents',
    leaderboardModal: 'btnCloseLeaderboard', shareSheet: 'btnShareClose', carRevealOverlay: 'btnRevealLater' };
  const nav = createNav();
  let navAt = 0, marked = null;
  const mark = (el) => {
    if (marked && marked !== el) marked.removeAttribute('data-pad-focus');
    marked = el;
    if (el) el.setAttribute('data-pad-focus', '');
  };
  // Panels that open over a menu without a scope (Settings → STEERING & BUTTONS, OPEN RACER): the pad
  // drives them instead; B is their close button. Not marked, so the pause's A never presses there.
  const OVER = ['tcPanel', 'racerModal'];
  const overPanel = () => { for (const id of OVER) { const d = $(id); if (d && visible(d)) return d; } return null; };
  /** One frame; true when a menu is open and the pad belongs to it. Allocation-free while racing.
   *  A live race's sheet opens over PLAYING, where the D-pad still steers: no menu there. */
  function padNav(ts) {
    const dt = Math.min(100, Math.max(0, ts - navAt));
    navAt = ts;
    const over = S.status !== 'PLAYING' && navigator.getGamepads ? overPanel() : null;
    const menu = over || (S.status !== 'PLAYING' && navigator.getGamepads ? topMenu() : null);
    if (!menu) { resetNav(nav); if (marked) mark(null); return false; }
    if (InputState.padCapture) { resetNav(nav); return true; } // Settings is waiting for a pad button (0298)
    const act = padMenuStep(readNav(readPads(), InputState.padPreview), dt, nav);
    if (!act) return true;
    const a = document.activeElement;
    const inside = !!a && a !== menu && menu.contains(a);
    // Another dialog over the menu (a steering-mode picker) has focus: leave the pad to it.
    const d = !over && !inside && a && a.closest && a.closest('[role="dialog"]');
    if (d && d !== menu && d.id !== 'titleScreen' && visible(d)) return true;
    setLastInput('pad');
    if (act === 'select') { if (inside && (over || S.status !== 'PAUSED')) a.click(); return true; }
    if (act === 'back') {
      // Each panel's own close (Escape there would reach Settings' window listener first).
      const c = over ? over.querySelector('[data-racer-close], [data-act="done"]') : $(CLOSE[menu.id]);
      if (c && visible(c)) c.click();
      return true;
    }
    const to = nextTab(tabbables(menu), inside ? a : null, act === 'prev');
    if (to) { to.focus({ focusVisible: true }); mark(over ? null : to); }
    return true;
  }
  requestAnimationFrame(pollPad);

  // ---------- browser history ----------
  // A race start adds one entry (the touch kit adds the same one); Back pops it: from the
  // results that's home, mid-race it's the pause menu (and the entry is put back).
  let skipPop = false;
  let restoreUrl = null; // the URL a skipped pop must keep (a live room's ?room=, set over a menu entry)
  let menuEntry = false; // a title menu's history entry is ours and on top (0334)
  let titleUp = !title.classList.contains('hidden');
  // A race starting from a menu takes over the menu's entry instead of stacking one on it.
  const raceEntry = () => {
    try {
      if (history.state && history.state.otMenu) { history.replaceState({ otRace: 1 }, ''); menuEntry = false; }
      else if (!(history.state && history.state.otRace)) history.pushState({ otRace: 1 }, '');
    } catch { /* sandboxed */ }
  };
  new MutationObserver(() => {
    const up = !title.classList.contains('hidden');
    if (up === titleUp) return; // our own class edits (has-hooks) land here too
    titleUp = up;
    if (up) { newsCounted = false; renderTitle(); return; }
    if (S.status !== 'TITLE') raceEntry();
  }).observe(title, { attributes: true, attributeFilter: ['class'] });

  // ---------- Back closes a title menu (0334) ----------
  // A menu opened from the title pushes one entry (however many layers stack on it); Back pops
  // it and closes the top layer through its own close button, putting the entry back while a
  // menu is still open. Closed any other way, the entry is stepped back over, so Back from the
  // bare title leaves the game as before. A menu already open at boot (a deep link) pushes nothing.
  const BASE = ['startModal', 'settingsModal', 'leaderboardModal', 'garageModal'];
  const liveMenu = () => {
    const r = $('liveRoot');
    const m = r && !r.hidden && r.querySelector('[data-view="menu"]');
    return m && !m.hidden ? r : null;
  };
  // Panels over (or swapped in for) Settings count too: STEERING & BUTTONS hides Settings first.
  const titleMenu = () => S.status === 'TITLE' && (BASE.some(shown) || !!liveMenu() || !!overPanel());
  // A reload (or a restored tab) keeps history.state: an old menu entry is not ours any more.
  if (history.state && history.state.otMenu) { try { history.replaceState(null, ''); } catch { /* sandboxed */ } }
  function syncMenuEntry() {
    if (skipPop) return; // a step back is still on its way: the popstate below re-syncs once it lands
    if (titleMenu()) {
      if (!menuEntry) { try { history.pushState({ otMenu: 1 }, ''); menuEntry = true; } catch { /* sandboxed */ } }
      return;
    }
    if (!menuEntry) return;
    menuEntry = false;
    if (S.status === 'TITLE') { skipPop = true; restoreUrl = location.href; history.back(); }
    else raceEntry(); // left for a race (the race's own pushes already turn it into otRace)
  }
  for (const id of BASE) { const el = $(id); if (el) new MutationObserver(syncMenuEntry).observe(el, { attributes: true, attributeFilter: ['class'] }); }
  // Lazy panels join <body> later: RACE FRIENDS (#liveRoot), the racer panel, the controls panel
  // (added and removed). Each is watched once it exists; additions/removals re-sync.
  const watched = new Set();
  const LAZY = [['liveRoot', 'hidden', true], ['racerModal', 'class', false]];
  function watchLazy() {
    for (const [id, attr, subtree] of LAZY) {
      const el = watched.has(id) ? null : $(id);
      if (!el) continue;
      watched.add(id);
      new MutationObserver(syncMenuEntry).observe(el, { attributes: true, attributeFilter: [attr], subtree });
    }
    syncMenuEntry();
  }
  new MutationObserver(watchLazy).observe(document.body, { childList: true });
  watchLazy();
  function closeTopMenu() {
    const over = overPanel();
    const top = topMenu();
    const live = liveMenu();
    const c = over ? over.querySelector('[data-racer-close], [data-act="done"]')
      : top && CLOSE[top.id] ? $(CLOSE[top.id]) : live && live.querySelector('[data-act="close"]');
    if (c) c.click();
  }

  window.addEventListener('popstate', () => {
    if (skipPop) {
      skipPop = false;
      try {
        if (restoreUrl && location.href !== restoreUrl) history.replaceState(history.state, '', restoreUrl);
        // A race that started before the step back landed (Garage → RACE with the race cached) took
        // over the entry we just stepped off: give it its own again, so Back mid-race still pauses.
        if (S.status !== 'TITLE' && !(history.state && history.state.otRace)) history.pushState({ otRace: 1 }, '');
      } catch { /* sandboxed */ }
      restoreUrl = null;
      syncMenuEntry(); // a menu that opened meanwhile (Settings → STEERING & BUTTONS) gets its entry now
      return;
    }
    if (menuEntry) {
      menuEntry = false;
      if (S.status !== 'TITLE') return;
      closeTopMenu();
      if (titleMenu()) { try { history.pushState({ otMenu: 1 }, ''); menuEntry = true; } catch { /* sandboxed */ } }
      return;
    }
    if (S.status === 'GAMEOVER') { clearTimeout(idleTimer); h.goHome(); }
    else if (S.status === 'LIVE_DONE') h.leaveLive();
    else if ((S.status === 'PLAYING' || S.status === 'PAUSED') && !h.touchActive()) {
      // The touch kit handles this itself on touch screens (src/touch/bridge.js).
      if (S.status === 'PLAYING') h.pause();
      try { history.pushState({ otRace: 1 }, ''); } catch { /* sandboxed */ }
    }
  });

  renderTitle();
  // ---------- keyboard focus in menus (ticket 0207, src/focus-scope.js) ----------
  // Each menu takes focus when it opens, keeps Tab inside and hands focus back on close, but
  // never to a button while racing (a pause sheet closing leaves focus on nothing).
  const notRacing = () => S.status !== 'PLAYING';
  for (const id of ['settingsModal', 'garageModal', 'carRevealOverlay']) scopeFocus($(id), { canRestore: notRacing });
  // Escape closes EVENTS (0333); without it main's global Escape opened the Garage on top.
  scopeFocus($('startModal'), { canRestore: notRacing, onEscape: () => $('btnCloseEvents').click() });
  scopeFocus($('leaderboardModal'), { canRestore: notRacing, onEscape: () => $('btnCloseLeaderboard').click() });
  scopeFocus($('shareSheet'), { canRestore: notRacing, onEscape: () => $('btnShareClose').click() });
  // With no menu open, Enter/Space on a button a keyboard player reached with Tab presses that
  // button: the title's "Enter races" and the results' "Enter = play again" only answer
  // otherwise, so a mouse click that left focus on a button changes nothing. Mid-race a
  // focused button outside the open menu (a clicked HUD gear, a title button the race started
  // from) lets go instead, so the key drives the car and never presses it.
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Enter' && e.code !== 'Space' && e.code !== 'NumpadEnter') return;
    const a = document.activeElement;
    if (!a || !a.matches || !a.matches('button, a[href]')) return;
    if (S.status === 'PLAYING') { if (!inTopMenu(a)) { e.preventDefault(); a.blur(); } return; }
    if (!menuOpen() && tabNavigating()) e.stopImmediatePropagation();
  }, true);

  return { renderTitle, attract, debug: () => ({ idleAt, hooks: [...(rail ? rail.querySelectorAll('[data-hook]') : [])].map((b) => b.dataset.hook) }) };
}
