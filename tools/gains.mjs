// tools/gains.mjs: library/gains.json, the loudness gain (dB) every score in the game list needs to sound at its level.
// A game streams music before the whole of it is rendered, so it cannot measure the gain yet. A score that carries it
// (song.norm) starts at once and at the right level; without it the engine first renders a few seconds and guesses.
//
//   npm run gains             which scores have no gain from this engine
//   npm run gains -- --fill   render those and keep their gains
//
// `npm run loops -- render` and `npm run library -- render` keep the gains of what they render as well.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VERSION, alike } from '../engine/version.mjs';
import { normKey } from '../engine/loop.mjs';

const KEPT = fileURLToPath(new URL('../library/gains.json', import.meta.url));
const ABOUT = 'The loudness gain (dB) of each score\'s cues, or of the piece played once, rendered by an engine of this version. Written by tools/gains.mjs.';
const read = () => {
  const kept = existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : null;
  return alike(kept?.engine) ? kept.gains : {}; // another engine's gains are of no use
};

/** The gains of a score on this engine, as its `norm` field: { engine, of, main: -4.21 }, or null where its music has changed since. */
export const gainsOf = (id, song) => {
  const gains = read()[id];
  return gains?.of === normKey(song) ? { engine: VERSION, ...gains } : null;
};
/** Keep what was measured of a score: { main: -4.21 } by cue, or { once: -4.21 } for a piece played once. */
export function keepGains(id, song, found) {
  const gains = { ...read(), [id]: { of: normKey(song), ...Object.fromEntries(Object.entries(found).map(([cue, dB]) => [cue, Math.round(dB * 100) / 100])) } };
  const rows = Object.keys(gains).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(gains[k])}`);
  writeFileSync(KEPT, `{\n "about": ${JSON.stringify(ABOUT)},\n "engine": "${VERSION}",\n "gains": {\n${rows.join(',\n')}\n }\n}\n`);
}

async function main(fill) {
  const [{ prepareScore }, { trustedIds }, { renderCueParallel, cuesOf }, { renderSongParallel }, { createPool }] = await Promise.all(
    ['./score-export.mjs', './game-list.mjs', '../engine/loop.mjs', '../engine/parallel.mjs', './workers.mjs'].map((m) => import(m)));
  const missing = [];
  for (const id of trustedIds()) if (!(await prepareScore(id)).song.norm) missing.push(id);
  if (!fill || !missing.length) return console.log(missing.length ? `no gain yet: ${missing.join(' ')}\nnpm run gains -- --fill` : 'every score in the game list has its gain');
  const pool = createPool();
  try {
    for (const id of missing) {
      const { song, loop } = await prepareScore(id), found = {};
      if (loop) for (const cue of Object.keys(cuesOf(song))) found[cue] = (await renderCueParallel(song, { cue, run: pool.run })).normDb;
      else found.once = (await renderSongParallel(song, { run: pool.run })).stats.normDb;
      keepGains(id, song, found);
      console.log(`${id.padEnd(36)} ${Object.entries(found).map(([cue, dB]) => `${cue} ${dB.toFixed(2)} dB`).join(', ')}`);
    }
  } finally {
    pool.close();
  }
}
// not awaited: what main() loads imports this file, and would wait for it
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.includes('--fill')).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
