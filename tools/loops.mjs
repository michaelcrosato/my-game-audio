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
import { parseArgs } from 'node:util';
import { availableParallelism } from 'node:os';
import { LOOPS } from '../library/loops.mjs';
import { arrange, critic } from '../engine/score.mjs';
import { cueTiming, cuesOf, renderCueParallel } from '../engine/loop.mjs';
import { findLoops, findLadders } from '../engine/loopfind.mjs';
import { importScore } from '../engine/importers.mjs';
import { ears } from '../engine/ears.mjs';
import { wav } from '../engine/render.mjs';
import { SR } from '../engine/dsp.mjs';
import { VERSION } from '../engine/version.mjs';
import { createPool } from './workers.mjs';
import { prepareScore } from './score-export.mjs';
import { readLibrary, loadPiece } from './library.mjs';
import { audiobox } from './takes.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), OUT = join(ROOT, 'out', 'loops'), KEPT = join(ROOT, 'library', 'loops.json');
export const measuredLoops = () => (existsSync(KEPT) ? JSON.parse(readFileSync(KEPT, 'utf8')) : { loops: {} });
const dB = (x) => 10 * Math.log10(x + 1e-12), r1 = (x) => Math.round(x * 10) / 10;

// The mean power (dB) of stretches of a sound, through a filter that hears about as an ear does
function levels(L, R, at) {
  const y = new Float64Array(L.length + 1);
  let a = 0, b = 0;
  for (let i = 0; i < L.length; i++) {
    // the lows count less: a one-pole high-pass at 100 Hz on each side
    a += 0.01414 * (L[i] - a);
    b += 0.01414 * (R[i] - b);
    y[i + 1] = y[i] + (L[i] - a) ** 2 + (R[i] - b) ** 2;
  }
  return at.map(([s, e]) => dB((y[Math.min(L.length, e)] - y[s]) / Math.max(1, e - s)));
}
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0;

/** Measure one cue as a game hears it: its loop twice round, and the seam beside the loop's own bar lines. */
export function measureCue(r, target) {
  const names = Object.keys(r.loop), n = r.loop[names[0]].L.length, L = new Float32Array(2 * n), R = new Float32Array(2 * n);
  for (const s of Object.values(r.loop)) for (let i = 0; i < n; i++) {
    L[i] += s.L[i];
    R[i] += s.R[i];
  }
  L.copyWithin(n, 0, n);
  R.copyWithin(n, 0, n);
  // the loudest 0.4 s in the last 1.2 s before each bar line against the loudest in the first 1.2 s after it: a phrase
  // that ends on a rest does not step down
  const m = ears(L, R), w = Math.round(1.2 * SR), hop = Math.round(0.2 * SR), spans = [0, 1, 2, 3, 4].map((k) => k * hop);
  const jump = (t) => {
    const c = Math.round(t * SR), at = levels(L.subarray(c - w, c + w), R.subarray(c - w, c + w), [0, w].flatMap((side) => spans.map((s) => [side + s, side + s + 2 * hop])));
    return Math.abs(Math.max(...at.slice(5)) - Math.max(...at.slice(0, 5)));
  };
  const inside = r.bodyBars.slice(1).map((b) => b.t).filter((t) => t > 1.3 && t < r.body - 1.3).map(jump), seam = jump(r.body), usual = quantile(inside, 0.9);
  const problems = [];
  if (Math.abs(m.integrated_lufs - target) > 1) problems.push(`loudness ${m.integrated_lufs} LUFS, meant ${target}`);
  if (m.true_peak_dbtp > -1) problems.push(`true peak ${m.true_peak_dbtp} dBTP`);
  if (m.clicks) problems.push(`${m.clicks} clicks`);
  if (m.loudness_range_lu > 10) problems.push(`loud and soft ${m.loudness_range_lu} LU apart`);
  if (seam > Math.max(5, 1.25 * usual)) problems.push(`the level steps ${r1(seam)} dB at the seam, ${r1(usual)} at most bar lines`);
  return { seconds: r1(r.body), bars: r.bodyBars.length, lufs: m.integrated_lufs, range: m.loudness_range_lu, peak: m.true_peak_dbtp, seam: r1(seam), usual: r1(usual), problems, L, R };
}

/** Make, render and measure a loop: { id, cues, pass, renderMs }; its audio goes to out/loops/. */
export async function measureLoop(id, { run }) {
  const { song } = await prepareScore(id), arr = arrange(song), t0 = performance.now(), cues = {}, paths = [];
  const steps = new Set(cuesOf(song).main.body.flatMap((n) => song.sections[n].tempo ? ['its tempo moves'] : []));
  mkdirSync(OUT, { recursive: true });
  for (const [cue, def] of Object.entries(cuesOf(song))) {
    const r = await renderCueParallel(song, { cue, run }), { L, R, ...m } = measureCue(r, def.lufs ?? song.master?.lufs ?? -16);
    const path = join(OUT, `${id}${cue === 'main' ? '' : `.${cue}`}.wav`);
    writeFileSync(path, wav(L, R));
    paths.push(path);
    cues[cue] = m;
  }
  const problems = [...steps, ...arr.errors, ...critic(song, arr).warnings.filter((w) => /^repaired|clash with/.test(w)).slice(0, 3)];
  return { engine: VERSION, layers: song.intensity ?? [], tiers: song.tiers?.length ?? 0, ending: !!song.stingers?.end, cues, problems, renderMs: Math.round(performance.now() - t0), paths };
}

async function render(ids, { missing, workers, score }) {
  const kept = measuredLoops(), pool = createPool(workers);
  const todo = LOOPS.filter((l) => (!ids.length || ids.includes(l.id)) && !(missing && kept.loops[l.id]?.engine === VERSION));
  let bad = 0;
  try {
    for (const { id } of todo) {
      const { paths, ...m } = await measureLoop(id, pool);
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
    console.log(`${song.title}`);
    for (const l of findLoops(song, { top: 10 })) console.log(`  bars ${l.bars.join('-').padEnd(9)} ${String(l.whole).padStart(3)} bars ${l.seconds.toFixed(0).padStart(4)} s  score ${l.score.toFixed(0)}  ${l.join}, ${l.ending}; longest wait ${l.gap} s, range ${l.range} dB, seam ${l.jump} dB; ${l.key}, ${l.bpm} BPM`);
    for (const l of findLadders(song)) console.log(`  a ladder of ${l.steps.length}: ${l.steps.map((s) => s.join('-')).join(', ')} (${l.seconds} s each)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values, positionals: [what = 'list', ...ids] } = parseArgs({ allowPositionals: true, options: { missing: { type: 'boolean' }, score: { type: 'boolean' }, workers: { type: 'string' } } });
  const unknown = what === 'render' ? ids.filter((id) => !LOOPS.some((l) => l.id === id)) : [];
  if (unknown.length) throw new Error(`no loop ${unknown.join(', ')} in library/loops.mjs`);
  if (what === 'render') await render(ids, { ...values, workers: Number(values.workers ?? availableParallelism()) });
  else if (what === 'measure') await again(ids);
  else if (what === 'find') await find(ids);
  else {
    const { loops } = measuredLoops();
    for (const l of LOOPS) console.log(`${l.id.padEnd(22)} ${(l.tiers ? l.tiers.map((b) => b.join('-')).join(' ') : l.bars.join('-')).padEnd(32)} ${l.scenes.padEnd(22)} ${l.energy.padEnd(7)} ${loops[l.id] ? Object.values(loops[l.id].cues).map((c) => `${c.seconds} s ${c.lufs} LUFS`).join(' | ') : 'not measured'}`);
    console.log(`${LOOPS.length} loops of ${new Set(LOOPS.map((l) => l.from)).size} scores`);
  }
}
