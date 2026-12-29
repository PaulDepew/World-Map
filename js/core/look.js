import { h } from './dom.js';

let dialog = null;

/** Show a picture as large as the window allows. A cut-out drawing sits on paper, and a painting is left as it is. */
export function look(image, { cutout = false, name = 'Picture' } = {}) {
  if (!dialog) {
    dialog = h('dialog', { class: 'look', onclick: ({ target }) => { if (target === dialog) dialog.close(); } });
    document.body.append(dialog);
  }
  dialog.setAttribute('aria-label', name);
  dialog.classList.toggle('is-cutout', cutout);
  dialog.replaceChildren(image, h('button', { type: 'button', class: 'look-close', onclick: () => dialog.close() }, 'Close'));
  dialog.showModal();
}
export const lookAway = () => { if (dialog?.open) dialog.close(); };
