import { h, svg, formatNumber } from './dom.js';
import { gridRef, settlementSize } from './atlas.js';
import { routeTo } from './router.js';

const paragraphs = (texts = []) => texts.map((text) => h('p', {}, text));
const rule = () => h('hr', { class: 'rule' });
const star = () => h('span', { class: 'star', title: 'Drafted for this atlas', role: 'img', 'aria-label': '(drafted for this atlas)' }, ' ✦');

/** Everything that goes in the right-hand leaf, one function per kind of page. */
export function createViews(atlas) {
  const drafted = (item, ...fields) => fields.some((field) => item.draft?.includes(field)) && star();
  const heading = (text, mark) => h('h3', {}, text, mark);
  const otherNames = ({ alias = [] }) => alias.filter((name) => !alias.includes(`The ${name}`)).join(', ');
  const list = (items) => h('ul', { class: 'plain' }, items.map((item) => h('li', {}, item)));
  const runIn = (items) => h('ul', { class: 'runin' }, items.map(({ name, text }) => h('li', {}, h('strong', {}, `${name}.`), ` ${text}`)));
  const placeName = (type, item) => h('a', { href: routeTo({ view: type, id: item.id }) }, item.name);

  const link = (href, title, note, image, current) => h('li', {}, h('a', { class: 'link', href, 'aria-current': current ? 'true' : null },
    image && h('img', { src: image, alt: '' }), h('strong', {}, title), note && h('span', {}, note)));

  const stats = (rows) => h('dl', { class: 'stats' }, rows.filter(([, value]) => value).map(([term, value, mark]) => h('div', {}, h('dt', {}, `${term}`), h('dd', {}, value, mark))));

  function talesSection(item, route) {
    if (!item.tales?.length) return null;
    return [heading('Histories and Tales'), h('ul', { class: 'links' }, item.tales.map((id) => {
      const tale = atlas.tale.get(id);
      return link(routeTo({ view: route.view, id: route.id, tale: id }), tale.title, tale.teaser, null, route.tale === id);
    }))];
  }

  function hooksSection(item) {
    if (!item.hooks?.length) return null;
    const title = item.hooks.length === 1 ? 'Adventure Hook' : 'Adventure Hooks';
    if (item.hooks.length === 1) return [heading(title, drafted(item, 'hooks')), h('p', {}, item.hooks[0])];
    return [heading(title, drafted(item, 'hooks')), h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, h('th', { class: 'die', scope: 'col' }, `1d${item.hooks.length}`), h('th', { scope: 'col' }, 'Hook'))),
      h('tbody', {}, item.hooks.map((hook, index) => h('tr', {}, h('td', { class: 'die' }, String(index + 1)), h('td', {}, hook)))))];
  }

  function peopleSection(item) {
    if (!item.people) return null;
    return [heading('Peoples', drafted(item, 'people')), h('ul', { class: 'people' }, item.people.map(({ name, share }) => h('li', {}, h('span', {}, name), h('b', {}, `${share}%`),
      svg('svg', { viewBox: '0 0 100 6', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('rect', { width: share, height: 6 })))))];
  }

  const process = (text) => h('div', { class: 'process' }, h('h4', {}, 'In process'), h('p', {}, text));
  const draftNote = (item) => item.draft?.length > 0 && h('p', { class: 'foot' }, star(), ' Details with this mark were drafted for the atlas and may change as the world is written.');
  const share = () => h('div', { class: 'actions' }, h('button', { type: 'button', class: 'button', 'data-copy': '' }, 'Copy link to this entry'));

  function place(route) {
    const item = atlas.place.get(route.id);
    const region = atlas.region.get(item.region);
    const house = item.house && atlas.house.get(item.house);
    const size = settlementSize(item.pop);
    return { title: item.name, nodes: [
      h('div', { class: 'entry-head' },
        h('div', {}, h('h2', {}, item.name), h('p', { class: 'kindline' }, atlas.kind(item), item.pop ? ` (population ${formatNumber(item.pop)})` : '', ', ', placeName('region', region))),
        h('img', { src: atlas.sigil(item), alt: item.arms ? `Arms of ${item.name}: ${item.arms}` : 'No arms recorded' })),
      rule(),
      item.lead && h('p', { class: 'lead' }, item.lead),
      stats([
        ['Location.', `Grid ${gridRef(item.x, item.y)}`],
        ['Realm.', atlas.realm(item).name],
        ['Also called.', otherNames(item)],
        ['Arms.', item.arms ?? 'Not yet recorded.'],
        ['Size.', size && `${size.size}. The costliest item usually for sale is ${size.price}.`, drafted(item, 'pop')],
        ['Government.', item.govern],
        ['Leaders.', item.leader],
        ['Defenses.', item.defenses],
        ['Faith.', item.faith],
        ['Known for.', item.fame],
      ]),
      atlas.isStub(item)
        ? [heading('Overview'), process(`The atlas knows where ${item.name} lies${item.arms ? ' and what banner it flies' : ''}. The rest of its story is still being written.`)]
        : [heading('Overview', drafted(item, 'body')), paragraphs(item.body)],
      item.trades && [heading('Trade and Industry', drafted(item, 'trades')), list(item.trades)],
      peopleSection(item),
      item.role && [heading('Place in the Grand Design', drafted(item, 'role')), h('p', {}, item.role)],
      house && [heading(house.rank === 'traitor' ? 'Attainted House' : 'Noble House'), h('ul', { class: 'links' }, link(routeTo({ view: 'house', id: house.id }), house.name, house.motto ? `“${house.motto}”` : house.text, atlas.sigil(house)))],
      talesSection(item, route),
      hooksSection(item),
      draftNote(item),
      share(),
    ] };
  }

  function region(route) {
    const item = atlas.region.get(route.id);
    const water = item.type === 'water';
    const places = atlas.placesIn(item.id);
    const houses = item.houses === 'imperial' ? atlas.houses.filter((house) => house.rank === 'imperial') : atlas.housesIn(item.id);
    return { title: item.name, nodes: [
      h('h2', {}, item.name),
      h('p', { class: 'kindline' }, water ? 'Waters of the world' : `Region, ${atlas.realm(item).name}`),
      rule(),
      item.lead && h('p', { class: 'lead' }, item.lead),
      stats([
        ['Location.', `Around grid ${gridRef(...atlas.center(item))}`],
        ['Also called.', otherNames(item)],
        ['Terrain.', item.terrain],
        ['Peoples.', item.peoples?.join(', ')],
        ['Industry.', item.industry?.join(', '), drafted(item, 'industry')],
        ['Dangers.', item.dangers?.join(', ')],
      ]),
      atlas.isStub(item)
        ? [heading('Overview'), process('The name is on the map. Its story is still being written.')]
        : [heading('Overview', drafted(item, 'body')), paragraphs(item.body)],
      places.length > 0 && [heading('Settlements and Sites'), h('ul', { class: 'links' }, places.map((city) => link(routeTo({ view: 'place', id: city.id }), city.name, city.lead ?? city.arms ?? 'In process', atlas.sigil(city))))],
      item.gives && [heading('Place in the Grand Design', drafted(item, 'gives', 'takes')), runIn([{ name: 'It gives', text: item.gives }, { name: 'It takes', text: item.takes }])],
      item.powers && [heading('Powers and Factions'), runIn(item.powers)],
      item.customs && [heading('Customs'), runIn(item.customs)],
      houses.length > 0 && [heading(item.houses ? 'The Imperial Houses' : 'Noble Houses'), h('ul', { class: 'links' }, houses.map((house) => link(routeTo({ view: 'house', id: house.id }), house.name, house.motto ? `“${house.motto}”` : house.office ?? house.text, atlas.sigil(house))))],
      talesSection(item, route),
      hooksSection(item),
      draftNote(item),
      share(),
    ] };
  }

  function houses(route) {
    const ranks = [['great', 'The Great Houses'], ['minor', 'The Minor Houses'], ['traitor', 'The Traitor Houses'], ['imperial', 'The Imperial Houses of Dawn']];
    const card = (house) => h('article', { class: `house${route.id === house.id ? ' is-target' : ''}${house.rank === 'traitor' ? ' is-attainted' : ''}`, id: `house-${house.id}` },
      h('img', { src: atlas.sigil(house), alt: house.arms ? `Arms of ${house.name}: ${house.arms}` : `Crest of ${house.name}`, loading: 'lazy', width: 74, height: 87 }),
      h('div', {},
        h('h4', {}, house.name),
        house.motto && h('p', { class: 'motto' }, `“${house.motto}”`, ' ', h('span', { lang: house.latin.startsWith('Toujours') || house.latin.startsWith('Loyal') ? 'fr' : 'la' }, `(${house.latin})`)),
        house.meaning && h('p', { class: 'motto' }, `“${house.meaning}”, sign of the ${house.sign}`),
        house.prince && h('p', {}, `${house.prince}, ${house.office}.`),
        house.text && h('p', {}, house.text),
        house.arms && h('p', {}, h('strong', {}, 'Arms. '), house.arms),
        house.patron && h('p', {}, h('strong', {}, 'Patron. '), `${house.patron}.`),
        house.seat && h('p', {}, h('strong', {}, 'Seat. '), placeName('place', atlas.place.get(house.seat)))));
    return { title: route.id ? atlas.house.get(route.id).name : 'Houses', target: route.id && `house-${route.id}`, nodes: [
      h('h2', {}, 'The Roll of Houses'),
      h('p', { class: 'kindline' }, 'As the Ashguard heralds of Caervaryn record them'),
      rule(),
      h('p', {}, 'Since the War of Petals, the white rose belongs to the Church and any loyal house may bear it. The red rose is the token of Rhemius Caledon. Only traitors wear it, and the Crown enters their shields upside down.'),
      ranks.map(([rank, title]) => [heading(title), rank === 'imperial' && h('p', {}, 'The Empire does not use shields. Its houses are known by crests set in a circle.'), atlas.houses.filter((house) => house.rank === rank).map(card)]),
    ] };
  }

  function index() {
    const groups = atlas.regions.filter((item) => item.type !== 'water').map((item) => ({ item, places: atlas.placesIn(item.id) }));
    const body = h('div', {});
    const empty = h('p', { hidden: true }, 'Nothing by that name. Try fewer letters.');
    const entries = [];
    for (const { item, places } of groups) {
      const items = places.map((city) => {
        const row = h('li', {}, h('a', { class: `item${atlas.isStub(city) ? ' is-stub' : ''}`, href: routeTo({ view: 'place', id: city.id }) },
          h('img', { src: atlas.sigil(city), alt: '', loading: 'lazy' }), h('span', {}, city.name, atlas.isStub(city) && h('span', { class: 'sr' }, ' (in process)'))));
        return { row, text: [city.name, ...(city.alias ?? [])].join(' ').toLowerCase() };
      });
      const group = h('div', { class: 'group' }, h('h3', {}, h('a', { href: routeTo({ view: 'region', id: item.id }) }, item.name)), items.length > 0 && h('ul', {}, items.map(({ row }) => row)));
      body.append(group);
      entries.push({ group, items, text: [item.name, ...(item.alias ?? [])].join(' ').toLowerCase() });
    }
    const waters = atlas.regions.filter((item) => item.type === 'water').map((item) => ({
      row: h('li', {}, h('a', { class: 'item', href: routeTo({ view: 'region', id: item.id }) }, item.name)), text: item.name.toLowerCase(),
    }));
    const waterGroup = h('div', { class: 'group' }, h('h3', {}, 'Waters'), h('ul', {}, waters.map(({ row }) => row)));
    body.append(waterGroup);
    entries.push({ group: waterGroup, items: waters, text: 'waters' });
    const filter = h('input', { class: 'filter', id: 'filter', type: 'text', placeholder: 'Filter by name', autocomplete: 'off', oninput: ({ target }) => {
      const query = target.value.trim().toLowerCase();
      let any = false;
      for (const { group, items, text } of entries) {
        const whole = text.includes(query);
        let shown = whole;
        for (const each of items) { each.row.hidden = !whole && !each.text.includes(query); shown ||= !each.row.hidden; }
        group.hidden = !shown;
        any ||= shown;
      }
      empty.hidden = any;
    } });
    const written = atlas.places.filter((item) => !atlas.isStub(item)).length;
    return { title: 'Index', nodes: [
      h('h2', {}, 'Index of Places'),
      h('p', { class: 'kindline' }, `${atlas.places.length} settlements and sites, ${written} of them written. Grey names are in process.`),
      rule(),
      h('label', { for: 'filter', class: 'sr' }, 'Filter the index by name'), filter, body, empty,
    ] };
  }

  function chronicle(route) {
    return { title: 'Chronicle', nodes: [
      h('h2', {}, 'The Chronicle'),
      h('p', { class: 'kindline' }, 'History as it is told, which is not always as it was'),
      rule(),
      atlas.meta.eras.map((era) => [heading(era.name), h('p', { class: 'kindline' }, era.note), h('ul', { class: 'links' }, atlas.tales.filter((tale) => tale.era === era.id).map((tale) => link(routeTo({ view: 'chronicle', tale: tale.id }), tale.title, tale.when, null, route.tale === tale.id)))]),
    ] };
  }

  function kingdom(route) {
    const { kingdom: data } = atlas.meta;
    return { title: data.title, nodes: [
      h('h2', {}, data.title),
      h('p', { class: 'kindline' }, 'The High Kingdom of Caledon'),
      rule(),
      h('p', { class: 'lead' }, data.lead),
      paragraphs(data.body),
      heading('What Each Land Gives and Takes', star()),
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Land', 'Gives', 'Takes'].map((title) => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, data.order.map((id) => atlas.region.get(id)).map((item) => h('tr', {}, h('th', { scope: 'row' }, placeName('region', item)), h('td', {}, item.gives), h('td', {}, item.takes))))),
      heading('Who Wants the Throne'),
      h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Faction', 'Who they are', 'What they want'].map((title) => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, data.factions.map(({ name, who, want }) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, who), h('td', {}, want))))),
      talesSection(data, route),
      h('p', { class: 'foot' }, star(), ' This table was drafted for the atlas from the lore of each region.'),
    ] };
  }

  function about() {
    return { title: 'About', nodes: [
      h('h2', {}, 'About This Atlas'),
      h('p', { class: 'kindline' }, 'A traveler’s guide to Aeterno'),
      rule(),
      h('p', {}, 'This atlas records what a well-read traveler might know: public history, common rumor and what the heralds have written down. It may be wrong about some things.'),
      heading('Finding Your Way'),
      runIn([
        { name: 'Move', text: 'Drag the map, or use the arrow keys.' },
        { name: 'Zoom', text: 'Scroll, pinch, double-click, or press plus and minus. Coats of arms appear as you get closer.' },
        { name: 'Look', text: 'Point at a settlement or at a region’s painted name for a summary. Select it for the whole entry.' },
        { name: 'Search', text: 'Press the slash key to search from anywhere.' },
        { name: 'Read', text: 'Histories unfold beside the entry you are reading.' },
      ]),
      heading('Marks'),
      runIn([
        { name: 'In process', text: 'The place is on the map, but its story has not been written yet. Its marker is dark with a yellow edge.' },
        { name: '✦', text: 'The detail was drafted for this atlas, such as a population or a trade, and may change.' },
      ]),
      heading('Credits'),
      h('p', {}, 'World, lore and map by Paul Depew. Settlement sizes follow the fifth edition rules.'),
      h('p', {}, 'Heraldic charges are adapted from ', h('a', { href: 'https://game-icons.net', rel: 'noopener noreferrer' }, 'game-icons.net'), ' under the ', h('a', { href: 'https://creativecommons.org/licenses/by/3.0/', rel: 'noopener noreferrer' }, 'CC BY 3.0 license'), '. The map runs on ', h('a', { href: 'https://leafletjs.com', rel: 'noopener noreferrer' }, 'Leaflet'), '.'),
    ] };
  }

  function tale(route) {
    const item = atlas.tale.get(route.tale);
    const links = atlas.taleLinks(item.id);
    const era = atlas.meta.eras.find(({ id }) => id === item.era);
    return { title: item.title, nodes: [
      h('h2', {}, item.title),
      h('p', { class: 'kindline' }, `${era.name}. ${item.when}`),
      rule(),
      h('p', { class: 'lead' }, item.teaser),
      h('div', { class: 'tale-body' }, paragraphs(item.body)),
      item.told && h('p', { class: 'told' }, item.told),
      links.length > 0 && [h('h3', {}, 'Where it is remembered'), h('ul', { class: 'inline' }, links.map(({ type, item: target }) => h('li', {}, placeName(type, target))))],
    ] };
  }

  return { place, region, house: houses, houses, index, chronicle, kingdom, about, tale };
}
