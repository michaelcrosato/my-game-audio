// The voices of a tune stay together (engine/abc.mjs, barPlan). They all play the same bars, so a pickup, a part one voice
// sits out, a bar missing from another, and a key, meter or tempo under a part's heading mean the same for every voice,
// however the tune is laid out. Before 0.30.1 a voice could play the rest of a tune a bar early with no warning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importABC } from '../engine/abc.mjs';
import { arrange } from '../engine/score.mjs';

const quiet = { log: () => {} };
const NAMES = ['Flute', 'Cellos', 'Violins'], LANES = ['fl', 'vc', 'vn'];
const declare = (n) => NAMES.slice(0, n).map((name, v) => `V:${v + 1} name="${name}"`).join('\n') + '\n';
const tune = (body, { M = '4/4', L = '1/4', voices = 1, head = '' } = {}) => importABC(`X:1\nT:t\n${head}M:${M}\nL:${L}\nQ:1/4=60\nK:C\n${declare(voices)}${body}\n`, quiet);
// what each voice plays: [beat, MIDI note], with the humanizing off, and the tune's length in beats (a beat a second)
const played = ({ song }, voices = 1) => {
  const arr = arrange({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) }, { strict: true });
  assert.deepEqual(arr.errors, []);
  const beat = (t) => Math.round(((t * song.bpm) / 60) * 100) / 100;
  return { total: beat(arr.duration), notes: LANES.slice(0, voices).map((k) => (arr.parts[k]?.events ?? []).map((e) => [beat(e.t), e.midi])) };
};
const random = (seed) => {
  const next = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) % n;
  return { next, pick: (a) => a[next(a.length)] };
};

test('a pickup and the short bar that completes it are as written, at a repeat, a double bar and the end', () => {
  for (const [body, beats, opt] of [
    ['G | c4 | c3 |]', 8],
    ['|: G | c4 | c3 :|', 16],
    ['|: G | c4 | c3 :|: d | e4 | e3 :|', 32], // each strain has a pickup of its own
    ['|: G | c4 |1 c3 :|2 c3 |]', 16], // both endings go back, or on, to a pickup
    ['c4 | c3 || d | e4 |]', 12], // one bar on either side of a double bar
    ['|: G | c3 e3 | c3 c2 :|', 12, { M: '6/8', L: '1/8' }],
    ['G | c4 | c4 |]', 9], // a pickup the end does not complete is a pickup still
  ]) {
    const r = tune(body, opt);
    assert.deepEqual([body, played(r).total, r.report.warnings], [body, beats, []]);
  }
  // short bars that complete nothing are miscounted, as before
  for (const [body, warning] of [
    ['c4 | c2 |]', 'Flute, bar 2: 2 beats in a 4/4 bar; filled out with rest'],
    ['G | c4 | c2 |]', 'Flute, bar 3: 2 beats in a 4/4 bar; filled out with rest'],
    ['c4 | c3 | c4 |]', 'Flute, bar 2: 3 beats in a 4/4 bar; filled out with rest'],
  ]) assert.deepEqual(tune(body).report.warnings, [warning]);
});

test('a voice that rests through the pickup, in any way, starts with the others', () => {
  for (const rest of ['z', 'z4', 'Z']) {
    const r = tune(`[V:1] G | c4 | d4 |]\n[V:2] ${rest} | C,4 | D,4 |]`, { voices: 2 });
    assert.deepEqual(r.report.warnings, [], rest);
    assert.deepEqual(played(r, 2), { total: 9, notes: [[[0, 67], [1, 72], [5, 74]], [[1, 48], [5, 50]]] }, rest);
  }
  // first bars of different lengths: a pickup waits for the end of the longer one, and the reader says so
  const r = tune('[V:1] G | c4 |]\n[V:2] C,4 | D,4 |]', { voices: 2 });
  assert.deepEqual(played(r, 2).notes, [[[3, 67], [4, 72]], [[0, 48], [4, 50]]]);
  assert.match(r.report.warnings[0], /^Flute, bar 1: the voices' first bars differ, so 1 beat here starts after a rest/);
  // a first bar an eighth short is miscounted, not a pickup: its notes keep their place, and the bars after it too
  const m = tune('[V:1] c d e/2 | g4 |]\n[V:2] C,4 | D,4 |]', { voices: 2 });
  assert.deepEqual(played(m, 2).notes[0], [[0, 72], [1, 74], [2, 76], [4, 79]]);
  assert.deepEqual(m.report.warnings, ['Flute, bar 1: 2.5 beats in a 4/4 bar; filled out with rest']);
});

test('a voice with no line in a part, or a bar short in it, is with the others again at the next part', () => {
  const silent = tune('P:A\n[V:1] c4 | c4 |\n[V:2] C,4 | C,4 |\nP:B\n[V:1] e4 | e4 |\nP:C\n[V:1] g4 |\n[V:2] G,4 |]', { voices: 2 });
  assert.deepEqual(silent.report.warnings, []);
  assert.deepEqual(played(silent, 2).notes[1], [[0, 48], [4, 48], [16, 55]]);
  const short = tune('P:A\n[V:1] c4 | c4 | c4 |\n[V:2] C,4 | C,4 |\nP:B\n[V:1] g4 |\n[V:2] G,4 |]', { voices: 2 });
  assert.deepEqual(short.report.warnings, ['Cellos, part A: 2 bars where another voice has 3, so it rests for the last one; write a bar of rest as Z']);
  assert.deepEqual(played(short, 2).notes[1], [[0, 48], [4, 48], [12, 55]]);
  // a first voice that stops early does not end the tune for the rest
  const first = tune('[V:1] c4 |]\n[V:2] C,4 | D,4 | E,4 |]', { voices: 2 });
  assert.deepEqual(first.report.warnings, ['Flute: 1 bar where another voice has 3, so it rests for the last 2; write a bar of rest as Z']);
  assert.deepEqual(played(first, 2), { total: 12, notes: [[[0, 72]], [[0, 48], [4, 50], [8, 52]]] });
  // a voice first written in part B starts there
  const late = importABC('X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=60\nK:C\nV:1 name="Flute"\nP:A\n[V:1] c4 |\nP:B\n[V:1] e4 |\n[V:2 name="Cellos"] E,4 |]\n', quiet);
  assert.deepEqual(played(late, 2).notes, [[[0, 72], [4, 76]], [[4, 52]]]);
});

test('a key, a meter and a tempo under a part\'s heading are every voice\'s', () => {
  const two = (field, a, b) => tune(`P:A\n[V:1] f4 |\n[V:2] F,4 |\nP:B\n${field}\n[V:1] ${a} |\n[V:2] ${b} |]`, { voices: 2 });
  const key = two('K:D', 'f4', 'F,4').song.sections.B.parts;
  assert.deepEqual([key.fl, key.vc], ['| F#5:4 |', '| F#3:4 |'], 'not a flute in C over cellos in D');
  const meter = two('M:3/4', 'f3', 'F,3');
  assert.deepEqual([meter.song.sections.B.meter, meter.report.warnings], [[3, 4], []]);
  assert.match(two('Q:1/4=140', 'f4', 'F,4').song.sections.B.tempo, /140/);
  // a tempo in any voice is the tune's, after a header tempo the reader cannot read as well
  for (const Q of ['Q:1/4=60', 'Q:Allegro']) assert.match(importABC(`X:1\nT:t\nM:4/4\nL:1/4\n${Q}\nK:C\n${declare(2)}[V:1] c4 | c4 |]\n[V:2] C,4 | [Q:1/4=90] C,4 |]\n`, quiet).song.sections.end.tempo, /90 \|$/, Q);
  // so is one on a line of its own between voices written line by line
  const mid = tune('[V:1] f4 |\n[V:2] F,4 |\nK:D\n[V:1] f4 |]\n[V:2] F,4 |]', { voices: 2 }).song.sections.end.parts;
  assert.deepEqual([mid.fl, mid.vc], ['| F5:4 | F#5:4 |', '| F3:4 | F#3:4 |']);
  // under a V: line it is that voice's own
  const own = tune('V:1\nf4 |\nK:D\nf4 |]\nV:2\nF,4 | F,4 |]', { voices: 2 }).song.sections.end.parts;
  assert.deepEqual([own.fl, own.vc], ['| F5:4 | F#5:4 |', '| F3:4 | F3:4 |']);
});

test('the same music is the same song line by line, part by part, voice by voice, with its parts inline, or on one line', () => {
  const { next, pick } = random(7), BARS = ['c4', 'c2 d2', 'c d e f', 'z2 g2', '[ce]4', 'c>d e2', '(3cde f2'];
  for (let i = 0; i < 40; i++) {
    const n = 1 + next(3), labels = ['A', 'B', 'C'].slice(0, next(4));
    const parts = (labels.length ? labels : [null]).map((label) => {
      const bars = 1 + next(3);
      return { label, key: label && !next(3) ? pick(['D', 'F', 'Am']) : null, lines: Array.from({ length: n }, () => Array.from({ length: bars }, () => pick(BARS)).join(' | ') + ' |') };
    });
    const V = (v) => `V:${v + 1} name="${NAMES[v]}"\n`, all = NAMES.slice(0, n).map((_, v) => v);
    const over = (p) => (p.label ? `P:${p.label}\n` : '') + (p.key ? `K:${p.key}\n` : '');
    const inline = (p) => (p.label ? `[P:${p.label}]` : '') + (p.key ? `[K:${p.key}]` : '');
    const layouts = [
      declare(n) + parts.map((p) => over(p) + p.lines.map((l, v) => `[V:${v + 1}] ${l}\n`).join('')).join(''),
      parts.map((p) => over(p) + p.lines.map((l, v) => `${V(v)}${l}\n`).join('')).join(''),
      all.map((v) => V(v) + parts.map((p) => `${over(p)}${p.lines[v]}\n`).join('')).join(''),
      all.map((v) => V(v) + parts.map((p) => `${inline(p)} ${p.lines[v]}\n`).join('')).join(''),
      declare(n) + parts.map((p) => over(p) + p.lines.map((l, v) => `[V:${v + 1}] ${l}`).join(' ') + '\n').join(''),
    ].map((body) => {
      const r = importABC(`X:1\nT:t\nM:4/4\nL:1/4\nK:C\n${body}`, quiet);
      assert.deepEqual(r.report.warnings, [], body);
      return { sections: r.song.sections, form: r.song.form, parts: Object.keys(r.song.parts) };
    });
    for (const l of layouts.slice(1)) assert.deepEqual(l, layouts[0]);
  }
});

test('every note comes where a player reading the score would play it: pickups, repeats, silent voices, the header\'s order', () => {
  const { next, pick } = random(11), MIDI = { c: 72, d: 74, e: 76, f: 77, g: 79, C: 60, G: 67 };
  // a bar of `len` beats as [its text, its notes as [beat, MIDI note]]; a voice other than the first may rest through it
  const bar = (len, first) => {
    if (!first && !next(4)) return [next(2) ? 'Z' : `z${len}`, []];
    const notes = [], text = [];
    for (let at = 0; at < len;) {
      const d = 1 + next(len - at), n = pick(Object.keys(MIDI));
      if (next(5) || !notes.length) notes.push([at, MIDI[n]]) && text.push(`${n}${d}`);
      else text.push(`z${d}`);
      at += d;
    }
    return [text.join(' '), notes];
  };
  const strain = (voices, silent = []) => {
    const pickup = next(2), lens = [...(pickup ? [1] : []), ...Array(1 + next(3)).fill(4), ...(pickup ? [3] : [])];
    return { lens, repeat: !!next(2), silent, bars: Array.from({ length: voices }, (_, v) => lens.map((len) => bar(len, v === 0))) };
  };
  const text = (s, v, close) => (s.repeat ? '|: ' : '') + s.bars[v].map(([x]) => x).join(' | ') + (s.repeat ? ' :|' : close);
  const perform = (strains, voices) => {
    const notes = Array.from({ length: voices }, () => []);
    let total = 0;
    for (const s of strains) for (let pass = 0; pass <= +s.repeat; pass++) for (const [i, len] of s.lens.entries()) {
      s.bars.forEach((b, v) => { if (!s.silent.includes(v)) for (const [at, m] of b[i][1]) notes[v].push([total + at, m]); });
      total += len;
    }
    return { total, notes };
  };
  for (let i = 0; i < 120; i++) {
    const voices = 1 + next(3), silent = () => [1, 2].filter((v) => v < voices && !next(4));
    // a tune of strains, or of parts in the order its header gives
    const parts = Object.fromEntries(['A', 'B', 'C'].slice(0, 1 + next(3)).map((l) => [l, strain(voices, silent())]));
    const order = Array.from({ length: 1 + next(4) }, () => pick(Object.keys(parts)));
    const body = Object.entries(parts).map(([l, s]) => `P:${l}\n` + s.bars.map((_, v) => (s.silent.includes(v) ? '' : `[V:${v + 1}] ${text(s, v, ' |]')}\n`)).join('')).join('');
    const r = tune(body, { voices, head: `P:${order.join('')}\n` });
    assert.deepEqual([r.report.warnings, played(r, voices)], [[], perform(order.map((l) => parts[l]), voices)], body);
  }
});

test('voice by voice, a voice with no part headings of its own plays along with the others, but cannot follow a header\'s order', () => {
  const body = 'V:1\nP:A\nc4 | d4 |\nP:B\ne4 |]\nV:2\nC,4 | D,4 | E,4 |]';
  const r = tune(body, { voices: 2 });
  assert.deepEqual([played(r, 2).notes[1], r.report.warnings], [[[0, 48], [4, 50], [8, 52]], []]);
  assert.match(tune(body, { voices: 2, head: 'P:BA\n' }).report.warnings[0], /^Cellos has no P: lines, so it plays straight through/);
});

test('voices and parts within a line switch there, and other inline fields are not notes', () => {
  const line = tune('[V:1] c4 | [V:2] C,4 |', { voices: 2 });
  assert.deepEqual(played(line, 2).notes, [[[0, 72]], [[0, 48]]]);
  assert.equal(tune('c2 [I:setbarnb 5] d2 | [r:a bad cadence] e4 |]').song.sections.end.parts.fl, '| C5:2 D5:2 | E5:4 |');
});

test('a tune with nothing to play says so', () => {
  assert.throws(() => tune('| |'), /no bars to play/);
  assert.throws(() => tune('|2 c4 |]'), /no bars to play: .*an ending that is never reached/);
});
