// Forests, planted from the trees painted on the original map.
// Near the eye each tree is built from painted boughs; farther off, from simple masses of the same colour.
import * as THREE from '../vendor/three.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { WORLD, patch, heightAt, sample, rng, clamp, smooth, leaves, weather } from './core.js';

function shade(g, lo, hi, a, b) {
  g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); g.deleteAttribute('uv'); const p = g.attributes.position, c = new Float32Array(p.count * 3), A = new THREE.Color(lo), B = new THREE.Color(hi);
  for (let i = 0; i < p.count; i++) { const t = clamp((p.getY(i) - a) / (b - a), 0, 1); c[i * 3] = A.r + (B.r - A.r) * t; c[i * 3 + 1] = A.g + (B.g - A.g) * t; c[i * 3 + 2] = A.b + (B.b - A.b) * t; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
function rough(g, k, seed) { const r = rng(seed), p = g.attributes.position, seen = new Map(); for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(key)) seen.set(key, [1 + (r() - .5) * k, (r() - .5) * k * .3, 1 + (r() - .5) * k]); const s = seen.get(key); p.setXYZ(i, p.getX(i) * s[0], p.getY(i) + s[1], p.getZ(i) * s[2]); } return g; }
const trunk = (h, r = .035) => shade(new THREE.CylinderGeometry(r * .7, r, h, 5, 1, true).translate(0, h / 2, 0), '#1a130d', '#3a2d20', 0, h);
const round = (g, y) => { const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < n.count; i++) { v.set(p.getX(i), p.getY(i) - y, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; };
const FAR = {
  pine: () => lift(mergeGeometries([[.27, .46, .34], [.19, .62, .66]].map(([r, h, y], i) => shade(rough(new THREE.ConeGeometry(r, h, 6 - i, 1, true), .4, i + 3).translate(0, y, 0), '#7c7c7c', '#ffffff', y - h * .5, y + h * .4))), .4),
  leaf: () => mergeGeometries([trunk(.3), round(shade(rough(new THREE.IcosahedronGeometry(.30, 0), .34, 9).scale(1.05, .86, 1).translate(.02, .46, 0), '#7a7a7a', '#ffffff', .25, .72), .44)]),
};
// A forest seen from the clouds: one small peak for every few trees
const lift = (g, k) => { const n = g.attributes.normal, v = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i).lerp(up, k).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; };
const SPECK = { pine: () => lift(shade(new THREE.ConeGeometry(.36, .95, 4, 1, true).translate(0, .42, 0), '#9a9a9a', '#ffffff', 0, .9), .6), leaf: () => lift(shade(new THREE.ConeGeometry(.42, .62, 4, 1, true).translate(0, .36, 0), '#9a9a9a', '#ffffff', .1, .7), .6) };

/** Collects painted cards into one mesh. */
function cards() {
  const P = [], N = [], C = [], T = [], v = new THREE.Vector3();
  const quad = (pts, cell, nor, shadeOf, bend) => { const u0 = cell / 4 + .004, u1 = (cell + 1) / 4 - .004, uv = [[u0, .995], [u1, .995], [u1, .005], [u0, .005]]; for (const i of [0, 1, 2, 0, 2, 3]) { v.fromArray(pts[i]); P.push(...pts[i]); T.push(...uv[i]); const n = nor(v); N.push(n.x, n.y, n.z); const s = shadeOf(v, i); C.push(s, s, s); } void bend; };
  return { quad, stem(h, r, c = .2, lean = 0) { const n = 6; for (let i = 0; i < n; i++) { const a = i / n * 6.283, b = (i + 1) / n * 6.283, q = [[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], [Math.cos(b) * r * .5 + lean, h, Math.sin(b) * r * .5], [Math.cos(a) * r * .5 + lean, h, Math.sin(a) * r * .5]]; for (const k of [0, 2, 1, 0, 3, 2]) { P.push(...q[k]); T.push(.6255, .1); N.push(Math.cos(a), .2, Math.sin(a)); C.push(c * 1.1, c * .85, c * .62); } } },
    done() { const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', T, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return g; } };
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const NEAR = {
  pine() { const k = cards(), r = rng(3); k.stem(.40, .034); for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * .075, e = Math.sin(a) * .075; k.quad([[-c, .80, -e], [c, .80, e], [c, 1.03, e], [-c, 1.03, -e]], 0, () => V(0, 1, .3).normalize(), (p, q) => q > 1 ? 1.15 : .8); } for (let l = 0; l < 9; l++) { const t = l / 8, y = .17 + t * .74, R = .37 * Math.pow(1 - t, .85) + .07, n = l < 6 ? 6 : 4; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + l * 1.1 + (r() - .5) * .4, L = R * (.85 + r() * .3), w = L * .44, c = Math.cos(a), s = Math.sin(a), d = L * (.30 - t * .25), up = .05; k.quad([[-s * -w * .5, y + up - .02, c * -w * .5].map((q, j) => j === 0 ? s * w : j === 2 ? -c * w : q), [-s * w, y + up - .02, c * w], [c * L - s * w, y - d, s * L + c * w], [c * L + s * w, y - d, s * L - c * w]], 0, (p) => V(p.x * 1.6, .55 + t * .3, p.z * 1.6).normalize(), (p, q) => (q > 1 ? 1.02 : .34) * (.62 + t * .5)); } } return k.done(); },
  leaf() { const k = cards(), r = rng(8); k.stem(.42, .04, .24); for (const [x, y, z, S, n] of [[0, .56, 0, .25, 11], [.17, .45, .07, .19, 8], [-.14, .47, -.12, .19, 8], [.02, .42, -.19, .16, 6], [-.08, .43, .18, .16, 6]]) for (let i = 0; i < n; i++) { const e = new THREE.Euler(r() * 6.283, r() * 6.283, r() * 6.283), q = new THREE.Quaternion().setFromEuler(e), a = r() * 6.283, b = Math.acos(r() * 1.7 - .85), d = S * .62, c = V(x + Math.sin(b) * Math.cos(a) * d, y + Math.cos(b) * d * .85, z + Math.sin(b) * Math.sin(a) * d), s = S * .62; k.quad([[-s, -s], [s, -s], [s, s], [-s, s]].map(([m, o]) => V(m, o, 0).applyQuaternion(q).add(c).toArray()), 1, (p) => V(p.x, (p.y - .40) * 1.25 + .1, p.z).normalize(), (p) => .40 + .72 * clamp((p.y - .25) / .5, 0, 1)); } return k.done(); },
  palm() { const k = cards(), r = rng(4); k.stem(.66, .032, .3, .05); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + r() * .3, c = Math.cos(a), s = Math.sin(a), w = .10, L = .36 + r() * .08, lift = i % 2 ? .13 : .02, at = (t) => [.05 + c * L * t, .65 + lift * Math.sin(t * 2.2) - t * t * .26, s * L * t]; const A = at(0), B = at(1); k.quad([[A[0] + s * w, A[1], A[2] - c * w], [A[0] - s * w, A[1], A[2] + c * w], [B[0] - s * w, B[1], B[2] + c * w], [B[0] + s * w, B[1], B[2] - c * w]], 2, (p) => V(p.x, .9, p.z).normalize(), (p, q) => q > 1 ? 1 : .55); } return k.done(); },
  reed() { const k = cards(); for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * .15, s = Math.sin(a) * .15; k.quad([[-c, -.01, -s], [c, -.01, s], [c, .34, s], [-c, .34, -s]], 3, () => V(0, 1, 0), (p, q) => q > 1 ? 1 : .4); } return k.done(); },
  tuft() { const k = cards(); for (let i = 0; i < 2; i++) { const a = i * 1.57 + .4, c = Math.cos(a) * .11, s = Math.sin(a) * .11; k.quad([[-c, -.01, -s], [c, -.01, s], [c, .13, s], [-c, .13, -s]], 3, () => V(0, 1, 0), (p, q) => q > 1 ? .95 : .5); } return k.done(); },
  flower() { const k = cards(); for (let i = 0; i < 3; i++) { const a = i * 1.047, c = Math.cos(a) * .10, s = Math.sin(a) * .10; k.quad([[-c, -.01, -s], [c, -.01, s], [c, .17, s], [-c, .17, -s]], 3, () => V(0, 1, 0), (p, q) => q > 1 ? 1.15 : .32); } return k.done(); },
  bush() { const k = cards(), r = rng(6); for (let i = 0; i < 9; i++) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), a = i * 2.4, c = V(Math.cos(a) * .08, .08 + r() * .05, Math.sin(a) * .08), s = .10; k.quad([[-s, -s], [s, -s], [s, s], [-s, s]].map(([m, o]) => V(m, o, 0).applyQuaternion(q).add(c).toArray()), 1, (p) => V(p.x, p.y + .05, p.z).normalize(), (p) => .4 + 3 * clamp(p.y, 0, .2)); } return k.done(); },
  bare: () => { const k = cards(); k.stem(.76, .042, .2, .04); const g = mergeGeometries([[.5, .3, .9], [.42, 2.4, -.8], [.58, 4.4, .7], [.64, 1.4, -.5]].map(([y, r, t]) => { const c = shade(new THREE.CylinderGeometry(.005, .02, .38, 4, 1, true).translate(0, .19, 0).rotateZ(t).rotateY(r).translate(.02, y, 0), '#241d18', '#4a4038', y, y + .3); c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2).map((_, i) => i % 2 ? .1 : .6255), 2)); return c; })); return mergeGeometries([k.done(), g]); },
};
const stone = () => shade(rough(new THREE.IcosahedronGeometry(.16, 1), .55, 5).scale(1, .72, 1).translate(0, .05, 0), '#6a6a6a', '#ffffff', 0, .16);

const GROW = /* glsl */`
    vec3 transformed=position; vec2 at=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz; float rv=reveal(at); float k=smoothstep(.45,.95,rv); for(int i=0;i<6;i++) k*=smoothstep(uPart[i].z*.5,uPart[i].z,distance(at,uPart[i].xy));
    k=k*(1.+.25*sin(k*3.1416)); transformed*=k; float sway=position.y*position.y*.045; transformed.x+=sin(uTime*1.3+at.x*.7+at.y*.4+position.z*3.)*sway; transformed.z+=cos(uTime*1.1+at.y*.8+position.x*3.)*sway*.7; if(k<.01) transformed=vec3(0.,-50.,0.);`;
function material(kind) {
  const painted = kind === 'card', m = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...(painted ? { map: leaves, alphaTest: .42, alphaToCoverage: true } : {}) }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying float vUp; varying vec3 vO;').replace('#include <begin_vertex>', `${GROW} vP=at; vUp=position.y; vO=(instanceMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP; varying float vUp; varying vec3 vO;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      ${kind === 'stone' ? 'vec3 rt=tile(vec2(vO.x+vO.z,vO.y*1.4)*1.1,1.); diffuseColor.rgb*=.35+1.25*rt.r;' : 'vec4 q=texture2D(tNoise,vO.xz*.9); diffuseColor.rgb*=.84+.32*q.a;'}
      vec4 mk=texture2D(tMask,vP/WS); float sn=smoothstep(.35,.8,mk.g+vUp*.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.535,.575)*(.5+vUp*.6)*(.50+.75*smoothstep(.02,.22,dot(diffuseColor.rgb,vec3(.33)))),sn*smoothstep(.22,.6,vUp)*${painted ? '.62' : '.72'});`)
      .replace('#include <aomap_fragment>', 'float bk=mix(.45,1.,texture2D(tLight,vP/WS).r)*cloudShade(vP); reflectedLight.directDiffuse*=bk;');
    if (painted) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;');
  });
  return m;
}
/** Shadows of painted leaves have to be cut out like the leaves. */
function shadow() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaves, alphaTest: .42, side: THREE.DoubleSide }); return patch(m, (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', GROW); }); }

const C = (l) => l.map((c) => weather(new THREE.Color(c), .8));
const PAL = { pine: C(['#34452b', '#3d4f2e', '#2e4027', '#465631', '#4d5a33']), cold: C(['#34463b', '#3d4f42', '#2f4138']), leaf: C(['#4c5c30', '#596634', '#42552d', '#646c38']), gold: C(['#7d6231', '#84552e', '#696534', '#8d7438', '#754430']),
  dark: C(['#2a3029', '#2f2e33', '#262d26', '#34323a']), blossom: C(['#a98a8c', '#b3989a', '#5a6638', '#4d5c33', '#9c7a80']), palm: C(['#526a35', '#5d7339', '#485f32']), savanna: C(['#6f6b36', '#636633', '#7a7040']), reed: C(['#6e7142', '#7c784a', '#5c653b']), stone: C(['#6a655d', '#59544e', '#77716a']), orchard: C(['#56662f', '#5f6c34', '#4c5c2c']), lavender: C(['#7a5f9c', '#8a6ca6', '#6a548c', '#94789c', '#6f7a50']), grass: C(['#5d6638', '#6b6b3f', '#536034', '#75704a']) };

export function plantForests(scene, clearings, roads, orchards = []) {
  const track = new Set(), cell = (x, z) => (x * 2.2 | 0) * 1000 + (z * 2.2 | 0);
  for (const { p, sea } of roads) if (!sea) for (let i = 2; i < p.length; i += 2) for (let t = 0; t < 1; t += .1) { const x = p[i - 2] + (p[i] - p[i - 2]) * t, z = p[i - 1] + (p[i + 1] - p[i - 1]) * t; for (const a of [-.16, .16]) for (const b of [-.16, .16]) track.add(cell(x + a, z + b)); }
  const r = rng(2026), CELL = 24, bins = new Map(), o = new THREE.Object3D(), near = Object.fromEntries(Object.entries(NEAR).map(([k, f]) => [k, f()])), far = { pine: FAR.pine(), leaf: FAR.leaf() }, rockGeo = stone(), leafy = material('card'), plain = material('plain'), rocky = material('stone'), cut = shadow();
  const clear = (x, z) => clearings.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r) || sample('ground', 0, x, z) > .40;
  const put = (kind, pal, x, z, s, tall = 1, low = .06) => {
    const y = heightAt(x, z); if (y < low || track.has(cell(x, z)) || clear(x, z) || (kind !== 'stone' && kind !== 'bush' && Math.hypot(x - 75.9, z - 61.5) < 1.7)) return;
    const key = `${kind}|${x / CELL | 0}|${z / CELL | 0}`; if (!bins.has(key)) bins.set(key, []); const g = .82 + r() * .42, c = PAL[pal][r() * PAL[pal].length | 0].clone().multiplyScalar(kind === 'stone' ? g : g * 1.42); bins.get(key).push([x, y - .025, z, s, s * tall, r() * 6.28, c]);
  };
  const close = (x, z, a, b, R) => Math.hypot(x - a, z - b) < R;
  for (let i = 0; i < 235000; i++) {
    const x = r() * WORLD.w, z = r() * WORLD.d, f = sample('light', 2, x, z), farm = sample('ground', 1, x, z); if (f < .08 || r() > f * .95 || r() < farm * 1.3) continue;
    const dark = z > 126 && x > 55 && x < 112, high = x > 122 && x < 172 && z > 72 && z < 122, empire = x > 283 && z > 38, south = x > 183 && z > 128, cold = z < 52, s = .58 + r() * .55;
    if (south) r() < .5 ? put('palm', 'palm', x, z, s * 1.05) : put('leaf', 'savanna', x, z, s * .9, .85);
    else if (dark) r() < .2 ? put('bare', 'dark', x, z, s * 1.15) : put('leaf', 'dark', x, z, s * 1.15, 1.15);
    else if (high) put('leaf', r() < .62 ? 'gold' : 'leaf', x, z, s * 1.12);
    else if (empire) r() < .15 ? put('pine', 'pine', x, z, s) : put('leaf', (close(x, z, 317, 102, 24) ? r() < .55 : r() < .12) ? 'blossom' : 'leaf', x, z, s);
    else if (close(x, z, 95, 72, 11)) r() < .5 ? put('reed', 'reed', x, z, s * 1.2) : put('leaf', 'leaf', x, z, s);
    else if (z > 70 && x > 180) put('leaf', 'savanna', x, z, s * .85, .85);
    else r() < (cold ? .06 : .16) ? put('leaf', 'leaf', x, z, s) : put('pine', cold ? 'cold' : 'pine', x, z, s * 1.12, .95 + r() * .4);
  }
  // Loose scatter: hedgerow trees, bushes, reeds by still water, boulders under the peaks and along wild shores
  for (let i = 0; i < 90000; i++) {
    const x = r() * WORLD.w, z = r() * WORLD.d, h = heightAt(x, z); if (h < .02) { if (h > -.5 && h < -.05 && sample('coast', 2, x, z) > .55 && r() < .5) { const s = .5 + r() * 1.5; put('stone', 'stone', x, z, s, .8 + r() * .8, -.6); } continue; }
    const glass = sample('mask', 2, x, z), rough_ = sample('coast', 2, x, z), marsh = sample('coast', 1, x, z), g = sample('macro', 1, x, z) - sample('macro', 0, x, z);
    if (marsh > .25 && h < .5) { put('reed', 'reed', x, z, .7 + r() * .7, 1, .015); continue; }
    if (h < .4 && rough_ > .6) { if (r() < .55) put('stone', 'stone', x, z, .35 + r() * 1.1, .7 + r() * .6, .01); }
    else if (h > 1.5) { if (r() < .42) put('stone', 'stone', x, z, .35 + r() * 1.05); }
    else if (glass > .15) { if (r() < .08) put('stone', 'stone', x, z, .4 + r() * .8); }
    else if (h < .14) { if (r() < .08) put('reed', 'reed', x, z, .5 + r() * .4); }
    else if (g > .06 && r() < .22) put(z > 128 && x > 183 ? 'palm' : z < 60 ? 'pine' : 'leaf', z > 128 && x > 183 ? 'palm' : z < 60 ? 'cold' : 'leaf', x, z, .5 + r() * .35);
    else if (r() < .35) put('bush', z > 100 && x > 183 ? 'savanna' : 'leaf', x, z, .6 + r() * .7);
    else if (r() < .05) put('stone', 'stone', x, z, .3 + r() * .6);
  }
  for (let i = 0; i < 150000; i++) { const x = r() * WORLD.w, z = r() * WORLD.d, h = heightAt(x, z); if (h < .14 || h > 2.4 || sample('mask', 1, x, z) > .4 || sample('mask', 2, x, z) > .15) continue; put('tuft', 'grass', x, z, .5 + r() * .7); }
  // Lavender: planted in rows where the moor is worked, wild in drifts where it is not (the same plots are drawn on the ground in land.js)
  for (let i = 0; i < 110000; i++) { const x = 104 + r() * 27, z = 131 + r() * 24, m = sample('ground', 2, x, z); if (m < .22) continue; const dw = Math.sin(x * .85 + Math.sin(z * .62) * 1.5) * Math.sin(z * .95 + Math.sin(x * .55) * 1.7), u = (x + Math.sin(z * .9) * .35) * .4, v = (z + Math.sin(x * .8) * .35) * .4, a = ((Math.floor(u) * 3 + Math.floor(v) * 7) % 5) * .628, edge = Math.max(Math.abs(u - Math.floor(u) - .5), Math.abs(v - Math.floor(v) - .5)); if (dw < -.17) { if (edge < .45 && Math.sin((x * Math.cos(a) + z * Math.sin(a)) * 20) > .62 && r() < .9) put('flower', 'lavender', x, z, .52 + r() * .2, .85); } else if (r() < m * (dw > .1 ? .5 : .05)) put('flower', 'lavender', x, z, .5 + r() * .7); }
  for (const [x, z] of orchards) if (heightAt(x, z) > .1) put('leaf', r() < .2 ? 'blossom' : 'orchard', x, z, .42 + r() * .08, .9);
  const sets = [], wide = new Map(); let n = 0;
  for (const [key, list] of bins) {
    const kind = key.split('|')[0], make = (g, m) => new THREE.InstancedMesh(g, m, list.length), a = kind === 'stone' ? make(rockGeo, rocky) : make(near[kind], leafy); if (kind !== 'stone') a.customDepthMaterial = cut;
    list.forEach(([x, y, z, s, t, q, c], i) => { o.position.set(x, y, z); o.scale.set(s, t, s); o.rotation.set((r() - .5) * .08, q, (r() - .5) * .08); o.updateMatrix(); a.setMatrixAt(i, o.matrix); a.setColorAt(i, c); });
    a.computeBoundingSphere(); a.boundingSphere.radius += 1; a.receiveShadow = true; scene.add(a); let b = null; if (far[kind]) { b = make(far[kind], plain); b.instanceMatrix = a.instanceMatrix; b.instanceColor = a.instanceColor; b.boundingSphere = a.boundingSphere; b.receiveShadow = true; scene.add(b); }
    sets.push({ a, b, kind, full: list.length, c: a.boundingSphere.center }); const sk = { pine: 'pine', leaf: 'leaf', palm: 'leaf', bare: 'pine' }[kind]; if (sk) { const [, cx, cz] = key.split('|'), q = `${sk}|${cx / 4 | 0}|${cz / 4 | 0}`; if (!wide.has(q)) wide.set(q, []); wide.get(q).push(...list.filter((_, i) => i % 3 === 0)); } if (kind !== 'tuft') n += list.length;
  }
  const specks = []; for (const [key, list] of wide) { const sp = SPECK[key.split('|')[0]], m = new THREE.InstancedMesh(specks[key.split('|')[0]] ||= sp(), plain, list.length); list.forEach(([x, y, z, s, t, q, c], i) => { o.position.set(x, y, z); o.scale.set(s * 1.5, t * 1.12, s * 1.5); o.rotation.set(0, q, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); }); m.computeBoundingSphere(); m.boundingSphere.radius += 1; scene.add(m); specks.push(m); }
  const small = { tuft: 24, flower: 62, bush: 48, reed: 60 };
  return { count: n, update(camera, dist, quality, tier = 2) {
    const high = dist > [70, 95, 125][tier]; for (const m of specks) m.visible = high;
    for (const { a, b, kind, full, c } of sets) { const d = c.distanceTo(camera.position), fine = d < [14, 24, 36][tier] + 12 * quality; if (small[kind]) { a.visible = !high && d < small[kind] * quality * (.5 + tier * .25) + 6; a.count = Math.ceil(full * (kind === 'tuft' ? [.3, .7, 1][tier] : 1)); a.castShadow = false; continue; }
      a.visible = !high && (!b || fine) && (b || d < 150); if (b) b.visible = !high && !fine; const m = b && !fine ? b : a; m.count = Math.ceil(full * clamp((1.1 - smooth(50, 150, d) * .6) * (.6 + .4 * quality), .3, 1)); m.castShadow = tier > 0 && dist < 60 && d < dist + 20; } } };
}
