// Your piece on the board: your own character on land, or a hooded traveler until you have made one, and a small ship at sea.
import * as THREE from '../vendor/three.js';
import { carved } from './kit.js';
import { heap } from './eggs.js';
import { heightAt, U, smooth } from './core.js';
import { makePerson } from './avatar.js';

const TURNS = 72;
const FACING = -1.1;

/** A thin ring on the ground in the color of their element, so that they can be found from far off. It lies along the land. */
function makeRing(scene) {
  const g = new THREE.BufferGeometry();
  const ix = [];
  for (let b = 0; b < 2; b++)
    for (let i = 0; i < TURNS; i++) {
      const a = b * 2 * (TURNS + 1) + i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  g.setIndex(ix);
  const at = new THREE.BufferAttribute(new Float32Array(4 * (TURNS + 1) * 3), 3);
  g.setAttribute('position', at);
  const m = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  let was = '';
  return {
    m,
    lay(x, z, s) {
      const now = `${x.toFixed(3)},${z.toFixed(3)},${s.toFixed(3)}`;
      if (now === was) return;
      was = now;
      [0.62, 0.645, 0.67, 0.68].forEach((r, k) => {
        for (let i = 0; i <= TURNS; i++) {
          const a = (i / TURNS) * Math.PI * 2;
          const px = x + Math.cos(a) * r * s;
          const pz = z + Math.sin(a) * r * s;
          at.setXYZ((k >> 1) * 2 * (TURNS + 1) + i * 2 + (k & 1), px, Math.max(heightAt(px, pz), 0.02) + 0.02 * s, pz);
        }
      });
      at.needsUpdate = true;
    },
  };
}

export function makeTraveler(scene) {
  const mat = carved(true);
  const make = (name) => {
    const m = new THREE.Mesh(
      heap((k) => k.add(name)),
      mat,
    );
    m.name = name;
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    return m;
  };
  const walker = make('traveler/walker');
  const ship = make('traveler/ship');
  const ring = makeRing(scene);
  let who = null;
  let call = 0;
  let sea = false;
  let live = null;
  let home = null;
  let yaw = 0;
  let pace = 0;
  let gait = 0;
  const pos = new THREE.Vector3();
  const was = new THREE.Vector3();
  const drop = () => {
    if (!who) return;
    scene.remove(who);
    who.dispose();
    who = null;
  };
  /** Beside the marker of the place they are in, in front of its trees and walls, turned to whoever is looking at the table. */
  const stand = () => {
    live = null;
    sea = false;
    pos.set(home.nx + (who ? 0.8 : 0.95), 0, home.nz + (who ? 0.95 : 0.1));
    if (home.id === 'dimans') pos.set(home.x + 0.8, 0, home.nz);
    pos.y = Math.max(heightAt(pos.x, pos.z), 0.05);
    yaw = who ? FACING : 0;
  };
  return {
    /** Put a character on the table, or none to send the hooded traveler again. */
    async wear(c) {
      const mine = ++call;
      if (!c) return drop();
      const next = await makePerson(c);
      if (mine !== call) return next.dispose();
      drop();
      who = next;
      who.visible = false;
      ring.m.material.color.set(who.glow);
      scene.add(who);
      if (!live && home) stand();
      who.rotation.y = yaw;
    },
    get who() {
      return who;
    },
    at(p) {
      home = p;
      stand();
    },
    move(p, q, onSea) {
      sea = onSea;
      pos.set(p.x, sea ? 0 : Math.max(heightAt(p.x, p.z), 0.05), p.z);
      if (q.distanceToSquared(p) > 1e-6) yaw = Math.atan2(-(q.z - p.z), q.x - p.x);
      live = 1;
    },
    step(dt, dist, shown, light) {
      const there = smooth(0.1, 0.6, shown(pos.x, pos.z));
      const s = Math.max(0.62, dist * 0.0135) * there;
      const on = s > 0.02;
      walker.visible = !who && !sea && on;
      ship.visible = sea && on;
      ring.m.visible = false;
      const m = sea ? ship : who || walker;
      m.position.copy(pos);
      m.rotation.y += Math.atan2(Math.sin(yaw - m.rotation.y), Math.cos(yaw - m.rotation.y)) * Math.min(1, dt * 7);
      if (m !== who) {
        m.scale.setScalar(Math.max(s, 0.001));
        if (live) m.position.y += Math.abs(Math.sin(U.uTime.value * 7)) * 0.06 * s;
      }
      const went = Math.hypot(pos.x - was.x, pos.z - was.z);
      was.copy(pos);
      if (!who) return;
      who.visible = !sea && on;
      if (!who.visible) return;
      const k = Math.max(0.5, dist * 0.034) * there;
      who.scale.setScalar(k * who.size);
      pace += ((live && went > 1e-4 ? 1 : 0) - pace) * Math.min(1, dt * 6);
      gait = (gait + Math.min(went / Math.max(1.6 * k, 0.01), dt * 1.7)) % 1000;
      who.own.uMove.value = pace;
      who.own.uGait.value = gait;
      who.weight(light || dist > 8);
      who.step(U.uTime.value, smooth(13, 8.5, dist)); // the element stirs only when you lean in
      ring.m.visible = true;
      ring.m.material.opacity = 0.9 * there;
      ring.lay(pos.x, pos.z, k);
    },
  };
}
