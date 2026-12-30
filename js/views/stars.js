import { h, svg } from '../core/dom.js';
import { look } from '../core/look.js';
import { openFolio, tryName } from '../core/seal.js';
import { runeNumbers, toRunes } from '../core/runes.js';
import { recall, remember } from '../core/store.js';
import { decipher, runePage, sigilOf, unlock } from './sigil.js';

const opened = () => { const saved = recall('folios', {}); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; };
const points = (line) => line.map((point) => point.join(',')).join(' ');

/** The chart of the Sealed Folios, and under it whichever star was chosen, with the folio that lies beneath it. */
export async function starChart(place) {
  const response = await fetch('data/stars.json');
  if (!response.ok) throw new Error(`data/stars.json returned ${response.status}`);
  const { width, height, dust, stars } = await response.json();
  let shown = 0; // the folio asked for last, so that a slow one cannot land on another's page

  const lights = { white: '#eef4ff', green: '#74e8a0', red: '#ff8573', amber: '#ffbe6b' };
  const sky = svg('svg', { viewBox: `0 0 ${width} ${height}`, class: 'sky', 'aria-hidden': 'true' },
    svg('defs', {}, ...Object.entries(lights).map(([name, color]) => svg('radialGradient', { id: `glow-${name}` }, ...[[0, 0.95], [0.12, 0.5], [0.4, 0.14], [1, 0]].map(([offset, opacity]) => svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }))))),
    svg('circle', { class: 'sky-dome', cx: width / 2, cy: height / 2, r: 484 }), svg('circle', { class: 'sky-rim', cx: width / 2, cy: height / 2, r: 494 }));
  sky.append(svg('g', { class: 'dust' }, ...dust.map(([cx, cy, r]) => svg('circle', { cx, cy, r }))));
  const groups = new Map();
  for (const star of stars.filter(({ label }) => label)) {
    const all = [...star.points, ...star.lines.flat()];
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs) - 20, Math.min(...ys) - 18];
    const group = svg('g', { class: `constellation is-${star.state.toLowerCase().replace(/ /g, '-')}` },
      ...(star.points.length ? [svg('rect', { x: left, y: top, width: Math.max(...xs) + 20 - left, height: Math.max(...ys) - top + 20 })] : []),
      ...(star.points.length ? [] : star.lines.map((line) => svg('polyline', { points: points(line), class: 'river' }))),
      ...star.lines.map((line) => svg('polyline', { points: points(line) })),
      ...star.points.flatMap(([cx, cy, size, color = 'white'], at) => [
        svg('circle', { cx, cy, r: size * 6.5, class: `halo beat-${(at + cx) % 5}`, fill: `url(#glow-${color})` }),
        svg('circle', { cx, cy, r: size * 0.62, class: 'core', fill: lights[color] })]));
    const label = svg('text', { x: star.label[0], y: star.label[1], 'text-anchor': 'middle' });
    label.textContent = star.name;
    group.append(label);
    group.addEventListener('click', () => choose(star, true));
    groups.set(star.id, group);
    // A star answers wherever its own box is. The road has no box, and lies under all of them.
    if (star.points.length) sky.append(group); else sky.querySelector('.dust').after(group);
  }

  const buttons = new Map(stars.map((star) => [star.id, h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => choose(star, true) }, star.name)]));
  const card = h('section', { class: 'star-card', tabindex: '-1', 'aria-labelledby': 'star-name' });
  const mark = () => { const open = opened(); for (const [id, button] of buttons) button.classList.toggle('is-open', Object.hasOwn(open, id)); for (const [id, group] of groups) group.classList.toggle('is-open', Object.hasOwn(open, id)); };

  async function picture({ blob, alt, caption }) {
    const image = await createImageBitmap(blob);
    const draw = () => { const canvas = h('canvas', { role: 'img', 'aria-label': alt, width: image.width, height: image.height }); canvas.getContext('2d').drawImage(image, 0, 0); return canvas; };
    return h('figure', { class: 'figure is-tall' }, h('button', { type: 'button', class: 'figure-open', onclick: () => look(draw()) }, h('span', { class: 'sr' }, 'Look closer: '), draw()), h('figcaption', {}, caption));
  }

  async function reveal(star, key, folio, turn, lock) {
    const page = await openFolio(star.id, key);
    const pictures = await Promise.all(page.pictures.map(picture));
    if (turn !== shown) return null;
    if (lock) await unlock(lock);
    if (turn !== shown) return null;
    const name = h('h4', { class: 'folio-name', tabindex: '-1' }, page.name);
    const leaf = h('div', { class: 'folio-page' },
      name, h('p', { class: 'kindline' }, page.title),
      pictures[0],
      h('dl', { class: 'stats' }, page.rows.map(([term, value]) => h('div', {}, h('dt', {}, `${term}.`), ' ', h('dd', {}, value)))),
      h('div', { class: 'body' }, page.body.map((text) => h('p', {}, text))),
      pictures.slice(1),
      page.ask.length > 0 && [h('h5', {}, 'Not recorded'), page.ask.map((text) => h('p', { class: 'told' }, text))],
      h('p', { class: 'actions' }, h('button', { type: 'button', class: 'button', onclick: () => { const { [star.id]: gone, ...rest } = opened(); remember('folios', gone ? rest : opened()); mark(); choose(star, true); } }, 'Seal it again')));
    folio.classList.remove('is-sealed');
    folio.replaceChildren(leaf);
    decipher(leaf, lock ? 3200 : 700);
    return name;
  }

  function sealed(star, folio, turn) {
    const answer = h('p', { class: 'answer', role: 'status' });
    const input = h('input', { type: 'text', id: 'star-word', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: '60' });
    const button = h('button', { type: 'submit' }, 'Speak');
    const form = h('form', { class: 'speak', onsubmit: async (event) => {
      event.preventDefault();
      if (button.disabled || !input.value.trim()) return;
      button.disabled = true;
      lock.classList.remove('is-wrong');
      lock.classList.add('is-listening');
      answer.textContent = 'Listening…';
      try {
        const key = await tryName(input.value, star.seal);
        if (turn !== shown) return;
        if (!key) { lock.classList.add('is-wrong'); answer.textContent = 'The seal holds.'; input.select(); return; }
        answer.textContent = 'It opens.';
        const name = await reveal(star, key, folio, turn, lock);
        if (!name) return;
        remember('folios', { ...opened(), [star.id]: key });
        mark();
        name.focus({ preventScroll: true });
      } catch (error) { console.warn(error); answer.textContent = 'Not reached. Try again.'; } finally { button.disabled = false; lock.classList.remove('is-listening'); }
    } }, h('label', { for: 'star-word' }, 'Its true name'), input, button, answer);
    const lock = h('div', { class: 'lock' }, sigilOf(star), form);
    folio.classList.add('is-sealed');
    folio.replaceChildren(...runePage(star, stars.indexOf(star), lock));
  }

  function choose(star, byHand) {
    shown += 1;
    for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(id === star.id));
    for (const [id, group] of groups) group.classList.toggle('is-chosen', id === star.id);
    const folio = h('div', { class: 'folio' });
    card.replaceChildren(h('h3', { id: 'star-name' }, star.name), h('p', { class: 'kindline' }, `${star.state}.`), h('p', {}, star.says), folio);
    const key = opened()[star.id];
    if (!star.seal) folio.append(h('p', {}, 'The folio under this star is not on the shelf. Somebody has left a note in its place, and all that it says is “Back soon”.'), h('p', { class: 'cipher-name', 'aria-hidden': 'true' }, toRunes('Back soon')), h('p', { class: 'sr' }, `The note is in runes. As numbers it reads ${runeNumbers(toRunes('Back soon'))}.`));
    else if (typeof key === 'string') reveal(star, key, folio, shown).catch((error) => { console.warn(error); sealed(star, folio, shown); });
    else sealed(star, folio, shown);
    if (byHand) { card.scrollIntoView({ block: 'start' }); card.focus({ preventScroll: true }); }
  }

  mark();
  place.replaceChildren(
    h('div', { class: 'sky-frame' }, sky),
    h('ul', { class: 'star-list', 'aria-label': 'The sealed folios' }, stars.map(({ id }) => h('li', {}, buttons.get(id)))),
    card);
}
