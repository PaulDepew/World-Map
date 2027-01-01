// A person's own character, as a record. The three quizzes keep the same one: {who, aether, people, faith, patron, hold}.
// Only `look` is added here. The whole of it fits in one short line, so that it can be passed in a link now and kept in a living world later.
const FIELDS = ['who', 'aether', 'people', 'faith', 'patron', 'hold'];
const LOOK = ['frame', 'hair', 'beard', 'hat', 'trim', 'skin', 'hairc', 'main', 'second'];
const COUNTS = LOOK.slice(0, 5);
const KEY = 'aeterno3d.traveler';
// These have one body each. Everybody else comes broad or slender.
export const ONE_FRAME = ['pride', 'empire', 'dova', 'exion', 'gill', 'velkin'];
export const LOOKS = {
  human: {
    skin: ['#f0cdb0', '#d9a582', '#c08e6c', '#a5714c', '#855536', '#6b432b', '#4b2f20'],
    hair: ['#17110d', '#3a2618', '#6a4224', '#a06a34', '#cfae6a', '#8f3a1e', '#b9b2a6', '#e9e4da'],
  },
  pride: {
    skin: ['#c28a4e', '#a9683a', '#d8b27a', '#8c8a88', '#4a3c34'],
    hair: ['#8a4520', '#3a2216', '#b5763a', '#1c1512', '#d9c8a8'],
  },
  empire: { skin: ['#c67a34', '#e6dccb', '#8c6a48', '#3a3238'], hair: ['#2c1a12', '#4a3424', '#14100f'] },
  dova: { skin: ['#9db183', '#a7aab0', '#a08fb8', '#7f9a94'], hair: ['#8d78ae', '#6f9a7a', '#8f8fa8', '#b08a9a'] },
  exion: { skin: ['#a3926a', '#a9b0b8', '#8a6a4a', '#5a6068'], hair: ['#a3926a'] },
  gill: { skin: ['#5f8a86', '#4f7aa0', '#8fa6a8', '#6a8a5a', '#3f5f7a'], hair: ['#2f5f66', '#4f6a34', '#7a3a4a', '#3a3f6a'] },
  velkin: { skin: ['#b9b2ac', '#8d8a8c', '#5d5a60', '#3c393f'], hair: ['#4a444c', '#8a8078', '#1c1a1e'] },
  rock: { skin: ['#9c8672', '#8a8a86', '#a86a4a', '#5f5a58'], hair: ['#5a4634', '#2a2420', '#a05a30', '#c9c2b4'] },
  shadow: { skin: ['#a79cac', '#8d93a8', '#b9b0b4', '#6f6478'], hair: ['#17141b', '#d8d4de', '#3a2a4c'] },
};
export const DYES = [
  '#7d2422',
  '#b5452c',
  '#c4842f',
  '#d9c07a',
  '#4f7038',
  '#2f6a5c',
  '#2f6e8a',
  '#26496b',
  '#3d4250',
  '#6a4a80',
  '#8a3a5c',
  '#5a4434',
  '#8f887a',
  '#e6dcc6',
];

export let book = null;
/** The peoples, elements and faiths a character may have. */
export async function openBook() {
  if (!book) {
    const r = await fetch('data/quiz.json');
    if (!r.ok) throw new Error('quiz');
    book = await r.json();
  }
  return book;
}
export const entry = (kind, k) => book[kind].find((x) => x.k === k);

const seed = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const draw = (i, k) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Only what is known is let through: a link may have been written by anybody. */
export function clean(c) {
  const o = { look: {} };
  if (typeof c?.who === 'string' && c.who.trim()) o.who = c.who.trim().slice(0, 60);
  for (const k of ['aether', 'people', 'faith']) if (entry(k, c?.[k])) o[k] = c[k];
  if (o.faith && book.patrons[o.faith].some((p) => p[0] === c.patron)) o.patron = c.patron;
  if (c?.hold !== '' && c?.hold !== null && book.hold[+c?.hold]) o.hold = +c.hold;
  for (const k of LOOK) {
    const v = c?.look?.[k];
    if (COUNTS.includes(k) ? Number.isInteger(v) && v >= 0 && v <= 3 : /^#[0-9a-f]{6}$/i.test(v)) o.look[k] = v;
  }
  return o;
}
/** A character with nothing missing. Whatever was not chosen follows from the name and the answers, so the same person always looks the same. */
export function whole(c) {
  const o = { who: '', aether: 'lumen', people: 'caledoni', faith: 'hearth', hold: 0, ...clean(c) };
  o.patron ??= book.patrons[o.faith][0][0];
  const s = (seed(`${o.who}|${o.people}|${o.faith}|${o.aether}`) % 9973) + 1;
  const kin = LOOKS[o.people] || LOOKS.human;
  const at = (l, k) => l[Math.floor(draw(s, k) * l.length)];
  o.look = {
    frame: !ONE_FRAME.includes(o.people) && draw(s, 1) > 0.5 ? 1 : 0,
    hair: 1 + Math.floor(draw(s, 2) * 3),
    beard: draw(s, 3) > 0.4 ? 1 : 0,
    hat: 1,
    trim: 1,
    skin: at(kin.skin, 4),
    hairc: at(kin.hair, 5),
    ...o.look,
  };
  return o;
}
export const tall = (c) => 0.96 + 0.08 * draw((seed(c.who + c.people) % 9973) + 1, 6);

const safe = (v) => encodeURIComponent(v ?? '').replace(/~/g, '%7E');
export const pack = (c) =>
  `${FIELDS.map((f) => safe(c[f])).join('~')}~~${LOOK.map((k) => String(c.look[k] ?? '').replace('#', '')).join('.')}`;
/** Reads a quiz link, a shared report or a traveler's own line. Nothing in it that is not a character is used. */
export function unpack(text) {
  const line = String(text)
    .trim()
    .match(/(?:^|[#&/])(?:c=|character=|travel\/)?([^#&\s/]*~[^#&\s/]*)$/)?.[1];
  if (!line) return null;
  try {
    const v = line.split('~');
    const c = Object.fromEntries(FIELDS.map((f, i) => [f, decodeURIComponent(v[i] || '')]));
    const l = (v[7] || '').split('.');
    if (l.length === LOOK.length)
      c.look = Object.fromEntries(LOOK.map((k, i) => [k, l[i] === '' ? null : i < COUNTS.length ? +l[i] : `#${l[i]}`]));
    const o = clean(c);
    return o.people || o.aether || o.faith ? o : null;
  } catch {
    return null;
  }
}
export function recall() {
  try {
    const c = clean(JSON.parse(localStorage.getItem(KEY)));
    return c.people ? whole(c) : null;
  } catch {
    return null;
  }
}
export function keep(c) {
  try {
    if (c) localStorage.setItem(KEY, JSON.stringify(c));
    else localStorage.removeItem(KEY);
  } catch {
    /* private window */
  }
}
