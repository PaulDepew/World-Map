import { h } from '../core/dom.js';

/** The chronicle and each short history in it. */
export function chronicleViews(atlas, { rule, heading, writer }) {
  function chronicle(route) {
    const w = writer(route);
    return { title: 'Chronicle', nodes: [
      h('h2', {}, 'The Chronicle'),
      h('p', { class: 'kindline' }, 'History as it is told, which is not always as it was'),
      rule(),
      atlas.meta.eras.map((era) => [heading(era.name), h('p', { class: 'kindline' }, era.note), w.cards('tale', atlas.tales.filter((tale) => tale.era === era.id).map(({ id }) => id), (tale) => tale.when)]),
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

  return { chronicle, tale };
}
