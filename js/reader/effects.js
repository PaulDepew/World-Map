import { h } from '../core/dom.js';

/**
 * Things that happen once, when the reader comes to the line where they happen: the color goes out of the world, the
 * floor shakes, a heart beats. Each lasts about a second, brightens or darkens at most once or twice, and never flickers.
 * Nothing here runs for anyone who has turned movement off.
 */
const veil = (kind, frames, duration) => ({ kind, frames, duration });
const fade = (...values) => values.map(([opacity, offset]) => ({ opacity, offset }));
const EFFECTS = {
  dark: veil('dark', fade([0, 0], [0.94, 0.22], [0.94, 0.55], [0, 1]), 1900),
  flood: veil('flood', fade([0, 0], [0.88, 0.3], [0, 1]), 2100),
  violet: veil('violet', fade([0, 0], [0.7, 0.18], [0, 1]), 1100),
  blue: veil('blue', fade([0, 0], [0.7, 0.18], [0, 1]), 1100),
  pulse: veil('pulse', fade([0, 0], [0.85, 0.12], [0.25, 0.3], [0.7, 0.42], [0, 1]), 1700),
  invert: veil('invert', fade([0, 0], [1, 0.06], [1, 0.7], [0, 1]), 900),
  clink: veil('clink', [{ opacity: 0, transform: 'scale(.86)' }, { opacity: 0.95, transform: 'scale(1)', offset: 0.14 }, { opacity: 0, transform: 'scale(1.12)' }], 1000),
  ring: veil('ring', [{ opacity: 0.9, transform: 'scale(.05)' }, { opacity: 0, transform: 'scale(1)' }], 2200),
};
const SHAKE = [0, -7, 6, -5, 4, -2, 1, 0].map((x, at) => ({ transform: `translate(${x}px, ${at % 2 ? 2 : -2}px)` }));

export function createEffects(root, preferences) {
  const node = h('div', { class: 'veil', 'aria-hidden': 'true' });

  function play(name) {
    if (!preferences.state.motion) return;
    if (name === 'tremor') { root.querySelector('.book').animate(SHAKE, { duration: 620, easing: 'ease-out' }); return; }
    const { kind, frames, duration } = EFFECTS[name];
    node.dataset.kind = kind;
    node.animate(frames, { duration, easing: 'ease-in-out' }).onfinish = () => { delete node.dataset.kind; };
  }

  /** Watch a new story. Every effect happens once, as its line comes to the middle of the window. */
  function watch() {
    const watcher = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) { watcher.unobserve(target); play(target.dataset.effect); }
    }, { root, rootMargin: '-42% 0px -42% 0px' });
    for (const line of root.querySelectorAll('[data-effect]')) watcher.observe(line);
    return watcher;
  }
  /** A painting answers the reader: it leans in and brightens once, and its film does so in depth (js/reader/film.js). */
  function surge(painting, name) {
    if (!preferences.state.motion) return;
    painting.dispatchEvent(new CustomEvent('surge'));
    painting.querySelector('.art').animate([{ transform: 'none', filter: 'none' }, { transform: 'scale(1.045)', filter: 'brightness(1.35)', offset: 0.18 }, { transform: 'none', filter: 'none' }], { duration: 1900, easing: 'ease-out' });
    play(name);
  }
  return { node, watch, surge };
}
