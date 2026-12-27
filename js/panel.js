import { $, h, svg, isNarrow } from './dom.js';
import { routeTo } from './router.js';

/** The sidebar: an entry on the right, and a tale that unfolds beside it. */
export function createPanel(views) {
  const panel = $('#panel');
  const entry = $('#entry');
  const tale = $('#tale');
  const live = $('#live');
  let shown = { view: null, id: null, tale: null };

  // The map furniture and hover card keep clear of the space the panel covers.
  function cover(width) {
    document.body.dataset.panelWidth = width;
    document.body.style.setProperty('--covered', `${width}px`);
  }

  // A full-height sheet hides the map, so the map leaves the tab order until it is back in view.
  function setTall(tall) {
    panel.classList.toggle('is-tall', tall);
    $('#stage').inert = tall && isNarrow();
  }
  matchMedia('(max-width: 860px)').addEventListener('change', () => {
    setTall(panel.classList.contains('is-tall') && !panel.hidden);
    cover(panel.hidden || isNarrow() ? 0 : panel.offsetWidth);
  });

  const closeButton = (label, action) => h('button', { type: 'button', class: 'close', 'aria-label': label, onclick: action },
    svg('svg', { viewBox: '0 0 18 18', 'aria-hidden': 'true' }, svg('path', { d: 'M3 3l12 12M15 3L3 15' })));

  /** The bar stays put while the leaf scrolls, so closing is always one click away. */
  function topBar(title, close, back) {
    return h('div', { class: 'leaf-bar' }, back, h('span', { class: 'leaf-title', 'aria-hidden': 'true' }, title), close);
  }
  for (const leaf of [entry, tale]) leaf.addEventListener('scroll', () => leaf.classList.toggle('is-scrolled', leaf.scrollTop > 40), { passive: true });

  function fill(leaf, nodes) {
    leaf.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
    leaf.scrollTop = 0;
    leaf.classList.remove('is-scrolled');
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
      const sameTale = route.tale === shown.tale;
      if (!route.view) {
        panel.hidden = true;
        setTall(false);
        shown = route;
        cover(0);
        return null;
      }
      const page = views[route.view](route);
      const story = route.tale && views.tale(route);
      if (!sameEntry || !sameTale) {
        const scroll = sameEntry ? entry.scrollTop : 0;
        const focusInEntry = sameEntry && entry.contains(document.activeElement);
        if (sameEntry) {
          for (const link of entry.querySelectorAll('.link[href]')) {
            const on = Boolean(route.tale) && link.getAttribute('href') === routeTo(route);
            if (on) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
          }
          entry.scrollTop = scroll;
        } else {
          fill(entry, [topBar(page.title, closeButton('Close entry', () => { location.hash = routeTo(); })), page.nodes]);
        }
        if (!sameTale) {
          if (story) {
            const leave = () => { location.hash = routeTo({ view: route.view, id: route.id }); };
            fill(tale, [topBar(story.title, closeButton('Close tale', leave), h('button', { type: 'button', class: 'button back', onclick: leave }, `Back to ${page.title}`)), story.nodes]);
          } else if (tale.contains(document.activeElement) || !focusInEntry) {
            const opener = [...entry.querySelectorAll('.link[href]')].find((link) => link.getAttribute('href') === routeTo(shown));
            setTimeout(() => (opener ?? entry).focus({ preventScroll: !isNarrow() }));
          }
        }
      }
      panel.hidden = false;
      tale.hidden = !story;
      panel.classList.toggle('has-tale', Boolean(story));
      if (story && isNarrow()) setTall(true);
      if (!sameEntry && !story) setTall(isNarrow() && !['place', 'region'].includes(route.view));
      cover(isNarrow() ? 0 : panel.offsetWidth);

      if (!sameEntry && page.target) {
        const target = document.getElementById(page.target);
        target?.scrollIntoView({ block: 'start' });
      }
      if (story && !sameTale) tale.focus({ preventScroll: true });
      else if (!sameEntry) entry.focus({ preventScroll: true });
      const title = story ? story.title : page.title;
      live.textContent = `${title} opened`;
      shown = route;
      return title;
    },
  };
}
