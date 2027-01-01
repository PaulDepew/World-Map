import { $, h, svg, formatNumber } from '../core/dom.js';
import { look as lookAt, lookAway } from '../core/look.js';
import { routeTo } from '../core/router.js';
import { bookmark } from '../core/store.js';
import { createAmbience } from './ambience.js';
import { block, drawing, picture } from './blocks.js';
import { createEffects } from './effects.js';
import { eyes, mark as sign } from './marks.js';
import { createMoments } from './moments.js';
import { createNarrator } from './narrator.js';
import { againIcon, createPlayer, playIcon, voiceIcon } from './play.js';
import { createPreferences } from './preferences.js';
import { say } from './say.js';

const icon = (...paths) => svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, ...paths.map((d) => svg('path', { d })));

/**
 * The story reader. It covers the whole window and scrolls like one long page: a cover, the parts with their
 * drawings and scene colors, whatever was found with the story, a sketchbook, and links back to the world.
 */
export function createReader(atlas, kit) {
  const root = $('#reader');
  const preferences = createPreferences(root);
  const effects = createEffects(root, preferences);
  const moments = createMoments(root, preferences, effects);
  const narrator = createNarrator(preferences);
  const player = createPlayer(root, preferences, moments, narrator);
  const { writer, heading, minutes } = kit;
  let open = null; // { id, lines, starts, stop }

  /** Films start only where there is one and movement is on. If they cannot, the paintings stay as they are. */
  async function film() {
    const story = open;
    if (!story || story.films || !preferences.state.motion || !root.querySelector('.is-film')) return;
    story.films = { stop() {} };
    try {
      const { createFilms } = await import('./film.js');
      if (open !== story || !preferences.state.motion) { story.films = null; return; }
      story.films = createFilms(root);
    } catch (error) { console.warn(error); }
  }

  // A drawing, looked at closely.
  const look = (art) => lookAt(picture(art, { loading: 'eager' }), { cutout: art.layout !== 'photo' && art.layout !== 'painting', name: 'Drawing' });

  /** The ways into a story, on its cover: from the first page, or from the place that was kept. */
  function ways(story, mark) {
    const first = routeTo({ view: 'story', id: story.id, part: 1 });
    // The address may already be that of the first part, and then following the link would do nothing.
    const link = (name, quiet) => h('a', { class: `begin${quiet ? ' is-quiet' : ''}`, href: first, onclick: () => { if (location.hash === first) jump(open.starts[0]); } }, name);
    return [
      ...(mark ? [h('button', { type: 'button', class: 'begin', onclick: () => jump(open.lines[mark.at]) }, `Continue from ${Math.round(mark.share * 100)}%`), link('Start again', true)] : [link('Begin')]),
      story.drawings && h('button', { type: 'button', class: 'begin is-quiet play-switch', 'aria-pressed': 'false', onclick: () => player.toggle(mark ? open.lines[mark.at] : open.starts[0]) }, h('span', {}, playIcon(), 'Play')),
      story.drawings && story.narrated && h('button', { type: 'button', class: 'begin is-quiet listen', onclick: () => player.listen(mark ? open.lines[mark.at] : open.starts[0]) }, h('span', {}, voiceIcon(), 'Listen')),
    ].filter(Boolean);
  }

  /** Back to the cover, which then offers the place that was left, in case it was pressed by mistake. */
  function toBeginning(story) {
    player.turnOff(false);
    root.querySelector('.cover-start').replaceChildren(...ways(story, bookmark.of(story.id)));
    root.scrollTop = 0;
    $('#story-title').focus({ preventScroll: true });
  }

  function cover(story, mark) {
    const { cover: face } = story;
    const canvas = h('canvas', { class: 'weather', 'aria-hidden': 'true' });
    const node = h('header', { class: `cover${face.full ? ' is-full' : ''}${face.art ? ' has-art' : ''}` },
      face.art && h('div', { class: 'cover-art' }, picture(face.art, { loading: 'eager', fetchpriority: 'high' })),
      canvas,
      h('div', { class: 'cover-text' },
        face.sigil && h('img', { class: 'cover-sigil', src: `assets/sigils/${face.sigil}.svg`, alt: '', width: 84, height: 99 }),
        h('p', { class: 'cover-kind' }, 'A Tale of Aeterno'),
        h('h1', { id: 'story-title', tabindex: '-1' }, story.title),
        h('p', { class: 'cover-lead' }, story.lead),
        h('p', { class: 'cover-by' }, `Paul Depew. ${formatNumber(Math.round(story.words / 100) * 100)} words, about ${minutes(story.words)} minutes.`),
        (story.notes.length > 0 || story.spoiler) && h('div', { class: 'cover-notes' },
          story.notes.length > 0 && h('p', {}, h('strong', {}, 'Contains. '), `${story.notes.map((note, index) => (index ? note[0].toLowerCase() + note.slice(1) : note)).join(', ')}.`),
          story.spoiler && h('p', {}, h('strong', {}, 'Reveals. '), story.spoiler)),
        h('div', { class: 'cover-start' }, ways(story, mark)),
        story.drawings && h('p', { class: 'cover-hint' }, `Play turns the pages for you, at your pace.${story.narrated ? ' Listen does the same, and reads the story aloud.' : ''} Tap the page to pause, or scroll to take over.`)));
    return { node, canvas };
  }

  /** The parts of a story, scene by scene. Where the color of the page changes, one color runs into the next. */
  function pages({ parts }) {
    let mood = 'cover';
    const fade = (next) => {
      if (next === mood) return null;
      const node = h('div', { class: 'fade', 'aria-hidden': 'true', 'data-from': mood, 'data-to': next });
      mood = next;
      return node;
    };
    const chapters = parts.map((part, index) => {
      const number = index + 1;
      return h('section', { class: 'part', 'aria-labelledby': `part-${number}` }, part.scenes.map((scene, at) => {
        const next = scene.mood ?? 'plain';
        const faded = fade(next);
        // Something is watching in the dark. It looks away when it is looked at.
        const watchers = scene.watched ? [8, 27, 46, 68, 88].map((top, which) => eyes(which % 2 ? 'left' : 'right', top)) : [];
        if (scene.watched) faded?.append(eyes('left', 62), eyes('right', 38));
        return [faded, h('div', { class: 'scene', 'data-mood': next, 'data-weather': scene.weather ?? null }, watchers,
          at === 0 && h('h2', { class: 'part-title', id: `part-${number}`, tabindex: '-1', 'data-say': say(part.title) }, part.title),
          at > 0 && !scene.quiet && h('div', { class: 'break', role: 'separator', 'aria-label': 'Scene break' }, h('span', { 'aria-hidden': 'true' }, '✦')),
          h('div', { class: `column${at === 0 ? ' is-first' : ''}` }, scene.blocks.map((each) => block(each, look))))];
      }));
    });
    return [chapters, fade('plain')];
  }

  function afterword(story, { coda, sketchbook }) {
    const w = writer({ view: 'story', id: story.id });
    const group = (type, title) => {
      const ids = story.mentions.filter((mark) => mark.startsWith(`${type}/`)).map((mark) => mark.split('/')[1]);
      return ids.length > 0 && h('div', {}, h('dt', {}, title), h('dd', {}, h('ul', {}, ids.map((id) => h('li', {}, w.name(type, atlas.get(type, id)))))));
    };
    const also = atlas.mentionsOf('story', story.id).filter(({ type, id }) => type === 'lore' && !story.mentions.includes(`lore/${id}`));
    const at = atlas.stories.indexOf(story);
    const next = atlas.stories[(at + 1) % atlas.stories.length];
    const mood = 'plain';
    return h('div', { class: 'scene afterword', 'data-mood': mood },
      coda.length > 0 && h('aside', { class: 'found', 'aria-label': 'Found with this story' }, coda.map((each) => block(each, look))),
      h('p', { class: 'fin', 'aria-hidden': 'true' }, '✦ ✦ ✦'),
      sketchbook.length > 0 && h('section', { class: 'sketchbook', 'aria-labelledby': 'sketchbook' },
        h('h2', { id: 'sketchbook' }, 'From the Sketchbook'),
        h('p', {}, 'Studies made for this story that never found a place in it.'),
        h('ul', {}, sketchbook.map((art) => h('li', { class: art.width / art.height > 1.9 ? 'is-long' : null }, drawing({ ...art, layout: 'study' }, look, h('figcaption', {}, art.name)))))),
      h('div', { class: 'leaf-out' },
        heading('Named in This Story'),
        h('dl', { class: 'mentions' }, group('place', 'Places'), group('region', 'Lands and waters'), group('lore', 'Encyclopedia'), group('house', 'Houses'),
          also.length > 0 && h('div', {}, h('dt', {}, 'Related reading'), h('dd', {}, h('ul', {}, also.map(({ id }) => h('li', {}, w.name('lore', atlas.get('lore', id)))))))),
        story.tale && [heading('As the World Tells It'), w.cards('tale', [story.tale])],
        heading('Next'),
        h('nav', { class: 'onward', 'aria-label': 'More stories' },
          h('a', { class: 'link is-story', href: routeTo({ view: 'story', id: next.id }) }, h('strong', {}, next.title), h('span', {}, next.lead)),
          h('a', { class: 'link', href: '#/stories' }, h('strong', {}, 'All the stories')),
          h('button', { type: 'button', class: 'link is-again', onclick: () => toBeginning(story) }, h('strong', {}, 'Back to the beginning'), h('span', {}, story.title)))));
  }

  function bar(story) {
    const where = h('small', {});
    const thread = h('span', { class: 'thread', 'aria-hidden': 'true' });
    const menu = h('div', { id: 'reader-parts', class: 'reader-menu', popover: 'auto' }, h('h2', {}, 'Contents'), h('ol', {},
      h('li', {}, h('button', { type: 'button', onclick: () => { menu.hidePopover(); toBeginning(story); } }, 'The cover')),
      story.parts.map((title, index) => h('li', {}, h('a', { href: routeTo({ view: 'story', id: story.id, part: index + 1 }), onclick: () => menu.hidePopover() }, title)))));
    const settings = h('div', { id: 'reader-settings', class: 'reader-menu', popover: 'auto' }, preferences.controls(Boolean(story.drawings), Boolean(story.drawings && story.narrated)).filter(Boolean));
    const node = h('div', { class: 'reader-bar' },
      h('a', { class: 'reader-button', href: '#/stories', 'aria-label': 'Back to Stories' }, icon('M12 4 6 10l6 6'), h('span', {}, 'Stories')),
      h('p', { class: 'reader-title' }, h('span', {}, story.title), where),
      h('button', { type: 'button', class: 'reader-button reader-again', 'aria-label': 'Back to the beginning', title: 'Back to the beginning', onclick: () => toBeginning(story) }, againIcon()),
      story.drawings && h('button', { type: 'button', class: 'reader-button play-switch', 'aria-label': 'Play the story', 'aria-pressed': 'false', onclick: () => player.toggle() }, playIcon()),
      h('button', { type: 'button', class: 'reader-button', popovertarget: 'reader-parts', 'aria-label': 'Contents' }, icon('M4 5h12M4 10h12M4 15h12')),
      h('button', { type: 'button', class: 'reader-button', popovertarget: 'reader-settings', 'aria-label': 'Reading settings' }, h('span', { class: 'aa', 'aria-hidden': 'true' }, 'Aa')),
      h('a', { class: 'reader-button', href: '#/', 'aria-label': 'Close the story and return to the map' }, icon('M4 4l12 12M16 4 4 16')),
      thread, sign(story.cover.mark), menu, settings);
    return { node, where };
  }

  /** Bring something to the top of the page and put the reader's place there. */
  function jump(target, focus = true) {
    if (!target) return;
    target.scrollIntoView({ block: 'start' });
    if (!focus) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  /** Go to a filmed painting, as it fills the window. Says whether there is one. */
  function screen(number) {
    const scene = root.querySelectorAll('.is-film')[number - 1];
    if (!scene) return false;
    jump(scene);
    root.scrollTop += scene.getBoundingClientRect().top;
    return true;
  }

  /** Follow the scroll: how far along, which part, and where to pick up next time. */
  function follow(story, { where, node }) {
    const { lines, starts } = open;
    const tavern = root.querySelector('.scene[data-mood="tavern"]');
    const blind = [...root.querySelectorAll('.scene[data-mood="blind"]')];
    let waiting = false;
    let last = root.scrollTop;
    let saved = -1;
    const read = () => {
      waiting = false;
      if (open?.id !== story.id) return;
      const top = root.scrollTop;
      // The lamp over the table burns lower as the night goes on.
      if (tavern) {
        const box = tavern.getBoundingClientRect();
        const gone = (root.clientHeight * 0.5 - box.top) / box.height;
        root.classList.toggle('is-lamplit', gone > 0 && gone < 1);
        root.style.setProperty('--burn', Math.min(1, Math.max(0.2, 1.05 - gone * 0.85)).toFixed(3));
      }
      // Blindness closes in only where the whole window is dark, so that its edge never falls across a light page.
      root.classList.toggle('is-blind', blind.some((scene) => { const box = scene.getBoundingClientRect(); return box.top < root.clientHeight * 0.06 && box.bottom > root.clientHeight * 0.94; }));
      const line = root.clientHeight * 0.3;
      const first = lines[0].getBoundingClientRect().top;
      const end = lines.at(-1).getBoundingClientRect().bottom;
      const share = Math.min(1, Math.max(0, (root.clientHeight * 0.75 - first) / Math.max(1, end - first)));
      const begun = first < line;
      node.style.setProperty('--share', begun ? share : 0);
      node.toggleAttribute('data-begun', begun);
      const part = starts.findLastIndex((start) => start.getBoundingClientRect().top < line);
      where.textContent = part >= 0 && story.parts.length > 1 ? story.parts[part] : '';
      root.classList.toggle('is-reading', begun && top > last + 2 ? true : top < last - 2 || !begun ? false : root.classList.contains('is-reading'));
      last = top;
      if (!begun) return;
      let [low, high] = [0, lines.length - 1];
      while (low < high) { const middle = (low + high + 1) >> 1; if (lines[middle].getBoundingClientRect().top < line) low = middle; else high = middle - 1; }
      if (low !== saved) { saved = low; bookmark.set(story.id, low, share); }
    };
    root.onscroll = () => { if (!waiting) { waiting = true; requestAnimationFrame(read); } };
  }

  /** Drawings are inked onto the page as they come into view. */
  function reveal() {
    const watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-inked'); watcher.unobserve(entry.target); }
    }, { root, rootMargin: '0px 0px -12% 0px' });
    for (const art of root.querySelectorAll('.art')) watcher.observe(art);
    return watcher;
  }

  /** The air above the page takes the weather of the scene in the middle of the window. */
  function air(canvas) {
    const sky = createAmbience(canvas, null, preferences.state.motion);
    let scene = null;
    const look = () => { if (!scene) return; sky.turn(scene.dataset.weather, getComputedStyle(scene).colorScheme !== 'dark'); };
    const watcher = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) scene = target;
      look();
    }, { root, rootMargin: '-50% 0px -49.9% 0px' });
    for (const each of root.querySelectorAll('.scene, .cover')) watcher.observe(each);
    return { setMoving(value) { sky.setMoving(value); look(); }, stop() { watcher.disconnect(); sky.stop(); } };
  }

  function hide() {
    if (!open) return;
    player.turnOff(false);
    narrator.forget();
    open.stop();
    open = null;
    root.onscroll = null;
    root.hidden = true;
    lookAway();
    root.replaceChildren();
    delete document.body.dataset.reading;
  }

  /** Show a story. `current` says whether the reader still wants it once its text has arrived. */
  async function show(route, current) {
    if (open?.id === route.id) {
      if (route.film && screen(route.film)) return true;
      if (route.part) jump(open.starts[route.part - 1]); else { root.scrollTop = 0; $('#story-title').focus({ preventScroll: true }); }
      return true;
    }
    const story = atlas.story.get(route.id);
    let text;
    try {
      const response = await fetch(`data/stories/${story.id}.json`);
      if (!response.ok) throw new Error(`stories/${story.id}.json returned ${response.status}`);
      text = await response.json();
      if (!current()) return false;
      hide();
    } catch (error) {
      if (!current()) return false;
      hide();
      console.error(error);
      document.body.dataset.reading = '';
      root.hidden = false;
      open = { id: null, lines: [], starts: [], stop() {} };
      root.replaceChildren(h('div', { class: 'scene unopened', 'data-mood': 'plain' }, h('h1', { id: 'story-title', tabindex: '-1' }, story.title), h('p', { role: 'alert' }, 'This story could not be opened. Check your connection and reload the page.'), h('p', {}, h('a', { href: '#/stories' }, 'Back to the stories'))));
      $('#story-title').focus();
      return true;
    }
    const face = cover(story, bookmark.of(story.id));
    const top = bar(story);
    root.style.setProperty('--tone', story.cover.tone);
    root.classList.remove('is-reading', 'is-blind', 'is-lamplit');
    root.replaceChildren(top.node, face.node, h('article', { class: 'book', 'aria-labelledby': 'story-title' }, ...pages(text).flat(Infinity).filter(Boolean)), afterword(story, text), h('canvas', { class: 'air', 'aria-hidden': 'true' }), h('div', { class: 'lantern', 'aria-hidden': 'true' }), h('div', { class: 'lamp', 'aria-hidden': 'true' }), effects.node, moments.node, player.node);
    document.body.dataset.reading = '';
    root.hidden = false;
    root.scrollTop = 0;
    const weather = [air(root.querySelector('.air')), createAmbience(face.canvas, story.cover.ambience, preferences.state.motion), ...[...root.querySelectorAll('.panorama .weather')].map((canvas) => createAmbience(canvas, canvas.dataset.ambience, preferences.state.motion))];
    const watchers = [reveal(), effects.watch()];
    open = { id: story.id, weather, lines: [...root.querySelectorAll('.book [data-line]')], starts: [...root.querySelectorAll('.part-title')], stop() { this.films?.stop(); for (const each of weather) each.stop(); for (const each of watchers) each.disconnect(); } };
    if (story.drawings && story.narrated) narrator.open(story.id);
    player.canSpeak(Boolean(story.narrated));
    film();
    follow(story, top);
    if (route.film && screen(route.film)) return true;
    if (route.part) jump(open.starts[route.part - 1]); else $('#story-title').focus({ preventScroll: true });
    return true;
  }
  preferences.onChange(({ motion }) => { for (const each of open?.weather ?? []) each.setMoving(motion); if (motion) film(); else if (open?.films) { open.films.stop(); open.films = null; } });

  return { show, hide };
}
