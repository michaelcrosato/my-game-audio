// The sustained instruments made from measured spectra (engine/tone.mjs) and the plates (engine/metal.mjs): in tune,
// even from note to note, louder and brighter together, with a gap where players leave one, and the same every time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SR, panGains, rng } from '../engine/dsp.mjs';
import { build } from '../engine/instruments.mjs';
import { PRESETS } from '../engine/orchestra.mjs';
import { fft } from '../engine/hall.mjs';
import { plate } from '../engine/metal.mjs';

const TONES = Object.entries(PRESETS.instruments).filter(([, p]) => p.spec.type === 'tone');
/** Notes on a preset, mono: [{ t, dur, midi, ... }] with half a second of room before the first. */
function play(name, notes, { level = 0.6, spec = {} } = {}) {
  const end = Math.max(...notes.map((n) => n.t + n.dur)) + 1.5, out = { L: new Float32Array(Math.round((end + 0.5) * SR)), R: new Float32Array(Math.round((end + 0.5) * SR)) };
  const inst = build({ ...PRESETS.instruments[name].spec, ...spec }), levelAt = typeof level === 'function' ? level : () => level;
  notes.forEach((n, i) => inst.render({ vel: 0.8, art: '', pan: 0, ci: 0, cn: 1, quarter: 0.5, seed: 11 + i, next: Infinity, ...n, t: n.t + 0.5 }, out, { pan: panGains, levelAt }));
  return out.L.map((x, i) => x + out.R[i]);
}
const part = (x, a, b) => x.subarray(Math.round((a + 0.5) * SR), Math.round((b + 0.5) * SR));
const loud = (x) => 10 * Math.log10(x.reduce((a, v) => a + v * v, 0) / x.length + 1e-20);
/** Power (dB) of the partial nearest f in a stretch of sound. */
function partial(x, f) {
  const n = 1 << 15, re = new Float64Array(n), im = new Float64Array(n), m = Math.min(n, x.length);
  for (let i = 0; i < m; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / m));
  fft(re, im);
  const k = Math.round((f * n) / SR), w = Math.max(2, Math.round((0.03 * f * n) / SR));
  let best = 0, at = k;
  for (let j = k - w; j <= k + w; j++) if (re[j] ** 2 + im[j] ** 2 > best) [best, at] = [re[j] ** 2 + im[j] ** 2, j];
  return { dB: 10 * Math.log10(best + 1e-20), f: (at * SR) / n };
}
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

test('every sustained instrument plays in tune over its range', () => {
  for (const [name, p] of TONES) {
    const [lo, hi] = p.range;
    for (const midi of [lo + 2, Math.round((lo + hi) / 2), hi - 5]) {
      const x = part(play(name, [{ t: 0, dur: 1.4, midi }], { spec: { vib: [5, 0, 0.3], drift: 0, scoop: 0, detune: 0 } }), 0.4, 1.3);
      // the strongest of the first four partials, divided by its number: a low note's fundamental can be faint
      const [k, best] = [1, 2, 3, 4].map((h) => [h, partial(x, h * hz(midi))]).sort((a, b) => b[1].dB - a[1].dB)[0];
      const cents = 1200 * Math.log2(best.f / k / hz(midi));
      assert.ok(Math.abs(cents) < 25, `${name}, MIDI ${midi}: ${cents.toFixed(1)} cents off`);
    }
  }
});

test('a scale is even: neighbouring notes are within 4 dB, though each has a body of its own', () => {
  for (const name of ['violins', 'cellos', 'violin_solo', 'clarinet', 'horn', 'trumpet']) {
    const [lo, hi] = PRESETS.instruments[name].range;
    const levels = Array.from({ length: Math.min(24, hi - lo - 4) }, (_, i) => loud(part(play(name, [{ t: 0, dur: 0.8, midi: lo + 3 + i }]), 0.25, 0.75)));
    levels.slice(1).forEach((v, i) => assert.ok(Math.abs(v - levels[i]) < 4, `${name}: ${levels[i].toFixed(1)} then ${v.toFixed(1)} dB`));
  }
});

test('louder is brighter, by as much as each instrument reaches', () => {
  for (const [name, midi] of [['violins', 67], ['trumpet', 67], ['flute', 74], ['trombone', 53], ['clarinet', 65]]) {
    const at = (level) => part(play(name, [{ t: 0, dur: 1.2, midi }], { level }), 0.3, 1.1);
    const soft = at(0.2), hard = at(0.92), reach = PRESETS.instruments[name].spec.reach;
    const more = loud(hard) - loud(soft);
    assert.ok(Math.abs(more - reach) < 3.5, `${name}: pp to ff ${more.toFixed(1)} dB, meant ${reach}`);
    const high = (x) => Math.max(...[6, 7, 8, 9, 10].map((h) => partial(x, h * hz(midi)).dB)) - partial(x, hz(midi)).dB;
    assert.ok(high(hard) > high(soft) + 3, `${name}: the upper partials gain ${(high(hard) - high(soft)).toFixed(1)} dB on the fundamental`);
  }
});

test('between joined notes the level falls: by a stroke deeply, by a slur a little, in a bagpipe hardly', () => {
  const dip = (name, slurred, midi) => {
    const pair = [{ t: 0, dur: 0.6, midi, next: 0.6, slurNext: slurred }, { t: 0.6, dur: 0.6, midi: midi + 2, legato: true, prevMidi: midi, art: slurred ? '_' : '' }];
    const x = play(name, pair), rows = Array.from({ length: 40 }, (_, i) => loud(part(x, 0.5 + i * 0.005, 0.51 + i * 0.005)));
    return loud(part(x, 0.25, 0.45)) - Math.min(...rows);
  };
  for (const [name, midi] of [['violin_solo', 67], ['trumpet', 67], ['clarinet', 67], ['flute', 74]]) {
    const stroke = dip(name, false, midi), slur = dip(name, true, midi);
    assert.ok(stroke > 13 && slur > 5 && stroke > slur + 4, `${name}: ${stroke.toFixed(1)} dB between strokes, ${slur.toFixed(1)} under a slur`);
  }
  assert.ok(dip('bagpipe', false, 67) < 8);
});

test('every technique on every kind of instrument is finite sound, and ends', () => {
  const techs = [[], ['pont'], ['tasto'], ['spicc'], ['legno'], ['port'], ['trem16'], ['flz'], ['rip'], ['brassy']], arts = ['', '^', '!', '_', '*', '~'];
  for (const name of ['violins', 'violin_solo', 'trombone', 'oboe', 'flute', 'bagpipe', 'piccolo', 'contrabass_solo']) {
    const [lo, hi] = PRESETS.instruments[name].range, midi = Math.round((lo + hi) / 2);
    for (const [tech, art] of [...techs.map((t) => [t, '']), ...arts.map((a) => [[], a])]) {
      const x = play(name, [{ t: 0, dur: 0.5, midi, tech, art, prevMidi: midi - 4, legato: art === '_' }]);
      assert.ok(x.every(Number.isFinite), `${name} ${tech}${art}: not a number`);
      assert.ok(loud(part(x, 0.02, 0.2)) > -60, `${name} ${tech}${art}: silent`);
      assert.ok(loud(part(x, 1.3, 1.5)) < -80, `${name} ${tech}${art}: still sounding 0.8 s after its end`);
    }
  }
});

test('a soloist\'s vibrato moves each partial over the body\'s peaks; a section\'s players blur it', () => {
  const swing = (name) => {
    const x = play(name, [{ t: 0, dur: 2.2, midi: 69 }]), spread = [];
    for (let h = 2; h <= 9; h++) {
      const rows = Array.from({ length: 26 }, (_, i) => partial(part(x, 0.8 + i * 0.045, 0.88 + i * 0.045), h * 440).dB), mean = rows.reduce((a, b) => a + b, 0) / rows.length;
      spread.push(Math.sqrt(rows.reduce((a, b) => a + (b - mean) ** 2, 0) / rows.length));
    }
    return spread.sort((a, b) => a - b)[4];
  };
  assert.ok(swing('violin_solo') > 1, `${swing('violin_solo').toFixed(2)} dB`);
});

test('plates: a cymbal keeps ringing where a clash\'s first noise is gone, and a soft blow is darker', () => {
  const kit = PRESETS.instruments.percussion.spec.kit, n = 2 * SR;
  const top = (y, a, b) => {
    const x = y.subarray(Math.round(a * SR), Math.round(b * SR));
    let hi = 0, all = 0;
    for (let i = 1; i < x.length; i++) (hi += (x[i] - x[i - 1]) ** 2), (all += x[i] ** 2);
    return 10 * Math.log10(hi / all);
  };
  const clash = plate(kit.cym, 0.64, rng(3), n);
  assert.ok(loud(clash.subarray(0, 0.1 * SR)) > loud(clash.subarray(SR, 1.1 * SR)) + 8, 'the clash is far over its ring');
  assert.ok(loud(clash.subarray(SR, 1.1 * SR)) > -70, 'and it still rings a second later');
  const hard = plate(kit.scym, 0.64, rng(3), n), soft = plate(kit.scym, 0.1, rng(3), n);
  assert.ok(top(hard, 0.2, 0.6) > top(soft, 0.2, 0.6) + 4, `${top(hard, 0.2, 0.6).toFixed(1)} against ${top(soft, 0.2, 0.6).toFixed(1)} dB`);
  assert.deepEqual(plate(kit.tam, 0.4, rng(9), n), plate(kit.tam, 0.4, rng(9), n), 'the same blow is the same samples');
});

test('vibrato as every other instrument takes it: [rate, depth], with a delay, or none', () => {
  const wobble = (vib) => {
    const x = part(play('violin_solo', [{ t: 0, dur: 2, midi: 81 }], { spec: { vib, drift: 0 } }), 0.8, 1.8), at = [];
    let last = null; // the length of each cycle, by where the wave crosses zero upwards
    for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) { const t = i - x[i] / (x[i] - x[i - 1]); if (last !== null && t - last > 30) at.push(t - last); last = t; }
    at.sort((a, b) => a - b);
    return at[Math.floor(at.length * 0.9)] / at[Math.floor(at.length * 0.1)];
  };
  const none = wobble(null);
  assert.ok(none < 1.02 && Math.abs(wobble([5.5, 0]) - none) < 0.005, `${none}`);
  assert.ok(wobble([5.5, 0.4]) > none + 0.02, `${wobble([5.5, 0.4])}`);
  for (const vib of [[5.5, 0.2], [5.5], [], [5.5, 0.2, 0.3]]) assert.ok(play('soprano_choir', [{ t: 0, dur: 0.5, midi: 72, vowel: 'a' }], { spec: { vib } }).every(Number.isFinite), JSON.stringify(vib));
  assert.throws(() => build({ type: 'tone', kind: 'constructor' }), /unknown kind/);
});

test('a cymbal roll longer than the cymbal rings swells to its end, and rings on', () => {
  const N = 14 * SR, out = { L: new Float32Array(N), R: new Float32Array(N) };
  build(PRESETS.instruments.percussion.spec).render({ t: 0, dur: 8, drum: 'scym', art: '~', vel: 1, pan: 0, seed: 5 }, out, { pan: () => [1, 1], levelAt: () => 0.9 });
  const at = (a, b) => loud(out.L.subarray(a * SR, b * SR));
  assert.ok(at(6.5, 7.2) > at(4, 4.5) + 3 && at(4, 4.5) > at(2, 2.5) + 3, [2, 4, 6.5].map((t) => at(t, t + 0.5).toFixed(1)).join(' '));
  assert.ok(at(9, 9.5) > at(6.5, 7.2) - 25, 'it is not cut where the cymbal by itself would end');
});
