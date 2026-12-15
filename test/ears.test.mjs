// The JavaScript ears (engine/ears.mjs): known signals give known numbers; a render gives what tools/ears.py says
// (where Python, numpy, scipy and pyloudnorm are installed: MGA_PYTHON=1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SR } from '../engine/dsp.mjs';
import { ears, checkAudio } from '../engine/ears.mjs';
import { renderSong, wav } from '../engine/render.mjs';
import { readWav, cueAudio } from '../tools/ears.mjs';
import { renderCue } from '../engine/loop.mjs';
import { loadSong, excerpt } from './helpers.mjs';

const tone = (secs, f) => {
  const L = new Float32Array(Math.round(secs * SR));
  for (const [hz, a, t0 = 0, t1 = secs] of f) for (let i = Math.round(t0 * SR); i < Math.round(t1 * SR); i++) L[i] += a * Math.sin(2 * Math.PI * hz * (i / SR) + 0.3);
  return L;
};

test('a 1 kHz tone at -20 dBFS: -20 LUFS, -20 dBTP, all of it in the mids, no clicks', () => {
  const x = tone(4, [[1000, 0.1]]);
  const m = ears(x, x);
  assert.ok(Math.abs(m.integrated_lufs + 20) < 0.3, `${m.integrated_lufs} LUFS`);
  assert.ok(Math.abs(m.true_peak_dbtp + 20) < 0.1, `${m.true_peak_dbtp} dBTP`);
  assert.ok(m.balance_pct.mid > 99);
  assert.equal(m.clicks, 0);
  assert.equal(m.stereo_corr, 1);
});

test('true peak between samples: a tone at a quarter of the sample rate, peaks falling between samples', () => {
  const n = SR, L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = 0.5 * Math.sin(2 * Math.PI * 11025 * (i / SR) + Math.PI / 4);
  const m = ears(L, L);
  assert.ok(m.sample_peak_dbfs < -8.9, `sample peak ${m.sample_peak_dbfs}`); // samples at 0.354: -9.0 dBFS
  assert.ok(Math.abs(m.true_peak_dbtp + 6.02) < 0.3, `true peak ${m.true_peak_dbtp} (the wave's 0.5: -6.0)`);
});

test('key: I IV V I in C major and in A minor; tempo: a pulse at 120 BPM; a lone spike is a click', () => {
  const chords = (roots) => tone(8, roots.flatMap(([ns, t0]) => ns.map((m) => [440 * 2 ** ((m - 69) / 12), 0.08, t0, t0 + 2])));
  const C = chords([[[48, 60, 64, 67], 0], [[53, 60, 65, 69], 2], [[55, 59, 62, 67], 4], [[48, 60, 64, 67], 6]]);
  assert.equal(ears(C, C).key_est, 'C major');
  const Am = chords([[[45, 57, 60, 64], 0], [[50, 57, 62, 65], 2], [[52, 56, 59, 64], 4], [[45, 57, 60, 64], 6]]);
  assert.equal(ears(Am, Am).key_est, 'A minor');
  const P = new Float32Array(8 * SR);
  for (let b = 0; b < 16; b++) for (let i = 0; i < 2000; i++) P[Math.round(b * 0.5 * SR) + i] += 0.5 * Math.exp(-i / 300) * Math.sin(i * 0.3);
  assert.ok(Math.abs(ears(P, P).tempo_bpm_est - 120) < 3, `${ears(P, P).tempo_bpm_est} BPM`);
  const S = new Float32Array(SR);
  S[SR / 2] = 0.5;
  const m = ears(S, S);
  assert.ok(m.clicks >= 1, 'the jump in and the jump out (tools/ears.py counts both too)');
  assert.equal(checkAudio(m).pass, false);
});

test('a strike that opens an entry swelling in is not a click; the strike alone is', () => {
  // a quiet bed, a one-sample strike, then a chord swelling in over 20 ms: little sound in the strike's first 10 ms,
  // more in the 40 after. The library's one FAIL was this: Aida's tutti under a triangle, at 7:46
  const at = SR / 2, entry = new Float32Array(SR), alone = new Float32Array(SR);
  for (let i = 0; i < SR; i++) {
    const bed = i < at ? 0.004 * Math.sin((2 * Math.PI * 200 * i) / SR) : 0;
    let chord = 0;
    if (i > at) {
      const t = (i - at) / SR;
      for (const hz of [262, 330, 392]) chord += 0.03 * Math.min(1, t / 0.02) * Math.sin(2 * Math.PI * hz * t);
    }
    entry[i] = bed + chord;
    alone[i] = bed;
  }
  entry[at] = alone[at] = -0.06;
  assert.equal(ears(entry, entry).clicks, 0);
  assert.ok(ears(alone, alone).clicks >= 1);
});

test('a drum hit that rings for a millisecond in silence is not a click; a one-sample spike is', () => {
  // a rim click in a quiet count-in: a burst at 8 kHz, its neighbouring samples swinging by more than the threshold,
  // dying away in a few ms. A game's cue written with presets and a room failed on six of these (0.24.1)
  const hit = new Float32Array(SR), spike = new Float32Array(SR);
  for (let i = 0; i < 400; i++) hit[SR / 2 + i] = 0.06 * Math.exp(-i / (0.002 * SR)) * Math.sin((2 * Math.PI * 8000 * i) / SR + 0.7);
  assert.ok(hit.some((x, i) => i && Math.abs(x - hit[i - 1]) > 0.05), 'the burst jumps past the threshold');
  assert.equal(ears(hit, hit).clicks, 0);
  spike[SR / 2] = 0.06;
  assert.ok(ears(spike, spike).clicks >= 1);
});

test('a quiet chip hi-hat in silence is not a click; a one-sample spike is', () => {
  // the chip noise channel's hi-hat, quiet: a jump in its first millisecond can be four times its level, and its noise
  // keeps jumping as far after it. A game's cue (52in1, built 2026-11-20) failed on three of these (0.27.0); between
  // 0.37 and 0.6 of this level the rule before 0.27.1 counted one here
  const r = renderSong({
    bpm: 120, meter: [4, 4], grid: 16, seed: 1, tail: 0.5, master: { lufs: false },
    instruments: { n: { type: 'chip', ch: 'noise', kit: { h: { period: 1, vol: [5, 3, 1] } } } },
    parts: { p: { inst: 'n' } }, sections: { a: { bars: 1, parts: { p: '| . . . . h . . . . . . . . . . . |' } } }, form: ['a'],
  });
  const hat = Float32Array.from(r.L, (x) => x * 0.45);
  assert.ok(hat.some((x, i) => i && Math.abs(x - hat[i - 1]) > 0.05), 'the hat jumps past the threshold');
  assert.equal(ears(hat, hat).clicks, 0);
  const spike = new Float32Array(SR);
  spike[SR / 2] = 0.057;
  assert.ok(ears(spike, spike).clicks >= 1);
});

test('the chiptune cue, heard through both seams, passes the ears', async () => {
  const song = await loadSong('chiptune');
  const c = renderCue(song);
  const a = cueAudio(c);
  assert.equal(a.L.length, Math.round(c.intro * c.sr) + Math.round(c.headLoopAt * c.sr) + 2 * c.loop[c.layers[0]].L.length);
  const m = ears(a.L, a.R);
  const v = checkAudio(m);
  assert.ok(v.pass, v.problems.join('; '));
});

test('the JavaScript ears agree with tools/ears.py', { skip: process.env.MGA_PYTHON ? false : 'set MGA_PYTHON=1 (needs numpy, scipy, pyloudnorm, matplotlib)' }, async () => {
  const r = renderSong(excerpt(await loadSong('electronic')));
  const dir = mkdtempSync(join(tmpdir(), 'ears-'));
  const f = join(dir, 'x.wav');
  writeFileSync(f, wav(r.L, r.R));
  const py = JSON.parse(execFileSync('python3', ['tools/ears.py', f], { encoding: 'utf8' }));
  const { L, R } = readWav(new Uint8Array(wav(r.L, r.R)));
  const js = ears(L, R);
  assert.ok(Math.abs(js.integrated_lufs - py.integrated_lufs) < 0.2, `${js.integrated_lufs} against ${py.integrated_lufs} LUFS`);
  assert.ok(Math.abs(js.true_peak_dbtp - py.true_peak_dbtp) < 0.4, `${js.true_peak_dbtp} against ${py.true_peak_dbtp} dBTP`);
  for (const k of Object.keys(py.balance_pct)) assert.ok(Math.abs(js.balance_pct[k] - py.balance_pct[k]) <= 1, `${k}: ${js.balance_pct[k]} against ${py.balance_pct[k]}`);
  assert.equal(js.key_est, py.key_est);
  assert.ok(Math.abs(js.tempo_bpm_est - py.tempo_bpm_est) < 2);
  assert.equal(js.clicks, py.clicks);

  // Suffix replacement used to overwrite an upper-case .WAV with the JSON report.
  const short = join(dir, 'silent.WAV'), silent = new Float32Array(2400);
  const bytes = wav(silent, silent, 48000);
  writeFileSync(short, bytes);
  execFileSync('python3', ['tools/ears.py', short]);
  assert.ok(readFileSync(short).equals(bytes));
  assert.equal(JSON.parse(readFileSync(join(dir, 'silent.ears.json'))).tempo_bpm_est, null);
});

test('a bad sample in the tail fails even when the loudness blocks are clean', () => {
  const x = tone(2, [[1000, 0.1585]]);
  x[x.length - 1] = NaN;
  const v = checkAudio(ears(x));
  assert.equal(v.pass, false);
  assert.match(v.problems.join(' '), /non-finite/);
  assert.equal(checkAudio({ integrated_lufs: -16, clicks: 0, true_peak_dbtp: NaN }).pass, false);
  assert.throws(() => ears(x, x.subarray(1)), /length/);
  assert.throws(() => ears(x, x, { sr: 0 }), /rate/);
});

test('short sounds have a measured level and silence has no estimated key or tempo', () => {
  const quiet = ears(new Float32Array(SR));
  assert.equal(quiet.tempo_bpm_est, null);
  assert.equal(quiet.key_est, null);
  assert.equal(checkAudio(quiet).pass, false);
  const m = ears(tone(0.12, [[1000, 0.1585]]));
  assert.ok(Math.abs(m.integrated_lufs + 16) < 0.2);
  assert.ok(m.balance_pct.mid > 99);
  assert.equal(m.tempo_bpm_est, null);
});

test('WAV decoding handles odd chunks, padded 24-bit mono, extended float and malformed input', () => {
  const chunk = (id, bytes) => {
    const b = Buffer.alloc(8 + bytes.length + bytes.length % 2);
    b.write(id); b.writeUInt32LE(bytes.length, 4); b.set(bytes, 8);
    return b;
  };
  const file = (format, bits, samples) => {
    const fmt = Buffer.alloc(format === 65534 ? 40 : 16);
    fmt.writeUInt16LE(format); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(48000, 4);
    fmt.writeUInt16LE(bits / 8, 12); fmt.writeUInt16LE(bits, 14);
    if (format === 65534) fmt.writeUInt32LE(3, 24);
    return chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), chunk('JUNK', [0]), chunk('fmt ', fmt), chunk('data', samples)]));
  };
  const pcm = file(1, 24, [0, 0, 64, 0, 0, 192, 0, 0, 128]);
  const a = readWav(pcm);
  assert.deepEqual([...a.L], [0.5, -0.5, -1]);
  assert.deepEqual(a.R, a.L);
  assert.equal(a.sr, 48000);
  const f = Buffer.alloc(8);
  f.writeFloatLE(-0.25); f.writeFloatLE(0.75, 4);
  assert.deepEqual([...readWav(file(65534, 32, f)).L], [-0.25, 0.75]);
  assert.throws(() => readWav(pcm.subarray(0, -2)), /truncated/);
  assert.throws(() => readWav(file(6, 8, [0])), /unsupported/);
  assert.throws(() => readWav(file(1, 16, [])), /empty/);
});

test('K-weighting matches the Python reference across the shelf and at different WAV rates', async () => {
  const { lufs } = await import('../engine/fx.mjs');
  for (const sr of [44100, 48000]) {
    // pyloudnorm.Meter(sr), 1 s, amplitude 0.1585, sine in both channels.
    for (const [freq, wanted] of [[100, -17.866], [1000, -16.035], [1500, -14.696], [4000, -12.764]]) {
      const x = Float32Array.from({ length: sr }, (_, i) => 0.1585 * Math.sin(2 * Math.PI * freq * i / sr));
      assert.ok(Math.abs(lufs(x, x, sr) - wanted) < 0.02, `${freq} Hz at ${sr}`);
    }
  }
});
