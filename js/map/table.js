// The living table: the same world in three dimensions. It is a page of its own in table/, and nothing of it
// is fetched until somebody asks for it. The two maps share one address, so whatever is open stays open.
import { $, h } from '../core/dom.js';
import { IMAGE } from '../core/atlas.js';
import { parseRoute, routeTo } from '../core/router.js';

const SCALE = 10; // pixels of the flat map to one unit of the table
const canDraw = () => { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return Boolean(gl); } catch { return false; } };

export function createTable({ map }) {
  const choice = $('#dimension');
  const [flat, deep] = choice.querySelectorAll('button');
  const stage = $('#stage');
  const panel = $('#panel');
  // It is made for a desktop: a wide screen, a mouse and a graphics card.
  const suits = matchMedia('(min-width: 861px) and (pointer: fine)');
  const offer = () => { choice.hidden = !suits.matches; if (!suits.matches) turn(false); };
  let frame = null;
  let ready = false;
  let on = false;
  let guest = null; // a traveler from the quizzes, waiting for the table to open

  const tell = (table, more = {}) => { if (ready) frame.contentWindow.postMessage({ table, ...more }, location.origin); };
  const room = () => tell('room', { right: panel.hidden ? 0 : panel.offsetWidth });

  function look() {
    const { lat, lng } = map.getCenter();
    const across = map.getBounds().getEast() - map.getBounds().getWest();
    tell('look', { x: (lng - IMAGE.left) / SCALE, z: (-lat - IMAGE.top) / SCALE, d: across / SCALE });
  }

  function show() {
    const { view, id } = parseRoute();
    room();
    tell('show', ['place', 'region'].includes(view) ? { view, id } : { view: null });
  }

  const usher = () => { if (guest !== null && ready) { tell('traveler', { line: guest }); guest = null; } };

  /** Somebody has come from a quiz with their character. Where the table cannot be drawn, they are given a link for a computer that can. */
  function travel(line) {
    if (canDraw() && suits.matches) { guest = line; turn(true); usher(); return; }
    const address = `${location.origin}${location.pathname}#/travel/${line}`;
    const said = h('p', { role: 'status' });
    const copy = async () => {
      try { await navigator.clipboard.writeText(address); said.textContent = 'Link copied.'; } catch { said.textContent = 'This browser did not allow copying. Press and hold the link to copy it.'; }
    };
    const dialog = h('dialog', { class: 'guest', 'aria-labelledby': 'guest-title', onclose: () => dialog.remove() },
      h('h2', { id: 'guest-title' }, 'Your traveler needs a bigger table'),
      h('p', {}, 'The living 3D map is made for a computer with a mouse and 3D graphics. Open this link on one, and your character will be waiting there.'),
      h('p', { class: 'guest-link' }, h('a', { href: address }, 'Your traveler’s link')),
      h('div', { class: 'guest-acts' }, h('button', { type: 'button', class: 'button', onclick: copy }, 'Copy the link'), h('button', { type: 'button', class: 'button', onclick: () => dialog.close() }, 'Explore the chart')),
      said);
    document.body.append(dialog);
    dialog.showModal();
  }

  function turn(next) {
    if (next === on) return;
    on = next;
    flat.setAttribute('aria-pressed', String(!on));
    deep.setAttribute('aria-pressed', String(on));
    stage.classList.toggle('on-table', on);
    for (const part of stage.querySelectorAll('.map, .tools, .card')) part.inert = on;
    if (on && !frame) {
      frame = document.createElement('iframe');
      frame.id = 'table';
      frame.title = 'The world in three dimensions';
      frame.src = 'table/index.html?atlas';
      stage.append(frame);
    }
    if (frame) frame.inert = !on;
    tell('rest', { on: !on });
    if (on) { look(); show(); }
  }

  addEventListener('message', ({ source, origin, data }) => {
    if (!frame || source !== frame.contentWindow || origin !== location.origin) return;
    if (data?.table === 'ready') { ready = true; tell('rest', { on: !on }); look(); show(); usher(); }
    if (data?.table === 'open' && on) location.hash = routeTo({ view: 'place', id: String(data.id) });
    if (data?.table === 'close' && on && ['place', 'region'].includes(parseRoute().view)) location.hash = routeTo();
  });
  flat.addEventListener('click', () => turn(false));
  deep.addEventListener('click', () => turn(true));
  suits.addEventListener('change', offer);
  if (canDraw()) offer();
  return { show, travel };
}
