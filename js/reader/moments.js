import { h, svg } from '../core/dom.js';
import { MOMENTS, picture } from './blocks.js';

/**
 * Quick moments, which happen only while Play runs. As a line or a painting arrives, a ring appears beside it and asks
 * for something quick: press in time, hold on, pull hard, move the right way, react at once, or keep still. The story
 * goes on whatever the reader does. Whoever does it sees a drawing bloom beside the words, or the painting come alive.
 * Whoever does not has missed no word and no picture: the drawings also open with a plain tap on their words.
 */
const HINTS = { // what to do, for a hand on glass and for a mouse or a keyboard
  press: ['Tap!', 'Click, or E'],
  time: ['Tap as the rings meet', 'Click, or E, as the rings meet'],
  hold: ['Press and hold', 'Hold the ring, or E'],
  mash: ['Tap fast', 'Click fast, or E'],
  swipe: ['Swipe the ring', 'Drag the ring, or W A S D'],
  still: ['Keep still', 'Do not move the mouse'],
};
export const KINDS = Object.keys(HINTS);
export const WAYS = { up: [0, -1, 0], right: [1, 0, 90], down: [0, 1, 180], left: [-1, 0, 270] }; // across, down, and how far the arrow is turned
const KEYS = { w: 'up', d: 'right', s: 'down', a: 'left' }; // the arrows and Space belong to Play
const SIGNS = { press: 'M20 8v15M20 30v.5', time: 'M20 16v8M16 20h8', hold: 'M20 9v14M13 17l7 7 7-7M11 31h18', mash: 'M12 10l8 8 8-8M12 21l8 8 8-8', swipe: 'M20 32V9M11 18l9-9 9 9', still: 'M9 20h22' };

const LEAD = 650; // time to see what is asked, in thousandths of a second, before it begins
const LIMIT = { press: 2400, swipe: 3000, hold: 5500, mash: 5500 };
const CLOSES = 1650; // how long the outer ring takes to come from its widest to its smallest
const [WIDE, NARROW, NEAR] = [2, 0.72, 0.22]; // its size at both ends, and how close to 1 counts as meeting
const HELD = 1300;
const STILL = 2600;
const DRIFT = 36; // a mouse at rest under a hand moves a little
const BLOOMS = 5200; // how long a drawing stays beside the words
const AROUND = 2 * Math.PI * 40;

export function createMoments(root, preferences, effects) {
  let now = null; // the moment being played: { end, press, release, stroke, stir }
  let queue = [];
  let frozen = false; // while Play is paused
  let mine = false; // whether the last press began on the ring. It may be let go after the ring has left, over the page
  const node = h('div', { class: 'quick', hidden: true });

  const isOn = () => preferences.state.moments && preferences.state.motion;
  const isUnderWords = () => (!node.hidden && !node.matches('.is-high')) || Boolean(root.querySelector('.bloom'));
  /** Whether these passages need room under them: for a moment of their own, or for what is still there from the last one. */
  const needsRoom = (passages) => isUnderWords() || (isOn() && passages.some((each) => MOMENTS.get(each)?.some(({ art }) => art)));

  /** Play has arrived at these passages. */
  function arrive(passages) {
    if (isUnderWords() && passages[0].closest('.panorama')) away(); // the captions of a painting stand there
    const due = passages.flatMap((each) => MOMENTS.get(each) ?? []);
    if (!due.length || !isOn()) { queue = []; return; } // one that has begun may still be finished
    now?.end();
    queue = due;
    advance();
  }
  function advance() { const next = queue.shift(); if (next) begin(next); }

  function begin(due) {
    const { kind, say, times = 1, ways = [] } = due.moment;
    const goal = kind === 'swipe' ? ways.length : times;
    const touch = matchMedia('(pointer: coarse)').matches;
    const arc = svg('circle', { class: 'quick-arc', cx: 48, cy: 48, r: 40, 'stroke-dasharray': AROUND });
    const outer = svg('circle', { class: 'quick-outer', cx: 48, cy: 48, r: 40 });
    const glyph = svg('path', { class: 'quick-glyph', d: SIGNS[kind] });
    const hint = HINTS[kind][touch ? 0 : 1];
    const key = h('button', { type: 'button', class: 'quick-key', 'aria-label': `${say}. ${hint}` },
      svg('svg', { viewBox: '0 0 96 96', 'aria-hidden': 'true' }, svg('circle', { class: 'quick-track', cx: 48, cy: 48, r: 40 }), arc, outer, glyph));
    node.replaceChildren(key, h('p', { class: 'quick-words' }, h('strong', {}, say), h('span', {}, hint)));
    node.className = `quick${due.painting ? ' is-high' : ''}`;
    node.dataset.kind = kind;
    node.hidden = false;

    let live = false;
    let since = 0; // how long this stretch of it has lasted
    let share = 0; // how much has been done, 0 to 1
    let done = 0; // how many beats or strokes
    let down = false;
    let moved = 0;
    let start = null; // where a stroke began
    let touched = -Infinity; // when a pointer last pressed, so that its click is not counted as well
    let last = performance.now();
    let frame = 0;

    function end(won = false) {
      cancelAnimationFrame(frame);
      now = null;
      node.hidden = true;
      if (won) reward(due);
    }
    /** Over, one way or the other. The next one waiting at the same place takes its turn. */
    function finish(won) { end(won); advance(); }

    function strike(name) { key.classList.remove('is-struck', 'is-wrong'); void key.offsetWidth; key.classList.add(name); }
    function count() { // one beat or stroke has been done rightly
      done += 1;
      since = 0;
      share = done / goal;
      strike('is-struck');
      if (done >= goal) finish(true);
    }
    const ring = () => WIDE - (WIDE - NARROW) * Math.min(1, since / CLOSES);

    function press() {
      down = true;
      if (!live || frozen) return;
      if (kind === 'press') count();
      else if (kind === 'time') { if (Math.abs(ring() - 1) <= NEAR) count(); else finish(false); }
      else if (kind === 'mash') { share = Math.min(1, share + 0.13); strike('is-struck'); if (share >= 1) finish(true); }
      else if (kind === 'still') finish(false);
    }
    function stroke(way) { if (live && !frozen && kind === 'swipe') { if (way === ways[done]) count(); else strike('is-wrong'); } }

    function step(time) {
      frame = requestAnimationFrame(step);
      const gone = frozen ? 0 : Math.min(60, Math.max(0, time - last)); // a hidden or busy window does not use up the time
      last = time;
      since += gone;
      if (!live && since >= LEAD) { live = true; since = 0; }
      if (live) {
        if (kind === 'hold') share = Math.min(1, Math.max(0, share + (down ? gone / HELD : -gone / 1100)));
        if (kind === 'still') share = Math.min(1, since / STILL);
        if (kind === 'mash') share = Math.max(0, share - (gone / 1000) * 0.14);
        if ((kind === 'hold' || kind === 'still') && share >= 1) { finish(true); return; }
        if (kind === 'time' ? ring() <= NARROW : since > LIMIT[kind]) { finish(false); return; }
      }
      draw();
    }
    function draw() {
      node.dataset.phase = live ? 'live' : 'lead';
      // Where there is little time the arc runs out, and where there is something to do it fills.
      const left = kind === 'press' || kind === 'swipe' ? (live ? 1 - Math.min(1, since / LIMIT[kind]) : 1) : share;
      arc.setAttribute('stroke-dashoffset', AROUND * (1 - left));
      outer.style.transform = `scale(${live ? ring() : WIDE})`;
      outer.style.opacity = kind === 'time' && live ? 1 : 0;
      glyph.setAttribute('transform', `translate(28 28) rotate(${kind === 'swipe' ? WAYS[ways[Math.min(done, goal - 1)]][2] : 0} 20 20)`);
    }

    key.onpointerdown = (event) => {
      if (event.button > 0) return;
      try { key.setPointerCapture(event.pointerId); } catch { /* a stroke that leaves the ring is then not followed */ }
      touched = event.timeStamp;
      start = [event.clientX, event.clientY];
      press();
    };
    key.onpointermove = ({ clientX, clientY }) => {
      if (!start || kind !== 'swipe') return;
      const [x, y] = [clientX - start[0], clientY - start[1]];
      if (Math.hypot(x, y) < 30) return;
      start = null; // one stroke for each touch
      stroke(Object.keys(WAYS).find((way) => (Math.abs(x) > Math.abs(y) ? WAYS[way][0] === Math.sign(x) : WAYS[way][1] === Math.sign(y))));
    };
    key.onpointerup = () => { down = false; start = null; };
    key.onpointercancel = key.onpointerup;
    key.oncontextmenu = (event) => event.preventDefault(); // a long press is part of the game
    key.onclick = ({ timeStamp }) => { if (timeStamp - touched > 1500) { press(); down = false; } }; // a click from the keyboard or a screen reader comes with no pointer

    now = { end, press, stroke, release() { down = false; }, stir(by) { if (kind === 'still' && live && !frozen) { moved += by; if (moved > DRIFT) finish(false); } } };
    draw();
    frame = requestAnimationFrame(step);
  }

  /** What the reader has earned: something to look at, and nothing that has to be read. */
  function reward({ art, words, painting, moment }) {
    const box = painting ? null : h('figure', { class: 'bloom', 'aria-hidden': 'true' }, picture(art, { loading: 'eager', alt: '' }));
    if (painting) effects.surge(painting, moment.then);
    else {
      words.classList.add('is-caught');
      root.querySelector('.bloom')?.remove();
      root.append(box);
      box.animate([{ opacity: 0, scale: 0.55, rotate: '-7deg' }, { opacity: 1, scale: 1.06, rotate: '1deg', offset: 0.08 }, { opacity: 1, scale: 1, rotate: '-1.5deg', offset: 0.13 }, { opacity: 1, scale: 1, rotate: '-1.5deg', offset: 0.88 }, { opacity: 0, scale: 1.04, rotate: '0deg' }], { duration: BLOOMS, easing: 'ease-out', fill: 'forwards' }).onfinish = () => box.remove();
    }
    const sparks = h('div', { class: `sparks${painting ? ' is-high' : ''}`, 'aria-hidden': 'true' }, Array.from({ length: 14 }, () => h('i')));
    root.append(sparks);
    const flights = [...sparks.children].map((spark, at) => {
      const turn = (at / 14) * 2 * Math.PI + Math.random() * 0.4;
      const far = 70 + Math.random() * 80;
      return spark.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(turn) * far}px, ${Math.sin(turn) * far + 24}px) scale(.2)`, opacity: 0 }], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.1, .7, .4, 1)', fill: 'forwards' }).finished;
    });
    Promise.allSettled(flights).then(() => sparks.remove());
  }

  function away() {
    queue = [];
    now?.end();
    for (const each of root.querySelectorAll('.bloom, .sparks')) each.remove();
  }

  document.addEventListener('keydown', (event) => {
    if (!now || event.repeat || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open], [popover]:popover-open')) return;
    const name = event.key.toLowerCase();
    if (name === 'e') now.press(); else if (KEYS[name]) now.stroke(KEYS[name]);
  });
  document.addEventListener('keyup', ({ key }) => { if (key.toLowerCase() === 'e') now?.release(); });
  root.addEventListener('pointerdown', ({ target }) => { mine = node.contains(target); }, { capture: true, passive: true });
  root.addEventListener('pointermove', ({ pointerType, movementX, movementY }) => { if (pointerType === 'mouse') now?.stir(Math.hypot(movementX, movementY)); }, { passive: true });
  preferences.onChange(() => { if (!isOn()) away(); });

  return { node, owns: (target) => mine || node.contains(target), arrive, needsRoom, away, freeze(value) { frozen = value; node.classList.toggle('is-frozen', value); } };
}
