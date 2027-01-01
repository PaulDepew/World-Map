// Scenery for the hidden finds, built in Blender (blender/eggs.py) from our own work and KayKit pieces, all in one small file.
// It is sent for once the map is open. Until it lands a scene has its people and no scenery; then each pile is put together as one mesh.
import * as THREE from '../vendor/three.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { heightAt } from './core.js';

const FREQ = [2, 1.1, 2, 2, 1.55, 1.9, 1.3, 2.2, 2.6, 2.2, 3.4, 3.6, 2.6];
const SPECK = new THREE.BufferAttribute(new Float32Array(9), 3);
let parts = null;
let asked = false;
const waiting = [];

/** One geometry of everything in a pile. */
class Pile {
  constructor(x, z, ground) {
    this.x = x;
    this.z = z;
    this.y = ground ? heightAt(x, z) : 0;
    this.land = ground;
    this.list = [];
    this.v = this.n = 0;
  }
  /** Height of the ground there, counted from the middle of the scene. With r, the lowest of a circle; with top, the highest. */
  g(x, z, r = 0, top = false) {
    if (!this.land) return 0;
    let h = heightAt(this.x + x, this.z + z);
    if (r)
      for (let i = 0; i < 8; i++)
        h = Math[top ? 'max' : 'min'](h, heightAt(this.x + x + Math.cos(i * 0.785) * r, this.z + z + Math.sin(i * 0.785) * r));
    return h - this.y;
  }
  /** A piece in the air, or wherever you say. s may be one size or three; tint multiplies its colours. */
  add(name, x = 0, y = 0, z = 0, a = 0, s = 1, tint = 1) {
    const p = parts.get(name);
    if (!p) {
      console.warn('no piece', name);
      return this;
    }
    this.list.push([p, x, y, z, a, s, tint]);
    this.v += p.P.length / 3;
    this.n += p.I.length;
    return this;
  }
  /** A piece standing on the ground. */
  on(name, x, z, a = 0, s = 1, r = 0, tint = 1) {
    return this.add(name, x, this.g(x, z, r), z, a, s, tint);
  }
  /** Makes the geometry given into this pile. */
  fill(g) {
    const P = new Float32Array(this.v * 3);
    const N = new Float32Array(this.v * 3);
    const C = new Float32Array(this.v * 3);
    const G = new Float32Array(this.v * 2);
    const U = new Float32Array(this.v * 2);
    const I = new (this.v < 65536 ? Uint16Array : Uint32Array)(this.n);
    let v = 0;
    let n = 0;
    for (const [p, x, y, z, a, s, t] of this.list) {
      const c = Math.cos(a);
      const q = Math.sin(a);
      const [X, Y, Z] = s.length ? s : [s, s, s];
      const e = p.P.length / 3;
      for (let i = 0; i < e; i++) {
        const j = i * 3;
        const k = (v + i) * 3;
        const px = p.P[j] * X;
        const pz = p.P[j + 2] * Z;
        const nx = p.N[j] / X;
        const ny = p.N[j + 1] / Y;
        const nz = p.N[j + 2] / Z;
        const l = 1 / (Math.hypot(nx, ny, nz) || 1);
        P[k] = x + px * c + pz * q;
        P[k + 1] = y + p.P[j + 1] * Y;
        P[k + 2] = z - px * q + pz * c;
        N[k] = (nx * c + nz * q) * l;
        N[k + 1] = ny * l;
        N[k + 2] = (nz * c - nx * q) * l;
        for (let b = 0; b < 3; b++) C[k + b] = p.C[j + b] * t;
      }
      G.set(p.G, v * 2);
      U.set(p.U, v * 2);
      for (let i = 0; i < p.I.length; i++) I[n + i] = p.I[i] + v;
      v += e;
      n += p.I.length;
    }
    g.setIndex(new THREE.BufferAttribute(I, 1));
    for (const [k, A, w] of [
      ['position', P, 3],
      ['normal', N, 3],
      ['color', C, 3],
      ['glow', G, 2],
      ['uv', U, 2],
    ])
      g.setAttribute(k, new THREE.BufferAttribute(A, w));
    g.setDrawRange(0, Infinity);
    g.computeBoundingSphere();
    this.list = null;
  }
}
/** An empty geometry that `fn(pile)` fills as soon as the pieces are here. */
export function heap(fn, x = 0, z = 0, ground = false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', SPECK);
  g.setDrawRange(0, 0);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01);
  const make = () => {
    const p = new Pile(x, z, ground);
    fn(p);
    p.fill(g);
  };
  if (parts) make();
  else waiting.push(make);
  return g;
}

function unpack(m) {
  const a = m.geometry.attributes;
  const I = m.geometry.index;
  const v = new THREE.Vector3();
  const out = new Map();
  m.updateWorldMatrix(true, false);
  for (const [name, v0, vn, i0, n] of m.userData.list) {
    const p = {
      P: new Float32Array(vn * 3),
      N: new Float32Array(vn * 3),
      C: new Float32Array(vn * 3),
      G: new Float32Array(vn * 2),
      U: new Float32Array(vn * 2),
      I: new Uint16Array(n),
    };
    for (let i = 0; i < vn; i++) {
      const j = v0 + i;
      const k = i * 3;
      v.fromBufferAttribute(a.position, j).applyMatrix4(m.matrixWorld).toArray(p.P, k);
      p.N[k] = a.normal.getX(j);
      p.N[k + 1] = a.normal.getY(j);
      p.N[k + 2] = a.normal.getZ(j);
      p.C[k] = a.color.getX(j) ** 2;
      p.C[k + 1] = a.color.getY(j) ** 2;
      p.C[k + 2] = a.color.getZ(j) ** 2;
      const e = a.uv1.getX(j) * 4;
      const s = Math.round(a.uv1.getY(j) * 16);
      p.G[i * 2] = e < 0.02 ? 0 : e;
      p.G[i * 2 + 1] = s;
      const r = a.uv.getX(j);
      const w = a.uv.getY(j); // soft things are tiled by where they are; the rest brought their own
      if (Math.abs(r - 0.5) < 1e-4 && Math.abs(w - 0.5) < 1e-4) {
        p.U[i * 2] = (p.P[k] + p.P[k + 2] * 0.6) * FREQ[s];
        p.U[i * 2 + 1] = -(p.P[k + 1] + p.P[k + 2] * 0.35) * FREQ[s];
      } else {
        p.U[i * 2] = r * 64 - 32;
        p.U[i * 2 + 1] = w * 64 - 32;
      }
    }
    for (let i = 0; i < n; i++) p.I[i] = I.getX(i0 + i) - v0;
    out.set(name, p);
  }
  return out;
}
/** Sends for the pieces. Call it when the map is open; later calls do nothing. */
function openEggs(url = 'models/eggs.glb') {
  if (asked) return asked;
  return (asked = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(url)
    .then(async ({ scene }) => {
      let m = null;
      scene.traverse((o) => {
        if (o.isMesh) m = o;
      });
      parts = unpack(m);
      m.geometry.dispose();
      while (waiting.length) {
        waiting.shift()();
        await new Promise((r) => setTimeout(r));
      }
    })
    .catch((e) => {
      asked = false;
      late = performance.now() + 8000;
      console.warn('scenery', e);
    }));
}
let late = 0;
/** Once a frame will do: waits a moment after the first, so that the opening has the line to itself. */
export function tendEggs() {
  if (asked) return;
  const now = performance.now();
  if (!late) late = now + 700;
  else if (now > late) openEggs();
}
