import { h } from '../core/dom.js';
import { enliven } from '../core/living.js';
import { look } from '../core/look.js';
import { routeTo } from '../core/router.js';
import { runeNumbers, toRunes } from '../core/runes.js';

/** The encyclopedia, its entries and the Grand Design. */
export function encyclopediaViews(atlas, { rule, star, heading, iconOf, quizCard, quizCards, writer, marks, draftNote, share, crumbs, otherNames, filter, itemLink, portraitLink }) {
  function encyclopedia(route) {
    const listOf = (category) => {
      const groups = new Map();
      for (const item of atlas.entries.filter(({ cat }) => cat === category.id)) groups.set(item.group, [...(groups.get(item.group) ?? []), item]);
      return groups;
    };
    const row = (item, face) => ({
      row: h('li', {}, face && item.card ? portraitLink(routeTo({ view: 'lore', id: item.id }), item) : itemLink(routeTo({ view: 'lore', id: item.id }), iconOf('lore', item), item.name, item.kind)),
      text: [item.name, ...(item.alias ?? [])].join(' ').toLowerCase(),
    });
    if (route.id) {
      const category = atlas.category(route.id);
      const quiz = atlas.meta.quizzes.find(({ cat }) => cat === category.id);
      const entries = [...listOf(category)].map(([name, list]) => {
        const gallery = list.filter(({ card }) => card).length > 1;
        // An overview of the group leads it. Then the portraits stand together, and entries without one follow.
        const order = (item) => (item.sections?.some(({ family }) => family) ? 0 : item.card ? 1 : 2);
        const shown = gallery ? [...list].sort((one, other) => order(one) - order(other)) : list;
        const items = shown.map((item) => row(item, gallery));
        return { group: h('div', { class: `group is-lore${gallery ? ' is-gallery' : ''}` }, h('h3', {}, name), h('ul', {}, items.map((each) => each.row))), items, text: name.toLowerCase() };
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

  /** A picture that opens larger when it is selected. */
  function figure(art, shape) {
    const image = (props) => h('img', { src: `assets/lore/${art.image}`, alt: art.alt, ...props });
    const open = h('button', { type: 'button', class: 'figure-open', onclick: () => look(image()) }, h('span', { class: 'sr' }, 'Look closer: '), image({ loading: 'lazy' }));
    if (art.depth) requestAnimationFrame(() => enliven(open, `assets/lore/${art.image}`, `assets/lore/${art.depth}`)); // once it is on the page
    return h('figure', { class: `figure${shape}` }, open,
      (art.caption || art.source) && h('figcaption', {}, art.caption, art.source && [' From ', h('a', { href: partOf(art.source) }, atlas.story.get(art.source.story).title), '.']));
  }
  const partOf = ({ story, part }) => routeTo({ view: 'story', id: story, part: part > 1 ? part : undefined });

  /** Stories worth reading for this entry, each opened at the part that matters. */
  const suggestion = ({ story, part, image, why }) => {
    const { title, parts, spoiler } = atlas.story.get(story);
    return h('li', {}, h('a', { class: 'link is-tale', href: partOf({ story, part }) },
      h('img', { src: `assets/lore/${image}`, alt: '', loading: 'lazy', width: 192, height: 192 }),
      h('strong', {}, title), ' ', h('span', {}, why), ' ',
      h('small', {}, [parts.length > 1 && parts[part - 1], spoiler && 'contains revelations'].filter(Boolean).join(', '))));
  };

  /** A page torn out of somebody's notes, with what other hands have written beside it. */
  const scrap = ({ text, from, margin, alphabet }) => h('aside', { class: 'scrap', 'aria-label': 'A torn page' },
    h('p', {}, text),
    alphabet && h('ul', { class: 'copybook' }, Array.from(alphabet, (letter) => h('li', {}, h('span', { 'aria-hidden': 'true' }, toRunes(letter)), h('span', { class: 'sr' }, `Rune ${runeNumbers(toRunes(letter))} is `), h('b', {}, letter)))),
    h('p', { class: 'scrap-from' }, from), margin?.map((note) => h('p', { class: 'scrap-margin' }, h('span', { class: 'sr' }, 'In the margin: '), note)));

  /** The old stars are fetched only for the page that shows them. */
  const chart = () => {
    const place = h('div', { class: 'stars' }, h('p', { role: 'status' }, 'Unrolling the chart…'));
    import('./stars.js').then(({ starChart }) => starChart(place)).catch((error) => { console.warn(error); place.replaceChildren(h('p', { role: 'status' }, 'The chart could not be fetched. Check your connection and reload the page.')); });
    return place;
  };

  function loreBody(item, route, w) {
    const section = ({ title, body, items, list, verse, numbered, family, even }) => [heading(title), w.paragraphs(body),
      family && h('ul', { class: `family${even ? ' is-even' : ''}` }, family.map(({ id, text }) => h('li', {}, portraitLink(w.href('lore', id), atlas.lore.get(id), text)))),
      list && w.list(list), items && w.runIn(items),
      numbered && h('ol', { class: 'plain' }, numbered.map((text) => h('li', {}, w.prose(text)))),
      verse && h('div', { class: 'verse' }, verse.map(({ lines, response }) => h('div', {}, h('p', {}, lines.map((line, at) => [at > 0 && h('br'), w.prose(line)])), response && h('p', { class: 'response' }, response))))];
    const see = item.see ?? [];
    const from = atlas.mentionsOf('lore', item.id);
    const pick = (type) => from.filter((each) => each.type === type).map(({ id }) => id);
    const onMap = [...pick('place').filter((id) => atlas.place.get(id).lore?.includes(item.id)), ...pick('region').filter((id) => atlas.region.get(id).lore?.includes(item.id))];
    const read = item.read ?? [];
    const suggested = new Set([...read.map(({ story }) => story), item.source?.story]);
    const stories = pick('story').filter((id) => !suggested.has(id));
    return [
      item.lead && h('p', { class: 'lead' }, item.lead),
      item.image && figure(item, item.shape ? ` is-${item.shape}` : ''),
      item.quote && h('blockquote', {}, h('p', {}, '“', w.prose(item.quote[0]), '”'), h('footer', {}, w.prose(item.quote[1]))),
      (item.stats || item.alias) && w.stats([['Also called', otherNames(item)], ...(item.stats ?? [])]),
      h('div', { class: 'body' }, item.draft && star(), w.paragraphs(item.body)),
      item.table && w.table(item.table),
      item.sections?.map(section),
      item.chart && chart(),
      item.quiz && h('div', { class: 'quiz-slot' }, quizCard(atlas.quiz(item.quiz))),
      read.length > 0 && [heading('Stories to Read'), h('ul', { class: 'links' }, read.map(suggestion))],
      onMap.length > 0 && [heading('On the Map'), h('div', { class: 'pairs' }, h('ul', { class: 'links' }, onMap.map((id) => w.card(atlas.place.has(id) && pick('place').includes(id) ? 'place' : 'region', id))))],
      see.length > 0 && [heading('See Also'), h('div', { class: 'pairs' }, w.cards('lore', see, (entry) => entry.kind))],
      item.photo && figure(item.photo, ' is-photo'),
      item.scrap && scrap(item.scrap),
      stories.length > 0 && [heading(read.length > 0 ? 'Also Named In' : 'In the Stories'), h('ul', { class: 'inline' }, stories.map((id) => h('li', {}, w.name('story', atlas.story.get(id)))))],
      w.mentioned('lore', item.id, [...marks('lore', see), ...marks('story', [...suggested, ...stories]), ...marks('place', onMap), ...marks('region', onMap)]),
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
    return { title: item.name, wide: item.chart, nodes: [
      crumbs(['Encyclopedia', '#/encyclopedia'], [category.name, routeTo({ view: 'encyclopedia', id: category.id })]),
      head, h('p', { class: 'kindline' }, item.kind), rule(),
      loreBody(item, route, w),
      besideId ? h('p', { class: 'actions' }, h('a', { class: 'button', href: routeTo({ view: 'lore', id: item.id }) }, 'Open in the encyclopedia')) : share(),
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

  return { encyclopedia, lore, kingdom };
}
