// Race ceremony on screen (ticket 0052): lineup cards, the grid, start lights, the finish
// flag and the podium rows. DOM + sound only; the timing and words come from src/racecall.js.
import { SoundEngine } from './audio.js';
import { SaveStore } from './save.js';
import { GameState } from './state.js';
import { InputState, setLastInput, padGone } from './input.js';
import { finishResults, resultHeadline, lineupCall, startHint, START_HINTS, gridBeat, finishMargin, marginText, judgeLaunch, launchPress, launchWindowEnd, relaxedStartFor } from './racecall.js';
// main reads both modules through this one chunk (RC in src/main.js): one dynamic import, not two.
export * from './racecall.js';
import { carPortrait } from './car-sprite.js';
import { createLadder } from './chain-ladder.js';

// The near-miss pitch ladder (0381), here because the race step's chunk is at its budget: it calls
// chime() where it played the plain coin chime, and ladderTick() every step, which drops the ladder
// back to the base whenever the combo is x1 (a lapse, a crash, a new race). The ladder also lapses
// on its own after 5 s with no near-miss (the near-miss combo timer), since coins keep combo alive.
const ladder = createLadder();
export const chime = () => ladder.ring(SoundEngine, GameState.raceTime);
export function ladderTick() { if (GameState.combo === 1) ladder.reset(); }

const $ = (id) => document.getElementById(id);

// Settings → START (0375): fixed for the race when its lights begin (startRules), so a change in the
// pause sheet takes effect next race. race-flow calls press/judge/lateLaunch (its chunk is at its budget).
let relaxed = false;
// TV mode always starts TIMED, like PACE (0332); main's TV_MODE test, repeated here so main's bundle doesn't grow.
const TV = /[?&](screen=tv|tv)(&|=?$|=&)/.test(location.search);
/** A race's lights begin: pick its START rule. A relaxed-start race is practice (no leaderboard post). */
export function startRules(run) {
  relaxed = !TV && relaxedStartFor(SaveStore.data.settings, GameState);
  if (relaxed && run && !run.practice) run.practice = 'RELAXED START'; // main: '<practice> — NOT POSTED'
}
export const press = (t) => launchPress(t, relaxed);
export const judge = (t) => judgeLaunch(t, relaxed);
/** After GO (`t` s since green): a press inside the late window is the launch, taken from InputState. */
export function lateLaunch(t) {
  if (!InputState.boostPressed || t > launchWindowEnd(relaxed)) return null;
  InputState.boostPressed = false;
  return judgeLaunch(t, relaxed);
}
// A pad's words name the pad in hand (0283), from an import()ed import-free chunk (not in main's preload map).
let glyphs = null;
const glyphsLoad = import('./pad-glyphs.js').then((m) => { glyphs = m; }).catch(() => {});
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Short spoken call (browser speech, on-device). Off when muted or the voice setting is off. */
export function say(text) {
  const s = SaveStore.data.settings;
  if (!text || SoundEngine.muted || SoundEngine.volume <= 0 || (s && s.voice === false)) return;
  const synth = window.speechSynthesis;
  if (!synth || typeof window.SpeechSynthesisUtterance !== 'function') return;
  try {
    synth.cancel();
    const u = new window.SpeechSynthesisUtterance(text);
    u.rate = 1.12; u.pitch = 1.05;
    u.volume = Math.min(1, SoundEngine.volume);
    synth.speak(u);
  } catch (e) { /* speech is a bonus, never an error */ }
}

// The input in hand (ticket 0111): the last key, mouse or touch wins (gamepads are noted by
// pollGamepad). Mouse counts as keyboard: a desktop player's hands are on the keys.
window.addEventListener('keydown', () => setLastInput('keys'), true);
window.addEventListener('pointerdown', (e) => setLastInput(e.pointerType === 'mouse' ? 'keys' : 'touch'), true);
window.addEventListener('gamepadconnected', () => setLastInput('pad'));
// A pad that drops out mid-race (0272): back to the keyboard/touch words (0007) and, if it was the
// input in hand, a solo race past the lights pauses through the keyboard's own path (Escape → the pause
// sheet) with a line saying why. Not for the TV's phone pad (lastInput 'phone', its own link UI), a live
// race (it can't pause), the lineup/lights, or a sheet already up. The line belongs to that one pause:
// `drop.at` is the race clock it paused on (frozen while paused), so once the race moves on (a resume
// while the sheet was still loading, a race end) it never shows again. It is written once the sheet is
// visible, so the status region announces it.
const DROP_TXT = '🎮 CONTROLLER DISCONNECTED. PRESS ANY BUTTON ON IT, OR USE KEYS / TAP TO CONTINUE';
const BACK_TXT = '🎮 CONTROLLER BACK. PRESS START OR A TO DRIVE';
const drop = { at: -1, text: '', seen: false };
const padLine = (t) => { const el = $('padDrop'); if (el && el.textContent !== t) el.innerHTML = glyphs ? glyphs.padHTML(t) : esc(t); };
const shown = (id) => !$(id).classList.contains('hidden');
const dropLive = () => drop.at >= 0 && GameState.status === 'PAUSED' && GameState.raceTime === drop.at;
const showDrop = () => {
  const up = shown('garageModal');
  if (up && dropLive()) { drop.seen = true; padLine(drop.text); return; }
  if (!up && drop.seen) drop.at = -1; // the sheet it showed on closed: that pause is over
  padLine('');
};
window.addEventListener('gamepaddisconnected', () => {
  const wasPad = InputState.lastInput === 'pad';
  padGone();
  if (!wasPad || GameState.status !== 'PLAYING' || GameState.mode === 'LIVE' || GameState.racePhase !== 'RACING') return;
  if (shown('garageModal') || shown('settingsModal')) return;
  const left = InputState.lastInput; // the synthetic key would name the keyboard (above): keep padGone's choice
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  setLastInput(left);
  if (GameState.status !== 'PAUSED') return;
  drop.at = GameState.raceTime; drop.text = DROP_TXT; drop.seen = false;
  showDrop();
});
// The pad is back during that pause: say so (it never resumes on its own).
// Named for the pad that just came back (0283): re-read it here, as this listener can run before pad-glyphs' own.
window.addEventListener('gamepadconnected', () => { if (dropLive()) { drop.text = glyphs ? glyphs.padText(BACK_TXT, glyphs.scan()) : BACK_TXT; showDrop(); } });
new MutationObserver(showDrop).observe($('garageModal'), { attributes: true, attributeFilter: ['class'] });
const hint = () => {
  const h = startHint(InputState.lastInput, window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys');
  if (h !== START_HINTS.pad) return h;
  if (glyphs) return glyphs.padTable(h);
  // A race that starts before the names land (a cold load): rename the line in place once they do.
  glyphsLoad.then(() => {
    if (!glyphs) return;
    const p = glyphs.padTable(h);
    for (const [id, k] of [['rcHint', 'launch'], ['rcSkip', 'skip']]) if ($(id).textContent === h[k]) setHint(id, p[k]);
  });
  return h;
};
/** Writes a prompt; a PlayStation shape gets its spoken name ("Square"), not "white square" (0283). */
const setHint = (id, t) => {
  if (glyphs && /[✕○□△]/.test(t)) $(id).innerHTML = glyphs.padHTML(t);
  else $(id).textContent = t;
};

const beep = (hz, len = 0.16, vol = 0.16, type = 'square') => { try { SoundEngine.playTone(hz, type, len, vol); } catch (e) {} };

/** One rising note per card, so the lineup has a pulse even with the voice off. */
export function cardSting(index) { beep(330 + index * 55, 0.12, 0.1, 'triangle'); }
export function lightBeep() { try { SoundEngine.playBeep(false); } catch (e) {} }
export function goBeep() { try { SoundEngine.playBeep(true); } catch (e) {} }

/** A short fanfare: bright for a win, a podium chord, a cheeky shrug otherwise. */
export function fanfare(place) {
  const notes = place === 1 ? [523, 659, 784, 1047, 784, 1047]
    : place <= 3 ? [440, 554, 659, 880]
      : [392, 370, 349];
  notes.forEach((hz, i) => setTimeout(() => beep(hz, i === notes.length - 1 ? 0.45 : 0.14, 0.14, 'square'), i * 120));
}

/** A racer's car look { shape, body, cabin, glow } (racers carry it; rigid bodies carry the parts). */
export function lookOf(r) {
  if (!r) return null;
  if (r.look && r.look.shape) return r.look;
  return r.shape ? { shape: r.shape, body: r.bodyColor || r.body, cabin: r.accentColor || r.cabin, glow: r.underglow || r.color } : null;
}

function carImg(look, w, cls) {
  const url = look ? carPortrait(look, w) : '';
  return url ? `<img class="${cls}" src="${url}" alt="" draggable="false">` : '';
}

function portrait(color, accent, look) {
  const img = carImg(look, 160, 'rc-car-art');
  return `<span class="rc-portrait${img ? ' has-car' : ''}" style="--c1:${esc(color)};--c2:${esc(accent || color)}" aria-hidden="true">${img || '<span>🏎️</span>'}</span>`;
}

// Phones (ticket 0215): the grid's chips, then your car's stats, one at a time on the race clock,
// and the thumb guide (body.rc-grid-up hides and holds it) only once both are gone. The beats run
// on every screen; styles.css applies them only on a phone-sized portrait view, so a rotation
// mid-grid lands on the right layout. gridAge < 0: not running.
const PHONE_GRID = '(max-width: 479px) and (min-height: 561px)';
let phoneMq = null, gridEl = null, beatNow = '', guideHeld = false;
let gridAge = -1, gridStats = false, gridCar = null, statsCar = null;
function holdGuide(on) {
  if (on === guideHeld) return;
  guideHeld = on;
  document.body.classList.toggle('rc-grid-up', on);
}
function gridOff() {
  gridAge = -1;
  beatNow = '';
  delete $('rcGrid').dataset.beat;
  holdGuide(false);
}
function showBeat() {
  const beat = gridBeat(gridAge, gridStats);
  const phone = Boolean(phoneMq && phoneMq.matches);
  holdGuide(beat !== 'none' && phone);
  if (beat === beatNow) return;
  beatNow = beat;
  gridEl.dataset.beat = beat;
  if (beat === 'stats' && phone) statsCar = gridCar;
  if (beat === 'none') gridAge = -1;
}

export const stage = {
  show() { $('raceStage').classList.remove('hidden'); document.body.classList.add('race-starting'); gridOff(); },
  hide() {
    $('raceStage').classList.add('hidden');
    document.body.classList.remove('race-starting');
    for (const id of ['rcCard', 'rcGrid', 'rcLights', 'rcSkip', 'rcFinish']) $(id).classList.add('hidden');
    gridOff();
  },
  /** One racer's lineup card. */
  card(racer, call, slot, total) {
    const el = $('rcCard');
    el.classList.remove('hidden', 'rc-pop');
    el.classList.toggle('rc-you', Boolean(racer.isPlayer));
    el.innerHTML = `${portrait(racer.color, racer.accent, lookOf(racer))}
      <span class="rc-text">
        <span class="rc-tag">${esc(call.tag)} <b>P${slot + 1}/${total}</b></span>
        <span class="rc-name">${esc(call.name)}</span>
        <span class="rc-car">${esc(racer.car || '')}${racer.crew ? ` · ${esc(racer.crew)}` : ''}</span>
        ${racer.cls ? `<span class="rc-spec">${esc(racer.cls)}${racer.specLine ? ` · ${esc(racer.specLine)}` : ''}</span>` : ''}
      </span>`;
    void el.offsetWidth; // restart the pop-in animation (once per card, not per frame)
    el.classList.add('rc-pop');
    setHint('rcSkip', hint().skip);
    $('rcSkip').classList.remove('hidden');
  },
  /** Everyone together before the lights. */
  grid(field) {
    $('rcCard').classList.add('hidden');
    $('rcSkip').classList.add('hidden');
    const el = $('rcGrid');
    const me = field.find((r) => r.isPlayer);
    // One compact row of six chips (ticket 0111): place, initials and colour, the road stays in view.
    el.innerHTML = field.map((r, i) => `<span class="rc-chip${r.isPlayer ? ' rc-chip-you' : ''}" style="--c1:${esc(r.color)}"><b>P${i + 1}</b> ${esc(r.isPlayer ? 'YOU' : r.short)}</span>`).join('')
      + (me && me.cls ? `<span class="rc-mycar"><span class="rc-mycar-name">${esc(me.car || '')}</span> · <b>${esc(me.cls)}</b>${me.specLine ? `<span class="rc-mycar-spec"> · ${esc(me.specLine)}</span>` : ''}</span>` : '');
    el.classList.remove('hidden');
    gridOff();
    if (!phoneMq && window.matchMedia) phoneMq = window.matchMedia(PHONE_GRID);
    gridEl = el;
    // The stats line once per car: a repeat race in the same car is chips only.
    gridCar = me ? me.car || '' : null;
    gridStats = Boolean(me && me.cls) && gridCar !== statsCar;
    gridAge = 0;
    showBeat();
  },
  /** Advances the grid's beats by dt seconds of the start clock (pauses with the race). */
  step(dt) {
    if (gridAge < 0) return;
    gridAge += dt;
    showBeat();
  },
  /** 3, 2, 1 red lights, then GO. */
  lights(n) {
    $('rcCard').classList.add('hidden');
    $('rcSkip').classList.add('hidden');
    const el = $('rcLights');
    el.classList.remove('hidden');
    if (n === 3) el.classList.remove('rc-yield'); // a launch call hid it last race (0248)
    el.dataset.state = n === 'go' ? 'go' : String(n);
    if (n === 3) {
      const h = hint(); // a rebound BOOST key is named instead of SPACE (0013)
      setHint('rcHint', h === START_HINTS.keys && InputState.boostKey ? h.launch.replace('SPACE', InputState.boostKey) : h.launch);
    }
    $('rcCount').textContent = n === 'go' ? 'GO!' : String(n);
  },
  /** Chequered flag with your place. */
  finish(place, line) {
    for (const id of ['rcCard', 'rcGrid', 'rcLights', 'rcSkip']) $(id).classList.add('hidden');
    gridOff();
    const el = $('rcFinish');
    $('rcFinishPlace').textContent = place;
    $('rcFinishLine').textContent = line;
    el.classList.remove('hidden');
    $('raceStage').classList.remove('hidden');
  },
  /** Results podium rows. */
  podium(rows) {
    const list = $('endPodium');
    if (!list) return;
    list.innerHTML = rows.map((r) => `<li class="pod-row${r.isPlayer ? ' pod-you' : ''}${r.place <= 3 ? ` pod-p${r.place}` : ''}">
      <span class="pod-place">${r.place}</span>
      <span class="pod-swatch" style="--c1:${esc(r.color || '#fff')}"></span><span class="pod-carbox">${carImg(lookOf(r), 72, 'pod-car')}</span>
      <span class="pod-name">${esc(r.name)}<small>${esc(r.car || '')}</small></span>
      <span class="pod-time">${esc(r.timeText)}</span></li>`).join('');
  },
};

export const reducedMotion = () => Boolean(GameState.reducedMotion);

/**
 * The results screen's race half (ticket 0052): finish order, headline, NEXT, and
 * GameState.lastResult (the run's story, used by the share card). Lives in this lazy chunk so
 * the main bundle stays small; main.js passes in what it owns.
 */
// Endless results use both columns (0360): with no finish order the left column of the two-column
// card (styles.css: the same media queries) was ~75% blank while the right one stacked ~700 px, so
// the run's missions, goals and power-up shop move under the headline there (the shop too: without
// it the left column stays over half blank). One-column cards and races keep them on the right,
// above the bonus-ad button. Same nodes: ids and aria labels are unchanged.
const TWO_COL = '(min-width: 760px) and (orientation: landscape), (min-width: 900px), (max-height: 520px) and (orientation: landscape)';
let listsLeft = false;
let twoCol = null;
function placeRunLists(endless = listsLeft) {
  listsLeft = endless;
  if (!twoCol && window.matchMedia) {
    twoCol = window.matchMedia(TWO_COL);
    const onTurn = () => placeRunLists(); // a turned phone or resized window
    if (twoCol.addEventListener) twoCol.addEventListener('change', onTurn); else twoCol.addListener?.(onTurn);
  }
  const left = document.querySelector('#gameOverModal .res-left');
  const lists = [$('endMissions'), $('endGoals'), $('endShop')], anchor = $('btnBonusAd');
  if (!left || !anchor || !lists.every(Boolean)) return;
  const into = endless && twoCol && twoCol.matches ? left : anchor.parentNode;
  if (lists[0].parentNode === into) return;
  const focused = lists.find((el) => el.contains(document.activeElement)) && document.activeElement; // a move drops focus
  if (into === left) left.append(...lists); else anchor.before(...lists);
  if (focused) focused.focus({ preventScroll: true });
}

export function renderResults({ badgeText, lvl, next, racers, speedToWorld, playerZ, me, myLook, color, unlockedLevel, fieldSize }) {
  stage.hide();
  GameState.racePhase = 'RACING';
  const infinite = GameState.mode === 'INFINITE' || !GameState.raceLength;
  const outcome = /WRECKED/.test(badgeText || '') ? 'wrecked' : GameState.finishTime != null ? 'finished' : 'timeup';
  const field = racers.map((r) => ({
    id: r.id, driver: r.driver, short: r.short, car: r.car, color: r.color, mph: r.pace, look: lookOf(r),
    progress: GameState.distance + (r.worldZ - playerZ) / speedToWorld, finishTime: r.finishTime,
  }));
  field.push({ id: 'YOU', isPlayer: true, driver: 'YOU', short: 'YOU', car: me.car, color, look: myLook || lookOf(me),
    mph: Math.max(30, GameState.speed), progress: GameState.distance, finishTime: GameState.finishTime });
  const rows = infinite ? [] : finishResults(field, { elapsed: GameState.raceTime, length: GameState.raceLength, playerOutcome: outcome });
  const mine = rows.find((r) => r.isPlayer);
  const place = mine ? mine.place : GameState.racePosition;
  if (mine) GameState.racePosition = place;
  const aheadRow = rows[place - 2];
  const aheadField = aheadRow && field.find((f) => f.id === aheadRow.id);
  const beatBy = aheadRow && aheadRow.finished && GameState.finishTime != null ? Math.max(0, GameState.finishTime - (aheadField.finishTime || 0)) : null;
  // Photo finish (ticket 0276): rivals within 1 s of you have crossed during the roll-out.
  const margin = infinite || outcome !== 'finished' ? null : finishMargin(field.map((f) => f.finishTime), field.length - 1);
  const er = infinite ? GameState.endlessResult : null;
  const head = er
    ? { title: er.isBest ? '🏆 NEW BEST RUN!' : `♾️ TIER ${er.tier} REACHED`,
      line: `${er.distance.toLocaleString('en-US')} m · TIER ${er.tier} · BEST ${er.best.toLocaleString('en-US')} m${er.isBest ? '' : ` (${Math.max(0, er.best - er.distance).toLocaleString('en-US')} m to go)`}` }
    : infinite ? { title: 'STREET RUN SUMMARY', line: '' } : resultHeadline(place, rows.length, { startPos: fieldSize, beatBy: margin ? null : beatBy, outcome }); // the margin line says the gap once
  $('endModalTitle').textContent = head.title;
  const headLine = $('endHeadline');
  headLine.textContent = head.line;
  headLine.classList.toggle('hidden', !head.line);
  headLine.classList.toggle('is-win', Boolean(er && er.isBest));
  $('endPodiumBox').classList.toggle('hidden', infinite);
  placeRunLists(infinite);
  const marginEl = $('endMargin');
  if (marginEl) {
    marginEl.textContent = marginText(margin);
    marginEl.classList.toggle('hidden', !margin);
    marginEl.classList.toggle('is-win', Boolean(margin && margin.kind === 'won'));
  }
  stage.podium(rows);
  $('gameOverModal').dataset.place = infinite ? '' : String(place);
  // Next: the following level when it's open (daily runs have no "next").
  const nextOpen = !GameState.daily && next && next.index < unlockedLevel;
  const nextBtn = $('btnNextRace');
  nextBtn.classList.toggle('hidden', !nextOpen);
  nextBtn.dataset.level = nextOpen ? String(next.index) : '';
  GameState.lastResult = {
    place, total: rows.length, outcome, rows, levelIndex: lvl.index, levelName: lvl.name, look: myLook || lookOf(me),
    time: GameState.finishTime != null ? GameState.finishTime : GameState.raceTime,
    beat: rows.filter((r) => r.place > place).map((r) => r.name), daily: Boolean(GameState.daily), headline: head, beatBy, endless: er,
  };
}

/** Shows and sounds the start timeline's events; `hooks` { field(), announceLevel(), go() }; `dt` the step. */
export function playStartEvents(events, hooks, dt = 0) {
  stage.step(dt);
  for (const ev of events) {
    if (ev.type === 'card') {
      const field = hooks.field();
      const r = field[ev.index];
      const call = lineupCall(r, ev.index, field.length);
      stage.card(r, call, ev.index, field.length);
      cardSting(ev.index);
      say(call.say);
    } else if (ev.type === 'grid') {
      stage.grid(hooks.field());
    } else if (ev.type === 'light') {
      stage.lights(ev.n);
      lightBeep();
      if (ev.n === 3) hooks.announceLevel();
    } else if (ev.type === 'go') {
      stage.lights('go');
      goBeep();
      say('Go!');
      hooks.go();
    } else if (ev.type === 'done') {
      stage.hide();
    }
  }
}
