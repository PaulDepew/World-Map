/**
 * Opens the folios of the Sealed Folios. A folio is encrypted, and only a name that opens it can turn it back into words.
 * Everything here uses the browser's own cryptography. Nothing that is typed leaves the page.
 */
export const ROUNDS = 1_000_000; // slow on purpose, so that guessing is slow as well
const MARKS = /[\u0300-\u036f]/g;

/** A name without its capitals, accents, spaces, apostrophes or "the". */
export const plain = (name) => name.normalize('NFD').replace(MARKS, '').toLowerCase().replace(/^\s*the\s+/, '').replace(/[^a-z0-9]/g, '');
const bytesOf = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
const textOf = (bytes) => btoa(String.fromCharCode(...bytes));

export async function keyFor(name, salt, rounds) {
  const start = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain(name)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, start, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const unlock = async (key, bytes) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));

/** The folio's own key as text, if this name opens it, and null if it does not. */
export async function tryName(name, { salt, rounds, slots }) {
  if (!plain(name)) return null;
  const key = await keyFor(name, bytesOf(salt), rounds);
  for (const slot of slots) try { return textOf(await unlock(key, bytesOf(slot))); } catch { /* not this one */ }
  return null;
}

/** Reads a folio with its own key: the page, with each of its pictures as a Blob. */
export async function openFolio(id, folioKey) {
  const response = await fetch(`assets/sealed/${id}.bin`);
  if (!response.ok) throw new Error(`The folio returned ${response.status}`);
  const key = await crypto.subtle.importKey('raw', bytesOf(folioKey), 'AES-GCM', false, ['decrypt']);
  const whole = await unlock(key, new Uint8Array(await response.arrayBuffer()));
  let at = 4 + new DataView(whole.buffer).getUint32(0);
  const page = JSON.parse(new TextDecoder().decode(whole.subarray(4, at)));
  page.pictures = page.pictures.map((picture) => { const blob = new Blob([whole.subarray(at, at + picture.size)], { type: 'image/webp' }); at += picture.size; return { ...picture, blob }; });
  return page;
}
