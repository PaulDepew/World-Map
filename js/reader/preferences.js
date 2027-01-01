import { h, calmMotion } from '../core/dom.js';
import { recall, remember } from '../core/store.js';

const SIZES = [0.9, 1, 1.125, 1.25, 1.5];
const CHOICES = { page: ['parchment', 'night'], face: ['book', 'plain'], pace: ['normal', 'slow', 'fast'] };

/** How the page looks. Applied as data attributes on the reader, so that the stylesheet does the rest. */
export function createPreferences(root) {
  const saved = recall('reading', {});
  const pick = (name) => (CHOICES[name].includes(saved?.[name]) ? saved[name] : CHOICES[name][0]);
  const state = {
    size: SIZES[saved?.size] ? saved.size : 1,
    page: pick('page'),
    face: pick('face'),
    pace: pick('pace'),
    tune: saved?.tune >= 0.55 && saved.tune <= 1.8 ? saved.tune : 1, // what Play has learned of this reader's speed
    scenes: saved?.scenes !== false,
    moments: saved?.moments !== false,
    narrate: saved?.narrate === true, // the page never speaks until it is asked to
    volume: saved?.volume >= 0 && saved.volume <= 1 ? saved.volume : 0.9,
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
  function set(name, value) { state[name] = value; if (name === 'pace') state.tune = 1; remember('reading', state); apply(); }

  const radios = (legend, name, options) => h('fieldset', {}, h('legend', {}, legend), h('div', { class: `choices${options.length === 3 ? ' is-three' : ''}` }, options.map(([value, label]) =>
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

  /** How loud the narrator is. There is one in the settings and one in Play, and both show the same. */
  function volume() {
    const slider = h('input', { type: 'range', class: 'loudness', min: 0, max: 100, step: 5, 'aria-label': 'Narrator volume', oninput: () => set('volume', slider.valueAsNumber / 100) });
    const show = () => { const now = Math.round(state.volume * 100); if (slider.valueAsNumber !== now) slider.value = now; slider.setAttribute('aria-valuetext', `${now}%`); slider.style.setProperty('--full', `${now}%`); };
    show();
    return { slider, show };
  }
  /** The switch in the settings follows the one in Play. */
  let inSettings = null;
  listeners.push(() => { if (!inSettings) return; inSettings.box.checked = state.narrate; inSettings.sound.show(); inSettings.loud.hidden = !state.narrate; });
  function narration() {
    const sound = volume();
    const loud = h('label', { class: 'loud' }, h('span', {}, 'Volume'), sound.slider);
    const choice = tick('narrate', 'Narrator', 'A voice reads the story aloud while Play runs');
    loud.hidden = !state.narrate;
    inSettings = { box: choice.querySelector('input'), sound, loud };
    return [choice, loud];
  }

  apply();
  return {
    state,
    set,
    volume,
    onChange(listen) { listeners.push(listen); },
    controls: (plays, speaks) => [
      h('h2', {}, 'Reading'), sizer(),
      radios('Page', 'page', [['parchment', 'Parchment'], ['night', 'Night']]),
      radios('Letters', 'face', [['book', 'Book'], ['plain', 'Plain']]),
      plays && radios('Pace of Play', 'pace', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]),
      ...(speaks ? narration() : []),
      tick('scenes', 'Scene colors', 'The page darkens and brightens with the story'),
      plays && tick('moments', 'Quick moments', 'While Play runs, some lines ask for a quick tap, and the page answers. The story never waits for it'),
      tick('motion', 'Movement', 'Weather falls, paintings move, and some lines shake or darken the page'),
    ],
  };
}
