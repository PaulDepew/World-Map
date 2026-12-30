import { Mesh, Program, Renderer, Texture, Triangle } from '../../assets/vendor/ogl/ogl.js';

/**
 * The lens draws one painting as a place with depth. A grey map says how near each part of it is, so the camera can
 * move between the near and the far, focus on one or the other, and set a lamp among them.
 */
const VERTEX = `#version 300 es
in vec2 uv; in vec2 position; out vec2 at;
void main() { at = uv; gl_Position = vec4(position, 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uPaint, uDepth;
uniform vec2 uView, uSpan, uCenter, uShift, uLamp;
uniform vec3 uLampColor;
uniform vec4 uWhere[4], uHow[4];
uniform float uWhole, uAspect, uFocus, uBlur, uAmbient, uLight, uReach, uGlow, uDolly, uTime, uShade, uAirAmount, uStorm, uMove;
uniform int uAir, uHue, uPaper;
in vec2 at; out vec4 color;

float near(vec2 p) { return texture(uDepth, p).r; }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 scatter(vec2 p) { return vec2(grain(p), grain(p + 7.31)); }
float haze(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(grain(i), grain(i + vec2(1., 0.)), f.x), mix(grain(i + vec2(0., 1.)), grain(i + 1.), f.x), f.y);
}
// The one color in a painting that gives its own light: gold, red, or a cold blue.
float ember(vec3 c) {
  if (uHue == 1) return smoothstep(.16, .34, c.r - max(c.g, c.b));
  if (uHue == 2) return smoothstep(.04, .16, c.b - c.r) * smoothstep(.45, .8, c.b);
  return smoothstep(.22, .5, c.r - c.b);
}
// Cloth, hair, smoke and water keep moving. Each patch is a soft ellipse that sways.
vec2 stir(vec2 p) {
  vec2 moved = p;
  for (int i = 0; i < 4; i++) {
    vec4 w = uWhere[i], h = uHow[i];
    if (w.z <= 0.) break;
    vec2 d = (p - w.xy) / w.zw;
    float held = 1. - smoothstep(.35, 1., length(d));
    if (held <= 0.) continue;
    float phase = dot(d, vec2(2.3, 3.1)) * h.z - uTime * h.w;
    moved += h.xy * uMove * held * (sin(phase) + .45 * sin(phase * 1.9 + 1.7));
  }
  return moved;
}

vec3 lampAt(vec2 q, vec3 face, float flame) {
  vec3 toLamp = vec3((uLamp - q) * vec2(uAspect, 1.) / max(uAspect, 1.), .3);
  return uLampColor * max(dot(face, normalize(toLamp)), 0.) / (1. + uReach * dot(toLamp, toLamp)) * uLight * flame;
}

// What is in the air, in three layers. Anything nearer than a layer hides it.
vec3 air(vec2 s, float depth) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float z = .95 - float(i) * .33, size = 1. + float(i) * .8;
    float seen = smoothstep(z + .06, z - .1, depth);
    vec2 p = s * size + uShift * 7. * z;
    if (uAir == 1) { // rain
      p = vec2(p.x + p.y * .16, p.y) * vec2(26., 1.7);
      p.y += uTime * (3.4 - float(i) * .5) + grain(vec2(floor(p.x), float(i))) * 19.;
      vec2 cell = floor(p), f = fract(p);
      float on = step(.62, grain(cell + float(i) * 13.));
      sum += on * smoothstep(.5, .0, abs(f.x - .5) * (4.5 + float(i))) * smoothstep(0., .5, f.y) * smoothstep(1., .55, f.y) * (.34 - float(i) * .07) * seen;
    } else if (uAir == 2 || uAir == 4) { // dust in lamplight, or ash and embers going up
      float rise = uAir == 4 ? .16 : .025;
      p = p * 5. - vec2(sin(uTime * .21 + float(i)) * .3, uTime * rise * (2. - float(i) * .4) * 2.);
      vec2 cell = floor(p), f = fract(p) - .5, o = (scatter(cell + float(i) * 5.) - .5) * .7;
      o += .1 * vec2(sin(uTime * .7 + o.x * 40.), cos(uTime * .5 + o.y * 40.));
      float r = .02 + .035 * grain(cell + 3.) * (uAir == 4 ? .7 : 1.);
      float on = step(.5, grain(cell + 9.)) * (.55 + .45 * sin(uTime * .9 + o.y * 60.));
      sum += on * smoothstep(r * 1.6, r * .2, length(f - o)) * mix(vec3(.62, .62, .6), uLampColor, .6) * .5 * seen;
    } else if (uAir == 3) { // falling stars
      p = vec2(p.x + p.y * .3, p.y) * vec2(7., 1.1);
      p.y += uTime * (.85 - float(i) * .18) + grain(vec2(floor(p.x), 4.)) * 11.;
      vec2 cell = floor(p), f = fract(p);
      float on = step(.7, grain(cell + float(i) * 3.)), line = abs(f.x - .5);
      sum += on * vec3(.86, .92, 1.) * (smoothstep(.06, 0., line) * smoothstep(.02, .0, abs(f.y - .2)) * 1.3 + smoothstep(.022, 0., line) * smoothstep(.2, .24, f.y) * smoothstep(.95, .2, f.y) * .7) * seen;
    } else if (uAir == 5) { // mist
      sum += vec3(.5, .54, .58) * smoothstep(.42, .95, haze(p * vec2(1.6, 3.) + vec2(uTime * .07 * (1. + float(i)), float(i) * 7.)) * .6 + .4 * haze(p * 4. - uTime * .05)) * .5 * seen;
    } else if (uAir == 6) { // snow
      p = p * 7. + vec2(sin(uTime * .4 + float(i)) * .5, uTime * .55);
      vec2 cell = floor(p), f = fract(p) - .5, o = (scatter(cell) - .5) * .6;
      sum += step(.45, grain(cell + 2.)) * smoothstep(.09, .02, length(f - o)) * .7 * seen;
    } else if (uAir == 7) { // a clear night, with stars that hold still and glitter
      p = p * 5. + float(i) * 7. - vec2(0., uTime * .03);
      vec2 cell = floor(p), f = abs(fract(p) - .5 - (scatter(cell) - .5) * .7);
      float size = .4 + .6 * grain(cell + 4.), glint = .55 + .45 * sin(uTime * (1. + grain(cell) * 2.) + cell.x * 9. + cell.y * 5.);
      float star = smoothstep(.05, .0, length(f)) + .5 * smoothstep(.2, 0., f.x + f.y * 14.) + .5 * smoothstep(.2, 0., f.y + f.x * 14.);
      sum += step(.45, grain(cell + 6.)) * star * size * glint * vec3(.85, .92, 1.) * seen;
    }
  }
  return sum * uAirAmount;
}

void main() {
  vec2 p = stir(uCenter + (at - .5) * uSpan);
  // Walk from the nearest layer to the farthest, and stop at the first one the painting reaches.
  vec2 pull = uShift + (p - uCenter) * uDolly;
  float layer = 1., step1 = 1. / 24., before = 0.;
  vec2 q = p;
  for (int i = 0; i < 25; i++) {
    q = p + pull * (layer - .5);
    float over = near(q) - layer;
    if (over >= 0.) { q = p + pull * (layer + step1 * over / max(over - before, 1e-4) - .5); break; }
    before = over;
    layer -= step1;
  }
  float depth = near(q);

  // What is out of focus spreads into a soft circle.
  float spread = min(abs(depth - uFocus) * uBlur, .04);
  vec3 paint = texture(uPaint, q).rgb;
  vec3 gold = paint * ember(paint);
  if (spread > .0006) {
    float soft = log2(1. + spread * 420.);
    float total = 1.;
    for (int i = 1; i < 26; i++) {
      float r = sqrt(float(i) / 25.) * spread, a = float(i) * 2.39996;
      vec3 tap = textureLod(uPaint, q + vec2(cos(a), sin(a) * uAspect) * r, soft).rgb;
      paint += tap; total += 1.;
      gold += tap * ember(tap) * 1.6; // and blooms, as lights do in a lens
    }
    paint /= total; gold /= total;
  }
  // Past the edge of the painting: more paper, or its own colors gone dark and soft.
  vec2 inside = smoothstep(vec2(0.), vec2(uPaper == 1 ? .025 : .08), .5 - abs(q - .5));
  float edge = uPaper == 1 ? inside.x * inside.y : (uSpan.x > 1.02 ? inside.x : 1.) * (uWhole > 1.02 ? inside.y : 1.);
  // A shot may look past the foot of the painting, to lift what is lowest clear of the words.
  edge *= mix(1., smoothstep(0., .05, q.y), clamp((uSpan.y * .5 - uCenter.y) * 20., 0., 1.));
  // Under the bar at the top of the window there may be nothing left to show.
  if (uPaper == 0 && uWhole <= 1.02) edge *= mix(1., smoothstep(0., .035, 1. - q.y), clamp((uCenter.y + uSpan.y * .5 - 1.) * 20., 0., 1.));
  if (edge < 1.) {
    vec3 beyond = uPaper == 1 ? vec3(.97, .95, .9) : textureLod(uPaint, .5 + (at - .5) * .8, 6.5).rgb * .38;
    paint = mix(beyond, paint, edge); gold *= edge; depth = mix(.02, depth, edge);
  }
  if (uPaper == 1) paint = min(paint, vec3(.97, .95, .9));

  // A lamp among the shapes, breathing a little, as flame does.
  float flame = 1. + .05 * sin(uTime * 1.7) + .035 * sin(uTime * 4.1 + 1.3) + .02 * sin(uTime * 7.7);
  vec2 e = vec2(.004, .004 * uAspect);
  vec2 slope = vec2(near(q + vec2(e.x, 0.)) - near(q - vec2(e.x, 0.)), near(q + vec2(0., e.y)) - near(q - vec2(0., e.y)));
  vec3 face = normalize(vec3(-slope * 5. * edge, 1.));
  vec3 light = vec3(uAmbient) + lampAt(q, face, flame);
  // Far lightning: one slow swell every so often, strongest on what is farthest away.
  float beat = mod(uTime, 8.3);
  light += uStorm * vec3(.8, .9, 1.) * smoothstep(0., .12, beat) * exp(-beat * 2.6) * mix(1.1, .35, depth);
  vec3 lit = max(paint * light + gold * uGlow * flame, 0.); // below nothing, the glow is put out
  if (uAir > 0 && uAirAmount > 0.) lit += air((at - .5) * uView / uView.y, depth) * (.35 + .65 * min(1., uAmbient + uLight * .4));

  vec2 rim = (at - .5) * vec2(uView.x / max(uView.x, uView.y), uView.y / max(uView.x, uView.y));
  lit *= 1. - uShade * smoothstep(.18, .75, length(rim));
  // Bright things roll off softly, as they do on film, and keep their color.
  float top = max(lit.r, max(lit.g, lit.b));
  if (top > .72) lit *= (.72 + .28 * (1. - exp(-(top - .72) / .28))) / top;
  lit += (grain(at * uView + fract(uTime) * 61.) - .5) * .028;
  color = vec4(lit, 1.);
}`;

export const AIRS = ['none', 'rain', 'dust', 'stars', 'ash', 'mist', 'snow', 'night'];
export const HUES = ['gold', 'red', 'blue'];
/** The color of the lamp, by what kind of light it is. */
export const LAMPS = { fire: [1, 0.72, 0.42], moon: [0.72, 0.82, 1], pale: [0.95, 0.95, 0.9], blood: [1, 0.45, 0.36], wytch: [0.7, 1, 0.62], violet: [0.8, 0.62, 1] };
/** How a painting is lit and what moves in it, from its place in the story's file. */
const setting = ({ air = 'none', hue = 'gold', light = 'fire', stir = [], paper = false }) => ({
  air: AIRS.indexOf(air), hue: HUES.indexOf(hue), light: LAMPS[light], paper: paper ? 1 : 0,
  where: Array.from({ length: 4 }, (_, i) => (stir[i] ? [stir[i][0] / 100, 1 - stir[i][1] / 100, stir[i][2] / 100, stir[i][3] / 100] : [0, 0, 0, 0])),
  how: Array.from({ length: 4 }, (_, i) => (stir[i] ? [stir[i][4] / 1000, stir[i][5] / 1000, stir[i][6] ?? 1.6, stir[i][7] ?? 1.6] : [0, 0, 0, 0])),
});

// What a shot looks at stands a little above the middle of the window, clear of the caption.
const LOW = 0.1;
const image = (src) => new Promise((done, fail) => { const each = new Image(); each.onload = () => done(each); each.onerror = () => fail(new Error(`${src} could not be loaded`)); each.src = src; });

/** One canvas that can show any painting. Throws where the browser has no WebGL 2. */
export function createLens() {
  const canvas = document.createElement('canvas');
  const wants = { alpha: false, depth: false, antialias: false, powerPreference: 'low-power' };
  const context = canvas.getContext('webgl2', { ...wants, failIfMajorPerformanceCaveat: true });
  // Without a graphics card a film would hold up the page, so there the painting stays a picture. Not every browser
  // admits to drawing in software, so it is asked for the name of what draws.
  const name = context?.getParameter(context.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER) ?? '';
  if (!context || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) throw new Error('This device cannot draw films quickly enough');
  const renderer = new Renderer({ canvas, webgl: 2, dpr: 1, ...wants }); // it is handed the context made above
  const { gl } = renderer;
  const smooth = { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR };
  const plain = { generateMipmaps: false, minFilter: gl.LINEAR, magFilter: gl.LINEAR };
  const value = (start) => ({ value: start });
  const uniforms = { uPaint: value(null), uDepth: value(null), uView: value([1, 1]), uSpan: value([1, 1]), uCenter: value([0.5, 0.5]), uShift: value([0, 0]), uLamp: value([0.5, 0.5]), uLampColor: value([1, 0.72, 0.42]), uAspect: value(1), uWhole: value(1), uFocus: value(0.5), uBlur: value(0), uAmbient: value(1), uLight: value(0), uGlow: value(0), uDolly: value(0), uTime: value(0), uShade: value(0), uReach: value(3.5), uAir: value(0), uAirAmount: value(1), uHue: value(0), uPaper: value(0), uStorm: value(0), uMove: value(1), uWhere: value(Array.from({ length: 4 }, () => [0, 0, 0, 0])), uHow: value(Array.from({ length: 4 }, () => [0, 0, 0, 0])) };
  const program = new Program(gl, { vertex: VERTEX, fragment: FRAGMENT, uniforms, depthTest: false, depthWrite: false });
  if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) throw new Error('The lens could not be made');
  const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
  canvas.className = 'film';
  canvas.setAttribute('aria-hidden', 'true');
  let size = [0, 0];
  let fine = 1; // how finely it draws, as a share of the screen's own points

  return {
    canvas,
    async load(paint, depth, plan) {
      const [one, two] = await Promise.all([image(paint), image(depth)]);
      await Promise.all([one.decode(), two.decode()]);
      const film = { paint: new Texture(gl, { image: one, ...smooth }), depth: new Texture(gl, { image: two, ...plain }) };
      film.paint.update(); // now, and not in the frame that first shows it, which would make the page stumble
      film.depth.update();
      return { ...film, aspect: one.naturalWidth / one.naturalHeight, ...setting(plan) };
    },
    free({ paint, depth }) { gl.deleteTexture(paint.texture); gl.deleteTexture(depth.texture); },
    /** Draw a painting as `shot` describes it. Where the camera would see past the edge of the painting, it stops there. */
    draw(film, shot, time) {
      const { clientWidth: width, clientHeight: height } = canvas.parentElement;
      if (!width || !height) return;
      const dpr = Math.min(devicePixelRatio || 1, width < 700 ? 1.5 : 1.75) * fine;
      if (size[0] !== width || size[1] !== height || renderer.dpr !== dpr) { size = [width, height]; renderer.dpr = dpr; renderer.setSize(width, height); }
      // The bar covers the top of the window, so the shot is framed in what is left, and only runs on up behind it.
      const bar = Math.min(shot.bar ?? 0, height / 4);
      const view = width / (height - bar);
      const { aspect } = film;
      // 1 fills the window with the painting, and 0 fits the whole of it in. On a tall screen a wide painting is
      // already seen close, so the camera goes in less.
      const fits = Math.min(view / aspect, aspect / view);
      // Where the painting already has the shape of the window, the shots in between have to go closer to be seen at all.
      const closer = 1 + 4 * shot.zoom * (1 - shot.zoom) * Math.max(0, fits - 0.55) * 1.3;
      const zoom = shot.zoom < 1 ? fits ** (1 - shot.zoom) * (1 + 0.05 * shot.zoom) * closer : 1.05 * (1 + (shot.zoom - 1) * Math.min(1, Math.max(0.42, view / aspect)));
      const span = view > aspect ? [1 / zoom, aspect / view / zoom] : [view / aspect / zoom, 1 / zoom];
      const behind = (span[1] * bar) / (height - bar);
      const hold = (point, part, over = 0, above = 0) => (part >= 0.98 ? 0.5 : Math.max(part * (0.5 - over) + 0.01, Math.min(1 - part / 2 - 0.01 - above, point)));
      Object.assign(uniforms.uView, { value: [width * dpr, height * dpr] });
      uniforms.uSpan.value = [span[0], span[1] + behind];
      uniforms.uWhole.value = span[1];
      uniforms.uCenter.value = [hold(shot.x / 100, span[0]), hold(1 - shot.y / 100 - span[1] * LOW * Math.min(1, Math.max(0, (shot.zoom - 1) * 4)), span[1], shot.over, behind) + behind / 2];
      uniforms.uShift.value = [shot.driftX, shot.driftY * aspect];
      uniforms.uLamp.value = [shot.lampX / 100, 1 - shot.lampY / 100];
      uniforms.uAspect.value = aspect;
      uniforms.uPaint.value = film.paint;
      uniforms.uDepth.value = film.depth;
      uniforms.uTime.value = time;
      uniforms.uAir.value = film.air;
      uniforms.uHue.value = film.hue;
      uniforms.uPaper.value = film.paper;
      uniforms.uLampColor.value = film.light;
      uniforms.uWhere.value = film.where;
      uniforms.uHow.value = film.how;
      for (const [name, key] of [['uFocus', 'focus'], ['uBlur', 'blur'], ['uAmbient', 'ambient'], ['uLight', 'lamp'], ['uGlow', 'glow'], ['uDolly', 'dolly'], ['uShade', 'shade'], ['uReach', 'reach'], ['uAirAmount', 'air'], ['uStorm', 'storm'], ['uMove', 'stir']]) uniforms[name].value = shot[key];
      renderer.render({ scene: mesh });
    },
    /** Draw less finely, for a device that cannot keep up. Says whether there was anything left to give. */
    ease() { if (fine <= 0.5) return false; fine -= 0.25; return true; },
    end() { canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
