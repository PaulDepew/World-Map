/**
 * Locks the folios of the Sealed Folios: npm run seal -- <folder>
 * The folder holds chart.json, folios.json and art/. It must stay outside this repository, because everything in here is public.
 * Each folio is encrypted with a key of its own, and that key is locked once for every name that opens it.
 */
import { webcrypto as crypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROUNDS, keyFor, plain } from '../js/core/seal.js';
import { toRunes } from '../js/core/runes.js';

const SLOTS = 8; // the same number for every folio, so that it says nothing about the names
const base64 = (bytes) => Buffer.from(bytes).toString('base64');
const random = (length) => crypto.getRandomValues(new Uint8Array(length));

async function lock(key, bytes) {
  const iv = random(12);
  return Buffer.concat([iv, Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))]);
}

/** Packs a page and its pictures into one sealed file. Pictures are given as { bytes, alt, caption }. */
export async function seal(page, pictures, names, rounds = ROUNDS) {
  const head = Buffer.from(JSON.stringify({ ...page, pictures: pictures.map(({ bytes, alt, caption }) => ({ size: bytes.length, alt, caption })) }));
  const size = Buffer.alloc(4);
  size.writeUInt32BE(head.length);
  const whole = Buffer.concat([size, head, ...pictures.map(({ bytes }) => bytes)]);
  const padded = Buffer.concat([whole, Buffer.alloc(65536 - (whole.length % 65536))]);
  const raw = random(32);
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const salt = random(16);
  const slots = [];
  for (const name of new Set(names.map(plain))) slots.push(base64(await lock(await keyFor(name, salt, rounds), raw)));
  if (slots.length > SLOTS) throw new Error('Too many names for one folio');
  while (slots.length < SLOTS) slots.push(base64(random(60)));
  return { seal: { salt: base64(salt), rounds, slots: slots.sort() }, bytes: await lock(key, padded) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const from = process.argv[2];
  if (!from) throw new Error('Name the folder that holds chart.json, folios.json and art');
  const chart = JSON.parse(readFileSync(`${from}/chart.json`, 'utf8'));
  const folios = JSON.parse(readFileSync(`${from}/folios.json`, 'utf8'));
  rmSync(`${root}assets/sealed`, { recursive: true, force: true });
  mkdirSync(`${root}assets/sealed`);
  for (const star of chart.stars) {
    const folio = folios[star.id];
    if (!folio) continue; // a star with no folio says so
    const pictures = folio.pictures.map(([file, alt, caption]) => ({ bytes: readFileSync(`${from}/art/${file}.webp`), alt, caption }));
    const { seal: made, bytes } = await seal(folio.page, pictures, folio.keys);
    writeFileSync(`${root}assets/sealed/${star.id}.bin`, bytes);
    star.seal = made;
    star.runes = toRunes(folio.page.name); // the name can be read here, by anybody who has worked out the runes
  }
  writeFileSync(`${root}data/stars.json`, `${JSON.stringify(chart)}\n`);
  // Nothing readable in the repository may say a name. Names that the stories already use are listed in folios.json as "open".
  const open = new Set((folios.open ?? []).map(plain));
  const names = Object.values(folios).filter(({ page }) => page).flatMap(({ keys }) => keys).concat(folios.held ?? []).filter((name) => !open.has(plain(name)));
  const said = names.filter((name) => { try { return execFileSync('grep', ['-rilwF', '--exclude-dir=node_modules', '--exclude-dir=.git', '--exclude-dir=sealed', '--', name, root], { encoding: 'utf8' }).trim(); } catch { return false; } });
  if (said.length) { console.error(`These names can be read in the repository: ${said.join(', ')}`); process.exitCode = 1; } else console.log(`${Object.values(folios).filter(({ page }) => page).length} folios sealed. No name can be read in the repository.`);
}
