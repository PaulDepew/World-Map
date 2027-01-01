// Every town on the map, laid out street by street from ready-made pieces: each culture has its own set (blender/sets), each great place its own landmark (blender/places).
import * as THREE from '../vendor/three.js';
import { Kit, M } from './kit.js';
import { hash, rng, heightAt, clamp } from './core.js';
import { shape } from './sculpt.js';
import { Stock, loadPieces, makeLandmarks, stockMaterial } from './stock.js';

const T = Math.PI * 2;
export const GREAT = { caervaryn: 4.6, dimans: 2.9, meren: 3.9, cicero: 5.0, 'palace-of-dawn': 5.2 };
const SETS = { 'scarlet-fields': 'stone', highwood: 'timber', aerie: 'dimans', ashpeaks: 'mine', stormheath: 'stone', redhill: 'mine', darkwood: 'fort', breakwaters: 'epros', 'far-coast': 'timber', grassbelly: 'timber', rivermire: 'river', highfast: 'timber', wildmoors: 'norse', 'starfall-mountains': 'norse', 'shattered-isles': 'isle', epros: 'epros', mossbacks: 'epros', sunveil: 'sand', pillars: 'sand', 'sea-of-glass': 'sand', 'ikhaya-lomoya': 'sand', pridelands: 'pride', 'costa-brava': 'isle', 'dragon-wall': 'east', 'empire-of-dawn': 'east', 'lost-coast': 'norse', aelorion: 'stone' };
const OWN = { meren: 'meren', salarez: 'meren', wakesport: 'meren', 'san-sorellia': 'epros', caervaryn: 'stone', dimans: 'dimans', fivepoints: 'stone', highwater: 'stone' };
const EMPTY = new Set(['ebongarde', 'mossrock', 'tsisaqua']);

/** A sprouting of the Hirdtree: the sculpted tree, its ring of toadstools, and the light that drifts about it. */
const sprouting = (k, name, x, z, turn) => { const old = name === 'sprout_old', R = old ? 1.35 : .9, y = k.g(x, z); k.hold(x, z, R * .8); (k.trees ||= []).push([name, k.x + x * k.S, k.z + z * k.S, turn]); for (let i = 0; i < (old ? 30 : 20); i++) { const a = i / (old ? 30 : 20) * T, r = R * (.92 + (i % 3) * .06), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, g = k.g(X, Z), q = .75 + k.r() * .5; k.add('taper', '#d8dcd0', .025 * q, .08 * q, .025 * q, X, g - .01, Z, 0, { tex: M.plaster }).add('dome', '#5fb8d8', .085 * q, .06 * q, .085 * q, X, g + .06 * q, Z, 0, { glow: 1.10 }); } for (let i = 0; i < (old ? 44 : 28); i++) { const a = k.r() * T, r = R * (.3 + k.r() * .95); k.add('ball', '#f4f0a8', .016, .016, .016, x + Math.cos(a) * r, y + .3 + k.r() * R * 1.7, z + Math.sin(a) * r, 0, { glow: 1.6 }); } };
const tent = (k, x, y, z, s, c) => k.add('cone', c, .34 * s, .46 * s, .34 * s, x, y - .08, z, 0, { tex: M.plaster }).add('box', '#3a2817', .012, .5 * s, .012, x, y, z);
const fire = (k, x, z) => { const y = k.g(x, z); k.add('cone', '#ff8a2c', .1, .2, .1, x, y, z, 0, { glow: 1.5 }).add('cyl6', '#4a4038', .2, .04, .2, x, y - .01, z); };

const disc = (R, r0 = 0) => (r) => { const a = r() * T, d = r0 + (R - r0) * Math.sqrt(r()); return [Math.cos(a) * d, Math.sin(a) * d]; };
const light = (k, x, z, c = '#ffe2a0', w = '#d8cfba') => { const y = Math.max(k.g(x, z), 0); k.hold(x, z, .3).add('taper', w, .26, 1.1, .26, x, y - .1, z).add('ball', c, .18, .2, .18, x, y + 1.1, z, 0, { glow: 1.6 }).add('cone', '#3a3f4a', .27, .22, .27, x, y + 1.2, z); };
function harbour(k, R, n, sail, flag, inner = 2.5) { let made = 0; for (let i = 0; i < 900 && made < n; i++) { const a = k.r() * T; for (let d = .6; d < R; d += .12) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (!k.wet(x, z)) continue; if (k.wet(x + Math.cos(a) * .9, z + Math.sin(a) * .9) && k.claim(x + Math.cos(a) * .5, z + Math.sin(a) * .5, .4)) { k.dock(x - Math.cos(a) * .2, z - Math.sin(a) * .2, -a, 1.1); k.piece('boat_small', x + Math.cos(a) * .6 - Math.sin(a) * .25, 0, z + Math.sin(a) * .6 + Math.cos(a) * .25, -a, 1, 1, 1, 'props'); made++; } break; } } }

const arch = (k, x, z, a, w, h, c) => k.at(x, k.g(x, z), z, a, () => { for (const s of [-1, 1]) k.add('box', c, w * .16, h, w * .18, s * w * .42, -.1, 0); for (let i = 0; i < 7; i++) { const t = i / 6 * Math.PI; k.add('box', c, w * .18, h * .14, w * .18, Math.cos(t) * w * .42, h * .86 + Math.sin(t) * w * .36, 0, 0, { rz: t }); } });

// Places laid out by hand
const HOPE = {
  tarhriel(k) {
    const S = '#a5a497', S2 = '#8f9084', G = ['#5d6b40', '#6b7748', '#54603a'], q = 1 / k.S, ok = (x, z) => k.sea(k.g(x, z)) > .14 && !k.avoid.some(([X, Z, R]) => Math.hypot(k.x + x * k.S - X, k.z + z * k.S - Z) < R), moss = (x, y, z, w) => k.add('lump', k.pick(G), w, w * .35, w, x, y, z, k.r() * 6, { tex: M.litter });
    // Courses of the ring walls, sunk nearly to the top, and never for long
    for (const [R, keep] of [[2.3, .42], [3.2, .34], [4.1, .28]]) { const n = Math.round(R * 11); for (let i = 0; i < n; i++) { const a = i / n * T, x = Math.cos(a) * R * q * 1.08, z = Math.sin(a) * R * q * .95, w = Math.sin(a * 4 + R * 3) * .5 + Math.sin(a * 9 + R) * .32 + .5; if (w < 1 - keep * 1.3 || !ok(x, z)) continue; const H = .05 + Math.min(1, (w - 1 + keep * 1.3) * 1.5) * (.12 + k.r() * .26), y = k.g(x, z); k.add('box', k.pick([S, S2]), .24, H + .4, .15, x, y - .4, z, -a + 1.57 + (k.r() - .5) * .14, { tex: M.stone, rz: (k.r() - .5) * .14 }); if (k.r() < .55) moss(x + (k.r() - .5) * .2, y + H * (k.r() < .5 ? .9 : 0), z + .06, .16 + k.r() * .14); } }
    // Stumps of towers, leaning the way they were pushed
    for (let i = 0; i < 9; i++) { const a = i * 2.4 + .4, R = 2.2 + (i % 4) * .6, x = Math.cos(a) * R * q * 1.05, z = Math.sin(a) * R * q * .95; if (!ok(x, z)) continue; const H = .35 + k.r() * .6, y = k.g(x, z), t = .08 + k.r() * .2; k.at(x, y, z, -a, () => { k.add('taper', S, .32, H + .4, .32, 0, -.38, 0, 0, { rz: -t, tex: M.stone }); for (let j = 0; j < 3; j++) k.add('box', S2, .10, .08 + k.r() * .16, .09, Math.sin(t) * H + Math.cos(j * 2) * .10, Math.cos(t) * H - .06, Math.sin(j * 2) * .10, j, { rz: -t, tex: M.stone }); k.add('lump', k.pick(G), .42, .12, .38, .05, -.02, .05, i, { tex: M.litter }); }); }
    // The great dome, settled into the hollow like half an eggshell, and a colonnade lying where it fell
    { const y = k.g(0, 0); for (let i = 0; i < 9; i++) { if (i % 4 === 2) continue; const a = i / 11 * T + .3, h = .26 + Math.abs(Math.sin(i * 2.1)) * .42; k.at(-.3 + Math.cos(a) * .5, y - .14, Math.sin(a) * .5, -a, () => { for (let j = 0; j < 3; j++) if (j * .24 < h) k.add('box', j % 2 ? S : S2, .09, .28, .30 - j * .05, -j * j * .034, j * .23, 0, 0, { rz: j * .17, tex: M.stone }); }); } moss(-.3, y - .02, 0, .7); moss(.1, y - .02, .3, .5);
      for (let i = 0; i < 7; i++) { const x = .9 + i * .34, z = .5 - i * .22; if (ok(x, z)) k.add('cyl', i % 2 ? S : S2, .15, .30, .15, x, k.g(x, z) + .04, z, .55 + (k.r() - .5) * .35, { rz: 1.57, tex: M.stone }); } }
    for (const a of [.9, 3.6]) { const x = Math.cos(a) * 3.3 * q, z = Math.sin(a) * 3.1 * q; if (ok(x, z)) arch(k, x, z, -a + 1.67, .6, .62, S); }
    // Paving, foundations, and blocks a farmer would take for boulders
    k.scatter(130, disc(4.6 * q), .2, (x, z, y) => { if (!ok(x, z)) return; const t = k.r(); if (t < .45) k.add('lump', k.pick([S2, '#85857a']), .16 + k.r() * .2, .12, .14 + k.r() * .16, x, y + .01, z, k.r() * 6, { tex: M.stone }); else if (t < .7) k.add('box', k.pick([S, S2]), .2 + k.r() * .25, .2, .16 + k.r() * .2, x, y - .15, z, Math.round(k.r() * 4) * .785, { tex: M.stone, rz: (k.r() - .5) * .2 }); else moss(x, y - .01, z, .2 + k.r() * .2); });
    // A few of the old ash trees, gone to stone
    for (let i = 0; i < 10; i++) { const a = 2.5 + (i >> 1) * .02, R = 2.0 + (i >> 1) * .5, o = i % 2 ? .2 : -.2, x = (Math.cos(a) * R + Math.sin(a) * o) * q, z = (Math.sin(a) * R - Math.cos(a) * o) * q * .95; if (!ok(x, z)) continue; const y = k.g(x, z), H = .4 + k.r() * .4, t = .1 + k.r() * .3; k.at(x, y, z, k.r() * .5, () => { k.add('taper', '#8a867c', .10, H, .10, 0, -.06, 0, 0, { rz: -t, tex: M.rock }); for (let j = 0; j < 3; j++) k.add('taper', '#7f7b72', .032, .2 + k.r() * .15, .032, Math.sin(t) * H * (.5 + j * .15), Math.cos(t) * H * (.5 + j * .15), 0, j * 1.7, { rz: -t - .5, tex: M.rock }); }); }
  },
  // Follyhope itself is a landmark (blender/places/hope.py); the tree and the working harbour are set here
  hope(k) {
    let near_ = 99, sea = 0; for (let i = 0; i < 48; i++) { const a = i / 48 * T; for (let d = .5; d < 6; d += .12) if (k.wet(Math.cos(a) * d, Math.sin(a) * d)) { if (d < near_) { near_ = d; sea = a; } break; } } const cs = Math.cos(sea), sn = Math.sin(sea), at = (u, v) => [cs * u - sn * v, sn * u + cs * v];
    // A younger sprouting of the Hirdtree, the same tree that stands over Hirdwell
    sprouting(k, 'sprout_new', .0, .0, .4);
    { const [x, z] = at(near_ + .6, .1); k.dock(x, z, -sea, 1.25); }
    harbour(k, near_ + 2.3, 5, '#d8ccb0', '#3f6b4a', near_ * .8);
  }
};



/** Lays a place out: avenues where the roads come in, rows of houses along ringed streets, a wall if it is rich enough to need one. */
function settle(k, p, info) {
  const R = { capital: GREAT[p.id] - .5, city: GREAT[p.id] ? GREAT[p.id] - .45 : 2.3, town: 1.6, village: 1.05, fort: 1.45, landmark: 1.35, ruin: 1.3 }[p.kind] || 1.4, want = { capital: 430, city: GREAT[p.id] ? 360 : 165, town: 70, village: 28, fort: 20, landmark: 20, ruin: 5 }[p.kind], r = k.r;
  for (const [x, y, q] of info?.hold || []) k.hold(x, -y, q); if (info && !info.hold?.length) k.hold(0, 0, Math.min(info.r, R * .6));
  const lanes = (p.lanes || []).map((l) => l.map(([x, z]) => [x - p.x, z - p.z])), segs = lanes.flatMap((l) => l.slice(1).map((b, i) => [l[i], b])), near = (x, z) => { let d = 9, a = 0; for (const [[ax, az], [bx, bz]] of segs) { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1), q = Math.hypot(x - ax - dx * t, z - az - dz * t); if (q < d) { d = q; a = Math.atan2(-dz, dx); } } return [d, a]; };
  const stand = (x, z, q, slope = .30) => { if (k.wet(x, z)) return null; const [lo, hi] = k.span(x, z, q); return lo < .05 || hi - lo > slope ? null : lo + (hi - lo) * .55; };
  // the wall first, so that nothing is built across it
  const walled = (p.kind === 'capital' || p.kind === 'city' || p.kind === 'fort' && !info) && !['meren', 'dimans', 'palace-of-dawn', 'san-sorellia'].includes(p.id) && info?.wall !== false;
  if (walled) { const Q = p.kind === 'fort' ? 1.5 : R + .12, n = Math.max(8, Math.round(Q * T / 1.02)), ph = r() * T, at = (i) => { const a = ph + i / n * T, q = Q * (1 + .05 * Math.sin(a * 3 + ph) + .04 * Math.sin(a * 2)); return [Math.cos(a) * q, Math.sin(a) * q]; }; const gates = new Set(lanes.map((l) => { const e = l.find(([x, z]) => Math.hypot(x, z) > Q * .98) || l[l.length - 1]; return Math.round((((Math.atan2(e[1], e[0]) - ph) / T) % 1 + 1) % 1 * n - .5 + n) % n; }));
    for (let i = 0; i < n; i++) { const [ax, az] = at(i), [bx, bz] = at(i + 1), L = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax), x = (ax + bx) / 2, z = (az + bz) / 2, dry = !k.wet(x, z) && !k.wet(ax, az) && !k.wet(bx, bz); if (!dry) continue; const ya = k.g(ax, az), yb = k.g(bx, bz), y = k.g(x, z); if (Math.max(ya, yb, y) - Math.min(ya, yb, y) > 1.3) continue;
      if (gates.has(i)) { k.piece('gate', x, y, z, a + Math.PI, L, 1, 1, k.set, .03); k.hold(x, z, .45); } else for (const t of [.25, .75]) { const X = ax + (bx - ax) * t, Z = az + (bz - az) * t; k.piece('wall', X, k.g(X, Z), Z, a + Math.PI, L / 2 * 1.02, 1.05, 1, k.set, .03); k.hold(X, Z, .26); }
      if (i % 2 === 0 || gates.has(i) || gates.has((i + n - 1) % n)) { k.piece('tower', ax, ya, az, a, .95, .82, .95, k.set, .03); k.hold(ax, az, .2); } } }
  // the heart of it
  if (!info && !EMPTY.has(p.id)) for (const [x, z] of [[0, -.15], [.3, 0], [-.3, .1], [0, .4], [.5, -.4], [-.6, -.3], [0, -.8], [.8, .2], [-.8, .2]]) { const y = stand(x, z, .42, .5); if (y !== null && near(x, z)[0] > .25) { k.piece('hall', x, y, z, 0); k.hold(x, z, .48); break; } }
  if (EMPTY.has(p.id)) return;
  for (let i = 0, m = 0; i < 90 && m < (p.kind === 'village' ? 2 : 6); i++) { const a = r() * T, d = .3 + r() * (info ? Math.min(info.r + .5, R * .8) : .8), x = Math.cos(a) * d, z = Math.sin(a) * d, y = stand(x, z, .08, .12); if (y === null || near(x, z)[0] < .10 || !k.claim(x, z, .1)) continue; k.piece('stall', x, y, z, r() * T); m++; }
  for (const l of lanes) { let s = 0; for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], d = Math.hypot(bx - ax, bz - az); s += d; if (s < .62) continue; s = 0; const a = Math.atan2(bz - az, bx - ax), x = bx - Math.sin(a) * .15, z = bz + Math.cos(a) * .15; if (Math.hypot(x, z) > R * 1.15 || k.wet(x, z) || !k.claim(x, z, .05)) continue; k.piece('lamp', x, k.g(x, z), z, -a); } }
  const homes = ['house_a', 'house_b', 'house_c', 'house_a', ...(k.stock.has(k.set, 'house_d') ? ['house_d'] : [])], goods = k.stock.has(k.set, 'yard'), doors = []; let made = 0; const house = (x, z, a, big = false) => { const q = big ? .27 : .165, y = stand(x, z, q * .8); if (y === null || near(x, z)[0] < (big ? .32 : .21) || !k.claim(x, z, q)) return false; const s = .9 + r() * .22; k.piece(big ? 'house_big' : k.pick(homes), x, y, z, a, s, (.88 + r() * .34), s * (.92 + r() * .16)); made++; if (!big) doors.push([x, z, a]); return true; };
  // fronts along the roads
  for (const l of lanes) for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], d = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax); for (let t = 0; t < d; t += .29) for (const q of [-1, 1]) { const x = ax + (bx - ax) * t / d, z = az + (bz - az) * t / d, D = Math.hypot(x, z); if (D > R * 1.5 || made > want || r() > (D < R ? .95 : .75 * (1.5 - D / R) * 2)) continue; const o = .30 + (D > R ? r() * .25 : r() * .03); house(x + Math.sin(a) * o * q, z + Math.cos(a) * o * q, a + (q > 0 ? Math.PI : 0) + (r() - .5) * .12, r() < .10); } }
  // streets in rings about the middle, looser toward the edge
  const gap = p.kind === 'village' ? .44 : .37, grid = k.set === 'east' || k.set === 'stone' && p.kind === 'town';
  for (let q = info ? .35 : .5; q < R && made < want; q += gap) { const n = Math.round(q * T / .29), ph = r(); for (let i = 0; i < n; i++) { if (i % 7 === 6 || r() > 1.12 - .75 * (q / R) ** 3) continue; let a = (i + ph) / n * T, x = Math.cos(a) * q, z = Math.sin(a) * q, t = -a - Math.PI / 2; if (grid) { x = Math.round(x / .33) * .33; z = Math.round(z / .40) * .40; t = (r() * 2 | 0) * Math.PI; } else { x += (r() - .5) * .07; z += (r() - .5) * .07; t += (r() - .5) * .22 + (r() < .5 ? Math.PI : 0); } house(x, z, t, r() < (p.kind === 'capital' || p.kind === 'city' ? .09 : .05)); } }
  for (let i = 0; i < want * 10 && made < want * .8; i++) { const a = r() * T, d = Math.sqrt(r()) * R * 1.08; house(Math.cos(a) * d, Math.sin(a) * d, r() * T, false); }
  // barrels, crates and barrows wherever a house has room beside it
  if (goods) for (const [x, z, a] of doors) { if (r() > .28) continue; for (let i = 0; i < 6; i++) { const t = a + i * 1.05, X = x + Math.cos(t) * .24, Z = z - Math.sin(t) * .24, y = stand(X, Z, .07, .12); if (y === null || near(X, Z)[0] < .12 || !k.claim(X, Z, .07)) continue; k.piece('yard', X, y, Z, a, .9, .9, .9); break; } }
  // the waterside
  let docks = 0; for (let i = 0; i < 260 && docks < ({ capital: 7, city: 8, town: 4, village: 2 }[p.kind] || 2); i++) { const a = r() * T; for (let d = .5; d < R + 2.2; d += .1) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (!k.wet(x, z)) continue; const X = x + Math.cos(a) * 1.05, Z = z + Math.sin(a) * 1.05; if (!k.wet(X, Z) || heightAt(k.x + X, k.z + Z) > -.16 || k.g(x - Math.cos(a) * .2, z - Math.sin(a) * .2) > .5) break; if (!k.claim(x + Math.cos(a) * .55, z + Math.sin(a) * .55, .34)) break; k.piece('dock', x - Math.cos(a) * .18, 0, z - Math.sin(a) * .18, -a, 1.1); if (r() < .8) k.piece('boat_small', x + Math.cos(a) * .6 - Math.sin(a) * .22, 0, z + Math.sin(a) * .6 + Math.cos(a) * .22, -a, 1, 1, 1, 'props'); docks++; break; } }
}

/** Farms, barns and mills across the heartland. */
function countryside(scene, stock, places, farmAt, sites, pieces, mat) {
  const r = rng(515), taken = sites.map(([x, z, q]) => [x, z, q + .2]), orchards = [], mills = [], cells = new Map(), kit = (x, z) => { const q = `${x / 14 | 0},${z / 14 | 0}`; if (!cells.has(q)) cells.set(q, [(Math.floor(x / 14) + .5) * 14, (Math.floor(z / 14) + .5) * 14, []]); return cells.get(q); }, flat = (x, z, R) => { let lo = 9, hi = -9; for (let i = 0; i < 6; i++) { const h = heightAt(x + Math.cos(i) * R, z + Math.sin(i) * R); lo = Math.min(lo, h); hi = Math.max(hi, h); } return lo > .1 && hi - lo < .24; };
  const free = (x, z, R) => farmAt(x, z) >= .55 && !taken.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + R) ** 2) && !places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + R + .3) && flat(x, z, R * .6);
  for (let i = 0; i < 2600 && taken.length < 175; i++) { const x = 116 + r() * 66, z = 44 + r() * 40, mill = r() < .14, R = mill ? .5 : .85; if (!free(x, z, R)) continue; taken.push([x, z, R + .5]); const a = r() * T, list = kit(x, z)[2], put = (part, dx, dz, t = 0, s = 1) => { const X = x + dx * Math.cos(a) + dz * Math.sin(a), Z = z - dx * Math.sin(a) + dz * Math.cos(a); list.push([part, X, heightAt(X, Z), Z, a + t, s]); };
    if (mill) { put('mill', 0, 0); mills.push([x, heightAt(x, z) + .59, z, a]); continue; }
    put('farmhouse', 0, 0); if (r() < .85) put('barn', .55, -.1, 1.57); if (r() < .5) put('well', .2, .45); for (let j = 0; j < 2 + r() * 3; j++) put('haystack', -.38 - r() * .35, (r() - .5) * .8, r() * 6, .8 + r() * .4); put('fence', -.1, .66); if (r() < .6) put('fence', -.66, .1, 1.57); if (r() < .3) put('wagon_plain', .3, .25, r() * 6);
    if (r() < .55) { const ox = x + Math.cos(-a + 1.2) * 1.25, oz = z + Math.sin(-a + 1.2) * 1.25; if (farmAt(ox, oz) > .5) { taken.push([ox, oz, .8]); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) orchards.push([ox + (u * Math.cos(a) + v * Math.sin(a)) * .27, oz + (-u * Math.sin(a) + v * Math.cos(a)) * .27]); } } }
  for (const [x, z, list] of cells.values()) { stock.cell(x, z, 10.5); const k = new Kit(3, 0, 0, false); k.stock = stock; for (const [part, X, y, Z, a, s] of list) k.piece(part, X, y, Z, a, s, s, s, 'props', .08); }
  const g = pieces.get('props/mill_sails'), sails = g ? mills.map(([x, y, z, a]) => { const m = new THREE.Mesh(g, mat); m.position.set(x + Math.cos(a) * .2, y, z - Math.sin(a) * .2); m.rotation.set(0, a, 0, 'YXZ'); scene.add(m); return m; }) : []; return { sails, orchards };
}

export async function buildCities(scene, places, valeAt, step, roads, bridges, farmAt, sites) {
  for (const p of places) p.lanes = roads.filter((r) => !r.sea && (r.a === p.id || r.b === p.id)).map((r) => { const l = []; for (let i = 0; i < r.p.length; i += 2) l.push([r.p[i], r.p[i + 1]]); if (r.b === p.id) l.reverse(); return l.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < 16); });
  const [pieces, far, info] = await Promise.all([loadPieces('models/sets.glb'), loadPieces('models/far.glb'), fetch('data/landmarks.json').then((r) => r.json())]), mat = stockMaterial(), stock = new Stock(pieces), built = new Map(), meshes = new Map(), trees = []; let i = 0;
  const place = (k, x, z) => { const m = new THREE.Mesh(k.geometry(), mat); m.position.set(x, 0, z); m.castShadow = m.receiveShadow = true; m.geometry.computeBoundingSphere(); scene.add(m); return m; };
  for (const p of places) {
    const own = HOPE[p.id], k = new Kit(hash(p.id), p.x, p.z, true, p.id === 'hope' ? .78 : p.id === 'tarhriel' ? .78 : 1); k.place = p; k.avoid = sites; k.stock = stock; k.set = info[p.id]?.houses || OWN[p.id] || SETS[p.reg] || 'timber'; if (!stock.has(k.set, 'house_a')) k.set = ['timber', 'stone', 'epros'].find((s) => stock.has(s, 'house_a')); stock.cell(p.x, p.z, (GREAT[p.id] || (p.kind === 'city' ? 3 : 2.2)) + 1.5);
    if (own) own(k, p); else { settle(k, p, info[p.id]); if (p.id === 'hirdwell') sprouting(k, 'sprout_old', 0, 0, 1.1); } if (k.pos.length) meshes.set(p.id, place(k, p.x, p.z)); built.set(p.id, k);
    for (const [name, x, z, a] of k.trees || []) trees.push([name, x, z, a]); if (++i % 9 === 0) { step(i / places.length); await new Promise((r) => setTimeout(r)); }
  }
  for (const [name, x, z, a] of trees) { const m = new THREE.Mesh(shape(name), mat); m.position.set(x, heightAt(x, z), z); m.rotation.y = a; m.castShadow = m.receiveShadow = true; scene.add(m); }
  for (const [x, z, a, L] of bridges) { stock.cell(x, z, L); const k = new Kit(3, x, z); k.stock = stock; const y = Math.max(k.g(-Math.cos(a) * L / 2, Math.sin(a) * L / 2), k.g(Math.cos(a) * L / 2, -Math.sin(a) * L / 2), .08); k.piece(L > 1.2 ? 'bridge' : 'bridge_wood', 0, y, 0, a, L, 1, 1, 'props', .03); }
  const land = countryside(scene, stock, places, farmAt, sites, pieces, mat); stock.finish(scene, mat); const marks = makeLandmarks(scene, places, info, far, mat);
  // The village with no name on any map: fetched the first time it may be seen
  const v = new THREE.Group(); v.position.set(valeAt[0], 0, valeAt[1]); v.visible = false; scene.add(v); let asked = false; const visit = () => { if (v.visible && !asked) { asked = true; loadPieces('models/vale.glb').then((m) => { for (const g of m.values()) { const q = new THREE.Mesh(g, mat); q.castShadow = q.receiveShadow = true; v.add(q); } }).catch(() => { asked = false; }); } };
  return { blocked: (id, x, z, R) => built.get(id)?.taken(x, z, R) ?? false, meshes, vale: v, land, stock, marks, tris: stock.count, update(camera, dist, tier, shown) { visit(); stock.update(camera, dist, tier, shown); marks.update(camera, tier, shown); } };
}
