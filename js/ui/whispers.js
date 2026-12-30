import { calmMotion, h } from '../core/dom.js';
import { toRunes } from '../core/runes.js';
import { recall, remember } from '../core/store.js';

const WAKES = 30; // clicks, scrolls and keys before the first word turns
const FULL = 500; // and before they turn as often as they ever will
const WHERE = ['#entry p:not(.sr)', '#entry .plain li', '#tale p', '#reader .book .column > p'];
const AVOID = 'a, button, em, .scrap, .folio, .process, .foot, [aria-hidden]';
const LASTS = 5000; // the same as in css/panel.css
const GROWS = 1.5;

/**
 * The longer somebody reads, the more often a word on the page turns into its runes for a moment, and then back.
 * It is the slow way to learn what each rune means. Readers who have asked for less movement never see it.
 */
export function whispers() {
  let uses = Number(recall('uses', 0)) || 0;
  let since = 0; // what has been done since a word last turned
  let ready = 0;
  let scrolled = 0;
  const known = new Map(); // how often each letter has been shown, so that the rarer ones get their turn

  const use = () => { uses += 1; since += 1; if (uses % 10 === 0) remember('uses', uses); };
  for (const kind of ['click', 'keydown']) document.addEventListener(kind, use, { passive: true, capture: true });
  document.addEventListener('scroll', () => { if (performance.now() - scrolled > 900) { scrolled = performance.now(); use(); } }, { passive: true, capture: true });

  /** A few words that are on the screen now, in plain paragraphs. */
  function words() {
    const seen = [];
    const reader = document.body.dataset.reading !== undefined;
    for (const line of document.querySelectorAll(WHERE.join())) {
      if (reader !== Boolean(line.closest('#reader')) || line.closest(AVOID) || line.querySelector('.whisper')) continue;
      const box = line.getBoundingClientRect();
      if (!box.height || box.bottom < 80 || box.top > innerHeight - 20) continue;
      for (const node of line.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        for (const { 0: word, index } of node.data.matchAll(/(?<![\p{L}’'-])[A-Za-z]{4,11}(?![\p{L}’'-])/gu)) seen.push({ node, word, index });
      }
    }
    return seen;
  }

  const rarity = ({ word }) => new Set(word.toLowerCase()).size && Math.max(...Array.from(word.toLowerCase(), (letter) => 1 / (1 + (known.get(letter) ?? 0))));
  function turn({ node, word, index }) {
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + word.length);
    const box = range.getBoundingClientRect();
    if (box.top < 90 || box.bottom > innerHeight - 10) return false;
    // The word itself stays where it is, so nothing on the page moves and it can still be read aloud.
    const rune = h('span', { class: 'whisper-rune', 'aria-hidden': 'true' }, toRunes(word));
    const held = h('span', { class: 'whisper' }, h('span', { class: 'whisper-word' }, word), rune);
    range.deleteContents();
    range.insertNode(held);
    // Dark words mean a light page, where the glow has to be deeper to be seen.
    const [red, green, blue] = getComputedStyle(held).color.match(/[\d.]+/g).map(Number);
    rune.classList.toggle('is-dark', red * 0.3 + green * 0.59 + blue * 0.11 < 128);
    let page = held; // whatever color lies under the word goes under its runes as well, so that they can be read over other words
    while (page.parentElement && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(page).backgroundColor)) page = page.parentElement;
    rune.style.setProperty('--under', getComputedStyle(page).backgroundColor);
    const wide = rune.offsetWidth;
    if (wide > box.width) rune.style.setProperty('--fit', (box.width / wide).toFixed(3));
    // Opened out, it may be wider than its word, and must not run off the page.
    const edge = (held.closest('.leaf, #reader') ?? document.body).getBoundingClientRect();
    const reach = wide * GROWS / 2 + 12;
    const middle = box.left + box.width / 2;
    rune.style.setProperty('--aside', `${Math.round(Math.max(edge.left + reach - middle, 0) + Math.min(edge.right - reach - middle, 0))}px`);
    for (const letter of word.toLowerCase()) known.set(letter, (known.get(letter) ?? 0) + 1);
    setTimeout(() => { const line = held.parentNode; if (!line) return; held.replaceWith(word); line.normalize(); }, LASTS);
    return true;
  }

  setInterval(() => {
    const now = performance.now();
    if (uses < WAKES || since < 3 || now < ready || document.hidden || calmMotion() || recall('reading', {})?.motion === false) return;
    if (document.querySelector('#reader.is-playing, dialog[open]') || !getSelection().isCollapsed) return;
    const age = Math.min(1, uses / FULL);
    ready = now + (45000 - 30000 * age) * (0.7 + Math.random() * 0.6);
    since = 0;
    const all = words();
    for (let count = 1 + Math.floor(Math.random() * (1 + 2 * age)); count > 0 && all.length > 0; count -= 1) {
      const some = Array.from({ length: 5 }, () => all[Math.floor(Math.random() * all.length)]).sort((one, other) => rarity(other) - rarity(one));
      const chosen = some.find(({ node }) => node.isConnected);
      if (!chosen) break;
      turn(chosen);
      for (let at = all.length - 1; at >= 0; at -= 1) if (all[at].node === chosen.node) all.splice(at, 1); // its text has been cut in two
    }
  }, 2500);
}
