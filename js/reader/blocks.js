import { h } from '../core/dom.js';
import { say, spoken } from './say.js';

const ROOT = 'assets/stories/';

/** Turn *asterisks* into emphasis, without ever parsing HTML. */
export const emphasis = (text) => text.split(/(\*[^*]+\*)/).filter(Boolean).map((part) => (/^\*[^*]+\*$/.test(part) ? h('em', {}, part.slice(1, -1)) : part.replace(/∗/g, '*')));

export const picture = ({ src, width, height, alt }, props = {}) => h('img', { src: ROOT + src, width, height, alt, loading: 'lazy', decoding: 'async', ...props });

/** A drawing on the page. Selecting it opens it larger. `look` is given the drawing. */
export function drawing(art, look, extra) {
  const shape = art.width / art.height;
  const tall = shape < 0.62 ? ' is-tall' : shape > 1.9 ? ' is-long' : '';
  const figure = h('figure', { class: `art is-${art.layout ?? 'plate'}${tall}`, 'data-enter': art.enter ?? null },
    h('button', { type: 'button', class: 'art-open', onclick: () => look(art) }, h('span', { class: 'sr' }, 'Look closer: '), picture(art)), extra);
  // The stylesheet keeps the right space for a picture from these, so that nothing moves when it loads.
  figure.style.setProperty('--w', art.width);
  figure.style.setProperty('--r', shape);
  return figure;
}

/** The quick moments of a passage, for Play to find when it arrives there: see js/reader/moments.js. */
export const MOMENTS = new WeakMap();

/** Words in the text that hide a small sketch. The sketch opens under the paragraph, or in the margin where there is one. */
function withGlimpses({ text, glimpses }, look) {
  let rest = [text];
  const sketches = [];
  const due = [];
  for (const art of glimpses) {
    const id = `sketch-${art.src.replace(/\W+/g, '-')}`;
    const sketch = h('div', { class: 'sketch', id, hidden: true }, drawing({ ...art, layout: 'sketch' }, look));
    const button = h('button', { type: 'button', class: 'glimpse', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      sketch.hidden = !open;
    } }, art.on);
    sketches.push(sketch);
    if (art.moment) due.push({ moment: art.moment, art, words: button });
    rest = rest.flatMap((part) => {
      if (typeof part !== 'string' || !part.includes(art.on)) return [part];
      const at = part.indexOf(art.on);
      return [part.slice(0, at), button, part.slice(at + art.on.length)];
    });
  }
  const line = h('p', { 'data-line': '', 'data-say': say(text) }, rest.map((part) => (typeof part === 'string' ? emphasis(part) : part)));
  MOMENTS.set(line, due);
  return h('div', { class: 'with-sketch' }, line, sketches);
}

/** Lucky's coin. It can be flipped, and it lands on either face. */
function coin([lady, glass]) {
  let turns = 0;
  const said = h('span', { class: 'sr', role: 'status' });
  const disc = h('span', { class: 'coin-disc' }, picture(lady, { alt: '' }), picture(glass, { alt: '' }));
  const button = h('button', { type: 'button', class: 'coin', 'aria-label': 'Flip the coin', onclick: () => {
    turns += 4 + Math.round(Math.random());
    disc.style.setProperty('--turns', turns);
    button.classList.remove('is-tossed');
    void button.offsetWidth; // so that the toss can begin again
    button.classList.add('is-tossed');
    said.textContent = `It lands on ${(turns % 2 ? glass : lady).alt}.`;
  } }, disc);
  return h('div', { class: 'coin-table' }, button, said);
}

const verse = (lines) => lines.map((line) => [h('span', { class: 'line' }, emphasis(line)), ' ']);

/**
 * A painting that fills the window and holds still while its lines of the story pass over it. The stylesheet
 * moves the camera with the scroll: `camera` is the way it goes, and `at` is the point it goes to or comes from.
 * `lit` stands a cut-out drawing in a pool of light in the dark, and says what kind of light it is.
 * `film` gives it depth and a shot for each line, and js/reader/film.js then moves a real camera through it.
 * With movement turned off, it is a picture with its text underneath. It may have no lines, and only be looked at.
 * With a `moment`, Play asks for something quick there, and the painting comes alive (js/reader/moments.js).
 */
function panorama({ stage: art, lines, moment, ambience, camera = 'across', at = [50, 50], paper, lit, rest, film }, look) {
  const aside = lit && art.width < art.height * 1.5; // narrow enough to stand beside its words on a wide screen
  const cues = film && (film.cuts ? cutLines(lines, film.cuts) : lines.map((line) => [line]));
  // A film that ends close on something shows the whole painting first, and every other one shows it last.
  const early = film && film.shots.reduce((zoom, shot) => shot.zoom ?? zoom, 1) > 1;
  const node = h('div', { class: `panorama ${art.width > art.height ? 'is-broad' : 'is-high'}${paper ? ' is-paper' : ''}${lit ? ' is-lit' : ''}${aside ? ' is-aside' : ''}${lines.length ? '' : ' is-silent'}${film ? ' is-film' : ''}${early ? ' is-whole-first' : ''}${film?.air ? ' has-air' : ''}`, 'data-film': film ? JSON.stringify({ ...film, cuts: undefined, paper: Boolean(paper || lit), depth: ROOT + film.depth }) : null, 'data-camera': camera, 'data-light': lit ?? null },
    h('div', { class: 'panorama-view' }, drawing({ ...art, layout: 'panorama' }, look), ambience && h('canvas', { class: 'weather', 'aria-hidden': 'true', 'data-ambience': ambience })),
    h('div', { class: 'panorama-lines' }, lines.map((line, index) => {
      const words = Array.isArray(line) ? verse(line) : emphasis(line);
      return h('p', { class: Array.isArray(line) ? 'stanza' : null, 'data-line': '', 'data-say': film ? null : say(spoken(line)) }, film ? cues[index].map((cut) => [h('span', { class: 'cue', 'data-say': say(spoken(cut)) }, h('span', { class: 'caption' }, Array.isArray(cut) ? verse(cut) : emphasis(cut))), ' ']) : words);
    })),
    // Where the words have gone and the whole painting is seen. Play rests here.
    h('div', { class: 'panorama-end', 'aria-hidden': 'true', 'data-hold': rest ?? null, 'data-arrive': 'slow' }));
  if (moment) MOMENTS.set(node.querySelector('.art'), [{ moment, painting: node }]);
  if (film) node.style.setProperty('--after', film.shots.length - 1 - cues.flat().length); // how many shots come after the words
  node.style.setProperty('--x', `${at[0]}%`);
  node.style.setProperty('--y', `${at[1]}%`);
  return node;
}

/** Long lines are read a phrase at a time. Each phrase in `cuts` begins a new caption, and no word is changed. */
export function cutLines(lines, cuts) {
  let rest = [...cuts];
  return lines.map((line) => {
    if (Array.isArray(line)) { // a stanza is cut between its lines
      const stanzas = [[]];
      for (const each of line) {
        if (rest.length && stanzas.at(-1).length && each.startsWith(rest[0])) { stanzas.push([]); rest = rest.slice(1); }
        stanzas.at(-1).push(each);
      }
      return stanzas;
    }
    const parts = [];
    let left = line;
    while (rest.length && left.indexOf(rest[0], 1) > 0) {
      const at = left.indexOf(rest[0], 1);
      const inside = left.slice(0, at).split('*').length % 2 === 0 ? '*' : ''; // cut in the middle of italics, so both halves have them
      parts.push(left.slice(0, at).trimEnd() + inside);
      left = inside + left.slice(at);
      rest = rest.slice(1);
    }
    return [...parts, left];
  });
}

/** Pebbles in a row, one for each person who came to a wall and was not let in. */
const pebbles = (count) => h('div', { class: 'pebbles', 'aria-hidden': 'true' }, Array.from({ length: count }, () => h('i', { class: 'pebble' })));

/** One block of a story, as described in the README. */
export function block(each, look) {
  const node = shape(each, look);
  // Timing for Play, set by hand: how long to rest here, in seconds, and how the page arrives.
  const timed = node.matches('[data-line], .art') ? node : node.querySelector('.art.is-panorama') ?? node.querySelector('[data-line], .art') ?? node;
  if (each.hold) timed.dataset.hold = each.hold;
  if (each.arrive) timed.dataset.arrive = each.arrive;
  if (each.effect) timed.dataset.effect = each.effect;
  if (each.lastEffect) node.querySelector('p:last-child').dataset.effect = each.lastEffect;
  // Two points of light in the corner of the room. The higher the number, the harder they are to miss.
  if (each.glint) { const glint = h('i', { class: 'glint', 'aria-hidden': 'true' }); glint.style.setProperty('--seen', each.glint / 6); timed.prepend(glint); }
  if (each.pebble) timed.prepend(h('i', { class: 'pebble', 'aria-hidden': 'true' }));
  return node;
}

function shape(each, look) {
  if (typeof each === 'string') return h('p', { 'data-line': '', 'data-say': say(each) }, emphasis(each));
  if (each.art) return drawing(each.art, look);
  if (each.stage) return panorama(each, look);
  if (each.verse) return h('p', { class: 'stanza', 'data-line': '', 'data-say': say(spoken(each.verse)) }, verse(each.verse));
  if (each.glimpses) return withGlimpses(each, look);
  if (each.pebbles) return pebbles(each.pebbles);
  if (each.coin) return coin(each.coin);
  if (each.sign) return h('p', { class: 'sign', 'data-line': '', 'data-say': say(each.label) }, h('span', { 'aria-hidden': 'true' }, each.sign), h('span', { class: 'sr' }, each.label));
  return h('p', { class: ['voice', 'beat', 'shout'].find((way) => each[way]) ?? null, 'data-line': '', 'data-say': say(each.text) }, emphasis(each.text));
}
