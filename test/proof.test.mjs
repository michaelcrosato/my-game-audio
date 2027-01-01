// The proofreader: single wrong notes, found by the voices that double each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange } from '../engine/score.mjs';
import { proofread, proofText } from '../tools/proof.mjs';

const TUNE = '| D5:4 F#5:4 A5:4 B5:4 | A5:4 G5:4 F#5:4 E5:4 | D5:8 C#5:8 | D5:16 |', LOW = '| D4:4 F#4:4 A4:4 B4:4 | A4:4 G4:4 F#4:4 E4:4 | D4:8 C#4:8 | D4:16 |', BASS = '| D3:8 D3:8 | A2:8 A2:8 | A2:16 | D3:16 |', INNER = '| F#4:8 F#4:8 | E4:8 C#4:8 | E4:16 | F#4:16 |';
const song = (parts, more = {}) => ({ title: 'Doubled', bpm: 100, meter: [4, 4], grid: 16, instruments: { v: { type: 'synth', wave: 'saw' } }, parts: Object.fromEntries(Object.keys(parts).map((k) => [k, { inst: 'v' }])), sections: { A: { bars: 4, parts, ...more } }, form: ['A'] });
const read = (parts) => proofread(arrange(song({ fl: TUNE, vn1: TUNE, cl: LOW, va: INNER, vc: BASS, ...parts })));

test('a voice that parts from the ones it doubles for one note is named, with the note it should have', () => {
  assert.deepEqual(read({}), []);
  const [f, ...rest] = read({ vn1: TUNE.replace('G5:4 F#5:4', 'G5:4 F5:4') }); // an F that lost its sharp, in bar 2
  assert.deepEqual(rest, []);
  assert.deepEqual([f.lane, f.bar, f.beat, f.note, f.by, f.sure], ['vn1', 2, 3, 'F5', 1, true]);
  assert.equal(proofText(f), 'vn1: bar 2, beat 3: F5, alone against fl F#5, cl F#4, who double it before and after: 1 semitone higher?');
  // an octave away is a doubling too (the C sharp that is wrong near the end has too few notes after it to tell)
  assert.deepEqual(read({ cl: LOW.replace('| A4:4', '| Bb4:4').replace('C#4:8', 'C4:8') }).map((x) => [x.lane, x.bar, x.note, x.by]), [['cl', 2, 'Bb4', -1]]);
});

test('where two voices part and nobody else has either note, which of them is right is a question', () => {
  const two = proofread(arrange(song({ fl: TUNE, vn1: TUNE.replace('F#5:4 E5:4', 'F5:4 E5:4'), vc: BASS })));
  assert.equal(two.length, 1);
  assert.equal(two[0].sure, false);
  assert.match(proofText(two[0]), /bar 2, beat 3: F#?5 against (fl|vn1) F#?5, which doubles it before and after: which is right\?$/);
});

test('ornaments, other lines and repeated notes are left alone', () => {
  // a turn that one of them plays, a line in thirds, a part that only holds the harmony
  assert.deepEqual(read({ vn1: TUNE.replace('| D5:8 C#5:8 |', '| D5:2 Eb5:2 D5:4 C#5:8 |') }), []);
  assert.deepEqual(read({ va: '| F#5:4 A5:4 C6:4 D6:4 | C6:4 B5:4 A5:4 G5:4 | F#5:8 E5:8 | F#5:16 |' }), []);
  assert.deepEqual(proofread(arrange(song({ a: '| D4:4 D4:4 D4:4 D4:4 | D4:4 Eb4:4 D4:4 D4:4 | D4:4 D4:4 D4:4 D4:4 | D4:16 |', b: '| D4:4 D4:4 D4:4 D4:4 | D4:4 D4:4 D4:4 D4:4 | D4:4 D4:4 D4:4 D4:4 | D4:16 |' }))), []);
});
