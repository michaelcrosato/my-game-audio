// Run the browser distribution a game ships. If it has changed, alternate it
// with the exact v0.28.0 script on this machine, using the same fixed scores.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { sizes, SCRIPT, BUDGET_GZIP } from './bundle-size.mjs';
import { trial } from './benchmark-browser.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(join(root, path), 'utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex');
export const REFERENCE = '16ae02d704370d28c0cefcc7c4a12d49e9e6dd70';
const original = 'b22938506988907bd897eaefdd121409ae73db5bacb189d428e3c14118ce34c4';

export function inputs(pair = false) {
  const current = read(SCRIPT), scores = read('benchmarks/scores.json');
  const builds = { current };
  if (pair || hash(current) !== original) {
    // Reading a single blob keeps both versions isolated without switching branches.
    let pinned = current;
    if (hash(current) !== original) {
      try {
        pinned = execFileSync('git', ['show', REFERENCE + ':' + SCRIPT], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        throw new Error('Missing the baseline commit. Fetch the v0.28.0 tag with git fetch origin tag v0.28.0 and retry.');
      }
    }
    if (hash(pinned) !== original) throw new Error('Reference script differs from the v0.28.0 baseline');
    builds.reference = pinned;
  }
  const bundles = Object.fromEntries(Object.entries(builds).map(([name, source]) =>
    [name, { ...sizes(source), sha256: hash(source) }]));
  return { builds, scores: JSON.parse(scores), bundles, fixtureHash: hash(scores) };
}

// Portable, offline hardware runs. Do not put the engine source in a script
// element until the test starts. A score or comment may contain "</script>".
export function devicePage(input) {
  const payload = { ...input, referenceCommit: REFERENCE, labels, suite: 1, budget: BUDGET_GZIP };
  return read('tools/benchmark-device.html')
    .replace('/*RUNNER*/', () => trial.toString() + '\n' + medians.toString())
    .replace('/*INPUTS*/', () => JSON.stringify(payload).replace(/</g, '\\u003c'));
}

// Keep all trials. A median on a busy laptop is more useful than a single lucky run.
export function medians(samples) {
  return Object.fromEntries(Object.keys(samples[0]).map((k) => {
    const list = samples.map((v) => v[k]).sort((a, b) => a - b);
    if (!list.every(Number.isFinite)) throw new Error('Invalid benchmark result for ' + k);
    const i = Math.floor(list.length / 2);
    return [k, list.length % 2 ? list[i] : (list[i - 1] + list[i]) / 2];
  }));
}

export const labels = {
  init: 'Script initialization (ms)', cold: 'Cold music start (ms)', warm: 'Cached music start (ms)',
  ready: 'Loop ready from cold (ms)', pcm: 'Decoded cue buffers (bytes)', frame95: '95th percentile frame gap (ms)',
  frameMax: 'Longest frame gap (ms)', preload: 'First coin ready (ms)', abc: 'ABC songbook import (ms)',
  chip: 'Chip render (ms)', piano: 'Piano render (ms)', orchestra: 'Orchestral render (ms)',
  band: 'Band render (ms)', synth: 'Synth render (ms)', effects: 'Four sound effects (ms)', voice: 'Dialogue (ms)',
  chipRate: 'Chip speed (× real time)', pianoRate: 'Piano speed (× real time)', orchestraRate: 'Orchestral speed (× real time)',
  bandRate: 'Band speed (× real time)', synthRate: 'Synth speed (× real time)',
};

export function report(data) {
  const { current: cur, reference: ref } = data.results;
  const title = ref ? 'v0.28.0 and the current browser build' : 'Browser benchmark for v' + cur.version;
  const difference = cur.gzip - data.budget;
  const position = difference === 0 ? 'right at' :
    `${Math.abs(difference).toLocaleString('en-US')} bytes ${difference > 0 ? 'above' : 'below'}`;
  const rows = ['# ' + title, '', data.date + ' · ' + data.browser + ' · ' + data.cpu + ' · ' + data.runs + (data.runs === 1 ? ' trial' : ' trials') + ' per profile', '',
    `The current game script uses ${(cur.gzip / 1024).toFixed(2)} KiB gzipped, ${position} the ${data.budget / 1024} KiB advisory threshold.`, '',
    'Medians on this host. Lower times are faster. A render speed of 1× produces one second of audio per second.', ''];
  const table = (caption, list) => {
    rows.push('## ' + caption, '', ref ? '| Measurement | 0.28.0 | Current | Change |' : '| Measurement | Current |',
      ref ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
    for (const [label, v, prev] of list) {
      if (v == null) continue;
      const delta = prev ? ((v - prev) / prev * 100) : null;
      const change = delta == null ? '—' : (delta > 0 ? '+' : '') + delta.toFixed(1) + '%';
      rows.push(ref ? `| ${label} | ${prev} | ${v} | ${change} |` : `| ${label} | ${v} |`);
    }
    rows.push('');
  };
  table('Download and capabilities', [
    ['Script bytes', cur.bytes, ref?.bytes], ['Gzip bytes', cur.gzip, ref?.gzip],
    ...Object.entries(cur.inventory).map(([k, a]) => [k === 'api' ? 'API exports' : k[0].toUpperCase() + k.slice(1), a.length, ref?.inventory[k].length]),
  ]);
  if (ref) {
    for (const [k, all] of Object.entries(cur.inventory)) {
      const old = ref.inventory[k];
      for (const [action, items] of [['Added', all.filter((x) => !old.includes(x))], ['Removed', old.filter((x) => !all.includes(x))]]) {
        if (items.length) rows.push(`- ${action} ${k} (${items.length}) — ${items.slice(0, 12).join(', ')}${items.length > 12 ? '…' : ''}`);
      }
    }
    const changed = Object.keys(cur.audio).filter((k) => cur.audio[k].fingerprint !== ref.audio[k]?.fingerprint);
    rows.push('', changed.length ? 'Audio samples changed for ' + changed.join(', ') + '.' : 'All ten reference signals matched their earlier fingerprints.');
    if (data.commit) rows.push('', 'See [changes since v0.28.0](https://github.com/michaelcrosato/my-game-audio/compare/v0.28.0...' + data.commit + ') for improvements that keep the same API.');
    else rows.push('', 'The measured local script has SHA-256 `' + cur.sha256 + '`.');
    rows.push('');
  }
  for (const [id, profile] of Object.entries(cur.profiles)) {
    table(id === 'native' ? 'Native browser' : '4× slower page CPU', Object.entries(labels)
      .map(([k, label]) => [label, profile.median[k], ref?.profiles[id].median[k]]));
  }
  for (const [id, result] of Object.entries(data.results)) {
    const misses = [];
    const samples = result.profiles.slow.samples;
    for (const key of Object.keys(labels).filter((k) => k.endsWith('Rate'))) {
      const rates = samples.map((s) => s[key]);
      const count = rates.filter((rate) => rate < 1).length;
      if (count) misses.push(`${key.slice(0, -4)} in ${count}/${rates.length} trials (minimum ${Math.min(...rates)}×)`);
    }
    const starts = result.profiles.native.samples.map((s) => s.cold);
    const range = starts.length === 1 ? starts[0] : `${Math.min(...starts)}–${Math.max(...starts)}`;
    rows.push(`The ${id} build started cold in ${range} ms.`,
      misses.length ? 'Below real time on the slower page CPU — ' + misses.join(', ') + '. Consider preparing these scores ahead of play.'
        : 'All five renders kept up with real time in every slower CPU trial.', '');
  }
  rows.push(
    'The CPU slowdown applies to page-thread work only. Measure actual older devices with the offline test page.', '',
    '## Audio checks', '', '| Build | Score | Seconds | LUFS | True peak (dBTP) | Clicks | Result |',
    '| --- | --- | ---: | ---: | ---: | ---: | --- |');
  for (const [id, result] of Object.entries(data.results)) {
    for (const [name, m] of Object.entries(result.audio)) if (m.pass != null) {
      rows.push(`| ${id} | ${name} | ${m.seconds} | ${m.lufs} | ${m.peak} | ${m.clicks} | ${m.pass ? 'Pass' : 'Fail'} |`);
    }
  }
  rows.push('', 'The checks measure signal health. Use listening comparisons to judge musical improvements.', '');
  return rows.join('\n');
}

async function run(input, runs) {
  const loadBefore = loadavg()[0];
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const results = {};
    for (const [name, bundle] of Object.entries(input.bundles)) results[name] = { ...bundle, profiles: {} };
    for (let i = 0; i < runs; i++) {
      for (const [profile, rate] of [['native', 1], ['slow', 4]]) {
        const order = Object.keys(results);
        if (i % 2) order.reverse();
        for (const name of order) {
          const page = await browser.newPage();
          let timer;
          try {
            if (rate !== 1) {
              const cdp = await page.context().newCDPSession(page);
              await cdp.send('Emulation.setCPUThrottlingRate', { rate });
            }
            const inspect = profile === 'native' && i === 0;
            const { times, ...info } = await Promise.race([
              page.evaluate(trial, { source: input.builds[name], scores: input.scores, throttled: rate !== 1, inspect }),
              new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Trial timed out')), 300000); }),
            ]);
            if (inspect) Object.assign(results[name], info);
            const sample = results[name].profiles[profile] ??= { rate, samples: [] };
            sample.samples.push(times);
            sample.median = medians(sample.samples);
            console.log(`${profile} ${name} ${i + 1}/${runs} · orchestra ${times.orchestraRate}× · piano ${times.pianoRate}×`);
          } finally {
            clearTimeout(timer);
            await page.close();
          }
        }
      }
    }
    return {
      suite: 1, date: new Date().toISOString(), commit: revision(input.bundles.current.sha256),
      referenceCommit: REFERENCE, fixtureHash: input.fixtureHash, budget: BUDGET_GZIP, runs,
      browser: 'Chromium ' + browser.version(), node: process.version, os: process.platform, arch: process.arch,
      cpu: cpus()[0]?.model ?? 'unknown', logicalCPUs: cpus().length, memoryGiB: +(totalmem() / 2 ** 30).toFixed(1),
      loadBefore, loadAfter: loadavg()[0], results,
    };
  } finally {
    await browser.close();
  }
}

function revision(measuredHash) {
  try {
    // The working tree can have a newer build than HEAD, or change mid-run.
    const opts = { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] };
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], opts).toString().trim();
    return hash(execFileSync('git', ['show', commit + ':' + SCRIPT], opts)) === measuredHash ? commit : null;
  } catch {
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: {
    runs: { type: 'string', default: '3' }, compare: { type: 'boolean' }, device: { type: 'boolean' }, help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('npm run benchmark -- [--runs N] [--compare] [--device]\n--device builds only the portable HTML page. --compare always includes v0.28.0.');
    process.exit(0);
  }
  const runs = Number(values.runs);
  if (!Number.isSafeInteger(runs) || runs < 1) throw new Error('Use --runs with a positive integer');
  const dir = join(root, 'out/benchmark');
  mkdirSync(dir, { recursive: true });
  const input = inputs(values.compare);
  writeFileSync(join(dir, 'device.html'), devicePage(input));
  console.log('Offline test page written to out/benchmark/device.html');
  if (values.device) process.exit(0);
  const data = await run(input, runs);
  const md = report(data);
  writeFileSync(join(dir, 'results.json'), JSON.stringify(data, null, 2) + '\n');
  writeFileSync(join(dir, 'report.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log(md);
}
