// Words: how English is spelled into sounds (engine/spelling.mjs), and the vocal tract that says them (engine/speech.mjs).
// How well people follow it was measured with a speech recogniser, outside the tests (docs/HANDOFF.md); here is what must hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, soundsOf } from '../engine/spelling.mjs';
import { utter, PHONES, SPEAKERS } from '../engine/speech.mjs';
import { speak, VOICES, EMOTIONS } from '../engine/voice.mjs';
import { SR } from '../engine/dsp.mjs';

const said = (line, names) => wordsOf(line, names).map((w) => w.word).join(' ');
const phones = (word) => soundsOf(word).join(' ');

test('a line of dialogue as words: numbers, ordinals, times, percent, letters, titles', () => {
  assert.equal(said('Lap 3 of 12!'), 'lap three of twelve');
  assert.equal(said('You came 2nd, 21st and 30th.'), 'you came second twenty first and thirtieth');
  assert.equal(said('1,250 coins, 40% off, x2'), 'one thousand two hundred fifty coins forty percent off times two');
  assert.equal(said('Dr. Vale vs. Mr Reed'), 'doctor vale versus mister reed');
  // HP is spelled out, and a word in capitals is still a word
  assert.deepEqual(wordsOf('HP LOW')[0].phones.map(([n]) => n), ['EY', 'CH', 'P', 'IY']);
  assert.equal(wordsOf('HP LOW')[1].word, 'low');
  assert.deepEqual(wordsOf('... !?'), []);
});

test('each word knows its letters, its stress and what ends it', () => {
  const line = "Final lap — don't stop, Renée! Ready?", w = wordsOf(line);
  for (const x of w) assert.equal(line.slice(x.from, x.to), x.text);
  assert.deepEqual(w.map((x) => x.end), ['', '', '', ',', '!', '?']);
  for (const x of w) assert.ok(x.phones.some(([, s]) => s === 1) || x.small, `${x.text} has a stress`);
  // small words lean on the next; a phrase of nothing else leans on its last
  assert.ok(wordsOf('Get to the car.').filter((x) => x.small).map((x) => x.word).join(' ') === 'to the');
  assert.equal(wordsOf('Come with us. You and me?').at(-1).small, false);
  // "the" before a vowel
  assert.deepEqual(wordsOf('the enemy')[0].phones, [['DH', null], ['IY', 0]]);
});

test('spelling: common words from the list, any other by rule, endings added, names as told', () => {
  assert.equal(phones('sword'), 'S AO1 R D');
  assert.equal(phones('castle').replace(/A[XH]0/, 'AX0'), 'K AE1 S AX0 L');
  assert.equal(phones('swords'), 'S AO1 R D Z');
  assert.equal(phones('captured').split(' ').at(-1), 'D');
  // a word nobody has seen: every letter gets a sound the tract knows
  for (const word of ['zorblax', 'quenth', 'mirrowick', 'tharsis', 'glimdrop', 'vexxed']) {
    const w = wordsOf(word);
    assert.ok(w[0].phones.length >= 4 && w[0].phones.every(([n]) => PHONES[n]), `${word}: ${JSON.stringify(w[0].phones)}`);
  }
  assert.deepEqual(wordsOf('Zhan wins', { Zhan: 'ZH AA1 N' })[0].phones, [['ZH', null], ['AA', 1], ['N', null]]);
  assert.deepEqual(wordsOf('{ZH AA1 N} wins')[0].phones, [['ZH', null], ['AA', 1], ['N', null]]);
  assert.throws(() => wordsOf('Zhan', { Zhan: 'zh a n' }), /not a sound/);
});

test('every sound can be said, alone and in a row, by every speaker', () => {
  const all = Object.keys(PHONES).filter((n) => n !== 'SIL'), vowels = all.filter((n) => PHONES[n].k === 'v'), rest = all.filter((n) => PHONES[n].k !== 'v');
  const words = rest.map((c, i) => ({ phones: [[c, null], [vowels[i % vowels.length], 1], [c === 'HH' ? 'S' : c, null]], small: false, end: i % 5 === 4 ? '.' : '' }));
  words.at(-1).end = '.';
  for (const who of Object.keys(SPEAKERS)) {
    const { y, words: spans } = utter(words, who);
    let peak = 0;
    for (const x of y) {
      assert.ok(Number.isFinite(x));
      peak = Math.max(peak, Math.abs(x));
    }
    assert.ok(peak > 0.01, who);
    assert.ok(spans.every((s, i) => s.dur > 0.05 && (!i || s.t >= spans[i - 1].t + spans[i - 1].dur - 1e-9)), who);
  }
});

const power = (x, a, b) => x.subarray(Math.round(a * SR), Math.round(b * SR)).reduce((s, v) => s + v * v, 0) / Math.max(1, Math.round((b - a) * SR));
/** The share of a stretch's power above `hz`, by a one-pole split. */
function above(x, a, b, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let low = 0, hi = 0, all = 0;
  for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) {
    low += (x[i] - low) * k;
    hi += (x[i] - low) ** 2;
    all += x[i] ** 2;
  }
  return hi / (all + 1e-20);
}

test('what comes out is speech: a hiss is high, a vowel low, a stop is silent, a pause is quiet', () => {
  const v = speak('See. Hot pie.', 'announcer'), [see, hot, pie] = v.syllables;
  const s = above(v.L, see.t + 0.02, see.t + 0.09, 3000), ee = above(v.L, see.t + 0.6 * see.dur, see.t + 0.85 * see.dur, 3000);
  assert.ok(s > 0.4 && s > 10 * ee, `above 3 kHz: ${s.toFixed(2)} of the s of "see", ${ee.toFixed(2)} of its vowel`);
  assert.ok(power(v.L, see.t + see.dur + 0.12, hot.t - 0.05) < 1e-3 * power(v.L, see.t + 0.6 * see.dur, see.t + 0.9 * see.dur), 'the pause after it');
  const closure = pie.t + 0.03;
  assert.ok(power(v.L, closure, closure + 0.03) < 0.02 * power(v.L, pie.t + 0.5 * pie.dur, pie.t + 0.8 * pie.dur), 'the lips shut for the p');
});

test('words from every character and in every emotion: finite, at the voice level, the same every time, one entry a word', () => {
  const line = 'The enemy has 3 lives left, captain!';
  for (const who of Object.keys(VOICES)) {
    const r = speak(line, who, { words: true });
    assert.deepEqual(r.syllables.map((s) => s.text), ['The', 'enemy', 'has', '3', 'lives', 'left', 'captain'], who);
    for (const s of r.syllables) assert.equal(line.slice(s.from, s.to), s.text);
    let peak = 0;
    for (const x of r.L) peak = Math.max(peak, Math.abs(x));
    assert.ok(Number.isFinite(peak) && peak > 0.05 && peak < 0.9, `${who}: peak ${peak}`);
    assert.ok(r.seconds > 1.5 && r.seconds < 6, `${who}: ${r.seconds} s`);
  }
  for (const emotion of Object.keys(EMOTIONS)) assert.ok(speak(line, 'hero', { words: true, emotion }).L.every(Number.isFinite), emotion);
  assert.deepEqual(speak(line, 'announcer').L, speak(line, 'announcer').L);
  // the announcer says words unless told not to, and the others speak gibberish unless told to say them
  assert.equal(speak('Final lap!', 'announcer').syllables.length, 2);
  assert.equal(speak('Final lap!', 'announcer', { words: false }).syllables.length, 3);
  assert.equal(speak('Final lap!', 'hero').syllables.length, 3);
  assert.deepEqual(speak('...', 'announcer').syllables, []);
});
