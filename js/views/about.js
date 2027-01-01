import { h } from '../core/dom.js';

/** What the atlas is and how to use it. */
export function aboutViews(atlas, { rule, heading, quizCards, writer }) {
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
      h('p', {}, 'Heraldic charges are adapted from ', h('a', { href: 'https://game-icons.net', rel: 'noopener noreferrer' }, 'game-icons.net'), ' under the ', h('a', { href: 'https://creativecommons.org/licenses/by/3.0/', rel: 'noopener noreferrer' }, 'CC BY 3.0 license'), '. The map runs on ', h('a', { href: 'https://leafletjs.com', rel: 'noopener noreferrer' }, 'Leaflet'), '. The narrator of the stories is a computer voice, made with Kokoro.'),
      h('p', {}, 'See also ', w.name('region', atlas.region.get('scarlet-fields')), ', a good place to begin.'),
    ] };
  }

  return { about };
}
