import { $, h } from '../core/dom.js';
import { routeTo } from '../core/router.js';

/** Search box following the ARIA combobox pattern. */
export function createSearch(atlas) {
  const input = $('#search');
  const list = $('#search-results');
  let results = [];
  let active = -1;

  const close = () => { list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const choose = (index) => {
    const { type, id } = results[index];
    input.value = '';
    close();
    input.blur();
    if (type === 'quiz') { location.href = atlas.quiz(id).href; return; }
    location.hash = type === 'tale' ? routeTo({ view: 'chronicle', aside: { kind: 'tale', id } }) : routeTo({ view: type, id });
  };

  function highlight(index) {
    active = index;
    [...list.children].forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
    input.setAttribute('aria-activedescendant', `result-${index}`);
    list.children[index].scrollIntoView({ block: 'nearest' });
  }

  function update() {
    const query = input.value;
    if (!query.trim()) { results = []; close(); return; }
    results = atlas.search(query);
    active = -1;
    input.removeAttribute('aria-activedescendant');
    list.replaceChildren(...(results.length
      ? results.map((result, index) => h('li', { role: 'option', id: `result-${index}`, 'aria-selected': 'false', onpointerdown: (event) => event.preventDefault(), onclick: () => choose(index) },
        result.sigil && h('img', { src: result.sigil, alt: '' }), h('strong', {}, result.name), h('span', {}, result.note)))
      : [h('li', { class: 'none', role: 'option', 'aria-disabled': 'true', 'aria-selected': 'false' }, 'Nothing in the atlas by that name.')]));
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { if (input.value) input.value = ''; else input.blur(); close(); event.stopPropagation(); return; }
    if (!results.length || list.hidden) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); highlight((active + 1) % results.length); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); highlight((active <= 0 ? results.length : active) - 1); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(Math.max(active, 0)); }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !('reading' in document.body.dataset) && !event.ctrlKey && !event.metaKey && !event.altKey && !event.target.closest('input, textarea')) { event.preventDefault(); input.focus(); }
  });
}
