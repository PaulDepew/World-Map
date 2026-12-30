import { calmMotion } from './dom.js';
import { recall } from './store.js';

const SHOT = { x: 50, y: 50, zoom: 1, focus: 0.5, blur: 0, ambient: 0.86, lamp: 0.3, lampX: 50, lampY: 20, reach: 2.5, glow: 0.25, dolly: 0, shade: 0.12, air: 0, storm: 0, stir: 0 };

/**
 * Gives a still picture the depth that the films in the stories have: it leans with the pointer, breathes a little, and
 * light moves across it. It draws over the picture, which stays where it is, and leaves when the page does.
 * Nothing happens where movement is turned off, or where the picture cannot be drawn this way.
 */
export async function enliven(frame, picture, depth) {
  if (calmMotion() || recall('reading', {})?.motion === false) return;
  let lens = null;
  try {
    const { createLens } = await import('../reader/lens.js');
    if (!frame.isConnected) return;
    lens = createLens();
    const film = await lens.load(picture, depth, { light: 'pale' });
    if (!frame.isConnected) { lens.end(); return; }
    const covers = getComputedStyle(frame.querySelector('img')).objectFit === 'cover';
    const goal = { x: 0, y: 0 };
    const hand = { x: 0, y: 0 };
    frame.addEventListener('pointermove', ({ clientX, clientY, pointerType }) => {
      if (pointerType !== 'mouse') return;
      const box = frame.getBoundingClientRect();
      goal.x = (clientX - box.left) / box.width - 0.5;
      goal.y = (clientY - box.top) / box.height - 0.5;
    }, { passive: true });
    frame.addEventListener('pointerleave', () => { goal.x = 0; goal.y = 0; });
    let gone = false;
    lens.canvas.addEventListener('webglcontextlost', () => { gone = true; });
    let last = performance.now();
    let slow = 0;
    const draw = (now) => {
      if (gone || !frame.isConnected || slow > 40) { lens.end(); return; }
      requestAnimationFrame(draw);
      const box = frame.getBoundingClientRect();
      const passed = now - last;
      last = now;
      if (box.bottom < 0 || box.top > innerHeight || document.hidden) { slow = 0; return; }
      slow = Math.max(0, slow + (passed > 60 ? 1 : -2)); // a device that cannot keep up gets its picture back
      const ease = 1 - Math.exp(-passed * 0.004);
      hand.x += (goal.x - hand.x) * ease;
      hand.y += (goal.y - hand.y) * ease;
      const time = now / 1000;
      // A picture shown whole keeps its margins, and its own colors run softly out into them.
      const whole = !covers && Math.abs(box.width / box.height / film.aspect - 1) > 0.04;
      lens.draw(film, { ...SHOT, zoom: whole ? 0 : 1, driftX: Math.sin(time * 0.45) * 0.008 - hand.x * 0.034, driftY: Math.sin(time * 0.33 + 1) * 0.005 + hand.y * 0.024, lampX: 50 + Math.sin(time * 0.24) * 26 + hand.x * 40, lampY: 24 + hand.y * 30 }, time);
      lens.canvas.classList.add('is-drawn');
    };
    frame.append(lens.canvas);
    requestAnimationFrame(draw);
  } catch (error) { lens?.end(); console.warn(error); }
}
