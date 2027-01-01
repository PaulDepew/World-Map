// Shared state: the world's size, height field, textures and the shader code every material uses.
import * as THREE from '../vendor/three.js';

export const WORLD = { w: 335.9, d: 171.9 };
export const SUN = new THREE.Vector3(-0.828, 0.72, -0.561).normalize();

// One object of uniforms, shared by reference, so a single write moves the whole world.
export const U = {
  tH: { value: null },
  tNoise: { value: null },
  tMacro: { value: null },
  tLight: { value: null },
  tMask: { value: null },
  tCoast: { value: null },
  tInk: { value: null },
  tGround: { value: null },
  tTiles: { value: null },
  uFocus: { value: new THREE.Vector3(168, 86, 200) }, // x, z, radius of the land brought to life
  uTime: { value: 0 },
  uPart: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.001, 0)) },
  uNight: { value: 0 },
  uDusk: { value: 0 },
};

let H;
let HW;
let HH;
const load = (src) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error(src));
    i.src = src;
  });

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Terrain height at a world position. */
export function heightAt(x, z) {
  const u = clamp((x / WORLD.w) * HW - 0.5, 0, HW - 1.001);
  const v = clamp((z / WORLD.d) * HH - 0.5, 0, HH - 1.001);
  const i = u | 0;
  const j = v | 0;
  const f = u - i;
  const g = v - j;
  const k = j * HW + i;
  return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + HW] * (1 - f) + H[k + HW + 1] * f) * g;
}

const pixels = {};
/** Reads a channel (0 to 1) of a baked texture at a world position. */
export function sample(name, channel, x, z) {
  const p = pixels[name];
  const i = clamp(((x / WORLD.w) * p.width) | 0, 0, p.width - 1);
  const j = clamp(((z / WORLD.d) * p.height) | 0, 0, p.height - 1);
  return p.data[(j * p.width + i) * 4 + channel] / 255;
}

function read(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

function texture(img, srgb) {
  const t = new THREE.Texture(img);
  t.flipY = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// The material sheet, cut into layers: turf, rock, sand, litter, masonry, tile, plaster, thatch, cobbles, planks, fur, scales, metal.
export let leaves = null;
function layers(img, n) {
  const d = read(img);
  const t = new THREE.DataArrayTexture(new Uint8Array(d.data.buffer.slice(0)), img.width, img.height / n, n);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}
/** Pulls every colour toward one weathered palette, so the world looks painted by one hand. */
export function weather(c, k = 1) {
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  const f = (v, w) => (v + (l - v) * 0.34 * k) * (1 - 0.14 * k) + w * (l * 0.75 + 0.03) * 0.14 * k;
  c.setRGB(f(c.r, 1.1), f(c.g, 1), f(c.b, 0.82));
  return c;
}

// A tileable noise sheet: soft clouds, second clouds, brush strokes, fine grain.
function noiseSheet() {
  const N = 256;
  const out = new Uint8Array(N * N * 4);
  const r = rng(42);
  const field = (cx, cy) => {
    const g = Float32Array.from({ length: cx * cy }, r);
    return (x, y) => {
      const u = (x / N) * cx;
      const v = (y / N) * cy;
      const i = Math.floor(u);
      const j = Math.floor(v);
      let f = u - i;
      let h = v - j;
      f = f * f * (3 - 2 * f);
      h = h * h * (3 - 2 * h);
      const a = (p, q) => g[(((q % cy) + cy) % cy) * cx + (((p % cx) + cx) % cx)];
      return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - h) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * h;
    };
  };
  const stack = (list) => {
    const fs = list.map(([x, y, w]) => [field(x, y), w]);
    const t = list.reduce((s, l) => s + l[2], 0);
    return (x, y) => fs.reduce((s, [f, w]) => s + f(x, y) * w, 0) / t;
  };
  const ch = [
    stack([
      [5, 5, 1],
      [11, 11, 0.55],
      [23, 23, 0.3],
      [47, 47, 0.16],
      [96, 96, 0.08],
    ]),
    stack([
      [7, 7, 1],
      [15, 15, 0.55],
      [31, 31, 0.3],
      [64, 64, 0.16],
    ]),
    stack([
      [6, 40, 1],
      [12, 90, 0.7],
      [30, 128, 0.35],
      [9, 9, 0.4],
    ]),
    stack([
      [64, 64, 0.7],
      [128, 128, 1],
      [256, 256, 0.5],
    ]),
  ];
  const con = [2.0, 2.0, 2.2, 1.8];
  for (let y = 0, k = 0; y < N; y++)
    for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) out[k++] = clamp((ch[c](x, y) - 0.5) * con[c] + 0.5, 0, 1) * 255;
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export async function loadWorld(step) {
  const names = [
    'height.webp',
    'macro.webp',
    'light.webp',
    'mask.webp',
    'coast.webp',
    'ink.webp',
    'ground.webp',
    'tiles.webp',
    'leaves.webp',
  ];
  let done = 0;
  const [hi, ma, li, mk, co, ik, gr, ti, lv] = await Promise.all(
    names.map((n) =>
      load(`tex/${n}`).then((i) => {
        step(++done / names.length);
        return i;
      }),
    ),
  );
  const d = read(hi);
  HW = d.width;
  HH = d.height;
  H = new Float32Array(HW * HH);
  const half = new Uint16Array(HW * HH);
  for (let i = 0; i < H.length; i++) {
    H[i] = ((d.data[i * 4] * 256 + d.data[i * 4 + 1]) / 65535) * 16 - 2;
    half[i] = THREE.DataUtils.toHalfFloat(H[i]);
  }
  const t = new THREE.DataTexture(half, HW, HH, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  U.tH.value = t;
  U.tNoise.value = noiseSheet();
  U.tMacro.value = texture(ma, true);
  U.tLight.value = texture(li);
  U.tMask.value = texture(mk);
  U.tCoast.value = texture(co);
  U.tInk.value = texture(ik);
  U.tGround.value = texture(gr);
  U.tTiles.value = layers(ti, 13);
  leaves = texture(lv, true);
  leaves.generateMipmaps = true;
  leaves.minFilter = THREE.LinearMipmapLinearFilter;
  pixels.ground = read(gr);
  pixels.light = read(li);
  pixels.mask = read(mk);
  pixels.macro = read(ma);
  pixels.coast = read(co);
}

/** GLSL used by every material: reveal, living height, and the parchment beneath the world. */
export const GLSL = /* glsl */ `
uniform sampler2D tH,tNoise,tMacro,tLight,tMask,tCoast,tInk,tGround; uniform highp sampler2DArray tTiles; uniform vec3 uFocus; uniform float uTime,uNight,uDusk; uniform vec4 uPart[6];
const vec2 WS=vec2(${WORLD.w.toFixed(1)},${WORLD.d.toFixed(1)});
float reveal(vec2 p){
  float n=texture2D(tNoise,p*.009+uTime*.0011).r*.62+texture2D(tNoise,p*.031-uTime*.0017).g*.38;
  float d=length(p-uFocus.xy); vec2 e=min(p,WS-p); float rim=min(e.x,e.y);
  return (1.-smoothstep(uFocus.z*.84,uFocus.z*1.04,d+(n-.5)*uFocus.z*.6))*smoothstep(1.5,8.,rim+(n-.5)*8.);
}
float rawH(vec2 p){return texture2D(tH,p/WS).r;}
float ground(vec2 p,float r){float h=rawH(p);return mix(h>0.?.035:-.06,h,smoothstep(.12,1.,r));}
vec3 parchment(vec2 p){
  vec4 a=texture2D(tNoise,p*.012),b=texture2D(tNoise,p*.09);
  vec3 c=mix(vec3(.235,.185,.12),vec3(.40,.325,.215),a.r*.75+b.g*.25);
  c*=.86+.22*b.a; c=mix(c,vec3(.13,.09,.055),smoothstep(.62,.95,a.g)*.55);
  vec2 q=p/WS; vec2 e=min(p,WS-p); c*=mix(.42,1.,smoothstep(-3.,16.,min(e.x,e.y)+(a.r-.5)*10.));
  float ink=0.; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.) ink=texture2D(tInk,q).r;
  return mix(c,vec3(.022,.016,.012),ink*(.7+.3*b.r));
}
vec3 lampParch(vec3 c){return c*mix(vec3(1.),vec3(.34,.40,.58),uNight)*mix(vec3(1.),vec3(1.12,.86,.68),uDusk);}
vec3 edgeSmoke(vec3 live,vec3 parch,float r,vec2 p){
  float s=smoothstep(0.,.45,r)*(1.-smoothstep(.45,1.,r)); float n=texture2D(tNoise,p*.03+uTime*.004).r;
  vec3 c=mix(parch,live,smoothstep(.2,.75,r+(n-.5)*.3)); return mix(c,lampParch(vec3(.05,.045,.045)),s*(.35+.6*n));
}
vec3 tile(vec2 uv,float id){vec3 t=texture(tTiles,vec3(uv,id)).rgb; return vec3(t.r,t.gb*2.-1.);}
float cloudShade(vec2 p){float n=texture2D(tNoise,p*.0052+vec2(uTime*.0022,uTime*.0009)).r;return 1.-.26*smoothstep(.54,.82,n);}
`;

let patches = 0;
const keys = new Map();
/** Adds the shared uniforms and GLSL to a built-in material. `key` names the edit: materials with the same key share a shader, and no others do. */
export function patch(material, edit, key) {
  const k = key || `p${patches++}`;
  keys.set(k, 1);
  material.customProgramCacheKey = () => k;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`);
    edit(s);
    // A single bad pixel would bloom across the screen, so none may leave.
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      'if(!(dot(outgoingLight,outgoingLight)<4e3)) outgoingLight=vec3(.02);\n#include <opaque_fragment>',
    );
  };
  return material;
}
