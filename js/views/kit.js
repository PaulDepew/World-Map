import { h } from '../core/dom.js';
import { routeTo } from '../core/router.js';

const rule = () => h('hr', { class: 'rule' });
const star = () => h('span', { class: 'star', title: 'Drafted for this atlas', role: 'img', 'aria-label': '(drafted for this atlas)' }, ' ✦');
const heading = (text, mark) => h('h3', {}, text, mark);
const HOSTS = new Set(['place', 'region', 'house', 'houses', 'chronicle', 'kingdom']); // pages that lore unfolds beside
const KIND_NAMES = { place: 'Places', region: 'Lands and waters', house: 'Houses', lore: 'Encyclopedia', tale: 'Histories', story: 'Stories' };
const minutes = (words) => Math.max(1, Math.round(words / 230));

/** What every page is built from: links that find themselves, stat blocks, cards and lists. */
export function createKit(atlas) {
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
      href: (type, id) => hrefFor(route, type, id),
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

  const otherNames = ({ alias = [] }) => alias.length > 0 && h('span', {}, alias.filter((name) => !alias.includes(`The ${name}`)).join(', '));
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

  /** A portrait with a name beneath it, for people who are known by their faces. */
  const portraitLink = (href, item, note) => h('a', { class: 'item is-portrait', href }, h('img', { src: `assets/lore/${item.card}`, alt: '', loading: 'lazy', width: 330, height: 440 }), h('span', {}, item.name, note && h('small', {}, note)));

  return { rule, star, heading, minutes, drafted, iconOf, quizCard, quizCards, hrefFor, writer, marks, process, draftNote, share, crumbs, storiesOf, otherNames, filter, itemLink, portraitLink };
}
