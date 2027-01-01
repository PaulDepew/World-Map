// A box of parts for carving miniatures. Everything a Kit makes ends up as one textured mesh.
import * as THREE from '../vendor/three.js';
import { patch, rng, heightAt, weather } from './core.js';

/** Layers of the material sheet. */
export const M = { turf: 0, rock: 1, sand: 2, litter: 3, stone: 4, tile: 5, plaster: 6, thatch: 7, cobble: 8, wood: 9 };
const part = (g, round = false) => { g = g.index ? g.toNonIndexed() : g; if (!round) g.computeVertexNormals(); return { p: g.attributes.position.array, n: g.attributes.normal.array, round }; };
const raw = (a, round) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); return part(g, false, round); };
const prism = () => { const v = [[-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [0, 1, -.5], [0, 1, .5]], f = [[3, 5, 0], [0, 5, 4], [1, 4, 2], [2, 4, 5], [0, 4, 1], [2, 5, 3]]; return raw(f.flatMap((t) => t.flatMap((i) => v[i]))); };
// A sweeping eastern roof: corners lifted, sides hollowed.
function sweep() {
  const ring = (r, y, lift) => Array.from({ length: 24 }, (_, i) => { const s = i / 6 | 0, t = (i % 6) / 6, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]], a = c[s], b = c[(s + 1) % 4], q = Math.pow(Math.abs(t - .5) * 2, 3); return [(a[0] + (b[0] - a[0]) * t) * r * .5 * (1 + q * .08), y + q * lift, (a[1] + (b[1] - a[1]) * t) * r * .5 * (1 + q * .08)]; });
  const R = [ring(.96, -.05, .24), ring(1, 0, .26), ring(.76, .17, .08), ring(.52, .44, .01), ring(.3, .8, 0), ring(.2, 1, 0)], o = [];
  for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < 24; i++) { const j = (i + 1) % 24, a = R[k][i], b = R[k][j], c = R[k + 1][i], d = R[k + 1][j]; o.push(...a, ...c, ...b, ...b, ...c, ...d); }
  for (let i = 0; i < 24; i++) o.push(...R[5][i], 0, 1, 0, ...R[5][(i + 1) % 24]);
  return raw(o);
}
const cyl = (n, t = 1) => part(new THREE.CylinderGeometry(.5 * t, .5, 1, n).translate(0, .5, 0), true), lathe = (l, n) => part(new THREE.LatheGeometry(l.map(([x, y]) => new THREE.Vector2(x, y)), n), true);
const lump = (d, k) => { const g = new THREE.IcosahedronGeometry(.5, d), p = g.attributes.position, r = rng(5), seen = new Map(); for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(q)) seen.set(q, 1 + (r() - .5) * k); const s = seen.get(q); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } return part(g); };
const G = { box: part(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0)), pane: part(new THREE.PlaneGeometry(1, 1).translate(0, .5, 0)), prism: prism(), sweep: sweep(), cyl6: cyl(7), cyl: cyl(14), drum: cyl(28), taper: cyl(12, .72), cone4: part(new THREE.ConeGeometry(.7071, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0)), cone: part(new THREE.ConeGeometry(.5, 1, 14, 3).translate(0, .5, 0), true),
  dome: part(new THREE.SphereGeometry(.5, 24, 9, 0, 6.2832, 0, Math.PI / 2), true), ball: part(new THREE.IcosahedronGeometry(.5, 2), true), lump: lump(1, .5), gem: part(new THREE.OctahedronGeometry(.5)), ring: part(new THREE.TorusGeometry(.5, .035, 6, 32).rotateX(Math.PI / 2), true), bulb: lathe([[0, 1.15], [.04, .98], [.14, .84], [.32, .68], [.46, .48], [.5, .3], [.46, .12], [.4, 0]], 18),
  sail: part(new THREE.SphereGeometry(.5, 8, 6, .6, 1.94, .75, 1.65).translate(0, 0, -.2), true), hull: (() => { const s = [[-.5, .3, .42], [-.42, .5, .2], [-.2, .56, .04], [.12, .55, 0], [.36, .34, .12], [.52, .02, .34]], o = []; for (let i = 0; i < 5; i++) for (const k of [-1, 1]) { const [x, w, y] = s[i], [X, W, Y] = s[i + 1], a = [x, 1 + y * .5, w * k], b = [X, 1 + Y * .5, W * k], c = [x, 0, w * k * .4], d = [X, Y * .5, W * k * .3]; o.push(...(k > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]).flat(), ...(k > 0 ? [a, b, [x, .9 + y * .3, 0], b, [X, .9 + Y * .3, 0], [x, .9 + y * .3, 0]] : [b, a, [x, .9 + y * .3, 0], b, [x, .9 + y * .3, 0], [X, .9 + Y * .3, 0]]).flat()); } return raw(o); })() };
const SKIN = { box: M.stone, pane: M.plaster, prism: M.tile, sweep: M.tile, cyl: M.stone, drum: M.stone, taper: M.stone, cone: M.tile, cone4: M.tile, dome: M.tile, hull: M.wood, cyl6: M.wood, lump: M.rock, sail: M.plaster };
const FREQ = [2, 1.1, 2, 2, 1.55, 1.9, 1.3, 2.2, 2.6, 2.2];

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  /** Places a ready-made piece from the stockyard instead of carving one. */
  piece(part, x, y, z, a = 0, sx = 1, sy = 1, sz = 1, set = this.set, shade = .15) { const t = .93 + (this.r() - .5) * 2 * shade, w = (this.r() - .5) * .06; this.stock.add(set, part, _m.copy(this.base).multiply(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, a, 0, 'YXZ')), _s.set(sx, sy, sz))).premultiply(new THREE.Matrix4().makeTranslation(this.x, 0, this.z)), _c.setRGB(t + w, t, t - w)); return this; }
  constructor(seed = 1, x = 0, z = 0, onGround = true, S = 1) { this.S = S; this.r = rng(seed); this.x = x; this.z = z; this.land = onGround; this.pos = []; this.nor = []; this.col = []; this.glo = []; this.uv = []; this.base = new THREE.Matrix4().makeScale(S, S, S); this.stack = []; this.used = new Map(); }
  /** Ground height beneath a point given in the current frame. */
  g(x, z) { if (!this.land) return 0; _p.set(x, 0, z).applyMatrix4(this.base); return (heightAt(this.x + _p.x, this.z + _p.z) - this.base.elements[13]) / this.S; }
  wet(x, z) { return this.sea(this.g(x, z)) < .05; }
  /** World height of a local one. */
  sea(h) { return h * this.S + this.base.elements[13]; }
  /** The lowest and highest ground under a footprint. */
  span(x, z, r) { let lo = 1e9, hi = -1e9; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) { const h = this.g(x + a * r, z + b * r); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; }
  /** Runs fn in a frame moved to (x, y, z) and turned by a. */
  at(x, y, z, a, fn, s = 1) { this.stack.push(this.base.clone()); this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(s, s, s))); fn(this); this.base = this.stack.pop(); return this; }
  add(name, color, w, h, d, x = 0, y = 0, z = 0, a = 0, o = {}) {
    const { p: src, n: sn, round } = G[name]; _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, a, o.rz || 0, 'YXZ')), _s.set(w, h, d)); const flip = this.base; const S = _m; S.premultiply(flip); const e = S.elements; _n.getNormalMatrix(S);
    _c.set(color); if (!o.glow) weather(_c, o.pure ? .3 : 1); const j = o.glow ? 1 : .9 + this.r() * .2, lo = o.glow ? 1 : o.lo ?? .62; let skin = o.tex ?? SKIN[name] ?? M.plaster; if (name === 'box' && o.tex === undefined && Math.min(w, d) < .07) skin = M.wood; const f = FREQ[skin], shift = this.r() * 7, P = this.pos, N = this.nor, start = P.length / 3;
    for (let i = 0; i < src.length; i += 3) { const X = src[i], Y = src[i + 1], Z = src[i + 2], t = (lo + (1 - lo) * Math.min(1, Math.max(0, Y) * 1.25)) * j; P.push(e[0] * X + e[4] * Y + e[8] * Z + e[12], e[1] * X + e[5] * Y + e[9] * Z + e[13], e[2] * X + e[6] * Y + e[10] * Z + e[14]); _v.set(sn[i], sn[i + 1], sn[i + 2]).applyMatrix3(_n).normalize(); if (!(_v.lengthSq() > .5)) _v.set(0, 1, 0); N.push(_v.x, _v.y, _v.z); this.col.push(_c.r * t, _c.g * t, _c.b * t); this.glo.push(o.glow || 0, skin); }
    // Lay the texture along the surface: courses level, tiles down the slope, stone wrapped round towers.
    const k = Math.cbrt(Math.abs(this.base.determinant())), end = P.length / 3; if (round) { const R = (w + d) / 4 * k; for (let i = start; i < end; i += 3) { let a0 = null; for (let q = 0; q < 3; q++) { const s = (i - start + q) * 3; let t = Math.atan2(src[s + 2], src[s]); if (Math.hypot(src[s], src[s + 2]) < .001) t = a0 ?? Math.atan2(src[s + 5] || 0, src[s + 3] || 1); if (a0 === null) a0 = t; while (t - a0 > Math.PI) t -= 2 * Math.PI; while (t - a0 < -Math.PI) t += 2 * Math.PI; this.uv.push(t * R * f + shift, -src[s + 1] * h * k * f); } } }
    else for (let i = start; i < end; i += 3) { _v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (Math.abs(_v.y) > .97) { _t.set(1, 0, 0); _b.set(0, 0, 1); } else { _t.crossVectors(UP, _v).normalize(); _b.crossVectors(_t, _v).normalize(); } for (let q = 0; q < 3; q++) { const s = (i + q) * 3; this.uv.push((P[s] * _t.x + P[s + 1] * _t.y + P[s + 2] * _t.z) * f + shift, (P[s] * _b.x + P[s + 1] * _b.y + P[s + 2] * _b.z) * f); } }
    return this;
  }
  pick(l) { return l[this.r() * l.length | 0]; }
  /** Claims a circle of ground; false if something already stands there. */
  /** True if something has been built within R of a point on the map. */
  taken(x, z, R) { const X = x - this.x, Z = z - this.z, a = X / .8 | 0, b = Z / .8 | 0; for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const u of this.used.get(`${i},${j}`) || []) if ((u[0] - X) ** 2 + (u[1] - Z) ** 2 < (u[2] * .8 + R) ** 2) return true; return false; }
  claim(x, z, r) { r *= this.S; _p.set(x, 0, z).applyMatrix4(this.base); const X = _p.x, Z = _p.z, c = .8, k = (i, j) => `${i},${j}`, a = X / c | 0, b = Z / c | 0;
    for (let i = a - 4; i <= a + 4; i++) for (let j = b - 4; j <= b + 4; j++) for (const u of this.used.get(k(i, j)) || []) if ((u[0] - X) ** 2 + (u[1] - Z) ** 2 < (u[2] + r) ** 2) return false;
    const q = k(a, b); if (!this.used.has(q)) this.used.set(q, []); this.used.get(q).push([X, Z, r]); return true; }
  hold(x, z, r) { for (let i = -r; i <= r; i += .5) for (let j = -r; j <= r; j += .5) if (i * i + j * j < r * r) { _p.set(x + i, 0, z + j).applyMatrix4(this.base); const q = `${_p.x / .8 | 0},${_p.z / .8 | 0}`; if (!this.used.has(q)) this.used.set(q, []); this.used.get(q).push([_p.x, _p.z, .28 * this.S]); } return this; }
  scatter(n, area, gap, fn) { for (let i = 0; i < n; i++) { const [x, z] = area(this.r), [lo, hi] = this.span(x, z, .17); if (this.sea(lo) < .05 || hi - lo > .26 || !this.claim(x, z, gap)) continue; fn(x, z, (lo + hi) / 2); } return this; }
  house(x, y, z, a, w, d, h, wall, roof, o = {}) {
    if (this.stock) { const big = w * d > .13; return this.piece(big ? 'house_big' : this.pick(['house_a', 'house_b', 'house_c']), x, y, z, a, w / (big ? .42 : .24), Math.min(1.4, Math.max(.75, .45 + h / .34)), d / (big ? .5 : .30)); }
    return this.at(x, y, z, a, () => { const R = o.pitch ?? .62, skin = o.skin ?? M.plaster, rise = w * R, ov = .022, half = w / 2 + ov, L = Math.hypot(half, rise * half / (w / 2)), t = Math.atan2(rise, w / 2), dd = d + .05, th = .022, cover = o.cover ?? M.tile;
      this.add('box', '#7a7064', w + .014, .26, d + .014, 0, -.22, 0, 0, { tex: M.stone }).add('box', wall, w, h + .03, d, 0, 0, 0, 0, { tex: skin, lo: .74 });
      if (o.flat) { this.add('box', roof, w * 1.05, .035, d * 1.05, 0, h, 0, 0, { tex: M.plaster }); for (const s of [-1, 1]) this.add('box', wall, .02, .05, d * 1.05, s * w * .52, h, 0, 0, { tex: skin }); }
      else { this.add('prism', wall, w, rise, d, 0, h, 0, 0, { tex: skin, lo: .9 }); for (const s of [-1, 1]) this.add('box', roof, L, th, dd, s * half / 2, h + rise - rise * half / w - .006, 0, 0, { rz: -s * t, tex: cover, lo: .92 }); this.add('box', roof, .03, .02, dd, 0, h + rise - .004, 0, 0, { tex: M.wood }); }
      const lit = (x0, y0, z0, r0, s = 1) => this.add('pane', this.r() < .62 ? '#ffc766' : '#4a4436', w * .15 * s, h * .27 * s, 1, x0, y0, z0, r0, this.r() < .62 ? { glow: .92 } : {}), f = d / 2 + .004, e = w / 2 + .004;
      this.add('pane', '#3b2a1c', w * .2, h * .46, 1, w * (this.r() < .5 ? -.2 : .2), .0, f, 0, { tex: M.wood }); lit(w * .05, h * .56, f, 0); lit(-w * .3, h * .56, f, 0); lit(e, h * .42, d * .2, 1.571); lit(e, h * .42, -d * .22, 1.571); if (this.r() < .5) lit(-e, h * .42, 0, -1.571); if (!o.flat && rise > .1) lit(0, h + rise * .22, f, 0, .8);
      if (o.timber) { for (const s of [-1, 1]) this.add('box', '#4a3524', .018, h, .018, s * w * .48, 0, d * .5).add('box', '#4a3524', .018, h, .018, s * w * .48, 0, -d * .5); this.add('box', '#4a3524', w, .016, .014, 0, h * .5, d * .5).add('box', '#4a3524', w, .016, .014, 0, h * .97, d * .5); }
      if (o.chimney && this.r() < .5) this.add('box', '#75685b', .045, .15, .045, w * .24, h + rise * .42, d * .22, 0, { tex: M.stone }); if (this.r() < (o.wing ?? .16)) { const q = d * .52, g = w * .62; this.add('box', wall, g, h * .8 + .2, q, w * .6, -.2, -d * .18, 0, { tex: skin }).add('prism', roof, q * 1.1, q * R * .9, g * 1.1, w * .6, h * .78, -d * .18, 1.571, { tex: cover }); } }); }
  tower(x, y, z, w, h, wall, roof, o = {}) { const b = o.square ? 'box' : 'cyl', t = { tex: o.tex ?? M.stone }, dp = o.deep ?? .5; this.add(b, wall, w, h + dp, w, x, y - dp, z, 0, t).add(b, wall, w * 1.14, .1 + dp, w * 1.14, x, y - dp, z, 0, t); this.add(b, wall, w * 1.1, h * .05, w * 1.1, x, y + h * .86, z, 0, t).add(b, wall, w * 1.24, h * .1, w * 1.24, x, y + h * .9, z, 0, t); if (roof) { const q = w * (o.tall ?? 1.7); this.add(o.square ? 'cone4' : 'cone', roof, w * 1.36, q, w * 1.36, x, y + h * .99, z).add('ball', '#c9a24a', w * .1, w * .1, w * .1, x, y + h * .99 + q, z); } else { const n = o.square ? 8 : 7; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + (o.square ? .785 : 0), c = o.square ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1; this.add('box', wall, w * .2, w * .22, w * .2, x + Math.cos(a) * w * .5 * c, y + h * .99, z + Math.sin(a) * w * .5 * c, o.square ? 0 : -a, t); } }
    if (o.lit !== 0) for (let i = 1; i < 4; i++) for (const q of [0, 1.571]) this.add('pane', '#ffcf73', w * .13, h * .075, 1, x + Math.sin(q) * w * .505, y + h * (.12 + i * .2), z + Math.cos(q) * w * .505, q, { glow: .95 }); if (o.flag) this.flag(x, y + h + (roof ? w * (o.tall ?? 1.7) : .1), z, o.flag); return this; }
  flag(x, y, z, c, s = 1) { this.add('box', '#3b2c1c', .014 * s, .42 * s, .014 * s, x, y - .04, z).add('box', c, .12 * s, .12 * s, .008, x + .07 * s, y + .24 * s, z, .1, { tex: M.plaster }).add('box', c, .11 * s, .10 * s, .008, x + .18 * s, y + .245 * s, z - .012, -.12, { tex: M.plaster }); return this; }
  wall(pts, h, w, color, o = {}) { const n = pts.length, deep = o.deep ?? .7; for (let i = 0; i < n - (o.open ? 1 : 0); i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n], L = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax), k = Math.max(1, Math.round(L / .32)); if (o.gates?.includes(i)) this.gate((ax + bx) / 2, (az + bz) / 2, a, h, color, o);
      for (let j = 0; j < k; j++) { const t = (j + .5) / k, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (o.gates?.includes(i) && Math.abs(t - .5) * L < .5) continue; if (this.wet(x, z)) continue; const y = this.g(x, z); this.add('box', color, L / k * 1.06, h + deep, w, x, y - deep, z, a, { tex: M.stone }).add('box', color, L / k * 1.06, h * .1, w * 1.3, x, y + h * .86, z, a, { tex: M.stone }); this.claim(x, z, .16); for (const m of [-.25, .25]) this.add('box', color, L / k * .24, .055, w * .3, x + (bx - ax) / k * m + Math.sin(a) * w * .5, y + h * .95, z + (bz - az) / k * m + Math.cos(a) * w * .5, a, { tex: M.stone }); }
      if (!this.wet(ax, az)) this.tower(ax, this.g(ax, az), az, w * 2.1, h * 1.45, color, o.roof, { flag: o.flag && i % 3 === 0 ? o.flag : 0, square: o.square, deep }); this.claim(ax, az, .3); } return this; }
  gate(x, z, a, h, color, o = {}) { if (this.wet(x, z)) return this; const y = this.g(x, z); return this.at(x, y, z, a, () => { for (const s of [-1, 1]) this.tower(s * .4, 0, 0, .34, h * 1.7, color, o.roof, { flag: o.flag }); this.add('box', color, .62, h * .6, .28, 0, h * .72, 0, 0, { tex: M.stone }); this.add('box', '#241910', .38, h * .74, .2, 0, -.04, 0, 0, { tex: M.wood }); for (const s of [-1, 0, 1]) this.add('box', color, .1, .06, .3, s * .2, h * 1.3, 0, 0, { tex: M.stone }); }); }
  colonnade(x, y, z, a, w, d, h, stone, roof) { return this.at(x, y, z, a, () => { for (const [q, e] of [[1.24, -.5], [1.17, .03], [1.1, .06]]) this.add('box', stone, w * q, q > 1.2 ? .53 : .03, d * (q - .03), 0, e, 0, 0, { tex: M.stone }); this.add('box', stone, w * .66, h, d * .74, 0, .09, 0, 0, { tex: M.plaster }); const n = Math.max(3, Math.round(w / .13)), m = Math.max(3, Math.round(d / .14)), c = (X, Z) => this.add('cyl6', stone, .048, h, .048, X, .09, Z, 0, { tex: M.plaster }).add('box', stone, .07, .025, .07, X, .09 + h - .025, Z, 0, { tex: M.plaster }); for (let i = 0; i < n; i++) for (const s of [-1, 1]) c(-w / 2 + i / (n - 1) * w, s * d / 2); for (let i = 1; i < m - 1; i++) for (const s of [-1, 1]) c(s * w / 2, -d / 2 + i / (m - 1) * d); this.add('box', stone, w * 1.1, .055, d * 1.07, 0, .09 + h, 0, 0, { tex: M.plaster }).add('prism', stone, w * 1.08, w * .24, d * 1.04, 0, .145 + h, 0, 0, { tex: M.plaster }); for (const s of [-1, 1]) this.add('box', roof, Math.hypot(w * .57, w * .27), .02, d * 1.1, s * w * .28, .145 + h + w * .115, 0, 0, { rz: -s * Math.atan2(.24, .54), tex: M.tile }); }); }
  hall(x, y, z, a, w, d, tiers, o = {}) { const red = o.wall || '#8f3226', roof = o.roof || '#b5893a', H = o.h || .3; return this.at(x, y, z, a, () => { let Y = 0, s = 1; this.add('box', '#a59a86', w * .98, .5, d * .98, 0, -.47, 0, 0, { tex: M.stone }); for (let i = 0; i < tiers; i++) { this.add('box', red, w * s * .80, H, d * s * .80, 0, Y, 0, 0, { tex: M.plaster }); const n = Math.max(3, Math.round(w * s / .16)), m = Math.max(3, Math.round(d * s / .16)); for (let k = 0; k < n; k++) for (const q of [-1, 1]) this.add('cyl6', '#5e1e16', .026, H, .026, (-.43 + k / (n - 1) * .86) * w * s, Y, q * .43 * d * s); for (let k = 1; k < m - 1; k++) for (const q of [-1, 1]) this.add('cyl6', '#5e1e16', .026, H, .026, q * .43 * w * s, Y, (-.43 + k / (m - 1) * .86) * d * s);
      for (let k = 0; k < n - 1; k++) for (const q of [0, Math.PI]) this.add('pane', '#ffb648', .06, H * .4, 1, (-.35 + k / Math.max(1, n - 2) * .7) * w * s * (q ? -1 : 1), Y + H * .28, (q ? -1 : 1) * d * s * .403, q, { glow: .85 }); this.add('box', '#7a5a2a', w * s * .94, .025, d * s * .94, 0, Y + H * .93, 0, 0, { tex: M.wood }).add('sweep', roof, w * s * 1.24, (i === tiers - 1 ? .6 : .34) * Math.min(w, d) * s * (o.steep || .8), d * s * 1.24, 0, Y + H, 0, 0, { lo: .8 }); if (i === tiers - 1) this.add('box', roof, w * s * .3, .05, .035, 0, Y + H + .58 * Math.min(w, d) * s * (o.steep || .8), 0, 0, { tex: M.wood }); Y += H + .2 * Math.min(w, d) * s; s *= o.shrink || .76; } if (o.finial) this.add('gem', '#ffcf5a', .06, .26, .06, 0, Y + .28, 0, 0, { glow: 1.12 }); }); }
  ship(x, z, a, s, hull, sail, o = {}) { return this.at(x, o.y ?? -.02, z, a, () => { this.add('hull', hull, 1, .2, .34, 0, 0, 0).add('box', o.trim || '#8f7040', .26, .1, .2, -.36, .2, 0, 0, { tex: M.wood }).add('box', '#3a2817', .32, .012, .012, .6, .27, 0, 0, { rz: .35 }); for (const [mx, h, w] of o.small ? [[.02, .75, .5]] : [[-.22, .7, .42], [.1, .95, .56], [.36, .62, .36]]) { this.add('cyl6', '#3a2817', .02, h, .02, mx, .15, 0).add('box', '#3a2817', .012, .012, w * .72, mx + .02, .15 + h * .84, 0); this.add('sail', sail, .3, h * .72, w * 1.3, mx + .03, .15 + h * .52, 0, 0, o.sailGlow ? { glow: o.sailGlow } : {}); } if (o.flag) this.flag(.1, 1.08, 0, o.flag, .7); if (o.lamp) this.add('ball', o.lamp, .05, .06, .05, -.5, .36, 0, 0, { glow: o.lampGlow || 1 }); if (o.extra) o.extra(this); }, s); }
  dock(x, z, a, L) { if (this.stock) return this.piece('dock', x, 0, z, a, L, 1, 1); return this.at(x, 0, z, a, () => { this.add('box', '#6a5540', L, .03, .15, L / 2, .11, 0, 0, { tex: M.wood }); for (let i = .12; i < L; i += .24) for (const s of [-1, 1]) this.add('cyl6', '#3f3022', .026, .42, .026, i, -.25, s * .065); this.add('box', '#75604a', .1, .07, .07, L * .7, .14, .03, .3).add('cyl6', '#6a4a30', .05, .07, .05, L * .5, .14, -.03); }); }
  /** A stone or timber bridge of length L, laid across the water. */
  bridge(x, z, a, L, stone = '#9a9082', hump = .07) { return this.at(x, 0, z, a, () => { const n = Math.max(6, Math.round(L / .14)), h0 = this.g(-L / 2, 0), h1 = this.g(L / 2, 0), top = Math.max(.16, h0, h1), y = (t) => { const e = h0 + (h1 - h0) * t; return Math.max(e, top) * (1 - Math.pow(Math.abs(t * 2 - 1), 6)) + e * Math.pow(Math.abs(t * 2 - 1), 6) + Math.sin(t * Math.PI) * hump; }; for (let i = 0; i < n; i++) { const t = (i + .5) / n, X = (t - .5) * L, Y = y(t), s = Math.atan2(y(t + .5 / n) - y(t - .5 / n), L / n); this.add('box', stone, L / n * 1.12, .055, .27, X, Y - .02, 0, 0, { rz: s, tex: M.cobble }); for (const q of [-1, 1]) this.add('box', stone, L / n * 1.12, .10, .035, X, Y, q * .13, 0, { rz: s, tex: M.stone }); } const p = Math.max(1, Math.round(L / .75)); for (let i = 1; i < p + 1; i++) { const t = i / (p + 1); this.add('box', stone, .1, y(t) + .5, .24, (t - .5) * L, -.5, 0, 0, { tex: M.stone }).add('taper', stone, .13, y(t) * .8 + .5, .34, (t - .5) * L, -.5, 0, 0, { tex: M.stone }); } }); }
  geometry() { const g = new THREE.BufferGeometry(), a = (n, d, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), s)); a('position', this.pos, 3); a('normal', this.nor, 3); a('color', this.col, 3); a('glow', this.glo, 2); a('uv', this.uv, 2); this.pos = this.nor = this.col = this.glo = this.uv = null; return g; }
}

/** The shared material for miniatures. `steady` pieces ignore the parchment and manage their own fading. */
// Sculpts carry a rig: legs that stride, tails that sway, wings that beat.
const BEND = /* glsl */`
      attribute vec4 rig,joint; uniform float uGait,uMove,uLeg; vec3 bP,bN;
      void swing(vec2 o,float a){ float c=cos(a),s=sin(a); mat2 R=mat2(c,s,-s,c); bP.xy=R*(bP.xy-o)+o; bN.xy=R*bN.xy; }
      // rig: what it is (1 leg, 2 tail or cloth, 3 wing, 4 arm), where in the stride, how far. joint: hip and knee, or shoulder and elbow
      void bend(float ph){
        float g=uGait*6.2832, w=rig.z, len=max(distance(joint.xy,joint.zw),.0001), below=smoothstep(len*.22,-len*.22,bP.y-joint.w);
        if(rig.x==1.){ float p=g+rig.y*6.2832, lift=max(0.,-sin(p)); swing(joint.zw,-uMove*(1.05*lift*sqrt(lift)+.06)*below*w); swing(joint.xy,uMove*(.46*cos(p)+.10*lift)*w); }
        else if(rig.x==4.){ float p=g+rig.y*6.2832; swing(joint.zw,(uMove*(.34-.22*cos(p))+.03*sin(uTime*.9+ph+rig.y*3.))*below*w); swing(joint.xy,(-uMove*.40*cos(p)+.035*sin(uTime*.7+ph+rig.y*4.))*w); }
        else if(rig.x==2.){ float q=uTime*2.1+ph-w*7.; bP.z+=(sin(q)*.13+sin(q*1.7+1.)*.045)*w; bP.y+=sin(q*.8+2.)*.035*w; bP.x-=uMove*.10*w; }
        else if(rig.x==3.){ float glide=smoothstep(-.55,.15,sin(uTime*.31+ph)), b=uTime*mix(5.2,2.1,smoothstep(.15,1.2,uLeg)), s=sin(b-w*1.25); bP.y+=mix(.10*w,s*.46*w,glide); bP.z*=1.-.16*w*abs(s)*glide; bP.x-=cos(b-w*1.25)*.07*w*glide; }
        // The body sinks as the feet part, leans into the walk, rolls over the standing leg, and turns against the hips
        float up=smoothstep(uLeg*.7,uLeg*1.5,bP.y); bP.y-=uMove*uLeg*(1.-cos(.46*cos(g)))*.85; bP.z+=uMove*sin(g)*uLeg*.035; bP.x+=uMove*up*(bP.y-uLeg)*.06; float y=uMove*.10*cos(g)*up, c=cos(y), s=sin(y); bP.xz=mat2(c,s,-s,c)*bP.xz; bN.xz=mat2(c,s,-s,c)*bN.xz;
      }`;
// One body, bent along a line of points: the great serpent
const SPINE = /* glsl */`
      uniform vec3 uSpine[40]; uniform vec3 uSide; uniform float uLong,uGait,uMove,uLeg; vec3 bP,bN;
      vec3 at(float f){ int i=int(clamp(floor(f),0.,38.)); vec3 a=uSpine[max(i-1,0)],b=uSpine[i],c=uSpine[i+1],d=uSpine[min(i+2,39)]; float t=f-float(i); return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
      void bend(float ph){ float f=clamp(-position.x/uLong*39.,0.,39.); vec3 c=at(f), T=normalize(at(max(f-.35,0.))-at(min(f+.35,39.))+vec3(1e-5)), B=normalize(uSide-T*dot(uSide,T)), N=cross(B,T); float fwd=max(position.x,0.); bP=c+T*fwd+N*position.y*(1.+.02*sin(uTime*1.3-f*.5))+B*position.z; bN=T*normal.x+N*normal.y+B*normal.z; }`;
export function carved(steady = false, opacity = 1, alive = false, spine = null) {
  const own = { uGait: { value: 0 }, uMove: { value: 0 }, uLeg: { value: .2 }, ...(spine || {}) }, m = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: opacity < 1, opacity }), (s) => {
    if (steady) Object.assign(s.uniforms, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 glow; varying vec2 vG,vT; varying vec3 vW;`).replace('#include <uv_pars_vertex>', `#include <uv_pars_vertex>\n${steady ? (spine ? SPINE : BEND) : ''}`).replace('#include <beginnormal_vertex>', steady ? 'bP=position; bN=normal; bend(modelMatrix[3].x*.31+modelMatrix[3].z*.17); vec3 objectNormal=bN;' : '#include <beginnormal_vertex>').replace('#include <begin_vertex>', /* glsl */`
      ${alive ? 'float rigPh=modelMatrix[3].x*.31+modelMatrix[3].z*.17;' : ''} vec3 transformed=${steady ? 'bP' : 'position'}; vG=glow; vT=uv; ${steady ? '' : 'if(glow.y>2.5&&glow.y<3.5) transformed.xz+=vec2(1.,.6)*sin(uTime*1.1+position.x*3.1+position.z*2.3+position.y*1.7)*.009*clamp(position.y*.4,0.,1.);'} ${steady ? `
      float ph=${alive ? 'rigPh' : 'modelMatrix[3].x*.31+modelMatrix[3].z*.17'}, tx=floor(glow.y+.5), lowY=clamp(position.y*2.2,0.,1.);
      ${alive ? `// Nothing living is ever quite still: it breathes, its clothes stir, and it looks about
      if(tx==6.||tx==10.||tx==11.) transformed+=bN*sin(uTime*1.45+ph)*.0050*clamp(position.y,.15,1.2);
      if(tx==6.) transformed.xz+=vec2(.6,1.)*sin(uTime*1.9+position.y*17.+position.x*11.+ph)*.0055*lowY;
      if(tx==10.||tx==0.) transformed.xz+=vec2(1.,.5)*sin(uTime*1.3+position.x*5.+position.y*7.+ph)*.0045*clamp(position.y*1.5,0.,1.6);
      float glance=sin(uTime*.23+ph); glance=sign(glance)*smoothstep(.15,.55,abs(glance)); float look=(glance*.9+.25*sin(uTime*.97+ph*1.3))*(1.-uMove*.6)*.16*${spine ? '0.' : 'smoothstep(uLeg*1.1,uLeg*2.1,position.y+max(position.x,0.)*.7)'}, lc=cos(look), ls=sin(look); transformed.xz=mat2(lc,ls,-ls,lc)*transformed.xz; transformed.x+=sin(uTime*.8+ph)*.014*min(position.y,1.2)*(1.-uMove);` : `// Canvas fills and slackens
      if(tx==6.) transformed.x+=sin(uTime*1.25+position.z*4.5+position.y*3.+ph)*.020*lowY;`}` : `vec2 at_=modelMatrix[3].xz;
      #ifdef USE_INSTANCING
      at_=(modelMatrix*instanceMatrix)[3].xz;
      #endif
      float k=smoothstep(.40,.92,reveal(at_)-length(position.xz)*.012); k*=1.+.12*sin(k*3.1416); transformed.y*=k; transformed.xz*=mix(.55,1.,min(k,1.)); if(k<.01) transformed.y=-9.;`}
      
      #ifdef USE_INSTANCING
      vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
      vW=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif
`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG,vT; varying vec3 vW; vec3 gT;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        gT=vec3(.5,0.,0.); if(vG.x<.01){ gT=tile(vT,floor(vG.y+.5)); vec4 q1=texture2D(tNoise,vW.xz*.42+vW.y*.3); diffuseColor.rgb*=(.36+1.16*gT.r)*(.80+.40*q1.r); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.70,.74,.66),smoothstep(.52,.8,q1.g)*.5); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if(!(dot(normal,normal)>.25)) normal=vec3(0.,0.,1.);
        if(vG.x<.01){ vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vT), s1=dFdy(vT); vec3 a1=cross(q1,normal), a0=cross(normal,q0); vec3 T=a1*s0.x+a0*s1.x, B=a1*s0.y+a0*s1.y; float d=max(dot(T,T),dot(B,B)); if(d>1e-10) normal=normalize(normal+(T*gT.y+B*gT.z)*inversesqrt(d)*.85); }`)
      .replace('#include <aomap_fragment>', `reflectedLight.directDiffuse*=mix(.6,1.,texture2D(tLight,vW.xz/WS).r)*mix(.85,1.,cloudShade(vW.xz));
        ${alive ? 'float rim=1.-abs(dot(normal,normalize(vViewPosition))); reflectedLight.indirectDiffuse+=diffuseColor.rgb*rim*rim*rim*mix(1.1,.35,uNight);' : ''}
        ${steady ? `if(vG.x<.01&&vG.y>10.5){ vec3 E=normalize(vViewPosition), R=reflect(-E,normal), Up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float sky=dot(R,Up), metal=step(11.5,vG.y), f=1.-abs(dot(normal,E)), sun=0.;
          #if NUM_DIR_LIGHTS > 0
          sun=pow(max(dot(R,directionalLights[0].direction),0.),metal>.5?22.:14.)*(metal>.5?2.6:.5)*(1.-uNight*.6);
          #endif
          vec3 sheen=mix(vec3(.13,.11,.09),vec3(.62,.72,.86),smoothstep(-.15,.55,sky))*mix(1.,.3,uNight); if(metal>.5){ reflectedLight.directDiffuse*=.55; reflectedLight.indirectDiffuse*=.5; } totalEmissiveRadiance+=(metal>.5?diffuseColor.rgb*1.5:vec3(.12))*sheen*(metal>.5?.9:.25+f*f)+mix(vec3(1.),diffuseColor.rgb*1.6,metal)*sun*texture2D(tLight,vW.xz/WS).r; }` : ''}
        totalEmissiveRadiance+=vColor.rgb*((vG.x<=1.001?vG.x:0.)*(.10+uNight*2.5+uDusk*.8)+max(vG.x-1.,0.)*mix(4.,3.2,uNight));`);
  }, `carved-${steady ? 1 : 0}${alive ? 1 : 0}${spine ? 's' : ''}`);
  m.own = own; return m;
}
