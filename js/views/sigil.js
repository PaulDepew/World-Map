import { calmMotion, h, svg } from '../core/dom.js';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const word = () => Array.from({ length: 2 + Math.floor(Math.random() * 8) }, () => pick(LETTERS)).join('');
const words = (count) => Array.from({ length: count }, word).join(' ');
const wait = (time) => new Promise((done) => { setTimeout(done, time); });
const turned = (count, draw) => Array.from({ length: count }, (_, at) => { const node = draw(at); node.setAttribute('transform', `rotate(${(360 / count) * at})`); return node; });

/** A page of runes. They are thrown at random and say nothing, so there is nothing here to work out. */
export function runePage() {
  const page = h('div', { class: 'cipher', 'aria-hidden': 'true' },
    h('p', { class: 'cipher-name' }, words(1)), h('p', {}, words(3)),
    h('div', { class: 'cipher-rows' }, h('p', {}, words(7)), h('p', {}, words(9))),
    [34, 46, 40, 44, 36].map((count) => h('p', {}, words(count))));
  if (calmMotion()) return page;
  const lines = [...page.querySelectorAll('p')];
  const stir = setInterval(() => {
    if (!page.isConnected) { clearInterval(stir); return; }
    if (document.hidden) return;
    for (let count = 0; count < 3; count += 1) {
      const line = pick(lines);
      const said = line.textContent.split(' ');
      const at = Math.floor(Math.random() * said.length);
      said[at] = Array.from(said[at], () => pick(LETTERS)).join(''); // the same length, so that the page keeps its shape
      line.textContent = said.join(' ');
    }
  }, 140);
  return page;
}

/** The seal itself: turning rings of runes around the star that it belongs to, with four bolts shot home. */
export function sigilOf({ id, lines, points }) {
  const circle = (r, extra) => svg('circle', { r, ...extra });
  const path = `ring-${id}`;
  const script = svg('text', {}, svg('textPath', { href: `#${path}`, textLength: 1060 }));
  script.firstChild.textContent = words(13);
  const web = Array.from({ length: 13 }, (_, at) => { const turn = (at * 5 * Math.PI) / 6 - Math.PI / 2; return `${(Math.cos(turn) * 148).toFixed(1)},${(Math.sin(turn) * 148).toFixed(1)}`; }).join(' ');
  const all = [...points, ...lines.flat()];
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const size = 270 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const place = ([x, y]) => [((x - middle[0]) * size).toFixed(1), ((y - middle[1]) * size).toFixed(1)];
  const drawn = (name) => svg('g', { class: name }, ...points.map((point) => { const [cx, cy] = place(point); return svg('circle', { cx, cy, r: point[2] * 1.7 }); }), ...lines.map((line) => svg('polyline', { points: line.map(place).join(' ') })));
  return svg('svg', { viewBox: '-205 -205 410 410', class: 'sigil', 'aria-hidden': 'true' },
    svg('defs', {}, svg('path', { id: path, d: 'M0 -171a171 171 0 1 1 -.01 0' })),
    circle(150, { class: 'sigil-wave' }),
    svg('g', { class: 'sigil-outer' }, circle(196), circle(164), script),
    svg('g', { class: 'sigil-web' }, svg('polyline', { points: web })),
    ...(all.length ? [drawn('sigil-star')] : []),
    svg('g', { class: 'sigil-inner' }, circle(136), ...turned(12, () => svg('path', { d: 'M0 -146l5 10l-5 10l-5 -10z' }))),
    circle(106, { class: 'sigil-face' }),
    ...(all.length ? [drawn('sigil-key')] : []),
    svg('g', { class: 'sigil-bolts' }, ...turned(4, () => svg('g', {}, svg('path', { d: 'M-24 -110a112 112 0 0 1 48 0l-9 26l-15 9l-15 -9z' }), svg('path', { class: 'sigil-pin', d: 'M0 -106l7 11l-7 11l-7 -11z' })))));
}

/** Draws the bolts, breaks the seal and gets out of the way. */
export async function unlock(lock) {
  lock.classList.remove('is-listening');
  lock.classList.add('is-open');
  await wait(calmMotion() ? 0 : 2100);
}

/** Turns a page from runes into words, from the top down. The words are real from the start, and only their letters change. */
export function decipher(page, time) {
  if (calmMotion()) return;
  const walk = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('button, .sr') && walk.currentNode.data.trim()) texts.push(walk.currentNode);
  const runes = [];
  const whole = texts.map((node) => {
    const parts = node.data.split(/(?<= )/).map((part) => { const span = h('span', { class: 'rune' }, part); runes.push(span); return span; });
    const held = h('span', {}, parts);
    node.replaceWith(held);
    return [held, node];
  });
  const start = performance.now();
  let read = 0;
  const step = (now) => {
    if (!page.isConnected) return;
    const until = Math.ceil(Math.min(1, (now - start) / time) * runes.length);
    for (; read < until; read += 1) runes[read].className = 'read';
    if (read < runes.length) { requestAnimationFrame(step); return; }
    setTimeout(() => { for (const [held, node] of whole) if (held.isConnected) held.replaceWith(node); }, 900); // once the last of the glow has gone
  };
  requestAnimationFrame(step);
}
