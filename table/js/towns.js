// Every town on the map, laid out street by street from ready-made pieces: each culture has its own set (blender/sets), each great place its own landmark (blender/places).
import * as THREE from '../vendor/three.js';
import { Kit, M } from './kit.js';
import { hash, rng, heightAt, clamp } from './core.js';
import { shape } from './sculpt.js';
import { Stock, loadPieces, makeLandmarks, stockMaterial } from './stock.js';

const T = Math.PI * 2;
export const GREAT = { caervaryn: 4.6, dimans: 2.9, meren: 3.9, cicero: 5.0, 'palace-of-dawn': 5.2 };
const SETS = {
  'scarlet-fields': 'stone',
  highwood: 'timber',
  aerie: 'dimans',
  ashpeaks: 'mine',
  stormheath: 'stone',
  redhill: 'mine',
  darkwood: 'fort',
  breakwaters: 'epros',
  'far-coast': 'timber',
  grassbelly: 'timber',
  rivermire: 'river',
  highfast: 'timber',
  wildmoors: 'norse',
  'starfall-mountains': 'norse',
  'shattered-isles': 'isle',
  epros: 'epros',
  mossbacks: 'epros',
  sunveil: 'sand',
  pillars: 'sand',
  'sea-of-glass': 'sand',
  'ikhaya-lomoya': 'sand',
  pridelands: 'pride',
  'costa-brava': 'isle',
  'dragon-wall': 'east',
  'empire-of-dawn': 'east',
  'lost-coast': 'norse',
  aelorion: 'stone',
};
const OWN = {
  meren: 'meren',
  salarez: 'meren',
  wakesport: 'meren',
  'san-sorellia': 'epros',
  caervaryn: 'stone',
  dimans: 'dimans',
  fivepoints: 'stone',
  highwater: 'stone',
};
const EMPTY = new Set(['ebongarde', 'mossrock', 'tsisaqua']);

/** A sprouting of the Hirdtree: the sculpted tree, its ring of toadstools, and the light that drifts about it. */
const sprouting = (k, name, x, z, turn) => {
  const old = name === 'sprout_old';
  const R = old ? 1.35 : 0.9;
  const y = k.g(x, z);
  k.hold(x, z, R * 0.8);
  (k.trees ||= []).push([name, k.x + x * k.S, k.z + z * k.S, turn]);
  for (let i = 0; i < (old ? 30 : 20); i++) {
    const a = (i / (old ? 30 : 20)) * T;
    const r = R * (0.92 + (i % 3) * 0.06);
    const X = x + Math.cos(a) * r;
    const Z = z + Math.sin(a) * r;
    const g = k.g(X, Z);
    const q = 0.75 + k.r() * 0.5;
    k.add('taper', '#d8dcd0', 0.025 * q, 0.08 * q, 0.025 * q, X, g - 0.01, Z, 0, { tex: M.plaster }).add(
      'dome',
      '#5fb8d8',
      0.085 * q,
      0.06 * q,
      0.085 * q,
      X,
      g + 0.06 * q,
      Z,
      0,
      { glow: 1.1 },
    );
  }
  for (let i = 0; i < (old ? 44 : 28); i++) {
    const a = k.r() * T;
    const r = R * (0.3 + k.r() * 0.95);
    k.add('ball', '#f4f0a8', 0.016, 0.016, 0.016, x + Math.cos(a) * r, y + 0.3 + k.r() * R * 1.7, z + Math.sin(a) * r, 0, {
      glow: 1.6,
    });
  }
};

const disc =
  (R, r0 = 0) =>
  (r) => {
    const a = r() * T;
    const d = r0 + (R - r0) * Math.sqrt(r());
    return [Math.cos(a) * d, Math.sin(a) * d];
  };
/** Jetties and moored boats, wherever the water is deep enough. */
function harbour(k, R, n) {
  let made = 0;
  for (let i = 0; i < 900 && made < n; i++) {
    const a = k.r() * T;
    for (let d = 0.6; d < R; d += 0.12) {
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (!k.wet(x, z)) continue;
      if (k.wet(x + Math.cos(a) * 0.9, z + Math.sin(a) * 0.9) && k.claim(x + Math.cos(a) * 0.5, z + Math.sin(a) * 0.5, 0.4)) {
        k.dock(x - Math.cos(a) * 0.2, z - Math.sin(a) * 0.2, -a, 1.1);
        k.piece(
          'boat_small',
          x + Math.cos(a) * 0.6 - Math.sin(a) * 0.25,
          0,
          z + Math.sin(a) * 0.6 + Math.cos(a) * 0.25,
          -a,
          1,
          1,
          1,
          'props',
        );
        made++;
      }
      break;
    }
  }
}

const arch = (k, x, z, a, w, h, c) =>
  k.at(x, k.g(x, z), z, a, () => {
    for (const s of [-1, 1]) k.add('box', c, w * 0.16, h, w * 0.18, s * w * 0.42, -0.1, 0);
    for (let i = 0; i < 7; i++) {
      const t = (i / 6) * Math.PI;
      k.add('box', c, w * 0.18, h * 0.14, w * 0.18, Math.cos(t) * w * 0.42, h * 0.86 + Math.sin(t) * w * 0.36, 0, 0, { rz: t });
    }
  });

// Places laid out by hand
const HOPE = {
  tarhriel(k) {
    const S = '#a5a497';
    const S2 = '#8f9084';
    const G = ['#5d6b40', '#6b7748', '#54603a'];
    const q = 1 / k.S;
    const ok = (x, z) =>
      k.sea(k.g(x, z)) > 0.14 && !k.avoid.some(([X, Z, R]) => Math.hypot(k.x + x * k.S - X, k.z + z * k.S - Z) < R);
    const moss = (x, y, z, w) => k.add('lump', k.pick(G), w, w * 0.35, w, x, y, z, k.r() * 6, { tex: M.litter });
    // Courses of the ring walls, sunk nearly to the top, and never for long
    for (const [R, keep] of [
      [2.3, 0.42],
      [3.2, 0.34],
      [4.1, 0.28],
    ]) {
      const n = Math.round(R * 11);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * T;
        const x = Math.cos(a) * R * q * 1.08;
        const z = Math.sin(a) * R * q * 0.95;
        const w = Math.sin(a * 4 + R * 3) * 0.5 + Math.sin(a * 9 + R) * 0.32 + 0.5;
        if (w < 1 - keep * 1.3 || !ok(x, z)) continue;
        const H = 0.05 + Math.min(1, (w - 1 + keep * 1.3) * 1.5) * (0.12 + k.r() * 0.26);
        const y = k.g(x, z);
        k.add('box', k.pick([S, S2]), 0.24, H + 0.4, 0.15, x, y - 0.4, z, -a + 1.57 + (k.r() - 0.5) * 0.14, {
          tex: M.stone,
          rz: (k.r() - 0.5) * 0.14,
        });
        if (k.r() < 0.55) moss(x + (k.r() - 0.5) * 0.2, y + H * (k.r() < 0.5 ? 0.9 : 0), z + 0.06, 0.16 + k.r() * 0.14);
      }
    }
    // Stumps of towers, leaning the way they were pushed
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4 + 0.4;
      const R = 2.2 + (i % 4) * 0.6;
      const x = Math.cos(a) * R * q * 1.05;
      const z = Math.sin(a) * R * q * 0.95;
      if (!ok(x, z)) continue;
      const H = 0.35 + k.r() * 0.6;
      const y = k.g(x, z);
      const t = 0.08 + k.r() * 0.2;
      k.at(x, y, z, -a, () => {
        k.add('taper', S, 0.32, H + 0.4, 0.32, 0, -0.38, 0, 0, { rz: -t, tex: M.stone });
        for (let j = 0; j < 3; j++)
          k.add(
            'box',
            S2,
            0.1,
            0.08 + k.r() * 0.16,
            0.09,
            Math.sin(t) * H + Math.cos(j * 2) * 0.1,
            Math.cos(t) * H - 0.06,
            Math.sin(j * 2) * 0.1,
            j,
            { rz: -t, tex: M.stone },
          );
        k.add('lump', k.pick(G), 0.42, 0.12, 0.38, 0.05, -0.02, 0.05, i, { tex: M.litter });
      });
    }
    // The great dome, settled into the hollow like half an eggshell, and a colonnade lying where it fell
    {
      const y = k.g(0, 0);
      for (let i = 0; i < 9; i++) {
        if (i % 4 === 2) continue;
        const a = (i / 11) * T + 0.3;
        const h = 0.26 + Math.abs(Math.sin(i * 2.1)) * 0.42;
        k.at(-0.3 + Math.cos(a) * 0.5, y - 0.14, Math.sin(a) * 0.5, -a, () => {
          for (let j = 0; j < 3; j++)
            if (j * 0.24 < h)
              k.add('box', j % 2 ? S : S2, 0.09, 0.28, 0.3 - j * 0.05, -j * j * 0.034, j * 0.23, 0, 0, {
                rz: j * 0.17,
                tex: M.stone,
              });
        });
      }
      moss(-0.3, y - 0.02, 0, 0.7);
      moss(0.1, y - 0.02, 0.3, 0.5);
      for (let i = 0; i < 7; i++) {
        const x = 0.9 + i * 0.34;
        const z = 0.5 - i * 0.22;
        if (ok(x, z))
          k.add('cyl', i % 2 ? S : S2, 0.15, 0.3, 0.15, x, k.g(x, z) + 0.04, z, 0.55 + (k.r() - 0.5) * 0.35, {
            rz: 1.57,
            tex: M.stone,
          });
      }
    }
    for (const a of [0.9, 3.6]) {
      const x = Math.cos(a) * 3.3 * q;
      const z = Math.sin(a) * 3.1 * q;
      if (ok(x, z)) arch(k, x, z, -a + 1.67, 0.6, 0.62, S);
    }
    // Paving, foundations, and blocks a farmer would take for boulders
    k.scatter(130, disc(4.6 * q), 0.2, (x, z, y) => {
      if (!ok(x, z)) return;
      const t = k.r();
      if (t < 0.45)
        k.add('lump', k.pick([S2, '#85857a']), 0.16 + k.r() * 0.2, 0.12, 0.14 + k.r() * 0.16, x, y + 0.01, z, k.r() * 6, {
          tex: M.stone,
        });
      else if (t < 0.7)
        k.add(
          'box',
          k.pick([S, S2]),
          0.2 + k.r() * 0.25,
          0.2,
          0.16 + k.r() * 0.2,
          x,
          y - 0.15,
          z,
          Math.round(k.r() * 4) * 0.785,
          { tex: M.stone, rz: (k.r() - 0.5) * 0.2 },
        );
      else moss(x, y - 0.01, z, 0.2 + k.r() * 0.2);
    });
    // A few of the old ash trees, gone to stone
    for (let i = 0; i < 10; i++) {
      const a = 2.5 + (i >> 1) * 0.02;
      const R = 2.0 + (i >> 1) * 0.5;
      const o = i % 2 ? 0.2 : -0.2;
      const x = (Math.cos(a) * R + Math.sin(a) * o) * q;
      const z = (Math.sin(a) * R - Math.cos(a) * o) * q * 0.95;
      if (!ok(x, z)) continue;
      const y = k.g(x, z);
      const H = 0.4 + k.r() * 0.4;
      const t = 0.1 + k.r() * 0.3;
      k.at(x, y, z, k.r() * 0.5, () => {
        k.add('taper', '#8a867c', 0.1, H, 0.1, 0, -0.06, 0, 0, { rz: -t, tex: M.rock });
        for (let j = 0; j < 3; j++)
          k.add(
            'taper',
            '#7f7b72',
            0.032,
            0.2 + k.r() * 0.15,
            0.032,
            Math.sin(t) * H * (0.5 + j * 0.15),
            Math.cos(t) * H * (0.5 + j * 0.15),
            0,
            j * 1.7,
            { rz: -t - 0.5, tex: M.rock },
          );
      });
    }
  },
  // Follyhope itself is a landmark (blender/places/hope.py); the tree and the working harbour are set here
  hope(k) {
    let near_ = 99;
    let sea = 0;
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * T;
      for (let d = 0.5; d < 6; d += 0.12)
        if (k.wet(Math.cos(a) * d, Math.sin(a) * d)) {
          if (d < near_) {
            near_ = d;
            sea = a;
          }
          break;
        }
    }
    const cs = Math.cos(sea);
    const sn = Math.sin(sea);
    const at = (u, v) => [cs * u - sn * v, sn * u + cs * v];
    // A younger sprouting of the Hirdtree, the same tree that stands over Hirdwell
    sprouting(k, 'sprout_new', 0.0, 0.0, 0.4);
    {
      const [x, z] = at(near_ + 0.6, 0.1);
      k.dock(x, z, -sea, 1.25);
    }
    harbour(k, near_ + 2.3, 5);
  },
};

/** Lays a place out: avenues where the roads come in, rows of houses along ringed streets, a wall if it is rich enough to need one. */
function settle(k, p, info) {
  const R =
    {
      capital: GREAT[p.id] - 0.5,
      city: GREAT[p.id] ? GREAT[p.id] - 0.45 : 2.3,
      town: 1.6,
      village: 1.05,
      fort: 1.45,
      landmark: 1.35,
      ruin: 1.3,
    }[p.kind] || 1.4;
  const want = { capital: 430, city: GREAT[p.id] ? 360 : 165, town: 70, village: 28, fort: 20, landmark: 20, ruin: 5 }[p.kind];
  const r = k.r;
  for (const [x, y, q] of info?.hold || []) k.hold(x, -y, q);
  if (info && !info.hold?.length) k.hold(0, 0, Math.min(info.r, R * 0.6));
  const lanes = (p.lanes || []).map((l) => l.map(([x, z]) => [x - p.x, z - p.z]));
  const segs = lanes.flatMap((l) => l.slice(1).map((b, i) => [l[i], b]));
  const near = (x, z) => {
    let d = 9;
    let a = 0;
    for (const [[ax, az], [bx, bz]] of segs) {
      const dx = bx - ax;
      const dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1);
      const q = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (q < d) {
        d = q;
        a = Math.atan2(-dz, dx);
      }
    }
    return [d, a];
  };
  const stand = (x, z, q, slope = 0.3) => {
    if (k.wet(x, z)) return null;
    const [lo, hi] = k.span(x, z, q);
    return lo < 0.05 || hi - lo > slope ? null : lo + (hi - lo) * 0.55;
  };
  // the wall first, so that nothing is built across it
  const walled =
    (p.kind === 'capital' || p.kind === 'city' || (p.kind === 'fort' && !info)) &&
    !['meren', 'dimans', 'palace-of-dawn', 'san-sorellia'].includes(p.id) &&
    info?.wall !== false;
  if (walled) {
    const Q = p.kind === 'fort' ? 1.5 : R + 0.12;
    const n = Math.max(8, Math.round((Q * T) / 1.02));
    const ph = r() * T;
    const at = (i) => {
      const a = ph + (i / n) * T;
      const q = Q * (1 + 0.05 * Math.sin(a * 3 + ph) + 0.04 * Math.sin(a * 2));
      return [Math.cos(a) * q, Math.sin(a) * q];
    };
    const gates = new Set(
      lanes.map((l) => {
        const e = l.find(([x, z]) => Math.hypot(x, z) > Q * 0.98) || l[l.length - 1];
        return Math.round((((((Math.atan2(e[1], e[0]) - ph) / T) % 1) + 1) % 1) * n - 0.5 + n) % n;
      }),
    );
    for (let i = 0; i < n; i++) {
      const [ax, az] = at(i);
      const [bx, bz] = at(i + 1);
      const L = Math.hypot(bx - ax, bz - az);
      const a = Math.atan2(-(bz - az), bx - ax);
      const x = (ax + bx) / 2;
      const z = (az + bz) / 2;
      const dry = !k.wet(x, z) && !k.wet(ax, az) && !k.wet(bx, bz);
      if (!dry) continue;
      const ya = k.g(ax, az);
      const yb = k.g(bx, bz);
      const y = k.g(x, z);
      if (Math.max(ya, yb, y) - Math.min(ya, yb, y) > 1.3) continue;
      if (gates.has(i)) {
        k.piece('gate', x, y, z, a + Math.PI, L, 1, 1, k.set, 0.03);
        k.hold(x, z, 0.45);
      } else
        for (const t of [0.25, 0.75]) {
          const X = ax + (bx - ax) * t;
          const Z = az + (bz - az) * t;
          k.piece('wall', X, k.g(X, Z), Z, a + Math.PI, (L / 2) * 1.02, 1.05, 1, k.set, 0.03);
          k.hold(X, Z, 0.26);
        }
      if (i % 2 === 0 || gates.has(i) || gates.has((i + n - 1) % n)) {
        k.piece('tower', ax, ya, az, a, 0.95, 0.82, 0.95, k.set, 0.03);
        k.hold(ax, az, 0.2);
      }
    }
  }
  // the heart of it
  if (!info && !EMPTY.has(p.id))
    for (const [x, z] of [
      [0, -0.15],
      [0.3, 0],
      [-0.3, 0.1],
      [0, 0.4],
      [0.5, -0.4],
      [-0.6, -0.3],
      [0, -0.8],
      [0.8, 0.2],
      [-0.8, 0.2],
    ]) {
      const y = stand(x, z, 0.42, 0.5);
      if (y !== null && near(x, z)[0] > 0.25) {
        k.piece('hall', x, y, z, 0);
        k.hold(x, z, 0.48);
        break;
      }
    }
  if (EMPTY.has(p.id)) return;
  for (let i = 0, m = 0; i < 90 && m < (p.kind === 'village' ? 2 : 6); i++) {
    const a = r() * T;
    const d = 0.3 + r() * (info ? Math.min(info.r + 0.5, R * 0.8) : 0.8);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = stand(x, z, 0.08, 0.12);
    if (y === null || near(x, z)[0] < 0.1 || !k.claim(x, z, 0.1)) continue;
    k.piece('stall', x, y, z, r() * T);
    m++;
  }
  for (const l of lanes) {
    let s = 0;
    for (let i = 1; i < l.length; i++) {
      const [ax, az] = l[i - 1];
      const [bx, bz] = l[i];
      const d = Math.hypot(bx - ax, bz - az);
      s += d;
      if (s < 0.62) continue;
      s = 0;
      const a = Math.atan2(bz - az, bx - ax);
      const x = bx - Math.sin(a) * 0.15;
      const z = bz + Math.cos(a) * 0.15;
      if (Math.hypot(x, z) > R * 1.15 || k.wet(x, z) || !k.claim(x, z, 0.05)) continue;
      k.piece('lamp', x, k.g(x, z), z, -a);
    }
  }
  const homes = ['house_a', 'house_b', 'house_c', 'house_a', ...(k.stock.has(k.set, 'house_d') ? ['house_d'] : [])];
  const goods = k.stock.has(k.set, 'yard');
  const doors = [];
  let made = 0;
  const house = (x, z, a, big = false) => {
    const q = big ? 0.27 : 0.165;
    const y = stand(x, z, q * 0.8);
    if (y === null || near(x, z)[0] < (big ? 0.32 : 0.21) || !k.claim(x, z, q)) return false;
    const s = 0.9 + r() * 0.22;
    k.piece(big ? 'house_big' : k.pick(homes), x, y, z, a, s, 0.88 + r() * 0.34, s * (0.92 + r() * 0.16));
    made++;
    if (!big) doors.push([x, z, a]);
    return true;
  };
  // fronts along the roads
  for (const l of lanes)
    for (let i = 1; i < l.length; i++) {
      const [ax, az] = l[i - 1];
      const [bx, bz] = l[i];
      const d = Math.hypot(bx - ax, bz - az);
      const a = Math.atan2(-(bz - az), bx - ax);
      for (let t = 0; t < d; t += 0.29)
        for (const q of [-1, 1]) {
          const x = ax + ((bx - ax) * t) / d;
          const z = az + ((bz - az) * t) / d;
          const D = Math.hypot(x, z);
          if (D > R * 1.5 || made > want || r() > (D < R ? 0.95 : 0.75 * (1.5 - D / R) * 2)) continue;
          const o = 0.3 + (D > R ? r() * 0.25 : r() * 0.03);
          house(x + Math.sin(a) * o * q, z + Math.cos(a) * o * q, a + (q > 0 ? Math.PI : 0) + (r() - 0.5) * 0.12, r() < 0.1);
        }
    }
  // streets in rings about the middle, looser toward the edge
  const gap = p.kind === 'village' ? 0.44 : 0.37;
  const grid = k.set === 'east' || (k.set === 'stone' && p.kind === 'town');
  for (let q = info ? 0.35 : 0.5; q < R && made < want; q += gap) {
    const n = Math.round((q * T) / 0.29);
    const ph = r();
    for (let i = 0; i < n; i++) {
      if (i % 7 === 6 || r() > 1.12 - 0.75 * (q / R) ** 3) continue;
      const a = ((i + ph) / n) * T;
      let x = Math.cos(a) * q;
      let z = Math.sin(a) * q;
      let t = -a - Math.PI / 2;
      if (grid) {
        x = Math.round(x / 0.33) * 0.33;
        z = Math.round(z / 0.4) * 0.4;
        t = ((r() * 2) | 0) * Math.PI;
      } else {
        x += (r() - 0.5) * 0.07;
        z += (r() - 0.5) * 0.07;
        t += (r() - 0.5) * 0.22 + (r() < 0.5 ? Math.PI : 0);
      }
      house(x, z, t, r() < (p.kind === 'capital' || p.kind === 'city' ? 0.09 : 0.05));
    }
  }
  for (let i = 0; i < want * 10 && made < want * 0.8; i++) {
    const a = r() * T;
    const d = Math.sqrt(r()) * R * 1.08;
    house(Math.cos(a) * d, Math.sin(a) * d, r() * T, false);
  }
  // barrels, crates and barrows wherever a house has room beside it
  if (goods)
    for (const [x, z, a] of doors) {
      if (r() > 0.28) continue;
      for (let i = 0; i < 6; i++) {
        const t = a + i * 1.05;
        const X = x + Math.cos(t) * 0.24;
        const Z = z - Math.sin(t) * 0.24;
        const y = stand(X, Z, 0.07, 0.12);
        if (y === null || near(X, Z)[0] < 0.12 || !k.claim(X, Z, 0.07)) continue;
        k.piece('yard', X, y, Z, a, 0.9, 0.9, 0.9);
        break;
      }
    }
  // the waterside
  let docks = 0;
  for (let i = 0; i < 260 && docks < ({ capital: 7, city: 8, town: 4, village: 2 }[p.kind] || 2); i++) {
    const a = r() * T;
    for (let d = 0.5; d < R + 2.2; d += 0.1) {
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      if (!k.wet(x, z)) continue;
      const X = x + Math.cos(a) * 1.05;
      const Z = z + Math.sin(a) * 1.05;
      if (!k.wet(X, Z) || heightAt(k.x + X, k.z + Z) > -0.16 || k.g(x - Math.cos(a) * 0.2, z - Math.sin(a) * 0.2) > 0.5) break;
      if (!k.claim(x + Math.cos(a) * 0.55, z + Math.sin(a) * 0.55, 0.34)) break;
      k.piece('dock', x - Math.cos(a) * 0.18, 0, z - Math.sin(a) * 0.18, -a, 1.1);
      if (r() < 0.8)
        k.piece(
          'boat_small',
          x + Math.cos(a) * 0.6 - Math.sin(a) * 0.22,
          0,
          z + Math.sin(a) * 0.6 + Math.cos(a) * 0.22,
          -a,
          1,
          1,
          1,
          'props',
        );
      docks++;
      break;
    }
  }
}

/** Farms, barns and mills across the heartland. */
function countryside(scene, stock, places, farmAt, sites, pieces, mat) {
  const r = rng(515);
  const taken = sites.map(([x, z, q]) => [x, z, q + 0.2]);
  const orchards = [];
  const mills = [];
  const cells = new Map();
  const kit = (x, z) => {
    const q = `${(x / 14) | 0},${(z / 14) | 0}`;
    if (!cells.has(q)) cells.set(q, [(Math.floor(x / 14) + 0.5) * 14, (Math.floor(z / 14) + 0.5) * 14, []]);
    return cells.get(q);
  };
  const flat = (x, z, R) => {
    let lo = 9;
    let hi = -9;
    for (let i = 0; i < 6; i++) {
      const h = heightAt(x + Math.cos(i) * R, z + Math.sin(i) * R);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return lo > 0.1 && hi - lo < 0.24;
  };
  const free = (x, z, R) =>
    farmAt(x, z) >= 0.55 &&
    !taken.some(([a, b, c]) => (a - x) ** 2 + (b - z) ** 2 < (c + R) ** 2) &&
    !places.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + R + 0.3) &&
    flat(x, z, R * 0.6);
  for (let i = 0; i < 2600 && taken.length < 175; i++) {
    const x = 116 + r() * 66;
    const z = 44 + r() * 40;
    const mill = r() < 0.14;
    const R = mill ? 0.5 : 0.85;
    if (!free(x, z, R)) continue;
    taken.push([x, z, R + 0.5]);
    const a = r() * T;
    const list = kit(x, z)[2];
    const put = (part, dx, dz, t = 0, s = 1) => {
      const X = x + dx * Math.cos(a) + dz * Math.sin(a);
      const Z = z - dx * Math.sin(a) + dz * Math.cos(a);
      list.push([part, X, heightAt(X, Z), Z, a + t, s]);
    };
    if (mill) {
      put('mill', 0, 0);
      mills.push([x, heightAt(x, z) + 0.59, z, a]);
      continue;
    }
    put('farmhouse', 0, 0);
    if (r() < 0.85) put('barn', 0.55, -0.1, 1.57);
    if (r() < 0.5) put('well', 0.2, 0.45);
    for (let j = 0; j < 2 + r() * 3; j++) put('haystack', -0.38 - r() * 0.35, (r() - 0.5) * 0.8, r() * 6, 0.8 + r() * 0.4);
    put('fence', -0.1, 0.66);
    if (r() < 0.6) put('fence', -0.66, 0.1, 1.57);
    if (r() < 0.3) put('wagon_plain', 0.3, 0.25, r() * 6);
    if (r() < 0.55) {
      const ox = x + Math.cos(-a + 1.2) * 1.25;
      const oz = z + Math.sin(-a + 1.2) * 1.25;
      if (farmAt(ox, oz) > 0.5) {
        taken.push([ox, oz, 0.8]);
        for (let u = -2; u <= 2; u++)
          for (let v = -2; v <= 2; v++)
            orchards.push([ox + (u * Math.cos(a) + v * Math.sin(a)) * 0.27, oz + (-u * Math.sin(a) + v * Math.cos(a)) * 0.27]);
      }
    }
  }
  for (const [x, z, list] of cells.values()) {
    stock.cell(x, z, 10.5);
    const k = new Kit(3, 0, 0, false);
    k.stock = stock;
    for (const [part, X, y, Z, a, s] of list) k.piece(part, X, y, Z, a, s, s, s, 'props', 0.08);
  }
  const g = pieces.get('props/mill_sails');
  const sails = g
    ? mills.map(([x, y, z, a]) => {
        const m = new THREE.Mesh(g, mat);
        m.position.set(x + Math.cos(a) * 0.2, y, z - Math.sin(a) * 0.2);
        m.rotation.set(0, a, 0, 'YXZ');
        scene.add(m);
        return m;
      })
    : [];
  return { sails, orchards };
}

export async function buildCities(scene, places, valeAt, step, roads, bridges, farmAt, sites) {
  for (const p of places)
    p.lanes = roads
      .filter((r) => !r.sea && (r.a === p.id || r.b === p.id))
      .map((r) => {
        const l = [];
        for (let i = 0; i < r.p.length; i += 2) l.push([r.p[i], r.p[i + 1]]);
        if (r.b === p.id) l.reverse();
        return l.filter(([x, z]) => Math.hypot(x - p.x, z - p.z) < 16);
      });
  const [pieces, far, info] = await Promise.all([
    loadPieces('models/sets.glb'),
    loadPieces('models/far.glb'),
    fetch('data/landmarks.json').then((r) => r.json()),
  ]);
  const mat = stockMaterial();
  const stock = new Stock(pieces);
  const built = new Map();
  const meshes = new Map();
  const trees = [];
  let i = 0;
  const place = (k, x, z) => {
    const m = new THREE.Mesh(k.geometry(), mat);
    m.position.set(x, 0, z);
    m.castShadow = m.receiveShadow = true;
    m.geometry.computeBoundingSphere();
    scene.add(m);
    return m;
  };
  for (const p of places) {
    const own = HOPE[p.id];
    const k = new Kit(hash(p.id), p.x, p.z, true, p.id === 'hope' ? 0.78 : p.id === 'tarhriel' ? 0.78 : 1);
    k.place = p;
    k.avoid = sites;
    k.stock = stock;
    k.set = info[p.id]?.houses || OWN[p.id] || SETS[p.reg] || 'timber';
    if (!stock.has(k.set, 'house_a')) k.set = ['timber', 'stone', 'epros'].find((s) => stock.has(s, 'house_a'));
    stock.cell(p.x, p.z, (GREAT[p.id] || (p.kind === 'city' ? 3 : 2.2)) + 1.5);
    if (own) own(k, p);
    else {
      settle(k, p, info[p.id]);
      if (p.id === 'hirdwell') sprouting(k, 'sprout_old', 0, 0, 1.1);
    }
    if (k.pos.length) meshes.set(p.id, place(k, p.x, p.z));
    built.set(p.id, k);
    for (const [name, x, z, a] of k.trees || []) trees.push([name, x, z, a]);
    if (++i % 9 === 0) {
      step(i / places.length);
      await new Promise((r) => setTimeout(r));
    }
  }
  for (const [name, x, z, a] of trees) {
    const m = new THREE.Mesh(shape(name), mat);
    m.position.set(x, heightAt(x, z), z);
    m.rotation.y = a;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  for (const [x, z, a, L] of bridges) {
    stock.cell(x, z, L);
    const k = new Kit(3, x, z);
    k.stock = stock;
    const y = Math.max(
      k.g((-Math.cos(a) * L) / 2, (Math.sin(a) * L) / 2),
      k.g((Math.cos(a) * L) / 2, (-Math.sin(a) * L) / 2),
      0.08,
    );
    k.piece(L > 1.2 ? 'bridge' : 'bridge_wood', 0, y, 0, a, L, 1, 1, 'props', 0.03);
  }
  const land = countryside(scene, stock, places, farmAt, sites, pieces, mat);
  stock.finish(scene, mat);
  const marks = makeLandmarks(scene, places, info, far, mat);
  // The village with no name on any map: fetched the first time it may be seen
  const v = new THREE.Group();
  v.position.set(valeAt[0], 0, valeAt[1]);
  v.visible = false;
  scene.add(v);
  let asked = false;
  const visit = () => {
    if (v.visible && !asked) {
      asked = true;
      loadPieces('models/vale.glb')
        .then((m) => {
          for (const g of m.values()) {
            const q = new THREE.Mesh(g, mat);
            q.castShadow = q.receiveShadow = true;
            v.add(q);
          }
        })
        .catch(() => {
          asked = false;
        });
    }
  };
  return {
    blocked: (id, x, z, R) => built.get(id)?.taken(x, z, R) ?? false,
    meshes,
    vale: v,
    land,
    stock,
    marks,
    tris: stock.count,
    update(camera, dist, tier, shown) {
      visit();
      stock.update(camera, dist, tier, shown);
      marks.update(camera, tier, shown);
    },
  };
}
