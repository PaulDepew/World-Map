// Roads, sea lanes, journeys, and the medallion that marks each place.
import * as THREE from '../vendor/three.js';
import { U, GLSL, WORLD } from './core.js';

const uDist = { value: 100 };

function ribbon(lines) {
  const p = [];
  const s = [];
  const u = [];
  const q = [];
  const ix = [];
  for (const { pts, sea } of lines) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const L = c.getLength();
    const n = Math.max(4, Math.ceil(L / 0.4));
    const a = new THREE.Vector3();
    const t = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      c.getPointAt(i / n, a);
      c.getTangentAt(i / n, t);
      for (const k of [-1, 1]) {
        p.push(a.x, 0, a.z);
        s.push(-t.z * k, t.x * k);
        u.push((i / n) * L);
        q.push(k, sea ? 1 : 0);
      }
      if (i < n) {
        const b = p.length / 3 - 2;
        ix.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('side', new THREE.Float32BufferAttribute(s, 2));
  g.setAttribute('len', new THREE.Float32BufferAttribute(u, 1));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(q, 2));
  g.setIndex(ix);
  return g;
}
const material = (route) =>
  new THREE.ShaderMaterial({
    uniforms: { ...U, uDist, uGone: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -8,
    vertexShader: `${GLSL} attribute vec2 side,kind; attribute float len; uniform float uDist; varying float vL,vK,vS,vR; varying vec2 vP; void main(){ float w=max(${route ? '.085,uDist*.0021' : '.03,uDist*.00085'}); vec2 c=position.xz; vec2 p=c+side*w; vR=reveal(c); vP=p; float y=max(max(ground(c,vR),ground(p,vR)),.03)+.05+uDist*.0016; vL=len; vS=kind.x; vK=kind.y; gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,p.y,1.); }`,
    fragmentShader: `${GLSL} uniform float uDist,uGone; varying float vL,vK,vS,vR; varying vec2 vP; void main(){ float d=max(${route ? '.55,uDist*.011' : '.34,uDist*.0062'}); float f=fract(vL/d${route ? '-uTime*.35' : ''}); float a=smoothstep(.0,.08,f)*smoothstep(.62,.54,f)*(1.-smoothstep(.55,1.,abs(vS)));
    ${route ? 'vec3 c=vec3(.10,.45,1.3)*1.7; a*=step(uGone,vL);' : 'vec3 c=mix(vec3(.66,.47,.17),vec3(.34,.50,.54),vK)*mix(.62,1.,smoothstep(.2,.8,vR)); c=mix(c,c*vec3(.55,.62,.8),uNight*.5); a*=mix(.75,.5,vK);'} if(a<.01) discard; gl_FragColor=vec4(c,a); }`,
  });

export function makeRoads(scene, data, places) {
  const at = new Map(places.map((p) => [p.id, p]));
  const graph = new Map(places.map((p) => [p.id, []]));
  const lines = data.map((r) => {
    const pts = [];
    for (let i = 0; i < r.p.length; i += 2) pts.push([r.p[i], r.p[i + 1]]);
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const e = { a: r.a, b: r.b, sea: r.sea, pts, L };
    graph.get(r.a).push({ e, to: r.b, back: false });
    graph.get(r.b).push({ e, to: r.a, back: true });
    return e;
  });
  const trim = (e) => {
    let p = e.pts;
    for (const id of [e.a, e.b]) {
      const c = at.get(id);
      const R = c.r * 0.82;
      const q = p.filter(([x, z]) => Math.hypot(x - c.x, z - c.z) > R);
      if (q.length > 3) p = q;
    }
    return p;
  };
  const m = new THREE.Mesh(ribbon(lines.map((e) => ({ pts: trim(e), sea: e.sea }))), material(false));
  m.frustumCulled = false;
  m.renderOrder = 2;
  scene.add(m);
  let route = null;
  const find = (a, b) => {
    const D = new Map([[a, 0]]);
    const prev = new Map();
    const open = new Set([a]);
    while (open.size) {
      let n = null;
      for (const o of open) if (n === null || D.get(o) < D.get(n)) n = o;
      if (n === b) break;
      open.delete(n);
      for (const g of graph.get(n)) {
        const d = D.get(n) + g.e.L * (g.e.sea ? 0.85 : 1) + 2;
        if (d < (D.get(g.to) ?? Infinity)) {
          D.set(g.to, d);
          prev.set(g.to, { from: n, g });
          open.add(g.to);
        }
      }
    }
    const legs = [];
    for (let n = b; n !== a;) {
      const s = prev.get(n);
      if (!s) return null;
      legs.unshift(s.g);
      n = s.from;
    }
    return legs;
  };
  return {
    graph,
    at,
    setDist: (d) => {
      uDist.value = d;
    },
    lines,
    /** Plans a journey and lays its glowing line. Returns the path and the places passed. */
    plan(a, b) {
      this.clear();
      const legs = find(a, b);
      if (!legs?.length) return null;
      const pts = [];
      const stops = [a];
      for (const { e, back, to } of legs) {
        const p = back ? [...e.pts].reverse() : e.pts;
        p.forEach(([x, z], i) => {
          if (i || !pts.length) pts.push([x, z, e.sea]);
        });
        stops.push(to);
      }
      route = new THREE.Mesh(ribbon([{ pts, sea: 0 }]), material(true));
      route.frustumCulled = false;
      route.renderOrder = 3;
      scene.add(route);
      const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      return { curve: c, length: c.getLength(), pts, stops };
    },
    passed(len) {
      if (route) route.material.uniforms.uGone.value = len;
    },
    clear() {
      if (route) {
        scene.remove(route);
        route.geometry.dispose();
        route = null;
      }
    },
  };
}

export function makeMedallions(scene, places) {
  const g = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  const off = new Float32Array(places.length * 3);
  const st = new Float32Array(places.length * 2);
  places.forEach((p, i) => {
    off.set([p.nx, p.ny, p.nz], i * 3);
    st.set([0, p.tier], i * 2);
  });
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3));
  const sa = new THREE.InstancedBufferAttribute(st, 2);
  g.setAttribute('st', sa);
  g.instanceCount = places.length;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...U, uDist },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -12,
      vertexShader: `${GLSL} attribute vec3 off; attribute vec2 st; uniform float uDist; varying vec2 vU,vS; varying float vR; void main(){ vU=uv*2.-1.; vS=st; vR=reveal(off.xz); float s=max(.8,uDist*.017)*(st.y<.5?1.35:st.y<1.5?1.1:.85)*(st.y>1.5?mix(1.,.62,smoothstep(70.,150.,uDist)):1.); vec3 p=vec3(off.x,0.,off.z)+position*s; p.y=max(mix(.04,off.y,smoothstep(.12,1.,vR)),.04)+.10+uDist*.0012; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `${GLSL} varying vec2 vU,vS; varying float vR; void main(){ float d=length(vU), a=atan(vU.y,vU.x); float w=max(fwidth(vU.x),fwidth(vU.y))*.75; float ring=smoothstep(.10+w,.10-w,abs(d-.70)); float thin=smoothstep(.03+w,max(.03-w,0.),abs(d-.50)); float star=.30+.16*pow(abs(cos(a*4.)),6.)+.10*pow(abs(cos(a*2.)),12.); float core=smoothstep(star+w,star-w,d); float pip=smoothstep(.07+w,.07-w,abs(d-.90))*step(.86,abs(cos(a*2.)));
      float seen=step(.5,vS.x)*step(vS.x,1.5), sel=step(1.5,vS.x); vec3 gold=vec3(.42,.27,.085), c=mix(gold,vec3(.62,.52,.34),core); vec3 lit=mix(vec3(.10,.50,.66),vec3(1.0,.62,.16),sel); c=mix(c,lit*(1.1+.4*sin(uTime*2.4)*sel),(core+thin)*max(seen,sel)); float al=max(max(ring,thin*.9),max(core,pip)); float halo=(1.-smoothstep(.2,1.,d))*(.30*seen+.7*sel); c=mix(lit,c,al); al=max(al*.96,halo); c*=mix(1.,.62,uNight); al*=mix(.55,1.,smoothstep(.1,.7,vR)); float back=smoothstep(.80+w,.80-w,d)*.55; c=mix(vec3(.03,.025,.02),c,al); al=max(al,back); if(al<.01) discard; gl_FragColor=vec4(c,al); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 4;
  scene.add(m);
  return {
    state(i, v) {
      st[i * 2] = v;
      sa.needsUpdate = true;
    },
  };
}
void WORLD;
