// The eye above the table: panning, zooming, turning and flying.
import * as THREE from '../vendor/three.js';
import { WORLD, clamp, smooth, heightAt } from './core.js';

export const NEAR = 3.4;
export const FAR = 330;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function makeView(canvas, onTouch) {
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 900);
  const pos = new THREE.Vector3(168, 0, 88);
  const goal = pos.clone();
  let dist = 330;
  let distGoal = 330;
  let yaw = 0;
  let yawGoal = 0;
  let tilt = 0;
  let tiltGoal = 0;
  let fly = null;
  let h = 0;
  let insetX = 0;
  const keys = new Set();
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const tmp = new THREE.Vector3();
  const pitch = () => clamp(0.6 + 0.42 * smooth(14, 170, dist) + tilt, 0.3, 1.45);
  const hit = (x, y, out = new THREE.Vector3()) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera({ x: ((x - r.left) / r.width) * 2 - 1, y: (-(y - r.top) / r.height) * 2 + 1 }, camera);
    plane.constant = -h;
    return ray.ray.intersectPlane(plane, out);
  };
  const bound = () => {
    goal.x = clamp(goal.x, 4, WORLD.w - 4);
    goal.z = clamp(goal.z, 3, WORLD.d - 3);
  };
  const stop = () => {
    fly = null;
    onTouch();
  };
  let drag = null;
  let moved = 0;
  const pts = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    moved = 0;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    drag = { turn: e.button === 2 || e.button === 1 || e.shiftKey, x: e.clientX, y: e.clientY };
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      stop();
      distGoal = clamp((distGoal * pinch) / d, NEAR, FAR);
      pinch = d;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 5) return;
    stop();
    if (drag.turn) {
      yawGoal -= dx * 0.005;
      tiltGoal = clamp(tiltGoal + dy * 0.004, -0.4, 0.6);
    } else {
      const a = hit(drag.x, drag.y);
      const b = a && hit(e.clientX, e.clientY, tmp);
      if (a && b) {
        const d = a.sub(b);
        if (d.length() < dist) {
          goal.add(d);
          pos.add(d);
          bound();
          pos.x = clamp(pos.x, 4, WORLD.w - 4);
          pos.z = clamp(pos.z, 3, WORLD.d - 3);
          place();
        }
      }
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    drag = null;
    canvas.classList.remove('held');
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      stop();
      const d = clamp(distGoal * Math.exp(clamp(e.deltaY * (e.deltaMode ? 24 : 1), -160, 160) * 0.0016), NEAR, FAR);
      const p = hit(e.clientX, e.clientY);
      if (p && p.distanceTo(goal) < dist * 1.6) goal.lerp(p.setY(0), (1 - d / distGoal) * (d < distGoal ? 1 : 0.5));
      distGoal = d;
      bound();
    },
    { passive: false },
  );
  const MOVE = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
  };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,[role=dialog]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVE[e.code] || ['KeyQ', 'KeyE', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'].includes(e.code)) {
      keys.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
      stop();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  function place() {
    const p = pitch();
    const c = Math.cos(p) * dist;
    camera.position.set(pos.x + Math.sin(yaw) * c, h + Math.sin(p) * dist, pos.z + Math.cos(yaw) * c);
    camera.near = Math.max(0.4, dist * 0.12);
    camera.far = dist * 3.4 + 160;
    const { width: w, height: k } = camera.userData;
    if (w) camera.setViewOffset(w, k, insetX, -k * 0.035, w, k);
    camera.updateProjectionMatrix();
    camera.lookAt(pos.x, h, pos.z);
    camera.updateMatrixWorld();
  }
  return {
    camera,
    pos,
    get dist() {
      return dist;
    },
    get goalDist() {
      return distGoal;
    },
    get yaw() {
      return yaw;
    },
    get moved() {
      return moved;
    },
    hit,
    resize(w, k) {
      camera.aspect = w / k;
      camera.userData = { width: w, height: k };
      place();
    },
    inset(px) {
      this._in = px;
    },
    turn(a) {
      yaw = yawGoal = a;
    },
    face(a) {
      yawGoal = a;
    },
    zoom(f) {
      fly = null;
      distGoal = clamp(distGoal * f, NEAR, FAR);
    },
    north() {
      yawGoal = Math.round(yaw / 6.28318) * 6.28318;
      tiltGoal = 0;
    },
    follow(x, z, d) {
      fly = null;
      goal.set(x, 0, z);
      if (d) distGoal += (d - distGoal) * 0.02;
    },
    jump(x, z, d) {
      pos.set(x, 0, z);
      goal.copy(pos);
      dist = distGoal = d;
      h = heightAt(x, z) * smooth(120, 30, dist);
      fly = null;
      place();
    },
    /** Glides to a spot, rising on the way when the trip is long. */
    go(x, z, d) {
      const L = Math.hypot(x - pos.x, z - pos.z);
      if (calm) return this.jump(x, z, d);
      fly = {
        from: pos.clone(),
        to: new THREE.Vector3(x, 0, z),
        d0: dist,
        d1: d,
        t: 0,
        T: clamp(1.5 + L * 0.012, 1.6, 4.2),
        up: Math.max(0, Math.min(150, L * 0.85) - Math.max(dist, d) * 0.7),
      };
      goal.copy(fly.to);
      distGoal = d;
      bound();
      fly.to.copy(goal);
    },
    step(dt) {
      insetX += ((this._in || 0) - insetX) * (1 - Math.exp(-dt * 6));
      if (keys.size) {
        const v = dist * 0.72 * dt;
        for (const k of keys) {
          const m = MOVE[k];
          if (m) {
            goal.x += (m[0] * Math.cos(yaw) + m[1] * Math.sin(yaw)) * v;
            goal.z += (-m[0] * Math.sin(yaw) + m[1] * Math.cos(yaw)) * v;
          }
        }
        if (keys.has('KeyQ')) yawGoal -= dt * 1.2;
        if (keys.has('KeyE')) yawGoal += dt * 1.2;
        if (keys.has('Equal') || keys.has('NumpadAdd')) distGoal = clamp(distGoal * (1 - dt * 1.3), NEAR, FAR);
        if (keys.has('Minus') || keys.has('NumpadSubtract')) distGoal = clamp(distGoal * (1 + dt * 1.3), NEAR, FAR);
        bound();
      }
      if (fly) {
        fly.t = Math.min(1, fly.t + dt / fly.T);
        const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (-2 * fly.t + 2) ** 3 / 2;
        pos.lerpVectors(fly.from, fly.to, e);
        dist = fly.d0 * (fly.d1 / fly.d0) ** e + Math.sin(Math.PI * e) * fly.up;
        if (fly.t >= 1) fly = null;
      } else {
        const k = 1 - Math.exp(-dt * 7);
        pos.lerp(goal, k);
        dist *= (distGoal / dist) ** k;
      }
      const q = 1 - Math.exp(-dt * 8);
      yaw += (yawGoal - yaw) * q;
      tilt += (tiltGoal - tilt) * q;
      const th = Math.max(0, heightAt(pos.x, pos.z)) * smooth(130, 26, dist);
      h += (th - h) * (1 - Math.exp(-dt * 5));
      place();
    },
  };
}
