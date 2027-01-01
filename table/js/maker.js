// "Make your traveler": a character from the three quizzes, or chosen here. The map's own renderer draws the figure while the map waits.
import * as THREE from '../vendor/three.js';
import { FullScreenQuad } from '../vendor/Pass.js';
import { U, clamp } from './core.js';
import { makePerson } from './avatar.js';
import { book, entry, whole, unpack, pack, keep, LOOKS, DYES, ONE_FRAME } from './person.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(Boolean));
  return n;
};
const HATS = {
  aerie: 'Cap',
  meren: 'Hat',
  frontier: 'Hat',
  eprosi: 'Veil',
  sun: 'Head wrap',
  salt: 'Bandana',
  whistle: 'Hood',
  vanwa: 'Hood',
  banner: 'Helm',
  river: 'Hat',
  velkin: 'Hood',
};
const HAIR = {
  caledoni: ['Short', 'Long', 'Tied'],
  aerie: ['Short', 'Tied', 'Long'],
  meren: ['Tied', 'Long', 'Locs'],
  frontier: ['Short', 'Tied', 'Long'],
  eprosi: ['Long', 'Braid', 'Locs'],
  sun: ['Locs', 'Short', 'Long'],
  hird: ['Long', 'Braid', 'Wild'],
  salt: ['Locs', 'Short', 'Long'],
  whistle: ['Long', 'Locs', 'Short'],
  elenel: ['Long', 'Braid', 'Tied'],
  vanwa: ['Long', 'Tied', 'Braid'],
  shadow: ['Wild', 'Long', 'Tied'],
  banner: ['Short', 'Tied', 'Long'],
  river: ['Locs', 'Tied', 'Short'],
  rock: ['Braid', 'Wild', 'Locs'],
};
const SMOOTH = ['aerie', 'eprosi', 'elenel', 'vanwa', 'banner', 'river', ...ONE_FRAME];
const SKIN = { exion: 'Metal', pride: 'Coat', empire: 'Coat' };
const HAIRC = { dova: 'Markings', gill: 'Fins', pride: 'Mane', empire: 'Stripes', velkin: 'Tufts' };
const NAMES = ['Wren', 'Isaure', 'Tamsin', 'Orso', 'Bram', 'Sable', 'Ilka', 'Corvin', 'Neri', 'Halvard', 'Mirel', 'Joss'];
const any = (l) => l[Math.floor(Math.random() * l.length)];

/** The little stage the figure stands on. */
function makeStage(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 60);
  const key = new THREE.DirectionalLight('#ffe9c8', 3.3);
  key.position.set(3.5, 5, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2.5, bottom: -1, near: 0.1, far: 14 });
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.01;
  const back = new THREE.DirectionalLight('#9fc0ff', 1.3);
  back.position.set(-4, 3, -3);
  const mat = (color) => new THREE.MeshLambertMaterial({ color });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.9, 0.07, 72), [
    mat('#55503f'),
    mat('#8d8264'),
    mat('#222222'),
  ]);
  plinth.position.y = -0.036;
  plinth.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.64, 72), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.004;
  scene.add(key, back, new THREE.HemisphereLight('#b9cbe0', '#8a7660', 2), plinth, ring);
  const film = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const print = new THREE.ShaderMaterial({
    uniforms: { tA: { value: film.texture }, uR: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D tA; uniform float uR; varying vec2 vU;
      vec3 film(vec3 c){ c*=1.22/.6; const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c=a*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return clamp(b*c,0.,1.); }
      void main(){ vec4 c=texture2D(tA,vU); vec2 p=(vU-vec2(.5,.52))/vec2(.70,.62); float r=length(p); vec3 g=mix(vec3(.27,.32,.31),vec3(.125,.16,.17),smoothstep(0.,.55,r)); g=mix(g,vec3(.055,.075,.082),smoothstep(.55,1.,r));
        vec3 o=pow(film(c.rgb/max(c.a,.001)),vec3(1./2.2)); gl_FragColor=vec4(mix(g,o,clamp(c.a,0.,1.)),1.); }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(print);
  return { scene, camera, ring, film, quad, renderer };
}

export function makeMaker({ renderer, onSave }) {
  const box = $('maker');
  const view = $('mk-view');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stage = null;
  let me = null;
  let one = null;
  let calls = 0;
  let spin = 0.48;
  let near = 1;
  let want = 1;
  let walk = false;
  let gait = 0;
  let pace = 0;
  let time = 1.7;
  let typing = 0;
  let held = null;

  async function show() {
    const mine = ++calls;
    const wait = setTimeout(
      () => {
        $('mk-busy').hidden = false;
      },
      one ? 500 : 0,
    );
    try {
      const next = await makePerson(me);
      if (mine !== calls) return next.dispose();
      if (one) {
        stage.scene.remove(one);
        one.dispose();
      }
      one = next;
      one.scale.setScalar(one.size);
      stage.ring.material.color.set(one.glow);
      stage.scene.add(one);
      $('mk-busy').hidden = true;
      $('mk-busy').textContent = 'Calling them in';
      box.dataset.shown = mine;
    } catch (e) {
      if (mine !== calls) return;
      $('mk-busy').hidden = false;
      $('mk-busy').textContent = 'They could not be drawn. Check your connection and choose again.';
      console.warn(e);
    } finally {
      clearTimeout(wait);
      if (mine === calls && one) $('mk-busy').hidden = $('mk-busy').textContent === 'Calling them in';
    }
  }
  function after() {
    const faith = entry('faith', me.faith);
    const patron = book.patrons[me.faith].find((p) => p[0] === me.patron)[1];
    const e = entry('aether', me.aether);
    $('mk-name').textContent = me.who || 'Your traveler';
    $('mk-line').textContent = `${entry('people', me.people).n}. ${e.n}, ${e.t}. ${faith.n}: ${patron}.`;
    $('mk-code').textContent = `c=${pack(me)}`;
    $('mk-keep').textContent =
      `They carry the ${faith.keep}, ${me.hold === 1 || me.hold === 3 ? 'tucked at the belt' : 'worn on the chest'}.`;
    show();
  }
  const radio = (name, v, on, face, f, label) => {
    const i = el('input', { type: 'radio', name, value: v, checked: on, onchange: f });
    if (label) i.ariaLabel = label;
    return el('label', {}, i, face);
  };
  const fill = (s, l, v) =>
    s.replaceChildren(...l.map(([k, n]) => el('option', { value: k, textContent: n, selected: String(k) === String(v) })));
  const faiths = () => {
    fill($('mk-patron'), book.patrons[me.faith], me.patron);
    fill(
      $('mk-hold'),
      book.hold.map((h, i) => [i, h[0]]),
      me.hold,
    );
  };
  function looks() {
    const L = me.look;
    const kin = LOOKS[me.people] || LOOKS.human;
    const rows = [];
    const row = (n, k) => {
      k.role = 'radiogroup';
      k.ariaLabel = n;
      rows.push(el('div', { className: 'row' }, el('b', { textContent: n }), k));
    };
    const plain = (k, l) =>
      el(
        'div',
        { className: 'chips plain' },
        ...l.map(([v, n]) =>
          radio(`mk-${k}`, v, L[k] === v, el('span', { textContent: n }), () => {
            L[k] = v;
            after();
            if (k !== 'frame') return;
            looks();
            box.querySelector(`input[name=mk-frame][value="${v}"]`).focus();
          }),
        ),
      );
    const dots = (k, l, own) =>
      el(
        'div',
        { className: 'dots' },
        ...(own ? [null, ...l] : l).map((c, i) => {
          const face = el('span', c ? {} : { className: 'own', title: 'Their own colors' });
          if (c) face.style.setProperty('--c', c);
          const set = () => {
            if (c) L[k] = c;
            else delete L[k];
            after();
          };
          return radio(
            `mk-${k}`,
            c || '',
            c ? L[k] === c : !L[k],
            face,
            set,
            c ? `Color ${i + (own ? 0 : 1)}` : 'Their own colors',
          );
        }),
      );
    if (!ONE_FRAME.includes(me.people))
      row(
        'Frame',
        plain('frame', [
          [0, 'Broad'],
          [1, 'Slender'],
        ]),
      );
    if (HAIR[me.people])
      row(
        'Hair',
        plain(
          'hair',
          HAIR[me.people].map((n, i) => [i + 1, n]),
        ),
      );
    if (!SMOOTH.includes(me.people) && !L.frame)
      row(
        'Beard',
        plain('beard', [
          [1, 'Bearded'],
          [0, 'Shaven'],
        ]),
      );
    if (HATS[me.people])
      row(
        HATS[me.people],
        plain('hat', [
          [1, 'On'],
          [0, 'Off'],
        ]),
      );
    row(SKIN[me.people] || 'Skin', dots('skin', kin.skin));
    if (kin.hair.length > 1) row(HAIRC[me.people] || 'Hair color', dots('hairc', kin.hair));
    row('Main cloth', dots('main', DYES, true));
    row('Second cloth', dots('second', DYES, true));
    row(
      'Trim',
      plain('trim', [
        [1, 'Your element'],
        [0, 'Their people'],
      ]),
    );
    $('mk-looks').replaceChildren(...rows);
  }
  function all() {
    $('mk-who').value = me.who;
    $('mk-people').replaceChildren(
      ...book.people.map((p) =>
        radio(
          'mk-people',
          p.k,
          p.k === me.people,
          el('span', {}, el('img', { src: `art/${p.k}.webp`, alt: '', width: 56, height: 56 }), p.n),
          () => {
            me = whole({ ...me, people: p.k, look: { trim: me.look.trim } });
            looks();
            after();
          },
        ),
      ),
    );
    $('mk-aether').replaceChildren(
      ...book.aether.map((a) => {
        const face = el('span', {}, el('i'), el('b', { textContent: a.n }), el('small', { textContent: a.m }));
        face.style.setProperty('--c', a.g);
        return radio('mk-aether', a.k, a.k === me.aether, face, () => {
          me.aether = a.k;
          after();
        });
      }),
    );
    fill(
      $('mk-faith'),
      book.faith.map((f) => [f.k, f.n]),
      me.faith,
    );
    faiths();
    looks();
    after();
  }

  const zoom = (v) => {
    want = clamp(v, 0.25, 1.25);
    $('mk-face').setAttribute('aria-pressed', want < 0.5);
  };
  view.onpointerdown = (e) => {
    held = e.clientX;
    view.setPointerCapture(e.pointerId);
  };
  view.onpointermove = (e) => {
    if (held === null) return;
    spin -= (e.clientX - held) * 0.009;
    held = e.clientX;
  };
  view.onpointerup = view.onpointercancel = () => {
    held = null;
  };
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(want * Math.exp(e.deltaY * 0.0012));
    },
    { passive: false },
  );
  view.onkeydown = (e) => {
    const turn = { ArrowLeft: 0.2, ArrowRight: -0.2 }[e.key];
    const lean = { ArrowUp: 0.85, ArrowDown: 1 / 0.85 }[e.key];
    if (!turn && !lean) return;
    e.preventDefault();
    spin += turn || 0;
    if (lean) zoom(want * lean);
  };
  $('mk-walk').onclick = () => {
    walk = !walk;
    $('mk-walk').setAttribute('aria-pressed', walk);
  };
  $('mk-face').onclick = () => zoom(want < 0.5 ? 1 : 0.27);
  $('mk-any').onclick = () => {
    const faith = any(book.faith).k;
    me = whole({
      who: any(NAMES),
      people: any(book.people).k,
      aether: any(book.aether.slice(0, 12)).k,
      faith,
      patron: any(book.patrons[faith])[0],
      hold: Math.floor(Math.random() * book.hold.length),
      look: Math.random() < 0.5 ? { main: any(DYES), second: any(DYES) } : {},
    });
    all();
  };
  $('mk-who').oninput = () => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      me.who = $('mk-who').value.trim();
      after();
    }, 250);
  };
  $('mk-faith').onchange = () => {
    me.faith = $('mk-faith').value;
    [[me.patron]] = book.patrons[me.faith];
    faiths();
    after();
  };
  $('mk-patron').onchange = () => {
    me.patron = $('mk-patron').value;
    after();
  };
  $('mk-hold').onchange = () => {
    me.hold = +$('mk-hold').value;
    after();
  };
  $('mk-link').oninput = () => {
    const text = $('mk-link').value.trim();
    const c = text && unpack(text);
    if (c) {
      me = whole(c);
      all();
    }
    $('mk-said').textContent = !text
      ? ''
      : c
        ? `${me.who || 'Your character'} is here.`
        : 'That link has no character in it. Copy the link from your character report in any of the quizzes.';
  };
  box.addEventListener('close', () => {
    clearTimeout(typing);
    me.who = $('mk-who').value.trim().slice(0, 60);
    me = whole(me);
    calls++;
    keep(me);
    onSave(me);
    if (one) {
      stage.scene.remove(one);
      one.dispose();
      one = null;
    }
  });
  $('mk-go').onclick = () => box.close();

  return {
    get open() {
      return box.open;
    },
    /** c: the character to begin with. note: a line to greet them with. */
    begin(c, note = '') {
      stage ??= makeStage(renderer);
      me = whole(c || {});
      $('mk-link').value = '';
      $('mk-said').textContent = note;
      $('mk-busy').textContent = 'Calling them in';
      near = want = 1;
      zoom(1);
      if (!box.open) box.showModal();
      all();
    },
    frame(dt) {
      const r = renderer;
      const b = view.getBoundingClientRect();
      const k = Math.min(2, devicePixelRatio);
      const w = Math.max(2, Math.round(b.width * k));
      const h = Math.max(2, Math.round(b.height * k));
      if (stage.film.width !== w || stage.film.height !== h) stage.film.setSize(w, h);
      const cam = stage.camera;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      if (!calm || walk) time += dt;
      near += (want - near) * Math.min(1, dt * 7);
      pace += ((walk ? 1 : 0) - pace) * Math.min(1, dt * 5);
      if (walk) gait = (gait + dt * 0.85) % 1000;
      if (one) {
        one.own.uMove.value = pace;
        one.own.uGait.value = gait;
        one.rotation.y = -spin;
        one.step(time);
        const t = clamp((1 - near) / 0.75, 0, 1);
        const y = one.tall * (0.53 * (1 - t) + 0.93 * t);
        const d = (Math.max(one.tall * 1.42, 1.95 / Math.min(1.1, cam.aspect)) / 2 / Math.tan(0.192)) * near;
        cam.position.set(d * 0.985, y + d * 0.11, 0);
        cam.lookAt(0, y, 0);
      }
      // The land is asleep while the figure is drawn: no focus, no night, and a clock of its own
      const was = [U.uFocus.value.clone(), U.uTime.value, U.uNight.value, U.uDusk.value];
      U.uFocus.value.set(0, 0, 1e4);
      U.uTime.value = time;
      U.uNight.value = U.uDusk.value = 0;
      const ink = r.getClearColor(new THREE.Color());
      const a = r.getClearAlpha();
      r.info.reset();
      r.shadowMap.needsUpdate = true;
      r.setClearColor(0, 0);
      r.setRenderTarget(stage.film);
      r.clear();
      r.render(stage.scene, cam);
      r.setRenderTarget(null);
      r.setViewport(b.left, innerHeight - b.bottom, b.width, b.height);
      stage.quad.render(r);
      r.setViewport(0, 0, innerWidth, innerHeight);
      r.setClearColor(ink, a);
      U.uFocus.value.copy(was[0]);
      [, U.uTime.value, U.uNight.value, U.uDusk.value] = was;
    },
  };
}
