// Measure real worker deadlines separately from the CPU-throttled page benchmark.
// node tools/benchmark-stream.mjs --runs 5
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism, cpus, loadavg } from 'node:os';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { inputs, medians, REFERENCE } from './benchmark.mjs';

// Runs in a fresh Chromium page. Listen for offsets passed to Web Audio.
// The player skips the beginning of a late chunk to stay on the game clock.
async function play(song) {
  const p = window.MyGameAudio.createPlayer({ cache: false });
  try {
    p.volume('master', 0);
    await p.unlock();
    const ctx = p.ctx;
    if (ctx.state !== 'running') throw new Error('Audio clock did not start');
    const create = ctx.createBufferSource.bind(ctx);
    let scheduled = 0, late = 0, skipped = 0;
    ctx.createBufferSource = () => {
      const src = create();
      const start = src.start.bind(src);
      src.start = (...args) => {
        const offset = args[1] ?? 0;
        scheduled += src.buffer.length;
        if (offset > 0) {
          late++;
          skipped += Math.round(offset * src.buffer.sampleRate);
        }
        return start(...args);
      };
      return src;
    };
    const begin = performance.now();
    const inst = await p.music(song, { loop: false });
    const firstMs = Math.round(performance.now() - begin);
    while (ctx.currentTime < inst.t0) await new Promise((resolve) => setTimeout(resolve, 3));
    const startMs = Math.round(performance.now() - begin);
    await inst.stream.promise;
    const renderMs = Math.round(performance.now() - begin);
    const sr = window.MyGameAudio.SR;
    // A chunk that arrived entirely too late never reached start().
    const missing = Math.round((inst.endsAt - inst.t0) * sr) - scheduled;
    if (missing < 0) throw new Error('Scheduled more frames than the piece contains');
    return { firstMs, startMs, renderMs, late, missing, skippedMs: +((skipped + missing) * 1000 / sr).toFixed(2) };
  } finally {
    p.dispose();
  }
}

const { values } = parseArgs({ options: { runs: { type: 'string', default: '3' } } });
const runs = Number(values.runs);
if (!Number.isSafeInteger(runs) || runs < 1) throw new Error('--runs must be a positive integer');
const { builds, bundles, scores, fixtureHash } = inputs(true);
const results = { reference: {}, current: {} };
const loadBefore = loadavg()[0];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  for (let i = 0; i < runs; i++) {
    for (const name of ['orchestra', 'piano']) {
      for (const id of i % 2 ? ['current', 'reference'] : ['reference', 'current']) {
        const page = await browser.newPage();
        let timer;
        try {
          await page.addScriptTag({ content: builds[id] });
          const sample = await Promise.race([
            page.evaluate(play, scores[name]),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Stream timed out')), 180000); }),
          ]);
          const result = results[id][name] ??= { samples: [] };
          result.samples.push(sample);
          result.median = medians(result.samples);
          result.withGaps = result.samples.filter((s) => s.late || s.missing).length;
          console.log(`${name} ${id} ${i + 1}/${runs} · started in ${sample.startMs} ms · skipped ${sample.skippedMs} ms`);
        } finally {
          clearTimeout(timer);
          await page.close();
        }
      }
    }
  }
  const data = {
    date: new Date().toISOString(), referenceCommit: REFERENCE, fixtureHash, bundles, runs,
    browser: 'Chromium ' + browser.version(), node: process.version, os: process.platform, arch: process.arch,
    cpu: cpus()[0].model, availableCPUs: availableParallelism(), loadBefore, loadAfter: loadavg()[0], results,
  };
  const dir = new URL('../out/benchmark/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('streams.json', dir), JSON.stringify(data, null, 2) + '\n');
} finally {
  await browser.close();
}
