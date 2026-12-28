# Aeterno: The World Map

An interactive atlas of Aeterno. Point at a city or region for a summary, select it for the full entry, and open its histories and lore in a page that unfolds beside it. An encyclopedia and ten stories are linked to the map and to each other.

**Live site:** https://pauldepew.github.io/World-Map/

## Publish it

The site is plain HTML, CSS and JavaScript with no build step. In the repository on GitHub, open **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save.

## Run it on your computer

Browsers will not load the data files from a double-clicked `index.html`, so use a small web server:

```sh
npm start          # then open http://localhost:4173
```

This needs [Node.js](https://nodejs.org) 20 or later and nothing else.

## Add or change lore

All the writing is in `data/`. Edit the files on GitHub or in any text editor.

| File | Holds |
| --- | --- |
| `places.json` | Cities, towns, ruins and other sites |
| `regions.json` | Lands and waters, with their borders |
| `houses.json` | Noble, traitor and Imperial Houses |
| `lore.json` | The encyclopedia: faiths, peoples, Aether, orders, figures and the rest |
| `stories.json` | Title, cast, notes and places for each story |
| `stories/*.json` | The full text of each story, in parts |
| `tales.json` | Short histories and legends |
| `atlas.json` | Realms, ages, encyclopedia categories, quizzes and the Grand Design page |

- **Fill in a place that is in process.** Add a `body`, which is a list of paragraphs. The entry and its map marker change by themselves.
- **Every other field is optional.** `lead`, `pop`, `people`, `trades`, `govern`, `leader`, `defenses`, `faith`, `fame`, `role` and `hooks` appear when they are present.
- **Add to the encyclopedia.** An entry in `lore.json` needs an `id`, `name`, `cat` (a category from `atlas.json`), `group`, `kind`, `lead` and `body`. It may also have `sections`, `stats`, `quote`, `table`, `see` and a picture from `assets/lore`.
- **Links make themselves.** Write plain text. The first mention of any known name on a page becomes a link, and the page it leads to lists it under “Mentioned in”. If an entry goes by other names, list the exact phrases in its `match`. To stop a name from linking, add `"nolink": true`.
- **Feature a page on a city.** Put its `id` in the city's `lore` list. For a short history, use the `tales` list.
- **Link a quiz.** The quizzes are listed under `quizzes` in `atlas.json`. Each shows on the Encyclopedia page, on its category, in search, and on every entry in `lore.json` that names its `id` in a `quiz` field.
- **Approve a drafted detail.** Fields named in an entry's `draft` list show a ✦. Remove the name from the list to remove the mark.
- **Position.** `x` and `y` are pixels on the original 3582 × 1971 map. `shield` is how far the sigil sits from the marker.

After changing a story or adding an entry, run `npm run index` to find what each story mentions. Then run `npm run check`, which finds broken links.

This repository is public. Anything written here, including in files the site does not show, can be read by your players.

## Sigils

The shields in `assets/sigils` are generated from `tools/sigil-recipes.json` by `npm run build:sigils`. To use your own art, replace the SVG file and keep its name.

## Test

```sh
npm install
npx playwright install chromium
npm test
```

The tests cover hovering, zooming, panning, search, keyboard use, phones, WCAG 2.2 AA checks, hostile addresses, every entry and story, and every link between them.

## Security

The page loads nothing from other sites. A Content Security Policy blocks inline and outside scripts, and lore is always inserted as text, never as HTML. There are no cookies, no tracking and no stored data.

## Credits

See [CREDITS.md](CREDITS.md).
