// A box of parts for carving miniatures. Everything a Kit makes ends up as one textured mesh.
import * as THREE from '../vendor/three.js';
import { patch, rng, heightAt, weather } from './core.js';

/** Layers of the material sheet. */
export const M = { turf: 0, rock: 1, sand: 2, litter: 3, stone: 4, tile: 5, plaster: 6, thatch: 7, cobble: 8, wood: 9 };
const part = (g, round = false) => {
  g = g.index ? g.toNonIndexed() : g;
  if (!round) g.computeVertexNormals();
  return { p: g.attributes.position.array, n: g.attributes.normal.array, round };
};
const cyl = (n, t = 1) => part(new THREE.CylinderGeometry(0.5 * t, 0.5, 1, n).translate(0, 0.5, 0), true);
const lump = (d, k) => {
  const g = new THREE.IcosahedronGeometry(0.5, d);
  const p = g.attributes.position;
  const r = rng(5);
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!seen.has(q)) seen.set(q, 1 + (r() - 0.5) * k);
    const s = seen.get(q);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  return part(g);
};
const G = {
  box: part(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  cyl: cyl(14),
  taper: cyl(12, 0.72),
  dome: part(new THREE.SphereGeometry(0.5, 24, 9, 0, 6.2832, 0, Math.PI / 2), true),
  ball: part(new THREE.IcosahedronGeometry(0.5, 2), true),
  lump: lump(1, 0.5),
};
const SKIN = { box: M.stone, cyl: M.stone, taper: M.stone, dome: M.tile, lump: M.rock };
const FREQ = [2, 1.1, 2, 2, 1.55, 1.9, 1.3, 2.2, 2.6, 2.2];

const _c = new THREE.Color();
const _m = new THREE.Matrix4();
const _n = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _t = new THREE.Vector3();
const _b = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  /** Places a ready-made piece from the stockyard instead of carving one. */
  piece(part, x, y, z, a = 0, sx = 1, sy = 1, sz = 1, set = this.set, shade = 0.15) {
    const t = 0.93 + (this.r() - 0.5) * 2 * shade;
    const w = (this.r() - 0.5) * 0.06;
    this.stock.add(
      set,
      part,
      _m
        .copy(this.base)
        .multiply(new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, a, 0, 'YXZ')), _s.set(sx, sy, sz)))
        .premultiply(new THREE.Matrix4().makeTranslation(this.x, 0, this.z)),
      _c.setRGB(t + w, t, t - w),
    );
    return this;
  }
  constructor(seed = 1, x = 0, z = 0, onGround = true, S = 1) {
    this.S = S;
    this.r = rng(seed);
    this.x = x;
    this.z = z;
    this.land = onGround;
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.glo = [];
    this.uv = [];
    this.base = new THREE.Matrix4().makeScale(S, S, S);
    this.stack = [];
    this.used = new Map();
  }
  /** Ground height beneath a point given in the current frame. */
  g(x, z) {
    if (!this.land) return 0;
    _p.set(x, 0, z).applyMatrix4(this.base);
    return (heightAt(this.x + _p.x, this.z + _p.z) - this.base.elements[13]) / this.S;
  }
  wet(x, z) {
    return this.sea(this.g(x, z)) < 0.05;
  }
  /** World height of a local one. */
  sea(h) {
    return h * this.S + this.base.elements[13];
  }
  /** The lowest and highest ground under a footprint. */
  span(x, z, r) {
    let lo = 1e9;
    let hi = -1e9;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7, 0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [-0.7, -0.7],
    ]) {
      const h = this.g(x + a * r, z + b * r);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return [lo, hi];
  }
  /** Runs fn in a frame moved to (x, y, z) and turned by a. */
  at(x, y, z, a, fn, s = 1) {
    this.stack.push(this.base.clone());
    this.base.multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)),
        new THREE.Vector3(s, s, s),
      ),
    );
    fn(this);
    this.base = this.stack.pop();
    return this;
  }
  add(name, color, w, h, d, x = 0, y = 0, z = 0, a = 0, o = {}) {
    const { p: src, n: sn, round } = G[name];
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, a, o.rz || 0, 'YXZ')), _s.set(w, h, d));
    const flip = this.base;
    const S = _m;
    S.premultiply(flip);
    const e = S.elements;
    _n.getNormalMatrix(S);
    _c.set(color);
    if (!o.glow) weather(_c, o.pure ? 0.3 : 1);
    const j = o.glow ? 1 : 0.9 + this.r() * 0.2;
    const lo = o.glow ? 1 : (o.lo ?? 0.62);
    let skin = o.tex ?? SKIN[name] ?? M.plaster;
    if (name === 'box' && o.tex === undefined && Math.min(w, d) < 0.07) skin = M.wood;
    const f = FREQ[skin];
    const shift = this.r() * 7;
    const P = this.pos;
    const N = this.nor;
    const start = P.length / 3;
    for (let i = 0; i < src.length; i += 3) {
      const X = src[i];
      const Y = src[i + 1];
      const Z = src[i + 2];
      const t = (lo + (1 - lo) * Math.min(1, Math.max(0, Y) * 1.25)) * j;
      P.push(
        e[0] * X + e[4] * Y + e[8] * Z + e[12],
        e[1] * X + e[5] * Y + e[9] * Z + e[13],
        e[2] * X + e[6] * Y + e[10] * Z + e[14],
      );
      _v.set(sn[i], sn[i + 1], sn[i + 2])
        .applyMatrix3(_n)
        .normalize();
      if (!(_v.lengthSq() > 0.5)) _v.set(0, 1, 0);
      N.push(_v.x, _v.y, _v.z);
      this.col.push(_c.r * t, _c.g * t, _c.b * t);
      this.glo.push(o.glow || 0, skin);
    }
    // Lay the texture along the surface: courses level, tiles down the slope, stone wrapped round towers.
    const k = Math.cbrt(Math.abs(this.base.determinant()));
    const end = P.length / 3;
    if (round) {
      const R = ((w + d) / 4) * k;
      for (let i = start; i < end; i += 3) {
        let a0 = null;
        for (let q = 0; q < 3; q++) {
          const s = (i - start + q) * 3;
          let t = Math.atan2(src[s + 2], src[s]);
          if (Math.hypot(src[s], src[s + 2]) < 0.001) t = a0 ?? Math.atan2(src[s + 5] || 0, src[s + 3] || 1);
          if (a0 === null) a0 = t;
          while (t - a0 > Math.PI) t -= 2 * Math.PI;
          while (t - a0 < -Math.PI) t += 2 * Math.PI;
          this.uv.push(t * R * f + shift, -src[s + 1] * h * k * f);
        }
      }
    } else
      for (let i = start; i < end; i += 3) {
        _v.set(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
        if (Math.abs(_v.y) > 0.97) {
          _t.set(1, 0, 0);
          _b.set(0, 0, 1);
        } else {
          _t.crossVectors(UP, _v).normalize();
          _b.crossVectors(_t, _v).normalize();
        }
        for (let q = 0; q < 3; q++) {
          const s = (i + q) * 3;
          this.uv.push(
            (P[s] * _t.x + P[s + 1] * _t.y + P[s + 2] * _t.z) * f + shift,
            (P[s] * _b.x + P[s + 1] * _b.y + P[s + 2] * _b.z) * f,
          );
        }
      }
    return this;
  }
  pick(l) {
    return l[(this.r() * l.length) | 0];
  }
  /** Claims a circle of ground; false if something already stands there. */
  /** True if something has been built within R of a point on the map. */
  taken(x, z, R) {
    const X = x - this.x;
    const Z = z - this.z;
    const a = (X / 0.8) | 0;
    const b = (Z / 0.8) | 0;
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++)
        for (const u of this.used.get(`${i},${j}`) || [])
          if ((u[0] - X) ** 2 + (u[1] - Z) ** 2 < (u[2] * 0.8 + R) ** 2) return true;
    return false;
  }
  claim(x, z, r) {
    r *= this.S;
    _p.set(x, 0, z).applyMatrix4(this.base);
    const X = _p.x;
    const Z = _p.z;
    const c = 0.8;
    const k = (i, j) => `${i},${j}`;
    const a = (X / c) | 0;
    const b = (Z / c) | 0;
    for (let i = a - 4; i <= a + 4; i++)
      for (let j = b - 4; j <= b + 4; j++)
        for (const u of this.used.get(k(i, j)) || []) if ((u[0] - X) ** 2 + (u[1] - Z) ** 2 < (u[2] + r) ** 2) return false;
    const q = k(a, b);
    if (!this.used.has(q)) this.used.set(q, []);
    this.used.get(q).push([X, Z, r]);
    return true;
  }
  hold(x, z, r) {
    for (let i = -r; i <= r; i += 0.5)
      for (let j = -r; j <= r; j += 0.5)
        if (i * i + j * j < r * r) {
          _p.set(x + i, 0, z + j).applyMatrix4(this.base);
          const q = `${(_p.x / 0.8) | 0},${(_p.z / 0.8) | 0}`;
          if (!this.used.has(q)) this.used.set(q, []);
          this.used.get(q).push([_p.x, _p.z, 0.28 * this.S]);
        }
    return this;
  }
  scatter(n, area, gap, fn) {
    for (let i = 0; i < n; i++) {
      const [x, z] = area(this.r);
      const [lo, hi] = this.span(x, z, 0.17);
      if (this.sea(lo) < 0.05 || hi - lo > 0.26 || !this.claim(x, z, gap)) continue;
      fn(x, z, (lo + hi) / 2);
    }
    return this;
  }
  dock(x, z, a, L) {
    return this.piece('dock', x, 0, z, a, L, 1, 1);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    const a = (n, d, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), s));
    a('position', this.pos, 3);
    a('normal', this.nor, 3);
    a('color', this.col, 3);
    a('glow', this.glo, 2);
    a('uv', this.uv, 2);
    this.pos = this.nor = this.col = this.glo = this.uv = null;
    return g;
  }
}

/** The shared material for miniatures. `steady` pieces ignore the parchment and manage their own fading. */
// Sculpts carry a rig: legs that stride, tails that sway, wings that beat.
const BEND = /* glsl */ `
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
const SPINE = /* glsl */ `
      uniform vec3 uSpine[40]; uniform vec3 uSide; uniform float uLong,uGait,uMove,uLeg; vec3 bP,bN;
      vec3 at(float f){ int i=int(clamp(floor(f),0.,38.)); vec3 a=uSpine[max(i-1,0)],b=uSpine[i],c=uSpine[i+1],d=uSpine[min(i+2,39)]; float t=f-float(i); return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
      void bend(float ph){ float f=clamp(-position.x/uLong*39.,0.,39.); vec3 c=at(f), T=normalize(at(max(f-.35,0.))-at(min(f+.35,39.))+vec3(1e-5)), B=normalize(uSide-T*dot(uSide,T)), N=cross(B,T); float fwd=max(position.x,0.); bP=c+T*fwd+N*position.y*(1.+.02*sin(uTime*1.3-f*.5))+B*position.z; bN=T*normal.x+N*normal.y+B*normal.z; }`;
export function carved(steady = false, opacity = 1, alive = false, spine = null) {
  const own = { uGait: { value: 0 }, uMove: { value: 0 }, uLeg: { value: 0.2 }, ...(spine || {}) };
  const m = patch(
    new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: opacity < 1, opacity }),
    (s) => {
      if (steady) Object.assign(s.uniforms, own);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nattribute vec2 glow; varying vec2 vG,vT; varying vec3 vW;`)
        .replace('#include <uv_pars_vertex>', `#include <uv_pars_vertex>\n${steady ? (spine ? SPINE : BEND) : ''}`)
        .replace(
          '#include <beginnormal_vertex>',
          steady
            ? 'bP=position; bN=normal; bend(modelMatrix[3].x*.31+modelMatrix[3].z*.17); vec3 objectNormal=bN;'
            : '#include <beginnormal_vertex>',
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
      ${alive ? 'float rigPh=modelMatrix[3].x*.31+modelMatrix[3].z*.17;' : ''} vec3 transformed=${steady ? 'bP' : 'position'}; vG=glow; vT=uv; ${steady ? '' : 'if(glow.y>2.5&&glow.y<3.5) transformed.xz+=vec2(1.,.6)*sin(uTime*1.1+position.x*3.1+position.z*2.3+position.y*1.7)*.009*clamp(position.y*.4,0.,1.);'} ${
        steady
          ? `
      float ph=${alive ? 'rigPh' : 'modelMatrix[3].x*.31+modelMatrix[3].z*.17'}, tx=floor(glow.y+.5), lowY=clamp(position.y*2.2,0.,1.);
      ${
        alive
          ? `// Nothing living is ever quite still: it breathes, its clothes stir, and it looks about
      if(tx==6.||tx==10.||tx==11.) transformed+=bN*sin(uTime*1.45+ph)*.0050*clamp(position.y,.15,1.2);
      if(tx==6.) transformed.xz+=vec2(.6,1.)*sin(uTime*1.9+position.y*17.+position.x*11.+ph)*.0055*lowY;
      if(tx==10.||tx==0.) transformed.xz+=vec2(1.,.5)*sin(uTime*1.3+position.x*5.+position.y*7.+ph)*.0045*clamp(position.y*1.5,0.,1.6);
      float glance=sin(uTime*.23+ph); glance=sign(glance)*smoothstep(.15,.55,abs(glance)); float look=(glance*.9+.25*sin(uTime*.97+ph*1.3))*(1.-uMove*.6)*.16*${spine ? '0.' : 'smoothstep(uLeg*1.1,uLeg*2.1,position.y+max(position.x,0.)*.7)'}, lc=cos(look), ls=sin(look); transformed.xz=mat2(lc,ls,-ls,lc)*transformed.xz; transformed.x+=sin(uTime*.8+ph)*.014*min(position.y,1.2)*(1.-uMove);`
          : `// Canvas fills and slackens
      if(tx==6.) transformed.x+=sin(uTime*1.25+position.z*4.5+position.y*3.+ph)*.020*lowY;`
      }`
          : `vec2 at_=modelMatrix[3].xz;
      #ifdef USE_INSTANCING
      at_=(modelMatrix*instanceMatrix)[3].xz;
      #endif
      float k=smoothstep(.40,.92,reveal(at_)-length(position.xz)*.012); k*=1.+.12*sin(k*3.1416); transformed.y*=k; transformed.xz*=mix(.55,1.,min(k,1.)); if(k<.01) transformed.y=-9.;`
      }
      
      #ifdef USE_INSTANCING
      vW=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      #else
      vW=(modelMatrix*vec4(transformed,1.)).xyz;
      #endif
`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vG,vT; varying vec3 vW; vec3 gT;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        gT=vec3(.5,0.,0.); if(vG.x<.01){ gT=tile(vT,floor(vG.y+.5)); vec4 q1=texture2D(tNoise,vW.xz*.42+vW.y*.3); diffuseColor.rgb*=(.36+1.16*gT.r)*(.80+.40*q1.r); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.70,.74,.66),smoothstep(.52,.8,q1.g)*.5); }`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          `#include <normal_fragment_begin>
        if(!(dot(normal,normal)>.25)) normal=vec3(0.,0.,1.);
        if(vG.x<.01){ vec3 q0=dFdx(-vViewPosition), q1=dFdy(-vViewPosition); vec2 s0=dFdx(vT), s1=dFdy(vT); vec3 a1=cross(q1,normal), a0=cross(normal,q0); vec3 T=a1*s0.x+a0*s1.x, B=a1*s0.y+a0*s1.y; float d=max(dot(T,T),dot(B,B)); if(d>1e-10) normal=normalize(normal+(T*gT.y+B*gT.z)*inversesqrt(d)*.85); }`,
        )
        .replace(
          '#include <aomap_fragment>',
          `reflectedLight.directDiffuse*=mix(.6,1.,texture2D(tLight,vW.xz/WS).r)*mix(.85,1.,cloudShade(vW.xz));
        ${alive ? 'float rim=1.-abs(dot(normal,normalize(vViewPosition))); reflectedLight.indirectDiffuse+=diffuseColor.rgb*rim*rim*rim*mix(1.1,.35,uNight);' : ''}
        ${
          steady
            ? `if(vG.x<.01&&vG.y>10.5){ vec3 E=normalize(vViewPosition), R=reflect(-E,normal), Up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float sky=dot(R,Up), metal=step(11.5,vG.y), f=1.-abs(dot(normal,E)), sun=0.;
          #if NUM_DIR_LIGHTS > 0
          sun=pow(max(dot(R,directionalLights[0].direction),0.),metal>.5?22.:14.)*(metal>.5?2.6:.5)*(1.-uNight*.6);
          #endif
          vec3 sheen=mix(vec3(.13,.11,.09),vec3(.62,.72,.86),smoothstep(-.15,.55,sky))*mix(1.,.3,uNight); if(metal>.5){ reflectedLight.directDiffuse*=.55; reflectedLight.indirectDiffuse*=.5; } totalEmissiveRadiance+=(metal>.5?diffuseColor.rgb*1.5:vec3(.12))*sheen*(metal>.5?.9:.25+f*f)+mix(vec3(1.),diffuseColor.rgb*1.6,metal)*sun*texture2D(tLight,vW.xz/WS).r; }`
            : ''
        }
        totalEmissiveRadiance+=vColor.rgb*((vG.x<=1.001?vG.x:0.)*(.10+uNight*2.5+uDusk*.8)+max(vG.x-1.,0.)*mix(4.,3.2,uNight));`,
        );
    },
    `carved-${steady ? 1 : 0}${alive ? 1 : 0}${spine ? 's' : ''}`,
  );
  m.own = own;
  return m;
}
