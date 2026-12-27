import { $, h, formatNumber } from './dom.js';
import { gridRef } from './atlas.js';
import { routeTo } from './router.js';

/** The small summary that appears beside a place while it is hovered or focused. */
export function createCard(atlas) {
  const card = $('#card');
  const stage = $('#stage');
  let timer = 0;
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
      h('p', { class: 'card-more' }, atlas.isStub(item) ? 'Entry in process.' : tales ? `Select for the full entry and ${tales === 1 ? 'one tale' : `${tales} tales`}.` : 'Select for the full entry.'),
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
    current?.onHide?.();
    current = null;
    card.hidden = true;
  }

  const api = {
    show(type, item, point, { clearance = 16, onHide } = {}) {
      clearTimeout(timer);
      if (current?.item !== item) {
        current?.onHide?.();
        card.replaceChildren(...content(type, item).filter(Boolean));
      }
      current = { type, item, onHide };
      card.hidden = false;
      position(point, clearance);
    },
    /** After Escape, whatever lies under a resting pointer must not bring the card straight back. */
    isDismissed({ clientX, clientY }) { return dismissedAt === `${clientX},${clientY}`; },
    hideSoon() { clearTimeout(timer); timer = setTimeout(hide, 160); },
    hide,
  };

  // The pointer may travel onto the card without losing it, and Escape always dismisses it.
  card.addEventListener('pointerenter', () => clearTimeout(timer));
  card.addEventListener('pointerleave', api.hideSoon);
  card.addEventListener('click', () => { if (current) { location.hash = routeTo({ view: current.type, id: current.item.id }); hide(); } });
  document.addEventListener('pointermove', ({ clientX, clientY }) => { pointer = `${clientX},${clientY}`; }, { capture: true, passive: true });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !card.hidden) { dismissedAt = pointer; hide(); event.stopImmediatePropagation(); }
  }, true);
  return api;
}
