import { createLinker, linkTargets } from './linker.js';

/** Loads the data files and answers questions about them. */

// The printed grid, in the pixel space of the original 3582 x 1971 map.
export const GRID = { x: 109.8, y: 124, width: 305.6, height: 287.4, columns: 11, rows: 'ABCDEF' };
export const IMAGE = { left: 110, top: 127, right: 3469, bottom: 1846 };
export const PIXELS_PER_MILE = 424 / 400;

const KINDS = {
  capital: 'Capital city', city: 'City', town: 'Town', village: 'Village',
  fort: 'Stronghold', ruin: 'Ruin', landmark: 'Remote place',
};

export function gridRef(x, y) {
  const column = Math.floor((x - GRID.x) / GRID.width) + 1;
  const row = GRID.rows[Math.floor((y - GRID.y) / GRID.height)];
  return row && column >= 1 && column <= GRID.columns ? `${row}${column}` : '';
}

/** Dungeon Master's Guide (2024) settlement sizes. */
export function settlementSize(population) {
  if (!population) return null;
  if (population <= 500) return { size: 'Village', price: '20 GP' };
  if (population <= 5000) return { size: 'Town', price: '2,000 GP' };
  return { size: 'City', price: '200,000 GP' };
}

const TYPES = ['place', 'region', 'house', 'tale', 'lore', 'story'];
// Fields that hold ids, file names and the like, and not writing.
const SILENT = new Set(['id', 'name', 'alias', 'match', 'image', 'alt', 'thumb', 'card', 'caption', 'photo', 'color', 'quiz', 'sigil', 'cat', 'group', 'see', 'lore', 'tales', 'stories', 'house', 'seat', 'realm', 'region', 'kind', 'draft', 'lead', 'title', 'era', 'latin', 'rank', 'element', 'sage', 'story', 'why', 'shape', 'depth']);

const byId = (list) => new Map(list.map((item) => [item.id, item]));
const fold = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();

export async function loadAtlas() {
  const files = ['atlas', 'places', 'regions', 'houses', 'tales', 'lore', 'stories'];
  const [meta, places, regions, houses, tales, lore, stories] = await Promise.all(files.map(async (name) => {
    const response = await fetch(`data/${name}.json`);
    if (!response.ok) throw new Error(`data/${name}.json returned ${response.status}`);
    return response.json();
  }));
  return new Atlas({ meta, places, regions, houses, tales, entries: lore, stories });
}

export class Atlas {
  constructor(data) {
    Object.assign(this, data);
    const { places, regions, houses, tales, entries, stories } = this;
    this.place = byId(places);
    this.region = byId(regions);
    this.house = byId(houses);
    this.tale = byId(tales);
    this.lore = byId(entries);
    this.story = byId(stories);
    this.link = createLinker(linkTargets({ ...this, lore: entries }));
  }

  get(type, id) { return TYPES.includes(type) ? this[type].get(id) : undefined; }
  name(type, id) { const item = this.get(type, id); return item.name ?? item.title; }
  category(id) { return this.meta.categories.find((item) => item.id === id); }
  quiz(id) { return this.meta.quizzes.find((item) => item.id === id); }
  sigil(item) { return `assets/sigils/${item.sigil ?? 'unrecorded'}.svg`; }
  kind(place) { return KINDS[place.kind]; }
  realm(item) { return this.meta.realms[item.realm]; }
  isStub(item) { return !item.body?.length; }
  placesIn(regionId) { return this.places.filter((place) => place.region === regionId); }
  housesIn(regionId) { return this.houses.filter((house) => house.seat && this.place.get(house.seat).region === regionId); }

  center(region) {
    const points = region.label;
    return points[Math.floor(points.length / 2)];
  }

  taleLinks(taleId) {
    const tells = (item) => item.tales?.includes(taleId);
    return [
      ...this.places.filter(tells).map((item) => ({ type: 'place', item })),
      ...this.regions.filter(tells).map((item) => ({ type: 'region', item })),
    ];
  }

  /** Everything that names or lists each thing, as a map from "type/id" to [{ type, id }]. Built once, when first needed. */
  get mentions() {
    this.graph ??= this.buildMentions();
    return this.graph;
  }

  buildMentions() {
    const graph = new Map();
    const add = (type, id, from) => {
      const mark = `${type}/${id}`;
      if (mark === `${from.type}/${from.id}`) return;
      if (!graph.has(mark)) graph.set(mark, new Map());
      graph.get(mark).set(`${from.type}/${from.id}`, from);
    };
    const texts = (value, field) => {
      if (typeof value === 'string') return SILENT.has(field) ? [] : [value];
      if (field === 'scrap') return []; // a torn page links to nothing
      if (field === 'stats') return value.map(([, text]) => text); // the terms are labels
      if (Array.isArray(value)) return value.flatMap((each) => texts(each, field));
      return value && typeof value === 'object' ? Object.entries(value).flatMap(([name, each]) => texts(each, name)) : [];
    };
    for (const [type, list] of [['lore', this.entries], ['place', this.places], ['region', this.regions], ['house', this.houses], ['tale', this.tales]]) {
      for (const item of list) {
        const from = { type, id: item.id };
        const seen = new Set();
        for (const text of [...texts(item), ...(item.people ?? []).map(({ name }) => name)]) for (const part of this.link(text, seen)) if (part.id) add(part.type, part.id, from);
        for (const id of [...(item.lore ?? []), ...(item.see ?? []), ...(item.sections ?? []).flatMap(({ family = [] }) => family.map((each) => each.id))]) add('lore', id, from);
        for (const id of item.tales ?? []) add('tale', id, from);
        if (item.house) add('house', item.house, from);
        for (const { story } of [...(item.read ?? []), ...(item.source ? [item.source] : [])]) add('story', story, from);
      }
    }
    for (const story of this.stories) {
      const from = { type: 'story', id: story.id };
      for (const mark of story.mentions) add(...mark.split('/'), from);
    }
    return graph;
  }

  mentionsOf(type, id) { return [...(this.mentions.get(`${type}/${id}`)?.values() ?? [])]; }

  search(query) {
    const needle = fold(query.trim());
    if (!needle) return [];
    const results = [];
    const add = (type, item, names, note, sigil) => {
      const folded = names.map(fold);
      const starts = folded.findIndex((name) => name.startsWith(needle) || name.split(' ').some((word) => word.startsWith(needle)));
      const includes = folded.findIndex((name) => name.includes(needle));
      if (includes < 0) return;
      const score = folded[0].startsWith(needle) ? 0 : starts === 0 ? 1 : starts > 0 ? 2 : 3;
      const alias = includes > 0 && !folded[0].includes(needle) ? `Also called ${names[includes]}. ` : '';
      results.push({ type, id: item.id, name: names[0], note: alias + note, sigil, score });
    };
    for (const item of this.places) add('place', item, [item.name, ...(item.alias ?? [])], `${this.kind(item)}, ${this.region.get(item.region).name}`, this.sigil(item));
    for (const item of this.regions) add('region', item, [item.name.replace(/^The /, ''), item.name, ...(item.alias ?? [])], item.type === 'water' ? 'Water' : 'Region');
    for (const item of this.houses) add('house', item, [item.name.replace(/^House /, ''), item.name], item.rank === 'imperial' ? 'Imperial House' : 'Noble house', this.sigil(item));
    for (const item of this.tales) add('tale', item, [item.title], 'History');
    for (const item of this.entries) add('lore', item, [item.name.replace(/^The /, ''), item.name, ...(item.alias ?? [])], `${item.kind}, ${this.category(item.cat).name}`, item.thumb && `assets/lore/${item.thumb}`);
    for (const item of this.stories) add('story', item, [item.title.replace(/^The /, ''), item.title, ...item.cast.map(([name]) => name)], 'Story');
    for (const item of this.meta.quizzes) add('quiz', item, [item.name, item.title, `${this.category(item.cat).name} quiz`], `Opens the ${item.questions}-question quiz`, `assets/lore/${item.image}`);
    for (const result of results) {
      if (result.type !== 'quiz') result.name = this.name(result.type, result.id);
    }
    return results.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name)).slice(0, 12);
  }
}
