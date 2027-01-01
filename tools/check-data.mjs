// Checks the data files for broken links and missing fields: npm run check
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cutLines } from '../js/reader/blocks.js';
import { KINDS } from '../js/reader/ambience.js';
import { KINDS as quick, WAYS } from '../js/reader/moments.js';
import { everyLine } from './narrate/lines.mjs';
import { indexStories } from './index-stories.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (name) => JSON.parse(readFileSync(`${root}data/${name}.json`, 'utf8'));
const [atlas, places, regions, houses, tales, lore, stories] = ['atlas', 'places', 'regions', 'houses', 'tales', 'lore', 'stories'].map(read);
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
const known = { region: ids(regions, 'regions'), house: ids(houses, 'houses'), tale: ids(tales, 'tales'), place: ids(places, 'places'), era: ids(atlas.eras, 'eras'), lore: ids(lore, 'lore'), story: ids(stories, 'stories'), category: ids(atlas.categories, 'categories'), quiz: ids(atlas.quizzes, 'quizzes') };
const kinds = ['capital', 'city', 'town', 'village', 'fort', 'ruin', 'landmark'];
const sigil = (item, where) => { if (item.sigil) expect(existsSync(`${root}assets/sigils/${item.sigil}.svg`), `${where}: missing sigil ${item.sigil}.svg`); };
const inside = ([x, y]) => x >= 110 && x <= 3469 && y >= 127 && y <= 1846;
const talesExist = (item, where) => item.tales?.forEach((id) => expect(known.tale.has(id), `${where}: no tale "${id}"`));

const loreExists = (item, where) => [...(item.lore ?? []), ...(item.see ?? [])].forEach((id) => expect(known.lore.has(id), `${where}: no lore "${id}"`));
for (const [name, list] of [['places', places], ['regions', regions], ['houses', houses], ['lore', lore]]) for (const item of list) loreExists(item, `${name}/${item.id}`);

for (const entry of lore) {
  const where = `lore/${entry.id}`;
  expect(known.category.has(entry.cat), `${where}: no category "${entry.cat}"`);
  expect(entry.name && entry.kind && entry.group && entry.lead && entry.body?.length, `${where}: name, kind, group, lead and body are all needed`);
  for (const file of [entry.image, entry.depth, entry.thumb, entry.card, entry.photo?.image]) expect(!file || existsSync(`${root}assets/lore/${file}`), `${where}: missing picture ${file}`);
  expect((!entry.image || entry.alt) && (!entry.photo || entry.photo.alt), `${where}: a picture needs alt text`);
  for (const { id } of (entry.sections ?? []).flatMap(({ family = [] }) => family)) expect(known.lore.has(id) && lore.find((item) => item.id === id).card, `${where}: "${id}" needs an entry with a card to stand in a family`);
  expect(!entry.shape || ['portrait', 'tall', 'diagram'].includes(entry.shape), `${where}: no picture shape "${entry.shape}"`);
  for (const { story, part, image, why } of [...(entry.read ?? []), ...(entry.source ? [{ ...entry.source, why: 'x' }] : [])]) {
    const found = stories.find(({ id }) => id === story);
    expect(found && why && (part === undefined || found.parts[part - 1]), `${where}: "${story}" needs to be a story, with a part that exists and a reason to read it`);
    expect(!image || existsSync(`${root}assets/lore/${image}`), `${where}: missing picture ${image}`);
  }
  expect(new Set(entry.read?.map(({ story, part }) => `${story}/${part}`)).size === (entry.read?.length ?? 0), `${where}: suggests the same part of a story twice`);
  expect(new Set(entry.see).size === (entry.see?.length ?? 0), `${where}: names the same entry twice in "see"`);
  expect(!entry.quiz || known.quiz.has(entry.quiz), `${where}: no quiz "${entry.quiz}"`);
}
const chart = read('stars');
for (const star of chart.stars) {
  const where = `stars/${star.id}`;
  expect(star.name && star.state && star.says && Array.isArray(star.lines) && Array.isArray(star.points), `${where}: name, state, says, lines and points are all needed`);
  expect(!(star.lines.length || star.points.length) || star.label, `${where}: a star on the chart needs a place for its label`);
  expect(!star.seal || /^[\ue000-\ue019 ]+$/.test(star.runes ?? ''), `${where}: its name is not in runes`);
  expect(!star.seal || (star.seal.slots.length === 8 && star.seal.rounds >= 600000 && existsSync(`${root}assets/sealed/${star.id}.bin`)), `${where}: its folio is not sealed properly. Run npm run seal`);
}
for (const file of readdirSync(`${root}assets/sealed`)) expect(chart.stars.some(({ id, seal }) => seal && `${id}.bin` === file), `assets/sealed/${file} belongs to no star`);
for (const { id, scrap } of lore) expect(!scrap || (scrap.text && scrap.from), `lore/${id}: a torn page needs its text, and where it is from`);
for (const quiz of atlas.quizzes) {
  const where = `quizzes/${quiz.id}`;
  expect(/^https:\/\//.test(quiz.href), `${where}: href must start with https://`);
  expect(known.category.has(quiz.cat), `${where}: no category "${quiz.cat}"`);
  expect(existsSync(`${root}assets/lore/${quiz.image}`), `${where}: missing picture ${quiz.image}`);
  expect(quiz.name && quiz.title && quiz.lead && quiz.questions && quiz.minutes, `${where}: name, title, lead, questions and minutes are all needed`);
}
const moods = ['mist', 'shadow', 'stars', 'void', 'light', 'dread', 'gilded', 'frozen', 'blind', 'tavern'];
const effects = ['dark', 'flood', 'violet', 'blue', 'pulse', 'invert', 'ring', 'clink', 'tremor'];
const cameras = ['across', 'back', 'in', 'out', 'down', 'up', 'away'];
const shotParts = ['x', 'y', 'zoom', 'focus', 'blur', 'ambient', 'lamp', 'lampX', 'lampY', 'reach', 'glow', 'dolly', 'shade', 'driftX', 'driftY', 'air', 'storm', 'stir', 'shake', 'over'];
const airs = ['rain', 'dust', 'stars', 'ash', 'mist', 'snow', 'night'];
const lights = ['sun', 'moon', 'fire', 'wytch', 'violet', 'pale', 'heaven'];
const marks = ['coin', 'crown', 'eye', 'leaf', 'moon', 'mug', 'paw', 'pebble', 'rabbit', 'raven', 'star'];
const weathers = Object.keys(KINDS);
const indexed = indexStories();
stories.forEach((story, at) => {
  const where = `stories/${story.id}`;
  expect(existsSync(`${root}data/stories/${story.id}.json`), `${where}: no text file`);
  expect(known.era.has(story.era), `${where}: no era "${story.era}"`);
  expect(!story.tale || known.tale.has(story.tale), `${where}: no tale "${story.tale}"`);
  const text = read(`stories/${story.id}`);
  const blocks = [...text.parts.flatMap(({ scenes }) => scenes.flatMap((scene) => scene.blocks)), ...text.coda];
  const art = [story.cover.art, ...blocks.flatMap((block) => [block.art, block.stage, ...(block.glimpses ?? []), ...(block.coin ?? [])]), ...text.sketchbook].filter(Boolean);
  const used = new Set();
  for (const { stage, lines, film } of blocks) {
    if (!film) continue;
    expect(existsSync(`${root}assets/stories/${film.depth}`), `${where}: the film of ${stage.src} has no depth map`);
    const captions = cutLines(lines, film.cuts ?? []).flat();
    expect(captions.length === lines.length + (film.cuts?.length ?? 0), `${where}: the film of ${stage.src} cuts its lines at words that are not there, or not in that order`);
    expect(film.shots?.length >= captions.length + 2, `${where}: the film of ${stage.src} needs a shot to open on, one for each of its ${captions.length} captions and one to end on`);
    expect(film.shots.every((shot) => Object.entries(shot).every(([name, value]) => shotParts.includes(name) && Number.isFinite(value))), `${where}: the film of ${stage.src} has a shot with a part that js/reader/film.js does not know`);
    expect([undefined, ...airs].includes(film.air) && [undefined, 'gold', 'red', 'blue'].includes(film.hue) && [undefined, 'fire', 'moon', 'pale', 'blood', 'wytch', 'violet'].includes(film.light), `${where}: the film of ${stage.src} has air, a hue or a light that js/reader/lens.js does not know`);
    expect((film.stir ?? []).length <= 4 && (film.stir ?? []).every((patch) => patch.length >= 6 && patch.length <= 8), `${where}: the film of ${stage.src} may stir up to four patches, of six to eight numbers`);
    used.add(film.depth);
  }
  for (const { src, width, height, alt } of art) {
    expect(existsSync(`${root}assets/stories/${src}`), `${where}: missing picture ${src}`);
    expect(!used.has(src), `${where}: picture ${src} is used twice`);
    expect(width > 0 && height > 0 && alt, `${where}: picture ${src} needs a width, a height and alt text`);
    used.add(src);
  }
  if (existsSync(`${root}assets/stories/${story.id}`)) for (const file of readdirSync(`${root}assets/stories/${story.id}`)) expect(used.has(`${story.id}/${file}`), `${where}: picture ${file} is never used`);
  for (const block of blocks) for (const { on } of block.glimpses ?? []) expect(block.text.includes(on), `${where}: no "${on}" in the paragraph that hides a sketch there`), expect(!on.includes('*'), `${where}: "${on}" may not include emphasis`);
  for (const { moment, src } of blocks.flatMap(({ glimpses, stage, moment }) => [...(glimpses ?? []), ...(moment ? [{ moment, src: stage?.src }] : [])])) {
    if (!moment) continue;
    const { kind, say, times, ways } = moment;
    expect(quick.includes(kind) && say && say.length <= 28 && Object.keys(moment).every((name) => ['kind', 'say', 'times', 'ways', 'then'].includes(name)), `${where}: the moment of ${src} needs a kind that js/reader/moments.js knows, and up to 28 letters to say`);
    expect(kind === 'swipe' ? ways?.length > 0 && ways.length <= 4 && ways.every((way) => way in WAYS) : !ways, `${where}: the moment of ${src} needs one to four ways (up, right, down or left), and only a swipe has them`);
    expect(times === undefined || (kind === 'time' && times >= 2 && times <= 4), `${where}: the moment of ${src} may only have two to four times, and only where the rings meet`);
  }
  for (const { stage, moment } of blocks) if (moment) expect(stage && effects.includes(moment.then), `${where}: a moment on a block belongs to a painting, and needs an effect in "then"`);
  for (const { stage, lines } of blocks) if (stage) expect(Array.isArray(lines) && lines.flat().every((line) => line && typeof line === 'string'), `${where}: the scene ${stage.src} needs a list of its lines, which may be empty`);
  for (const { stage, camera, at, ambience, lit, effect, lastEffect } of blocks) {
    expect([effect, lastEffect].every((name) => !name || effects.includes(name)), `${where}: unknown effect "${effect ?? lastEffect}"`);
    if (!stage) continue;
    expect(!lit || lights.includes(lit), `${where}: unknown light "${lit}"`);
    expect(!camera || cameras.includes(camera), `${where}: unknown camera "${camera}"`);
    expect(!at || (at.length === 2 && at.every((n) => n >= 0 && n <= 100)), `${where}: the camera of ${stage.src} needs a point given as two percentages`);
    expect(!ambience || weathers.includes(ambience), `${where}: unknown ambience "${ambience}"`);
  }
  expect(weathers.includes(story.cover.ambience) && marks.includes(story.cover.mark), `${where}: a cover needs an ambience and a mark that exist`);
  for (const { hold, rest, arrive } of blocks) expect([hold, rest].every((time) => time === undefined || (time > 0 && time <= 8)) && [undefined, 'slow', 'cut'].includes(arrive), `${where}: hold and rest are seconds, up to 8, and arrive is slow or cut`);
  for (const { mood, weather } of text.parts.flatMap(({ scenes }) => scenes)) expect(!mood || moods.includes(mood), `${where}: unknown mood "${mood}"`), expect(!weather || weathers.includes(weather), `${where}: unknown weather "${weather}"`);
  expect(story.cover.art || existsSync(`${root}assets/sigils/${story.cover.sigil}.svg`), `${where}: a cover needs a picture or a sigil`);
  expect(JSON.stringify(story.parts) === JSON.stringify(text.parts.map(({ title }) => title)), `${where}: its list of parts does not match its text`);
  story.places.forEach((id) => expect(known.place.has(id), `${where}: no place "${id}"`));
  expect(JSON.stringify(story.mentions) === JSON.stringify(indexed[at].mentions), `${where}: its list of mentions is out of date. Run "npm run index"`);
});

// A line with no recording is only silent, so it is a note and not a fault. A recording that the list names must be there.
const told = await everyLine();
for (const { id, narrated } of stories) {
  if (!narrated) { console.log(`Note: stories/${id} has no narrator`); continue; }
  const list = `${root}data/voice/${id}.json`;
  if (!existsSync(list)) { expect(false, `stories/${id}: narrated, and ${list} is missing`); continue; }
  const made = JSON.parse(readFileSync(list, 'utf8'));
  const files = new Set(readdirSync(`${root}assets/voice/${id}`).map((name) => name.replace('.mp3', '')));
  const silent = told[id].filter(({ key }) => !made[key]);
  for (const key of Object.keys(made)) expect(files.has(key), `voice/${id}: ${key}.mp3 is missing`);
  if (silent.length) console.log(`Note: stories/${id} has ${silent.length} lines without a recording, such as "${silent[0].text.slice(0, 60)}". See "Narration" in the README`);
}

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
  tale.stories?.forEach((id) => expect(known.story.has(id), `tales/${tale.id}: no story "${id}"`));
  expect(tale.title && tale.when && tale.teaser && tale.body?.length, `tales/${tale.id}: title, when, teaser and body are all needed`);
}
talesExist(atlas.kingdom, 'atlas/kingdom');
atlas.kingdom.order.forEach((id) => expect(known.region.has(id) && regions.find((item) => item.id === id).gives, `atlas/kingdom: "${id}" needs gives and takes`));

// Every stylesheet shares one set of animation names, and a second one with the same name silently replaces the first.
const animations = readdirSync(`${root}css`).filter((name) => name.endsWith('.css')).flatMap((name) => [...readFileSync(`${root}css/${name}`, 'utf8').matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]));
animations.forEach((name, at) => expect(animations.indexOf(name) === at, `css: two animations are named "${name}"`));

// The living 3D map keeps its own copy of the places, and a model for every landmark.
const table = (name) => JSON.parse(readFileSync(`${root}table/${name}.json`, 'utf8'));
const charted = new Map(table('data/places').map((place) => [place.id, place]));
for (const id of Object.keys(table('data/landmarks'))) {
  expect(charted.has(id), `table/landmarks: no place "${id}"`);
  expect(existsSync(`${root}table/models/${id}.glb`), `table/landmarks: missing model ${id}.glb`);
}
for (const id of Object.keys(table('models/creatures/index').names)) expect(existsSync(`${root}table/models/creatures/${id}.bin`), `table/creatures: missing ${id}.bin`);
for (const { id, lore: page } of charted.values()) expect(!page || known.lore.has(page), `table/${id}: no lore "${page}"`);
// A traveler is built from the quizzes: a body and a face for every people, and a token for every faith.
const quiz = table('data/quiz');
for (const { k } of quiz.people) for (const file of [`models/people/${k}.bin`, `art/${k}.webp`]) expect(existsSync(`${root}table/${file}`), `table/quiz: missing ${file}`);
for (const { k } of quiz.faith) {
  expect(existsSync(`${root}table/models/people/keep_${k}.bin`), `table/quiz: missing models/people/keep_${k}.bin`);
  expect(quiz.patrons[k]?.length, `table/quiz: no patrons for "${k}"`);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const apart = places.filter((place) => charted.has(place.id) && ['name', 'lead', 'body', 'fame'].some((key) => !same(place[key], charted.get(place.id)[key]))).map(({ id }) => id);
if (apart.length) console.log(`Note: the 3D map (table/data/places.json) words these places differently: ${apart.join(', ')}`);

const used = new Set([...places, ...houses].map((item) => item.sigil).concat('unrecorded'));
const unused = readdirSync(`${root}assets/sigils`).map((name) => name.replace('.svg', '')).filter((name) => !used.has(name));
if (unused.length) console.log(`Note: unused sigils: ${unused.join(', ')}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Data is sound: ${places.length} places, ${regions.length} regions, ${houses.length} houses, ${tales.length} histories, ${lore.length} encyclopedia entries, ${stories.length} stories.`);
