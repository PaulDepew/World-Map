// People's own characters: one body for each people, dressed in their colours, with the keepsake of their faith.
// The bodies are made in Blender outside this repository. Each file holds two weights of triangles over one set of points.
import * as THREE from '../vendor/three.js';
import { carved } from './kit.js';
import { makeAura } from './aether.js';
import { entry, tall } from './person.js';

const FREQ = [2, 1.2, 2, 2, 1.6, 1.9, 2.6, 2.2, 2.6, 2.4, 3.4, 3.6, 2.6];
const BEASTS = ['pride', 'empire', 'gill', 'dova', 'velkin'];
const lin = (h) => new THREE.Color(h).toArray();
const mix = (a, b, k) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
const shelf = new Map();
/** The last few bodies are kept, so that trying on a colour does not fetch anything. */
function fetchBody(name) {
  let p = shelf.get(name);
  if (!p) {
    p = open(name);
    p.catch(() => shelf.delete(name));
  }
  shelf.delete(name);
  shelf.set(name, p);
  if (shelf.size > 6) shelf.delete(shelf.keys().next().value);
  return p;
}
async function open(name) {
  const r = await fetch(`models/people/${name}.bin`);
  if (!r.ok) throw new Error(name);
  const B = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
    n = new DataView(B).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(B, 4, n))),
    b = new Uint8Array(B, 4 + n),
    v = head.v;
  let at = 0;
  const wide = (c, k, sum) => {
      const a = new Int32Array(c);
      let p = 0;
      for (let i = 0; i < c; i++) {
        let u = 0;
        for (let q = 0; q < k; q++) u |= b[at + c * q + i] << (8 * q);
        const d = u & 1 ? -(u + 1) / 2 : u / 2;
        a[i] = sum ? (p += d) : d;
      }
      at += c * k;
      return a;
    },
    thin = () => {
      const a = b.subarray(at, at + v);
      at += v;
      return a;
    };
  const P = [0, 1, 2].map(() => wide(v, 2, 1)),
    N = [0, 1, 2].map(() => wide(v, 1, 1)),
    C = [0, 1, 2].map(() => wide(v, 1, 1)),
    K = [0, 1, 2, 3].map(thin),
    gl = thin(),
    ph = thin(),
    wt = thin(),
    ji = thin(),
    h = wide(head.i, 3, 0),
    low = wide(head.l, 3, 1),
    f = new Float32Array(v * 20),
    ix = new Uint32Array(head.i);
  let top = 0;
  for (let i = 0; i < head.i; i++) {
    ix[i] = top - h[i];
    if (h[i] === 0) top++;
  }
  for (let i = 0; i < v; i++) {
    const o = i * 20;
    for (let a = 0; a < 3; a++) {
      f[o + a] = P[a][i] / head.q;
      f[o + 3 + a] = N[a][i] / 60;
      f[o + 6 + a] = (C[a][i] / 90) ** 2;
    }
    f[o + 9] = K[0][i];
    f[o + 10] = gl[i] / 150;
    f[o + 11] = K[1][i];
    f[o + 12] = K[2][i];
    f[o + 13] = ph[i] / 200;
    f[o + 14] = wt[i] / 255;
    f.set(head.j[ji[i]], o + 15);
    f[o + 19] = K[3][i];
  }
  return { head, f, ix, low };
}
/** palette: {1 skin, 2 hair, 3 main, 4 accent, 5 second, 6 light}. wear: the groups that are on (hair, beard, hat). */
function makeBody({ head, f, ix, low }, palette = {}, wear = head.wear || []) {
  const v = head.v,
    pal = { ...head.palette, ...palette },
    K = Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, lin(c)])),
    A = (n, t = Float32Array) => new t(v * n),
    P = A(3),
    N = A(3),
    C = A(3),
    G = A(2),
    U = A(2),
    R = A(4),
    J = A(4),
    on = new Set([0, ...wear]);
  for (let i = 0; i < v; i++) {
    const o = i * 20,
      c = K[f[o + 9]];
    for (let a = 0; a < 3; a++) {
      P[i * 3 + a] = f[o + a];
      N[i * 3 + a] = f[o + 3 + a];
      C[i * 3 + a] = (c ? c[a] : 1) * f[o + 6 + a] * 1.12;
    }
    G[i * 2] = f[o + 10];
    G[i * 2 + 1] = f[o + 11];
    const q = FREQ[f[o + 11]] * 1.15;
    U[i * 2] = (P[i * 3] + P[i * 3 + 2] * 0.6) * q;
    U[i * 2 + 1] = -(P[i * 3 + 1] + P[i * 3 + 2] * 0.35) * q;
    R.set([f[o + 12], f[o + 13], f[o + 14], 0], i * 4);
    J.set(f.subarray(o + 15, o + 19), i * 4);
  }
  const pick = (l) => {
    const I = [];
    for (let i = 0; i < l.length; i += 3) if (on.has(f[l[i] * 20 + 19])) I.push(l[i], l[i + 1], l[i + 2]);
    return new THREE.BufferAttribute(new Uint16Array(I), 1);
  };
  const g = new THREE.BufferGeometry();
  g.setIndex(pick(ix));
  for (const [n, a, s] of [
    ['position', P, 3],
    ['normal', N, 3],
    ['color', C, 3],
    ['glow', G, 2],
    ['uv', U, 2],
    ['rig', R, 4],
    ['joint', J, 4],
  ])
    g.setAttribute(n, new THREE.BufferAttribute(a, s));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, carved(true, 1, true));
  m.castShadow = m.receiveShadow = true;
  m.userData.weights = [g.index, pick(low)];
  m.material.own.uLeg.value = head.leg;
  return m;
}

/** The whole person. `step(time, near)`: near is how strongly the element shows, from 0 to 1. */
export async function makePerson(c) {
  const L = c.look;
  const quiet = c.hold === 1 || c.hold === 3;
  const [b, token] = await Promise.all([fetchBody(c.people + (L.frame ? '_f' : '')), fetchBody(`keep_${c.faith}`)]);
  const { head } = b;
  const all = head.wear || [];
  const hair = head.styles ? Math.min(L.hair, head.styles) : 0;
  const hat = all.includes(11) && L.hat;
  const wear = [];
  if (hair) wear.push(hair);
  else wear.push(1);
  if (hair && !hat) wear.push(20 + hair); // the crown of the hair makes room for a hat
  if (hat) wear.push(11);
  if (L.beard && all.includes(10)) wear.push(10);
  const glow = entry('aether', c.aether).g;
  const dye = { 1: L.skin, 2: L.hairc };
  if (L.main) dye[3] = L.main;
  if (L.second) dye[5] = L.second;
  if (L.trim) dye[4] = mix(glow, '#2a2016', 0.12);
  if (!BEASTS.includes(c.people)) dye[6] = mix(L.skin, '#a8483f', 0.38);
  const g = new THREE.Group();
  const body = makeBody(b, dye, wear);
  const k = makeBody(token);
  const at = quiet ? head.hip : head.chest;
  k.position.set(...at);
  k.rotation.y = -Math.atan2(at[2], at[0]) * 0.6;
  k.scale.setScalar((quiet ? 0.95 : 1.1) * (head.h < 1.4 ? 0.8 : 1));
  k.material.own.uLeg.value = 9;
  const aura = makeAura(c.aether, glow, head.h);
  g.add(body, k, aura);
  g.traverse((m) => {
    m.frustumCulled = false;
  });
  Object.assign(g, {
    own: body.material.own,
    glow,
    tall: head.h * tall(c),
    size: tall(c),
    weight(light) {
      for (const m of [body, k]) {
        const w = m.userData.weights[light ? 1 : 0];
        if (m.geometry.index !== w) m.geometry.setIndex(w);
      }
    },
    step(t, near = 1) {
      aura.visible = near > 0.01;
      if (aura.visible) aura.step(t, near);
      k.visible = near > 0.01;
    },
    dispose() {
      for (const m of [body, k]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      aura.dispose();
    },
  });
  return g;
}
