# Aeterno: The World Map

An interactive atlas of Aeterno. Point at a city or region for a summary, select it for the full entry, and open its histories in a page that unfolds beside it.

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
| `tales.json` | Histories and legends |
| `atlas.json` | Realms, ages and the Grand Design page |

- **Fill in a place that is in process.** Add a `body`, which is a list of paragraphs. The entry and its map marker change by themselves.
- **Every other field is optional.** `lead`, `pop`, `people`, `trades`, `govern`, `leader`, `defenses`, `faith`, `fame`, `role` and `hooks` appear when they are present.
- **Attach a tale.** Add it to `tales.json`, then put its `id` in the `tales` list of any place or region.
- **Approve a drafted detail.** Fields named in an entry's `draft` list show a ✦. Remove the name from the list to remove the mark.
- **Position.** `x` and `y` are pixels on the original 3582 × 1971 map. `shield` is how far the sigil sits from the marker.

Then run `npm run check`, which finds broken links between entries.

## Sigils

The shields in `assets/sigils` are generated from `tools/sigil-recipes.json` by `npm run build:sigils`. To use your own art, replace the SVG file and keep its name.

## Test

```sh
npm install
npx playwright install chromium
npm test
```

The tests cover hovering, zooming, panning, search, keyboard use, phones, WCAG 2.2 AA checks, hostile addresses, and every entry and tale.

## Security

The page loads nothing from other sites. A Content Security Policy blocks inline and outside scripts, and lore is always inserted as text, never as HTML. There are no cookies, no tracking and no stored data.

## Credits

See [CREDITS.md](CREDITS.md).
