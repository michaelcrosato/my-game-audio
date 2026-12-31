// The concert hall (engine/hall.mjs): the transform is one, the convolution is what the definition says, and the hall
// decays as it is told to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fft, hallBus } from '../engine/hall.mjs';
import { SR, rng } from '../engine/dsp.mjs';

test('fft: the definition, at every size in use, and back again', () => {
  const r = rng(4);
  for (const n of [2, 4, 8, 32, 64, 128]) {
    const x = Array.from({ length: n }, () => [r() - 0.5, r() - 0.5]), re = Float64Array.from(x, (v) => v[0]), im = Float64Array.from(x, (v) => v[1]);
    fft(re, im);
    for (let k = 0; k < n; k += Math.max(1, n >> 4)) {
      let a = 0, b = 0;
      x.forEach(([p, q], i) => {
        const w = (-2 * Math.PI * i * k) / n;
        a += p * Math.cos(w) - q * Math.sin(w);
        b += p * Math.sin(w) + q * Math.cos(w);
      });
      assert.ok(Math.hypot(re[k] - a, im[k] - b) < 1e-9, `${n} points, bin ${k}`);
    }
    fft(im, re); // the inverse
    x.forEach(([p], i) => assert.ok(Math.abs(re[i] / n - p) < 1e-12));
  }
});

// the hall's answer to one click on the left
function answer(spec, seconds = 4) {
  const n = seconds * SR, inL = new Float32Array(n), inR = new Float32Array(n), L = new Float32Array(n), R = new Float32Array(n);
  inL[0] = 1;
  hallBus(inL, inR, L, R, spec);
  return { L, R };
}

test('the hall: silent before its predelay, as loud as its level says, and 60 dB down after rt60', () => {
  for (const rt60 of [1.2, 1.8, 2.6]) {
    const { L, R } = answer({ rt60, bass: 1, hf: 1, predelay: 0.02, level: 0, lowCut: 20, highCut: 20000 });
    assert.ok(L.subarray(0, 0.015 * SR).every((x) => Math.abs(x) < 1e-6), 'nothing returns at once');
    const energy = L.reduce((a, x) => a + x * x, 0) + R.reduce((a, x) => a + x * x, 0);
    assert.ok(Math.abs(10 * Math.log10(energy)) < 3.2, `${(10 * Math.log10(energy)).toFixed(1)} dB beside the click`);
    // the slope of the energy still to come, from 5 to 35 dB down
    const left = new Float64Array(L.length + 1);
    for (let i = L.length - 1; i >= 0; i--) left[i] = left[i + 1] + L[i] ** 2 + R[i] ** 2;
    const at = (dB) => left.findIndex((e) => 10 * Math.log10(e / left[0]) < -dB) / SR, t60 = 2 * (at(35) - at(5));
    assert.ok(Math.abs(t60 / rt60 - 1) < 0.12, `asked for ${rt60} s, got ${t60.toFixed(2)}`);
  }
});

test('the ears hear different halls, and the same hall every time', () => {
  const a = answer({ rt60: 1.8 }), b = answer({ rt60: 1.8 });
  assert.deepEqual(a.L, b.L);
  let same = 0, l = 0, r = 0;
  for (let i = 0; i < SR; i++) (same += a.L[i] * a.R[i]), (l += a.L[i] ** 2), (r += a.R[i] ** 2);
  assert.ok(Math.abs(same / Math.sqrt(l * r)) < 0.3, `correlation ${(same / Math.sqrt(l * r)).toFixed(2)}`);
});

test('a hall with no low cut, no high cut or no treble at all is a hall', () => {
  for (const odd of [{ lowCut: 0 }, { highCut: 0 }, { hf: 0 }, { bass: 0 }, { rt60: 0 }, { predelay: -1 }, { size: 0 }]) {
    const { L, R } = answer({ rt60: 1, ...odd }), energy = L.reduce((a, x) => a + x * x, 0) + R.reduce((a, x) => a + x * x, 0);
    assert.ok(Number.isFinite(energy) && energy > 0.1, `${JSON.stringify(odd)}: ${energy}`);
  }
  const low = (x) => { let y = 0, e = 0; for (const v of x) e += (y += (v - y) * 0.005) ** 2; return e; };
  assert.ok(low(answer({ rt60: 1, lowCut: 0 }).L) > 2 * low(answer({ rt60: 1, lowCut: 200 }).L), 'and without the cut the lows come through');
});
