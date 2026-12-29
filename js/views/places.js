import { h, svg, formatNumber } from '../core/dom.js';
import { gridRef, settlementSize } from '../core/atlas.js';
import { routeTo } from '../core/router.js';

/** A settlement, a region, and the index of both. */
export function placeViews(atlas, { rule, heading, drafted, writer, marks, process, draftNote, share, storiesOf, otherNames, filter, itemLink }) {
  function hooks(item, w) {
    if (!item.hooks?.length) return null;
    const title = item.hooks.length === 1 ? 'Adventure Hook' : 'Adventure Hooks';
    if (item.hooks.length === 1) return [heading(title, drafted(item, 'hooks')), w.paragraphs(item.hooks)];
    return [heading(title, drafted(item, 'hooks')), h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', { class: 'die', scope: 'col' }, `1d${item.hooks.length}`), h('th', { scope: 'col' }, 'Hook'))),
      h('tbody', {}, item.hooks.map((hook, index) => h('tr', {}, h('td', { class: 'die' }, String(index + 1)), h('td', {}, w.prose(hook))))))];
  }

  function peoples(item, w) {
    if (!item.people) return null;
    return [heading('Peoples', drafted(item, 'people')), h('ul', { class: 'people' }, item.people.map(({ name, share: part }) => h('li', {}, h('span', {}, w.prose(name)), h('b', {}, `${part}%`),
      svg('svg', { viewBox: '0 0 100 6', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('rect', { width: part, height: 6 })))))];
  }

  const readings = (item, w, stories) => [
    stories.length > 0 && [heading(stories.length === 1 ? 'A Story Set Here' : 'Stories Set Here'), w.cards('story', stories)],
    item.tales?.length > 0 && [heading('Histories and Legends'), w.cards('tale', item.tales)],
    item.lore?.length > 0 && [heading('In the Encyclopedia'), h('div', { class: 'pairs' }, w.cards('lore', item.lore, (entry) => entry.kind))],
  ];

  function place(route) {
    const item = atlas.place.get(route.id);
    const w = writer(route, `place/${item.id}`);
    const region = atlas.region.get(item.region);
    const house = item.house && atlas.house.get(item.house);
    const size = settlementSize(item.pop);
    const stories = storiesOf('place', item.id);
    return { title: item.name, nodes: [
      h('div', { class: 'entry-head' },
        h('div', {}, h('h2', {}, item.name), h('p', { class: 'kindline' }, atlas.kind(item), item.pop ? ` (population ${formatNumber(item.pop)})` : '', ', ', w.name('region', region))),
        h('img', { src: atlas.sigil(item), alt: item.arms ? `Arms of ${item.name}: ${item.arms}` : 'No arms recorded' })),
      rule(),
      item.lead && h('p', { class: 'lead' }, item.lead),
      w.stats([
        ['Location', `Grid ${gridRef(item.x, item.y)}`],
        ['Realm', h('span', {}, atlas.realm(item).name)],
        ['Also called', otherNames(item)],
        ['Arms', item.arms ?? 'Not yet recorded.'],
        ['Size', size && `${size.size}. The costliest item usually for sale is ${size.price}.`, drafted(item, 'pop')],
        ['Government', item.govern],
        ['Leaders', item.leader],
        ['Defenses', item.defenses],
        ['Faith', item.faith],
        ['Known for', item.fame],
      ]),
      atlas.isStub(item)
        ? [heading('Overview'), process(`The atlas knows where ${item.name} lies${item.arms ? ' and what banner it flies' : ''}. The rest of its story is still being written.`)]
        : [heading('Overview', drafted(item, 'body')), w.paragraphs(item.body)],
      readings(item, w, stories),
      item.trades && [heading('Trade and Industry', drafted(item, 'trades')), w.list(item.trades)],
      peoples(item, w),
      item.role && [heading('Place in the Grand Design', drafted(item, 'role')), w.paragraphs([item.role])],
      house && [heading(house.rank === 'traitor' ? 'Attainted House' : 'Noble House'), w.cards('house', [house.id], () => (house.motto ? `“${house.motto}”` : house.text))],
      hooks(item, w),
      w.mentioned('place', item.id, [`house/${item.house}`, ...marks('lore', item.lore), ...marks('tale', item.tales), ...marks('story', stories)]),
      draftNote(item),
      share(),
    ] };
  }

  function region(route) {
    const item = atlas.region.get(route.id);
    const w = writer(route, `region/${item.id}`);
    const water = item.type === 'water';
    const places = atlas.placesIn(item.id);
    const houses = item.houses === 'imperial' ? atlas.houses.filter((house) => house.rank === 'imperial') : atlas.housesIn(item.id).filter((house) => house.rank !== 'imperial');
    return { title: item.name, nodes: [
      h('h2', {}, item.name),
      h('p', { class: 'kindline' }, water ? 'Waters of the world' : `Region, ${atlas.realm(item).name}`),
      rule(),
      item.lead && h('p', { class: 'lead' }, item.lead),
      w.stats([
        ['Location', `Around grid ${gridRef(...atlas.center(item))}`],
        ['Also called', otherNames(item)],
        ['Terrain', item.terrain],
        ['Peoples', item.peoples?.join(', ')],
        ['Industry', item.industry?.join(', '), drafted(item, 'industry')],
        ['Dangers', item.dangers?.join(', ')],
      ]),
      atlas.isStub(item)
        ? [heading('Overview'), process('The name is on the map. Its story is still being written.')]
        : [heading('Overview', drafted(item, 'body')), w.paragraphs(item.body)],
      places.length > 0 && [heading('Settlements and Sites'), w.cards('place', places.map(({ id }) => id), (city) => city.lead ?? city.arms ?? 'In process')],
      readings(item, w, []),
      item.gives && [heading('Place in the Grand Design', drafted(item, 'gives', 'takes')), w.runIn([{ name: 'It gives', text: item.gives }, { name: 'It takes', text: item.takes }])],
      item.powers && [heading('Powers and Factions'), w.runIn(item.powers)],
      item.customs && [heading('Customs'), w.runIn(item.customs)],
      houses.length > 0 && [heading(item.houses ? 'The Imperial Houses' : 'Noble Houses'), w.cards('house', houses.map(({ id }) => id), (house) => (house.motto ? `“${house.motto}”` : house.office ?? house.text))],
      hooks(item, w),
      w.mentioned('region', item.id, [...marks('place', places.map(({ id }) => id)), ...marks('lore', item.lore), ...marks('tale', item.tales)]),
      draftNote(item),
      share(),
    ] };
  }

  function index() {
    const entries = [];
    const body = h('div', {});
    for (const item of atlas.regions.filter(({ type }) => type !== 'water')) {
      const items = atlas.placesIn(item.id).map((city) => ({
        row: h('li', {}, itemLink(routeTo({ view: 'place', id: city.id }), atlas.sigil(city), city.name, null, atlas.isStub(city))),
        text: [city.name, ...(city.alias ?? [])].join(' ').toLowerCase(),
      }));
      const group = h('div', { class: 'group' }, h('h3', {}, h('a', { href: routeTo({ view: 'region', id: item.id }) }, item.name)), items.length > 0 && h('ul', {}, items.map(({ row }) => row)));
      entries.push({ group, items, text: [item.name, ...(item.alias ?? [])].join(' ').toLowerCase() });
    }
    const waters = atlas.regions.filter((item) => item.type === 'water').map((item) => ({ row: h('li', {}, itemLink(routeTo({ view: 'region', id: item.id }), null, item.name)), text: item.name.toLowerCase() }));
    entries.push({ group: h('div', { class: 'group' }, h('h3', {}, 'Waters'), h('ul', {}, waters.map(({ row }) => row))), items: waters, text: 'waters' });
    body.append(...entries.map(({ group }) => group));
    const { input, empty } = filter(entries, 'Filter the places by name');
    const written = atlas.places.filter((item) => !atlas.isStub(item)).length;
    return { title: 'Places', nodes: [
      h('h2', {}, 'Index of Places'),
      h('p', { class: 'kindline' }, `${atlas.places.length} settlements and sites, ${written} of them written. Grey names are in process.`),
      rule(), input, body, empty,
    ] };
  }

  return { place, region, index };
}
