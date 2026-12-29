import { svg } from '../core/dom.js';

/** The small sign that travels along the top of a story and shows how far the reader has come. Each story has its own. */
const MARKS = {
  coin: 'M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM6.5 5h7L11 10l2.5 5h-7L9 10z',
  crown: 'M3 16 2 6l4.5 3.7L10 3.2l3.5 6.5L18 6l-1 10z',
  eye: 'M1 10Q10 1.5 19 10 10 18.5 1 10zM10 6.4a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z',
  leaf: 'M3 17C2.5 8 8 2.5 17.5 2.5 17.5 12 12 17.5 6 15.6L9.5 11 4.4 17.6z',
  moon: 'M12.6 2a8.2 8.2 0 1 0 5.2 11.3A7 7 0 0 1 12.6 2z',
  mug: 'M3 4.5C3 2.5 5 1.5 6.5 2.5 8 1 10.5 1.3 11.3 2.8 13 2.3 14 3.3 14 4.5V7h1.5a3 3 0 0 1 3 3v2.5a3 3 0 0 1-3 3H14v1.5a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 3 17zM14 9v4.5h1.3a1.2 1.2 0 0 0 1.2-1.2v-2.1A1.2 1.2 0 0 0 15.3 9z',
  paw: 'M10 9.6c3 0 5.6 2.8 5.6 5.1S13.2 17.8 10 17.8s-5.6-.8-5.6-3.1S7 9.6 10 9.6zM3 6.6a1.9 2.4 0 1 0 .01 0zM7.3 2a1.9 2.6 0 1 0 .01 0zM12.7 2a1.9 2.6 0 1 0 .01 0zM17 6.6a1.9 2.4 0 1 0 .01 0z',
  pebble: 'M2.5 11.5C2.5 7 6 4.8 10.5 5c4.2.2 7.2 3 7 6.5-.2 3.3-3.7 4.5-7.7 4.5s-7.3-1-7.3-4.5z',
  rabbit: 'M6.3 9.7C4.8 6 4.4 1.9 6 1.5s3 3.6 3.4 6.7h1.2C11 5.1 12.5 1.1 14 1.5s1.2 4.5-.3 8.2a5.2 5.2 0 1 1-7.4 0z',
  raven: 'M.8 8.2 5.7 6c1.3-2.2 4.3-2.5 5.7-.6C14.2 7 17.4 10.7 19.4 15.6l-4.8-1.7-3.2 2.8-2-2.3C6 13.9 4.7 11.3 5 8.5z',
  star: 'M10 .8l1.9 7.3L19.2 10l-7.3 1.9L10 19.2l-1.9-7.3L.8 10l7.3-1.9z',
};
export const mark = (name) => svg('svg', { viewBox: '0 0 20 20', class: 'thread-mark', 'aria-hidden': 'true' }, svg('path', { d: MARKS[name], 'fill-rule': 'evenodd' }));

/** A pair of eyes in the dark, for a story in which something is watching. */
export const eyes = (side, top) => {
  const one = (x) => svg('g', { transform: `translate(${x} 0)` }, svg('path', { d: 'M1 11Q13 0 25 11 13 21 1 11z' }), svg('ellipse', { cx: 13, cy: 10.6, rx: 2.1, ry: 6 }));
  const node = svg('svg', { viewBox: '0 0 64 22', class: `eyes is-${side}`, 'aria-hidden': 'true' }, one(0), one(38));
  node.style.setProperty('--at', `${top}%`);
  return node;
};
