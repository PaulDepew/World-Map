// When the map sits inside the World-Map atlas, the two speak through here. On its own page this does nothing.
// Only a page from the same address may send or receive.
export function makeBridge() {
  const inside = window.parent !== window && new URLSearchParams(location.search).has('atlas');
  const hear = {};
  if (!inside) return { inside, say() {}, on() {} };
  document.body.classList.add('in-atlas');
  addEventListener('message', ({ source, origin, data }) => {
    if (source === window.parent && origin === location.origin && typeof data?.table === 'string') hear[data.table]?.(data);
  });
  return {
    inside,
    say(table, more = {}) {
      window.parent.postMessage({ table, ...more }, location.origin);
    },
    on(name, fn) {
      hear[name] = fn;
    },
  };
}
