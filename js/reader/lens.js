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
uniform float uAspect, uFocus, uBlur, uAmbient, uLight, uGlow, uDolly, uTime, uShade;
in vec2 at; out vec4 color;

float near(vec2 p) { return texture(uDepth, p).r; }
float ember(vec3 c) { return smoothstep(.22, .5, c.r - c.b); }
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 p = uCenter + (at - .5) * uSpan;
  // Walk from the nearest layer to the farthest, and stop at the first one the painting reaches.
  vec2 pull = uShift + (p - uCenter) * uDolly;
  float layer = 1., step = 1. / 24., before = 0.;
  vec2 q = p;
  for (int i = 0; i < 25; i++) {
    q = p + pull * (layer - .5);
    float over = near(q) - layer;
    if (over >= 0.) { q = p + pull * (layer + step * over / max(over - before, 1e-4) - .5); break; }
    before = over;
    layer -= step;
  }
  float depth = near(q);

  // What is out of focus spreads into a soft circle.
  float spread = min(abs(depth - uFocus) * uBlur, .04);
  vec3 paint = texture(uPaint, q).rgb;
  vec3 gold = paint * ember(paint); // anything painted in gold gives its own light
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

  // A lamp among the shapes, breathing a little, as flame does.
  float flame = 1. + .05 * sin(uTime * 1.7) + .035 * sin(uTime * 4.1 + 1.3) + .02 * sin(uTime * 7.7);
  vec2 e = vec2(.004, .004 * uAspect);
  vec2 slope = vec2(near(q + vec2(e.x, 0.)) - near(q - vec2(e.x, 0.)), near(q + vec2(0., e.y)) - near(q - vec2(0., e.y)));
  vec3 face = normalize(vec3(-slope * 5., 1.));
  vec3 toLamp = vec3((uLamp - q) * vec2(1., 1. / uAspect), .3);
  float falls = max(dot(face, normalize(toLamp)), 0.) / (1. + 3.5 * dot(toLamp, toLamp));
  vec3 lit = paint * (uAmbient + uLampColor * falls * uLight * flame) + gold * uGlow * flame;

  vec2 edge = (at - .5) * vec2(uView.x / max(uView.x, uView.y), uView.y / max(uView.x, uView.y));
  lit *= 1. - uShade * smoothstep(.18, .75, length(edge));
  lit += (grain(at * uView + fract(uTime) * 61.) - .5) * .028;
  color = vec4(lit, 1.);
}`;

const image = (src) => new Promise((done, fail) => { const each = new Image(); each.onload = () => done(each); each.onerror = () => fail(new Error(`${src} could not be loaded`)); each.src = src; });

/** One canvas that can show any painting. Throws where the browser has no WebGL 2. */
export function createLens() {
  const canvas = document.createElement('canvas');
  const wants = { alpha: false, depth: false, antialias: false, powerPreference: 'low-power' };
  if (!canvas.getContext('webgl2', wants)) throw new Error('This browser has no WebGL 2');
  const renderer = new Renderer({ canvas, webgl: 2, dpr: 1, ...wants }); // it is handed the context made above
  const { gl } = renderer;
  const smooth = { generateMipmaps: true, minFilter: gl.LINEAR_MIPMAP_LINEAR, magFilter: gl.LINEAR };
  const plain = { generateMipmaps: false, minFilter: gl.LINEAR, magFilter: gl.LINEAR };
  const value = (start) => ({ value: start });
  const uniforms = { uPaint: value(null), uDepth: value(null), uView: value([1, 1]), uSpan: value([1, 1]), uCenter: value([0.5, 0.5]), uShift: value([0, 0]), uLamp: value([0.5, 0.5]), uLampColor: value([1, 0.72, 0.42]), uAspect: value(1), uFocus: value(0.5), uBlur: value(0), uAmbient: value(1), uLight: value(0), uGlow: value(0), uDolly: value(0), uTime: value(0), uShade: value(0) };
  const program = new Program(gl, { vertex: VERTEX, fragment: FRAGMENT, uniforms, depthTest: false, depthWrite: false });
  if (!gl.getProgramParameter(program.program, gl.LINK_STATUS)) throw new Error('The lens could not be made');
  const mesh = new Mesh(gl, { geometry: new Triangle(gl), program });
  canvas.className = 'film';
  canvas.setAttribute('aria-hidden', 'true');
  let size = [0, 0];
  let fine = 1; // how finely it draws, as a share of the screen's own points

  return {
    canvas,
    async load(paint, depth) {
      const [one, two] = await Promise.all([image(paint), image(depth)]);
      await Promise.all([one.decode(), two.decode()]);
      return { paint: new Texture(gl, { image: one, ...smooth }), depth: new Texture(gl, { image: two, ...plain }), aspect: one.naturalWidth / one.naturalHeight };
    },
    free({ paint, depth }) { gl.deleteTexture(paint.texture); gl.deleteTexture(depth.texture); },
    /** Draw a painting as `shot` describes it. Where the camera would see past the edge of the painting, it stops there. */
    draw(film, shot, lamp, time) {
      const { clientWidth: width, clientHeight: height } = canvas.parentElement;
      if (!width || !height) return;
      const dpr = Math.min(devicePixelRatio || 1, width < 700 ? 1.5 : 1.75) * fine;
      if (size[0] !== width || size[1] !== height || renderer.dpr !== dpr) { size = [width, height]; renderer.dpr = dpr; renderer.setSize(width, height); }
      const view = width / height;
      const { aspect } = film;
      // On a tall screen a wide painting is already seen close, so the camera goes in less.
      const zoom = 1.05 * (1 + (Math.max(1, shot.zoom) - 1) * Math.min(1, Math.max(0.42, view / aspect)));
      const span = view > aspect ? [1 / zoom, aspect / view / zoom] : [view / aspect / zoom, 1 / zoom];
      const hold = (point, part) => Math.min(1 - part / 2 - 0.01, Math.max(part / 2 + 0.01, point));
      Object.assign(uniforms.uView, { value: [width * dpr, height * dpr] });
      uniforms.uSpan.value = span;
      uniforms.uCenter.value = [hold(shot.x / 100, span[0]), hold(1 - shot.y / 100, span[1])];
      uniforms.uShift.value = [shot.driftX, shot.driftY * aspect];
      uniforms.uLamp.value = [lamp[0] / 100, 1 - lamp[1] / 100];
      uniforms.uAspect.value = aspect;
      uniforms.uPaint.value = film.paint;
      uniforms.uDepth.value = film.depth;
      uniforms.uTime.value = time;
      for (const [name, key] of [['uFocus', 'focus'], ['uBlur', 'blur'], ['uAmbient', 'ambient'], ['uLight', 'lamp'], ['uGlow', 'glow'], ['uDolly', 'dolly'], ['uShade', 'shade']]) uniforms[name].value = shot[key];
      renderer.render({ scene: mesh });
    },
    /** Draw less finely, for a device that cannot keep up. Says whether there was anything left to give. */
    ease() { if (fine <= 0.5) return false; fine -= 0.25; return true; },
    end() { canvas.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
