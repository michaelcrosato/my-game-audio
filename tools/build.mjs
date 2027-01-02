// node tools/build.mjs: writes dist/my-game-audio.js (a script that sets the global MyGameAudio) and
// dist/my-game-audio.mjs (an ES module), each one dependency-free file holding the whole engine and the player, and
// dist/my-game-audio.game.js: the script for games, a third smaller, without the readers of score files (engine/game.mjs).
//
// The bundle runs its own code as the render worker: everything sits inside one function, and the player starts a
// worker from that function's source text. So there is one copy of the engine in the file, and a page can inline
// the file (no separate worker URL to serve). The build is byte-for-byte repeatable; CI checks dist/ is current.
// `--check` fails if dist/ differs from a fresh build, and prints the sizes against the budget.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GAME, SCRIPT, sizeLine, sizes, warning } from './bundle-size.mjs';
import { VERSION } from '../engine/version.mjs';
export { BUDGET_GZIP } from './bundle-size.mjs';

const engine = (file) => fileURLToPath(new URL(`../engine/${file}`, import.meta.url));
const bundle = async (entry, plugins = []) => (await build({
  entryPoints: [engine(entry)], plugins,
  bundle: true, format: 'iife', globalName: '__mga', write: false, minify: true, legalComments: 'none',
  // Chromium 85 is the browser of Samsung's TVs of 2022. It has the two that esbuild would rewrite for it, at 7 KB, over rare cases
  target: ['es2022', 'chrome85'], supported: { 'optional-chain': true, 'regexp-unicode-property-escapes': true }, platform: 'browser', logLevel: 'error',
  define: { 'import.meta.url': '"about:blank"' },
})).outputFiles[0].text.trim();
const noImporters = { name: 'no-importers', setup: (b) => b.onResolve({ filter: /\/importers\.mjs$/ }, () => ({ path: engine('no-importers.mjs') })) };
const header = `/*! my-game-audio ${VERSION} | MIT licence | https://github.com/michaelcrosato/my-game-audio
 * Game music: choose a finished ID at https://github.com/michaelcrosato/my-game-audio/tree/main/catalogue
 * Use the same revision for engine and scores. node tools/arrange.mjs --inline pit-lane night-run
 * Built from engine/ by tools/build.mjs; edit the sources, not this file. */\n`;
const factoryOf = (body) => `function myGameAudio(asWorker){${body}\nif(asWorker)__mga.startWorker(self);return __mga}`;
const factory = factoryOf(await bundle('browser.mjs'));
const script = (code) => `${header}(function(root){${code}\nvar api=myGameAudio(false);api.setWorkerSource("("+myGameAudio.toString()+")(true);");root.MyGameAudio=api})(typeof globalThis!=="undefined"?globalThis:this);\n`;
const api = await import('../engine/browser.mjs');
const names = Object.keys(api).filter((k) => k !== 'default').sort();
const esm = `${header}${factory}\nconst api=myGameAudio(false);api.setWorkerSource("("+myGameAudio.toString()+")(true);");\nexport default api;\nexport const {${names.join(',')}}=api;\n`;

const out = { [SCRIPT]: script(factory), 'dist/my-game-audio.mjs': esm, [GAME]: script(factoryOf(await bundle('game.mjs', [noImporters]))) };
const root = fileURLToPath(new URL('../', import.meta.url));
const check = process.argv.includes('--check');
let stale = 0;
for (const [p, text] of Object.entries(out)) {
  const path = root + p;
  if (check) {
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
      console.error(`${p} is out of date: run npm run build and commit it`);
      stale++;
    }
  } else {
    mkdirSync(root + 'dist', { recursive: true });
    writeFileSync(path, text);
  }
  const measured = sizes(text);
  console.log(sizeLine(p, measured));
  const message = p === SCRIPT && warning(measured.gzip);
  if (message) console.warn('WARNING: ' + message);
}
if (stale) process.exit(1);
