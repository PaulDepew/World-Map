/**
 * Finds the names of things in ordinary prose, so that writing never needs link markup.
 * Used by the page and by tools/index-stories.mjs.
 */
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]");

export function createLinker(targets) {
  const byName = new Map();
  const key = (name) => name.replace(/’/g, "'").replace(/^The /, 'the ');
  for (const { type, id, names } of targets) for (const name of names) if (!byName.has(key(name))) byName.set(key(name), { type, id });
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map((name) => escape(name).replace(/^the /, '[Tt]he '));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}’'-])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu');

  /** Split text into plain strings and { text, type, id } links. Each thing is linked once per `seen` set. */
  return function link(text, seen = new Set()) {
    const parts = [];
    let from = 0;
    for (const match of text.matchAll(pattern)) {
      const target = byName.get(key(match[0]));
      const mark = `${target.type}/${target.id}`;
      if (seen.has(mark)) continue;
      seen.add(mark);
      if (match.index > from) parts.push(text.slice(from, match.index));
      parts.push({ text: match[0], ...target });
      from = match.index + match[0].length;
    }
    if (from < text.length) parts.push(text.slice(from));
    return parts;
  };
}

/** The names each kind of thing answers to. An entry can set its own with `match`, or opt out with `nolink`. */
export function linkTargets({ lore, places, regions, houses, tales }) {
  const named = (type, list, names) => list.filter((item) => !item.nolink).map((item) => ({ type, id: item.id, names: item.match ?? names(item) }));
  return [
    ...named('lore', lore, (item) => [item.name]),
    ...named('place', places, (item) => [item.name.replace(/ \(.*\)$/, '')]),
    ...named('region', regions, (item) => [item.name]),
    ...named('house', houses, (item) => [item.name]),
    ...named('tale', tales, (item) => [item.title]),
  ];
}
