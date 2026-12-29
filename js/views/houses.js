import { h } from '../core/dom.js';

/** The roll of houses. */
export function houseViews(atlas, { rule, writer }) {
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

  return { house: houses, houses };
}
