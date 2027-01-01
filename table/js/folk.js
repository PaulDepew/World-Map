// The people who live here: a few of them about, outside every town, of the kind you would expect to meet there.
import * as THREE from '../vendor/three.js';
import { heightAt, rng, smooth, sample } from './core.js';
import { sculpt } from './sculpt.js';

const BY_REGION = {
  'scarlet-fields': ['caledoni0', 'caledoni1', 'bannerman1', 'frontier1'],
  highwood: ['caledoni0', 'caledoni1', 'vanwa0'],
  ashpeaks: ['rockeater', 'frontier0', 'caledoni1'],
  redhill: ['rockeater', 'rockeater', 'frontier0'],
  stormheath: ['caledoni0', 'vanwa0', 'frontier1'],
  aerie: ['aerieman0', 'aerieman1', 'dova1', 'aerieman0'],
  darkwood: ['shadowtouched', 'frontier0', 'frontier1'],
  breakwaters: ['saltlick1', 'caledoni1', 'merenese1', 'bannerman2'],
  'far-coast': ['saltlick0', 'frontier0', 'gill', 'frontier1'],
  grassbelly: ['bannerman1', 'bannerman2', 'bannerman0', 'bannerman1'],
  rivermire: ['riverkin0', 'riverkin1', 'bannerman2', 'riverkin0'],
  highfast: ['frontier0', 'frontier1', 'riverkin1', 'vanwa1'],
  wildmoors: ['hirdman0', 'hirdman1', 'vanwa0', 'hirdman1'],
  'starfall-mountains': ['hirdman0', 'hirdman1', 'vanwa1'],
  'shattered-isles': ['saltlick0', 'saltlick1', 'gill'],
  epros: ['eprosi0', 'eprosi1', 'sunwalker1', 'dova1', 'merenese1', 'velkin'],
  mossbacks: ['eprosi1', 'frontier0', 'vanwa1'],
  sunveil: ['eprosi0', 'sunwalker0', 'eprosi1'],
  pillars: ['sunwalker0', 'frontier0', 'vanwa0'],
  'sea-of-glass': ['sunwalker0', 'sunwalker1', 'sunwalker0'],
  'ikhaya-lomoya': ['abantu2', 'shadowtouched', 'sunwalker1'],
  pridelands: ['abantu0', 'abantu1', 'abantu2', 'abantu0'],
  'costa-brava': ['abantu2', 'saltlick0', 'merenese1'],
  'empire-of-dawn': ['dawn0', 'dawn1', 'abantu3', 'dawn1'],
  'dragon-wall': ['dawn1', 'abantu3', 'dawn1'],
  'lost-coast': ['hirdman0', 'shadowtouched', 'elenel', 'frontier0'],
};
const BY_PLACE = {
  hope: ['velkin', 'riverkin0', 'vanwa1', 'bannerman2', 'dova0', 'frontier0'],
  fleabite: ['ragtail0', 'ragtail1', 'ragtail2', 'velkin'],
  meren: ['merenese0', 'merenese1', 'eprosi0', 'gill', 'merenese0'],
  salarez: ['merenese0', 'merenese1', 'saltlick1'],
  wakesport: ['merenese0', 'merenese1', 'gill'],
  'saltcross-junction': ['merenese1', 'saltlick1', 'gill'],
  'san-sorellia': ['merenese1', 'bannerman2', 'caledoni1', 'saltlick1', 'elenel'],
  caervaryn: ['caledoni0', 'caledoni1', 'bannerman0', 'vanwa1', 'caledoni0', 'rockeater', 'frontier1'],
  cicero: ['eprosi0', 'dancer', 'eprosi1', 'abantu2', 'dova0', 'sunwalker1', 'merenese1', 'velkin', 'whistler2'],
  'palace-of-dawn': ['abantu3', 'dawn0', 'dawn1', 'abantu3', 'dawn0', 'dawn1'],
  dimans: ['aerieman0', 'aerieman1', 'dova1', 'elenel', 'exion'],
};
const EMPTY = new Set(['tarhriel', 'ebongarde']);

export function makeFolk(scene, places, blocked) {
  const groups = places
    .filter((p) => !EMPTY.has(p.id))
    .map((p, n) => {
      const r = rng(n * 97 + 5);
      const ok = (x, z) => {
        const h = heightAt(x, z);
        return (
          h > 0.13 &&
          h < 9 &&
          Math.abs(heightAt(x + 0.25, z) - h) < 0.14 &&
          Math.abs(heightAt(x, z + 0.25) - h) < 0.14 &&
          !blocked(p.id, x, z, 0.12) &&
          sample('light', 2, x, z) < 0.22
        );
      };
      const inner = p.r * 0.55;
      const outer = p.r + 1.5;
      const spot = () => {
        for (let i = 0; i < 70; i++) {
          const a = r() * 6.283;
          const d = inner + Math.sqrt(r()) * (outer - inner);
          const x = p.x + Math.cos(a) * d;
          const z = p.z + Math.sin(a) * d;
          if (ok(x, z)) return [x, z];
        }
        return null;
      };
      const g = new THREE.Group();
      const list = [];
      for (const name of BY_PLACE[p.id] || BY_REGION[p.reg] || []) {
        const s = spot();
        if (!s) continue;
        const m = sculpt(name, { scale: 0.56 });
        g.add(m);
        list.push({ m, x: s[0], z: s[1], to: null, wait: r() * 6, yaw: r() * 6.28, v: 0.13 + r() * 0.07 });
      }
      g.visible = false;
      scene.add(g);
      return { p, g, list, ok, r };
    });
  return {
    groups,
    update(dt, camera, shown, dist) {
      for (const { p, g, list, ok, r } of groups) {
        const c = Math.hypot(camera.position.x - p.x, camera.position.y, camera.position.z - p.z);
        const s = smooth(36 + p.r * 2, 28 + p.r * 2, c) * smooth(0.4, 0.8, shown(p.x, p.z));
        g.visible = s > 0.02 && dist < 46;
        if (!g.visible) continue;
        for (const f of list) {
          if (f.to) {
            const dx = f.to[0] - f.x;
            const dz = f.to[1] - f.z;
            const d = Math.hypot(dx, dz);
            const want = Math.atan2(-dz, dx);
            f.yaw += Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)) * Math.min(1, dt * 5);
            const nx = f.x + Math.cos(f.yaw) * f.v * dt;
            const nz = f.z - Math.sin(f.yaw) * f.v * dt;
            if (d < 0.06 || !ok(nx, nz)) {
              f.to = null;
              f.wait = 2 + r() * 9;
            } else {
              f.x = nx;
              f.z = nz;
            }
          } else if ((f.wait -= dt) < 0) {
            const a = r() * 6.283;
            const d = 0.5 + r() * 1.3;
            const x = f.x + Math.cos(a) * d;
            const z = f.z + Math.sin(a) * d;
            const m = Math.hypot(x - p.x, z - p.z);
            if (m < p.r + 1.8 && ok(x, z)) f.to = [x, z];
            else f.wait = 0.4;
          }
          const { m } = f;
          m.position.set(f.x, heightAt(f.x, f.z), f.z);
          m.rotation.y = f.yaw;
          m.scale.setScalar(Math.max(0.001, 0.56 * s));
        }
      }
    },
  };
}
