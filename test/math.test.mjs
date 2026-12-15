// The native operations are independent accuracy references. Golden tests in Node and
// Chromium also check that a complete signal comes out bit-for-bit identical.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exp, naturalLog, sin, cos, fillSin, tanh, log10 } from '../engine/math.mjs';
import { pow, rng, db, mtof } from '../engine/dsp.mjs';

test('oscillators retain their quadrant and phase over long notes', () => {
  const rand = rng(108);
  let error = 0;
  for (let i = 0; i < 20000; i++) {
    const x = i % 2 ? (rand() - 0.5) * 1.8e6 : (i - 10000) * Math.PI / 4;
    error = Math.max(error, Math.abs(sin(x) - Math.sin(x)), Math.abs(cos(x) - Math.cos(x)));
  }
  assert.ok(error < 1e-14, String(error));
});

test('blocked vibrato is sample-exact through quadrant crossings and across blocks', () => {
  const buf = new Float64Array(128);
  for (const start of [0, Math.PI / 4 - 0.01, -Math.PI / 4, 824513.654]) {
    for (const rate of [0, 0.0007, -0.001, 0.15]) {
      let phase = start;
      for (let block = 0; block < 4; block++) {
        const next = fillSin(buf, phase, rate);
        for (const sample of buf) {
          phase += rate;
          assert.equal(sample, sin(phase));
        }
        assert.equal(next, phase);
      }
    }
  }
});

test('the level, envelope and drive math stays accurate across the audio range', () => {
  let error = 0;
  for (let i = -10000; i <= 10000; i++) {
    const x = i / 200, f = Math.exp(x), g = 2 ** (x / 12);
    error = Math.max(error, Math.abs(exp(x) / f - 1), Math.abs(naturalLog(f) - x),
      Math.abs(log10(f) - Math.log10(f)), Math.abs(tanh(x) - Math.tanh(x)), Math.abs(pow(2, x / 12) / g - 1));
  }
  assert.ok(error < 2e-14, String(error));
  assert.equal(db(-Infinity), 0);
  assert.equal(mtof(69), 440);
  assert.equal(mtof(81), 880);
  assert.equal(pow(0, 0), 1);
  assert.equal(pow(0, 0.2), 0);
});
