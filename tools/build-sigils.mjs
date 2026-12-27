// Draws every coat of arms in assets/sigils/ from tools/sigil-recipes.json.
// Run with: npm run build:sigils
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const icons = require('@iconify-json/game-icons/icons.json').icons;
const recipes = JSON.parse(await readFile(new URL('tools/sigil-recipes.json', root), 'utf8'));

const SHIELD = 'M6 5H94V58C94 84 74 101 50 113C26 101 6 84 6 58Z';
const INK = '#0b0d0e';

// Charges the icon set does not have, drawn on the same 512-unit grid.
const custom = {
  disc: '<circle cx="256" cy="256" r="240" fill="currentColor"/>',
  coin: '<circle cx="256" cy="256" r="230" fill="currentColor"/><circle cx="256" cy="256" r="165" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="26"/>',
  coinmark: '<circle cx="256" cy="256" r="190" fill="none" stroke="currentColor" stroke-width="26"/>',
  drop: '<path fill="currentColor" d="M256 20C330 170 400 250 400 340a144 144 0 0 1-288 0C112 250 182 170 256 20Z"/>',
  splat: '<ellipse cx="256" cy="256" rx="230" ry="170" fill="currentColor"/>',
  cross: '<path fill="currentColor" d="M196 40h120v156h156v120H316v156H196V316H40V196h156Z"/>',
  'dead-tree': '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="38" d="M256 500V180"/><path stroke-width="22" d="M256 330 150 220M256 270l110-110M256 220l-70-110M256 200l40-140"/><path stroke-width="14" d="M190 262l-80-10M150 220l-14-80M320 206l90 4M366 160l14-80M186 110l-50-50M186 110l24-72M296 60l-20-40M296 60l44-34M210 282l-24 70M306 220l-10 60"/></g>',
  'lightning-lance': '<path fill="currentColor" d="M290 0 196 190h66l-52 130h54L214 512 330 262h-62l58-110h-62Z"/>',
  rapier: '<path fill="currentColor" d="m256 0 14 40v330h-28V40Z"/><path fill="none" stroke="currentColor" stroke-width="18" d="M176 372h160M200 372c0 60 112 60 112 0"/><path fill="currentColor" d="M244 372h24v92h-24z"/><circle cx="256" cy="482" r="24" fill="currentColor"/>',
  blade: '<path fill="currentColor" d="m256 0 30 56v288h-60V56Z"/><path fill="currentColor" d="M156 344h200v32H156zM238 376h36v84h-36z"/><circle cx="256" cy="480" r="30" fill="currentColor"/><path d="M256 40v290" stroke="#000" stroke-opacity=".3" stroke-width="8"/>',
  hanged: '<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="26" d="M120 30h272M160 30v-20M352 30v-20"/><path stroke-width="12" d="M266 30v66"/><path stroke-width="34" d="M266 100v170M266 262l-76-54 66-46"/><path stroke-width="28" d="M262 296l-70 50 30 62M270 296l70 50-30 62"/></g><path fill="currentColor" d="M226 250h80l-10 140h-60Z"/><circle cx="266" cy="428" r="40" fill="currentColor"/>',
  halfsun: '<path fill="currentColor" d="M96 336a160 160 0 0 1 320 0Z"/><g stroke="currentColor" stroke-width="24" stroke-linecap="round"><path d="M256 140V70M150 184l-46-52M362 184l46-52M82 266l-60-22M430 266l60-22"/></g>',
  unknown: '<path fill="none" stroke="currentColor" stroke-width="34" stroke-linecap="round" d="M176 190c0-110 170-110 170 0 0 70-90 70-90 150"/><circle cx="256" cy="420" r="24" fill="currentColor"/>',
  eels: '<path fill="none" stroke="currentColor" stroke-width="52" stroke-linecap="round" d="M270 50C150 110 380 190 256 268S150 400 262 476"/><path fill="currentColor" d="M236 20 340 34 300 96Z"/><circle cx="282" cy="50" r="9" fill="#0b0d0e"/>',
  cattail: '<path fill="none" stroke="currentColor" stroke-width="16" d="M256 512V20M256 500C220 380 170 330 150 220M256 500c40-110 80-150 100-250"/><rect x="226" y="80" width="60" height="180" rx="30" fill="currentColor"/>',
  escallop: '<path fill="currentColor" d="M256 40c130 0 226 90 226 196 0 80-60 140-130 176l30 60H130l30-60C90 376 30 316 30 236 30 130 126 40 256 40Z"/><g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="14" stroke-linecap="round"><path d="M256 80v330M190 100l34 312M322 100l-34 312M120 160l84 254M392 160l-84 254"/></g>',
  eyelet: '<path fill="currentColor" d="M16 256C90 130 422 130 496 256 422 382 90 382 16 256Z"/><circle cx="256" cy="256" r="62" fill="#f4efe2"/>',
  eyelet2: '<path fill="currentColor" d="M16 256C90 130 422 130 496 256 422 382 90 382 16 256Z"/><circle cx="256" cy="256" r="66" fill="#10261a"/>',
  tattered: '<path fill="currentColor" d="M60 40c80 34 130-24 208 6s120-20 184 4l-14 90 26 60-34 50 26 74-40 40 10 80-52-26-30 60-44-66-46 70-34-74-52 50-20-76-56 34 4-90-32-50 26-70-34-60 24-60Z"/><path fill="#5d5a4b" d="m180 190 50-14 14 60-46 20ZM330 300l44-26 16 62-50 6Z"/>',
  otter: '<path fill="currentColor" d="M300 48c34-14 78-4 92 30 8 20 34 22 46 36 8 12-2 28-20 30-28 4-48 10-58 40-6 22 2 50 14 84 14 40 24 90-2 134-22 38-66 58-112 58h-40c-40 0-72 22-106 22-46 0-70-30-66-54 20 14 44 12 66-2 24-16 40-30 46-58 8-36-2-72 8-120 6-30 24-52 44-74l-54 10c-20 4-34-6-32-18 2-10 14-14 28-18l84-26c16-6 20-24 32-42 8-14 16-26 30-32Zm6 190 78 34c14 6 18 20 10 30-6 8-18 6-30 2l-66-28Z"/><circle cx="366" cy="92" r="11" fill="#16305c"/>',
  'hand-up': '<path fill="currentColor" d="M56 250c20-20 46-10 60 16l40 60V120c0-34 50-34 50 0v120h12V90c0-36 52-36 52 0v150h12V120c0-34 50-34 50 0v130h12v-70c0-32 48-32 48 0v170c0 90-56 150-140 150-70 0-110-30-140-90L52 300c-10-20-8-38 4-50Z"/>',
};
custom['double-griffin'] = `<g transform="translate(-60 0)">${icons['griffin-symbol'].body}</g><g transform="translate(572 0) scale(-1 1)">${icons['griffin-symbol'].body}</g>`;
custom['flaming-sword'] = `${icons['fire'].body.replace(/currentColor/g, '#e8743a')}<g transform="translate(256 256) rotate(-45) scale(1.25) translate(-256 -256)">${icons['broadsword'].body}</g>`;
custom['burning-hand'] = `<g transform="translate(0 -40)">${icons['fire'].body.replace(/currentColor/g, '#e9822b')}</g><g transform="translate(106 190) scale(.6)">${icons['hand'].body}</g>`;

const art = (name) => {
  const body = custom[name] ?? icons[name]?.body;
  if (!body) throw new Error(`No icon named "${name}"`);
  return body;
};

const charge = ([name, color, x, y, size, rotate = 0, flip = 0]) => {
  const s = size / 512;
  const t = [`translate(${x} ${y})`, rotate && `rotate(${rotate})`, `scale(${(flip ? -s : s).toFixed(4)} ${s.toFixed(4)})`, 'translate(-256 -256)'];
  return `<g color="${color}" transform="${t.filter(Boolean).join(' ')}">${art(name)}</g>`;
};

const rect = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const waves = (y, c) => `<path fill="${c}" d="M0 ${y}q12.5-9 25 0t25 0 25 0 25 0V120H0Z"/>`;

const fields = {
  plain: (a) => rect(0, 0, 100, 120, a),
  fess: (a, b) => rect(0, 0, 100, 56, a) + rect(0, 56, 100, 64, b),
  wavyfess: (a, b) => rect(0, 0, 100, 120, a) + waves(54, b),
  pale: (a, b) => rect(0, 0, 50, 120, a) + rect(50, 0, 50, 120, b),
  bend: (a, b) => rect(0, 0, 100, 120, a) + `<path d="M0 0 100 118V120H0Z" fill="${b}"/>`,
  chevrons: (a, b) => rect(0, 0, 100, 120, a) + [20, 56, 92].map((y) => `<path d="M0 ${y + 24} 50 ${y}l50 24v14L50 ${y + 14} 0 ${y + 38}Z" fill="${b}"/>`).join(''),
  fade: (a, b, id) => `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${rect(0, 0, 100, 120, `url(#${id})`)}`,
  lozenge: (a, b, id) => `<defs><pattern id="${id}" width="20" height="28" patternUnits="userSpaceOnUse">${rect(0, 0, 20, 28, a)}<path d="M10 0 20 14 10 28 0 14Z" fill="${b}"/></pattern></defs>${rect(0, 0, 100, 120, `url(#${id})`)}`,
  check: (a, b, id) => `<defs><pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">${rect(0, 0, 16, 16, a)}<path fill="${b}" d="M0 0h8v8H0zM8 8h4l-4 4zM12 8h4v2l-6 6H8v-2zM0 8l4 0-4 4zM8 0v4l4-4z"/></pattern></defs>${rect(0, 0, 100, 120, `url(#${id})`)}`,
  scales: (a, b, id) => `<defs><pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse">${rect(0, 0, 18, 18, a)}<path d="M0 0a9 9 0 0 0 18 0M-9 9a9 9 0 0 0 18 0M9 9a9 9 0 0 0 18 0" fill="none" stroke="${b}" stroke-width="2.4"/></pattern></defs>${rect(0, 0, 100, 120, `url(#${id})`)}`,
};
const bases = {
  mount: (c) => `<path fill="${c}" d="M0 100Q50 66 100 100V120H0Z"/>`,
  wavy: (c) => waves(88, c),
  rock: (c) => `<path fill="${c}" d="M10 100 28 82l16 6 16-10 18 8 14 16v18H10Z"/>`,
};

const svg = (inner, title, viewBox = '0 0 100 118') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" role="img"><title>${title}</title>${inner}</svg>\n`;

function draw(id, recipe) {
  const title = `Arms of ${id.replace(/^(house|imperial)-/, '').replaceAll('-', ' ')}`;
  if (recipe.mon) {
    const [ground, ink] = recipe.mon;
    const ring = recipe.ring === 'stars'
      ? Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2 - Math.PI / 2; return charge(['round-star', ink, +(50 + 34 * Math.cos(a)).toFixed(2), +(50 + 34 * Math.sin(a)).toFixed(2), 11]); }).join('')
      : `<circle cx="50" cy="50" r="41" fill="none" stroke="${ink}" stroke-width="3.5"/>`;
    return svg(`<circle cx="50" cy="50" r="48" fill="${ground}" stroke="${INK}" stroke-width="2"/>${ring}${recipe.charges.map(charge).join('')}`, title, '0 0 100 100');
  }
  const [type, ...colors] = recipe.field;
  const pid = `f-${id}`;
  const clip = `c-${id}`;
  let body = fields[type](...(colors.length === 1 ? [colors[0]] : colors), pid);
  if (recipe.base) body += bases[recipe.base[0]](recipe.base[1]);
  body += recipe.charges.map(charge).join('');
  if (recipe.over) body += waves(58, recipe.over[1]);
  let edge = '';
  if (recipe.bordure === 'compony') edge = `<path d="${SHIELD}" fill="none" stroke="#f4efe2" stroke-width="14"/><path d="${SHIELD}" fill="none" stroke="#1f4e8c" stroke-width="14" stroke-dasharray="11 11"/>`;
  else if (recipe.bordure) edge = `<path d="${SHIELD}" fill="none" stroke="${recipe.bordure}" stroke-width="13"/>`;
  return svg(`<defs><clipPath id="${clip}"><path d="${SHIELD}"/></clipPath></defs><g clip-path="url(#${clip})">${body}${edge}</g><path d="${SHIELD}" fill="none" stroke="${INK}" stroke-width="3"/>`, title);
}

const out = new URL('assets/sigils/', root);
await mkdir(out, { recursive: true });
for (const [id, recipe] of Object.entries(recipes)) {
  const source = recipe.ref ? recipes[recipe.ref] : recipe;
  await writeFile(new URL(`${id}.svg`, out), draw(id, source));
}
console.log(`Drew ${Object.keys(recipes).length} sigils.`);
