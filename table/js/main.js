// Aeterno: the living table. Builds the world, then runs it.
import * as THREE from '../vendor/three.js';
import { UnrealBloomPass } from '../vendor/UnrealBloomPass.js';
import { FullScreenQuad } from '../vendor/Pass.js';
import { loadWorld, U, SUN, WORLD, heightAt, clamp, smooth, sample } from './core.js';
import { makeLand, makeSea, makeLake, LAKE, makeTable, paintGround, TOWNS } from './land.js';
import { plantForests } from './forest.js';
import { buildCities, GREAT } from './towns.js';
import { makeRoads, makeMedallions } from './roads.js';
import { makeLiving, findSites, TALES } from './living.js';
import { makeView, FAR } from './view.js';
import { loadSculpts, tendSculpts } from './sculpt.js';
import { makeTraveler } from './traveler.js';
import { makeUI } from './ui.js';
import { makeMaker } from './maker.js';
import { openBook, recall, whole, unpack } from './person.js';
import { makeFolk } from './folk.js';
import { makeBridge } from './bridge.js';

const LAKE_RING = { x: LAKE.x, z: LAKE.z, r: 1.45 };
const $ = (id) => document.getElementById(id);
const canvas = $('world');
const VALE = [273.6, 106.9];
const bridge = makeBridge();
const LOCAL = { 'daoshan-north': 'daoshan', 'daoshan-south': 'daoshan' };
const say = (t, v) => {
  $('load-text').textContent = t;
  $('load-bar').style.width = `${Math.round(v * 100)}%`;
};

async function start() {
  const get = (f) =>
    fetch(`data/${f}.json`).then((r) => {
      if (!r.ok) throw new Error(f);
      return r.json();
    });
  say('Unrolling the parchment', 0.04);
  const [places, regions, roadData, bridges, rivers, sigils] = await Promise.all([
    get('places'),
    get('regions'),
    get('roads'),
    get('bridges'),
    get('rivers'),
    get('sigils'),
    loadSculpts(),
    openBook(),
    loadWorld((v) => say('Unrolling the parchment', 0.04 + v * 0.3)),
  ]);
  const TIER = { capital: 1, city: 1, town: 2, fort: 2, ruin: 2, landmark: 2, village: 3 };
  for (const p of places) {
    if (p.sigil) p.sigil = `data:image/svg+xml,${encodeURIComponent(sigils[p.sigil])}`;
    p.r = GREAT[p.id] || 1.6;
    p.tier = GREAT[p.id] ? 0 : TIER[p.kind];
    p.nx = p.x;
    p.nz = p.z + (GREAT[p.id] ? p.r * 0.93 : 1.8);
    if (p.id === 'dimans') p.nz = p.z + 2.75;
    if (p.id === 'tarhriel') p.nz = p.z + 4.1;
    if (p.id === 'meren') p.nz = p.z + 4.5;
    if (p.id === 'the-dawngate') {
      p.nx = p.x + 2.6;
      p.nz = p.z + 2.6;
    }
    p.ny = Math.max(heightAt(p.nx, p.nz), 0.03);
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false;
  // How much this computer can manage: 0 light, 1 middling, 2 full. It starts from a guess, then follows what it measures, unless someone has chosen.
  const card = (() => {
    const gl = renderer.getContext();
    const x = gl.getExtension('WEBGL_debug_renderer_info');
    return x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '';
  })();
  const wish = (() => {
    try {
      return localStorage.getItem('aeterno3d.detail') || 'auto';
    } catch {
      return 'auto';
    }
  })();
  const guess = /swiftshader|llvmpipe|basic render|software/i.test(card)
    ? 0
    : /nvidia|geforce|rtx|radeon (rx|pro)|apple m\d/i.test(card)
      ? 2
      : 1;
  let want = wish in { light: 1, full: 1 } ? wish : 'auto';
  let tier = { light: 0, full: 2 }[want] ?? guess;
  let auto = !(wish in { light: 1, full: 1 });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050403');
  const sun = new THREE.DirectionalLight('#fff0d4', 3.6);
  const sky = new THREE.HemisphereLight('#a9c1d8', '#5a4a38', 1.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target, sky);
  const view = makeView(canvas, () => journey?.free());
  const { camera } = view;
  let journey = null;

  say('Raising the mountains', 0.38);
  await tick();
  Object.keys(GREAT).forEach((id, i) => {
    const p = places.find((q) => q.id === id);
    TOWNS.value[i].set(p.x, p.z, p.r);
  });
  makeTable(scene);
  makeLake(scene);
  const lod = makeLand(scene);
  makeSea(scene);
  paintGround(renderer, Math.min(tier ? 4096 : 2048, renderer.capabilities.maxTextureSize));
  say('Carving the cities', 0.46);
  await tick();
  const sites = findSites(places, roadData, VALE);
  const cities = await buildCities(
    scene,
    places,
    VALE,
    (v) => say('Carving the cities', 0.46 + v * 0.36),
    roadData,
    bridges,
    (x, z) => sample('ground', 1, x, z),
    Object.values(sites),
  );
  say('Planting the forests', 0.83);
  await tick();
  const woods = plantForests(
    scene,
    [
      LAKE_RING,
      ...places.map((p) => ({ x: p.x, z: p.z, r: p.r * (GREAT[p.id] ? 0.66 : 0.72) })),
      ...places.map((p) => ({ x: p.nx, z: p.nz, r: 0.75 })),
      { x: VALE[0], z: VALE[1], r: 1.7 },
      { x: 297.2, z: 37.3, r: 2.6 },
      ...[
        [268.8, 67.6],
        [269.4, 65.9],
        [270, 64],
        [270.2, 62.3],
        [271.6, 61.6],
        [271.6, 59.6],
        [270.1, 58.9],
        [269.8, 57],
        [269.1, 54.7],
        [268.3, 52.6],
      ].map(([x, z]) => ({ x, z, r: 1.15 })),
      { x: 40.5, z: 49.6, r: 2.1 },
      { x: places.find((p) => p.id === 'ebongarde').x, z: places.find((p) => p.id === 'ebongarde').z, r: 1.75 },
      ...Object.values(sites).map(([x, z, r]) => ({ x, z: z + 0.35, r: r + 0.5 })),
    ],
    roadData,
    cities.land.orchards,
  );
  const roads = makeRoads(scene, roadData, places);
  const marks = makeMedallions(scene, places);
  say('Waking the wyrds', 0.92);
  await tick();
  const living = makeLiving(scene, roads, places, VALE, sites, rivers);
  const folk = makeFolk(scene, places, cities.blocked);
  const traveler = makeTraveler(scene);

  // ---- Picture ----------------------------------------------------------------------------
  // One picture with its depth, soft shading in the corners of things, a little bloom, then the finish.
  const half = { type: THREE.HalfFloatType };
  const picture = new THREE.WebGLRenderTarget(4, 4, { ...half, samples: 4 });
  const clean = new THREE.WebGLRenderTarget(4, 4, half);
  const shadeA = new THREE.WebGLRenderTarget(4, 4);
  const shadeB = new THREE.WebGLRenderTarget(4, 4);
  picture.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const flat = 'varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (uniforms, fragmentShader) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader, depthTest: false, depthWrite: false });
  const quad = new FullScreenQuad();
  const corner = pass(
    {
      tD: { value: picture.depthTexture },
      uP: { value: new THREE.Vector4() },
      uNF: { value: new THREE.Vector2() },
      uR: { value: 1 },
      uPx: { value: new THREE.Vector2() },
    },
    /* glsl */ `varying vec2 vU; uniform highp sampler2D tD; uniform vec4 uP; uniform vec2 uNF,uPx; uniform float uR;
    float z(vec2 u){float d=texture2D(tD,u).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));} vec3 at(vec2 u){float d=z(u); return vec3((u*2.-1.)*uP.xy*d,-d);}
    void main(){ vec3 p=at(vU); vec3 dx=at(vU+vec2(uPx.x,0.))-p, dx2=p-at(vU-vec2(uPx.x,0.)), dy=at(vU+vec2(0.,uPx.y))-p, dy2=p-at(vU-vec2(0.,uPx.y)); vec3 n=cross(abs(dx.z)<abs(dx2.z)?dx:dx2,abs(dy.z)<abs(dy2.z)?dy:dy2); n/=max(length(n),1e-9);
      float r=uR/-p.z/uP.y*.5, a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283, o=0.; for(int i=0;i<14;i++){ float f=(float(i)+.6)/14., t=a+float(i)*2.4; vec3 v=at(vU+vec2(cos(t)*uP.y/uP.x,sin(t))*r*f)-p; float l=dot(v,v); o+=max(dot(v,n)-.02*uR,0.)/(l+.02*uR*uR)*max(0.,1.-l/(uR*uR*1.6)); } gl_FragColor=vec4(clamp(1.-o*uR*.16,0.,1.)); }`,
  );
  const smear = pass(
    { tA: { value: null }, uPx: { value: new THREE.Vector2() } },
    'varying vec2 vU; uniform sampler2D tA; uniform vec2 uPx; void main(){ float s=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++) s+=texture2D(tA,vU+(vec2(x,y)+.5)*uPx).r; gl_FragColor=vec4(s/16.); }',
  );
  // The glow spreads whatever it is given, so one pixel that is not a number would become a black square across the view. None gets past here.
  const scrub = pass(
    { tA: { value: picture.texture } },
    /* glsl */ `uniform highp sampler2D tA; bool bad(float v){ return (floatBitsToUint(v)&0x7f800000u)==0x7f800000u; }
    void main(){ ivec2 i=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(tA,i,0); if(bad(c.r)||bad(c.g)||bad(c.b)){ vec3 s=vec3(0.); float w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec3 q=texelFetch(tA,i+ivec2(x,y),0).rgb; if(!bad(q.r)&&!bad(q.g)&&!bad(q.b)){ s+=clamp(q,0.,8.); w+=1.; } } c.rgb=w>0.?s/w:vec3(.05); } gl_FragColor=vec4(clamp(c.rgb,0.,40.),1.); }`,
  );
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.55, 1.05);
  const finish = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: clean.texture },
      tShade: { value: shadeB.texture },
      uPx: { value: new THREE.Vector2() },
      uTilt: { value: 0 },
      uTime: U.uTime,
      uNight: U.uNight,
      uDusk: U.uDusk,
    },
    vertexShader: 'varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: /* glsl */ `
    varying vec2 vU; uniform sampler2D tDiffuse,tShade; uniform vec2 uPx; uniform float uTilt,uTime,uNight,uDusk;
    vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){ float off=abs(vU.y-.47); float b=smoothstep(.16,.56,off)*uTilt; vec3 c=texture2D(tDiffuse,vU).rgb;
      if(b>.02){ vec3 s=c; float w=1.; for(int i=0;i<16;i++){ float a=float(i)*2.39996; float r=sqrt((float(i)+.5)/16.); vec3 q=min(texture2D(tDiffuse,vU+vec2(cos(a),sin(a))*r*b*uPx*9.).rgb,vec3(6.)); s+=q; w+=1.; } c=s/w; }
      else { vec3 n=texture2D(tDiffuse,vU+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vU-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,vU+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse,vU-vec2(0.,uPx.y)).rgb; c=max(c+(c-n*.25)*.32,0.); }
      float sh=texture2D(tShade,vU).r; c*=mix(vec3(.40,.38,.42),vec3(1.),sh); c*=1.34; c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(c,mix(vec3(.94,.99,1.05),vec3(1.07,1.01,.92),smoothstep(.05,.7,l))*c,.6*(1.-uNight)); c=mix(vec3(l),c,.96);
      vec2 v=vU-.5; c*=1.-smoothstep(.30,.92,length(v*vec2(1.05,1.12)))*.72; c=pow(c,vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)*.016; gl_FragColor=vec4(c,1.); }`,
  });
  const plain = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  plain.needsUpdate = true;
  let scale = 1;
  let W = 0;
  let H = 0;
  const settle = () => {
    const s = [0, 2, 4][tier];
    if (picture.samples !== s) {
      picture.samples = s;
      picture.dispose();
    }
    finish.uniforms.tShade.value = tier > 1 ? shadeB.texture : plain;
    finish.uniforms.tDiffuse.value = tier ? clean.texture : picture.texture;
    const m = tier > 1 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== m) {
      sun.shadow.mapSize.set(m, m);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    size();
  };
  const size = () => {
    if (!innerWidth || !innerHeight) return;
    W = innerWidth;
    H = innerHeight;
    const r = Math.min(devicePixelRatio || 1, [1, 1.5, 2][tier]) * scale;
    renderer.setPixelRatio(r);
    renderer.setSize(W, H, false);
    const w = Math.round(W * r);
    const h = Math.round(H * r);
    picture.setSize(w, h);
    clean.setSize(w, h);
    shadeA.setSize(w >> 1, h >> 1);
    shadeB.setSize(w >> 1, h >> 1);
    corner.uniforms.uPx.value.set(1 / w, 1 / h);
    smear.uniforms.uPx.value.set(2 / w, 2 / h);
    bloom.setSize(w, h);
    finish.uniforms.uPx.value.set(1 / w, 1 / h).multiplyScalar(Math.max(1, (H * r) / 1080));
    view.resize(W, H);
  };
  addEventListener('resize', size);
  settle();

  // ---- State --------------------------------------------------------------------------------
  const store = {
    get(k, d) {
      try {
        return JSON.parse(localStorage.getItem(`aeterno3d.${k}`)) ?? d;
      } catch {
        return d;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(`aeterno3d.${k}`, JSON.stringify(v));
      } catch {
        /* private window */
      }
    },
  };
  const byId = new Map(places.map((p) => [p.id, p]));
  const seen = new Set(store.get('seen', ['caervaryn']).filter((i) => byId.has(i)));
  const found = new Set(store.get('found', []).filter((i) => TALES[i]));
  let here = byId.has(store.get('here', '')) ? store.get('here') : 'caervaryn';
  let chosen = null;
  let hour = 'day';
  const paint = () => places.forEach((p, i) => marks.state(i, chosen === p.id ? 2 : seen.has(p.id) ? 1 : 0));
  traveler.at(byId.get(here));
  const near = (p) => (GREAT[p.id] ? p.r * 2.7 : 15);
  const visit = (id) => {
    if (!seen.has(id)) {
      seen.add(id);
      store.set('seen', [...seen]);
      ui.count(seen.size, found.size);
    }
    paint();
  };
  const reach = () => view.dist * (0.66 + 0.72 * smooth(95, 205, view.dist)) + 5;
  const shown = (x, z) => {
    const f = U.uFocus.value;
    const rim = Math.min(x, z, WORLD.w - x, WORLD.d - z);
    return (1 - smooth(f.z * 0.72, f.z * 0.98, Math.hypot(x - f.x, z - f.y))) * smooth(0, 5, rim);
  };
  const mark = (url) => {
    try {
      history.replaceState(null, '', url);
    } catch {
      /* some frames forbid it */
    }
  };
  const actions = {
    choose(id, fly = true) {
      const p = byId.get(id);
      if (!p) return;
      chosen = id;
      visit(id);
      if (fly) {
        view.go(p.x, p.z + (GREAT[id] ? 0.6 : 0.4), id === 'the-dawngate' ? 21 : near(p));
        if (id === 'the-dawngate') view.face(-0.95);
      }
      if (bridge.inside) {
        ui.hide();
        bridge.say('open', { view: 'place', id: id === 'daoshan' ? 'daoshan-north' : id });
        return;
      }
      ui.place(p, { here: here === id });
      view.inset(Math.min(230, W * 0.15));
      mark(`#${id}`);
    },
    close() {
      chosen = null;
      paint();
      if (bridge.inside) return bridge.say('close');
      view.inset(0);
      mark(location.pathname + location.search);
    },
    region(r) {
      view.go(r.x, r.z, r.sea ? 60 : 46);
    },
    area([x, z, d]) {
      actions.close();
      ui.hide();
      view.go(x, z, d);
    },
    whole() {
      actions.close();
      ui.hide();
      view.go(168, 88, FAR);
    },
    zoom: (f) => view.zoom(f),
    north: () => view.north(),
    hour(h) {
      hour = h;
    },
    detail(next) {
      const all = ['auto', 'light', 'full'];
      if (next) {
        want = all[(all.indexOf(want) + 1) % 3];
        try {
          localStorage.setItem('aeterno3d.detail', want);
        } catch {
          /* private window */
        }
        auto = want === 'auto';
        bad = 3;
        change({ light: 0, full: 2 }[want] ?? guess);
      }
      return want[0].toUpperCase() + want.slice(1);
    },
    travel(id) {
      const plan = roads.plan(here, id);
      if (!plan) return;
      ui.hide();
      view.inset(0);
      const from = here;
      let t = 0;
      const T = clamp(plan.length / 7, 5, 22);
      ui.voyage(`${byId.get(from).name} to ${byId.get(id).name}`);
      let follow = true;
      journey = {
        free() {
          follow = false;
        },
        end(stay) {
          roads.clear();
          journey = null;
          ui.voyage(null);
          if (stay) {
            traveler.at(byId.get(here));
          }
        },
        step(dt) {
          t = Math.min(1, t + dt / T);
          const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
          const p = plan.curve.getPointAt(e);
          const q = plan.curve.getPointAt(Math.min(1, e + 0.004));
          const k = plan.pts[Math.min(plan.pts.length - 1, Math.round(e * (plan.pts.length - 1)))];
          traveler.move(p, q, k[2] && heightAt(p.x, p.z) < 0.02, view.dist);
          roads.passed(e * plan.length);
          if (follow) view.follow(p.x, p.z, 26);
          for (const s of plan.stops) {
            const c = byId.get(s);
            if (!seen.has(s) && Math.hypot(c.x - p.x, c.z - p.z) < 3) visit(s);
          }
          if (t >= 1) {
            here = id;
            store.set('here', id);
            this.end(true);
            actions.choose(id);
          }
        },
      };
    },
    halt() {
      journey?.end(true);
    },
    make() {
      actions.close();
      ui.hide();
      maker.begin(mine);
    },
  };
  // Your own character, if you have made one
  let mine = recall();
  const wear = () => {
    ui.traveler(mine?.who);
    traveler.wear(mine).catch((e) => console.warn('Your traveler could not be drawn', e));
  };
  const maker = makeMaker({
    renderer,
    onSave(c) {
      mine = c;
      wear();
      const p = byId.get(here);
      if (!journey) view.go(p.nx + 0.95, p.nz + 0.1, 9);
      last = performance.now();
    },
  });
  /** A quiz has sent somebody. If they are already on the table, they keep the looks they were given there. */
  const arrive = (line) => {
    const c = unpack(line);
    if (!c) return;
    const same = mine && ['who', 'people'].every((k) => (c[k] || '') === (mine[k] || ''));
    const next = whole({ ...c, look: { ...(same ? mine.look : {}), ...c.look } });
    actions.close();
    ui.hide();
    maker.begin(next, `${next.who || 'Your character'} has come from the quizzes.`);
  };
  let bad = 3;
  const ui = makeUI({ places, regions, tales: TALES, found, seen, actions, medal: (id) => byId.get(id) });
  paint();
  ui.count(seen.size, found.size);
  wear();

  // ---- Pointing -----------------------------------------------------------------------------
  const v = new THREE.Vector3();
  const scr = (x, y, z) => {
    v.set(x, y, z).project(camera);
    return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H, v.z];
  };
  const pick = (mx, my) => {
    let best = null;
    let bd = 1e9;
    for (const p of places) {
      if (shown(p.x, p.z) < 0.3) continue;
      for (const [x, y, z, R] of [
        [p.nx, p.ny, p.nz, 17],
        [p.x, heightAt(p.x, p.z) + 0.6, p.z, clamp(((p.r * H) / view.dist) * 0.9, 14, 230)],
      ]) {
        const [a, b, c] = scr(x, y, z);
        const d = Math.hypot(a - mx, b - my);
        if (c < 1 && d < R && d / R < bd) {
          bd = d / R;
          best = p;
        }
      }
    }
    return best;
  };
  let mouse = null;
  let still = 0;
  canvas.addEventListener('pointermove', (e) => {
    mouse = [e.clientX, e.clientY];
    still = 0;
  });
  canvas.addEventListener('pointerleave', () => {
    mouse = null;
    ui.hover(null);
    canvas.style.cursor = '';
  });
  canvas.addEventListener('click', (e) => {
    if (view.moved > 5) return;
    const p = pick(e.clientX, e.clientY);
    if (p) actions.choose(p.id);
    else if (chosen) {
      ui.hide();
      actions.close();
    }
  });
  canvas.addEventListener('dblclick', (e) => {
    const p = view.hit(e.clientX, e.clientY);
    if (p && !pick(e.clientX, e.clientY)) view.go(p.x, p.z, Math.max(12, view.dist * 0.45));
  });
  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (byId.has(id) && id !== chosen) actions.choose(id);
  });

  // ---- Every frame ----------------------------------------------------------------------------
  const sh = new THREE.Vector4();
  let last = performance.now();
  let n = 0;
  let slow = 0;
  let since = 0;
  let night = 0;
  let dusk = 0;
  let linger = 0;
  let lone = null;
  const day = new THREE.Color('#fff0d4');
  const gold = new THREE.Color('#ff9a55');
  const moon = new THREE.Color('#8fb0ff');
  function frame(dt) {
    U.uTime.value += dt;
    const k = 1 - Math.exp(-dt * 1.1);
    night += ((hour === 'night') - night) * k;
    dusk += ((hour === 'dusk') - dusk) * k;
    U.uNight.value = night;
    U.uDusk.value = dusk;
    sun.color.copy(day).lerp(gold, dusk).lerp(moon, night);
    sun.intensity = 3.6 * (1 - night * 0.72) * (1 - dusk * 0.2);
    sky.intensity = 1.35 * (1 - night * 0.48) * (1 - dusk * 0.28);
    sky.color
      .set('#a9c1d8')
      .lerp(gold, dusk * 0.35)
      .lerp(moon, night * 0.6);
    journey?.step(dt);
    view.step(dt);
    traveler.step(dt, view.dist, shown, !tier);
    const R = reach();
    U.uFocus.value.set(view.pos.x, view.pos.z, R);
    roads.setDist(view.dist);
    living.update(dt, camera, shown, renderer.getPixelRatio());
    folk.update(dt, camera, shown, view.dist);
    lod(camera, view.dist, tier);
    tendSculpts(camera, scene);
    cities.update(camera, view.dist, tier, shown);
    if (n % 8 === 0) woods.update(camera, view.dist, quality(), tier);
    for (const m of cities.land.sails) m.rotation.x += dt * 0.55;
    cities.vale.visible = view.dist < 25 && Math.hypot(view.pos.x - VALE[0], view.pos.z - VALE[1]) < 14;
    for (const [id, m] of cities.meshes) {
      const p = byId.get(id);
      m.visible = shown(p.x, p.z) > 0.01;
    }
    const sr = clamp(view.dist * 0.62, 9, 130);
    const g = (sr / 1024) * 8;
    if (n % [10, 5, 3][tier] === 0 || Math.abs(sr - sh.z) > sr * 0.06) {
      const cx = Math.round(view.pos.x / g) * g;
      const cz = Math.round(view.pos.z / g) * g;
      sun.target.position.set(cx, 0, cz);
      sun.position.set(cx, 0, cz).addScaledVector(SUN, 90);
      const c = sun.shadow.camera;
      c.left = c.bottom = -sr;
      c.right = c.top = sr;
      c.near = 10;
      c.far = 220;
      c.updateProjectionMatrix();
      sh.set(cx, 0, sr, 0);
      renderer.shadowMap.needsUpdate = true;
    }
    finish.uniforms.uTilt.value = tier ? smooth(130, 30, view.dist) * 0.9 + 0.1 : 0;
    bloom.strength = 0.26 + night * 0.2 + dusk * 0.08;
    bloom.threshold = 1.05 - night * 0.25;
    // Discovery: stay close to a wonder for a moment and it will let you know it.
    let c = null;
    let cd = 1e9;
    for (const o of living.all) {
      if (!o.id || o.on < 0.6 || o.near > o.find) continue;
      const [a, b] = scr(o.walk.pos.x, o.alt || heightAt(o.walk.pos.x, o.walk.pos.z), o.walk.pos.z);
      const d = Math.hypot(a - W / 2, b - H / 2) / H;
      if (d < 0.36 && d < cd) {
        cd = d;
        c = o;
      }
    }
    if (c && c === lone) {
      linger += dt;
      if (linger > 1.1 && !journey) {
        if (!found.has(c.id)) {
          found.add(c.id);
          store.set('found', [...found]);
          ui.count(seen.size, found.size);
          ui.wonder(TALES[c.id], true);
        } else ui.whisper(TALES[c.id]);
      }
    } else {
      lone = c;
      linger = 0;
      ui.whisper(null);
    }
    ui.frame({ view, shown, scr, H, W, n, chosen });
    if (mouse && (still += dt) < 0.25 && n % 2 === 0 && !canvas.classList.contains('held')) {
      const p = pick(...mouse);
      ui.hover(p);
      canvas.style.cursor = p ? 'pointer' : '';
    }
    renderer.info.reset();
    renderer.setRenderTarget(picture);
    renderer.clear();
    renderer.render(scene, camera);
    const t = Math.tan((camera.fov * Math.PI) / 360);
    corner.uniforms.uP.value.set(t * camera.aspect, t, 0, 0);
    corner.uniforms.uNF.value.set(camera.near, camera.far);
    corner.uniforms.uR.value = clamp(view.dist * 0.028, 0.28, 3);
    if (!tier) {
      quad.material = finish;
      renderer.setRenderTarget(null);
      quad.render(renderer);
      n++;
      return;
    }
    if (tier > 1) {
      quad.material = corner;
      renderer.setRenderTarget(shadeA);
      quad.render(renderer);
      smear.uniforms.tA.value = shadeA.texture;
      quad.material = smear;
      renderer.setRenderTarget(shadeB);
      quad.render(renderer);
    }
    quad.material = scrub;
    renderer.setRenderTarget(clean);
    quad.render(renderer);
    bloom.render(renderer, null, clean, dt, false);
    quad.material = finish;
    renderer.setRenderTarget(null);
    quad.render(renderer);
    n++;
  }
  // Inside the atlas: follow what its reader opens, keep clear of its sidebar, and stop drawing while the flat map is showing.
  let resting = false;
  bridge.on('show', ({ view: kind, id }) => {
    const p = byId.get(LOCAL[id] || id);
    const r = regions.find((x) => x.id === id);
    if (kind === 'place' && p) {
      if (chosen === p.id) return;
      chosen = p.id;
      visit(p.id);
      view.go(p.x, p.z + (GREAT[p.id] ? 0.6 : 0.4), near(p));
    } else {
      chosen = null;
      paint();
      if (kind === 'region' && r) actions.region(r);
    }
  });
  bridge.on('room', ({ right }) => {
    const r = clamp(+right || 0, 0, W * 0.6);
    view.inset(r / 2);
    document.body.style.setProperty('--room', `${r}px`);
  });
  bridge.on('look', ({ x, z, d }) => {
    if ([x, z, d].every(Number.isFinite)) view.jump(x, z, clamp(d, 12, FAR));
  });
  bridge.on('traveler', ({ line }) => arrive(`c=${String(line)}`));
  bridge.on('rest', ({ on }) => {
    resting = !!on;
    last = performance.now();
  });
  let q = 1;
  const quality = () => q;
  let drawn = 0;
  const change = (v) => {
    tier = v;
    scale = 1;
    q = [0.75, 0.9, 1][v];
    settle();
  };
  function loop(t) {
    requestAnimationFrame(loop);
    if (document.hidden || resting) {
      last = t;
      return;
    }
    if (!tier && t - drawn < 30) return;
    drawn = t;
    const ms = t - last;
    last = t;
    if (maker.open) {
      maker.frame(clamp(ms / 1000, 0.001, 0.06));
      return;
    }
    frame(clamp(ms / 1000, 0.001, 0.06));
    if (ms < 400) {
      since++;
      slow += ms;
    }
    if (since === 45) {
      const a = slow / since;
      since = slow = 0;
      if (a > 30) {
        if (auto && tier && (scale < 0.8 || a > 60)) {
          bad = tier;
          change(tier - 1);
        } else if (scale > 0.5) {
          scale = Math.max(0.5, scale * 0.84);
          q = Math.max(0.5, q * 0.88);
          size();
        }
      } else if (a < 13) {
        if (scale < 1) {
          scale = Math.min(1, scale * 1.1);
          q = Math.min(1, q * 1.08);
          size();
        } else if (auto && tier < 2 && tier + 1 < bad && a < 9) change(tier + 1);
      }
    }
  }
  say('Ready', 1);
  for (let i = 0; i < 2; i++) {
    frame(0.016);
    await tick();
  }
  const h = location.hash.slice(1);
  $('loading').classList.add('gone');
  setTimeout(() => $('loading')?.remove(), 1400);
  document.body.classList.add('ready');
  window.aeterno = {
    get tier() {
      return tier;
    },
    set tier(v) {
      change(v);
    },
    card,
    heightAt,
    clean,
    picture,
    folk,
    cities,
    THREE,
    scene,
    view,
    living,
    actions,
    frame,
    maker,
    traveler,
    arrive,
    renderer,
    U,
    woods,
    set hour(v) {
      hour = v;
      night = +(v === 'night');
      dusk = +(v === 'dusk');
    },
    places,
  };
  if (bridge.inside) {
    view.jump(168, 90, FAR);
    bridge.say('ready');
  } else if (byId.has(h)) actions.choose(h);
  else {
    view.jump(168, 90, FAR);
    view.go(133, 90, 104);
  }
  if (!window.__still) requestAnimationFrame(loop);
}
const tick = () => new Promise((r) => setTimeout(r, 0));
start().catch((e) => {
  console.error(e);
  $('load-text').textContent =
    'The map could not be opened. It needs a desktop browser with WebGL 2 and hardware acceleration switched on.';
  $('load-bar').parentElement.remove();
  bridge.say('failed');
});
