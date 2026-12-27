// Checks the data files for broken links and missing fields: npm run check
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => JSON.parse(readFileSync(`${root}data/${name}.json`, 'utf8'));
const [atlas, places, regions, houses, tales] = ['atlas', 'places', 'regions', 'houses', 'tales'].map(read);
const problems = [];
const expect = (ok, message) => { if (!ok) problems.push(message); };
const ids = (list, name) => {
  const set = new Set();
  for (const { id } of list) {
    expect(/^[a-z0-9-]+$/.test(id ?? ''), `${name}: "${id}" is not a valid id`);
    expect(!set.has(id), `${name}: "${id}" is used twice`);
    set.add(id);
  }
  return set;
};
const known = { region: ids(regions, 'regions'), house: ids(houses, 'houses'), tale: ids(tales, 'tales'), place: ids(places, 'places'), era: ids(atlas.eras, 'eras') };
const kinds = ['capital', 'city', 'town', 'village', 'fort', 'ruin', 'landmark'];
const sigil = (item, where) => { if (item.sigil) expect(existsSync(`${root}assets/sigils/${item.sigil}.svg`), `${where}: missing sigil ${item.sigil}.svg`); };
const inside = ([x, y]) => x >= 110 && x <= 3469 && y >= 127 && y <= 1846;
const talesExist = (item, where) => item.tales?.forEach((id) => expect(known.tale.has(id), `${where}: no tale "${id}"`));

for (const place of places) {
  const where = `places/${place.id}`;
  expect(place.name, `${where}: no name`);
  expect(kinds.includes(place.kind), `${where}: unknown kind "${place.kind}"`);
  expect(known.region.has(place.region), `${where}: no region "${place.region}"`);
  expect(atlas.realms[place.realm], `${where}: no realm "${place.realm}"`);
  expect(!place.house || known.house.has(place.house), `${where}: no house "${place.house}"`);
  expect(inside([place.x, place.y]), `${where}: off the map`);
  expect(!place.sigil || place.shield?.length === 2, `${where}: a sigil needs a shield offset, such as [0, -36]`);
  if (place.people) expect(place.people.reduce((sum, { share }) => sum + share, 0) === 100, `${where}: people do not add up to 100`);
  sigil(place, where);
  talesExist(place, where);
}
for (const region of regions) {
  const where = `regions/${region.id}`;
  expect(['land', 'water'].includes(region.type), `${where}: type must be land or water`);
  expect(region.type === 'water' || atlas.realms[region.realm], `${where}: no realm "${region.realm}"`);
  expect(region.label?.length >= 2 && region.label.every(inside), `${where}: label is missing or off the map`);
  expect(region.hh > 0, `${where}: no label half-height`);
  expect(Array.isArray(region.shapes), `${where}: no shapes`);
  talesExist(region, where);
}
for (const house of houses) {
  const where = `houses/${house.id}`;
  expect(['great', 'minor', 'traitor', 'imperial'].includes(house.rank), `${where}: unknown rank`);
  expect(!house.seat || known.place.has(house.seat), `${where}: no seat "${house.seat}"`);
  expect(!house.motto || house.latin, `${where}: a motto needs its original`);
  expect(house.sigil, `${where}: no sigil`);
  sigil(house, where);
}
for (const tale of tales) {
  expect(known.era.has(tale.era), `tales/${tale.id}: no era "${tale.era}"`);
  expect(tale.title && tale.when && tale.teaser && tale.body?.length, `tales/${tale.id}: title, when, teaser and body are all needed`);
}
talesExist(atlas.kingdom, 'atlas/kingdom');
atlas.kingdom.order.forEach((id) => expect(known.region.has(id) && regions.find((item) => item.id === id).gives, `atlas/kingdom: "${id}" needs gives and takes`));

const used = new Set([...places, ...houses].map((item) => item.sigil).concat('unrecorded'));
const unused = readdirSync(`${root}assets/sigils`).map((name) => name.replace('.svg', '')).filter((name) => !used.has(name));
if (unused.length) console.log(`Note: unused sigils: ${unused.join(', ')}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Data is sound: ${places.length} places, ${regions.length} regions, ${houses.length} houses, ${tales.length} tales.`);
