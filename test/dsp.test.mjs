// Small signals at boundaries the full-score goldens rarely exercise. Reference
// hashes come from the unmodified v0.28.0 engine, with the same inputs below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SR, panGains, rng, Biquad } from '../engine/dsp.mjs';
import { compress, compressGain, eq, formant, limit, limitGain, lufs, reverb } from '../engine/fx.mjs';
import { piano } from '../engine/piano.mjs';
import { sha256 } from './helpers.mjs';

test('piano partials keep their decay and order across damper and buffer boundaries', () => {
  const inst = piano({ release: 1 });
  const out = { L: new Float32Array(SR), R: new Float32Array(SR) };
  const ctx = { levelAt: () => 0.62, pan: panGains, damperAt: (t) => t + 257 / SR };
  // The first three dampers fall one frame before, on and after a 256-frame
  // boundary. The last two notes have no dampers and run into the end of the buffer.
  for (const [i, midi] of [21, 37, 60, 69, 83, 89, 90, 108].entries()) {
    inst.render({ t: i / 10, dur: (2046 + i) / SR, midi, vel: 0.77, art: '', ci: 0, cn: 1, seed: 24 + i }, out, ctx);
  }
  assert.equal(sha256(out.L, out.R), '45a5c550c7fda949e8676ca18fb12ca53a2615330b623ba7ee30229d377f6b7f');
});

test('filters preserve very quiet entrances after long rests, even inside a block', () => {
  const dry = new Float32Array(132000);
  dry[2030] = 0.31;
  dry[128083] = 1e-42;
  dry[130344] = -0.54;
  const spec = ['hp', 180, 0.7];
  const bq = new Biquad(...spec);
  const ref = Float32Array.from(dry, (x) => bq.tick(x));
  const track = dry.slice();
  eq(track, [spec]);
  assert.ok(track.every((v, i) => v === ref[i]));
  // Float64 buffers take the continuous filter path, including throughout rests.
  const voice = dry.slice(), full = Float64Array.from(dry);
  formant(voice, 'alto', 'u');
  formant(full, 'alto', 'u');
  assert.ok(voice.every((v, i) => v === Math.fround(full[i])));
  assert.ok(voice.slice(128083, 130344).some((x) => x !== 0));
});

test('early reflections, input diffusion and delay modulation retain their exact timing', () => {
  const L = new Float32Array(50001), R = new Float32Array(50001);
  L[3] = 1;
  R[200] = -0.5;
  for (const [opts, hash] of [
    [{ size: 0.37, predelay: 0, mod: 0 }, '9a7b0de6c977ded685424098687dd562e022b131ab7276f67bd787ebbec63a87'],
    [{ size: 1.23, predelay: 0.003, mod: 6 }, '5c063f184846113767868a4963b032c7ed495c399ebd5af5cc1facb678f30f0d'],
  ]) {
    const left = new Float32Array(L.length), right = new Float32Array(R.length);
    reverb(L, R, left, right, opts);
    assert.equal(sha256(left, right), hash);
    const a = L.slice(), b = R.slice();
    reverb(a, b, a, b, opts);
    assert.deepEqual(a, left.map((v, i) => v + L[i]));
    assert.deepEqual(b, right.map((v, i) => v + R[i]));
  }
});

test('stereo mastering matches shared stem curves on both sides of the true-peak window', () => {
  const noise = rng(5);
  const L = Float32Array.from({ length: 4097 }, (_, i) => i < 555 ? 0 : (noise() - 0.5) * 2.7);
  const R = Float32Array.from({ length: L.length }, (_, i) => i % 357 === 84 ? -1.5 : 0);
  const curve = (samples) => limitGain(L, R, { lookahead: samples / SR }).gain;
  assert.equal(sha256(curve(7), curve(8)), '2d28da7aff1c9d3bed91a710a1b1c473e912c78bfb89bc839e2b671e1c030060');
  assert.equal(sha256(curve(221), curve(64)), 'da372737a9e5374ae92124493483a176488fd8509c92f00c80f62afff612bfb7');
  for (const delay of [1, 7, 8, 64, 221, L.length + 1]) {
    const gain = curve(delay), a = L.slice(), b = R.slice();
    limit(a, b, { lookahead: delay / SR });
    const apply = (x) => x.map((v, i) => v * gain[Math.min(x.length - 1, i + delay)]); // in time: the gain is read ahead
    assert.deepEqual(a, apply(L));
    assert.deepEqual(b, apply(R));
  }
  const gain = compressGain(L, R), a = L.slice(), b = R.slice();
  compress(a, b);
  assert.deepEqual(a, L.map((x, i) => x * gain[i]));
  assert.deepEqual(b, R.map((x, i) => x * gain[i]));
  // A rounded 400 ms block can differ from four rounded hops.
  assert.equal(lufs(L, R, 4441), -1.6826589095763917);
  assert.equal(lufs(L, R, 48000), 0.30583126890865164);
});

test('reusing tracks across parts and buses gives the same mix and stems as separate jobs', async () => {
  const { renderSong, renderSongParallel, partJob } = await import('../engine/index.mjs');
  const song = {
    bpm: 160, meter: [4, 4], grid: 4, seed: 719, form: ['A'], tail: 0.3,
    stage: { seat: 'stalls' },
    instruments: { p: { type: 'piano' }, v: { type: 'strings', players: 2, drift: 1.5 } },
    parts: {
      high: { inst: 'v', double: 0.4, sends: { room: -10 } },
      keys: { inst: 'p', sends: { echo: -8, room: -12 } },
      low: { inst: 'v', double: 0.15, sends: { echo: -14 } },
    },
    buses: { room: { type: 'reverb', size: 0.75 }, echo: { type: 'delay', time: 0.09 } },
    sections: { A: { bars: 1, parts: { high: '| C5:2 .:2 |', keys: '| . E4 G4 . |', low: '| .:3 C3 |' } } },
  };
  const one = renderSong(song, { stems: true });
  const jobs = await renderSongParallel(song, { stems: true, run: partJob });
  assert.deepEqual(one.L, jobs.L);
  assert.deepEqual(one.R, jobs.R);
  assert.deepEqual(one.stems, jobs.stems);
  assert.ok(one.stems.low.L.subarray(0, SR).every((x) => x === 0));
});

test('a short game preview agrees with a full pass including seeded section players', async () => {
  const { arrange } = await import('../engine/score.mjs');
  const { mixParts } = await import('../engine/render.mjs');
  const { mixPartsParallel, partJob } = await import('../engine/parallel.mjs');
  const song = {
    bpm: 120, meter: [4, 4], grid: 4, seed: 393, form: ['A'],
    instruments: { p: { type: 'piano' }, s: { type: 'strings', players: 3 } },
    parts: { keys: { inst: 'p', sends: { hall: -8 } }, strings: { inst: 's', sends: { hall: -12 } } },
    buses: { hall: { type: 'reverb' } },
    sections: { A: { bars: 1, parts: { keys: '| C3:4 |', strings: '| A4:4 |' } } },
  };
  const arr = arrange(song), span = 4 * SR, take = SR / 2;
  const full = mixParts(song, arr, span);
  const parts = {};
  const jobs = await mixPartsParallel(song, arr, span, {
    take, run(job) {
      parts[job.pname ?? job.bus] = job.N ?? job.L.length;
      return partJob(job);
    },
  });
  assert.deepEqual(parts, { keys: take, strings: span, hall: take });
  const preview = mixParts(song, arr, span, { take });
  for (const channel of ['L', 'R']) {
    assert.deepEqual(preview[channel], full[channel].subarray(0, take));
    assert.deepEqual(jobs[channel], preview[channel]);
  }
});
