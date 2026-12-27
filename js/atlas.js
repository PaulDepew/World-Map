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

const byId = (list) => new Map(list.map((item) => [item.id, item]));
const fold = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').toLowerCase();

export async function loadAtlas() {
  const files = ['atlas', 'places', 'regions', 'houses', 'tales'];
  const [meta, places, regions, houses, tales] = await Promise.all(files.map(async (name) => {
    const response = await fetch(`data/${name}.json`);
    if (!response.ok) throw new Error(`data/${name}.json returned ${response.status}`);
    return response.json();
  }));
  return new Atlas(meta, places, regions, houses, tales);
}

export class Atlas {
  constructor(meta, places, regions, houses, tales) {
    Object.assign(this, { meta, places, regions, houses, tales });
    this.place = byId(places);
    this.region = byId(regions);
    this.house = byId(houses);
    this.tale = byId(tales);
  }

  get(type, id) { return this[type]?.get?.(id); }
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
    for (const item of this.tales) add('tale', item, [item.title], 'Tale');
    for (const result of results) {
      if (result.type === 'region') result.name = this.region.get(result.id).name;
      if (result.type === 'house') result.name = this.house.get(result.id).name;
    }
    return results.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name)).slice(0, 9);
  }
}
