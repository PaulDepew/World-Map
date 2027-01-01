/**
 * Every line of a story that is read aloud has a recording named after its words, so the voice and the page cannot
 * come apart: change a word, and the line has no recording until one is made (see tools/narrate).
 */
export function say(text) { // cyrb53, a short fingerprint. It is a name, and protects nothing
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let at = 0; at < text.length; at += 1) {
    const letter = text.charCodeAt(at);
    a = Math.imul(a ^ letter, 2654435761);
    b = Math.imul(b ^ letter, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** The lines of a stanza are read as one. */
export const spoken = (line) => (Array.isArray(line) ? line.join('\n') : line);
