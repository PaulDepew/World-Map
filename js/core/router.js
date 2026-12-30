/**
 * Every view has an address, so entries can be linked, bookmarked and reached with the Back button.
 *   #/place/dimans                     an entry
 *   #/place/dimans/tale/black-mage     an entry with a history unfolded beside it
 *   #/place/caervaryn/lore/oathbound   an entry with a page of the encyclopedia unfolded beside it
 *   #/encyclopedia/faiths              a category
 *   #/story/the-wall/3                 a story, opened at its third part
 *   #/story/the-wall/film-2            a story, opened at its second film
 */
const VIEWS = new Set(['place', 'region', 'house', 'lore', 'story', 'index', 'encyclopedia', 'stories', 'chronicle', 'houses', 'kingdom', 'about']);
const ASIDES = ['tale', 'lore'];

export function parseRoute(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return ''; }
  });
  const route = { view: null, id: null, part: null, film: null, aside: null };
  if (parts[0] === 'tale') parts.unshift('chronicle');
  if (!VIEWS.has(parts[0])) return route;
  route.view = parts[0];
  const at = parts.findIndex((part, index) => index > 0 && ASIDES.includes(part));
  if (at > 0) route.aside = { kind: parts[at], id: parts[at + 1] ?? null };
  if (at !== 1) route.id = parts[1] ?? null;
  if (route.view === 'story' && /^\d{1,2}$/.test(parts[2] ?? '')) route.part = Number(parts[2]);
  if (route.view === 'story' && /^film-\d{1,2}$/.test(parts[2] ?? '')) route.film = Number(parts[2].slice(5));
  return route;
}

export function routeTo({ view, id, part, aside } = {}) {
  const parts = [view, id, part, ...(aside ? [aside.kind, aside.id] : [])].filter((each) => each !== null && each !== undefined);
  return `#/${parts.map(encodeURIComponent).join('/')}`;
}

export const sameAside = (a, b) => a?.kind === b?.kind && a?.id === b?.id;
