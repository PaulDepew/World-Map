import { h, calmMotion } from '../core/dom.js';
import { recall, remember } from '../core/store.js';

const SIZES = [0.9, 1, 1.125, 1.25, 1.5];
const CHOICES = { page: ['parchment', 'night'], face: ['book', 'plain'] };

/** How the page looks. Applied as data attributes on the reader, so that the stylesheet does the rest. */
export function createPreferences(root) {
  const saved = recall('reading', {});
  const pick = (name) => (CHOICES[name].includes(saved?.[name]) ? saved[name] : CHOICES[name][0]);
  const state = {
    size: SIZES[saved?.size] ? saved.size : 1,
    page: pick('page'),
    face: pick('face'),
    scenes: saved?.scenes !== false,
    motion: typeof saved?.motion === 'boolean' ? saved.motion : !calmMotion(),
  };
  const listeners = [];

  function apply() {
    root.dataset.page = state.page;
    root.dataset.face = state.face;
    root.dataset.scenes = state.scenes ? 'on' : 'off';
    root.dataset.motion = state.motion ? 'on' : 'off';
    root.style.setProperty('--size', SIZES[state.size]);
    for (const listen of listeners) listen(state);
  }
  function set(name, value) { state[name] = value; remember('reading', state); apply(); }

  const radios = (legend, name, options) => h('fieldset', {}, h('legend', {}, legend), h('div', { class: 'choices' }, options.map(([value, label]) =>
    h('label', {}, h('input', { type: 'radio', name: `reader-${name}`, value, checked: state[name] === value, onchange: () => set(name, value) }), h('span', {}, label)))));
  const tick = (name, label, note) => h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: state[name], onchange: ({ target }) => set(name, target.checked) }), h('span', {}, label, h('small', {}, note)));

  function sizer() {
    const out = h('output', {}, `${Math.round(SIZES[state.size] * 100)}%`);
    const step = (by, label, sign) => h('button', { type: 'button', 'aria-label': label, onclick: () => {
      const next = Math.min(SIZES.length - 1, Math.max(0, state.size + by));
      set('size', next);
      out.textContent = `${Math.round(SIZES[next] * 100)}%`;
    } }, sign);
    return h('div', { class: 'sizer', role: 'group', 'aria-label': 'Text size' }, step(-1, 'Smaller text', 'A−'), out, step(1, 'Larger text', 'A+'));
  }

  apply();
  return {
    state,
    onChange(listen) { listeners.push(listen); },
    controls: () => [
      h('h2', {}, 'Reading'), sizer(),
      radios('Page', 'page', [['parchment', 'Parchment'], ['night', 'Night']]),
      radios('Letters', 'face', [['book', 'Book'], ['plain', 'Plain']]),
      tick('scenes', 'Scene colors', 'The page darkens and brightens with the story'),
      tick('motion', 'Movement', 'Drawings arrive, and weather falls on the covers'),
    ],
  };
}
