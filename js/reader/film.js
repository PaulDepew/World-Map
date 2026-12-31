import { gsap } from '../../assets/vendor/gsap/gsap.js';
import { DARK, HOLD } from './hold.js';
import { createLens } from './lens.js';

/**
 * Films a painting. The reader's scroll is the reel: each line of the story has one shot, the camera arrives as the
 * line does, and it all but holds still while the line is read. A shot leaves out whatever stays as it was.
 */
export const STILL = { x: 50, y: 50, zoom: 1, focus: 0.5, blur: 0, ambient: 1, lamp: 0, lampX: 50, lampY: 50, reach: 3.5, glow: 0, dolly: 0, shade: 0.35, driftX: 0, driftY: 0, air: 1, storm: 0, stir: 1, shake: 0, over: 0 };
const LENSES = 2; // two paintings can be on the screen at once, as one gives way to the next
// Where in its stretch of the reel a caption is up, and when the camera has come to rest behind it.
const UP = [0.08, 0.84];
const RESTS = [0.16, 0.8];
/** The least light a painting is held in, and the lamp that is lit where there is less. */
const SEEN = 0.5;
const LAMPLIT = { ambient: 0.18, lamp: 1.15, reach: 2.2, lampX: 50, lampY: 34, glow: 0.2 };
/** All of the painting, sharp and in the middle. */
const WHOLE = { x: 50, y: 50, zoom: 0, over: 0, blur: 0, dolly: 0, shake: 0 };

/**
 * Lays the shots along the reel: one to open on, one for each caption, and one or more for the end. A painting with no
 * words shares its shots out evenly. `cues` are the stretches of the captions. The camera stands still on the first shot
 * until `opens`, and on the last one from `rests`. From `parts` its light goes over to that of `leaves`, if it has one. Everything is a share of the whole, 0 to 1.
 */
export function reel(shots, cues, { opens = 0, rests = 0.97, parts = 1, leaves = null } = {}) {
  const whole = shots.reduce((list, shot) => [...list, { ...(list.at(-1) ?? STILL), ...shot }], []);
  const state = { ...whole[0] };
  const line = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
  const within = ([from, to], share) => from + (to - from) * share;
  const after = cues.length ? within(cues.at(-1), RESTS[1]) : opens;
  const last = whole.length - 1 - cues.length; // how many shots come after the words
  let at = opens;
  whole.slice(1).forEach((shot, index) => {
    const cue = cues[index];
    const arrives = cue ? within(cue, RESTS[0]) : after + ((index + 1 - cues.length) / last) * Math.max(0.001, rests - after);
    line.to(state, { ...shot, duration: Math.max(0.001, arrives - at) }, at);
    at = arrives;
    const next = whole[index + 2];
    if (!cue || !next) return;
    // While the words are up, the camera only leans toward what comes next.
    const lean = Object.fromEntries(Object.keys(shot).map((key) => [key, shot[key] + (next[key] - shot[key]) * 0.05]));
    at = within(cue, RESTS[1]);
    line.to(state, { ...lean, ease: 'none', duration: at - arrives }, arrives);
  });
  if (leaves) line.to(state, { ...leaves, duration: 1 - parts }, parts);
  line.to({}, { duration: 0.0001 }, 1);
  return { state, line };
}

/** How a film answers a quick moment that was won: at its height, this is added to the shot. */
const SURGE = { ambient: 0.18, glow: 1.3, lamp: 0.5, dolly: 0.035, shake: 0.9, stir: 2.2, air: 1.4, storm: 0.5 };
const SURGES = 2.6; // for how many seconds

export function createFilms(root) {
  const lenses = [];
  const scenes = [];
  const hand = { x: 0, y: 0 }; // where the pointer leans the camera
  const leanX = gsap.quickTo(hand, 'x', { duration: 1.4, ease: 'power3.out' });
  const leanY = gsap.quickTo(hand, 'y', { duration: 1.4, ease: 'power3.out' });
  const lean = ({ clientX, clientY, pointerType }) => { if (pointerType === 'mouse') { leanX(clientX / innerWidth - 0.5); leanY(clientY / innerHeight - 0.5); } };
  let ended = false;
  const bar = root.querySelector('.reader-bar')?.offsetHeight ?? 0;

  /** Where each line is up, as shares of the reel. */
  function measure(scene) {
    const { node, captions } = scene;
    const top = node.getBoundingClientRect().top;
    const length = node.offsetHeight - root.clientHeight;
    for (const { words } of captions) { // a box no wider than its longest line
      words.style.width = '';
      const range = document.createRange();
      range.selectNodeContents(words);
      const lines = [...range.getClientRects()];
      const style = getComputedStyle(words);
      if (new Set(lines.map(({ top: line }) => Math.round(line))).size > 1) words.style.width = `${Math.ceil(Math.max(...lines.map(({ right }) => right)) - Math.min(...lines.map(({ left }) => left)) + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + 5)}px`;
    }
    const cues = captions.map(({ line, words }) => {
      const box = line.getBoundingClientRect();
      const rests = root.clientHeight - parseFloat(getComputedStyle(words).bottom);
      return [(box.top - top + words.offsetHeight - rests) / length, (box.bottom - top - rests) / length];
    });
    scene.length = length;
    // A tall screen shows only a slice of a wide painting, so where a shot means the whole of it, the whole of it fits in.
    const narrow = root.clientWidth / root.clientHeight < scene.film.aspect * 0.6;
    const shots = narrow ? scene.shots.map((shot) => (shot.zoom === 1 ? { ...shot, zoom: 0 } : shot)) : [...scene.shots];
    // Every painting is seen whole for a while: at the end, or first where the story means to leave it on something close.
    const { early } = scene;
    const next = early && { ...STILL, ...shots[0], ...shots[1] };
    const held = early ? 0 : shots.length - 1;
    const last = shots.slice(0, held + 1).reduce((all, shot) => ({ ...all, ...shot }), STILL);
    // What was meant to end in the dark is held by lamplight first, and goes dark as it leaves.
    const dim = last.ambient + last.lamp / (1 + last.reach * 0.15) < SEEN;
    const { ambient, lamp, reach, lampX, lampY, glow } = last;
    shots[held] = { ...shots[held], ...WHOLE, ...(dim && LAMPLIT) };
    if (early) shots[1] = next; // the second shot goes where it always went
    const window = root.clientHeight / length;
    const made = reel(shots, cues, early ? { opens: (DARK + HOLD) * window } : { rests: 1 - (DARK + HOLD) * window, parts: 1 - DARK * window, leaves: dim ? { ambient, lamp, reach, lampX, lampY, glow } : null });
    scene.cues = cues;
    scene.state = made.state;
    scene.line?.kill();
    scene.line = made.line;
  }

  async function lend(scene) {
    if (scene.lens || scene.waiting) return;
    let lens = lenses.find(({ busy }) => !busy);
    if (!lens && lenses.length < LENSES) { lens = createLens(); lenses.push(lens); lens.canvas.addEventListener('webglcontextlost', () => stop()); }
    if (!lens) return;
    lens.busy = true;
    scene.waiting = true;
    try {
      const film = await lens.load(scene.paint, scene.depth, scene.plan);
      if (ended || !scene.near) { lens.free(film); lens.busy = false; return; }
      Object.assign(scene, { lens, film, shown: false });
      scene.view.append(lens.canvas);
      measure(scene);
    } catch (error) { lens.busy = false; scene.failed = true; console.warn(error); } finally { scene.waiting = false; }
  }
  function giveBack(scene) {
    if (!scene.lens) return;
    scene.node.classList.remove('is-filmed');
    scene.lens.canvas.remove();
    scene.lens.free(scene.film);
    scene.lens.busy = false;
    scene.lens = null;
  }

  let slow = 0; // how far behind it has fallen
  let last = performance.now();
  /** Where a device cannot keep up, draw less finely, and at the last leave the painting as a picture. */
  function keepUp(now) {
    const late = (now - last) / 16.7;
    last = now;
    if (!lenses.some(({ busy }) => busy) || document.hidden) { slow = 0; return; }
    slow = Math.max(0, slow + (late > 1.9 ? Math.min(late, 6) : -4));
    if (slow < 110) return;
    slow = 0;
    if (!lenses.map((lens) => lens.ease()).some(Boolean) && late > 4) stop();
  }

  function tick(time) {
    keepUp(performance.now());
    if (ended) return;
    for (const scene of scenes) {
      if (!scene.near) continue;
      if (!scene.lens) { if (!scene.failed) lend(scene).catch(stop); continue; } // no lens, no film
      const { top, bottom } = scene.node.getBoundingClientRect();
      const height = root.clientHeight;
      if (Math.abs(scene.node.offsetHeight - height - scene.length) > 2) measure(scene); // the text has changed size
      const goal = Math.min(1, Math.max(0, -top / scene.length));
      // The camera has some weight: it follows the scroll and is never jerked by it.
      scene.at = scene.shown ? scene.at + (goal - scene.at) * (1 - Math.exp(-gsap.ticker.deltaRatio(60) * 0.085)) : goal;
      scene.captions.forEach(({ words }, index) => {
        const [from, to] = scene.cues[index];
        const up = goal > from + (to - from) * UP[0] && goal < from + (to - from) * UP[1];
        if (words.classList.contains('is-up') !== up) words.classList.toggle('is-up', up); // the stylesheet fades it, so that words never wait for the painting
      });
      if (bottom < 0 || top > height) continue;
      scene.line.progress(scene.at);
      const { state } = scene;
      const since = time - scene.surged;
      const force = since >= 0 && since < SURGES ? Math.min(1, since / 0.3) * (1 - since / SURGES) ** 2 : 0;
      const extra = Object.fromEntries(Object.entries(SURGE).map(([name, most]) => [name, state[name] + most * force]));
      const shake = extra.shake * (Math.sin(time * 23) + Math.sin(time * 31 + 2)) * 0.35;
      scene.lens.draw(scene.film, {
        ...state,
        ...extra,
        bar,
        x: state.x + shake,
        y: state.y + shake * 0.6,
        driftX: state.driftX + Math.sin(time * 0.31) * 0.004 - hand.x * 0.022,
        driftY: state.driftY + Math.sin(time * 0.23 + 1) * 0.003 + hand.y * 0.014,
      }, time);
      if (!scene.shown) { scene.shown = true; scene.node.classList.add('is-filmed'); gsap.fromTo(scene.lens.canvas, { opacity: 0 }, { opacity: 1, duration: 0.6 }); }
    }
  }

  function surge({ currentTarget }) { scenes.find(({ node }) => node === currentTarget).surged = gsap.ticker.time; }

  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const scene = scenes.find(({ node }) => node === target);
      scene.near = isIntersecting;
      if (!isIntersecting) giveBack(scene);
    }
  }, { root, rootMargin: '110% 0px' });

  for (const node of root.querySelectorAll('.panorama.is-film')) {
    const { depth, shots, ...plan } = JSON.parse(node.dataset.film);
    const captions = [...node.querySelectorAll('.cue')].map((line) => ({ line, words: line.firstElementChild }));
    scenes.push({ node, early: node.classList.contains('is-whole-first'), shots, depth, plan, paint: node.querySelector('.is-panorama img').src, view: node.querySelector('.panorama-view'), captions, at: 0, near: false, surged: -Infinity });
    node.addEventListener('surge', surge);
    watcher.observe(node);
  }
  addEventListener('pointermove', lean, { passive: true });
  gsap.ticker.add(tick);

  /** Put everything back as it was, so that the painting is a picture again. */
  function stop() {
    if (ended) return;
    ended = true;
    gsap.ticker.remove(tick);
    removeEventListener('pointermove', lean);
    watcher.disconnect();
    gsap.killTweensOf(hand);
    for (const scene of scenes) {
      giveBack(scene);
      scene.node.removeEventListener('surge', surge);
      scene.line?.kill();
      for (const { words } of scene.captions) { words.classList.remove('is-up'); words.style.width = ''; }
    }
    for (const lens of lenses) lens.end();
  }
  return { stop };
}
