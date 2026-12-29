import { h } from '../core/dom.js';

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

/** Words in the text that hide a small sketch. The sketch opens under the paragraph, or in the margin where there is one. */
function withGlimpses({ text, glimpses }, look) {
  let rest = [text];
  const sketches = [];
  for (const art of glimpses) {
    const id = `sketch-${art.src.replace(/\W+/g, '-')}`;
    const sketch = h('div', { class: 'sketch', id, hidden: true }, drawing({ ...art, layout: 'sketch' }, look));
    const button = h('button', { type: 'button', class: 'glimpse', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => {
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));
      sketch.hidden = !open;
    } }, art.on);
    sketches.push(sketch);
    rest = rest.flatMap((part) => {
      if (typeof part !== 'string' || !part.includes(art.on)) return [part];
      const at = part.indexOf(art.on);
      return [part.slice(0, at), button, part.slice(at + art.on.length)];
    });
  }
  return h('div', { class: 'with-sketch' }, h('p', { 'data-line': '' }, rest.map((part) => (typeof part === 'string' ? emphasis(part) : part))), sketches);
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

/**
 * A painting that fills the window and holds still while its lines of the story pass over it. The stylesheet
 * moves the picture with the scroll. With movement turned off, it is a picture with its text underneath.
 */
function panorama({ stage: art, lines, ambience }, look) {
  return h('div', { class: `panorama ${art.width > art.height ? 'is-broad' : 'is-high'}` },
    h('div', { class: 'panorama-view' }, drawing({ ...art, layout: 'panorama' }, look), ambience && h('canvas', { class: 'weather', 'aria-hidden': 'true', 'data-ambience': ambience })),
    h('div', { class: 'panorama-lines' }, lines.map((line) => h('p', { 'data-line': '' }, emphasis(line)))));
}

/** One block of a story, as described in the README. */
export function block(each, look) {
  const node = shape(each, look);
  // Timing for Play, set by hand: how long to rest here, in seconds, and how the page arrives.
  const timed = node.matches('[data-line], .art') ? node : node.querySelector('[data-line], .art');
  if (each.hold) timed.dataset.hold = each.hold;
  if (each.arrive) timed.dataset.arrive = each.arrive;
  if (each.rest) node.querySelector('p:last-child').dataset.hold = each.rest;
  return node;
}

function shape(each, look) {
  if (typeof each === 'string') return h('p', { 'data-line': '' }, emphasis(each));
  if (each.art) return drawing(each.art, look);
  if (each.stage) return panorama(each, look);
  if (each.verse) return h('p', { class: 'stanza', 'data-line': '' }, each.verse.map((line) => [h('span', { class: 'line' }, emphasis(line)), ' ']));
  if (each.glimpses) return withGlimpses(each, look);
  if (each.coin) return coin(each.coin);
  if (each.sign) return h('p', { class: 'sign', 'data-line': '' }, h('span', { 'aria-hidden': 'true' }, each.sign), h('span', { class: 'sr' }, each.label));
  return h('p', { class: ['voice', 'beat', 'shout'].find((way) => each[way]) ?? null, 'data-line': '' }, emphasis(each.text));
}
