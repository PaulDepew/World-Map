// Puts the two libraries that draw the films into assets/vendor, as one small module each: npm run build:vendor
// Run it after changing their versions in package.json. The site itself has no build step and never runs this.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const version = (name) => JSON.parse(readFileSync(`${root}node_modules/${name}/package.json`, 'utf8')).version;
const parts = {
  gsap: "export { gsap } from 'gsap';",
  ogl: "export { Mesh, Program, Renderer, Texture, Triangle } from 'ogl';",
};
for (const [name, contents] of Object.entries(parts)) {
  await build({ stdin: { contents, resolveDir: root }, bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'inline', banner: { js: `/* ${name} ${version(name)}. License in this folder. Built by tools/build-vendor.mjs. */` }, outfile: `${root}assets/vendor/${name}/${name}.js` });
}
writeFileSync(`${root}assets/vendor/gsap/LICENSE`, `GSAP ${version('gsap')}\nCopyright (c) GreenSock. All rights reserved.\nSubject to the terms at https://gsap.com/standard-license\n`);
writeFileSync(`${root}assets/vendor/ogl/LICENSE`, `OGL ${version('ogl')}, https://github.com/oframe/ogl\nReleased into the public domain under the Unlicense: https://unlicense.org\n`);
