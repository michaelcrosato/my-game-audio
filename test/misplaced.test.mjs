// A voice in the wrong place or the wrong key, found from the notes alone: what critic says of mistakes planted in a small piece
// that has none, and that it keeps quiet about music that is meant so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, critic, misplaced, noteToMidi, midiToName } from '../engine/score.mjs';

// sixteen bars for a violin, a clarinet, a horn and a cello, the harmony new in every bar
const CHORDS = 'G C D7 G Em Am D7 G C G Am7 D7 Em C D7 G'.split(' ');
const PIECE = {
  vn: 'D5:4 B4:4 G4:4 B4:4 C5:8 E5:4 D5:4 C5:4 A4:4 F#4:4 A4:4 B4:12 D5:4 E5:4 G5:4 F#5:4 E5:4 C5:4 E5:4 A4:8 D5:4 C5:4 A4:4 F#4:4 G4:16 '
    + 'E5:6 D5:2 C5:4 G4:4 D5:6 C5:2 B4:4 G4:4 C5:4 B4:4 A4:4 E5:4 F#5:8 D5:4 C5:4 B4:4 E5:4 G5:8 E5:4 C5:4 G4:4 E4:4 F#4:4 A4:4 C5:4 A4:4 B4:16',
  cl: 'B3:8 D4:8 E4:8 G4:8 F#4:8 D4:8 D4:8 G4:8 G4:8 B4:8 E4:8 C4:8 A4:8 F#4:8 D4:16 G4:8 E4:8 B3:8 D4:8 E4:8 G4:8 A4:8 F#4:8 G4:8 E4:8 C4:8 E4:8 D4:8 F#4:8 D4:16',
  hn: 'G3:16 G3:16 A3:16 B3:16 B3:16 A3:16 C4:16 B3:16 C4:16 B3:16 C4:16 A3:16 B3:16 G3:16 C4:16 B3:16',
  vc: 'G2:8 B2:8 C3:8 E3:8 D3:8 F#2:8 G2:16 E2:8 G2:8 A2:8 C3:8 D3:8 D2:8 G2:16 C3:8 E2:8 G2:8 D3:8 A2:8 C3:8 D3:16 E3:8 B2:8 C3:8 G2:8 D3:8 D2:8 G2:16',
};
const tokens = (text) => text.split(' ').map((x) => x.split(':')).map(([note, n]) => [note, +n]);
/** Notes end to end as a line of bars of `bar` sixteenths; a note over the bar line is held */
function line(notes, bar = 16) {
  let out = '|', at = 0;
  for (let [note, n] of notes) for (; n > 0; note = note === '.' ? '.' : '-') {
    const k = Math.min(n, bar - (at % bar));
    out += ` ${note}:${k}`;
    n -= k;
    if ((at += k) % bar === 0) out += ' |';
  }
  return out;
}
/** What lies between two bars, as it is (way 0), or `by` sixteenths late behind a rest; what is pushed past the end is lost */
function late(text, by, from = 1, to = 16) {
  const [a, z] = [(from - 1) * 16, to * 16], out = [];
  let at = 0, rested = false;
  for (const [note, n] of tokens(text)) {
    const inside = at >= a && at < z;
    if (inside && !rested) out.push(['.', by]);
    rested ||= inside;
    const shown = inside ? Math.min(n, z - by - at) : n;
    if (shown > 0) out.push([note, shown]);
    at += n;
  }
  return out;
}
const up = (text, by, from = 1, to = 16) => {
  let at = 0;
  return tokens(text).map(([note, n]) => {
    const here = at >= (from - 1) * 16 && at < to * 16;
    at += n;
    return [note === '.' || !here ? note : midiToName(noteToMidi(note) + (typeof by === 'object' ? by[noteToMidi(note) % 12] : by)), n];
  });
};
const song = (voices, { chords = null, bars = 16, meter = [4, 4], bpm = 96 } = {}) => ({
  title: 'Sixteen bars', bpm, meter, grid: (16 * meter[0]) / meter[1], instruments: { v: { type: 'synth', wave: 'saw' } }, parts: Object.fromEntries(Object.keys(voices).map((k) => [k, { inst: 'v' }])),
  sections: { A: { bars, ...(chords ? { chords: `| ${chords.join(' | ')} |` } : {}), parts: voices } }, form: ['A'],
});
const right = Object.fromEntries(Object.entries(PIECE).map(([k, text]) => [k, line(tokens(text))]));
const said = (voices, options) => critic(song({ ...right, ...voices }, options)).warnings;

test('music that is right gets no warning, with its chord symbols and without, whole and in fewer voices', () => {
  assert.deepEqual(said({}), []);
  assert.deepEqual(said({}, { chords: CHORDS }), []);
  for (const pair of [['vn', 'vc'], ['cl', 'hn'], ['hn', 'vc'], ['vn', 'cl', 'vc'], ['vn']]) {
    assert.deepEqual(critic(song(Object.fromEntries(pair.map((k) => [k, right[k]])))).warnings, [], pair.join());
  }
});

test('a voice that comes in a bar late is named, with its bars', () => {
  for (const v of ['vn', 'cl', 'hn', 'vc']) for (const [from, to] of [[1, 16], [5, 16], [3, 12]]) {
    const w = said({ [v]: line(late(PIECE[v], 16, from, to)) });
    assert.equal(w.length, 1, `${v} ${from}-${to}: ${w.join(' / ')}`);
    assert.match(w[0], new RegExp(`^${v}: bars \\d+ to \\d+ fit the other voices better a bar earlier \\(\\d+% of its notes clash, \\d+% there\\): did it enter a bar late\\?$`));
  }
});

test('an inner voice a beat late', () => {
  // (the tune and the bass of this piece, a beat late, pass for suspensions: nothing is said of them)
  for (const v of ['cl', 'hn']) assert.deepEqual(misplaced(arrange(song({ ...right, [v]: line(late(PIECE[v], 4)) }))).map((m) => [m.lane, m.of, m.late]), [[v, 'beat', -1]]);
});

test('a part left at its player\'s pitch: a clarinet in B flat, a horn in F, and two clarinets that agree with each other', () => {
  const { cl, hn } = PIECE, tune = line(tokens(hn));
  assert.match(said({ cl: line(up(cl, 2)) }).join('\n'), /^cl: \d+% of its notes clash with another part's, and 2 semitones lower they would fit; check its key/);
  assert.match(said({ hn: line(up(cl, 7)), cl: tune })[0], /^hn: \d+% of its notes clash with another part's, and 5 semitones higher they would fit \(or 7 lower\)/);
  const two = misplaced(arrange(song({ vn: right.vn, cl1: line(up(cl, 2)), cl2: line(up(hn, 2)), vc: right.vc })));
  // (with half the voices wrong, a right one may be named as well)
  for (const v of ['cl1', 'cl2']) assert.ok(two.some((m) => m.lane === v && m.up === -2), v);
});

// a step up in G major, by the pitch class it starts from
const SECOND = { 7: 2, 9: 2, 11: 1, 0: 2, 2: 2, 4: 2, 6: 1 };
test('a voice a step too high for some bars, against the other voices and against the chord symbols', () => {
  // the voice and its bars are right; the cause named may be another that would mend it too (here: a bar late)
  const w = misplaced(arrange(song({ ...right, vc: line(up(PIECE.vc, SECOND, 5, 12)) })));
  assert.ok(w[0].lane === 'vc' && w[0].from >= 4 && w[0].to <= 13, JSON.stringify(w[0]));
  // alone with its symbols, as a lead sheet is
  const lead = song({ vn: line(up(PIECE.vn, SECOND, 5, 12)) }, { chords: CHORDS });
  assert.deepEqual(misplaced(arrange(lead), lead).map((m) => [m.lane, m.from, m.to]), [['vn', 5, 12]]);
});

test('music meant so: a round, a pedal through every chord, trills, and music without a key', () => {
  const round = 'C4:4 D4:4 E4:4 C4:4 C4:4 D4:4 E4:4 C4:4 E4:4 F4:4 G4:8 E4:4 F4:4 G4:8 G4:2 A4:2 G4:2 F4:2 E4:4 C4:4 G4:2 A4:2 G4:2 F4:2 E4:4 C4:4 C4:4 G3:4 C4:8 C4:4 G3:4 C4:8';
  const rest = (n) => Array.from({ length: n }, () => ['.', 16]), twice = [...tokens(round), ...tokens(round)];
  const part = (k) => line([...rest(2 * k), ...twice, ...rest(6 - 2 * k)]);
  assert.deepEqual(misplaced(arrange(song({ a: part(0), b: part(1), c: part(2), d: part(3) }, { bars: 22 }))), []);
  assert.deepEqual(misplaced(...[song({ ...right, org: line(tokens(Array(16).fill('G2:16').join(' '))) }, { chords: CHORDS })].flatMap((s) => [arrange(s), s])), []);
  // (a trill of two bars; a voice that trills for fifteen on end is said to clash with the others)
  const trill = PIECE.cl.split(' ').map((x) => x.split(':')).flatMap(([n, k], j) => (j < 8 || j > 11 ? [`${n}:${k}`] : Array.from({ length: +k }, (_, i) => `${i % 2 ? n : midiToName(noteToMidi(n) + SECOND[noteToMidi(n) % 12])}:1`))).join(' ');
  assert.deepEqual(misplaced(...[song({ ...right, cl: line(tokens(trill)) }, { chords: CHORDS, bpm: 132 })].flatMap((s) => [arrange(s), s])), []);
  const row = [0, 11, 3, 4, 8, 7, 9, 5, 6, 1, 2, 10], loose = (k) => line(Array.from({ length: 64 }, (_, i) => [midiToName(48 + 7 * k + row[(i * (2 * k + 1) + 5 * k) % 12]), 4]));
  assert.deepEqual(misplaced(arrange(song({ a: loose(0), b: loose(1), c: loose(2), d: loose(3) }))), []);
});

test('whole seventh and ninth chords are no clash: the root in the bass alone, and a tune on the seventh', () => {
  const over = (chords, bass, tune) => misplaced(arrange(song({
    tune: `| ${Array.from({ length: 4 }, () => tune.map((n) => `${n}:16`).join(' | ')).join(' | ')} |`, hands: `| ${Array.from({ length: 4 }, () => chords.map((c) => `[${c}]:16`).join(' | ')).join(' | ')} |`,
    bass: `| ${Array.from({ length: 4 }, () => bass.map((n) => `${n}:16`).join(' | ')).join(' | ')} |`,
  })));
  // F major seven, C major seven: A C E over F, G B E over C
  assert.deepEqual(over(['A3 C4 E4', 'G3 B3 E4'], ['F2', 'C3'], ['C5', 'G4']), []);
  assert.deepEqual(over(['A3 C4 F4', 'G3 C4 E4'], ['F2', 'C3'], ['E5', 'B4']), [], 'only the tune has the seventh');
  // D minor nine, G nine, C major nine, A minor nine, none with its root in the hands
  assert.deepEqual(over(['F3 A3 C4 E4', 'F3 A3 B3 D4', 'E3 G3 B3 D4', 'G3 B3 C4 E4'], ['D2', 'G2', 'C2', 'A1'], ['A4', 'B4', 'G4', 'E5']), []);
  // the same hands a semitone too high are still heard
  assert.equal(over(['Bb3 C#4 F4', 'G#3 C4 F4'], ['F2', 'C3'], ['C5', 'G4'])[0]?.lane, 'hands');
});

test('a figure of two quick notes on a chord\'s note is not taken for a trill to it', () => {
  const figure = (a, b) => `| ${Array.from({ length: 8 }, (_, k) => `${(k % 2 ? [b, a] : [a, b]).join(' ')} `.repeat(8).trim()).join(' | ')} |`;
  // B C B C on E minor, and the other way round on C
  const s = song({ arp: figure('B4', 'C5'), bass: `| ${Array.from({ length: 4 }, () => 'E2:16 | C3:16').join(' | ')} |`, pad: `| ${Array.from({ length: 4 }, () => '[E3 G3 B3]:16 | [E3 G3 C4]:16').join(' | ')} |` }, { bars: 8, bpm: 132, chords: Array.from({ length: 8 }, (_, k) => (k % 2 ? 'C' : 'Em')) });
  assert.deepEqual(misplaced(arrange(s), s), []);
});
