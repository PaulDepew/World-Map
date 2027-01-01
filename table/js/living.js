// The living layer: wanderers, ships, weather and hidden finds.
// From afar each is only a glint. The shape, and its story, wait for whoever leans in.
import * as THREE from '../vendor/three.js';
import { carved } from './kit.js';
import { heap, tendEggs } from './eggs.js';
import { sculpt } from './sculpt.js';
import { U, GLSL, heightAt, rng, clamp, smooth, WORLD } from './core.js';

const T = Math.PI * 2;
const mat = () => (living.mat ||= carved(true));
const living = {};
/** A mesh of scenery: fn(pile) lays out the pieces once they have come. */
const lay = (fn, x = 0, z = 0, ground = false) => {
  const m = new THREE.Mesh(heap(fn, x, z, ground), mat());
  m.castShadow = m.receiveShadow = true;
  return m;
};
const one = (name) => lay((k) => k.add(name));

// ---- Movement ------------------------------------------------------------------------------
/** Follows roads or sea lanes from town to town, never turning back unless it must. */
function follow(roads, start, allow, sea, speed, seed) {
  const r = rng(seed);
  let at = start;
  let leg = null;
  let s = 0;
  let last = null;
  let rest = 2;
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3(1, 0, 0);
  const curve = new Map();
  const trail = [];
  const pickLeg = () => {
    let l = roads.graph.get(at).filter((g) => !!g.e.sea === sea && (!allow || allow.has(g.to)));
    if (!l.length) return;
    const f = l.filter((g) => g.e !== last);
    if (f.length) l = f;
    leg = l[(r() * l.length) | 0];
    if (!curve.has(leg.e)) curve.set(leg.e, new THREE.CatmullRomCurve3(leg.e.pts.map(([x, z]) => new THREE.Vector3(x, 0, z))));
    s = 0;
  };
  pickLeg();
  s = r() * 0.6;
  return {
    pos,
    dir,
    trail,
    step(dt, hold) {
      if (!leg) return;
      if (rest > 0) {
        rest -= dt;
        if (s > 0 && s < 1) rest = 0;
        else return;
      }
      if (!hold) s += (dt * speed) / leg.e.L;
      const u = clamp(leg.back ? 1 - s : s, 0, 1);
      const c = curve.get(leg.e);
      const p = c.getPointAt(u);
      if (p.distanceToSquared(pos) > 0.0004) {
        dir.lerp(p.clone().sub(pos).setY(0).normalize(), 0.15);
        pos.copy(p);
        trail.unshift(p.clone());
        if (trail.length > 420) trail.pop();
      }
      if (s >= 1) {
        last = leg.e;
        at = leg.to;
        rest = 1 + r() * 4;
        pickLeg();
      }
    },
  };
}
/** Drifts between points inside an oval, staying where `ok` allows. */
function roam([cx, cz, rx, rz], speed, seed, ok = () => true) {
  const r = rng(seed);
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3(1, 0, 0);
  const next = () => {
    for (let i = 0; i < 60; i++) {
      const a = r() * T;
      const d = Math.sqrt(r());
      const x = cx + Math.cos(a) * rx * d;
      const z = cz + Math.sin(a) * rz * d;
      if (ok(x, z)) return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(cx, 0, cz);
  };
  pos.copy(next());
  let goal = next();
  const trail = [];
  return {
    pos,
    dir,
    trail,
    step(dt, hold) {
      if (hold) return;
      const to = goal.clone().sub(pos).setY(0);
      if (to.length() < 0.6) {
        goal = next();
        return;
      }
      dir.lerp(to.normalize(), Math.min(1, dt * 0.8));
      dir.normalize();
      const q = pos.clone().addScaledVector(dir, speed * dt);
      if (!ok(q.x, q.z)) goal = next();
      else pos.copy(q);
      trail.unshift(pos.clone());
      if (trail.length > 420) trail.pop();
    },
  };
}
const still = (x, z) => ({ pos: new THREE.Vector3(x, 0, z), dir: new THREE.Vector3(1, 0, 0), trail: [], step() {} });
const back = (w, d) => {
  let a = w.pos;
  let L = 0;
  for (const p of w.trail) {
    const s = p.distanceTo(a);
    L += s;
    a = p;
    if (L >= d) return p;
  }
  return w.trail.length ? w.trail[w.trail.length - 1] : w.pos;
};

// ---- Weather -------------------------------------------------------------------------------
function fall(n, R, H, color, size, speed, drift, streak) {
  const r = rng(n);
  const p = new Float32Array(n * 3);
  const e = new Float32Array(n * 2);
  const g = new THREE.BufferGeometry();
  const m = streak ? 2 : 1;
  const P = new Float32Array(n * 3 * m);
  const E = new Float32Array(n * m);
  for (let i = 0; i < n; i++) {
    const a = r() * T;
    const d = Math.sqrt(r()) * R;
    const y = r();
    for (let k = 0; k < m; k++) {
      P.set([Math.cos(a) * d, y, Math.sin(a) * d], (i * m + k) * 3);
      E[i * m + k] = k;
    }
  }
  void p;
  void e;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('end', new THREE.BufferAttribute(E, 1));
  const mt = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(color) }, uA: { value: 0 }, uPx: living.px },
    transparent: true,
    depthWrite: false,
    vertexShader:
      `attribute float end; uniform float uTime,uPx; varying float vA; void main(){ vec3 p=position; float y=fract(p.y-uTime*${(speed / H).toFixed(3)}); p.y=y*${H.toFixed(2)}+end*${streak || 0}.; p.x+=${drift.toFixed(2)}*(y-.5)*4.+end*${(drift * 0.12).toFixed(3)}+sin(uTime+position.z*9.)*.08; vA=smoothstep(0.,.1,y)*smoothstep(1.,.85,y); vec4 v=modelViewMatrix*vec4(p,1.); gl_PointSize=clamp(${size.toFixed(1)}*uPx*30./-v.z,1.,7.*uPx); gl_Position=projectionMatrix*v; }`.replace(
        `end*${streak || 0}.`,
        `end*${(streak || 0).toFixed(3)}`,
      ),
    fragmentShader: `uniform vec3 uC; uniform float uA; varying float vA; void main(){ ${streak ? 'float k=1.;' : 'float k=smoothstep(.5,.1,length(gl_PointCoord-.5));'} gl_FragColor=vec4(uC,k*vA*uA); }`,
  });
  const o = streak ? new THREE.LineSegments(g, mt) : new THREE.Points(g, mt);
  o.frustumCulled = false;
  o.renderOrder = 8;
  o.set = (a) => {
    mt.uniforms.uA.value = a;
    o.visible = a > 0.01;
  };
  return o;
}
function mist(scene, list) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const q = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  q.addColorStop(0, 'rgba(255,255,255,.55)');
  q.addColorStop(0.5, 'rgba(255,255,255,.22)');
  q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  return list.map(([x, z, s, y, col, a]) => {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: t, color: col, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.position.set(x, heightAt(x, z) + y, z);
    m.scale.set(s, s * 0.42, 1);
    m.userData = { x, z, a, p: x * 3.1 };
    m.renderOrder = 6;
    scene.add(m);
    return m;
  });
}

/** Vapour: soft, see-through billows drawn together in one pass. */
function vapour(scene, max) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = rng(77);
  for (let i = 0; i < 90; i++) {
    const a = r() * T;
    const d = Math.sqrt(r()) * 72;
    const s = 18 + r() * 34 * (1 - d / 110);
    const x = 128 + Math.cos(a) * d;
    const y = 128 + Math.sin(a) * d * 0.8;
    const q = g.createRadialGradient(x, y, 0, x, y, s);
    q.addColorStop(0, 'rgba(255,255,255,.17)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 256, 256);
  }
  const geo = new THREE.InstancedBufferGeometry();
  const q = new THREE.PlaneGeometry(1, 1);
  geo.index = q.index;
  geo.setAttribute('position', q.attributes.position);
  geo.setAttribute('uv', q.attributes.uv);
  const A = new Float32Array(max * 4);
  const B = new Float32Array(max * 4);
  const a = new THREE.InstancedBufferAttribute(A, 4);
  const b = new THREE.InstancedBufferAttribute(B, 4);
  geo.setAttribute('at', a);
  geo.setAttribute('look', b);
  const m = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { tMap: { value: new THREE.CanvasTexture(c) }, uNight: U.uNight, uDusk: U.uDusk },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 at,look; varying vec2 vU; varying vec4 vL; varying float vY; void main(){ vU=uv; vL=look; vY=uv.y; vec4 v=viewMatrix*vec4(at.xyz,1.); float a=look.w*6.28; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); vU=R*(uv-.5)+.5; v.xy+=position.xy*vec2(1.,.62)*at.w; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D tMap; uniform float uNight,uDusk; varying vec2 vU; varying vec4 vL; varying float vY; void main(){ float a=texture2D(tMap,vU).a; vec3 c=mix(vec3(.46,.48,.52),vec3(.86,.85,.82),smoothstep(.1,.8,vY))*vL.x; c*=mix(vec3(1.),vec3(1.12,.78,.62),uDusk)*mix(vec3(1.),vec3(.22,.27,.42),uNight); gl_FragColor=vec4(c,a*vL.y); }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 7;
  scene.add(m);
  let n = 0;
  return {
    begin() {
      n = 0;
    },
    puff(x, y, z, s, tone, alpha, spin) {
      if (n >= max || alpha < 0.004) return;
      A.set([x, y, z, s], n * 4);
      B.set([tone, alpha, 0, spin], n * 4);
      n++;
    },
    end() {
      geo.instanceCount = n;
      a.needsUpdate = b.needsUpdate = true;
    },
  };
}
const billows = (seed, n, w, d) => {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.4;
    const q = Math.sqrt(i / n);
    return [Math.cos(a) * q * w * 0.6, (r() - 0.3) * 0.5, Math.sin(a) * q * d * 0.55, w * (0.85 - q * 0.35), r()];
  });
};

export const TALES = {};
const tell = (id, name, line, lore) => {
  TALES[id] = { id, name, line, lore };
};
tell(
  'whistlers',
  'A Whistler caravan',
  'Patchwork wagons, trading stories as readily as goods. They say the world is an unfinished tale, and they are out collecting the rest of it.',
  'whistlers',
);
tell(
  'navy',
  'A Triton of the Crystal Navy',
  'Aether crystal hums along her hull. One gun from a ship like this can level a harbor.',
  'crystal-navy',
);
tell(
  'riverrats',
  'Riverrats',
  'Broadfeet of the Rivermire, working the rivers from town to town with everything they own aboard. There is always a bigger fish. They keep well clear of T’Arhriel.',
  'riverkin',
);
tell(
  'pirates',
  'A Saltlick free ship',
  'No flag any court would recognize. To her crew the ship is a living soul, and she has been following somebody.',
  'saltlicks',
);
tell(
  'voyage',
  'The Last Voyage',
  'One lantern, one sail, bearing west with no intention of coming back. Somewhere out there is the Horizon’s End.',
  'horizons-end-creed',
);
tell(
  'drowned',
  'The Drowned Men',
  'They gave up the horizon, and the sea kept them. The lamps are lit. Nobody is holding them.',
  'horizons-end-creed',
);
tell('whale', 'A Cloud Whale', 'Some clouds are only weather. This one is looking at you.', 'cloud-whales');
tell(
  'manmaru',
  'Manmaru al’Kaeru',
  'The roundest of the arch-wyrds, adrift on his cloud with a pipe. Wherever the Fat One sits down, the harvest is good.',
  'manmaru',
);
tell(
  'koke',
  'Koke Gashira',
  'Not a hill. Old Mosshead opened his eyes, decided you were not a matter of mountains, and went back to sleep.',
  'koke-gashira',
);
tell(
  'hvita',
  'Hvitabjorn',
  'When he wakes, winter comes. Keep your stores full, and turn no one away from your fire.',
  'hvitabjorn',
);
tell(
  'kudaa',
  'Kudaa',
  'Seen rarely, always at a distance, and remembered for a lifetime. Look at what is growing where he walked.',
  'kudaa',
);
tell(
  'raythe',
  'Raythe',
  'The monster that keeps the other monsters in line. He is just past the edge of the firelight, and that is the safest place he could be.',
  'raythe',
);
tell(
  'whims',
  'The Eight Whims',
  'Eight dogs, eight kerchiefs, going somewhere cheerful. If one follows you home, it was not a stray.',
  'eight-whims',
);
tell('ingonyame', 'Ingonyame', 'The king eats first, and stands between the pride and every danger.', 'ingonyame-wyrd');
tell(
  'hisui',
  'Hisui no Mikami',
  'It came up through solid stone, looked at you, and went back down as if the mountain were water. The Dova will not say its name.',
  'hisui-no-mikami',
);
tell(
  'glasswalker',
  'A Glasswalker',
  'One of the Al’Mori-kai, crystal from claw to sting. It slips beneath the glass as if the desert were water.',
  'glasswalkers',
);
tell('otsukimi', 'Otsukimi', 'There was a mask. You are nearly sure there was a mask. Do you still have your name?', 'otsukimi');
tell(
  'kooshroo',
  'Kooshroo and his messengers',
  'Every wind is his breath, and every bird carries his word. Whistle your thanks when the wind turns fair.',
  'kooshroo',
);
tell(
  'furies',
  'The Furies of the storm',
  'They were muses once. Now they are at war with the birds for the sky over Stormheath.',
  'muses',
);
tell(
  'wyldwalker',
  'A Wyldwalker',
  'A hundred feet tall and walking slowly in the mist. The last people to see one this close were standing under it.',
  'wyldwalkers',
);
tell(
  'gentleman',
  'The gentleman in white',
  'He tipped his hat. He is always very polite. Do not look at him in a puddle.',
  'gentleman-in-white',
);
tell(
  'lamplighters',
  'Lamplighters',
  'Two lanterns on a road where nobody has business at night. They have come to look at something strange.',
  'lamplighters',
);
tell('luck', 'The Lady of Luck', 'Two green stars on the water, and none in the sky above it. Somebody laughed.', 'lady-of-luck');
tell(
  'aton',
  'Lights below the waves',
  'Streets, perhaps, a very long way down. No Gill who has left the water can recall the way home.',
  'gill',
);
tell(
  'griffons',
  'Thunderstrikers on patrol',
  'Griffon and rider, wheeling over Dimans. They share a name that neither will tell you.',
  'thunderstrikers',
);
tell(
  'troubadour',
  'The Troubadour',
  'He plays the same few bars and stops where the song runs out. Be wary of the tune.',
  'the-troubadour',
);
tell(
  'kokkemi',
  'A Kokkemi',
  'Stacked stones and moss, set where the roads cross so that something very old knows it is remembered. Never topple one.',
  'kokkemi',
);
tell(
  'duel',
  'An honor duel',
  'The right of every person in the High Kingdom, whatever their standing. Somebody said something about somebody’s boots.',
  'honor-duels',
);
tell(
  'mushrooms',
  'A ring of mushrooms',
  'They have come up over an old grave from the War of Petals. Heriodod has been here, and the dead are at peace.',
  'heriodod',
);

tell(
  'exions',
  'The last gardener of T’Arhriel',
  'An Exion, tending the one ash tree that lived. Its leaves are still veined with gold. It was here before the fire, and in all this time nobody else has come. Provide. Preserve. Protect.',
  'exions',
);
tell(
  'heartrunner',
  'A Heartrunner',
  'It stopped, listened to your heart, and knew exactly what you meant by coming here. Then it ran.',
  'heartrunner',
);
tell(
  'shades',
  'Shades',
  'Smoke in the shape of people, over ground where the dead were never tended. Do not meet their eyes.',
  'shades',
);
tell(
  'sabers',
  'A Saber Corps pair',
  'Two hunters, never one. That way there is always somebody to watch your back.',
  'saber-corps',
);
tell(
  'yellowhats',
  'The Yellowhat Militia',
  'Patrolling the North Road in hats the color of the sun. They are entirely serious about it.',
  'yellowhats',
);
tell('nightfangs', 'Nightfangs on a trail', 'Three hunters, one lantern, and tracks you would rather not measure.', 'nightfangs');
tell(
  'wyrm',
  'A Black Wyrm',
  'A slug with metal teeth. It is worse than it sounds. If it calls for help, do not answer.',
  'black-wyrm',
);
tell(
  'ragtails',
  'The Ragtails’ camp',
  'Patched tents, a full pot and no opinions about your shoes. They would like to be left alone, but there is a spare bowl.',
  'ragtails',
);
tell(
  'veyra',
  'The horse that runs a town',
  'Lady Veyra rode it home across the Glass Wastes. It glowed then, too. The townsfolk say its rulings are fair.',
  'lady-veyra',
);
tell(
  'grimm',
  'The manor of Basten Grimm',
  'Burned from the inside out. The marks on the study floor have not gone cold.',
  'basten-grimm',
);
tell(
  'festival',
  'The Festival of Verdant Growth',
  'The points are being counted. That is this year’s largest pumpkin, and three families are not speaking.',
  'central-committee',
);
tell(
  'rose',
  'A red rose',
  'One bush, in the cloister of a monastery nobody admits to visiting. Never wear one by mistake.',
  'red-rose',
);
tell(
  'muse',
  'A painter and a Muse',
  'He thinks the light off the cliffs is doing all the work. The one at his shoulder is trying not to laugh.',
  'muses',
);
tell(
  'challenge',
  'The Challenge',
  'The clans have made a ring of stones. The last one standing is King of the Beasts.',
  'the-challenge',
);
tell(
  'wytch',
  'An Echowytch at the blue water',
  'She is watching something that has not happened yet, and she has just seen you in it.',
  'wytches',
);
tell(
  'azure',
  'A sailor with an azure cigarette',
  'It smells of citrus, and the smoke is blue. He will tell you where the flowers grow if you do not ask twice.',
  'azure-cigarettes',
);

/** Where the finds that never move are kept: the nearest open, level ground to each, clear of roads and towns. */
const PART = {
  kudaa: 2.3,
  hvita: 2.3,
  raythe: 1.7,
  wyldwalker: 2,
  otsukimi: 1.5,
  manmaru: 1.9,
  nightfangs: 1.2,
  heartrunner: 1.3,
  shades: 1.2,
  wytch: 0.9,
  azure: 0.9,
  gentleman: 0.9,
  troubadour: 0.9,
  lamplighters: 1,
  ragtails: 1.4,
  riverrats: 1.1,
  grimm: 1.3,
  wyrm: 1.7,
  sabers: 0.9,
  yellowhats: 1,
  kokkemi: 1,
  whims: 1.3,
  whistlers: 1,
};
export function findSites(places, roadData, valley) {
  const P = Object.fromEntries(places.map((p) => [p.id, p]));
  const at = (id, dx, dz) => [P[id].x + dx, P[id].z + dz];
  const lines = [];
  for (const { p, sea } of roadData)
    if (!sea)
      for (let i = 2; i < p.length; i += 2)
        for (let t = 0; t < 1; t += 0.25) lines.push([p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t]);
  const want = {
    mushrooms: [84.5, 99.5, 0.8],
    wyrm: [88, 142, 1.2],
    ragtails: [...at('fleabite', -3.6, -2.6), 1.3],
    veyra: [...at('valego', 5, 5), 1.2],
    grimm: [...at('grimfort', -4.2, -2.2), 1.2],
    festival: [...at('fivepoints', 3.4, 2), 1.6],
    rose: [139, 104, 1.1],
    challenge: [...at('nyumbani', 4.2, 3.2), 1.35],
    wytch: [...at('hirdwell', 3.2, 2.4), 0.9],
    azure: [...at('valego', -1.5, 3.6), 1.1],
    duel: [121.5, 98.5, 0.8],
    kok0: [101.5, 92.6, 0.4],
    kok1: [47.2, 80.5, 0.4],
    kok2: [237.5, 91.8, 0.4],
    kok3: [298.5, 66.5, 0.4],
  };
  const out = {};
  for (const [id, [x, z, R]] of Object.entries(want)) {
    let best = null;
    let low = 9;
    for (let r = 0; r < 9; r += 0.4)
      for (let i = 0; i < 14; i++) {
        const a = i * 0.449 + r;
        const X = x + Math.cos(a) * r;
        const Z = z + Math.sin(a) * r;
        const h = heightAt(X, Z);
        if (
          h < 0.16 ||
          h > 4 ||
          places.some((p) => Math.hypot(p.x - X, p.z - Z) < p.r + R + 0.5) ||
          Math.hypot(X - valley[0], Z - valley[1]) < 5 ||
          lines.some((l) => Math.hypot(l[0] - X, l[1] - Z) < R + 0.15) ||
          Object.values(out).some((o) => Math.hypot(o[0] - X, o[1] - Z) < o[2] + R + 1)
        )
          continue;
        let lo = h;
        let hi = h;
        for (let j = 0; j < 8; j++) {
          const q = heightAt(X + Math.cos(j * 0.785) * R * 0.8, Z + Math.sin(j * 0.785) * R * 0.8);
          lo = Math.min(lo, q);
          hi = Math.max(hi, q);
        }
        if (lo < 0.11) continue;
        const c = hi - lo + r * 0.035;
        if (c < low) {
          low = c;
          best = [X, Z, R];
        }
      }
    out[id] = best || [x, z, R];
  }
  {
    const t = P.tarhriel;
    let best = [t.x + 4, t.z];
    let hi = 9;
    for (let i = 0; i < 40; i++)
      for (const R of [4.0, 4.4, 4.8]) {
        const a = (i / 40) * T;
        const x = t.x + Math.cos(a) * R;
        const z = t.z + Math.sin(a) * R * 0.85;
        const h = heightAt(x, z);
        const s = Math.abs(heightAt(x + 0.4, z) - h) + Math.abs(heightAt(x, z + 0.4) - h) + Math.abs(heightAt(x - 0.4, z) - h);
        if (h > 0.22 && s < hi && Math.sin(a) > 0.1) {
          hi = s;
          best = [x, z];
        }
      }
    out.exion = [...best, 1.0];
  }
  return out;
}

export function makeLiving(scene, roads, places, valley, sites, rivers) {
  living.px = { value: 1 };
  const near = (x, z, a, b, R) => Math.hypot(x - a, z - b) < R;
  const dry = (x, z) =>
    heightAt(x, z) > 0.15 &&
    heightAt(x, z) < 2.4 &&
    !places.some((p) => near(x, z, p.x, p.z, p.r + 0.6)) &&
    !near(x, z, ...valley, 4) &&
    gentle(x, z);
  const sea = (x, z) => heightAt(x, z) < -0.45;
  const steep = (x, z, e = 0.5) =>
    Math.max(Math.abs(heightAt(x + e, z) - heightAt(x - e, z)), Math.abs(heightAt(x, z + e) - heightAt(x, z - e))) / (2 * e);
  const gentle = (x, z) => steep(x, z) < 0.42 && steep(x, z, 1.1) < 0.42;
  const over = (x, z, R) => {
    let h = Math.max(heightAt(x, z), 0);
    for (let i = 0; i < 8; i++)
      for (const q of [0.5, 1]) h = Math.max(h, heightAt(x + Math.cos(i * 0.785) * R * q, z + Math.sin(i * 0.785) * R * q));
    return h;
  };
  const all = [];
  const add = (id, o) => {
    const g = new THREE.Group();
    (Array.isArray(o.mesh) ? o.mesh : [o.mesh]).forEach((m) => m && g.add(m));
    if (o.soft)
      g.traverse((m) => {
        if (m.isMesh) {
          m.material = carved(true, o.soft, !!m.userData.size);
          m.renderOrder = 6;
        }
      });
    if (o.inner) g.add(o.inner);
    scene.add(g);
    if (id !== 'voyage') for (let i = 0; i < 140; i++) o.walk.step(0.12);
    all.push({ id, g, lift: 0, show: 0, cycle: null, glint: '#ffd9a0', gs: 1, view: 62, find: 27, ...o });
    return all[all.length - 1];
  };
  const S = (l) => new Set(l.split(' '));

  const P = (name, o) => sculpt(name, o);
  const put = (m, x, z, dx, dz, lift = 0) => {
    m.position.set(x, heightAt(x, z) + lift, z);
    if (dx !== undefined) m.rotation.y = Math.atan2(-dz, dx);
    return m;
  };
  /** A little scene standing in one place: the people put there by `build`, the scenery laid by `lay_`. */
  const scene_ = (id, x, z, o, lay_, build) => {
    const g = new THREE.Group();
    const y = heightAt(x, z);
    g.position.set(x, y, z);
    const at = (name, dx, dz, turn = 0, q = {}) => {
      const m = P(name, { still: true, ...q });
      m.position.set(dx, heightAt(x + dx, z + dz) - y + (q.lift || 0), dz);
      m.rotation.y = turn;
      g.add(m);
      return m;
    };
    const tick = build(at, g);
    if (lay_) g.add(lay(lay_, x, z, true));
    return add(id, {
      mesh: null,
      inner: g,
      walk: still(x, z),
      view: 50,
      find: 21,
      gs: 0.5,
      ...o,
      pose(q, c, dt) {
        g.scale.setScalar(q.lift);
        tick?.(U.uTime.value, c, dt);
      },
    });
  };

  // Whistlers keep to the edges: the frontier in the west, the Pridelands road in the south
  for (const [start, allow, seed] of [
    ['oldtower', 'oldtower blackvale rivers-end briarhall tarliegh-hold dagger-rock the-bend greenmouth hope', 11],
    ['kolkhan', 'kolkhan nyumbani mercielo tsengal zypros shazzael-mabad freeport', 12],
  ]) {
    const w = follow(roads, start, S(allow), false, 0.5, seed);
    const cars = [0, 1, 2].map((i) => P(`wagon${(i + seed) % 3}`, { scale: 1.4 }));
    const horses = [0, 1, 2].map((i) => P(['horse_bay', 'horse_grey', 'horse_dun'][(i + seed) % 3], { scale: 0.8 }));
    const folk = [0, 1, 2, 3].map((i) => P(`whistler${i}`));
    const fire = one('camp/fire');
    add('whistlers', {
      mesh: [...cars, ...horses, ...folk, fire],
      walk: w,
      glint: '#ffc56a',
      gs: 1.1,
      free: true,
      camp: () => U.uNight.value > 0.6,
      pose(o) {
        const camp = o.camp();
        const c = w.pos;
        cars.forEach((m, i) => {
          const p = camp
            ? c.clone().add(new THREE.Vector3(Math.cos(i * 2.1 + 0.6) * 0.95, 0, Math.sin(i * 2.1 + 0.6) * 1.25))
            : back(w, 0.8 + i * 1.72);
          const f = camp ? c : back(w, i * 1.72 + 0.3);
          const dx = f.x - p.x;
          const dz = f.z - p.z;
          const t = camp ? 1.57 : 0;
          put(m, p.x, p.z, dx, dz);
          m.rotation.y += t;
          const h = horses[i];
          const q = camp
            ? c.clone().add(new THREE.Vector3(Math.cos(i * 0.5 + 4.6) * 1.35, 0, Math.sin(i * 0.5 + 4.6) * 1.75))
            : back(w, i * 1.72);
          const r = camp ? q.clone().add(new THREE.Vector3(1, 0, i)) : i ? back(w, i * 1.72 - 0.3) : q.clone().add(w.dir);
          put(h, q.x, q.z, r.x - q.x, r.z - q.z);
        });
        folk.forEach((m, i) => {
          m.visible = camp;
          const a = i * 1.45 + 0.3;
          const x = c.x + Math.cos(a) * 0.42;
          const z = c.z + Math.sin(a) * 0.42;
          put(m, x, z, c.x - x, c.z - z);
        });
        fire.visible = camp;
        put(fire, c.x, c.z);
      },
    });
  }
  const caravan = all[0].walk;
  // Ships keep to the lanes
  const bob = (o) => {
    const m = o.g.children[0];
    const t = U.uTime.value;
    const q = o.walk.pos;
    const d = o.walk.dir;
    const open = [-0.45, 0, 0.45].every((k) => heightAt(q.x + d.x * k, q.z + d.z * k) < -0.02);
    o.out = clamp((o.out ?? +open) + (open ? 0.02 : -0.05), 0, 1);
    m.position.set(o.walk.pos.x, -0.015 + Math.sin(t * 1.2 + o.walk.pos.x) * 0.02, o.walk.pos.z);
    m.rotation.set(
      Math.sin(t * 0.9 + o.walk.pos.z) * 0.06,
      Math.atan2(-o.walk.dir.z, o.walk.dir.x),
      Math.sin(t * 1.1 + 1) * 0.03,
    );
  };
  for (const [st, seed] of [
    ['meren', 21],
    ['highwater', 22],
  ])
    add('navy', {
      mesh: P('ship_triton'),
      walk: follow(
        roads,
        st,
        S('meren highwater salarez saltcross-junction cicero caervaryn thorngate wakesport'),
        true,
        0.7,
        seed,
      ),
      glint: '#7fd8ff',
      pose: bob,
      free: true,
    });
  for (const [st, al, kind, seed] of [
    ['cicero', 'cicero thorngate mercielo freeport zypros tsengal meren', 'ship_merchant', 23],
    ['haesan', 'haesan palace-of-dawn jaitan', 'ship_east', 24],
    ['port-artorious', 'port-artorious fishguts greenmouth hyaro aurikaar dunwick-point', 'ship_merchant', 25],
  ]) {
    const o = add(null, { mesh: P(kind), walk: follow(roads, st, S(al), true, 0.55, seed), pose: bob, free: true, plain: true });
    o.glint = null;
  }
  // Riverrats: poling up and down the rivers of the High Kingdom from town to town, and sailing the lake between. They go round T'Arhriel.
  const poled = (flat, seed, flip) => {
    const r = rng(seed);
    const c = new THREE.CatmullRomCurve3(
      Array.from({ length: flat.length / 2 }, (_, i) => new THREE.Vector3(flat[i * 2], 0, flat[i * 2 + 1])),
    );
    const L = c.getLength();
    const pos = new THREE.Vector3();
    const dir = new THREE.Vector3(1, 0, 0);
    let u = r();
    let way = flip;
    let rest = 0;
    c.getPointAt(u, pos);
    return {
      pos,
      dir,
      trail: [],
      step(dt) {
        if (rest > 0) {
          rest -= dt;
          return;
        }
        u += (way * dt * 0.22) / L;
        if (u > 0.985 || u < 0.015) {
          u = clamp(u, 0.015, 0.985);
          way *= -1;
          rest = 3 + r() * 5;
        }
        const a = c.getPointAt(u);
        const b = c.getPointAt(clamp(u + way * 0.006, 0, 1));
        const d = b.sub(a);
        if (d.lengthSq() > 1e-8) dir.lerp(d.normalize(), Math.min(1, dt * 1.6)).normalize();
        let w = 0.09;
        while (w > 0.01 && heightAt(a.x - dir.z * (w + 0.08), a.z + dir.x * (w + 0.08)) > -0.05) w -= 0.02;
        pos.set(a.x - dir.z * w, 0, a.z + dir.x * w);
      },
    };
  };
  const afloat = (o) => {
    const m = o.g.children[0];
    const t = U.uTime.value;
    const q = o.walk.pos;
    m.position.set(q.x, 0.002 + Math.sin(t * 1.6 + q.x * 3) * 0.006, q.z);
    m.rotation.set(Math.sin(t * 1.1 + q.z) * 0.035, Math.atan2(-o.walk.dir.z, o.walk.dir.x), Math.sin(t * 1.3 + 1) * 0.02, 'YXZ');
  };
  [
    ['oraci', 0],
    ['oraci', 2],
    ['rivermire', 0],
    ['rivermire', 2],
    ['rivermire', 0],
    ['highfast', 2],
    ['highfast', 0],
    ['briar', 2],
    ['briar', 0],
    ['port', 2],
  ].forEach(([k, b], i) =>
    add('riverrats', {
      mesh: P(`riverboat${b}`),
      walk: poled(rivers[k], 300 + i, i % 2 ? 1 : -1),
      glint: i % 5 ? null : '#ffc56a',
      gs: 0.5,
      pose: afloat,
      free: true,
      view: 70,
      find: 24,
    }),
  );
  for (const [st, sd] of [
    ['dewrun', 311],
    ['the-bend', 312],
    ['laketown', 313],
  ])
    add('riverrats', {
      mesh: P('riverboat1'),
      walk: follow(roads, st, S('dewrun laketown the-bend dagger-rock'), true, 0.34, sd),
      glint: null,
      pose(o) {
        bob(o);
        o.g.children[0].position.y += 0.012;
      },
      free: true,
      view: 70,
      find: 24,
    });
  add('pirates', {
    mesh: P('ship_pirate'),
    walk: follow(
      roads,
      'flotsam',
      S('flotsam jetsam undertow blackstone brittletide sirens-rest horizons-end freeport'),
      true,
      0.75,
      26,
    ),
    glint: '#ff7a4a',
    pose: bob,
    free: true,
  });
  add('voyage', {
    mesh: P('ship_last'),
    walk: (() => {
      const w = still(9, 118);
      let t = 0;
      return {
        ...w,
        step(dt) {
          t = (t + dt * 0.0035) % 1;
          w.pos.set(9.5 - t * 7.5, 0, 119 - t * 26 + Math.sin(t * 9));
          w.dir.set(-0.35, 0, -1).normalize();
          w.fade = smooth(0, 0.06, t) * (1 - smooth(0.86, 1, t));
        },
      };
    })(),
    glint: '#fff0c0',
    pose: bob,
    cycle: [420, 0.8, 40],
  });
  add('drowned', {
    mesh: P('ship_drowned'),
    walk: roam([180, 142, 5, 18], 0.45, 28, sea),
    glint: '#7dffd0',
    pose(o) {
      bob(o);
      const p = o.walk.pos;
      const t = U.uTime.value;
      for (let i = 0; i < 7; i++)
        air.puff(
          p.x + Math.cos(i * 0.9 + t * 0.06) * 0.9,
          0.52,
          p.z + Math.sin(i * 0.9 + t * 0.06) * 0.7,
          1.15,
          0.7,
          0.2 * o.on,
          i * 0.14,
        );
    },
    night: true,
  });
  // Ordinary clouds, and one that is not
  const air = vapour(scene, 420);
  const clouds = Array.from({ length: 13 }, (_, i) => {
    const r = rng(i + 90);
    return {
      x: r() * WORLD.w,
      y: 9 + r() * 4,
      z: r() * WORLD.d,
      v: 0.2 + r() * 0.25,
      s: 0.9 + r() * 0.7,
      puffs: billows(i + 40, 9, 6 + r() * 4, 4 + r() * 2.5),
    };
  });
  const gloom = billows(44, 26, 9, 6);
  const squallPuffs = billows(61, 13, 7, 5);
  add('whale', {
    mesh: P('whale', { soft: 0.72 }),
    walk: roam([75, 85, 50, 45], 0.5, 31),
    glint: '#eaf4ff',
    gs: 1.3,
    alt: 3.8,
    view: 400,
    free: true,
    find: 30,
    pose(o) {
      const m = o.g.children[0];
      const t = U.uTime.value;
      const p = o.walk.pos;
      const d = o.walk.dir;
      o.fly = (o.fly ?? 4) + (Math.max(3.4, over(p.x, p.z, 3.4) + 1.9) - (o.fly ?? 4)) * 0.02;
      m.position.set(p.x, o.fly + Math.sin(t * 0.4) * 0.3, p.z);
      m.rotation.set(0, Math.atan2(-d.z, d.x), Math.sin(t * 0.4 + 1) * 0.07);
      for (let i = 0; i < 10; i++) {
        const u = (i / 9 - 0.6) * 6.2;
        const w = Math.sin(i * 2.3 + t * 0.1) * 0.6;
        air.puff(
          m.position.x + d.x * u - d.z * w,
          m.position.y - 0.35 + Math.sin(i * 1.9) * 0.25,
          m.position.z + d.z * u + d.x * w,
          2.7 - Math.abs(i - 5) * 0.2,
          1,
          0.3 * o.on,
          i * 0.13 + t * 0.003,
        );
      }
    },
  });
  add('manmaru', {
    mesh: P('manmaru'),
    walk: roam([300, 80, 17, 38], 0.42, 32),
    alt: 1.8,
    glint: '#c9f08a',
    pose(o) {
      const m = o.g.children[0];
      const t = U.uTime.value;
      const p = o.walk.pos;
      const y = (o.fly = (o.fly ?? 2) + (over(p.x, p.z, 1.0) + 1.0 - (o.fly ?? 2)) * 0.03) + Math.sin(t * 0.8) * 0.12;
      m.position.set(p.x, y, p.z);
      m.rotation.y = -1.0 + Math.sin(t * 0.3) * 0.5;
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + t * 0.05;
        const r = 0.2 + (i % 3) * 0.28;
        air.puff(p.x + Math.cos(a) * r, y + 0.06, p.z + Math.sin(a) * r * 0.8, 1.25 - (i % 3) * 0.2, 1, 0.55 * o.on, i * 0.11);
      }
      for (let i = 0; i < 4; i++) {
        const f = (t * 0.16 + i * 0.25) % 1;
        air.puff(
          p.x + Math.cos(m.rotation.y) * 0.68 + f * 0.3,
          y + 1.0 + f * 0.9,
          p.z - Math.sin(m.rotation.y) * 0.68,
          0.12 + f * 0.4,
          0.95,
          0.5 * (1 - f) * o.on,
          f,
        );
      }
    },
    cycle: [380, 0.5, 0],
  });
  const koke = P('koke');
  const eyes = [-1, 1].map((s) => {
    const e = lay((k) => k.add('koke/eye', -0.022, -0.075));
    e.position.set(0.675, 2.5, s * 0.207);
    koke.add(e);
    return e;
  });
  add('koke', {
    mesh: koke,
    walk: still(297.2, 37.3),
    glint: '#a8c97a',
    gs: 0.8,
    pose(o, c) {
      const p = o.walk.pos;
      koke.position.set(p.x, heightAt(p.x, p.z) - 0.1, p.z);
      koke.rotation.y = -1.25;
      koke.scale.setScalar(1 + Math.sin(U.uTime.value * 0.5) * 0.01);
      const w = smooth(34, 20, c);
      eyes.forEach((e) => e.scale.set(1, 0.05 + w * 0.95 * (Math.sin(U.uTime.value * 0.37) > 0.985 ? 0.05 : 1), 1));
    },
  });
  const snow = fall(420, 5.5, 5, '#eef4ff', 2.6, 1.6, 0.5);
  add('hvita', {
    mesh: [P('hvitabjorn'), snow],
    walk: roam([255, 23, 38, 12], 0.34, 34, (x, z) => heightAt(x, z) > 0.12 && heightAt(x, z) < 3 && z < 38 && gentle(x, z)),
    glint: '#dff0ff',
    gs: 1.4,
    cycle: [460, 0.55, 80],
    pose: walkPose,
    weather: snow,
  });
  const bloom = trailMarks(
    scene,
    90,
    [0, 1, 2].map((i) => heap((k) => k.add(`kudaa/bloom${i}`))),
  );
  add('kudaa', {
    mesh: P('kudaa'),
    walk: roam([146, 95, 16, 17], 0.4, 35, dry),
    glint: '#c8ff8a',
    cycle: [330, 0.5, 120],
    pose: walkPose,
    marks: bloom,
  });
  add('raythe', {
    mesh: P('raythe'),
    walk: {
      pos: new THREE.Vector3(),
      dir: new THREE.Vector3(1, 0, 0),
      trail: [],
      step() {
        const c = caravan.pos;
        const t = U.uTime.value * 0.05;
        for (let i = 0; i < 12; i++) {
          const a = t + i * 0.5;
          const x = c.x + Math.cos(a) * 2.9;
          const z = c.z + Math.sin(a) * 2.9;
          if (heightAt(x, z) > 0.12) {
            const q = new THREE.Vector3(x, 0, z);
            if (this.pos.lengthSq()) {
              this.dir.lerp(q.clone().sub(this.pos).setY(0).normalize(), 0.05).normalize();
              this.pos.lerp(q, 0.02);
            } else this.pos.copy(q);
            return;
          }
        }
      },
    },
    glint: '#ff5a48',
    gs: 0.7,
    night: true,
    pose: walkPose,
  });
  const dogs = Array.from({ length: 8 }, (_, i) => P(`whim${i}`));
  add('whims', {
    mesh: dogs,
    walk: follow(
      roads,
      'appleton',
      S('appleton fivepoints sunhold persimmon-crossing highwater caervaryn fleabite free-camp'),
      false,
      0.62,
      37,
    ),
    glint: '#ffd1e6',
    cycle: [300, 0.55, 30],
    pose(o) {
      dogs.forEach((d, i) => {
        const p = back(o.walk, i * 0.34);
        const f = i ? back(o.walk, i * 0.34 - 0.25) : p.clone().add(o.walk.dir);
        const n = ((i % 2) - 0.5) * 0.3;
        put(d, p.x + n, p.z, f.x - p.x, f.z - p.z, Math.abs(Math.sin(U.uTime.value * 5.6 + i)) * 0.025);
      });
    },
  });
  const lion = P('ingonyame');
  const herd = ['antelope', 'buffalo', 'antelope', 'buffalo', 'antelope'].map((n) => P(n, { still: true }));
  add('ingonyame', {
    mesh: [lion, ...herd],
    walk: roam([236, 143, 26, 10], 0.3, 38, dry),
    glint: '#ffc24a',
    cycle: [360, 0.55, 200],
    pose(o) {
      const p = o.walk.pos;
      put(lion, p.x, p.z, o.walk.dir.x, o.walk.dir.z);
      herd.forEach((h, i) => {
        const a = i * 1.1 + 0.7;
        const x = p.x + Math.cos(a) * 1.9;
        const z = p.z + Math.sin(a) * 1.9;
        const to = new THREE.Vector3(x, heightAt(x, z), z);
        if (h.position.distanceToSquared(to) > 30) h.position.copy(to);
        else h.position.lerp(to, 0.02);
        h.position.y = heightAt(h.position.x, h.position.z);
        h.rotation.set(0, Math.atan2(h.position.z - p.z, p.x - h.position.x), -0.16, 'YXZ');
      });
    },
  });
  // The Jade Serpent lives under the Jadestone. Now and then it breaks the surface, looks about, and goes back down.
  {
    const N = 40;
    const LONG = 9;
    const spine = {
      uSpine: { value: Array.from({ length: N }, () => new THREE.Vector3(0, -20, 0)) },
      uSide: { value: new THREE.Vector3(0, 0, 1) },
      uLong: { value: LONG },
    };
    const body = P('hisui_long', { spine });
    const head = P('hisui_head');
    const r = rng(39);
    const rubble = [0, 1].map((n) => {
      const m = lay((k) => k.add('hisui/rubble', 0, 0, 0, n * 2.2));
      m.userData.keep = 1;
      return m;
    });
    body.frustumCulled = head.frustumCulled = false;
    const ARC = [
      [-0.9, -13],
      [-0.55, -5],
      [-0.25, -1.2],
      [0.05, 0.5],
      [0.38, 1.9],
      [1.15, 2.95],
      [2.25, 3.05],
      [3.25, 2.1],
      [3.95, 0.6],
      [4.3, -1.2],
      [4.6, -5],
      [5, -14],
    ];
    const UP = 2.0;
    let curve = null;
    let total = 1;
    let from = 0;
    let t = -1;
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const w = { pos: new THREE.Vector3(294, 0, 45), dir: new THREE.Vector3(1, 0, 0), trail: [], fade: 0, rise: 0 };
    const choose = () => {
      for (let i = 0; i < 400; i++) {
        const a = r() * T;
        const d = Math.sqrt(r());
        const x = 292.5 + Math.cos(a) * d * 8;
        const z = 45 + Math.sin(a) * d * 7;
        const b = r() * T;
        const dx = Math.cos(b);
        const dz = Math.sin(b);
        const X = x + dx * 4.15;
        const Z = z + dz * 4.15;
        const h0 = heightAt(x, z);
        const h1 = heightAt(X, Z);
        if (
          h0 < 0.9 ||
          h1 < 0.7 ||
          Math.abs(h1 - h0) > 1.3 ||
          Math.abs(dx) < 0.45 ||
          near(x, z, 297.2, 37.3, 5) ||
          near(X, Z, 297.2, 37.3, 5) ||
          places.some((p) => near(x, z, p.x, p.z, p.r + 2) || near(X, Z, p.x, p.z, p.r + 2))
        )
          continue;
        let fits = true;
        for (let q = 0.7; q < 3.6; q += 0.25) {
          const top = h0 + ((h1 - h0) * q) / 4.15 + Math.min(2.6, (q + 0.1) * 2.3, (4.2 - q) * 2.3);
          if (over(x + dx * q, z + dz * q, 0.35) > top - 0.45) {
            fits = false;
            break;
          }
        }
        if (!fits) continue;
        A.set(x, h0, z);
        B.set(X, h1, Z);
        curve = new THREE.CatmullRomCurve3(
          ARC.map(([u, y]) => new THREE.Vector3(x + dx * u, h0 + (h1 - h0) * clamp(u / 4.15, 0, 1) + y, z + dz * u)),
        );
        curve.arcLengthDivisions = 400;
        total = curve.getLength();
        from = 0;
        for (let u = 0; u < 1; u += 0.002)
          if (curve.getPointAt(u).y > h0 - 0.25) {
            from = u * total;
            break;
          }
        w.dir.set(dx, 0, dz);
        w.pos.set(x + dx * 2.1, 0, z + dz * 2.1);
        spine.uSide.value.set(-dz, 0, dx);
        return true;
      }
      return false;
    };
    w.step = (dt) => {
      t += dt * (t > 6.4 && t < 9.2 ? 0.055 : 1);
      w.clock = t;
      if (t < 0) {
        w.fade = 0;
        return;
      }
      if (!curve && !choose()) {
        t = -20;
        return;
      }
      w.fade = 1;
      const e = (a, b) => smooth(a, b, t);
      w.head =
        from -
        0.5 +
        4.4 * (1 - (1 - clamp((t - 1.6) / 4, 0, 1)) ** 3) +
        0.9 * e(5.6, 10.4) +
        Math.max(0, t - 9.6) * 1.75 * e(9.6, 11.6);
      w.look = (e(5.2, 6.6) - 2 * e(7.2, 8.6) + e(9, 10.2)) * 0.75;
      w.rise = e(0, 1.4);
      if (w.head - LONG > from + 9.6) {
        t = -(4 + r() * 5);
        curve = null;
        w.fade = 0;
      }
    };
    const X = new THREE.Vector3();
    const Y = new THREE.Vector3();
    const Z = new THREE.Vector3();
    const m4 = new THREE.Matrix4();
    const q0 = new THREE.Quaternion();
    add('hisui', {
      mesh: [body, head, ...rubble],
      walk: w,
      glint: '#5fe0a8',
      gs: 1.1,
      view: 78,
      find: 34,
      pose(o) {
        if (!curve) return;
        const now = U.uTime.value;
        const side = spine.uSide.value;
        const at = (s, out) => {
          curve.getPointAt(clamp(s / total, 0, 1), out);
          const a = clamp(out.y - heightAt(out.x, out.z), 0, 1);
          return out.addScaledVector(side, Math.sin(s * 0.95 - now * 1.1) * 0.2 * a);
        };
        for (let i = 0; i < N; i++) at(w.head - (i * LONG) / (N - 1), spine.uSpine.value[i]);
        body.position.set(0, 0, 0);
        body.userData.mid = w.pos;
        const p = spine.uSpine.value;
        X.copy(p[0]).sub(p[2]).normalize();
        Z.copy(side).addScaledVector(X, -X.dot(side)).normalize();
        Y.crossVectors(Z, X);
        head.position.copy(p[0]);
        head.quaternion.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
        q0.setFromAxisAngle(Y.set(0, 1, 0), w.look);
        head.quaternion.premultiply(q0);
        q0.setFromAxisAngle(Z, -0.5 * smooth(4.2, 5.6, t) * (1 - smooth(9.4, 10.8, t)));
        head.quaternion.premultiply(q0);
        for (const [m, c, on] of [
          [rubble[0], A, w.rise * (1 - smooth(0, 1, (w.head - LONG - from) / 1.5) * 0.9)],
          [rubble[1], B, smooth(from + 7.4, from + 8.6, w.head)],
        ]) {
          m.position.set(c.x, c.y - 0.22 * (1 - on), c.z);
          m.visible = on > 0.02;
          m.userData.size = Math.max(0.02, on);
        }
        const moving = t < 5.6 || t > 9.8;
        const puff = (c, k) => {
          for (let i = 0; i < 7; i++) {
            const f = (now * 0.45 + i * 0.143) % 1;
            const a = i * 2.4;
            air.puff(
              c.x + Math.cos(a) * (0.4 + f * 0.7),
              c.y + 0.1 + f * 0.8,
              c.z + Math.sin(a) * (0.4 + f * 0.7),
              0.5 + f * 1.1,
              0.82,
              k * 0.34 * (1 - f),
              f + i,
            );
          }
        };
        if (moving && w.head - LONG < from + 1) puff(A, o.lift);
        if (w.head > from + 7.6) puff(B, o.lift);
      },
    });
    void UP;
  }
  for (const [i, box] of [
    [0, [252, 82, 7, 9]],
    [1, [247, 95, 7, 6]],
  ])
    add('glasswalker', {
      mesh: P('glasswalker', { scale: i ? 0.78 : 1 }),
      walk: roam(box, 0.34, 41 + i * 3, (x, z) => heightAt(x, z) < 1.5 && dry(x, z)),
      glint: i ? null : '#aef4ff',
      view: 90,
      find: 28,
      pose(o) {
        walkPose(o);
        const t = U.uTime.value + i * 31;
        o.under = smooth(0.955, 0.998, Math.sin(t * 0.1)) * (1 - (o.call || 0));
        o.g.children[0].position.y -= 1.5 * o.under;
        o.out = 1 - o.under * 0.5;
      },
    });
  let gone = 0;
  const mask = P('otsukimi');
  add('otsukimi', {
    mesh: mask,
    walk: roam([222, 40, 14, 12], 0.22, 42, dry),
    glint: '#d3b4ff',
    night: true,
    find: 22,
    pose(o, c, dt) {
      gone = c < 5.5 ? Math.min(1, gone + dt * 0.5) : Math.max(0, gone - dt * 0.2);
      walkPose(o);
      mask.position.y += 0.08 + Math.sin(U.uTime.value * 1.1) * 0.05;
      mask.scale.setScalar(Math.max(0.001, 1 - gone));
      mask.rotation.y += gone * 5;
      const p = o.walk.pos;
      for (let i = 0; i < 6 && gone > 0.02; i++)
        air.puff(
          p.x + Math.cos(i + gone * 6) * gone,
          heightAt(p.x, p.z) + 0.3 + i * 0.12,
          p.z + Math.sin(i + gone * 6) * gone,
          0.7,
          0.35,
          0.6 * Math.sin(gone * 3.14),
          i * 0.2,
        );
    },
  });
  const birds = flock(26);
  add('kooshroo', {
    mesh: [birds.mesh, P('kooshroo')],
    walk: roam([168, 78, 100, 50], 1.5, 43),
    alt: 5,
    view: 90,
    glint: '#cfe0ff',
    gs: 0.8,
    cycle: [260, 0.6, 10],
    pose(o) {
      const c = o.g.children[1];
      const t = U.uTime.value;
      o.fly = (o.fly ?? 6) + (Math.max(5.2, over(o.walk.pos.x, o.walk.pos.z, 2.2) + 1.6) - (o.fly ?? 6)) * 0.03;
      c.position.set(o.walk.pos.x, o.fly + Math.sin(t * 0.6) * 0.3, o.walk.pos.z);
      c.rotation.set(Math.sin(t * 0.7) * 0.18, Math.atan2(-o.walk.dir.z, o.walk.dir.x), 0);
      birds.update(c.position, o.walk.dir, t);
    },
  });
  // The storm that Stormheath lives under
  const st = places.find((p) => p.id === 'storms-eye');
  const bolt = one('furies/bolt');
  const rain = fall(500, 5.2, 6.5, '#a9c4e6', 1, 9, 0.25, 0.34);
  const glow = new THREE.PointLight('#a8c8ff', 0, 26, 1.4);
  const fury = [0, 1, 2].map(() => P('fury'));
  let flash = 0;
  add('furies', {
    mesh: [bolt, rain, glow, ...fury],
    walk: roam([st.x + 1, st.z, 6, 3], 0.14, 44),
    glint: '#b8c8ff',
    gs: 1.6,
    alt: 7,
    free: true,
    view: 400,
    find: 32,
    pose(o, c, dt) {
      const p = o.walk.pos;
      const t = U.uTime.value;
      for (const [x, y, z, s, q] of gloom)
        air.puff(
          p.x + x + Math.sin(t * 0.05 + q * 9) * 0.5,
          8 + y,
          p.z + z,
          s,
          0.34 + flash * 0.5,
          (0.2 + 0.22 * smooth(14, 40, c)) * o.lift,
          q + t * 0.002,
        );
      rain.position.set(p.x, 1.4, p.z);
      rain.set(0.42);
      if (Math.random() < dt * 0.22) {
        flash = 1;
        bolt.position.set(p.x + (Math.random() - 0.5) * 5, 8, p.z + (Math.random() - 0.5) * 3);
        bolt.rotation.y = Math.random() * 6;
      }
      flash = Math.max(0, flash - dt * 3.2);
      bolt.visible = flash > 0.45;
      glow.position.set(bolt.position.x, 5, bolt.position.z);
      glow.intensity = flash * flash * 260;
      fury.forEach((f, i) => {
        const a = t * (0.5 + i * 0.12) + i * 2.1;
        const r = 2.2 + Math.sin(t * 0.5 + i) * 1.2;
        const X = p.x + Math.cos(a) * r;
        const Z = p.z + Math.sin(a) * r;
        const keep = near(X, Z, st.x, st.z, 2.2) ? 5.6 : 0;
        f.userData.fly = (f.userData.fly ?? 6) + (Math.max(4.2, over(X, Z, 1.7) + 1.9, keep) - (f.userData.fly ?? 6)) * 0.05;
        f.position.set(X, f.userData.fly + 0.6 + Math.sin(t * 1.1 + i * 2) * 0.5, Z);
        f.rotation.set(Math.sin(t + i) * 0.2, -a - 1.57, -0.45, 'YXZ');
      });
    },
  });
  add('wyldwalker', {
    mesh: P('wyldwalker'),
    walk: roam([122, 24, 22, 7], 0.22, 47, (x, z) => heightAt(x, z) > 0.12 && heightAt(x, z) < 2.4 && gentle(x, z)),
    glint: '#d6e2d0',
    gs: 1.2,
    cycle: [540, 0.4, 300],
    pose(o) {
      walkPose(o);
      const p = o.walk.pos;
      const t = U.uTime.value;
      for (let i = 0; i < 8; i++)
        air.puff(
          p.x + Math.cos(i * 0.8 + t * 0.03) * 1.3,
          heightAt(p.x, p.z) + 0.35,
          p.z + Math.sin(i * 0.8 + t * 0.03) * 1.1,
          2.2,
          0.9,
          0.16 * o.lift,
          i * 0.13,
        );
    },
    view: 80,
  });
  const drizzle = fall(160, 1.3, 2.6, '#b8cbe0', 1, 6, 0.1, 0.2);
  const puddle = one('gentleman/puddle');
  add('gentleman', {
    mesh: [P('gentleman'), drizzle, puddle],
    walk: follow(roads, 'oldtower', S('oldtower blackvale rivers-end whitepine-hill caervaryn storms-eye'), false, 0.26, 48),
    glint: '#ffffff',
    gs: 0.7,
    cycle: [500, 0.35, 260],
    pose(o) {
      walkPose(o);
      const p = o.walk.pos;
      put(puddle, p.x, p.z, o.walk.dir.x, o.walk.dir.z, 0.01);
    },
    weather: drizzle,
    wa: 0.5,
  });
  add('lamplighters', {
    mesh: [P('lamplighter0'), P('lamplighter1')],
    walk: follow(roads, 'deepforge', S('deepforge fogs-end grimfort redfork port-artorious'), false, 0.3, 49),
    glint: '#ffd98a',
    night: true,
    pose(o) {
      o.g.children.forEach((m, i) => {
        const p = back(o.walk, i * 0.5);
        put(m, p.x, p.z + i * 0.12, o.walk.dir.x, o.walk.dir.z);
      });
    },
  });
  add('luck', {
    mesh: one('luck/stars'),
    walk: roam([186, 96, 6, 3.5], 0.1, 51, sea),
    glint: '#6affa0',
    gs: 0.8,
    night: true,
    pose(o) {
      const m = o.g.children[0];
      m.position.set(o.walk.pos.x, 0, o.walk.pos.z);
      m.rotation.y = U.uTime.value * 0.05;
    },
  });
  add('aton', {
    mesh: one('aton/lights'),
    walk: roam([178, 160, 4, 6], 0.05, 52, sea),
    glint: '#5ff0dc',
    gs: 0.7,
    cycle: [600, 0.5, 100],
    pose(o) {
      const m = o.g.children[0];
      m.position.set(o.walk.pos.x, Math.sin(U.uTime.value * 0.5) * 0.012 - 0.004, o.walk.pos.z);
    },
  });
  const di = places.find((p) => p.id === 'dimans');
  const gr = [0, 1, 2].map(() => P('griffon'));
  add('griffons', {
    mesh: gr,
    walk: still(di.x, di.z),
    glint: '#ffe2a8',
    gs: 0.7,
    alt: 10,
    free: true,
    pose() {
      gr.forEach((m, i) => {
        const t = U.uTime.value * 0.3 + i * 0.55;
        const r = 4.0 + i * 0.5;
        m.position.set(di.x + Math.cos(t) * r, 8.8 + Math.sin(t * 2 + i) * 0.5 + i * 0.3, di.z + Math.sin(t) * r);
        m.rotation.set(0.32, -t - 1.57, 0.06, 'YXZ');
      });
    },
  });
  add('troubadour', {
    mesh: P('troubadour'),
    walk: (() => {
      const w = follow(roads, 'espada', S('espada cicero adad valego tybus tikradi hamerat'), false, 0.22, 56);
      return w;
    })(),
    glint: '#c9a0ff',
    gs: 0.7,
    cycle: [340, 0.5, 150],
    pose: walkPose,
  });
  for (const k of ['kok0', 'kok1', 'kok2', 'kok3']) {
    const [X, Z] = sites[k];
    const x = X;
    add('kokkemi', {
      mesh: P('kokkemi'),
      walk: still(X, Z),
      glint: '#c9d8a0',
      gs: 0.55,
      view: 48,
      find: 22,
      pose(o) {
        put(o.g.children[0], X, Z);
        o.g.children[0].rotation.y = -1 + Math.sin(U.uTime.value * 0.2 + x) * 0.2;
      },
    });
  }
  // A roped square, somebody's coat on a stump, and the boots
  const du = sites.duel.slice(0, 2);
  const court = lay(
    (k) => {
      const Q = [
        [-0.44, -0.44],
        [0.44, -0.44],
        [0.44, 0.44],
        [-0.44, 0.44],
      ];
      Q.forEach(([X, Z], i) => {
        k.on('duel/post', X, Z, i);
        if (i === 2) return;
        const [A, B] = Q[(i + 1) % 4];
        k.add('duel/rope', (X + A) / 2, (k.g(X, Z) + k.g(A, B)) / 2, (Z + B) / 2, Math.atan2(Z - B, A - X), [0.88, 1, 1]);
      });
      k.on('duel/stump', 0.68, 0.22, 0.5);
    },
    ...du,
    true,
  );
  court.position.set(du[0], heightAt(...du), du[1]);
  const duel = [0, 1].map((i) => P(`duelist${i}`, { still: true }));
  add('duel', {
    mesh: [...duel, court],
    walk: still(...du),
    glint: '#ffe0c0',
    gs: 0.5,
    view: 48,
    find: 20,
    cycle: [280, 0.6, 90],
    pose() {
      const t = U.uTime.value;
      duel.forEach((m, i) => {
        const s = i ? 1 : -1;
        const a = t * 0.25;
        const r = 0.2 + Math.abs(Math.sin(t * 1.7 + i * 1.4)) * 0.07;
        put(m, du[0] + s * r * Math.cos(a), du[1] + s * r * Math.sin(a), -s * Math.cos(a), -s * Math.sin(a));
        m.rotation.y += Math.sin(t * 2.3 + i) * 0.15;
      });
    },
  });

  // ---- Finds from the old tales -------------------------------------------------------------
  {
    const [x, z] = sites.mushrooms;
    scene_(
      'mushrooms',
      x,
      z,
      { glint: '#e6b0d0' },
      (k) => {
        const r = rng(7);
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * T;
          const q = 0.5 + (r() - 0.5) * 0.1;
          const s = 0.72 + r() * 0.62;
          k.on(
            i % 3 === 2 ? 'mushrooms/small' : ['mushrooms/red', 'mushrooms/plum', 'mushrooms/ochre'][(r() * 3) | 0],
            Math.cos(a) * q,
            Math.sin(a) * q,
            i * 2.4,
            i % 3 === 2 ? 1 : s,
            0,
            0.92 + r() * 0.16,
          );
        }
        k.on('mushrooms/grave', 0, -0.02, 0.25);
      },
      () => {},
    );
  }
  scene_(
    'exions',
    ...sites.exion.slice(0, 2),
    { glint: '#ffd9a0', gs: 0.55, free: true },
    (k) => {
      k.on('exions/tree', 0, 0).on('exions/bed', 0, 0);
      const r = rng(9);
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4;
        const q = 0.38 + Math.sqrt(i / 16) * 0.42;
        k.on('exions/iris', Math.cos(a) * q, Math.sin(a) * q, a, 0.8 + r() * 0.4);
      }
    },
    (at) => {
      const m = at('exion', 0.55, 0.55, 2.4);
      return (t) => {
        m.rotation.z = Math.sin(t * 0.4) * 0.04;
      };
    },
  );
  add('heartrunner', {
    mesh: P('heartrunner'),
    walk: roam([151, 88, 10, 9], 0.5, 71, dry),
    glint: '#ff8a6a',
    gs: 0.7,
    cycle: [310, 0.55, 140],
    pose(o) {
      walkPose(o);
      o.g.children[0].position.y += Math.abs(Math.sin(U.uTime.value * 2.8)) * 0.05;
    },
  });
  const sh = [0, 1, 2].map(() => P('shade'));
  add('shades', {
    mesh: sh,
    walk: roam([90, 97, 9, 5], 0.16, 72, dry),
    glint: '#8a96ff',
    gs: 0.6,
    night: true,
    pose(o) {
      const p = o.walk.pos;
      const t = U.uTime.value;
      sh.forEach((m, i) => {
        const a = i * 2.1 + t * 0.12;
        const x = p.x + Math.cos(a) * 0.8;
        const z = p.z + Math.sin(a) * 0.8;
        put(m, x, z, -Math.sin(a), Math.cos(a), 0.1 + Math.sin(t + i) * 0.06);
        for (let j = 0; j < 4; j++)
          air.puff(
            x + Math.sin(t * 0.7 + j) * 0.12,
            heightAt(x, z) + 0.06 + j * 0.09,
            z + Math.cos(t * 0.6 + j) * 0.12,
            0.55,
            0.16,
            0.5 * o.lift,
            j * 0.2 + t * 0.02,
          );
      });
    },
  });
  add('sabers', {
    mesh: [P('saber0'), P('saber1')],
    walk: follow(roads, 'san-sorellia', S('san-sorellia ashfall storms-eye whitepine-hill silverhold'), false, 0.32, 73),
    glint: '#c8d4e0',
    gs: 0.6,
    cycle: [370, 0.5, 60],
    pose(o) {
      o.g.children.forEach((m, i) => {
        const p = back(o.walk, i * 0.34);
        put(m, p.x, p.z + (i - 0.5) * 0.16, o.walk.dir.x, o.walk.dir.z);
      });
    },
  });
  const yh = [0, 1, 0, 1].map((i) => P(`yellowhat${i}`));
  add('yellowhats', {
    mesh: yh,
    walk: follow(roads, 'sunhold', S('sunhold free-camp'), false, 0.3, 74),
    glint: '#ffd84a',
    gs: 0.7,
    cycle: [290, 0.6, 20],
    pose(o) {
      yh.forEach((m, i) => {
        const p = back(o.walk, (i >> 1) * 0.34);
        put(m, p.x + ((i % 2) - 0.5) * 0.2, p.z, o.walk.dir.x, o.walk.dir.z);
      });
    },
  });
  add('nightfangs', {
    mesh: [0, 1, 2].map((i) => P(`nightfang${i}`)),
    walk: roam([255, 34, 16, 6], 0.3, 75, dry),
    glint: '#ffb070',
    gs: 0.6,
    cycle: [400, 0.5, 220],
    pose(o) {
      o.g.children.forEach((m, i) => {
        const p = back(o.walk, i * 0.42);
        put(m, p.x, p.z + (i % 2) * 0.16, o.walk.dir.x, o.walk.dir.z);
      });
    },
  });
  {
    const [x, z] = sites.wyrm;
    scene_(
      'wyrm',
      x,
      z,
      { glint: '#c05a6a', cycle: [350, 0.6, 40] },
      (k) => k.on('wyrm/hole', 0, 0, 0.4).on('wyrm/bones', 0.78, 0.34, 0.7),
      (at) => {
        const m = at('wyrm', 0, 0, 0.6);
        return (t) => {
          m.rotation.y = 0.6 + Math.sin(t * 0.3) * 0.5;
          m.scale.set(1 + Math.sin(t * 1.3) * 0.05, 1 - Math.sin(t * 1.3) * 0.05, 1);
        };
      },
    );
  }
  {
    const [x, z] = sites.ragtails;
    scene_(
      'ragtails',
      x,
      z,
      { glint: '#ffb86a', free: true },
      (k) => {
        ['red', 'plum', 'small', 'blue', 'ochre', 'small'].forEach((n, i) => {
          const a = i * 1.05 + 0.3;
          const X = Math.cos(a) * 0.85;
          const Z = Math.sin(a) * 0.85;
          k.on(`ragtails/tent_${n}`, X, Z, Math.atan2(-X, -Z), 1, 0.16);
        });
        k.on('ragtails/pot', 0, 0)
          .on('ragtails/line', 0, -0.52, 0, [0.8, 0.95, 1])
          .on('ragtails/stores', 0.22, -0.72, 0.1, 1, 0.1)
          .on('camp/log', 0.44, -0.12, 1.3)
          .on('camp/log', -0.1, 0.46, 0.2);
      },
      (at) => {
        [0, 1, 2].forEach((i) =>
          at(`ragtail${i}`, Math.cos(i * 2 + 0.8) * 0.4, Math.sin(i * 2 + 0.8) * 0.4, Math.PI - i * 2 - 0.8, { scale: 0.9 }),
        );
      },
    );
  }
  {
    const [x, z] = sites.veyra;
    scene_(
      'veyra',
      x,
      z,
      { glint: '#d8f6ff', gs: 0.6, free: true },
      (k) =>
        k
          .on('veyra/dais', 0, 0)
          .on('veyra/desk', 0.34, 0.43, 0.67)
          .on('veyra/banner', 0.5, -0.35, 0.67)
          .on('veyra/banner', -0.35, 0.5, 0.67),
      (at) => {
        const h = at('horse_veyra', 0, 0, -0.9, { lift: 0.2 });
        const c = one('veyra/chain');
        c.position.set(0.185, 0.415, 0);
        c.rotation.z = -0.8;
        h.add(c);
        for (let i = 0; i < 6; i++) {
          const a = -0.1 + i * 0.42;
          at(
            ['frontier1', 'eprosi0', 'frontier0', 'dova0', 'eprosi1', 'whistler1'][i],
            Math.cos(a) * 0.95,
            Math.sin(a) * 0.95,
            Math.PI - a,
          );
        }
        return (t) => {
          h.rotation.z = Math.sin(t * 0.7) * 0.02;
        };
      },
    );
  }
  {
    const [x, z] = sites.grimm;
    scene_(
      'grimm',
      x,
      z,
      { glint: '#a884ff', gs: 0.55, free: true },
      (k) => {
        const y = k.g(0, 0.05, 0.36, true) - 0.02;
        k.on('grimm/north', 0, -0.52)
          .on('grimm/west', -0.79, 0, -1.571)
          .on('grimm/hearth', 0.8, -0.2, -1.571)
          .add('grimm/floor', 0, y, 0.05)
          .add('grimm/marks', 0, y, 0.05)
          .add('grimm/beams', 0.02, y - 0.02, 0)
          .on('grimm/rubble', 0.48, 0.58, 0.4)
          .on('grimm/rubble', -0.52, 0.6, 2.5, 0.75);
      },
      () => {},
    );
  }
  {
    const [x, z] = sites.festival;
    scene_(
      'festival',
      x,
      z,
      { glint: '#ffe08a', gs: 0.6, cycle: [330, 0.8, 0] },
      (k) => {
        k.on('festival/maypole', 0, 0);
        [
          [1.25, 0.3, 'harvest'],
          [-1.2, 0.5, 'baker'],
          [-0.9, -0.85, 'baker'],
        ].forEach(([X, Z, n]) => k.on(`festival/stall_${n}`, X, Z, Math.atan2(-X, -Z), 1, 0.12));
        k.on('festival/pumpkin', -0.15, 1.05, 0.15, 1, 0.2).on('festival/tally', 0.46, 1.06, 0.1);
        const Q = [
          [-1.42, -0.18],
          [-0.3, -1.18],
          [0.66, -1.02],
          [1.36, -0.16],
        ];
        Q.forEach(([X, Z], i) => {
          k.on('festival/pole', X, Z);
          if (i) {
            const [A, B] = Q[i - 1];
            const L = Math.hypot(X - A, Z - B);
            k.add('festival/bunting', (X + A) / 2, (k.g(X, Z) + k.g(A, B)) / 2 + 0.55, (Z + B) / 2, Math.atan2(B - Z, X - A), [
              L,
              1,
              1,
            ]);
          }
        });
      },
      (at, g) => {
        const y = heightAt(x, z);
        const rib = one('festival/ribbons');
        g.add(rib);
        const dance = Array.from({ length: 10 }, (_, i) => at(`villager${i % 3}`, 0, 0, 0, { still: false, scale: 0.92 }));
        return (t) => {
          const s = t * 0.35;
          rib.rotation.y = -s;
          dance.forEach((m, i) => {
            const a = (i / 10) * T + s;
            const X = Math.cos(a) * 0.58;
            const Z = Math.sin(a) * 0.58;
            m.position.set(X, heightAt(x + X, z + Z) - y + Math.abs(Math.sin(t * 2.8 + i)) * 0.03, Z);
            m.rotation.y = -a - 1.57;
          });
        };
      },
    );
  }
  {
    const [x, z] = sites.rose;
    scene_(
      'rose',
      x,
      z,
      { glint: '#ff6a78', gs: 0.45, find: 18, free: true },
      (k) =>
        k
          .on('rose/bush', 0, 0)
          .on('rose/garth', 0, 0)
          .on('rose/wall', 0, -1.0)
          .on('rose/bay', -0.44, -0.68)
          .on('rose/bay_broken', 0, -0.68)
          .on('rose/bay_broken', -0.68, -0.44, -1.571)
          .on('rose/stump', -0.66, 0.44, 0.4)
          .on('rose/column', 0.68, -0.66)
          .on('rose/stump', 0.68, 0.08, 1.6)
          .on('rose/fallen', 0.36, 0.62, 0.3),
      () => {},
    );
  }
  {
    let best = [121, 146];
    let e = -1;
    for (let X = 116; X < 125; X += 0.25)
      for (let Z = 141; Z < 152; Z += 0.25) {
        const h = heightAt(X, Z);
        if (h < 1.4 || Math.abs(heightAt(X + 0.5, Z) - h) > 0.16 || Math.abs(heightAt(X, Z + 0.4) - h) > 0.16) continue;
        const o = heightAt(X + 1.5, Z) < 0.1 ? 1 : 0;
        const v_ = o * h;
        if (v_ > e) {
          e = v_;
          best = [X, Z];
        }
      }
    scene_(
      'muse',
      ...best,
      { glint: '#ffe2b0', gs: 0.6, cycle: [340, 0.7, 0], find: 22 },
      (k) => k.on('muse/things', 0.16, 0.27, 0.3, 1, 0.1),
      (at) => {
        at('painter', -0.1, 0, 0);
        const m = at('muse', -0.42, 0.2, -0.15, { lift: 0.1 });
        return (t) => {
          m.position.y = 0.1 + heightAt(best[0] - 0.42, best[1] + 0.2) - heightAt(...best) + Math.sin(t * 1.1) * 0.035;
          m.rotation.z = Math.sin(t * 0.6) * 0.06;
        };
      },
    );
  }
  {
    const [x, z] = sites.challenge;
    scene_(
      'challenge',
      x,
      z,
      { glint: '#ffb45a', gs: 0.6, cycle: [360, 0.8, 90] },
      (k) => {
        const r = rng(4);
        for (let i = 0; i < 21; i++) {
          const a = (i / 21) * T;
          const q = 0.85 + (r() - 0.5) * 0.05;
          k.on(`challenge/stone${i % 4}`, Math.cos(a) * q, Math.sin(a) * q, i * 1.7, 0.9 + r() * 0.35, 0, 0.92 + r() * 0.16);
        }
        for (let i = 0; i < 6; i++) {
          const a = ((i + 0.15) / 6) * T;
          const X = Math.cos(a) * 0.99;
          const Z = Math.sin(a) * 0.99;
          k.on(`challenge/banner_${i % 2 ? 'leaf' : 'sun'}`, X, Z, i * 0.1 - 0.2);
        }
        k.on('challenge/seat', 0, -1.38, 0, 1, 0.1)
          .on('challenge/drum', -0.32, -1.36, 0.4)
          .on('challenge/drum', 0.33, -1.34, 1.4)
          .on('challenge/arms', 1.34, 0.42, -1.3);
      },
      (at) => {
        const f = [at('champion0', 0, 0), at('champion1', 0, 0)];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * T + 0.2;
          at(['abantu1', 'abantu2', 'abantu0', 'sunwalker1'][i % 4], Math.cos(a) * 1.15, Math.sin(a) * 1.15, Math.PI - a);
        }
        return (t) =>
          f.forEach((m, i) => {
            const s = i ? 1 : -1;
            const a = t * 0.4;
            const r = 0.24 + Math.sin(t * 1.9) * 0.06;
            const X = s * r * Math.cos(a);
            const Z = s * r * Math.sin(a);
            m.position.set(X, heightAt(x + X, z + Z) - heightAt(x, z), Z);
            m.rotation.y = Math.atan2(s * Math.sin(a), -s * Math.cos(a));
          });
      },
    );
  }
  {
    const [x, z] = sites.wytch;
    scene_(
      'wytch',
      x,
      z,
      { glint: '#8fe0ff', gs: 0.55, free: true },
      (k) => {
        const y = k.g(0.1, 0, 0.34, true);
        k.add('wytch/well', 0.1, y, 0)
          .add('wytch/water', 0.1, y + 0.014, 0)
          .on('wytch/gifts', -0.34, 0.4, 0.5);
      },
      (at) => {
        at('wytch', -0.52, 0, 0);
      },
    );
  }
  {
    const [x, z] = sites.azure;
    scene_(
      'azure',
      x,
      z,
      { glint: '#8ab4ff', gs: 0.5, free: true },
      (k) => {
        const r = rng(5);
        for (let i = 0; i < 30; i++) {
          const a = i * 2.4;
          const q = 0.14 + 0.92 * Math.sqrt(i / 30);
          k.on(`azure/clump${i % 3}`, Math.cos(a) * q, Math.sin(a) * q, r() * T, 0.9 + r() * 0.3);
        }
        k.on('azure/chest', 0.34, 0.1, -0.5);
      },
      (at) => {
        at('sailor', 0, 0, 0.8);
        return (t, c) => {
          if (c < 40)
            for (let i = 0; i < 5; i++) {
              const f = (t * 0.12 + i * 0.2) % 1;
              air.puff(
                x + 0.05 + Math.sin(f * 5) * 0.05,
                heightAt(x, z) + 0.4 + f * 0.6,
                z - 0.04,
                0.06 + f * 0.28,
                0.9,
                0.5 * (1 - f),
                f,
              );
            }
        };
      },
    );
  }

  // Passing weather, on its own errands
  const squall = fall(420, 3.6, 7.5, '#a9bfd6', 1, 8, 0.2, 0.3);
  const sq = roam([70, 70, 55, 40], 0.55, 61);
  scene.add(squall);
  const dust = fall(520, 6.5, 1.8, '#e0bd84', 3.2, 0.5, 1.6);
  const ds = roam([252, 86, 9, 18], 0.6, 62);
  scene.add(dust);
  const fogs = mist(scene, [
    [80.4, 93.6, 8, 0.5, '#aeb2b8', 0.8],
    [83, 92, 6, 0.4, '#a4a8ae', 0.7],
    [88, 139, 13, 0.7, '#8d97a4', 0.6],
    [97, 143, 11, 0.6, '#8d97a4', 0.55],
    [79, 136, 10, 0.6, '#98a0a8', 0.5],
    [108, 25, 14, 0.8, '#c8d0d6', 0.5],
    [128, 22, 12, 0.8, '#c8d0d6', 0.5],
    [217.5, 25, 7, 0.6, '#b9b4c8', 0.5],
    [252, 160, 12, 0.5, '#cfe0c8', 0.35],
    [87, 73, 9, 0.4, '#c4ccbc', 0.45],
  ]);
  const vents = mist(
    scene,
    [0, 1, 2, 3, 4].map((i) => [261.1, 48.5, 3 + i * 1.2, 2 + i * 1.5, i < 2 ? '#7a5a50' : '#5a5656', 0.8 - i * 0.1]),
  );

  // Glints: one soft spark for each, held to a steady size on screen
  const list = all.filter((o) => o.glint);
  const gp = new Float32Array(list.length * 3);
  const gc = new Float32Array(list.length * 3);
  const ga = new Float32Array(list.length);
  const gg = new THREE.BufferGeometry();
  list.forEach((o, i) => new THREE.Color(o.glint).toArray(gc, i * 3));
  for (const [n, a, s] of [
    ['position', gp, 3],
    ['color', gc, 3],
    ['a', ga, 1],
  ])
    gg.setAttribute(n, new THREE.BufferAttribute(a, s));
  const sparks = new THREE.Points(
    gg,
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPx: living.px },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader:
        'attribute vec3 color; attribute float a; uniform float uPx,uTime; varying vec3 vC; varying float vA; void main(){ vC=color; vA=a*(.72+.28*sin(uTime*1.6+position.x)); gl_PointSize=(15.+a*9.)*uPx; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec3 vC; varying float vA; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=length(p); float s=exp(-d*d*7.)*.9+max(0.,1.-abs(p.x)*13.)*max(0.,1.-abs(p.y))*.4+max(0.,1.-abs(p.y)*13.)*max(0.,1.-abs(p.x))*.4; if(vA*s<.01) discard; gl_FragColor=vec4(vC*1.25,s*vA); }',
    }),
  );
  sparks.frustumCulled = false;
  sparks.renderOrder = 9;
  scene.add(sparks);

  const v = new THREE.Vector3();
  let awake = false;
  return {
    all,
    sparks,
    get awake() {
      return awake;
    },
    set awake(b) {
      awake = b;
    },
    birds,
    /** Moves everything one step. `shown(x, z)` says how much of the parchment has come alive there. */
    update(dt, camera, shown, px) {
      living.px.value = px;
      tendEggs();
      air.begin();
      const t = U.uTime.value;
      const night = U.uNight.value;
      for (const o of all) {
        let on = 1;
        if (o.night) on = smooth(0.55, 0.9, night);
        if (o.cycle && !awake) {
          const [P, share, ph] = o.cycle;
          const f = share * 0.4;
          const u = ((t + ph) % P) / P;
          on *= smooth(0, 0.02, u) * (1 - smooth(f - 0.02, f, u));
        }
        if (awake && o.night) on = Math.max(on, 1);
        // Anything that comes and goes comes out for whoever leans in close, and stays while they do.
        o.call = clamp((o.call || 0) + dt * (o.near < o.find * 1.5 ? 0.9 : -0.25), 0, 1);
        if (o.cycle && !o.night) on = Math.max(on, smooth(0, 1, o.call));
        o.walk.step(dt, o.camp?.());
        on *= o.walk.fade ?? 1;
        const p = o.walk.pos;
        const live = shown(p.x, p.z);
        v.set(p.x, o.alt || Math.max(heightAt(p.x, p.z), 0), p.z);
        const c = v.distanceTo(camera.position);
        o.near = c;
        o.on = on * smooth(0.35, 0.75, live);
        const s = o.on * (1 - smooth(o.view * 0.8, o.view, c));
        o.g.visible = s > 0.02;
        o.lift = s;
        if (o.g.visible) {
          o.pose?.(o, c, dt);
          for (const m of o.g.children)
            if (m.isMesh && o.id !== 'otsukimi' && o.id !== 'koke') {
              const q = s * (m.userData.size || 1) * smooth(0, 1, o.out ?? 1);
              m.scale.setScalar(Math.max(0.02, q));
              if (o.out !== undefined) m.visible = q > 0.03;
            }
          if (o.weather) {
            o.weather.position.set(p.x, heightAt(p.x, p.z), p.z);
            o.weather.set(s * (o.wa ?? 0.85));
          }
        }
        if (o.marks) o.marks.update(p, o.on > 0.5, t);
        o.g.visible &&= s > 0.02;
        const i = list.indexOf(o);
        if (i >= 0) {
          gp.set([p.x, v.y + 0.5, p.z], i * 3);
          ga[i] =
            o.on *
            (o.out ?? 1) *
            (o.cycle || o.night || o.walk.trail.length ? 1 : smooth(0.1, 0.6, Math.sin(t * 0.06 + i * 2.1))) *
            o.gs *
            smooth(24, 58, c) *
            0.8;
        }
      }
      gg.attributes.position.needsUpdate = gg.attributes.a.needsUpdate = true;
      // The woods lean away from whatever walks through them
      {
        let n = 0;
        for (const o of all
          .filter((q) => PART[q.id] && q.lift > 0.02 && q.near < 48)
          .sort((a, b) => a.near - b.near)
          .slice(0, 6))
          U.uPart.value[n++].set(o.walk.pos.x, o.walk.pos.z, Math.max(0.001, PART[o.id] * o.lift), 0);
        for (; n < 6; n++) U.uPart.value[n].set(0, 0, 0.001, 0);
      }
      for (const c of clouds) {
        c.x += c.v * dt;
        if (c.x > WORLD.w + 10) c.x = -10;
        const d = Math.hypot(c.x - camera.position.x, c.y - camera.position.y, c.z - camera.position.z);
        const k = smooth(15, 46, d) * smooth(0.3, 0.8, shown(c.x, c.z)) * 0.3;
        for (const [x, y, z, s, q] of c.puffs) air.puff(c.x + x * c.s, c.y + y, c.z + z * c.s, s * c.s, 1, k, q + t * 0.0015);
      }
      sq.step(dt);
      const a = smooth(0.3, 0.8, shown(sq.pos.x, sq.pos.z));
      {
        const c = Math.hypot(sq.pos.x - camera.position.x, 9 - camera.position.y, sq.pos.z - camera.position.z);
        for (const [x, y, z, s, q] of squallPuffs)
          air.puff(sq.pos.x + x, 8.5 + y, sq.pos.z + z, s, 0.62, a * 0.3 * smooth(12, 34, c), q + t * 0.003);
      }
      squall.position.set(sq.pos.x, 0.8, sq.pos.z);
      squall.set(a * 0.38);
      ds.step(dt);
      const storm = smooth(0.1, 0.5, Math.sin(t * 0.021));
      dust.position.set(ds.pos.x, heightAt(ds.pos.x, ds.pos.z) + 0.1, ds.pos.z);
      dust.set(storm * smooth(0.3, 0.8, shown(ds.pos.x, ds.pos.z)) * 0.55);
      for (const [set, k] of [
        [fogs, 1],
        [vents, 1],
      ])
        for (const m of set) {
          const u = m.userData;
          m.position.x = u.x + Math.sin(t * 0.05 + u.p) * 1.4;
          m.material.opacity =
            u.a * k * smooth(0.4, 0.9, shown(u.x, u.z)) * (0.5 + 0.2 * Math.sin(t * 0.2 + u.p)) * (1 - night * 0.55);
          m.visible = m.material.opacity > 0.01;
        }
      air.end();
    },
  };
}
function walkPose(o) {
  const m = o.g.children[0];
  const p = o.walk.pos;
  m.position.set(p.x, heightAt(p.x, p.z), p.z);
  const e = 0.35;
  const dy = heightAt(p.x + o.walk.dir.x * e, p.z + o.walk.dir.z * e) - heightAt(p.x - o.walk.dir.x * e, p.z - o.walk.dir.z * e);
  m.rotation.set(0, Math.atan2(-o.walk.dir.z, o.walk.dir.x), clamp(Math.atan2(dy, e * 2) * 0.7, -0.45, 0.45), 'YXZ');
}
function trailMarks(scene, n, shapes) {
  const m = Array.from({ length: n }, (_, i) => {
    const q = new THREE.Mesh(shapes[i % shapes.length], mat());
    q.visible = false;
    q.castShadow = false;
    scene.add(q);
    return { q, born: -99 };
  });
  let i = 0;
  const last = new THREE.Vector3(-99, 0, 0);
  return {
    update(p, on, t) {
      if (on && p.distanceTo(last) > 0.22) {
        last.copy(p);
        const k = m[i++ % n];
        const x = p.x + (Math.random() - 0.5) * 0.5;
        const z = p.z + (Math.random() - 0.5) * 0.5;
        k.q.position.set(x, heightAt(x, z) - 0.02, z);
        k.born = t;
      }
      for (const k of m) {
        const a = t - k.born;
        const s = smooth(0, 3, a) * (1 - smooth(48, 60, a));
        k.q.visible = s > 0.02;
        k.q.scale.setScalar(Math.max(s, 0.001) * 1.2);
      }
    },
  };
}
function flock(n) {
  const g = heap((k) => k.add('kooshroo/bird'));
  const m = new THREE.MeshLambertMaterial({ color: '#2a2c36', side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=position; transformed.y+=abs(position.z)*sin(uTime*9.+float(gl_InstanceID)*1.7)*.8;',
      );
  };
  const I = new THREE.InstancedMesh(g, m, n);
  const o = new THREE.Object3D();
  const r = rng(8);
  const off = Array.from({ length: n }, () => [-(r() * 2.6 + 0.6), (r() - 0.5) * 0.9, (r() - 0.5) * 3.4]);
  I.frustumCulled = false;
  return {
    mesh: I,
    update(p, d, t) {
      const a = Math.atan2(-d.z, d.x);
      off.forEach(([x, y, z], i) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        const w = Math.sin(t * 0.6 + i) * 0.3;
        o.position.set(p.x + (x + w) * c + z * s, p.y + y + w * 0.4, p.z - (x + w) * s + z * c);
        o.rotation.y = a;
        o.updateMatrix();
        I.setMatrixAt(i, o.matrix);
      });
      I.instanceMatrix.needsUpdate = true;
    },
  };
}
void GLSL;
