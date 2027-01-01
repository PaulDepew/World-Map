// The stockyard: building pieces made in Blender and KayKit, drawn many at a time. Each has a near shape and a plain one for a distance.
import * as THREE from '../vendor/three.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { carved } from './kit.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Tiling is packed into 0..1 to travel; this undoes it. */
const uvOf = (a) => {
  if (!a.normalized) return a;
  const o = new Float32Array(a.count * 2);
  for (let i = 0; i < a.count; i++) {
    o[i * 2] = a.getX(i) * 64 - 32;
    o[i * 2 + 1] = a.getY(i) * 64 - 32;
  }
  return new THREE.BufferAttribute(o, 2);
};
/** One plain geometry from a packed mesh: real positions, and the surface marks where the map's material looks for them. */
function unpack(m) {
  const a = m.geometry;
  const n = a.attributes.position.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const G = new Float32Array(n * 2);
  const v = new THREE.Vector3();
  const g = new THREE.BufferGeometry();
  m.updateWorldMatrix(true, false);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(a.attributes.position, i)
      .applyMatrix4(m.matrixWorld)
      .toArray(P, i * 3);
    N[i * 3] = a.attributes.normal.getX(i);
    N[i * 3 + 1] = a.attributes.normal.getY(i);
    N[i * 3 + 2] = a.attributes.normal.getZ(i);
    G[i * 2] = a.attributes.uv1.getX(i) * 4;
    G[i * 2 + 1] = Math.round(a.attributes.uv1.getY(i) * 16);
    if (G[i * 2] < 0.02) G[i * 2] = 0;
  }
  g.setIndex(a.index);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', a.attributes.color);
  g.setAttribute('uv', uvOf(a.attributes.uv));
  g.setAttribute('glow', new THREE.BufferAttribute(G, 2));
  g.computeBoundingSphere();
  return g;
}
export async function loadPieces(url) {
  const { scene } = await loader.loadAsync(url);
  const out = new Map();
  scene.traverse((m) => {
    if (m.isMesh) {
      const name = m.userData.name || m.parent?.userData?.name || m.name;
      out.set(name, unpack(m));
    }
  });
  return out;
}

export class Stock {
  constructor(pieces) {
    this.pieces = pieces;
    this.parts = new Map();
    this.cells = [];
    this.was = new THREE.Vector3(1e9, 0, 0);
    this.turn = new THREE.Quaternion();
  }
  has(set, part) {
    return this.pieces.has(`${set}/${part}`);
  }
  /** Opens a new cell: pieces added from now on come and go together. */
  cell(x, z, r) {
    this.cells.push({ x, z, r, runs: [] });
    return this;
  }
  add(set, part, matrix, tint) {
    const k = `${set}/${part}`;
    let p = this.parts.get(k);
    if (!p) this.parts.set(k, (p = { k, M: [], C: [], runs: new Map() }));
    const c = this.cells.length - 1;
    if (!p.runs.has(c)) p.runs.set(c, [p.M.length / 16, 0]);
    p.runs.get(c)[1]++;
    p.M.push(...matrix.elements);
    p.C.push(tint.r, tint.g, tint.b);
  }
  finish(scene, mat) {
    this.list = [];
    for (const p of this.parts.values()) {
      const n = p.M.length / 16;
      const near = this.pieces.get(p.k);
      const far = this.pieces.get(`${p.k}__far`) || near;
      if (!near) {
        console.warn('no piece', p.k);
        continue;
      }
      const M = new Float32Array(p.M);
      const C = new Float32Array(p.C);
      const mk = (g) => {
        const m = new THREE.InstancedMesh(g, mat, n);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.count = 0;
        m.visible = false;
        m.receiveShadow = true;
        scene.add(m);
        return m;
      };
      const a = mk(near);
      const b = mk(far);
      a.castShadow = true;
      this.list.push({ M, C, runs: p.runs, a, b });
    }
    this.parts = null;
    this.count = this.list.reduce((s, p) => s + p.M.length / 16, 0);
  }
  /** Chooses what to draw: near shapes round the eye, plain ones beyond, nothing that is out of sight. */
  update(camera, dist, tier, shown, force) {
    if (
      !force &&
      camera.position.distanceToSquared(this.was) < (dist * 0.012) ** 2 &&
      Math.abs(camera.quaternion.dot(this.turn)) > 0.99996 &&
      this.idle++ < 20
    )
      return;
    this.idle = 0;
    this.was.copy(camera.position);
    this.turn.copy(camera.quaternion);
    const f = (this.f ||= new THREE.Frustum()).setFromProjectionMatrix(
      (this.pv ||= new THREE.Matrix4()).multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const s = (this.s ||= new THREE.Sphere());
    const reach = [15, 24, 36][tier];
    for (const c of this.cells) {
      s.center.set(c.x, 1, c.z);
      s.radius = c.r + 1.5;
      const d = s.center.distanceTo(camera.position) - c.r;
      c.how = shown(c.x, c.z) < 0.01 || !f.intersectsSphere(s) ? 0 : d < reach ? 2 : 1;
    }
    for (const { M, C, runs, a, b } of this.list) {
      let i = 0;
      let j = 0;
      for (const [c, [at, n]] of runs) {
        const how = this.cells[c].how;
        if (!how) continue;
        const m = how === 2 ? a : b;
        const k = how === 2 ? i : j;
        m.instanceMatrix.array.set(M.subarray(at * 16, (at + n) * 16), k * 16);
        m.instanceColor.array.set(C.subarray(at * 3, (at + n) * 3), k * 3);
        if (how === 2) i += n;
        else j += n;
      }
      for (const [m, n] of [
        [a, i],
        [b, j],
      ]) {
        m.count = n;
        m.visible = n > 0;
        if (n) {
          for (const q of [m.instanceMatrix, m.instanceColor]) {
            q.clearUpdateRanges();
            q.addUpdateRange(0, n * q.itemSize);
            q.needsUpdate = true;
          }
        }
      }
    }
  }
}

/** The great places: a light shape always, the full one fetched as somebody comes near. */
export function makeLandmarks(scene, places, info, far, mat) {
  const list = Object.keys(info)
    .map((id) => {
      const p = places.find((q) => q.id === id);
      if (!p) return null;
      const o = { id, p, r: info[id].r, full: null, asked: false, plain: far.get(id) && new THREE.Mesh(far.get(id), mat) };
      if (o.plain) {
        o.plain.position.set(p.x, 0, p.z);
        o.plain.receiveShadow = true;
        scene.add(o.plain);
      }
      return o;
    })
    .filter(Boolean);
  const fetchOne = async (o) => {
    o.asked = true;
    try {
      const [g] = (await loadPieces(`models/${o.id}.glb`)).values();
      o.full = new THREE.Mesh(g, mat);
      o.full.position.set(o.p.x, 0, o.p.z);
      o.full.castShadow = o.full.receiveShadow = true;
      o.full.visible = false;
      scene.add(o.full);
    } catch (e) {
      o.lost = true;
      console.warn(o.id, e);
    }
  };
  return {
    list,
    update(camera, tier, shown) {
      let busy = list.filter((o) => o.asked && !o.full && !o.lost).length;
      for (const o of list) {
        const d = Math.hypot(camera.position.x - o.p.x, camera.position.y - 1, camera.position.z - o.p.z) - o.r;
        const live = shown(o.p.x, o.p.z) > 0.01;
        const near = d < [28, 38, 50][tier];
        if (live && !o.asked && busy < 2 && d < [28, 38, 50][tier] + 24) {
          busy++;
          fetchOne(o);
        }
        if (o.full) o.full.visible = live && near;
        if (o.plain) o.plain.visible = live && !(o.full && near);
      }
    },
  };
}
export const stockMaterial = () => carved(false);
