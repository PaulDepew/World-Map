/**
 * Weather for a story's cover, for a painting, or for the air above the page, drawn on one small canvas. It runs only
 * while its picture is on screen and the tab is in front, and holds still for anyone who has asked for less movement.
 */
const rand = (low, high) => low + Math.random() * (high - low);

// Each kind: how many motes per million pixels, its color on a dark page and in ink on a light one, how a mote is made,
// how it moves in a second, and how it is drawn.
export const KINDS = {
  rain: {
    density: 190, tint: '200,214,226', ink: '58,80,92',
    make: () => ({ speed: rand(620, 980), long: rand(12, 26), alpha: rand(0.1, 0.35) }),
    move: (mote, t) => { mote.y += mote.speed * t; mote.x -= mote.speed * 0.12 * t; },
    draw: (pen, mote) => { pen.beginPath(); pen.moveTo(mote.x, mote.y); pen.lineTo(mote.x + mote.long * 0.12, mote.y - mote.long); pen.stroke(); },
  },
  snow: {
    density: 130, tint: '240,244,246', ink: '255,255,255',
    make: () => ({ speed: rand(18, 60), size: rand(0.8, 2.8), alpha: rand(0.3, 0.85), sway: rand(0, 7) }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.sin(now / 1400 + mote.sway) * 14 * t; },
  },
  embers: {
    density: 60, tint: '255,150,70', ink: '188,72,16',
    make: () => ({ speed: rand(-70, -22), size: rand(0.8, 2.4), alpha: rand(0.3, 0.95), sway: rand(0, 7), glow: true }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.sin(now / 900 + mote.sway) * 22 * t; },
  },
  wytchlight: {
    density: 38, tint: '168,235,150', ink: '58,118,48',
    make: () => ({ speed: rand(-16, -4), size: rand(1.2, 3.2), alpha: rand(0.25, 0.8), sway: rand(0, 7), glow: true, pulse: true }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.cos(now / 2300 + mote.sway) * 12 * t; },
  },
  smoke: {
    density: 26, tint: '120,176,236', ink: '52,92,150', soft: true,
    make: () => ({ speed: rand(-30, -10), size: rand(24, 80), alpha: rand(0.05, 0.14), sway: rand(0, 7) }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.sin(now / 2600 + mote.sway) * 18 * t; },
  },
  shadows: {
    density: 26, tint: '4,8,12', soft: true,
    make: () => ({ speed: rand(-24, 24), size: rand(50, 150), alpha: rand(0.1, 0.26), sway: rand(0, 7) }),
    move: (mote, t, now) => { mote.x += mote.speed * t; mote.y += Math.sin(now / 3000 + mote.sway) * 10 * t; },
  },
  stars: {
    density: 170, tint: '232,236,255', ink: '120,110,80',
    make: () => ({ speed: rand(1, 5), size: rand(0.5, 1.7), alpha: rand(0.25, 0.95), sway: rand(0, 7), pulse: true }),
    move: (mote, t) => { mote.x -= mote.speed * t; },
  },
  motes: {
    density: 70, tint: '255,226,150', ink: '150,104,24',
    make: () => ({ speed: rand(3, 14), size: rand(0.6, 1.8), alpha: rand(0.2, 0.7), sway: rand(0, 7), pulse: true }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.sin(now / 2400 + mote.sway) * 9 * t; },
  },
  leaves: {
    density: 34, tint: '232,196,104', ink: '156,84,22',
    make: () => ({ speed: rand(16, 46), size: rand(1.4, 3.4), alpha: rand(0.25, 0.7), sway: rand(0, 7), glow: true }),
    move: (mote, t, now) => { mote.x += mote.speed * t; mote.y += (Math.sin(now / 1100 + mote.sway) * 20 + 9) * t; },
  },
  fireflies: {
    density: 26, tint: '246,224,110', ink: '166,120,10',
    make: () => ({ speed: rand(-9, 9), size: rand(1.2, 2.6), alpha: rand(0.35, 0.95), sway: rand(0, 7), glow: true, pulse: true }),
    move: (mote, t, now) => { mote.y += Math.sin(now / 1700 + mote.sway * 2) * 16 * t; mote.x += (Math.cos(now / 2100 + mote.sway) * 20 + mote.speed) * t; },
  },
  ash: {
    density: 90, tint: '176,180,180', ink: '88,84,80',
    make: () => ({ speed: rand(9, 30), size: rand(0.7, 2.3), alpha: rand(0.25, 0.7), sway: rand(0, 7) }),
    move: (mote, t, now) => { mote.y += mote.speed * t; mote.x += Math.sin(now / 2000 + mote.sway) * 18 * t; },
  },
  starfall: {
    density: 26, tint: '236,240,255', ink: '110,104,84',
    make: () => ({ speed: rand(150, 420), long: rand(26, 90), alpha: rand(0.2, 0.85) }),
    move: (mote, t) => { mote.y += mote.speed * t; mote.x -= mote.speed * 0.26 * t; },
    draw: (pen, mote) => {
      const { x, y, long } = mote;
      const tail = pen.createLinearGradient(x, y, x + long * 0.26, y - long);
      tail.addColorStop(0, pen.fillStyle);
      tail.addColorStop(1, 'rgba(255,255,255,0)');
      const plain = pen.strokeStyle;
      pen.strokeStyle = tail;
      pen.beginPath(); pen.moveTo(x, y); pen.lineTo(x + long * 0.26, y - long); pen.stroke();
      pen.strokeStyle = plain;
      pen.beginPath(); pen.arc(x, y, 1.3, 0, Math.PI * 2); pen.fill();
    },
  },
  // Dust in a moment that has stopped: it hangs where it is.
  still: {
    density: 90, tint: '214,232,246', ink: '70,96,120',
    make: () => ({ size: rand(0.7, 2.2), alpha: rand(0.3, 0.8) }),
    move: () => {},
  },
};
/** Smoke and shadow have no edge, so each puff is one soft picture, drawn once and then only stretched. */
const puffs = new Map();
function puff(color) {
  if (!puffs.has(color)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const pen = canvas.getContext('2d');
    const soft = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [[0, 1], [0.35, 0.62], [0.7, 0.16], [1, 0]]) soft.addColorStop(at, `rgba(${color},${alpha})`);
    pen.fillStyle = soft;
    pen.fillRect(0, 0, 128, 128);
    puffs.set(color, canvas);
  }
  return puffs.get(color);
}
const cloud = (pen, mote, color) => { const wide = mote.size * 3.2; pen.drawImage(puff(color), mote.x - wide / 2, mote.y - wide / 2, wide, wide); };
const dot = (pen, mote) => { pen.beginPath(); pen.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2); pen.fill(); if (mote.glow) { pen.globalAlpha *= 0.22; pen.beginPath(); pen.arc(mote.x, mote.y, mote.size * 3.4, 0, Math.PI * 2); pen.fill(); } };

export function createAmbience(canvas, name, moving) { // `name` may be left out, and nothing falls until `turn` names something
  let kind = KINDS[name];
  let light = false;
  let change = 0;
  const pen = canvas.getContext('2d');
  let motes = [];
  let frame = 0;
  let last = 0;
  let seen = true;
  let width = 0;
  let height = 0;

  function fit() {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = kind ? Math.min(260, Math.round((width * height * kind.density) / 1e6)) : 0;
    motes = Array.from({ length: count }, () => ({ x: rand(0, width), y: rand(0, height), size: 1, ...kind.make() }));
    paint(0);
  }
  function paint(now) {
    pen.clearRect(0, 0, width, height);
    if (!kind) return;
    const color = (light && kind.ink) || kind.tint;
    pen.fillStyle = pen.strokeStyle = `rgb(${color})`;
    for (const mote of motes) {
      pen.globalAlpha = mote.alpha * (mote.pulse ? 0.65 + 0.35 * Math.sin(now / 700 + mote.sway * 3) : 1);
      if (kind.soft) cloud(pen, mote, color); else (kind.draw ?? dot)(pen, mote);
    }
  }
  function tick(now) {
    const t = Math.min((now - last) / 1000, 0.05);
    last = now;
    for (const mote of motes) {
      kind.move(mote, t, now);
      const edge = mote.size + (mote.long ?? 30);
      if (mote.y > height + edge) mote.y = -edge; else if (mote.y < -edge) mote.y = height + edge;
      if (mote.x > width + edge) mote.x = -edge; else if (mote.x < -edge) mote.x = width + edge;
    }
    paint(now);
    frame = requestAnimationFrame(tick);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (moving && kind && seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  const sized = new ResizeObserver(fit);
  const watched = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; update(); });
  sized.observe(canvas);
  watched.observe(canvas);
  document.addEventListener('visibilitychange', update);

  return {
    /** Let one weather clear and another come in. `onLight` is whether the page beneath is a light one. */
    turn(next, onLight) {
      if (KINDS[next] === kind && onLight === light) return;
      clearTimeout(change);
      canvas.classList.remove('is-falling');
      change = setTimeout(() => {
        kind = KINDS[next];
        light = onLight;
        fit();
        update();
        canvas.classList.toggle('is-falling', Boolean(kind));
      }, 500);
    },
    setMoving(value) { moving = value; update(); },
    stop() {
      clearTimeout(change);
      moving = false;
      update();
      sized.disconnect();
      watched.disconnect();
      document.removeEventListener('visibilitychange', update);
    },
  };
}
