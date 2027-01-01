// The sculpted folk, beasts, wagons and ships. Shaped in advance by bake/creatures.py, in two weights.
// Only a short list of them is read before the map opens. Each one is fetched when somebody is about to see it, and draws nothing until it lands.
import * as THREE from '../vendor/three.js';
import { carved } from './kit.js';

const FREQ = [2, 1.2, 2, 2, 1.6, 1.9, 2.6, 2.2, 2.6, 2.4, 3.4, 3.6, 2.6], STOCK = /^(ship|wagon|riverboat)/, AT = 'models/creatures/', LIN = Float32Array.from({ length: 256 }, (_, i) => Math.pow(Math.min(1, i / 127), 2.2));
let index = null, far = null, trees = 0, turn = 0; const kinds = new Map(), all = [];

export async function loadSculpts() { const r = await fetch(`${AT}index.json`); if (!r.ok) throw new Error('models'); index = await r.json(); }

/** One kind of sculpt: where it sits, and its two weights once they have come. */
function kind(name) {
  const n = index.same[name] || index.names[name] && name; if (!n) throw new Error(name); let k = kinds.get(n); if (k) return k; const [x, y, z, r, leg, walks] = index.names[n];
  kinds.set(n, k = { n, ball: new THREE.Sphere(new THREE.Vector3(x, y, z), r), leg, walks: !!walks, near: null, far: null, asked: 0, late: 0, empty: null, tree: null }); k.empty = blank(k); return k;
}
const SPECK = new THREE.BufferAttribute(new Float32Array(9), 3);
function blank(k) { const g = new THREE.BufferGeometry(); g.setAttribute('position', SPECK); g.setDrawRange(0, 0); g.boundingSphere = k.ball.clone(); return g; }

async function open(file) { const r = await fetch(AT + file); if (!r.ok) throw new Error(file); const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), buf: new Uint8Array(b, 4 + n) }; }
/** Sends for the light ones, all together, and for the full one of this kind when it is wanted. */
function ask(k, full) {
  const now = performance.now();
  if (!k.far) { if (far?.parts) { const p = far.parts.get(k.n); if (p) k.far = carve(k, p, far.buf, p.o); } else if (!far || far.late < now) { far = { late: Infinity }; new Promise((r) => setTimeout(r, 600)).then(() => open('far.bin')).then(({ head, buf }) => { far = { parts: new Map(head.parts.map((p) => [p.n, p])), buf }; }).catch(() => { far = { late: performance.now() + 5000 }; }); } }
  if (full && !k.near && !k.asked && k.late < now) { k.asked = 1; open(`${k.n}.bin`).then(({ head, buf }) => { k.near = carve(k, head, buf, 0); }).catch(() => { k.asked = 0; k.late = performance.now() + 5000; }); }
}
function carve(k, { v, i, lo, s, j }, buf, at) {
  // Everything is stored as the step from the one before, which packs small.
  const wide = (c) => { const a = new Int32Array(c); let p = 0; for (let q = 0; q < c; q++) { const u = buf[at + q] | buf[at + c + q] << 8; p += u & 1 ? -(u + 1) / 2 : u / 2; a[q] = p; } at += c * 2; return a; }, thin = (c, sum) => { const a = new Uint8Array(c); let p = 0; for (let q = 0; q < c; q++) { p = sum ? (p + buf[at + q]) & 255 : buf[at + q]; a[q] = p; } at += c; return a; };
  const X = [wide(v), wide(v), wide(v)], O = [thin(v, 1), thin(v, 1)], g1 = thin(v, 1), g0 = thin(v, 1), g2 = thin(v, 1), gl = thin(v), tx = thin(v), id = thin(v), wt = thin(v), ix = new Uint16Array(i); for (let q = 0, top = 0; q < i; q++) { const t = top - ((buf[at + q] | buf[at + i + q] << 8) >> 1); ix[q] = t; if (t === top) top++; }
  const P = new Float32Array(v * 3), N = new Int8Array(v * 3), C = new Float32Array(v * 3), G = new Float32Array(v * 2), U = new Float32Array(v * 2), R = new Float32Array(v * 4), J = new Float32Array(v * 4);
  for (let q = 0; q < v; q++) {
    for (let a = 0; a < 3; a++) P[q * 3 + a] = X[a][q] / 4095 * s + lo[a]; C[q * 3] = LIN[g0[q] + g1[q] & 255] * 1.12; C[q * 3 + 1] = LIN[g1[q]] * 1.12; C[q * 3 + 2] = LIN[g2[q] + g1[q] & 255] * 1.12;
    let nx = (O[0][q] << 24 >> 24) / 31, nz = (O[1][q] << 24 >> 24) / 31; const ny = 1 - Math.abs(nx) - Math.abs(nz); if (ny < 0) { const a = nx; nx = (1 - Math.abs(nz)) * (a < 0 ? -1 : 1); nz = (1 - Math.abs(a)) * (nz < 0 ? -1 : 1); } const l = 127 / (Math.hypot(nx, ny, nz) || 1); N[q * 3] = nx * l; N[q * 3 + 1] = ny * l; N[q * 3 + 2] = nz * l;
    const L = C[q * 3] * .3 + C[q * 3 + 1] * .59 + C[q * 3 + 2] * .11, e = gl[q] / 64, dim = e > .9 && e < 1.3 && L > .4 ? .55 : 1; for (let a = 0; a < 3; a++) C[q * 3 + a] = (C[q * 3 + a] * .84 + L * .16) * dim;
    G[q * 2] = e; G[q * 2 + 1] = tx[q]; const f = FREQ[tx[q]]; U[q * 2] = (P[q * 3] + P[q * 3 + 2] * .6) * f; U[q * 2 + 1] = -(P[q * 3 + 1] + P[q * 3 + 2] * .35) * f; const b = j[id[q]]; R[q * 4] = b[0]; R[q * 4 + 1] = b[1]; R[q * 4 + 2] = wt[q] / 255; for (let a = 0; a < 4; a++) J[q * 4 + a] = b[2 + a];
  }
  const g = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(ix, 1)); for (const [m, a, c, norm] of [['position', P, 3], ['normal', N, 3, true], ['color', C, 3], ['glow', G, 2], ['uv', U, 2], ['rig', R, 4], ['joint', J, 4]]) g.setAttribute(m, new THREE.BufferAttribute(a, c, !!norm)); g.boundingSphere = k.ball.clone(); return g;
}

const _p = new THREE.Vector3(), _d = new THREE.Vector3();
/** Gives a mesh the weight its size on the screen calls for, sending for it if need be. `wide` widens the view, so that things come in time. */
function weigh(m, k, camera, wide) {
  const e = m.matrixWorld, s = e.getMaxScaleOnAxis(), line = m.material.own?.uSpine?.value, r = k.ball.radius * s, half = Math.tan(camera.fov * Math.PI / 360); if (line) _p.copy(line[line.length >> 2]); else _p.copy(k.ball.center); _p.applyMatrix4(e).sub(_d.setFromMatrixPosition(camera.matrixWorld)); const d = Math.max(_p.length(), 1e-4);
  if (wide) { const c = camera.matrixWorld.elements, ahead = -(_p.x * c[8] + _p.y * c[9] + _p.z * c[10]), reach = half * Math.hypot(1, camera.aspect) * wide; if (ahead < -r || Math.sqrt(Math.max(0, d * d - ahead * ahead)) > Math.max(ahead, 0) * reach + r) return; }
  const px = r / (half * d) * innerHeight, full = px > (m.geometry === k.near ? 52 : 62); if (!k.far || full && !k.near) ask(k, full); const g = (full ? k.near || k.far : k.far || k.near) || k.empty; if (m.geometry !== g) m.geometry = g;
}
const seen = (m) => { for (; m; m = m.parent) if (!m.visible) return false; return true; };
/** Once a frame, before drawing. A few at a time are looked over: whatever is in view, or nearly, is sent for and given its right weight. `scene` is needed only to find the trees that were made with shape(). */
export function tendSculpts(camera, scene = null) {
  if (trees > 0 && scene && --trees % 20 === 0) { const mine = new Set(all.map((a) => a.m)); scene.traverse((m) => { const k = m.isMesh && m.geometry.userData.tree; if (k && !mine.has(m)) all.push({ m, k }); }); }
  turn = (turn + 1) % 4; for (let i = turn; i < all.length; i += 4) { const { m, k } = all[i]; if (seen(m)) weigh(m, k, camera, 1.3); }
}

/** Steps in time with the ground: the feet of anything that walks go exactly as far as it does. Called only for what is drawn. */
function stride(renderer, scene, camera, geometry, material) {
  const o = material.own, u = this.userData, t = performance.now(); if (camera.isPerspectiveCamera) weigh(this, this.kind, camera, 0); if (!o || u.t === t) return; const dt = Math.min(.1, (t - (u.t || t)) / 1000); u.t = t; _p.setFromMatrixPosition(this.matrixWorld); const k = this.matrixWorld.getMaxScaleOnAxis(); o.uLeg.value = u.leg;
  if (!u.at) u.at = _p.clone(); const d = Math.hypot(_p.x - u.at.x, _p.z - u.at.z); u.at.copy(_p); if (!u.walks || u.still || dt <= 0) { if (u.still) o.uMove.value = 0; return; }
  const v = d > 1.5 ? 0 : d / dt, reach = Math.max(u.leg * k * 1.78, .02), on = v > .012 ? 1 : 0; u.v = (u.v || 0) + (v - (u.v || 0)) * Math.min(1, dt * 8); o.uMove.value += (on - o.uMove.value) * Math.min(1, dt * 5); o.uGait.value = (o.uGait.value + Math.min(u.v / reach, 2.6) * dt) % 1000;
}
/** A mesh of one sculpt. `still` keeps its legs from walking. */
export function sculpt(name, { scale = 1, still = false, soft = 0, spine = null } = {}) {
  const k = kind(name), m = new THREE.Mesh(k.empty, carved(true, soft || 1, !STOCK.test(name), spine)); m.castShadow = true; Object.assign(m.userData, { size: scale, leg: k.leg, walks: k.walks, still }); m.kind = k; m.onBeforeRender = stride; m.scale.setScalar(scale); all.push({ m, k }); return m;
}
/** A bare geometry to hang on a mesh of your own, empty until tendSculpts(camera, scene) finds that mesh in view. */
export function shape(name) { const k = kind(name); if (!k.tree) { k.tree = blank(k); k.tree.userData.tree = k; } trees = 201; return k.tree; }
/** Fetches these at once, full weight, and waits for them. For pictures. */
export async function readySculpts(list) { for (const n of list) ask(kind(n), true); while (list.some((n) => !kind(n).near || !(ask(kind(n)), kind(n).far))) await new Promise((r) => setTimeout(r, 30)); return list.map((n) => kind(n)); }
export const names = () => [...Object.keys(index.names), ...Object.keys(index.same)];
