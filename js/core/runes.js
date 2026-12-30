/**
 * The runes of the Sealed Folios. Each rune is one letter, everywhere on the site, so a patient reader can work them out.
 * In the font a rune has a code of its own, which keeps the names from being read or searched for as plain letters.
 */
const ORDER = 'qmzvatkeyrnwcioxhupgsdlbfj';
const FIRST = 0xe000;

/** Words as runes. Capitals, accents and marks are left out, because the runes have none. */
export const toRunes = (text) => text.normalize('NFD').toLowerCase().replace(/[^a-z\s]/g, '').replace(/[a-z]/g, (letter) => String.fromCharCode(FIRST + ORDER.indexOf(letter)));
/** The same runes as numbers, for readers who cannot see their shapes: "4-19-7 12-3". */
export const runeNumbers = (runes) => runes.trim().split(/\s+/).map((word) => Array.from(word, (rune) => rune.charCodeAt(0) - FIRST + 1).join('-')).join(' ');
