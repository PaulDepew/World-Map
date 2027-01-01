# Aeterno: The World Map

An interactive atlas of Aeterno. Point at a city or region for a summary, select it for the full entry, and open its histories and lore in a page that unfolds beside it. An encyclopedia and ten illustrated stories are linked to the map and to each other.

**Live site:** https://lostamongpines.com/

## Publish it

The site is plain HTML, CSS and JavaScript with no build step. In the repository on GitHub, open **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.

## Run it on your computer

Browsers will not load the data files from a double-clicked `index.html`, so use a small web server:

```sh
npm start          # then open http://localhost:4173
```

This needs [Node.js](https://nodejs.org) 20 or later and nothing else.

## The living 3D map

On a desktop with a mouse, **Chart / Living 3D** at the top of the map switches between the flat chart and the same world as a 3D table. What is open stays open on both. None of it is downloaded until somebody presses the button, and a browser that cannot draw 3D does not show the switch.

It is a page of its own in `table/`, shown inside the atlas by `js/map/table.js`. **Detail** at the foot of it chooses between Auto, Light and Full; Auto fits itself to the computer. It keeps its own short copy of the places in `table/data/places.json`, so a name or summary changed in `data/` has to be changed there too. `npm run check` lists the places where the two differ.

**Traveler** at the foot of it opens *Make your traveler*. A character is made of the answers to the three quizzes (people, Aether affinity, faith and patron) and walks the roads of the map. The quizzes send one over with a link to `#/travel/…`, which holds the whole character in one short line; `table/js/person.js` reads and writes it. It is kept in the visitor's own browser. On a phone, the link offers itself for a computer instead. The effect of a person's element shows only when the camera is close, and the ring under their feet always.

`table/data/quiz.json` lists the peoples, elements, faiths and patrons under the same short names that the quizzes use. A new people there needs a body in `models/people/` and a face in `art/`, and `npm run check` says so when one is missing.

| Folder in `table/` | Holds |
| --- | --- |
| `js/` | The map itself. `main.js` starts it, `land.js` and `forest.js` draw the ground, `towns.js` lays out the towns, `living.js` runs everything that moves, `person.js`, `avatar.js`, `aether.js` and `maker.js` make the travelers |
| `models/`, `art/` | Landmarks, building sets, creatures, scenes and peoples, and the peoples' faces, packed by Blender. They are made outside this repository, so do not edit them by hand |
| `data/`, `tex/` | Places, roads and rivers, and the painted height and ground |
| `vendor/` | Three.js and the model decoder, unchanged |

## Add or change lore

All the writing is in `data/`. Edit the files on GitHub or in any text editor.

| File | Holds |
| --- | --- |
| `places.json` | Cities, towns, ruins and other sites |
| `regions.json` | Lands and waters, with their borders |
| `houses.json` | Noble, traitor and Imperial Houses |
| `lore.json` | The encyclopedia: faiths, peoples, Aether, orders, figures and the rest |
| `stories.json` | Title, cover, notes and places for each story |
| `stories/*.json` | The full text of each story, with its drawings |
| `tales.json` | Short histories and legends |
| `atlas.json` | Realms, ages, encyclopedia categories, quizzes and the Grand Design page |

- **Fill in a place that is in process.** Add a `body`, which is a list of paragraphs. The entry and its map marker change by themselves.
- **Every other field is optional.** `lead`, `pop`, `people`, `trades`, `govern`, `leader`, `defenses`, `faith`, `fame`, `role` and `hooks` appear when they are present.
- **Add to the encyclopedia.** An entry in `lore.json` needs an `id`, `name`, `cat` (a category from `atlas.json`), `group`, `kind`, `lead` and `body`. It may also have `sections`, `stats`, `quote`, `table`, `see` and an `image` from `assets/lore` with its `alt` text and a `caption`. A portrait also has a `thumb` for lists and a `card` for galleries, and a group with more than one card shows as a gallery. `shape` is `portrait`, `tall` or `diagram` where the picture needs one, and a `photo` is a small second picture at the foot of the page. The paintings of the arch-wyrds and the Dragon Sages are in `assets/lore/powers`. A section with a `family` list, as on the Church's page, sets portraits in the Church's own order, or in even rows with `even`.
- **Suggest a story.** An entry's `read` list names up to three stories, each with its `story` id, the `part` to open, an `image` and a `why` in one line that gives nothing away. A picture taken from a story names it in `source`, and the caption links there. The story lists the entry in return. Pictures from the stories are in `assets/lore/scenes`. A picture with a `depth` map leans with the pointer and catches the light, drawn by the same lens as the films (`js/core/living.js`)
- **Links make themselves.** Write plain text. The first mention of any known name on a page becomes a link, and the page it leads to lists it under “Mentioned in”. If an entry goes by other names, list the exact phrases in its `match`. To stop a name from linking, add `"nolink": true`.
- **Feature a page on a city.** Put its `id` in the city's `lore` list. For a short history, use the `tales` list.
- **Link a quiz.** The quizzes are listed under `quizzes` in `atlas.json`. Each shows on the Encyclopedia page, on its category, in search, and on every entry in `lore.json` that names its `id` in a `quiz` field.
- **Approve a drafted detail.** Fields named in an entry's `draft` list show a ✦. Remove the name from the list to remove the mark.
- **Position.** `x` and `y` are pixels on the original 3582 × 1971 map. `shield` is how far the sigil sits from the marker.

After changing a story or adding an entry, run `npm run index` to find what each story mentions. Then run `npm run check`, which finds broken links.

This repository is public. Anything written here, including in files the site does not show, can be read by your players.

## Change a story

Each file in `data/stories` has `parts`, and each part has `scenes`. A scene has `blocks` and may have a `mood`, which colors its page: `mist`, `shadow`, `stars`, `void`, `light`, `dread`, `gilded`, `frozen`, `blind` (dark, with a pool of light at the middle) or `tavern` (dark, under a lamp that burns lower as the scene goes on). It may also have `weather`, which falls in the margins: any of the kinds in `js/reader/ambience.js`, such as `snow`, `rain`, `embers`, `fireflies` or `still`. `"watched": true` puts eyes in the dark. Add `"quiet": true` when a color changes in the middle of a scene and no break should show. After the parts come `coda`, for anything found with the story, and `sketchbook`, for drawings with no place in the text.

A block is one of these:

| Block | Shows |
| --- | --- |
| `"Text with *emphasis*."` | A paragraph |
| `{ "art": { "src", "width", "height", "alt", "layout" } }` | A drawing. `layout` is `plate`, `wide`, `bust` (small and centered), `left`, `right`, `half` (two side by side), `bleed`, `ghost`, `painting` (a finished picture, not a cut-out) or `photo`. `"enter": "left"` or `"right"` makes it arrive from the way it is moving |
| `{ "text", "glimpses": [{ "on", "src", … }] }` | A paragraph where the words in `on` open a small sketch |
| `{ "stage": { "src", "width", "height", "alt" }, "lines": [], "ambience", "camera", "at" }` | A painting that fills the window while those lines of the story pass over it. With no lines, it is only looked at. `ambience` is optional weather inside the picture. `camera` is `across`, `back`, `in`, `out`, `down`, `up` or `away`, and `at` is the point it goes to or comes from, as two percentages. `"paper": true` lays a cut-out drawing on the page, and `"lit"` stands it in a pool of light in the dark: `sun`, `moon`, `fire`, `wytch`, `violet`, `pale` or `heaven` |
| `{ "text", "beat": true }` | A line that stands alone |
| `{ "text", "shout": true }` | A line that is shouted |
| `{ "text", "voice": true }` | Words spoken by something vast |
| `{ "verse": [] }` | A stanza, one string for each line |
| `{ "pebbles": 11 }` | A row of white pebbles |
| `{ "sign", "label" }` | A painted sign, with a label for screen readers |

### Film a painting

A `stage` may have a `film`, which gives the painting depth and moves a camera through it. It needs a `depth` map (a grey picture, white where things are near) and a list of `shots`: one to open on, one for each caption, and one or more to end on. Each line is a caption. Long lines are cut into several by `cuts`, a list of the phrases that begin a new one. Beside them, `air` puts something between the near and the far (`rain`, `dust`, `stars` that fall, `ash`, `mist`, `snow` or a clear `night`), `light` is the kind of lamp (`fire`, `moon`, `pale`, `blood`, `wytch` or `violet`), `hue` is the color that glows (`gold`, `red` or `blue`), and `stir` keeps up to four soft patches moving, such as hair or water: where each is, how wide and high, how far it sways across and up, and how tight and fast its waves are. The camera arrives as a line does and all but holds still while it is read. A shot leaves out whatever stays as it was.

| In a shot | Means |
| --- | --- |
| `x`, `y`, `zoom` | What the camera looks at, as percentages, and how close. 1 fills the window, and 0 fits the whole painting in |
| `focus`, `blur` | How near the sharp part is, from 0 (far) to 1, and how soft the rest is. `0.02` is plenty |
| `ambient`, `lamp`, `glow` | The light on everything, the light of the lamp, and the light of anything painted in the film's `hue`. A `glow` below 0 puts that light out |
| `lampX`, `lampY`, `reach` | Where the lamp stands, and how tight its pool of light is. 3 lights a room and 12 is a spotlight |
| `air`, `storm`, `stir`, `shake` | How much is in the air, how strong the far lightning is, how much the stirred patches move, and how unsteady the camera is |
| `driftX`, `driftY`, `dolly` | How far the camera has slid or pushed in, which moves the near against the far. `0.01` is enough to see |
| `shade` | How dark the corners are |
| `over` | How far the window goes past the foot of the painting, to lift what is lowest clear of the words. `0.2` is a fifth of the window |

Every painting is held whole for most of a window, so that it can be looked at. That comes after its last line, or before its first one where the last shot is a close one. `js/reader/hold.js` says how long, and `css/reader.css` makes the room. The camera keeps clear of the bar at the top of the window by itself.

`js/reader/film.js` directs with GSAP and `js/reader/lens.js` draws with OGL. They are fetched only by a story that has a film. With movement turned off, or without a graphics card and WebGL 2, the painting is shown as it is. `#/story/<id>/film-1` opens a story at its first film. After changing the version of either library, run `npm run build:vendor`.

Any block may also have an `effect`, which happens once as its line reaches the middle of the window: `dark`, `flood`, `violet`, `blue`, `pulse`, `invert`, `ring`, `clink` or `tremor` (see `js/reader/effects.js`). On a painting it happens as the picture arrives, and `lastEffect` happens at its last line. Use them rarely. `"pebble": true` sets a white pebble beside a paragraph, and `"glint": 1` to `5` sets two points of light in the corner, brighter as the number rises.

Any block may also carry timing for Play, which turns the pages by itself (see `js/reader/play.js`). `"hold": 3` rests there for three seconds longer than the words need, and `"arrive"` is `slow` or `cut`. On a painting, `hold` is the time it has to itself and `rest` is how long the whole of it is seen once its words have gone. Everything in Play is divided by `SPEED` in `js/reader/play.js`, so one number makes all of it faster or slower. Play works without any of this, and it is offered on every story that has drawings.

### Quick moments

While Play runs, and only then, a line that hides a sketch (in `glimpses`) or a painting that fills the window (a `stage`) may ask for something quick. It is written as a `moment` and played in `js/reader/moments.js`.

```json
"moment": { "kind": "time", "say": "Strike the blade", "times": 3, "then": "clink" }
```

| `kind` | The reader |
| --- | --- |
| `press` | Reacts at once |
| `time` | Presses as two rings meet, once or as many as `times` (2 to 4) |
| `hold` | Holds on until the ring is full |
| `mash` | Presses as fast as possible |
| `swipe` | Swipes each way in `ways`: `up`, `right`, `down`, `left` |
| `still` | Leaves everything alone |

`say` is what is asked, in up to 28 letters. By hand it is done on the ring. By keyboard it is E, and W A S D for the ways, because Space and the arrows belong to Play. On a sketch, the drawing blooms beside the words for a few seconds. On a painting, `then` is needed: it is an `effect` from the list above, and the film surges with it.

**Play never waits for a quick moment, and nothing may depend on one.** It only adds something to look at. Every sketch also opens with a plain tap on its words, so never put a fact behind a moment that is told nowhere else. Readers can turn them off in the reading settings, and they are off where Movement is.

Every story has a way back to its beginning. The round arrow in the bar, the first line of the Contents and the last card of the story all go to the cover, which then offers the place that was left. The round arrow in the controls of Play (or the Home key) plays the story again from its first page, and for the next few passages the same button returns to where the reader was.

Drawings go in `assets/stories/<story id>`, cut out on pure white, as WebP. The white takes the color of the page. Every drawing needs alt text and can be used only once, and `npm run check` makes sure of both. A story's `cover` in `stories.json` has a `tone` color, an `ambience` (see `js/reader/ambience.js`), a `mark` that travels along the top as the story is read (see `js/reader/marks.js`), and either `art` or a `sigil`.

### Narration

Each line has its own recording in `assets/voice`, named after its words, and `data/voice` lists how long each one is. Play glides to a passage, lights the line, has it read, and goes on when the last word has been said. If you change a line, it is read silently until it is recorded again, and `npm run check` says which lines those are.

To record what is missing, which costs nothing and sends nothing anywhere:

```sh
pip install kokoro-onnx praat-parselmouth numpy    # and install ffmpeg
# put kokoro-v1.0.onnx and voices-v1.0.bin in a folder: https://github.com/thewh1teagle/kokoro-onnx/releases
KOKORO=that/folder python3 tools/narrate/record.py
```

`tools/narrate/names.json` says how each name is pronounced, in the phonetic alphabet. After changing one, delete the recordings of the lines that use it and record again. `"narrated": true` in `data/stories.json` offers the narrator for a story.

## The Sealed Folios

`#/lore/sealed-folios` shows a chart from `data/stars.json`. A star with a `seal` has a folio beneath it, with its words and pictures encrypted in `assets/sealed`. A reader opens one by typing its true name. The browser does this by itself, and nothing that is typed is sent anywhere.

The folios are written in a folder **outside this repository**, because everything in here is public, including its history. After changing them, run `npm run seal -- <that folder>`. It encrypts everything again and then fails if any of the names can be read in the repository. Never commit that folder, and never write a true name in a file, a test or a commit message.

Each name also stands at the head of its page in runes, and every rune is one letter (`js/core/runes.js`). Hints are left on torn pages, and `js/ui/whispers.js` turns a word on the page into runes now and then, more often the longer the site is used. So the names are meant to be worked out, and anybody who reads this code can do it at once.

A name is a short password. The lock is slow to try, which stops casual guessing, but it will not stop somebody who already has a list of names. Leave out anything that must not get out at all.

An entry may also carry a torn page: `"scrap": { "text", "from", "margin": [], "alphabet": "abc" }`.

## How it is organized

| Folder | Holds |
| --- | --- |
| `js/core` | Data, links between pages, addresses, saved settings, building elements, the picture viewer |
| `js/map` | The map and its hover card |
| `js/ui` | The sidebar, search, and the words that turn into runes |
| `js/views` | The sidebar's pages, one file for each kind |
| `js/reader` | The story reader, fetched only when a story is opened |
| `css` | `base`, `map`, `panel` and `reader`, matching the folders above |
| `tools` | Local server, data checks, story index, the narrator, and the builders of the sigils, the runes and the sealed folios |

## Sigils

The shields in `assets/sigils` are generated from `tools/sigil-recipes.json` by `npm run build:sigils`. To use your own art, replace the SVG file and keep its name.

## Test

```sh
npm install
npx playwright install chromium
npm test
```

`npm test` runs `npm run lint`, `npm run check` and `npm run test:browser` in turn.

The tests cover hovering, zooming, panning, search, keyboard use, phones, WCAG 2.2 AA checks, hostile addresses, every entry and story, every drawing, and every link between them.

## Security

The page loads nothing from other sites. A Content Security Policy blocks inline and outside scripts, and lore is always inserted as text, never as HTML. There are no cookies and no tracking. The reader's settings, the place where each story was left, the folios that have been opened and a count of clicks and scrolls are kept in the browser's own storage, and are never sent anywhere.

## Credits

See [CREDITS.md](CREDITS.md).
