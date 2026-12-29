import { $, h, formatNumber } from '../core/dom.js';
import { gridRef } from '../core/atlas.js';
import { routeTo } from '../core/router.js';

// How long the pointer must rest before a summary opens, in milliseconds.
const REST = { place: 260, region: 480 };
const REST_WHILE_OPEN = 180;

/** The small summary that appears beside a place while it is hovered or focused. */
export function createCard(atlas) {
  const card = $('#card');
  const stage = $('#stage');
  let timer = 0;
  let waiting = null;
  let current = null;
  let pointer = '';
  let dismissedAt = null;

  const fact = (term, value) => (value ? [h('dt', {}, term), h('dd', {}, value)] : []);

  function content(type, item) {
    const house = item.house && atlas.house.get(item.house);
    const isPlace = type === 'place';
    const [x, y] = isPlace ? [item.x, item.y] : atlas.center(item);
    const place = isPlace
      ? `${atlas.kind(item)}, ${atlas.region.get(item.region).name}`
      : item.type === 'water' ? 'Waters of the world' : 'Region';
    const realm = item.type === 'water' ? '' : atlas.realm(item).short;
    const trades = (isPlace ? item.trades : item.industry)?.slice(0, 3).join(', ');
    const cities = isPlace ? '' : atlas.placesIn(item.id).slice(0, 4).map((city) => city.name).join(', ');
    const tales = item.tales?.length ?? 0;
    const facts = [
      ...fact('Location', [`Grid ${gridRef(x, y)}`, realm].filter(Boolean).join(', ')),
      ...fact('Population', item.pop && formatNumber(item.pop)),
      ...fact('House', house && `${house.name}${house.motto ? `, “${house.motto}”` : ''}`),
      ...fact('Settlements', cities),
      ...fact(isPlace ? 'Trades' : 'Industry', trades),
    ];
    return [
      h('div', { class: 'card-head' },
        isPlace && h('img', { src: atlas.sigil(item), alt: item.arms ? `Arms: ${item.arms}` : 'No arms recorded', width: 54, height: 62 }),
        h('div', {}, h('p', { class: 'card-name' }, item.name), h('p', { class: 'card-sub' }, place))),
      h('p', { class: 'card-lead' }, item.lead ?? item.arms ?? 'Its story is still being written.'),
      h('dl', {}, facts),
      h('p', { class: 'card-more' }, atlas.isStub(item) ? 'Entry in process.' : tales ? `Select for the full entry and ${tales === 1 ? 'one history' : `${tales} histories`}.` : 'Select for the full entry.'),
    ];
  }

  function position({ x, y }, clearance) {
    const { width, height } = card.getBoundingClientRect();
    const stageWidth = stage.clientWidth - (document.body.dataset.panelWidth | 0);
    const gap = clearance + 12;
    let left = x + gap;
    if (left + width > stageWidth - 12) left = x - gap - width;
    if (left < 12) left = Math.min(Math.max(12, x - width / 2), Math.max(12, stageWidth - width - 12));
    const fitsBeside = left >= x + clearance || left + width <= x - clearance;
    let top = fitsBeside ? y - 46 : y + gap;
    if (!fitsBeside && top + height > stage.clientHeight - 12) top = y - gap - height;
    top = Math.min(Math.max(12, top), Math.max(12, stage.clientHeight - height - 12));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  }

  function hide() {
    clearTimeout(timer);
    clearTimeout(waiting?.timer);
    waiting = null;
    current?.onHide?.();
    current = null;
    card.hidden = true;
    card.classList.remove('is-leaving');
  }

  const api = {
    show(type, item, point, { clearance = 16, onHide } = {}) {
      clearTimeout(timer);
      clearTimeout(waiting?.timer);
      waiting = null;
      card.classList.remove('is-leaving');
      if (current?.item !== item) {
        current?.onHide?.();
        card.replaceChildren(...content(type, item).filter(Boolean));
      }
      current = { type, item, onHide };
      card.hidden = false;
      position(point, clearance);
    },
    /** Open once the pointer comes to rest on something. Passing over it does nothing. */
    consider(type, item, { clientX, clientY }, open) {
      if (dismissedAt === `${clientX},${clientY}`) return;
      if (current?.item === item) { clearTimeout(timer); card.classList.remove('is-leaving'); return; }
      if (waiting?.item === item && Math.hypot(clientX - waiting.x, clientY - waiting.y) < 5) return;
      clearTimeout(waiting?.timer);
      waiting = { item, x: clientX, y: clientY, timer: setTimeout(open, current ? REST_WHILE_OPEN : REST[type]) };
    },
    /** After Escape or a move of the map, stay quiet until the pointer itself moves again. */
    quiet() { dismissedAt = pointer; hide(); },
    hideSoon() {
      clearTimeout(waiting?.timer);
      waiting = null;
      clearTimeout(timer);
      if (!current) return;
      timer = setTimeout(() => {
        card.classList.add('is-leaving');
        timer = setTimeout(hide, 140);
      }, 200);
    },
    hide,
  };

  // The pointer may travel onto the card without losing it, and Escape always dismisses it.
  card.addEventListener('pointerenter', () => { clearTimeout(timer); card.classList.remove('is-leaving'); });
  card.addEventListener('pointerleave', api.hideSoon);
  card.addEventListener('click', () => { if (current) { location.hash = routeTo({ view: current.type, id: current.item.id }); hide(); } });
  document.addEventListener('pointermove', ({ clientX, clientY }) => { pointer = `${clientX},${clientY}`; }, { capture: true, passive: true });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !card.hidden) { api.quiet(); event.stopImmediatePropagation(); }
  }, true);
  return api;
}
