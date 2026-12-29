// Finds which entries each story mentions and records them in data/stories.json: npm run index
// Run it after changing a story or adding an entry. `npm run check` says when it is out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createLinker, linkTargets } from '../js/core/linker.js';

const root = fileURLToPath(new URL('../data/', import.meta.url));
const read = (name) => JSON.parse(readFileSync(`${root}${name}.json`, 'utf8'));
const link = createLinker(linkTargets({ lore: read('lore'), places: read('places'), regions: read('regions'), houses: read('houses'), tales: read('tales') }));

export function indexStories() {
  return read('stories').map((story) => {
    const { parts, coda } = read(`stories/${story.id}`);
    const seen = new Set();
    const words = (block) => (typeof block === 'string' ? [block] : block.verse ?? block.lines?.flat() ?? [block.text ?? '']);
    for (const block of [...parts.flatMap(({ scenes }) => scenes.flatMap(({ blocks }) => blocks)), ...coda]) for (const text of words(block)) link(text, seen);
    for (const id of story.places) seen.add(`place/${id}`);
    const skip = new Set(story.unlisted ?? []);
    return { ...story, mentions: [...seen].filter((mark) => !skip.has(mark) && !mark.startsWith('tale/')).sort() };
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stories = indexStories();
  writeFileSync(`${root}stories.json`, `${JSON.stringify(stories, null, 1)}\n`);
  for (const { id, mentions } of stories) console.log(`${id}: ${mentions.length} mentions`);
}
