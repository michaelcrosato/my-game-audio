// Songs saved before 0.31.0 named their strings, brass and woodwinds by types that are gone (engine/older.mjs). They
// play on today's instruments, at the balance they were written for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSong, renderStream, PRESETS, build } from '../engine/index.mjs';
import { songOf } from '../engine/orchestra.mjs';
import { renewedSpec } from '../engine/older.mjs';

// as an importer of 0.30.1 wrote it: the preset's own spec, gain and EQ embedded; and a hand-written part, 4 dB up
const old = () => ({
  bpm: 100, meter: [4, 4], grid: 16, form: ['A'], tail: 1, seed: 3,
  instruments: {
    violins: { type: 'strings', players: 6, detune: 5, vib: [5.8, 0.16, 0.25], attack: 0.11, release: 0.35, noise: 0.05, bright: [6, 32], rangeName: 'violins' },
    horn: { type: 'brass', players: 1, bright: [1.2, 11], rangeName: 'horn' }, mine: { type: 'wind', source: 'square', players: 2, attack: 0.02 }, pno: { type: 'piano' },
  },
  parts: {
    vn: { inst: 'violins', gain: -3.2, pan: -0.5, sends: { hall: -12 }, fx: [['eq', [['hp', 180, 0.7]]], ['dynlp', 3500, 14000], ['eq', [['hs', 5500, 0.7, -12]]]] },
    hn: { inst: 'horn', gain: -0.4, fx: [['eq', [['hp', 90, 0.7]]], ['chorus', { mix: 0.2 }]] }, cl: { inst: 'mine', gain: -14.2 }, p: { inst: 'pno', gain: 2 },
  },
  buses: { hall: { type: 'reverb', rt60: 2 } },
  sections: { A: { bars: 1, parts: { vn: '| A4:16 |', hn: '| F3:16 |', cl: '| C5:16 |', p: '| C4:16 |' } } },
});

test('an old song gets today\'s spec, gain and no stand-in EQ; its own touches stay', () => {
  const song = old(), now = songOf(song), P = PRESETS.instruments;
  assert.deepEqual(now.instruments.violins, { ...P.violins.spec, rangeName: 'violins' });
  assert.equal(now.parts.vn.gain, P.violins.gain, 'at the preset\'s gain then, at its gain now');
  assert.equal(now.parts.vn.fx, undefined);
  assert.equal(now.parts.hn.gain, +(P.horn.gain + 4).toFixed(1), '4 dB over the preset then and now');
  assert.deepEqual(now.parts.hn.fx, [['chorus', { mix: 0.2 }]]);
  assert.deepEqual([now.instruments.mine.spectrum, now.instruments.mine.players, now.instruments.mine.attack], ['clarinet', 2, 0.02], 'a hand-written spec keeps its own settings');
  assert.deepEqual([now.parts.p, now.instruments.pno], [song.parts.p, song.instruments.pno], 'a piano is left alone');
  assert.equal(song.parts.vn.gain, -3.2, 'the song itself is not touched');
  assert.equal(songOf(song), now, 'the same song gives the same result');
  song.parts.vn.gain = -6.2;
  assert.equal(songOf(song).parts.vn.gain, +(P.violins.gain - 3).toFixed(1), 'unless it was edited');
});

test('it renders, whole and streamed, and so does an instrument built straight from an old spec', () => {
  const r = renderSong(old());
  assert.ok(Math.abs(r.stats.lufs + 16) < 0.6);
  let n = 0;
  renderStream(old(), { normDb: r.stats.normDb, onChunk: (c) => (n += c.L.length) });
  assert.ok(n >= r.L.length);
  assert.ok(build({ type: 'strings', players: 3 }).render);
  assert.deepEqual(renewedSpec({ type: 'pluck' }), { type: 'pluck' });
});

test('a hand-written brass section keeps its players, and a choir that sang through a formant effect its vowel and level', () => {
  const song = {
    ...old(), instruments: { horns: { type: 'brass', players: 3, detune: 4, attack: 0.07, bright: [1.2, 11], rangeName: 'horn' }, choir: { type: 'choir', players: 6, tilt: 5, attack: 0.35, rangeName: 'alto' } },
    parts: { hn: { inst: 'horns', gain: -3 }, oo: { inst: 'choir', gain: 4, fx: [['formant', 'alto', 'u'], ['eq', [['hp', 150, 0.7]]]] }, ah: { inst: 'choir', gain: 2, fx: [['formant', 'tenor', 'a'], ['chorus', { mix: 0.2 }]] } },
    sections: { A: { bars: 1, parts: { hn: '| F3:16 |', oo: '| [D4 F4 A4]:16 |', ah: '| D3:16 |' } } },
  };
  const now = songOf(song);
  assert.deepEqual([now.instruments.horns.players, now.instruments.horns.detune, now.instruments.horns.attack], [3, 4, 0.07]);
  const sung = (p) => { const { voice, vowel, players } = now.instruments[now.parts[p].inst]; return [voice, vowel, players, now.parts[p].fx]; };
  assert.deepEqual([sung('oo'), sung('ah')], [['alto', 'u', 6, undefined], ['tenor', 'a', 6, [['chorus', { mix: 0.2 }]]]]);
  // the same choir in 0.30.1 came out at -10.1 LUFS on this chord, at no gain (measured there)
  assert.ok(Math.abs(now.parts.oo.gain - 4) <= 2 && now.parts.ah.gain < now.parts.oo.gain - 5, `${now.parts.oo.gain} and ${now.parts.ah.gain} dB`);
});
