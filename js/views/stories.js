import { h, formatNumber } from '../core/dom.js';
import { bookmark } from '../core/store.js';

/** The bookshelf. The stories themselves open in the reader, js/reader. */
export function storyViews(atlas, { rule, heading, minutes, hrefFor }) {
  function book(route, story) {
    const { cover } = story;
    const mark = bookmark.of(story.id);
    const progress = mark ? `${Math.round(mark.share * 100)}% read` : bookmark.isRead(story.id) && 'Read';
    const node = h('a', { class: `volume${cover.full ? ' is-full' : ''}`, href: hrefFor(route, 'story', story.id) },
      h('span', { class: 'volume-face' }, cover.art
        ? h('img', { src: `assets/stories/${cover.art.src}`, alt: '', width: cover.art.width, height: cover.art.height, loading: 'lazy' })
        : h('img', { class: 'volume-sigil', src: `assets/sigils/${cover.sigil}.svg`, alt: '', width: 84, height: 99, loading: 'lazy' })),
      h('strong', {}, story.title), ' ',
      h('span', {}, story.lead), ' ',
      h('small', {}, [`${minutes(story.words)} minutes`, story.drawings && `${formatNumber(story.drawings)} drawings`, story.spoiler && 'contains revelations', progress].filter(Boolean).join(', ')));
    node.style.setProperty('--tone', cover.tone);
    return h('li', {}, node);
  }

  function stories(route) {
    return { title: 'Stories', nodes: [
      h('h2', {}, 'The Stories'),
      h('p', { class: 'kindline' }, 'Tales of Aeterno, by Paul Depew'),
      rule(),
      h('div', { class: 'notice-box' }, h('p', {}, h('strong', {}, 'Before you read. '), 'These follow people who know more than the atlas does, and some of them reveal things that no character in your campaign would know. Several are dark. Each one says so on its cover.')),
      ['stars', 'present'].map((era) => [heading(atlas.meta.eras.find(({ id }) => id === era).name), h('ul', { class: 'bookshelf' }, atlas.stories.filter((story) => story.era === era).map((story) => book(route, story)))]),
      heading('Shorter Histories'), h('p', {}, 'The ', h('a', { href: '#/chronicle' }, 'Chronicle'), ' tells the legends as ordinary people know them.'),
    ] };
  }

  return { stories };
}
