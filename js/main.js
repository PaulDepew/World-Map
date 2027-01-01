import { $ } from './core/dom.js';
import { loadAtlas } from './core/atlas.js';
import { createCard } from './map/card.js';
import { createMap } from './map/map.js';
import { createTable } from './map/table.js';
import { createPanel } from './ui/panel.js';
import { createSearch } from './ui/search.js';
import { whispers } from './ui/whispers.js';
import { createKit } from './views/kit.js';
import { createViews } from './views/index.js';
import { parseRoute, routeTo, sameAside } from './core/router.js';

const HOME_TITLE = document.title;
const NAMED = ['place', 'region', 'house', 'lore', 'story'];
const ALONE = ['story', 'stories', 'encyclopedia']; // pages that never have another unfolded beside them
const SECTION = { house: 'houses', lore: 'encyclopedia', kingdom: 'encyclopedia', story: 'stories', place: 'index', region: 'index' };

function fail(error) {
  console.error(error);
  const notice = $('#notice');
  notice.textContent = location.protocol === 'file:'
    ? 'The atlas has to be opened from a web server. Run “npm start” in this folder, or visit the published site.'
    : 'The atlas could not be loaded. Check your connection and reload the page.';
  notice.hidden = false;
}

function start(atlas) {
  const card = createCard(atlas);
  const world = createMap(atlas, card);
  const table = createTable(world);
  const kit = createKit(atlas);
  const panel = createPanel(createViews(atlas, kit));
  let reader = null; // fetched with the first story, once
  let loading = null;
  const live = $('#live');
  createSearch(atlas);
  whispers();
  let last = parseRoute('');

  async function read(route) {
    loading ??= import('./reader/reader.js').then(({ createReader }) => { reader = createReader(atlas, kit); }).catch((error) => { loading = null; throw error; });
    await loading;
    return last === route && reader.show(route, () => last === route);
  }

  // #/travel/… carries a character from the quizzes. It is taken out of the address at once, so that it only arrives once.
  function welcome() {
    const line = location.hash.match(/^#\/travel\/([^/#]{1,900})$/)?.[1];
    if (!line) return;
    history.replaceState(null, '', `${location.pathname}${location.search}#/`);
    table.travel(line);
  }

  function navigate() {
    welcome();
    const route = parseRoute();
    // Drop anything in the address that does not name something real.
    if (NAMED.includes(route.view) && !atlas.get(route.view, route.id)) { route.view = route.aside ? 'chronicle' : null; route.id = null; }
    if (route.view === 'encyclopedia' && !atlas.category(route.id)) route.id = null;
    if (!NAMED.includes(route.view) && route.view !== 'encyclopedia') route.id = null;
    if (route.part && !(route.part <= atlas.get('story', route.id)?.parts.length && route.part > 0)) route.part = null;
    if (route.aside && (ALONE.includes(route.view) || !atlas.get(route.aside.kind, route.aside.id))) route.aside = null;

    if (route.view === 'story') {
      const story = atlas.story.get(route.id);
      panel.render(parseRoute(''));
      document.title = `${story.title} | Aeterno`;
      last = route;
      read(route).then((shown) => { if (shown) live.textContent = `${story.title} opened`; }, fail);
      return;
    }
    reader?.hide();
    const title = panel.render(route);
    document.title = title ? `${title} | Aeterno` : HOME_TITLE;
    for (const link of document.querySelectorAll('.nav a')) {
      const here = link.getAttribute('href') === `#/${SECTION[route.view] ?? route.view}`;
      if (here) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    }
    const onMap = ['place', 'region'].includes(route.view);
    const moved = route.view !== last.view || route.id !== last.id;
    if (moved || !sameAside(route.aside, last.aside)) {
      world.makeRoom(true);
      if (moved) world.select(onMap ? route.view : null, onMap ? atlas.get(route.view, route.id) : null);
      else world.makeRoom(false);
    }
    if (!route.view && ['place', 'region'].includes(last.view)) world.focusTarget(last.view, last.id);
    last = route;
    table.show();
  }

  addEventListener('hashchange', navigate);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !last.view || document.querySelector('dialog[open], [popover]:popover-open')) return;
    location.hash = last.view === 'story' ? '#/stories' : last.aside ? routeTo({ view: last.view, id: last.id }) : routeTo();
  });
  navigate();
  document.documentElement.dataset.ready = 'true';
}

loadAtlas().then(start).catch(fail);
