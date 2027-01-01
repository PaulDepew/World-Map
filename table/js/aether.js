// What stirs about a person when you stand close to them: one small weather for each element.
import * as THREE from '../vendor/three.js';

const P2 = Math.PI * 2,
  fr = (v) => v - Math.floor(v),
  h1 = (i, k = 0) => fr(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);
const mat = (c, o = 1, add = 0, lit = 0) =>
  lit
    ? new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 0.28,
        roughness: 0.25,
        flatShading: true,
        transparent: o < 1,
        opacity: o,
      })
    : new THREE.MeshBasicMaterial({
        color: c,
        transparent: o < 1 || !!add,
        opacity: o,
        depthWrite: !(o < 1 || add),
        side: THREE.DoubleSide,
        blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
        toneMapped: !add,
      });
// Soft things that always face you: 0 a spark, 1 a puff of smoke, 2 a tongue of flame
const soft = (kind) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { k: { value: kind } },
    vertexShader:
      'varying vec2 q; varying vec3 c; void main(){ q=position.xy*2.; c=instanceColor; mat4 m=modelViewMatrix*instanceMatrix; vec4 p=m*vec4(0.,0.,0.,1.); float s=length(m[0].xyz); p.xy+=position.xy*s; gl_Position=projectionMatrix*p; }',
    fragmentShader:
      'uniform float k; varying vec2 q; varying vec3 c; void main(){ float r=length(q), a; vec3 o=c; if(k<.5){ a=exp(-r*r*5.)*.95+smoothstep(.34,.20,r); o=mix(c,vec3(1.),smoothstep(.34,.10,r)*.75); } else if(k<1.5) a=.62*pow(max(0.,1.-r),1.4); else { float w=.52*pow(max(0.,1.-(q.y*.5+.5)),.65)*smoothstep(-1.,-.55,q.y); float d=abs(q.x)/max(w,.001); a=smoothstep(1.,.35,d)*.95; o=mix(c,vec3(1.,.93,.55),smoothstep(.75,0.,d)*smoothstep(.35,-.8,q.y)); } if(a<.01) discard; gl_FragColor=vec4(o,min(a,1.)); \n#include <colorspace_fragment>\n }',
  });
const leafG = () => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.quadraticCurveTo(0.34, -0.05, 0, 0.5);
  s.quadraticCurveTo(-0.34, -0.05, 0, -0.5);
  return new THREE.ShapeGeometry(s, 4);
};
const G = {
  spark: () => new THREE.PlaneGeometry(1, 1),
  smoke: () => new THREE.PlaneGeometry(1, 1),
  blaze: () => new THREE.PlaneGeometry(1, 1),
  shard: () => new THREE.OctahedronGeometry(0.5).scale(0.42, 1, 0.42),
  rock: () => new THREE.DodecahedronGeometry(0.5),
  dot: () => new THREE.IcosahedronGeometry(0.5, 1),
  leaf: leafG,
  flake: () => new THREE.CircleGeometry(0.5, 6),
  sheet: () => new THREE.PlaneGeometry(0.7, 1),
  drop: () => new THREE.SphereGeometry(0.5, 8, 6).scale(0.7, 1, 0.7),
  flame: () => new THREE.ConeGeometry(0.34, 1, 6, 3).translate(0, 0.5, 0),
};
const ribbon = (turns, r0, r1, y0, y1, w, c, o, add) => {
  const n = 90,
    p = [],
    ix = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      q = t * turns * P2,
      r = r0 + (r1 - r0) * t,
      y = y0 + (y1 - y0) * t,
      k = Math.sin(Math.PI * t) ** 0.7 * w;
    p.push(Math.cos(q) * r, y - k, Math.sin(q) * r, Math.cos(q) * r, y + k, Math.sin(q) * r);
    if (i < n) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  return new THREE.Mesh(g, mat(c, o, add));
};
// Each: what, how many, colours, and where the i-th of them is at a moment: put(x,y,z, size, turn)
const S = {
  adamas: (H) => [
    [
      'shard',
      9,
      ['#f2a3c8', '#d86a9f', '#ffd3e6'],
      (i, t, p) => {
        const a = (i / 9) * P2 + t * 0.28,
          r = 0.46 + 0.05 * Math.sin(i * 2.3);
        p(
          Math.cos(a) * r,
          H * (0.5 + 0.2 * Math.sin(i * 1.9) + 0.02 * Math.sin(t + i)),
          Math.sin(a) * r,
          0.13 + 0.07 * h1(i),
          a + i,
          0.25,
        );
      },
      1,
    ],
    [
      'shard',
      11,
      ['#e98fba', '#c95a90'],
      (i, t, p) => {
        const a = h1(i, 2) * P2,
          r = 0.3 + 0.3 * h1(i, 3);
        p(Math.cos(a) * r, 0.03, Math.sin(a) * r, 0.1 + 0.2 * h1(i, 4), a, 0.35 * (h1(i, 5) - 0.5));
      },
      1,
    ],
  ],
  kryos: (H) => [
    [
      'flake',
      46,
      ['#ffffff', '#d5ecff'],
      (i, t, p) => {
        const q = fr(h1(i) - t * 0.11),
          a = h1(i, 2) * P2 + t * 0.25,
          r = 0.22 + 0.42 * h1(i, 3);
        p(Math.cos(a) * r, q * H * 1.08, Math.sin(a) * r, 0.02 + 0.014 * h1(i, 4), t + i, t * 0.7 + i);
      },
    ],
    [
      'shard',
      15,
      ['#cfe8fb', '#a7d2f2', '#eef8ff'],
      (i, t, p) => {
        const a = (i / 15) * P2 + h1(i),
          r = 0.34 + 0.22 * h1(i, 3);
        p(Math.cos(a) * r, 0.04, Math.sin(a) * r, 0.08 + 0.16 * h1(i, 4) ** 2, a, 0.5 * (h1(i, 5) - 0.5));
      },
      1,
    ],
  ],
  lumen: (H) => [
    [
      'spark',
      46,
      ['#ffd25e', '#ffe9a0'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.1),
          a = h1(i, 2) * P2 + t * 0.2,
          r = 0.18 + 0.38 * h1(i, 3);
        p(Math.cos(a) * r, q * H * 1.15, Math.sin(a) * r, (0.05 + 0.06 * h1(i, 4)) * Math.sin(Math.PI * q), 0, 0);
      },
      0,
      1,
    ],
  ],
  tempus: () => [
    [
      'spark',
      20,
      ['#7fb8ff', '#a8d4ff'],
      (i, t, p) => {
        const a = h1(i) * P2 + t * 1.3,
          r = 0.44;
        p(Math.cos(a) * r, 0.2 + 1.3 * h1(i, 1), Math.sin(a) * r, 0.085 * (Math.sin(t * 9 + i * 4) > 0.0), 0, 0);
      },
      0,
      1,
    ],
  ],
  est: (H) => [
    [
      'rock',
      13,
      ['#a8886a', '#c9a27a', '#8a6a50'],
      (i, t, p) => {
        const a = (i / 13) * P2 - t * 0.22,
          r = 0.46 + 0.07 * Math.sin(i * 3.1);
        p(
          Math.cos(a) * r,
          H * (0.42 + 0.24 * Math.sin(i * 1.3)) + 0.03 * Math.sin(t * 0.8 + i),
          Math.sin(a) * r,
          0.045 + 0.065 * h1(i),
          a + t * 0.3,
          i,
        );
      },
      1,
    ],
    [
      'spark',
      18,
      ['#ff9a3a'],
      (i, t, p) => {
        const a = (i / 18) * P2 - t * 0.5,
          r = 0.46;
        p(Math.cos(a) * r, H * (0.42 + 0.24 * Math.sin(i * 1.3 - t)), Math.sin(a) * r, 0.055, 0, 0);
      },
      0,
      1,
    ],
  ],
  gaea: (H) => [
    [
      'leaf',
      26,
      ['#8fc05a', '#5f9a48', '#c9d870'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.05),
          a = h1(i, 2) * P2 + t * 0.45 + q * 3,
          r = 0.36 + 0.16 * h1(i, 3);
        p(Math.cos(a) * r, q * H * 0.95, Math.sin(a) * r, 0.055 * Math.sin(Math.PI * q) ** 0.5, a + i, t * 1.1 + i);
      },
    ],
    [
      'leaf',
      40,
      ['#6fa84c', '#4f8a3e', '#a8cc60'],
      (i, t, p) => {
        const a = i * 2.4,
          r = 0.24 + 0.36 * Math.sqrt(h1(i, 2));
        p(Math.cos(a) * r, 0.05, Math.sin(a) * r, 0.09 + 0.07 * h1(i, 3), a, 0.35 * Math.sin(i * 3 + t * 0.4));
      },
    ],
    [
      'rock',
      9,
      ['#ffffff', '#ffd0dc', '#ffe48a'],
      (i, t, p) => {
        const a = i * 1.9,
          r = 0.28 + 0.3 * h1(i, 7);
        p(Math.cos(a) * r, 0.11, Math.sin(a) * r, 0.034, i, i);
      },
      1,
    ],
  ],
  hydor: (H) => [
    [
      'drop',
      30,
      ['#9fe0f5', '#4fb0dc'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.13),
          a = h1(i, 2) * P2 + t * 0.8,
          r = 0.42 + 0.1 * h1(i, 3);
        p(Math.cos(a) * r, H * (0.15 + 0.75 * q), Math.sin(a) * r, 0.03 * Math.sin(Math.PI * q) + 0.006, 0, 0);
      },
      1,
    ],
  ],
  interitus: (H) => [
    [
      'sheet',
      64,
      ['#6fd8cf', '#2f8f88', '#c4f2ec', '#3a4a48'],
      (i, t, p) => {
        const c = fr(t * 0.07 + h1(i) * 0.3),
          q = Math.sin(c * P2) * 0.5 + 0.5,
          a = h1(i, 2) * P2 + q * 1.6,
          r = 0.3 + 0.38 * q * h1(i, 3) + 0.04;
        p(
          Math.cos(a) * r - 0.12 * q,
          H * (0.08 + 0.85 * h1(i, 4)) + 0.2 * q,
          Math.sin(a) * r,
          0.036 * (1.1 - 0.6 * q),
          a + t,
          i + t * 0.6,
        );
      },
    ],
  ],
  aer: (H) => [
    [
      'leaf',
      12,
      ['#e8fbfd', '#bfe9ee'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.16),
          a = q * 9 + i,
          r = 0.4 + 0.18 * q;
        p(Math.cos(a) * r, H * q, Math.sin(a) * r, 0.035 * Math.sin(Math.PI * q), a, t * 2 + i);
      },
    ],
  ],
  nox: (H) => [
    [
      'smoke',
      46,
      ['#150f20', '#2b1e48', '#0c0912'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.07),
          a = h1(i, 2) * P2 + t * 0.18,
          r = 0.26 + 0.26 * h1(i, 3) + 0.1 * q;
        p(Math.cos(a) * r, 0.04 + q * H * 0.55, Math.sin(a) * r, 0.62 * Math.sin(Math.PI * q) ** 0.7 * (1 - 0.4 * q), 0, 0);
      },
    ],
    [
      'spark',
      20,
      ['#a884f5', '#d0bcff'],
      (i, t, p) => {
        const a = h1(i, 5) * P2 + t * 0.12,
          r = 0.3 + 0.3 * h1(i, 6);
        p(
          Math.cos(a) * r,
          H * (0.05 + 0.8 * h1(i, 7)),
          Math.sin(a) * r,
          0.075 * (0.3 + 0.7 * Math.sin(t * 2 + i * 3) ** 2),
          0,
          0,
        );
      },
      0,
      1,
    ],
  ],
  pir: (H) => [
    [
      'blaze',
      30,
      ['#ff5a1e', '#ff8a28', '#f03a18'],
      (i, t, p) => {
        const a = (i / 24) * P2 + h1(i),
          r = 0.34 + 0.16 * h1(i, 3),
          f = 0.55 + 0.45 * Math.sin(t * (6 + 4 * h1(i, 4)) + i * 2);
        const z = 0.22 + 0.26 * f * h1(i, 5);
        p(Math.cos(a) * r, z * 0.46, Math.sin(a) * r, z, 0, 0);
      },
    ],
    [
      'spark',
      40,
      ['#ff9a30', '#ff5a20'],
      (i, t, p) => {
        const q = fr(h1(i, 1) + t * 0.22),
          a = h1(i, 2) * P2 + Math.sin(t + i) * 0.4,
          r = 0.22 + 0.34 * h1(i, 3);
        p(Math.cos(a) * r - 0.1 * q, q * H * 1.1, Math.sin(a) * r, 0.075 * (1 - q), 0, 0);
      },
    ],
  ],
  aether: (H) => [
    [
      'spark',
      54,
      ['#ffb7d5', '#ffe9a0', '#a8d4ff', '#b7f0d0', '#e2c8ff', '#ffffff'],
      (i, t, p) => {
        const q = i / 54,
          a = q * P2 * 3 + t * 0.5,
          r = 0.46 + 0.05 * Math.sin(q * P2 * 5 + t);
        p(Math.cos(a) * r, H * (0.06 + 0.96 * q), Math.sin(a) * r, 0.06 + 0.035 * Math.sin(t * 2 + i), 0, 0);
      },
    ],
  ],
  malicor: (H) => [
    [
      'smoke',
      30,
      ['#2a0a10', '#14060a', '#3d0f18'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.09),
          a = h1(i, 2) * P2 - t * 0.25,
          r = 0.26 + 0.24 * h1(i, 3);
        p(Math.cos(a) * r, 0.04 + q * H * 0.5, Math.sin(a) * r, 0.5 * Math.sin(Math.PI * q) ** 0.7, 0, 0);
      },
    ],
    [
      'spark',
      30,
      ['#ff4a5e', '#c2203a'],
      (i, t, p) => {
        const q = fr(h1(i, 1) + t * 0.16),
          a = h1(i, 2) * P2 + q * 2,
          r = 0.3 + 0.26 * h1(i, 3);
        p(Math.cos(a) * r, q * H, Math.sin(a) * r, 0.065 * (1 - q), 0, 0);
      },
    ],
    [
      'sheet',
      26,
      ['#1a0c0e', '#4a141e'],
      (i, t, p) => {
        const q = fr(h1(i, 4) + t * 0.08),
          a = h1(i, 5) * P2 + t * 0.2,
          r = 0.34 + 0.22 * h1(i, 6);
        p(Math.cos(a) * r, q * H * 1.05, Math.sin(a) * r, 0.034 * Math.sin(Math.PI * q), a + t, t + i);
      },
    ],
  ],
  non: (H) => [
    [
      'shard',
      26,
      ['#8a97e6', '#4c56b8', '#c7cdfb'],
      (i, t, p) => {
        const q = fr(h1(i) + t * 0.12),
          a = h1(i, 2) * P2 + q * 7,
          r = 0.62 * (1 - q) + 0.05;
        p(
          -0.06 + Math.cos(a) * r,
          H * 1.02 + 0.16 * (1 - q) * Math.sin(i),
          0.3 + Math.sin(a) * r,
          0.034 * Math.sin(Math.PI * q),
          a,
          a,
        );
      },
      1,
    ],
  ],
};
export function makeAura(key, glow, H = 1.8) {
  const g = new THREE.Group(),
    T = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    V = new THREE.Vector3(),
    Z = new THREE.Vector3(),
    sets = [],
    more = [],
    col = glow;
  for (const [shape, n, colors, put, lit, add, op] of S[key](H)) {
    const m = new THREE.InstancedMesh(
      G[shape](),
      { spark: 1, smoke: 1, blaze: 1 }[shape] ? soft({ spark: 0, smoke: 1, blaze: 2 }[shape]) : mat('#ffffff', op || 1, add, lit),
      n,
    );
    if (lit) m.material.emissive.set(col);
    const cs = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) m.setColorAt(i, cs[i % cs.length]);
    m.frustumCulled = false;
    m.castShadow = !!lit;
    g.add(m);
    sets.push({ m, n, put });
  }
  const add = (m, f) => {
    m.material.transparent = true;
    g.add(m);
    more.push([m, f, m.material.opacity]);
  };
  if (key === 'lumen') {
    add(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.007, 8, 48), mat('#ffd45e')), (m, t) => {
      m.position.set(-0.05, H * 1.06 + 0.01 * Math.sin(t), 0);
      m.rotation.set(Math.PI / 2, 0.18, 0);
    });
    for (let i = 0; i < 12; i++)
      add(new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.1), mat('#ffd45e')), (m, t) => {
        const a = (i / 12) * P2 + t * 0.1;
        m.position.set(-0.05 + Math.cos(a) * 0.225, H * 1.06, Math.sin(a) * 0.225);
        m.rotation.set(Math.PI / 2, 0, -a + Math.PI / 2, 'XYZ');
        m.scale.y = 0.6 + 0.4 * Math.sin(t * 2 + i) ** 2;
      });
  }
  if (key === 'hydor') {
    add(ribbon(1.6, 0.5, 0.4, 0.18, H * 0.8, 0.03, '#5fc0e6', 0.78), (m, t) => {
      m.rotation.y = -t * 0.8;
    });
    add(ribbon(1.4, 0.4, 0.52, 0.1, H * 0.7, 0.02, '#bfeaf8', 0.8), (m, t) => {
      m.rotation.y = -t * 0.8 + 2.6;
    });
  }
  if (key === 'aer')
    for (let i = 0; i < 5; i++)
      add(
        ribbon(
          1.1 + 0.15 * i,
          0.34 + 0.05 * i,
          0.6 - 0.03 * i,
          H * (0.08 + 0.16 * i),
          H * (0.34 + 0.17 * i),
          0.016 + 0.006 * (i % 2),
          i % 2 ? '#ffffff' : '#9fe2ea',
          0.62,
        ),
        (m, t) => {
          m.rotation.y = -t * (1.3 + 0.2 * i) + i * 1.9;
        },
      );
  if (key === 'non') {
    add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), mat('#05060c')), (m) => m.position.set(-0.06, H * 1.02, 0.3));
    for (const [r, c, k] of [
      [0.125, '#8a97e6', 1],
      [0.165, '#c7cdfb', -1],
    ])
      add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.006, 6, 50), mat(c)), (m, t) => {
        m.position.set(-0.06, H * 1.02, 0.3);
        m.rotation.set(1.25 + 0.1 * k, 0.35 * k, t * k);
      });
  }
  if (key === 'tempus')
    for (let i = 0; i < 6; i++) {
      const g1 = new THREE.BufferGeometry();
      g1.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(11 * 6), 3));
      const ix = [];
      for (let j = 0; j < 10; j++) ix.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2);
      g1.setIndex(ix);
      const m = new THREE.Mesh(g1, mat(i % 2 ? '#e8f4ff' : '#6fb0ff'));
      m.frustumCulled = false;
      add(m, (m, t) => {
        const k = Math.floor(t * 7 + i * 0.37),
          a = h1(k, i) * P2,
          p = g1.attributes.position;
        m.visible = h1(k, i + 9) > 0.35;
        for (let j = 0; j <= 10; j++) {
          const q = j / 10,
            a2 = a + 0.9 * q + (h1(k * 11 + j, i) - 0.5) * 0.35,
            r = 0.36 + 0.16 * h1(k * 13 + j, i + 3),
            y = H * (0.05 + 0.3 * h1(k, i + 1)) + q * H * 0.48 + (h1(k * 7 + j, i) - 0.5) * 0.08,
            w = 0.012 * Math.sin(Math.PI * (q * 0.9 + 0.05));
          p.setXYZ(j * 2, Math.cos(a2) * r, y - w, Math.sin(a2) * r);
          p.setXYZ(j * 2 + 1, Math.cos(a2) * r, y + w, Math.sin(a2) * r);
        }
        p.needsUpdate = true;
      });
    }
  g.step = (t, k = 1) => {
    for (const { m, n, put } of sets) {
      for (let i = 0; i < n; i++)
        put(i, t, (x, y, z, s, ry, rx) => {
          E.set(rx, ry, rx * 0.3);
          m.setMatrixAt(i, T.compose(V.set(x, y, z), Q.setFromEuler(E), Z.setScalar(Math.max(s * k, 1e-5))));
        });
      m.instanceMatrix.needsUpdate = true;
    }
    for (const [m, f, o] of more) {
      f(m, t);
      m.material.opacity = o * k;
    }
  };
  g.step(0);
  g.dispose = () => {
    for (const m of g.children) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose?.();
    }
  };
  return g;
}
