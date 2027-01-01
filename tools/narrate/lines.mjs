// Lists every line that is read aloud, for tools/narrate/record.py: node tools/narrate/lines.mjs
import { readFile, readdir } from 'node:fs/promises';
import { cutLines } from '../../js/reader/blocks.js';
import { say, spoken } from '../../js/reader/say.js';

const at = new URL('../../data/stories/', import.meta.url);

/** The lines of one story in the order of the page: [{ key, text, kind }]. */
export function linesOf(story) {
  const lines = [];
  const add = (line, kind) => { const text = spoken(line); lines.push({ key: say(text), text, kind }); };
  const walk = (each) => {
    if (typeof each === 'string') add(each, 'line');
    else if (each.stage) { for (const cue of each.film ? (each.film.cuts ? cutLines(each.lines, each.film.cuts) : each.lines.map((line) => [line])).flat() : each.lines) add(cue, Array.isArray(cue) ? 'verse' : 'caption'); }
    else if (each.verse) add(each.verse, 'verse');
    else if (each.sign) add(each.label, 'line');
    else if (each.text) add(each.text, ['beat', 'voice', 'shout'].find((way) => each[way]) ?? 'line');
  };
  for (const part of story.parts) {
    add(part.title, 'title');
    for (const scene of part.scenes) scene.blocks.forEach(walk);
  }
  story.coda.forEach(walk);
  return lines;
}
export async function everyLine() {
  const all = {};
  for (const name of (await readdir(at)).filter((each) => each.endsWith('.json'))) { const story = JSON.parse(await readFile(new URL(name, at), 'utf8')); all[story.id] = linesOf(story); }
  return all;
}
if (process.argv[1]?.endsWith('lines.mjs')) console.log(JSON.stringify(await everyLine()));
