import { $, h, svg, isNarrow } from './dom.js';
import { routeTo, sameAside } from './router.js';

// How much room each kind of page is given on a wide screen.
const WIDTHS = { encyclopedia: 'wide', stories: 'wide', story: 'reader' };

/** The sidebar: an entry on the right, and a history or a page of the encyclopedia that unfolds beside it. */
export function createPanel(views) {
  const panel = $('#panel');
  const entry = $('#entry');
  const side = $('#tale');
  const live = $('#live');
  let shown = { view: null, id: null, part: null, aside: null };

  // A full-height sheet hides the map, so the map leaves the tab order until it is back in view.
  function setTall(tall) {
    panel.classList.toggle('is-tall', tall);
    $('#stage').inert = tall && isNarrow();
  }
  matchMedia('(max-width: 860px)').addEventListener('change', () => {
    setTall(panel.classList.contains('is-tall') && !panel.hidden);
    cover(panel.hidden || isNarrow() ? 0 : panel.offsetWidth);
  });

  // The map furniture and hover card keep clear of the space the panel covers.
  function cover(width) {
    document.body.dataset.panelWidth = width;
    document.body.style.setProperty('--covered', `${width}px`);
  }

  const closeButton = (label, action) => h('button', { type: 'button', class: 'close', 'aria-label': label, onclick: action },
    svg('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' }, svg('path', { d: 'M3 3l12 12M15 3L3 15' })));

  /** The bar stays put while the leaf scrolls, so closing is always one click away. */
  function topBar(title, close, back) {
    return h('div', { class: 'leaf-bar' }, back, h('span', { class: 'leaf-title', 'aria-hidden': 'true' }, title), close);
  }
  for (const leaf of [entry, side]) leaf.addEventListener('scroll', () => leaf.classList.toggle('is-scrolled', leaf.scrollTop > 40), { passive: true });

  function fill(leaf, nodes) {
    leaf.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
    leaf.scrollTop = 0;
    leaf.classList.remove('is-scrolled');
  }

  /** Bring one part of the open page to the top and move focus there. */
  function jump(target) {
    const node = target && document.getElementById(target);
    if (!node) return false;
    node.scrollIntoView({ block: 'start' });
    if (node.matches('[tabindex]')) node.focus({ preventScroll: true });
    return true;
  }

  entry.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const { view, id } = shown;
    const address = new URL(routeTo({ view, id }), location.href).href;
    try { await navigator.clipboard.writeText(address); button.textContent = 'Link copied'; } catch { button.textContent = 'Copying is blocked here. Use the address bar.'; }
  });

  // On phones the sheet grows to full height once someone starts reading.
  entry.addEventListener('scroll', () => { if (isNarrow() && entry.scrollTop > 24) setTall(true); }, { passive: true });

  return {
    render(route) {
      const sameEntry = route.view === shown.view && route.id === shown.id;
      const sameSide = sameAside(route.aside, shown.aside);
      const before = shown;
      if (!route.view) {
        panel.hidden = true;
        setTall(false);
        shown = route;
        cover(0);
        return null;
      }
      const page = views[route.view](route);
      const beside = route.aside && views[route.aside.kind](route, route.aside.id);

      if (sameEntry) {
        const open = route.aside && routeTo(route);
        for (const link of entry.querySelectorAll('.link[href]')) {
          if (link.getAttribute('href') === open) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
        }
      } else {
        panel.dataset.width = WIDTHS[route.view] ?? '';
        entry.classList.toggle('paper', route.view === 'story');
        fill(entry, [topBar(page.title, closeButton('Close entry', () => { location.hash = routeTo(); })), page.nodes]);
        page.load?.(() => shown === route || (shown.view === route.view && shown.id === route.id)).then((ready) => { if (ready && shown.part) jump(`part-${shown.part}`); });
      }
      if (!sameSide) {
        const leave = () => { location.hash = routeTo({ view: route.view, id: route.id }); };
        if (beside) {
          side.setAttribute('aria-label', route.aside.kind === 'tale' ? 'History' : 'Encyclopedia');
          fill(side, [topBar(beside.title, closeButton(route.aside.kind === 'tale' ? 'Close tale' : 'Close page', leave), h('button', { type: 'button', class: 'button back', onclick: leave }, `Back to ${page.title}`)), beside.nodes]);
        } else if (sameEntry) {
          const opener = [...entry.querySelectorAll('a[href]')].find((link) => link.getAttribute('href') === routeTo(before));
          setTimeout(() => (opener ?? entry).focus({ preventScroll: !isNarrow() }));
        }
      }
      panel.hidden = false;
      side.hidden = !beside;
      panel.classList.toggle('has-tale', Boolean(beside));
      if (beside && isNarrow()) setTall(true);
      if (!sameEntry && !beside) setTall(isNarrow() && !['place', 'region'].includes(route.view));
      cover(isNarrow() ? 0 : panel.offsetWidth);

      shown = route;
      if (beside && !sameSide) side.focus({ preventScroll: true });
      else if (!sameEntry) entry.focus({ preventScroll: true });
      if (!sameEntry && page.target) jump(page.target);
      if (sameEntry && route.part && route.part !== before.part) jump(`part-${route.part}`);
      const title = beside ? beside.title : page.title;
      live.textContent = `${title} opened`;
      return title;
    },
  };
}
