/**
 * The narrator reads each line aloud while Play has it on the page. Play waits for the voice, and never the other way
 * round: a passage is glided to, then read, and the page goes on only when its last word has been said. Each line is a
 * recording of its own (see js/reader/say.js and tools/narrate), and the next few are fetched ahead.
 */
const SOUNDS = 'assets/voice/';
const RATES = { slow: 0.88, normal: 1, fast: 1.2 };
const BETWEEN = 0.42; // the silence between two paragraphs that are on show together, in seconds
const PATIENCE = 8000; // how long to wait for a recording before the line is left for the reader
const AHEAD = 10;

/** The elements whose words are read, in order: the captions of a film, or the lines themselves. */
export const voiced = (node) => (node.dataset.say ? [node] : [...node.querySelectorAll('[data-say]')]);

export function createNarrator(preferences) {
  const audio = new Audio();
  audio.preload = 'auto';
  const sounds = new Map(); // key -> promise of a local address for the recording
  let story = null;
  let index = null; // key -> [seconds, [[share of the letters, seconds], …]]
  let loading = null;
  let free = false; // the browser lets a page speak only once the reader has pressed something

  const isOn = () => preferences.state.narrate && story !== null;

  /** Called from a press. A breath of silence is enough for the browser to trust this page with sound. */
  function unlock() {
    if (free || !isOn()) return;
    free = true;
    audio.src = `${SOUNDS}hush.mp3`;
    audio.play().catch(() => { free = false; });
  }

  function open(id) { forget(); story = id; index = null; loading = null; }
  function forget() {
    audio.pause();
    for (const sound of sounds.values()) sound.then((url) => url && URL.revokeObjectURL(url));
    sounds.clear();
    story = null;
  }

  /** The list of what has been recorded for this story. */
  function ready() {
    const id = story;
    loading ??= fetch(`data/voice/${id}.json`).then((response) => { if (!response.ok) throw new Error(`voice/${id}.json returned ${response.status}`); return response.json(); })
      .then((all) => { if (story === id) index = all; }, () => { if (story === id) { index = {}; loading = null; } });
    return loading;
  }

  function fetched(key) {
    if (!sounds.has(key)) {
      const sound = fetch(`${SOUNDS}${story}/${key}.mp3`).then((response) => (response.ok ? response.blob() : null)).then((blob) => blob && URL.createObjectURL(blob)).catch(() => null);
      sounds.set(key, sound);
      sound.then((url) => { if (!url) sounds.delete(key); }); // so that it is asked for again the next time
    }
    return sounds.get(key);
  }

  function ahead(nodes) {
    if (!isOn() || !index) return;
    const keys = nodes.flatMap(voiced).map(({ dataset }) => dataset.say).filter((key) => index[key]).slice(0, AHEAD);
    keys.forEach(fetched);
    for (const key of [...sounds.keys()].slice(0, -3 * AHEAD)) if (!keys.includes(key) && key !== current?.key) { const sound = sounds.get(key); sounds.delete(key); sound.then((url) => url && URL.revokeObjectURL(url)); }
  }

  let current = null; // the line being read

  /**
   * Read some lines. It is used as the clock of a passage, and has the parts of an animation that Play needs.
   * `silent` says how long a line without a recording stays, `rest` is the quiet after the last word, and
   * `follow` is told at every moment which line is being read and how far it has come.
   */
  function read(nodes, { rest, silent, line, follow, blocked }) {
    const parts = nodes.map((node) => { const made = index?.[node.dataset.say]; return { node, key: node.dataset.say, recorded: Boolean(made), seconds: made?.[0] ?? silent(node), marks: made?.[1] ?? [[0, 0]], url: null }; });
    const whole = parts.reduce((sum, { seconds }) => sum + seconds, 0) + BETWEEN * (parts.length - 1) + rest;
    let at = -1;
    let gone = 0; // the time taken by the lines before this one
    let time = 0; // and by this one
    let gap = 0; // a silence that is still to run
    let running = false;
    let over = false;
    let frame = 0;
    let last = 0;
    let stuck = 0;
    const clock = { onfinish: null, play, pause, cancel, get currentTime() { return (gone + time) * 1000; }, length: whole * 1000 };

    function share() {
      const { marks, seconds } = parts[at];
      const next = marks.findIndex(([, begins]) => begins > time);
      const [from, began] = marks[(next < 0 ? marks.length : next) - 1];
      const [to, ends] = next < 0 ? [1, seconds] : marks[next];
      return Math.min(1, from + ((to - from) * (time - began)) / Math.max(0.1, ends - began));
    }
    async function start(number) {
      at = number;
      time = 0;
      stuck = 0;
      const part = parts[at];
      current = part;
      follow(part.node, 0);
      if (!part.recorded) return;
      const url = await Promise.race([fetched(part.key), new Promise((give) => { setTimeout(give, PATIENCE, null); })]);
      if (over || current !== part) return;
      if (!url) { part.recorded = false; return; }
      part.url = url;
      audio.src = url;
      speed();
      if (running) speak();
    }
    function speak() {
      audio.play().catch(({ name }) => {
        if (over || name === 'AbortError') return;
        if (name === 'NotAllowedError') { free = false; blocked(); } else parts[at].recorded = false;
      });
    }
    function step(now) {
      frame = requestAnimationFrame(step);
      const passed = Math.min(0.1, Math.max(0, (now - last) / 1000)) * RATES[preferences.state.pace];
      last = now;
      if (gap > 0) { gap -= passed; if (gap <= 0) { if (at + 1 < parts.length) start(at + 1); else finish(); } return; }
      const part = parts[at];
      if (part.recorded) {
        const before = time;
        if (part.url) time = Math.max(time, Math.min(part.seconds, audio.currentTime));
        stuck = !part.url || time > before ? 0 : stuck + passed;
        if (stuck > 5) part.recorded = false; // the sound has stopped coming, and the story goes on without it
      } else time += passed;
      line.style.transform = `scaleX(${Math.min(1, (gone + time) / whole)})`;
      follow(part.node, share());
      if (part.recorded ? part.url && audio.ended : time >= part.seconds) {
        gone += part.seconds + BETWEEN;
        time = 0;
        gap = at + 1 < parts.length ? BETWEEN : Math.max(0.05, rest);
      }
    }
    function finish() { cancel(); clock.onfinish?.(); }
    function play() {
      if (over || running) return;
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(step);
      if (at < 0) start(0);
      else if (parts[at].url && gap <= 0) { audio.currentTime = Math.max(0, audio.currentTime - 0.35); speak(); } // back a little, to pick up the word
    }
    function pause() { running = false; cancelAnimationFrame(frame); audio.pause(); }
    function cancel() { over = true; pause(); line.style.transform = ''; if (parts.includes(current)) current = null; }
    return clock;
  }

  function speed() { audio.playbackRate = RATES[preferences.state.pace]; audio.volume = preferences.state.volume; }
  preferences.onChange(speed);

  return { isOn, unlock, open, forget, ready, ahead, read };
}
