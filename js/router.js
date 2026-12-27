/**
 * Every view has an address, so entries can be linked, bookmarked and reached with the Back button.
 *   #/place/dimans            an entry
 *   #/place/dimans/tale/black-mage   an entry with a tale unfolded beside it
 */
const VIEWS = new Set(['place', 'region', 'house', 'index', 'chronicle', 'houses', 'kingdom', 'about']);

export function parseRoute(hash = location.hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((part) => {
    try { return decodeURIComponent(part); } catch { return ''; }
  });
  const route = { view: null, id: null, tale: null };
  const at = parts.indexOf('tale');
  if (at >= 0) route.tale = parts[at + 1] ?? null;
  const base = at >= 0 ? parts.slice(0, at) : parts;
  if (VIEWS.has(base[0])) { route.view = base[0]; route.id = base[1] ?? null; }
  if (route.tale && !route.view) route.view = 'chronicle';
  return route;
}

export function routeTo({ view, id, tale } = {}) {
  let hash = '#/';
  if (view) hash += view;
  if (id) hash += `/${encodeURIComponent(id)}`;
  if (tale) hash += `/tale/${encodeURIComponent(tale)}`;
  return hash;
}
