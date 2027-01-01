import { h, svg } from '../core/dom.js';
import { DARK, HOLD } from './hold.js';
import { voiced } from './narrator.js';

/** Words a minute at each pace. The reader's own habits then nudge it: see `learn`. */
export const PACES = { slow: 160, normal: 220, fast: 300 };
/** How fast all of Play runs: the reading, the rests and the turning of the page. 1 is the unhurried speed they were set at. */
export const SPEED = 1.5;
const TOP = 76; // room kept clear above a passage, and below it for the controls
const BOTTOM = 116;
const RING = 104; // and for a quick moment, where it has to stand under the words

const icon = (d) => svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('path', { d }));
/** An arrow that goes back round to where it began. Drawn as a line, unlike the others. */
export const againIcon = () => svg('svg', { class: 'is-line', viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('path', { d: 'M4.6 6.2A6.6 6.6 0 1 1 3.4 10.6M4.4 2.4v4.2h4.2' }));
const SHAPES = { play: 'M6 3.5v13l10.5-6.5z', pause: 'M5 4h3.5v12H5zM11.5 4H15v12h-3.5z', back: 'M15 4v12L7 10zM4.5 4h2v12h-2z', next: 'M5 4v12l8-6zM13.5 4h2v12h-2z', stop: 'M4 4l12 12M16 4 4 16' };
export const playIcon = () => icon(SHAPES.play);
/** A horn with sound coming out of it, or with none. */
export const voiceIcon = (on = true) => svg('svg', { class: 'is-line', viewBox: '0 0 20 20', 'aria-hidden': 'true' }, svg('path', { d: `M3 7.8v4.4h3l4 3.3v-11l-4 3.3z${on ? 'M12.8 7.4q2 2.6 0 5.2M15.2 5.2q3.6 4.8 0 9.6' : 'M13 7.8l4.4 4.4M17.4 7.8L13 12.2'}` }));

const wordsIn = (node) => node.textContent.trim().split(/\s+/).filter(Boolean).length;
const isLine = (node) => node.matches('p[data-line]');
const isAlone = (node) => node.matches('.beat, .shout, .voice, .sign, .stanza, .panorama-lines p, .found p');
const extra = (node) => Number(node.dataset.hold ?? 0) * 1000;

/**
 * Play turns the pages. It glides to a passage, holds still for as long as that passage takes to read, and glides on.
 * Quick moments (see js/reader/moments.js) are told where it arrives, and it never waits for them.
 * With the narrator on, the voice is the clock instead: see js/reader/narrator.js.
 * It starts only when asked, stops for any touch of the page, and hands the scroll back the moment the reader takes it.
 */
export function createPlayer(root, preferences, moments, narrator) {
  let items = []; // everything it can stop at, in the order of the page
  let stop = null; // { from, to, view, views, hold }: the passage on show
  let past = []; // where earlier stops began, for going back
  let clock = null; // the timer line is an animation, and the animation is the clock
  let frame = 0;
  let expected = 0; // where Play itself last put the page
  let tall = 0; // how long the page was then
  let nudge = 0; // how far the page has shifted by itself during a glide
  let on = false;
  let playing = false;
  let strayed = false; // the reader has scrolled away since the last stop
  let left = null; // the passage the reader was at before going back to the beginning, until they have read on for a little
  let wake = null;
  let drifting = false; // the page is moving to keep up with the voice, inside one passage

  const line = h('span', { class: 'player-line' });
  const word = h('span', { class: 'player-word', role: 'status' });
  const main = h('button', { type: 'button', class: 'player-main', onclick: () => (playing ? pause() : resume()) });
  const pace = h('button', { type: 'button', class: 'player-pace', onclick: () => {
    const names = Object.keys(PACES);
    preferences.set('pace', names[(names.indexOf(preferences.state.pace) + 1) % names.length]);
  } });
  const button = (label, shape, act) => h('button', { type: 'button', 'aria-label': label, onclick: act }, icon(SHAPES[shape]));
  const again = h('button', { type: 'button', class: 'player-again', onclick: () => (left === null ? restart() : undo()) }, againIcon());
  const voice = h('button', { type: 'button', class: 'player-voice', 'aria-label': 'Narrator', hidden: true, onclick: () => { preferences.set('narrate', !preferences.state.narrate); narrator.unlock(); reread(); } });
  const sound = preferences.volume();
  const node = h('div', { class: 'player', role: 'group', 'aria-label': 'Play', hidden: true },
    h('span', { class: 'player-track', 'aria-hidden': 'true' }, line),
    again, button('Back to the last passage', 'back', back), main, button('On to the next passage', 'next', next), pace, voice, sound.slider, word, button('Turn off Play', 'stop', () => turnOff(true)));

  const speed = () => PACES[preferences.state.pace] * preferences.state.tune;
  const tellVoice = () => {
    const { narrate } = preferences.state;
    voice.setAttribute('aria-pressed', String(narrate));
    voice.title = narrate ? 'Turn the narrator off' : 'Turn the narrator on';
    voice.replaceChildren(voiceIcon(narrate));
    sound.show();
    sound.slider.hidden = voice.hidden || !narrate;
  };
  const label = () => { const { pace: name } = preferences.state; pace.textContent = name[0].toUpperCase() + name.slice(1); pace.setAttribute('aria-label', `Pace: ${name}. Change it`); tellVoice(); };

  /** Going on early means the pace is too slow for this reader, and going back means it is too fast. */
  function learn(by) { preferences.set('tune', Math.min(1.8, Math.max(0.55, preferences.state.tune * by))); }

  /** Work out the passage that begins at an item, from how the page is laid out at this moment. */
  function plan(from) {
    const first = items[from];
    const read = (node) => (wordsIn(node) / speed()) * 60000;
    if (first.matches('.part-title')) return { from, to: from, hold: 1900 };
    if (first.matches('.panorama-end')) return { from, to: from, hold: 1200 + extra(first) };
    if (first.matches('.break')) return { from, to: from, hold: 900 };
    if (first.matches('.is-half')) return { from, to: items[from + 1]?.matches('.is-half') ? from + 1 : from, hold: 2300 + extra(first) };
    if (first.matches('.coin-table')) return { from, to: from, hold: 2200 };
    if (first.matches('.art') && getComputedStyle(first).float === 'none') return { from, to: from, hold: (first.matches('.is-panorama') ? 3000 : first.matches('.is-bust, .is-left, .is-right') ? 1500 : 2300) + extra(first) };
    if (isAlone(first)) return { from, to: from, hold: Math.max(1200, read(first) + (first.matches('.beat, .voice') ? 1900 : first.matches('.shout') ? 900 : first.closest('.is-film') ? 1500 * first.querySelectorAll('.cue').length : 500)) + extra(first) };

    // Short paragraphs are read together, and a drawing beside the text belongs to it.
    let to = from;
    let words = 0;
    let looks = 0;
    let rest = 0;
    const top = first.getBoundingClientRect().top;
    for (let at = from; at < items.length; at += 1) {
      const node = items[at];
      const beside = node.matches('.art:not(.is-half)') && getComputedStyle(node).float !== 'none';
      if (at > from && (!(beside || (isLine(node) && !isAlone(node))) || node.closest('.column') !== first.closest('.column'))) break;
      if (words > 0 && !beside && (words + wordsIn(node) > 70 || node.getBoundingClientRect().bottom - top > root.clientHeight * 0.48)) break;
      if (beside) looks += 1; else words += wordsIn(node);
      to = at;
      rest = extra(node);
      if (rest) break;
    }
    if (to > from && items[to].matches('.art')) { to -= 1; looks -= 1; } // it goes with the lines that come after it
    return { from, to, hold: Math.max(1300, (words / speed()) * 60000 + 450 + looks * 700 + rest) };
  }

  /** Where the page has to be for a stop, and how many views it takes if it is taller than the window. */
  function place({ from, to, view = 0 }) {
    const first = items[from];
    const room = root.clientHeight - TOP - BOTTOM - (root.clientWidth < 1180 && root.clientHeight > 600 && moments.needsRoom(items.slice(from, to + 1)) ? RING : 0);
    const pinned = preferences.state.motion && first.closest('.panorama');
    const film = pinned && pinned.matches('.is-film');
    // The painting is looked at once the dark has drawn back from it, and again where it is held whole.
    if (pinned && first.matches('.art')) return { views: 1, top: root.scrollTop + pinned.getBoundingClientRect().top + (film ? root.clientHeight * (DARK + (pinned.matches('.is-whole-first') ? HOLD / 2 : 0.02)) : 2) };
    if (film && first.matches('.panorama-end') && !pinned.matches('.is-whole-first')) return { views: 1, top: root.scrollTop + first.getBoundingClientRect().bottom - root.clientHeight * (1 + DARK + HOLD / 2) };
    if (first.matches('.panorama-end')) return { views: 1, top: root.scrollTop + first.getBoundingClientRect().bottom - root.clientHeight - 1 };
    if (pinned && pinned.matches('.is-film')) { // one view for each caption, for as long as its share of the words
      const cues = [...first.querySelectorAll('.cue')];
      const cue = cues[Math.min(view, cues.length - 1)];
      const box = cue.getBoundingClientRect();
      const words = cue.firstElementChild;
      const rests = root.clientHeight - parseFloat(getComputedStyle(words).bottom);
      return { views: cues.length, share: (wordsIn(cue) + 3) / (wordsIn(first) + 3 * cues.length), top: root.scrollTop + box.top + words.offsetHeight - rests + (box.height - words.offsetHeight) * 0.5 };
    }
    const boxes = items.slice(from, to + 1).map((each) => each.getBoundingClientRect());
    const high = Math.min(...boxes.map(({ top }) => top));
    const height = Math.max(...boxes.map(({ bottom }) => bottom)) - high;
    const views = height > room + 12 ? Math.ceil(height / (room * 0.8)) : 1;
    let top = root.scrollTop + high - TOP + (views > 1 ? (view * (height - room)) / (views - 1) : -(room - height) / 2);
    if (pinned) top = Math.min(top, root.scrollTop + pinned.getBoundingClientRect().bottom - root.clientHeight - 1);
    return { views, top: Math.min(Math.max(0, top), root.scrollHeight - root.clientHeight) };
  }

  /** `take` is how long the way there should last, where it is worth watching. */
  function glide(top, arrive, then, take = 0, haste = 1) {
    cancelAnimationFrame(frame);
    drifting = false;
    const from = root.scrollTop;
    nudge = 0;
    expected = from;
    tall = root.scrollHeight;
    const far = Math.abs(top - from);
    if (!preferences.state.motion || far < 2) { root.scrollTop = top; expected = root.scrollTop; then(); return; }
    const lasts = Math.max(arrive === 'cut' ? 340 : Math.min(2600, 520 + far * 0.95) * (arrive === 'slow' ? 1.5 : 1), take) * haste / SPEED;
    const began = performance.now();
    const move = (now) => {
      const t = Math.min(1, Math.max(0, (now - began) / lasts));
      root.scrollTop = nudge + from + (top - from) * (take ? (1 - Math.cos(Math.PI * t)) / 2 : t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
      expected = root.scrollTop;
      if (t < 1) frame = requestAnimationFrame(move); else then();
    };
    frame = requestAnimationFrame(move);
  }

  function light(lit) {
    for (const each of root.querySelectorAll('.is-now')) if (!lit.includes(each)) each.classList.remove('is-now');
    for (const each of lit) each.classList.add('is-now');
  }

  function go(from, view = 0) {
    clock?.cancel();
    clock = null;
    if (from >= items.length) { finish(); return; }
    if (left !== null && (strayed || past.length > 3)) { left = null; show(); } // they have read on from here, so the old place is let go
    stop = { ...plan(from), view };
    stop.hold /= SPEED;
    // Pictures further on are fetched now, so that they are there when the page arrives.
    for (const each of items.slice(from, stop.to + 7)) for (const image of each.querySelectorAll('img[loading="lazy"]')) image.loading = 'eager';
    const { views, top, share = 1 / views } = place(stop);
    stop.views = views;
    stop.length = stop.hold * share;
    stop.view = Math.min(view, views - 1);
    strayed = false;
    light(items.slice(stop.from, stop.to + 1));
    const aloud = told(stop);
    stop.aloud = aloud.length > 0;
    stop.whole = stop.aloud && !(preferences.state.motion && aloud[0].matches('.cue')); // the voice carries the page through a long passage by itself
    if (stop.whole) stop.view = 0;
    narrator.ahead([...aloud, ...items.slice(from, stop.to + 7)]);
    const here = stop;
    glide(views === 1 ? top : place(stop).top, items[from].dataset.arrive, async () => {
      if (narrator.isOn()) { await narrator.ready(); if (stop !== here) return; narrator.ahead([...aloud, ...items.slice(from, here.to + 7)]); }
      clock = stop.aloud ? narrator.read(aloud, { line, rest: quiet(stop, aloud), silent: (each) => ((wordsIn(each) / speed()) * 60 + 0.4) / SPEED, follow, blocked: pause })
        : line.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: stop.length, fill: 'forwards' });
      if (stop.aloud) { stop.length = clock.length; if (playing) clock.play(); }
      clock.onfinish = () => { if (stop.view + 1 < stop.views && !stop.whole) go(stop.from, stop.view + 1); else { past.push(stop.from); go(stop.to + 1); } };
      if (!playing) clock.pause();
      if (stop.view === 0) moments.arrive(items.slice(stop.from, stop.to + 1));
    }, tail(items[from]), stop.aloud && view > 0 ? 0.72 : 1);
  }

  /** What the narrator reads at a stop: one caption of a film, or every line that is on show. */
  function told({ from, to, view }) {
    if (!narrator.isOn()) return [];
    const lines = items.slice(from, to + 1).filter((each) => !each.matches('.art, .panorama-end')).flatMap(voiced);
    return lines[0]?.matches('.cue') && preferences.state.motion ? [lines[Math.min(view, lines.length - 1)]] : lines;
  }
  /** The silence after the last word, in seconds. The rests that were set by hand are kept, and a lone line sinks in. */
  function quiet({ from, to, view, views }, aloud) {
    if (view + 1 < views && aloud[0].matches('.cue')) return 0;
    const rests = items.slice(from, to + 1).reduce((sum, each) => sum + extra(each), 0);
    return (rests * 0.7 + (items[from].matches('.beat, .voice') ? 900 : items[from].matches('.part-title') ? 500 : 0)) / SPEED / 1000;
  }
  /** The line being read is the one that is lit, and the page follows the voice through a passage taller than the window. */
  function follow(each, share) {
    if (!stop?.whole) return;
    if (stop.lit !== each) { stop.lit = each; light([each.closest('[data-line]') ?? each, ...items.slice(stop.from, stop.to + 1).filter((other) => other.matches('.art'))]); }
    if (drifting || strayed || !playing) return;
    const box = each.getBoundingClientRect();
    const floor = root.clientHeight - BOTTOM;
    const at = box.top + box.height * share;
    const end = items[stop.to].getBoundingClientRect().bottom;
    if (at < floor - 64 || end <= floor + 4) return;
    drifting = true;
    glide(root.scrollTop + Math.min(at - TOP - 40, end - floor), null, () => { drifting = false; });
  }
  /** The narrator has been turned on or off: the passage on show begins again. */
  function reread() { if (on && stop && !strayed) { go(stop.from, stop.view); } }

  /** After the words of a film, or where it has none, the camera goes on by itself from shot to shot. */
  function tail(node) {
    const film = node.matches('.panorama-end') && preferences.state.motion && node.closest('.is-filmed');
    const shots = film ? Number(film.style.getPropertyValue('--after')) : 0;
    return shots > 1 ? shots * 4200 : 0;
  }

  /** The first passage in view: where the reader is now. */
  function here() {
    const edge = root.clientHeight * 0.22;
    const at = items.findIndex((each) => { const box = each.getBoundingClientRect(); return box.height > 0 && box.bottom > edge; });
    return at < 0 ? items.length - 1 : at;
  }

  function show() {
    root.classList.toggle('is-playing', playing);
    root.classList.toggle('has-player', on);
    node.hidden = !on;
    main.replaceChildren(icon(playing ? SHAPES.pause : SHAPES.play));
    main.setAttribute('aria-label', playing ? 'Pause' : 'Play on');
    again.title = left === null ? 'Back to the beginning' : 'Return to where you were';
    again.setAttribute('aria-label', again.title);
    again.classList.toggle('is-undo', left !== null);
    word.textContent = on ? (playing ? 'Playing' : 'Paused') : '';
    for (const each of root.querySelectorAll('.play-switch')) each.setAttribute('aria-pressed', String(on));
  }

  async function stayAwake() {
    try { wake = await navigator.wakeLock?.request('screen'); if (!playing) letSleep(); } catch { wake = null; /* the screen may dim, and nothing depends on it */ }
  }
  function letSleep() { wake?.release().catch(() => {}); wake = null; }

  function pause() {
    if (!playing) return;
    playing = false;
    moments.freeze(true);
    cancelAnimationFrame(frame);
    drifting = false;
    clock?.pause();
    letSleep();
    show();
  }

  function resume() {
    if (!on || playing) return;
    playing = true;
    narrator.unlock();
    moments.freeze(false);
    show();
    stayAwake();
    if (strayed || !stop) { past = []; go(here()); } else if (clock) clock.play(); else go(stop.from, stop.view);
  }

  function next() {
    if (!stop || strayed) { past = []; go(Math.min(here() + 1, items.length - 1)); return; }
    if (playing && clock && !stop.aloud && Number(clock.currentTime) < 0.55 * stop.length) learn(1.06);
    if (stop.view + 1 < stop.views && !stop.whole) { go(stop.from, stop.view + 1); return; }
    past.push(stop.from);
    go(stop.to + 1);
  }

  function back() {
    if (!stop || strayed) { past = []; go(Math.max(0, here() - 1)); return; }
    if (playing && !stop.aloud) learn(0.94);
    if (stop.view > 0) go(stop.from, stop.view - 1); else go(past.pop() ?? Math.max(0, stop.from - 1));
  }

  /** Play again from the first page. It goes there at once, because a whole story rushing past is hard on the eyes. */
  function restart() {
    if (!on) return;
    const from = strayed || !stop ? here() : stop.from;
    if (from > 0) left = from;
    leap(0);
  }

  /** Pressed by mistake: go back to the passage that was left. */
  function undo() { const from = left; left = null; leap(from); }

  function leap(to) {
    cancelAnimationFrame(frame);
    moments.away();
    moments.freeze(false);
    past = [];
    strayed = false;
    playing = true;
    show();
    stayAwake();
    root.scrollTop += items[to].getBoundingClientRect().top - TOP;
    expected = root.scrollTop;
    go(to);
  }

  function turnOn(from) {
    items = [...root.querySelectorAll('.part-title, .break, .book [data-line], .book .art, .panorama-end, .coin-table, .found p, .found .art')].filter((each) => !each.closest('.sketch') && (preferences.state.motion || !each.matches('.panorama-end')));
    on = true;
    left = null;
    stop = null;
    past = [];
    strayed = false;
    playing = true;
    narrator.unlock();
    moments.freeze(false);
    show();
    stayAwake();
    main.focus({ preventScroll: true });
    go(from ? Math.max(0, items.indexOf(from)) : here());
  }

  function turnOff(refocus) {
    if (!on) return;
    pause();
    moments.away();
    clock?.cancel();
    clock = null;
    stop = null;
    left = null;
    on = false;
    light([]);
    const inside = node.contains(document.activeElement);
    show();
    if (refocus && inside) root.querySelector('.reader-bar .play-switch')?.focus({ preventScroll: true });
  }

  function finish() {
    turnOff(false);
    const end = root.querySelector('.leaf-out h3');
    if (!end) return;
    end.setAttribute('tabindex', '-1');
    end.focus({ preventScroll: true });
  }

  /** The reader has moved the page by hand. */
  function stray() { if (on) { strayed = true; moments.away(); clock?.cancel(); clock = null; pause(); } }

  root.addEventListener('wheel', ({ ctrlKey }) => { if (!ctrlKey) stray(); }, { passive: true });
  root.addEventListener('touchmove', ({ target }) => { if (!node.contains(target) && !moments.owns(target)) stray(); }, { passive: true });
  root.addEventListener('scroll', () => {
    const off = root.scrollTop - expected;
    if (!on || Math.abs(off) <= 3) return;
    // If the page itself has grown or shrunk, the browser moved it to keep the same words in view. Otherwise it was the reader.
    if (root.scrollHeight === tall) { stray(); return; }
    tall = root.scrollHeight;
    expected = root.scrollTop;
    nudge += off;
  }, { passive: true });
  root.addEventListener('click', (event) => { const { target } = event; if (!event.composedPath().includes(node) && !moments.owns(target) && !target.closest('.play-switch, .listen')) pause(); });
  addEventListener('resize', () => { if (on && stop) { const { from } = stop; if (playing) go(from); else { stop = null; strayed = true; } } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.addEventListener('keydown', (event) => {
    if (!on || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open], [popover]:popover-open')) return;
    const act = { Escape: () => turnOff(true), ArrowRight: next, ArrowLeft: back, Home: restart, ' ': () => (playing ? pause() : resume()) }[event.key];
    if (!act || (event.key !== 'Escape' && event.target.closest('input[type="range"]')) || (event.key === ' ' && event.target.closest('button, a, input'))) return;
    event.preventDefault();
    act();
  }, true);
  preferences.onChange(label);
  label();

  return {
    node,
    turnOff,
    /** Whether this story has been recorded. */
    canSpeak(can) { voice.hidden = !can; tellVoice(); },
    /** Play with the narrator on. */
    listen(from) { preferences.set('narrate', true); if (on) turnOff(false); turnOn(from); },
    toggle(from) { if (on) turnOff(true); else turnOn(from); },
  };
}
