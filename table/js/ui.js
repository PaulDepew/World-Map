// The frame around the world, in the manner of the World-Map atlas: names, sidebar, search and notices.
import { heightAt, smooth } from './core.js';

const $ = (id) => document.getElementById(id);
const SITE =
  window.parent !== window && new URLSearchParams(location.search).has('atlas') ? '../' : 'https://lostamongpines.com/';
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props))
    k.startsWith('on') ? n.addEventListener(k.slice(2), v) : k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const KIND = {
  capital: 'Capital city',
  city: 'City',
  town: 'Town',
  village: 'Village',
  fort: 'Stronghold',
  ruin: 'Ruin',
  landmark: 'Remote place',
};
const LANDS = [
  ['The High Kingdom', [112, 92, 96]],
  ['The Wild North', [106, 34, 62]],
  ['The Shattered Isles', [160, 138, 58]],
  ['The Free Cities', [226, 82, 62]],
  ['The Pridelands', [232, 142, 68]],
  ['The Empire of Dawn', [300, 92, 76]],
  ['The Lost Coast', [250, 28, 66]],
];

const sigil = (p, px = 34) => p.sigil && el('img', { src: p.sigil, alt: '', width: px, height: Math.round(px * 1.17) });

export function makeUI({ places, regions, tales, found, seen, actions }) {
  const panel = $('panel');
  const body = $('panel-body');
  const wonder = $('wonder');
  const tip = $('tip');
  const total = Object.keys(tales).length;
  let timer = 0;
  let soft = null;
  let open = null;
  let from = null;
  const show = (name, ...kids) => {
    if (panel.hidden) from = document.activeElement;
    open = name;
    body.replaceChildren(...kids.filter(Boolean));
    body.scrollTop = 0;
    panel.hidden = false;
  };
  const hide = () => {
    if (panel.hidden) return;
    panel.hidden = true;
    open = null;
    if (from && from !== document.body) from.focus?.({ preventScroll: true });
  };
  const shut = () => {
    const was = open;
    hide();
    if (was === 'place') actions.close();
  };
  $('shut').onclick = shut;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('lands').classList.contains('open')) {
        fold(false);
        $('b-lands').focus();
      } else if (!$('hits').hidden) clear();
      else shut();
    } else if (e.key === '/' && SITE !== '../' && !e.target.closest('input')) {
      e.preventDefault();
      $('find').focus();
    }
  });
  const fold = (v) => {
    $('lands').classList.toggle('open', v);
    $('b-lands').setAttribute('aria-expanded', v);
  };
  $('b-lands').onclick = () => fold(!$('lands').classList.contains('open'));
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#lands, #b-lands')) fold(false);
  });
  for (const [n, a] of LANDS)
    $('lands').append(
      el('button', {
        type: 'button',
        textContent: n,
        onclick: () => {
          fold(false);
          actions.area(a);
        },
      }),
    );
  $('whole').onclick = $('fit').onclick = actions.whole;
  $('in').onclick = () => actions.zoom(0.6);
  $('out').onclick = () => actions.zoom(1.65);
  $('north').onclick = actions.north;
  $('voyage').querySelector('button').onclick = actions.halt;
  $('hours').addEventListener('change', (e) => actions.hour(e.target.value));
  $('n-detail').textContent = actions.detail();
  $('b-detail').onclick = () => {
    $('n-detail').textContent = actions.detail(true);
  };
  $('b-maker').onclick = actions.make;
  const lore = (t) =>
    el('a', {
      href: `${SITE}#/lore/${t.lore}`,
      target: SITE === '../' ? '_parent' : '_blank',
      rel: 'noopener',
      textContent: 'Read more in the atlas',
    });
  $('b-help').onclick = () =>
    show(
      'help',
      el('h2', { id: 'panel-title', textContent: 'How to explore' }),
      el('hr', { className: 'rule' }),
      el('p', {
        className: 'lead',
        textContent: 'The chart is only ink until you look at it. Lean in, and the land rises to meet you.',
      }),
      el(
        'dl',
        { className: 'keys' },
        ...[
          ['Drag', 'Move across the world'],
          ['Scroll', 'Lean in or stand back'],
          ['Right-drag', 'Turn and tilt the table'],
          ['Double-click', 'Fly to a spot'],
          ['W A S D', 'Move; Q and E turn'],
          ['/', 'Find a place by name'],
        ].flatMap(([k, v]) => [el('dt', {}, el('kbd', { textContent: k })), el('dd', { textContent: v })]),
      ),
      el('h3', { textContent: 'Marks on the map' }),
      el('p', {
        textContent:
          'Gold medallions are places. They turn blue once you have been there. Gold dashes are roads, and pale dashes are sea lanes.',
      }),
      el('h3', { textContent: 'Your traveler' }),
      el('p', {
        textContent:
          'Press Traveler below to make the character who walks the roads for you, or send one over from the three quizzes. Lean in close to see their element stir.',
      }),
      el('h3', { textContent: 'Small lights' }),
      el('p', {
        textContent:
          'Not everything on the table is a town. If something glints, go closer and wait. Some of it only comes out at night, and some of it will have moved on by the time you look again.',
      }),
    );
  $('b-journal').onclick = () =>
    show(
      'journal',
      el('h2', { id: 'panel-title', textContent: 'Wonders seen' }),
      el('p', {
        className: 'where',
        textContent: found.size ? `${found.size} of ${total}` : 'None yet. Look for small lights, then go close.',
      }),
      el(
        'ul',
        { className: 'list' },
        ...Object.values(tales)
          .filter((t) => found.has(t.id))
          .map((t) => el('li', {}, el('b', { textContent: t.name }), el('p', { textContent: t.line }), lore(t))),
        found.size < total && el('li', { className: 'blank', textContent: `${total - found.size} still out there, unnamed.` }),
      ),
    );
  $('b-places').onclick = () => {
    const by = new Map();
    for (const p of places) {
      if (!by.has(p.region)) by.set(p.region, []);
      by.get(p.region).push(p);
    }
    show(
      'places',
      el('h2', { id: 'panel-title', textContent: 'Places' }),
      el('p', { className: 'where', textContent: `You have visited ${seen.size} of ${places.length}` }),
      ...[...by].flatMap(([r, l]) => [
        el('h3', { textContent: r }),
        el(
          'ul',
          { className: 'list places' },
          ...l.map((p) =>
            el(
              'li',
              {},
              sigil(p, 22),
              el('button', { type: 'button', textContent: p.name, onclick: () => actions.choose(p.id) }),
              el('small', { className: 'where', textContent: seen.has(p.id) ? '  visited' : '' }),
            ),
          ),
        ),
      ]),
    );
  };

  // Search
  const find = $('find');
  const hits = $('hits');
  let cur = -1;
  let got = [];
  const plain = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f’']/g, '')
      .toLowerCase();
  const clear = () => {
    hits.hidden = true;
    find.setAttribute('aria-expanded', 'false');
    find.removeAttribute('aria-activedescendant');
    cur = -1;
  };
  const all = [
    ...places.map((p) => ({ n: p.name, s: `${KIND[p.kind]}, ${p.region}`, sigil: p.sigil, go: () => actions.choose(p.id) })),
    ...regions.map((r) => ({ n: r.name, s: r.sea ? 'Water' : 'Region', go: () => actions.region(r) })),
  ];
  const take = (h) => {
    clear();
    find.value = '';
    find.blur();
    h.go();
  };
  const mark = () => {
    [...hits.children].forEach((l, i) => l.setAttribute('aria-selected', i === cur));
    if (cur >= 0) {
      find.setAttribute('aria-activedescendant', `hit-${cur}`);
      hits.children[cur].scrollIntoView({ block: 'nearest' });
    }
  };
  find.addEventListener('input', () => {
    const q = plain(find.value.trim());
    if (!q) return clear();
    got = all
      .filter((a) => plain(a.n).includes(q))
      .sort((a, b) => plain(b.n).startsWith(q) - plain(a.n).startsWith(q))
      .slice(0, 9);
    hits.replaceChildren(
      ...(got.length
        ? got.map((h, i) =>
            el(
              'li',
              {
                id: `hit-${i}`,
                role: 'option',
                onpointerdown: (e) => {
                  e.preventDefault();
                  take(h);
                },
              },
              sigil(h, 30),
              el('strong', { textContent: h.n }),
              el('span', { textContent: h.s }),
            ),
          )
        : [el('li', { className: 'none', textContent: 'No place by that name' })]),
    );
    hits.hidden = false;
    find.setAttribute('aria-expanded', 'true');
    cur = got.length ? 0 : -1;
    mark();
  });
  find.addEventListener('keydown', (e) => {
    if (hits.hidden || !got.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + got.length) % got.length;
      mark();
    } else if (e.key === 'Enter' && cur >= 0) take(got[cur]);
  });
  find.addEventListener('blur', () => setTimeout(clear, 120));

  // Names
  const box = $('labels');
  const W0 = [13.2, 10.2, 8.6, 8];
  const names = places
    .map((p) => {
      const n = el('span', { className: `t${p.tier}`, textContent: p.name });
      box.append(n);
      return { p, n, w: p.name.length * W0[p.tier] * 0.82, on: false };
    })
    .sort((a, b) => a.p.tier - b.p.tier);
  const lands = regions.map((r) => {
    const n = el('span', { className: `land${r.sea ? ' sea' : ''}`, textContent: r.name.replace(/^The /, '') });
    box.append(n);
    return { r, n, on: false };
  });
  const REACH = [400, 165, 98, 62];
  const stats = (...rows) => {
    const l = rows.filter(([, v]) => v);
    return (
      l.length &&
      el(
        'dl',
        { className: 'stats' },
        ...l.map(([k, v]) => el('div', {}, el('dt', { textContent: k }), el('dd', { textContent: v }))),
      )
    );
  };
  return {
    place(p, { here }) {
      show(
        'place',
        el(
          'div',
          { className: 'entry-head' },
          el(
            'div',
            {},
            el('h2', { id: 'panel-title', textContent: p.name }),
            el('p', {
              className: 'kindline',
              textContent: `${KIND[p.kind]} in ${p.region.replace(/^The /, 'the ')}. ${p.realm}.`,
            }),
          ),
          sigil(p, 82),
        ),
        el('hr', { className: 'rule' }),
        p.lead && el('p', { className: 'lead', textContent: p.lead }),
        el(
          'div',
          { className: 'acts' },
          p.shut
            ? el('span', { className: 'where', textContent: 'No road goes there, and no boat will land.' })
            : here
              ? el('span', { className: 'where', textContent: 'Your traveler is here.' })
              : el('button', {
                  type: 'button',
                  className: 'button main',
                  textContent: 'Travel here',
                  onclick: () => actions.travel(p.id),
                }),
          el('a', {
            className: 'button',
            href: `${SITE}#/place/${p.id === 'daoshan' ? 'daoshan-north' : p.id}`,
            target: '_blank',
            rel: 'noopener',
            textContent: 'Full entry',
          }),
        ),
        stats(['Arms.', p.arms], ['Known for.', p.fame], ['Defenses.', p.defenses]),
        ...(p.body || []).map((t) => el('p', { textContent: t })),
        !p.body && el('p', { className: 'process', textContent: 'In process. This place has not been written yet.' }),
      );
    },
    hide,
    traveler(name) {
      $('n-maker').textContent = name || 'Make one';
    },
    count(a, b) {
      $('n-seen').textContent = `${a}/${places.length}`;
      $('n-found').textContent = `${b}/${total}`;
    },
    voyage(t) {
      $('voyage').hidden = !t;
      if (t) $('voyage').firstElementChild.textContent = t;
    },
    wonder(t) {
      soft = t.id;
      wonder.className = '';
      wonder.replaceChildren(
        el('em', { textContent: 'You have found' }),
        el('b', { textContent: t.name }),
        el('p', { textContent: t.line }),
      );
      wonder.hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => {
        wonder.hidden = true;
      }, 11000);
    },
    whisper(t) {
      if (soft === (t?.id ?? null)) return;
      if (!t) {
        soft = null;
        if (wonder.className === 'soft') wonder.hidden = true;
        return;
      }
      soft = t.id;
      clearTimeout(timer);
      wonder.className = 'soft';
      wonder.replaceChildren(el('b', { textContent: t.name }));
      wonder.hidden = false;
    },
    hover(p) {
      if (!p || (open === 'place' && p.id === location.hash.slice(1))) {
        tip.hidden = true;
        return;
      }
      if (tip.dataset.id !== p.id) {
        tip.dataset.id = p.id;
        tip.replaceChildren(
          el(
            'div',
            { className: 'card-head' },
            sigil(p, 46),
            el('div', {}, el('b', { textContent: p.name }), el('small', { textContent: `${KIND[p.kind]}, ${p.region}` })),
          ),
          ...(p.lead ? [el('p', { textContent: p.lead })] : []),
        );
      }
      tip.hidden = false;
      this.tipFor = p;
    },
    frame({ view, shown, scr, H, W, n, chosen }) {
      const d = view.dist;
      const first = n % 5 === 0;
      const taken = [];
      if (first) $('north').firstElementChild.style.transform = `rotate(${view.yaw}rad)`;
      for (const l of names) {
        const { p } = l;
        const [x, y, z] = scr(p.nx, p.ny, p.nz);
        const Y = y + Math.max(12, (H * 0.55) / d) + 4;
        if (first) {
          let on = z < 1 && (d < REACH[p.tier] || chosen === p.id) && x > -60 && x < W + 60 && y > 66 && y < H - 60;
          if (on) {
            const b = [x - l.w / 2 - 5, Y - 3, x + l.w / 2 + 5, Y + 20];
            if (taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1])) on = false;
            else taken.push(b);
          }
          if (on !== l.on || on) {
            l.on = on;
            l.n.style.opacity = on ? 0.45 + 0.55 * smooth(0.1, 0.7, shown(p.x, p.z)) : 0;
            l.n.classList.toggle('on', chosen === p.id);
          }
        }
        if (l.on) l.n.style.transform = `translate(${x.toFixed(1)}px,${Y.toFixed(1)}px) translateX(-50%)`;
      }
      const lo = smooth(34, 62, d) * (1 - smooth(150, 205, d) * 0.25);
      for (const { r, n: node } of lands) {
        const [x, y, z] = scr(r.x, r.sea ? 0 : heightAt(r.x, r.z), r.z);
        const s = Math.max(0.52, Math.min(1.25, H / d / 9));
        let o = z < 1 && x > 0 && x < W ? lo * 0.78 : 0;
        const w = r.name.length * 9 * s;
        if (o && taken.some((t) => x - w < t[2] && x + w > t[0] && y - 12 * s < t[3] && y + 12 * s > t[1])) o *= 0.22;
        if (first) node.style.opacity = o;
        if (o)
          node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`;
      }
      if (!tip.hidden && this.tipFor) {
        const p = this.tipFor;
        const [x, y] = scr(p.x, heightAt(p.x, p.z) + p.r * 0.32, p.z);
        tip.style.transform = `translate(${Math.min(W - 340, Math.max(70, x + 22))}px,${Math.min(H - 220, Math.max(76, y - 60))}px)`;
      }
    },
  };
}
