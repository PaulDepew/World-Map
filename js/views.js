import { h, svg, formatNumber } from './dom.js';
import { gridRef, settlementSize } from './atlas.js';
import { routeTo } from './router.js';

const rule = () => h('hr', { class: 'rule' });
const star = () => h('span', { class: 'star', title: 'Drafted for this atlas', role: 'img', 'aria-label': '(drafted for this atlas)' }, ' ✦');
const heading = (text, mark) => h('h3', {}, text, mark);
const HOSTS = new Set(['place', 'region', 'house', 'houses', 'chronicle', 'kingdom']); // pages that lore unfolds beside
const KIND_NAMES = { place: 'Places', region: 'Lands and waters', house: 'Houses', lore: 'Encyclopedia', tale: 'Histories', story: 'Stories' };
const minutes = (words) => Math.max(1, Math.round(words / 230));

/** Turn *asterisks* into emphasis, without ever parsing HTML. */
const emphasis = (text) => text.split(/(\*[^*]+\*)/).filter(Boolean).map((part) => (/^\*[^*]+\*$/.test(part) ? h('em', {}, part.slice(1, -1)) : part.replace(/∗/g, '*')));

/** Everything that goes in the sidebar, one function per kind of page. */
export function createViews(atlas) {
  const drafted = (item, ...fields) => fields.some((field) => item.draft?.includes(field)) && star();
  const iconOf = (type, item) => {
    if (type === 'place' || type === 'house') return atlas.sigil(item);
    return type === 'lore' && item.thumb ? `assets/lore/${item.thumb}` : null;
  };

  /** A quiz lives on its own site and opens in the same tab, so the Back button returns to this page. */
  const quizCard = (quiz) => h('a', { class: 'quiz', href: quiz.href },
    h('img', { src: `assets/lore/${quiz.image}`, alt: '', loading: 'lazy', width: 480, height: 270 }),
    h('span', { class: 'quiz-text' },
      h('strong', {}, quiz.title), ' ',
      h('span', {}, quiz.lead), ' ',
      h('small', {}, `${quiz.questions} questions, about ${quiz.minutes} minutes`), ' ',
      h('span', { class: 'quiz-go' }, `Take the ${quiz.name.replace(/^./, (letter) => letter.toLowerCase())}`)));
  const quizCards = () => h('ul', { class: 'quizzes' }, atlas.meta.quizzes.map((quiz) => h('li', {}, quizCard(quiz))));

  /** Where a link leads depends on the page it is on: histories and lore unfold beside an entry instead of replacing it. */
  function hrefFor(route, type, id) {
    const beside = { view: route.view, id: route.id };
    if (type === 'tale') return routeTo({ ...(['story', 'stories', 'encyclopedia', 'index', 'about'].includes(route.view) ? { view: 'chronicle' } : beside), aside: { kind: 'tale', id } });
    if (type === 'lore' && HOSTS.has(route.view)) return routeTo({ ...beside, aside: { kind: 'lore', id } });
    return routeTo({ view: type, id });
  }

  /** The tools for writing one page. Each thing named in its prose is linked the first time it appears. */
  function writer(route, self) {
    const seen = new Set(self ? [self] : []);
    const linked = (text, set) => atlas.link(text, set).map((part) => (part.id ? h('a', { href: hrefFor(route, part.type, part.id) }, part.text) : part));
    const prose = (text) => linked(text, seen);
    const fresh = (text) => linked(text, new Set(self ? [self] : [])); // tables are looked up, not read through, so every cell links
    const w = {
      prose,
      name: (type, item) => h('a', { href: hrefFor(route, type, item.id) }, item.name ?? item.title),
      paragraphs: (texts = []) => texts.map((text) => h('p', {}, prose(text))),
      list: (items) => h('ul', { class: 'plain' }, items.map((item) => h('li', {}, prose(item)))),
      runIn: (items) => h('ul', { class: 'runin' }, items.map(({ name, text }) => h('li', {}, h('strong', {}, /[.!?”]$/.test(name) ? name : `${name}.`), ' ', prose(text)))),
      stats: (rows) => h('dl', { class: 'stats' }, rows.filter(([, value]) => value).map(([term, value, mark]) => h('div', {}, h('dt', {}, `${term}.`), ' ', h('dd', {}, typeof value === 'string' ? prose(value) : value, mark)))),
      table: ({ head, rows }) => h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': `Table: ${head.join(', ')}` }, h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, head.map((title) => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, rows.map(([first, ...rest]) => h('tr', {}, h('th', { scope: 'row' }, fresh(first)), rest.map((cell) => h('td', {}, fresh(cell)))))))),
      card: (type, id, note) => {
        const item = atlas.get(type, id);
        const icon = iconOf(type, item);
        const href = hrefFor(route, type, id);
        return h('li', {}, h('a', { class: `link${type === 'lore' ? ' is-lore' : ''}`, href, 'aria-current': href === routeTo(route) && route.aside ? 'true' : null },
          icon && h('img', { src: icon, alt: '', loading: 'lazy' }), h('strong', {}, item.name ?? item.title), h('span', {}, note ?? item.lead ?? item.teaser ?? '')));
      },
      cards: (type, ids, note) => h('ul', { class: 'links' }, ids.map((id) => w.card(type, id, note?.(atlas.get(type, id))))),
      /** Every other page that names this one, so that any two related pages are linked both ways. */
      mentioned: (type, id, listed = []) => {
        const skip = new Set(listed);
        const found = atlas.mentionsOf(type, id).filter((from) => !skip.has(`${from.type}/${from.id}`));
        if (!found.length) return null;
        return [heading('Mentioned in'), h('dl', { class: 'mentions' }, Object.keys(KIND_NAMES).map((kind) => {
          const of = found.filter((from) => from.type === kind);
          return of.length > 0 && h('div', {}, h('dt', {}, KIND_NAMES[kind]), h('dd', {}, h('ul', {}, of.map((from) => h('li', {}, w.name(kind, atlas.get(kind, from.id)))))));
        }))];
      },
    };
    return w;
  }

  const marks = (type, ids = []) => ids.map((id) => `${type}/${id}`);
  const process = (text) => h('div', { class: 'process' }, h('h4', {}, 'In process'), h('p', {}, text));
  const draftNote = (item) => item.draft?.length > 0 && h('p', { class: 'foot' }, star(), ' Details with this mark were drafted for the atlas and may change as the world is written.');
  const share = () => h('div', { class: 'actions' }, h('button', { type: 'button', class: 'button', 'data-copy': '' }, 'Copy link to this page'));
  const crumbs = (...trail) => h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('ol', {}, trail.map(([title, href]) => h('li', {}, href ? h('a', { href }, title) : title))));
  const storiesOf = (type, id) => atlas.stories.filter((story) => story[`${type}s`]?.includes(id)).map((story) => story.id);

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

  const otherNames = ({ alias = [] }) => alias.length > 0 && h('span', {}, alias.filter((name) => !alias.includes(`The ${name}`)).join(', '));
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

  function houses(route) {
    const ranks = [['great', 'The Great Houses'], ['minor', 'The Minor Houses'], ['traitor', 'The Traitor Houses'], ['imperial', 'The Imperial Houses of Dawn']];
    const card = (house) => {
      const w = writer(route, `house/${house.id}`);
      return h('article', { class: `house${route.id === house.id ? ' is-target' : ''}${house.rank === 'traitor' ? ' is-attainted' : ''}`, id: `house-${house.id}` },
        h('img', { src: atlas.sigil(house), alt: house.arms ? `Arms of ${house.name}: ${house.arms}` : `Crest of ${house.name}`, loading: 'lazy', width: 74, height: 87 }),
        h('div', {},
          h('h4', { tabindex: '-1' }, house.name),
          house.motto && h('p', { class: 'motto' }, `“${house.motto}”`, ' ', h('span', { lang: house.latin.startsWith('Toujours') || house.latin.startsWith('Loyal') ? 'fr' : 'la' }, `(${house.latin})`)),
          house.words && h('p', { class: 'motto' }, `“${house.words}”`),
          house.meaning && h('p', {}, `The name means “${house.meaning}”. Its sign is the ${house.sign}, and its colors are ${house.colors.toLowerCase()}.`),
          house.text && h('p', {}, w.prose(house.text)),
          house.ruler && h('p', {}, h('strong', {}, `${house.office}. `), w.prose(house.ruler)),
          house.gift && h('p', {}, h('strong', {}, `${atlas.name('lore', house.element)}. `), w.prose(house.gift)),
          house.arms && h('p', {}, h('strong', {}, 'Arms. '), house.arms),
          house.patron && h('p', {}, h('strong', {}, 'Patron. '), w.prose(`${house.patron}.`)),
          house.seat && h('p', {}, h('strong', {}, 'Seat. '), w.name('place', atlas.place.get(house.seat))),
          house.whispers && h('details', {}, h('summary', {}, 'Whispered at court'), w.list(house.whispers)),
          house.lore && h('p', { class: 'also' }, h('strong', {}, 'See also. '), house.lore.map((id, index) => [index > 0 && ', ', w.name('lore', atlas.lore.get(id))]))));
    };
    const w = writer(route);
    return { title: route.id ? atlas.house.get(route.id).name : 'Houses', target: route.id && `house-${route.id}`, nodes: [
      h('h2', {}, 'The Roll of Houses'),
      h('p', { class: 'kindline' }, 'As the Ashguard heralds of Caervaryn record them'),
      rule(),
      h('nav', { class: 'chips', 'aria-label': 'Ranks' }, h('ul', {}, ranks.map(([rank, title]) => h('li', {}, h('button', { type: 'button', class: 'chip', onclick: () => document.getElementById(`rank-${rank}`).scrollIntoView() }, title))))),
      w.paragraphs(['Since the War of Petals, the white rose belongs to the Church and any loyal house may bear it. The red rose is the token of Rhemius Caledon. Only traitors wear it, and the Crown enters their shields upside down.']),
      ranks.map(([rank, title]) => [h('h3', { id: `rank-${rank}` }, title), rank === 'imperial' && h('p', {}, 'The Empire does not use shields. Its houses are known by crests set in a circle.'), atlas.houses.filter((house) => house.rank === rank).map(card)]),
    ] };
  }

  /** A box that narrows a list as you type. Each entry is { group, items: [{ row, text }], text }. */
  function filter(entries, label) {
    const empty = h('p', { hidden: true, role: 'status' }, 'Nothing by that name. Try fewer letters.');
    const input = h('input', { class: 'filter', id: 'filter', type: 'text', placeholder: 'Filter by name', 'aria-label': label, autocomplete: 'off', oninput: ({ target }) => {
      const query = target.value.trim().toLowerCase();
      let any = false;
      for (const { group, items, text } of entries) {
        const whole = text.includes(query);
        let found = whole;
        for (const each of items) { each.row.hidden = !whole && !each.text.includes(query); found ||= !each.row.hidden; }
        group.hidden = !found;
        any ||= found;
      }
      empty.hidden = any;
    } });
    return { input, empty };
  }

  const itemLink = (href, icon, title, note, stub) => h('a', { class: `item${stub ? ' is-stub' : ''}`, href }, icon && h('img', { src: icon, alt: '', loading: 'lazy' }), h('span', {}, title, note && h('small', {}, note), stub && h('span', { class: 'sr' }, ' (in process)')));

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

  function encyclopedia(route) {
    const listOf = (category) => {
      const groups = new Map();
      for (const item of atlas.entries.filter(({ cat }) => cat === category.id)) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
      return groups;
    };
    const row = (item, note = item.kind) => ({
      row: h('li', {}, itemLink(routeTo({ view: 'lore', id: item.id }), iconOf('lore', item), item.name, note)),
      text: [item.name, ...(item.alias ?? [])].join(' ').toLowerCase(),
    });
    if (route.id) {
      const category = atlas.category(route.id);
      const quiz = atlas.meta.quizzes.find(({ cat }) => cat === category.id);
      const entries = [...listOf(category)].map(([name, list]) => {
        const items = list.map((item) => row(item));
        return { group: h('div', { class: 'group is-lore' }, h('h3', {}, name), h('ul', {}, items.map((each) => each.row))), items, text: name.toLowerCase() };
      });
      const { input, empty } = filter(entries, `Filter ${category.name} by name`);
      return { title: category.name, nodes: [
        crumbs(['Encyclopedia', '#/encyclopedia'], [category.name]),
        h('h2', {}, category.name), h('p', { class: 'kindline' }, `${category.note}.`), rule(),
        quiz && h('div', { class: 'quiz-slot' }, quizCard(quiz)), input, entries.map(({ group }) => group), empty,
      ] };
    }
    const shelf = (href, title, note, count) => h('li', {}, h('a', { class: 'shelf', href }, h('strong', {}, title), h('span', {}, note), h('small', {}, count)));
    const all = [...atlas.entries].sort((a, b) => a.name.replace(/^The /, '').localeCompare(b.name.replace(/^The /, '')));
    const letters = new Map();
    for (const item of all) { const letter = item.name.replace(/^(The|High King|Saint) /, '').normalize('NFD')[0].toUpperCase(); letters.set(letter, [...(letters.get(letter) ?? []), item]); }
    const entries = [...letters].sort(([a], [b]) => a.localeCompare(b)).map(([letter, list]) => {
      const items = list.map((item) => row(item));
      return { group: h('div', { class: 'group is-lore' }, h('h4', {}, letter), h('ul', {}, items.map((each) => each.row))), items, text: '\u0000' };
    });
    const { input, empty } = filter(entries, 'Filter the whole encyclopedia by name');
    return { title: 'Encyclopedia', nodes: [
      h('h2', {}, 'The Encyclopedia'),
      h('p', { class: 'kindline' }, `${atlas.entries.length} entries on the people, faiths, powers and past of Aeterno`),
      rule(),
      h('nav', { class: 'chips', 'aria-label': 'On this page' }, h('ul', {}, [['subjects', 'By subject'], ['quizzes', 'Quizzes'], ['a-to-z', 'A to Z']].map(([id, title]) => h('li', {}, h('button', { type: 'button', class: 'chip', onclick: () => { const to = document.getElementById(id); to.scrollIntoView(); to.focus({ preventScroll: true }); } }, title))))),
      h('h3', { id: 'subjects', tabindex: '-1' }, 'By Subject'),
      h('ul', { class: 'shelves' },
        atlas.meta.categories.map((category) => shelf(routeTo({ view: 'encyclopedia', id: category.id }), category.name, category.note, `${atlas.entries.filter(({ cat }) => cat === category.id).length} entries`)),
        shelf('#/kingdom', atlas.meta.kingdom.title, 'What each land gives the High Kingdom, what it takes, and who wants the throne', 'One page'),
        shelf('#/houses', 'The Roll of Houses', 'Great, minor, traitor and Imperial Houses, with their sigils', `${atlas.houses.length} houses`),
        shelf('#/chronicle', 'The Chronicle', 'Short histories and legends, age by age', `${atlas.tales.length} histories`)),
      h('h3', { id: 'quizzes', tabindex: '-1' }, 'Find Your Place in Aeterno'),
      h('p', {}, 'Three short quizzes for making a character, or for fun. Each opens on its own site.'),
      quizCards(),
      h('h3', { id: 'a-to-z', tabindex: '-1' }, 'Every Entry, A to Z'), input, entries.map(({ group }) => group), empty,
    ] };
  }

  function loreBody(item, route, w) {
    const section = ({ title, body, items, list, verse, numbered }) => [heading(title), w.paragraphs(body),
      list && w.list(list), items && w.runIn(items),
      numbered && h('ol', { class: 'plain' }, numbered.map((text) => h('li', {}, w.prose(text)))),
      verse && h('div', { class: 'verse' }, verse.map(({ lines, response }) => h('div', {}, h('p', {}, lines.map((line, at) => [at > 0 && h('br'), w.prose(line)])), response && h('p', { class: 'response' }, response))))];
    const see = item.see ?? [];
    const from = atlas.mentionsOf('lore', item.id);
    const pick = (type) => from.filter((each) => each.type === type).map(({ id }) => id);
    const onMap = [...pick('place').filter((id) => atlas.place.get(id).lore?.includes(item.id)), ...pick('region').filter((id) => atlas.region.get(id).lore?.includes(item.id))];
    const stories = pick('story');
    return [
      item.lead && h('p', { class: 'lead' }, item.lead),
      item.image && h('figure', { class: item.cat === 'aether' ? 'figure is-diagram' : 'figure' }, h('img', { src: `assets/lore/${item.image}`, alt: item.alt, loading: 'lazy' })),
      item.quote && h('blockquote', {}, h('p', {}, '“', w.prose(item.quote[0]), '”'), h('footer', {}, w.prose(item.quote[1]))),
      (item.stats || item.alias) && w.stats([['Also called', otherNames(item)], ...(item.stats ?? [])]),
      h('div', { class: 'body' }, item.draft && star(), w.paragraphs(item.body)),
      item.table && w.table(item.table),
      item.sections?.map(section),
      item.quiz && h('div', { class: 'quiz-slot' }, quizCard(atlas.quiz(item.quiz))),
      onMap.length > 0 && [heading('On the Map'), h('div', { class: 'pairs' }, h('ul', { class: 'links' }, onMap.map((id) => w.card(atlas.place.has(id) && pick('place').includes(id) ? 'place' : 'region', id))))],
      see.length > 0 && [heading('See Also'), h('div', { class: 'pairs' }, w.cards('lore', see, (entry) => entry.kind))],
      stories.length > 0 && [heading('In the Stories'), h('ul', { class: 'inline' }, stories.map((id) => h('li', {}, w.name('story', atlas.story.get(id)))))],
      w.mentioned('lore', item.id, [...marks('lore', see), ...marks('story', stories), ...marks('place', onMap), ...marks('region', onMap)]),
      draftNote(item),
    ];
  }

  function lore(route, besideId) {
    const item = atlas.lore.get(besideId ?? route.id);
    const w = writer(route, `lore/${item.id}`);
    const category = atlas.category(item.cat);
    const head = h('h2', {}, item.name);
    if (item.color) head.style.setProperty('--swatch', item.color);
    if (item.color) head.className = 'has-swatch';
    return { title: item.name, nodes: [
      crumbs(['Encyclopedia', '#/encyclopedia'], [category.name, routeTo({ view: 'encyclopedia', id: category.id })]),
      head, h('p', { class: 'kindline' }, item.kind), rule(),
      loreBody(item, route, w),
      besideId ? h('p', { class: 'actions' }, h('a', { class: 'button', href: routeTo({ view: 'lore', id: item.id }) }, 'Open in the encyclopedia')) : share(),
    ] };
  }

  function chronicle(route) {
    const w = writer(route);
    return { title: 'Chronicle', nodes: [
      h('h2', {}, 'The Chronicle'),
      h('p', { class: 'kindline' }, 'History as it is told, which is not always as it was'),
      rule(),
      atlas.meta.eras.map((era) => [heading(era.name), h('p', { class: 'kindline' }, era.note), w.cards('tale', atlas.tales.filter((tale) => tale.era === era.id).map(({ id }) => id), (tale) => tale.when)]),
    ] };
  }

  function kingdom(route) {
    const { kingdom: data } = atlas.meta;
    const w = writer(route);
    return { title: data.title, nodes: [
      crumbs(['Encyclopedia', '#/encyclopedia'], [data.title]),
      h('h2', {}, data.title),
      h('p', { class: 'kindline' }, 'The High Kingdom of Caledon'),
      rule(),
      h('p', { class: 'lead' }, data.lead),
      w.paragraphs(data.body),
      [heading('What Each Land Gives and Takes', star()), h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'What each land gives and takes' }, h('table', { class: 'table' },
        h('thead', {}, h('tr', {}, ['Land', 'Gives', 'Takes'].map((title) => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, data.order.map((id) => atlas.region.get(id)).map((item) => h('tr', {}, h('th', { scope: 'row' }, w.name('region', item)), h('td', {}, item.gives), h('td', {}, item.takes))))))],
      heading('Who Wants the Throne'),
      w.table({ head: ['Faction', 'Who they are', 'What they want'], rows: data.factions.map(({ name, who, want }) => [name, who, want]) }),
      heading('Histories and Legends'), w.cards('tale', data.tales),
      h('p', { class: 'foot' }, star(), ' This table was drafted for the atlas from the lore of each region.'),
    ] };
  }

  function about() {
    const w = writer({ view: 'about' });
    const plain = (items) => h('ul', { class: 'runin' }, items.map(([name, text]) => h('li', {}, h('strong', {}, `${name}.`), ` ${text}`)));
    return { title: 'About', nodes: [
      h('h2', {}, 'About This Atlas'),
      h('p', { class: 'kindline' }, 'A traveler’s guide to Aeterno'),
      rule(),
      h('p', {}, 'This atlas records what a well-read traveler might know: public history, common rumor and what the heralds have written down. It may be wrong about some things. The stories are different. They follow people who know more than the atlas does.'),
      heading('Finding Your Way'),
      plain([
        ['Move', 'Drag the map, or use the arrow keys.'],
        ['Zoom', 'Scroll, pinch, double-click, or press plus and minus. Coats of arms appear as you get closer.'],
        ['Look', 'Point at a settlement or at a region’s painted name for a summary. Select it for the whole entry.'],
        ['Search', 'Press the slash key to search from anywhere.'],
        ['Read', 'Histories and pages of the encyclopedia unfold beside the entry you are reading. Press Escape to fold them away.'],
        ['Follow', 'Underlined names lead to their own pages. “Mentioned in”, at the foot of an entry, leads back.'],
      ]),
      heading('Marks'),
      plain([
        ['In process', 'The place is on the map, but its story has not been written yet. Its marker is dark with a yellow edge.'],
        ['✦', 'The detail was drafted for this atlas, such as a population or a trade, and may change.'],
      ]),
      heading('Find Your Place in the World'),
      h('p', {}, 'Three short quizzes for making a character. Each opens on its own site.'), quizCards(),
      heading('Credits'),
      h('p', {}, 'World, lore, stories and map by Paul Depew. Settlement sizes follow the fifth edition rules.'),
      h('p', {}, 'Heraldic charges are adapted from ', h('a', { href: 'https://game-icons.net', rel: 'noopener noreferrer' }, 'game-icons.net'), ' under the ', h('a', { href: 'https://creativecommons.org/licenses/by/3.0/', rel: 'noopener noreferrer' }, 'CC BY 3.0 license'), '. The map runs on ', h('a', { href: 'https://leafletjs.com', rel: 'noopener noreferrer' }, 'Leaflet'), '.'),
      h('p', {}, 'See also ', w.name('region', atlas.region.get('scarlet-fields')), ', a good place to begin.'),
    ] };
  }

  function tale(route, id) {
    const item = atlas.tale.get(id);
    const w = writer(route, `tale/${id}`);
    const era = atlas.meta.eras.find((each) => each.id === item.era);
    return { title: item.title, nodes: [
      h('h2', {}, item.title),
      h('p', { class: 'kindline' }, `${era.name}. ${item.when}`),
      rule(),
      h('p', { class: 'lead' }, item.teaser),
      h('div', { class: 'tale-body' }, w.paragraphs(item.body)),
      item.told && h('p', { class: 'told' }, item.told),
      item.stories && [heading('Read the Whole Story'), w.cards('story', item.stories)],
      w.mentioned('tale', id),
    ] };
  }

  const length = (story) => `${formatNumber(Math.round(story.words / 100) * 100 || story.words)} words, about ${minutes(story.words)} minutes`;

  function stories(route) {
    const w = writer(route);
    return { title: 'Stories', nodes: [
      h('h2', {}, 'The Stories'),
      h('p', { class: 'kindline' }, 'Tales of Aeterno, by Paul Depew'),
      rule(),
      h('div', { class: 'notice-box' }, h('p', {}, h('strong', {}, 'Before you read. '), 'These follow people who know more than the atlas does, and some of them reveal things that no character in your campaign would know. Several are dark. Each one says so on its first page.')),
      ['stars', 'present'].map((era) => [heading(atlas.meta.eras.find(({ id }) => id === era).name), h('ul', { class: 'links' }, atlas.stories.filter((story) => story.era === era).map((story) => h('li', {}, h('a', { class: 'link is-story', href: hrefFor(route, 'story', story.id) }, h('strong', {}, story.title), h('span', {}, story.lead), h('small', {}, `${length(story)}${story.spoiler ? '. Contains revelations' : ''}`)))))]),
      heading('Shorter Histories'), h('p', {}, 'The ', h('a', { href: '#/chronicle' }, 'Chronicle'), ' tells the legends as ordinary people know them.'),
    ] };
  }

  function story(route) {
    const item = atlas.story.get(route.id);
    const w = writer(route);
    const at = atlas.stories.indexOf(item);
    const [before, after] = [atlas.stories[at - 1], atlas.stories[at + 1]];
    const text = h('div', { class: 'reading' }, h('p', { role: 'status' }, 'Opening the book…'));
    const block = (each) => {
      if (each === '***') return h('p', { class: 'break', role: 'separator', 'aria-label': 'Scene break' }, '✦');
      if (each.verse) return h('p', { class: 'stanza' }, each.verse.map((line, index) => [index > 0 && h('br'), emphasis(line)]));
      return h('p', {}, emphasis(each));
    };
    async function load(current) {
      try {
        const response = await fetch(`data/stories/${item.id}.json`);
        if (!response.ok) throw new Error(`stories/${item.id}.json returned ${response.status}`);
        const { parts, coda } = await response.json();
        if (!current()) return false;
        text.replaceChildren(
          ...parts.map(({ title, blocks }, index) => h('section', { 'aria-labelledby': `part-${index + 1}` }, h('h3', { id: `part-${index + 1}`, tabindex: '-1' }, title), blocks.map(block))),
          ...(coda.length ? [h('footer', { class: 'coda' }, coda.map(block))] : []),
        );
        return true;
      } catch (error) {
        console.error(error);
        text.replaceChildren(h('p', { role: 'alert' }, 'This story could not be opened. Check your connection and reload the page.'));
        return false;
      }
    }
    const group = (type, title) => {
      const ids = item.mentions.filter((mark) => mark.startsWith(`${type}/`)).map((mark) => mark.split('/')[1]);
      return ids.length > 0 && h('div', {}, h('dt', {}, title), h('dd', {}, h('ul', {}, ids.map((id) => h('li', {}, w.name(type, atlas.get(type, id)))))));
    };
    return { title: item.title, load, nodes: [
      crumbs(['Stories', '#/stories'], [atlas.meta.eras.find(({ id }) => id === item.era).name]),
      h('h2', {}, item.title),
      h('p', { class: 'kindline' }, `By Paul Depew. ${length(item)}.`),
      rule(),
      h('p', { class: 'lead' }, item.lead),
      (item.notes.length > 0 || item.spoiler) && h('div', { class: 'notice-box' },
        item.notes.length > 0 && h('p', {}, h('strong', {}, 'Contains. '), `${item.notes.map((note, index) => (index ? note[0].toLowerCase() + note.slice(1) : note)).join(', ')}.`),
        item.spoiler && h('p', {}, h('strong', {}, 'Reveals. '), item.spoiler)),
      h('details', { class: 'cast' }, h('summary', {}, 'The people in it'), h('ul', { class: 'runin' }, item.cast.map(([name, text2]) => h('li', {}, h('strong', {}, name), `, ${text2}.`)))),
      item.parts.length > 1 && h('nav', { class: 'chips', 'aria-label': 'Parts' }, h('ul', {}, item.parts.map((title, index) => h('li', {}, h('a', { class: 'chip', href: routeTo({ view: 'story', id: item.id, part: index + 1 }) }, title))))),
      text,
      heading('Named in This Story'),
      h('dl', { class: 'mentions' }, group('place', 'Places'), group('region', 'Lands and waters'), group('lore', 'Encyclopedia'), group('house', 'Houses')),
      item.tale && [heading('As the World Tells It'), w.cards('tale', [item.tale])],
      h('nav', { class: 'pager', 'aria-label': 'More stories' },
        before && h('a', { href: hrefFor(route, 'story', before.id) }, h('small', {}, 'Previous story'), before.title),
        after && h('a', { href: hrefFor(route, 'story', after.id) }, h('small', {}, 'Next story'), after.title)),
      share(),
    ] };
  }

  return { place, region, house: houses, houses, index, encyclopedia, lore, chronicle, kingdom, about, tale, stories, story };
}
