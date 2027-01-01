// The living table: the same world in three dimensions. It is a page of its own in table/, and nothing of it
// is fetched until somebody asks for it. The two maps share one address, so whatever is open stays open.
import { $ } from '../core/dom.js';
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
    if (data?.table === 'ready') { ready = true; tell('rest', { on: !on }); look(); show(); }
    if (data?.table === 'open' && on) location.hash = routeTo({ view: 'place', id: String(data.id) });
    if (data?.table === 'close' && on && ['place', 'region'].includes(parseRoute().view)) location.hash = routeTo();
  });
  flat.addEventListener('click', () => turn(false));
  deep.addEventListener('click', () => turn(true));
  suits.addEventListener('change', offer);
  if (canDraw()) offer();
  return { show };
}
