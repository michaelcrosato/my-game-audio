// tools/loops.mjs: the loops of library/loops.mjs, made, rendered and measured as a game plays them.
//
//   npm run loops                       list them, with what was measured
//   npm run loops -- find SCORE [...]   the passages of a score (a library ID or a file) that would loop, best first
//   npm run loops -- render [ID...] [--missing] [--workers N] [--score]
//       render each loop (every tier of it) to out/loops/ID.wav, twice round, check it, and keep what was measured in
//       library/loops.json. --missing: only those not measured on this engine version. --score: Audiobox scores too
//   npm run loops -- measure [ID...]    measure the files in out/loops/ again, without rendering
//
// What a loop must pass, by measurement: it is whole bars in one tempo; the level steps no further across the seam than
// music does from bar to bar inside it, give or take a quarter (or 5 dB); no click; its loudness within 1 LU of what is meant, its peak under
// -1 dBTP; and its loud and soft within 10 LU, so that it sits under a game. None of this says it sounds good.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { availableParallelism } from 'node:os';
import { LOOPS } from '../library/loops.mjs';
import { arrange, critic } from '../engine/score.mjs';
import { cueTiming, cuesOf, renderCueParallel } from '../engine/loop.mjs';
import { findLoops, findLadders } from '../engine/loopfind.mjs';
import { importScore } from '../engine/importers.mjs';
import { measureCue } from './ears.mjs';
import { wav } from '../engine/render.mjs';
import { lufs } from '../engine/fx.mjs';
import { SR } from '../engine/dsp.mjs';
import { VERSION } from '../engine/version.mjs';
import { createPool } from './workers.mjs';
import { commandLine, nearest, run, stop } from './cli.mjs';
import { prepareScore } from './score-export.mjs';
import { keepGains } from './gains.mjs';
import { readLibrary, loadPiece } from './library.mjs';
import { audiobox } from './takes.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), OUT = join(ROOT, 'out', 'loops'), KEPT = join(ROOT, 'library', 'loops.json');
export const measuredLoops = () => (existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : { loops: {} });

/** How loud a loop is (LUFS) with only some of its layers. */
function loopLoudness(stems, plays) {
  const all = Object.entries(stems), n = all[0][1].L.length, L = new Float32Array(n), R = new Float32Array(n);
  for (const [layer, s] of all) if (plays(layer)) for (let i = 0; i < n; i++) { L[i] += s.L[i]; R[i] += s.R[i]; }
  return Math.max(-70, lufs(L, R));
}

/** Make, render and measure a loop; its audio goes to out/loops/ (`paths`), and `gains` has each cue's loudness gain. */
export async function measureLoop(id, { run }) {
  const { song } = await prepareScore(id), arr = arrange(song), t0 = performance.now(), cues = {}, paths = [], gains = {};
  let adds = null;
  const steps = new Set(cuesOf(song).main.body.flatMap((n) => song.sections[n].tempo ? ['its tempo moves'] : []));
  mkdirSync(OUT, { recursive: true });
  for (const [cue, def] of Object.entries(cuesOf(song))) {
    const r = await renderCueParallel(song, { cue, run }), { L, R, ...m } = measureCue(r, def.lufs ?? song.master?.lufs ?? -16);
    const path = join(OUT, `${id}${cue === 'main' ? '' : `.${cue}`}.wav`);
    writeFileSync(path, wav(L, R));
    paths.push(path);
    cues[cue] = m;
    gains[cue] = r.normDb;
    if (cue === 'main' && song.intensity?.length) adds = m.lufs - loopLoudness(r.loop, (layer) => !song.intensity.includes(layer));
  }
  // what full intensity adds to none (LU): the layers that join, or the last tier over the first
  if (song.tiers?.length) adds = cues[song.tiers.at(-1).cue].lufs - cues[song.tiers[0].cue].lufs;
  adds = adds == null ? null : Math.round(Math.min(adds, 30) * 10) / 10;
  const problems = [...steps, ...arr.errors, ...critic(song, arr).warnings.filter((w) => /^repaired|clash with/.test(w)).slice(0, 3)];
  return { engine: VERSION, layers: song.intensity ?? [], tiers: song.tiers?.length ?? 0, ...(adds == null ? {} : { adds }), ending: !!song.stingers?.end, cues, problems, renderMs: Math.round(performance.now() - t0), paths, gains, song };
}

async function render(ids, { missing, workers, score }) {
  const kept = measuredLoops(), pool = createPool(workers);
  const todo = LOOPS.filter((l) => (!ids.length || ids.includes(l.id)) && !(missing && kept.loops[l.id]?.engine === VERSION));
  let bad = 0;
  try {
    for (const { id } of todo) {
      const { paths, gains, song, ...m } = await measureLoop(id, pool);
      keepGains(id, song, gains);
      if (score) {
        const box = audiobox(paths);
        if (box.scores) Object.values(m.cues).forEach((c, i) => (c.audiobox = { CE: box.scores[i].CE, PQ: box.scores[i].PQ }));
      }
      const problems = [...m.problems, ...Object.entries(m.cues).flatMap(([c, x]) => x.problems.map((p) => (c === 'main' ? p : `${c}: ${p}`)))];
      if (problems.length) bad++;
      console.log(`${problems.length ? 'LOOK' : 'PASS'} ${id.padEnd(22)} ${Object.values(m.cues).map((c) => `${c.seconds} s, ${c.lufs} LUFS, range ${c.range}, seam ${c.seam} dB (${c.usual})${c.audiobox ? `, enjoyment ${c.audiobox.CE}` : ''}`).join(' | ')}  ${(m.renderMs / 1000).toFixed(1)} s to render`);
      for (const p of problems) console.log(`     ${p}`);
      kept.loops[id] = m;
      keep(kept);
    }
  } finally {
    pool.close();
  }
  console.log(`${todo.length} loops rendered to out/loops/, ${bad} to look at`);
}

const keep = (kept) => writeFileSync(KEPT, `${JSON.stringify({ about: 'What `npm run loops -- render` measured of each loop in library/loops.mjs.', loops: Object.fromEntries(LOOPS.filter((l) => kept.loops[l.id]).map((l) => [l.id, kept.loops[l.id]])) }, null, 1)}\n`);

/** Measure what is in out/loops/ again: after a change to the measures, not to the sound. */
async function again(ids) {
  const kept = measuredLoops();
  for (const { id } of LOOPS.filter((l) => (!ids.length || ids.includes(l.id)) && kept.loops[l.id])) {
    const { song } = await prepareScore(id);
    for (const [cue, def] of Object.entries(cuesOf(song))) {
      const path = join(OUT, `${id}${cue === 'main' ? '' : `.${cue}`}.wav`);
      if (!existsSync(path)) throw new Error(`${path} is not there: npm run loops -- render ${id}`);
      const { body, bodyBars } = cueTiming(song, cue), n = Math.round(body * SR), file = readFileSync(path), x = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + 44 + 4 * n));
      const L = Float32Array.from({ length: n }, (_, i) => x[2 * i] / 32768), R = Float32Array.from({ length: n }, (_, i) => x[2 * i + 1] / 32768);
      const { L: _, R: __, ...m } = measureCue({ loop: { all: { L, R } }, body, bodyBars }, def.lufs ?? song.master?.lufs ?? -16);
      kept.loops[id].cues[cue] = { ...kept.loops[id].cues[cue], ...m };
      if (m.problems.length) console.log(`LOOK ${id} ${cue}: ${m.problems.join('; ')}`);
    }
  }
  keep(kept);
}

async function find(names) {
  const lib = readLibrary().pieces;
  for (const name of names) {
    const p = lib.find((x) => x.id === name), song = p ? (await loadPiece(p)).song : (await importScore(readFileSync(name), { fileName: name })).song;
    const loops = findLoops(song, { top: 10 }), ladders = findLadders(song);
    console.log(`${song.title}${loops.length || ladders.length ? '' : ': nothing in it goes round for 12 seconds or more'}`);
    for (const l of loops) console.log(`  bars ${l.bars.join('-').padEnd(9)} ${String(l.whole).padStart(3)} bars ${l.seconds.toFixed(0).padStart(4)} s  score ${l.score.toFixed(0)}  ${l.join}, ${l.ending}; longest wait ${l.gap} s, range ${l.range} dB, seam ${l.jump} dB; ${l.key}, ${l.bpm} BPM`);
    for (const l of ladders) console.log(`  a ladder of ${l.steps.length}: ${l.steps.map((s) => s.join('-')).join(', ')} (${l.seconds} s each)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const usage = 'usage: npm run loops [-- list | find SCORE ... | render [ID ...] [--missing] [--workers N] [--score] | measure [ID ...]]';
  const { files: [what = 'list', ...ids], opt } = commandLine(usage, { missing: Boolean, score: Boolean, workers: Number }), all = LOOPS.map((l) => l.id);
  if (!['list', 'find', 'render', 'measure'].includes(what)) stop(`no command "${what}"`, usage);
  const unknown = what === 'find' ? null : ids.find((id) => !all.includes(id));
  if (unknown) stop(`no loop "${unknown}" in library/loops.mjs${nearest(unknown, all) ? `: did you mean ${nearest(unknown, all)}?` : ''}`);
  if (what === 'render') await run(() => render(ids, { ...opt, workers: opt.workers ?? availableParallelism() }));
  else if (what === 'measure') await run(() => again(ids));
  else if (what === 'find') await run(() => find(ids));
  else {
    const { loops } = measuredLoops();
    for (const l of LOOPS) console.log(`${l.id.padEnd(22)} ${(l.tiers ? l.tiers.map((b) => b.join('-')).join(' ') : l.bars.join('-')).padEnd(32)} ${l.scenes.padEnd(22)} ${l.energy.padEnd(7)} ${loops[l.id] ? Object.values(loops[l.id].cues).map((c) => `${c.seconds} s ${c.lufs} LUFS`).join(' | ') : 'not measured'}`);
    console.log(`${LOOPS.length} loops of ${new Set(LOOPS.map((l) => l.from)).size} scores`);
  }
}
