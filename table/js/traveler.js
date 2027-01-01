// Your piece on the board: a hooded traveler on land, a small ship at sea.
import * as THREE from '../vendor/three.js';
import { carved } from './kit.js';
import { heap } from './eggs.js';
import { heightAt, U, smooth } from './core.js';

export function makeTraveler(scene) {
  const mat = carved(true);
  const make = (name) => {
    const m = new THREE.Mesh(
      heap((k) => k.add(name)),
      mat,
    );
    m.name = name;
    m.castShadow = true;
    scene.add(m);
    return m;
  };
  const walker = make('traveler/walker');
  const ship = make('traveler/ship');
  let sea = false;
  let live = null;
  let yaw = 0;
  const pos = new THREE.Vector3();
  const set = (m, on, s) => {
    m.visible = on;
    m.scale.setScalar(s);
  };
  return {
    at(p) {
      live = null;
      sea = false;
      pos.set(p.nx + 0.95, 0, p.nz + 0.1);
      if (p.id === 'dimans') pos.set(p.x + 0.8, 0, p.nz);
      pos.y = Math.max(heightAt(pos.x, pos.z), 0.05);
      yaw = 0;
    },
    move(p, q, onSea) {
      sea = onSea;
      pos.set(p.x, sea ? 0 : Math.max(heightAt(p.x, p.z), 0.05), p.z);
      if (q.distanceToSquared(p) > 1e-6) yaw = Math.atan2(-(q.z - p.z), q.x - p.x);
      live = 1;
    },
    step(dt, dist, shown) {
      const s = Math.max(0.62, dist * 0.0135) * smooth(0.1, 0.6, shown(pos.x, pos.z));
      set(walker, !sea && s > 0.02, s);
      set(ship, sea && s > 0.02, s);
      const m = sea ? ship : walker;
      m.position.copy(pos);
      if (live) m.position.y += Math.abs(Math.sin(U.uTime.value * 7)) * 0.06 * s;
      m.rotation.y += Math.atan2(Math.sin(yaw - m.rotation.y), Math.cos(yaw - m.rotation.y)) * Math.min(1, dt * 7);
    },
  };
}
