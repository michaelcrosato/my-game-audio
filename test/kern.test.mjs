// Humdrum **kern in JavaScript (engine/kern.mjs): an original study (test/scores/kern_study.krn, CC0) with a pickup,
// a spine split and merge, a tie across the bar line with a trill, a grace note, staccato and accent marks, a dynamics
// spine and an expansion list. It reads as tools/kern.py does, note for note, and imports as a song.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { readKern, importKern } from '../engine/kern.mjs';
import { importScore, scoreFormat } from '../engine/importers.mjs';
import { arrange, critic } from '../engine/score.mjs';

const path = new URL('./scores/kern_study.krn', import.meta.url);
const text = readFileSync(path, 'utf8');
const q = (t) => +(t / 20160).toFixed(6);
const quiet = { log: () => {} };

test('readKern: the study, note by note (times in quarter notes)', () => {
  const k = readKern(text);
  assert.deepEqual(k.order, ['A', 'A', 'B']);
  assert.deepEqual([q(k.barLen), q(k.pickup), q(k.end), k.tempo], [3, 1, 28, 96]);
  assert.deepEqual(k.keys.map(([t, f]) => [q(t), f]), [[0, 1]]);
  const rh = k.notes[1].map((n) => [q(n.on), q(n.dur), n.midi, n.arts, n.grace, n.trill]);
  assert.deepEqual(rh.slice(0, 4), [[0, 1, 62, '', [], 0], [1, 1, 67, '^', [], 0], [2, 1, 71, '!', [69], 0], [3, 1, 69, '', [], 0]]);
  assert.deepEqual(rh[9], [7, 4, 66, '', [], 1], 'the trilled F# tied over the bar line lasts four beats');
  assert.deepEqual(k.dyn.map(([t, d]) => [q(t), d]), [[0, 'p'], [4, 'mf'], [7, 'f'], [16, 'mf'], [19, 'f'], [25, 'p']]);
});

test('readKern reads as tools/kern.py does', { skip: process.env.MGA_PYTHON ? false : 'set MGA_PYTHON=1 to run tools/kern.py too' }, () => {
  const k = readKern(text);
  const js = { notes: Object.fromEntries(Object.entries(k.notes).map(([s, ns]) => [s, ns.map((n) => [q(n.on), q(n.dur), n.midi, n.arts, n.grace, n.trill])])), dyn: k.dyn.map(([t, d]) => [q(t), d]), barLen: q(k.barLen), pickup: q(k.pickup) };
  const py = spawnSync('python3', ['-I', '-c', `
import sys, json
sys.path.insert(0, 'tools')
import kern
notes, dyn, bar_len, pickup, order, end = kern.read(open(sys.argv[1]).read())
f = lambda x: round(float(x), 6)
print(json.dumps({'notes': {str(s): [[f(n['on']), f(n['dur']), n['midi'], n['arts'], n['grace'], n['trill']] for n in ns] for s, ns in notes.items()}, 'dyn': [[f(t), d] for t, d in dyn], 'barLen': f(bar_len), 'pickup': f(pickup)}))
`, path.pathname], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(py.status, 0, py.stderr);
  assert.deepEqual(js, JSON.parse(py.stdout));
});

test('importKern: a song with the pickup, the repeat written out, the trill and grace note, and no critic notes', async () => {
  const r = importKern(text, quiet);
  assert.equal(r.song.title, 'Little Kern Study');
  assert.deepEqual(r.song.form, ['m1', 'm2', 'm6', 'end'], 'pickup, A, A again (with its dynamics), B');
  assert.equal(r.song.bpm, 96);
  assert.deepEqual(r.report.parts.map((p) => p.preset), ['piano', 'piano']);
  assert.match(r.song.sections.m2.parts.pno1, /^\| G4:8\^ \{A4\}B4:8! A4:8 \|/);
  assert.match(r.song.sections.m2.parts.pno1, /G4 F#4_ G4_ F#4_/, 'the trill from the upper note');
  assert.ok(r.song.sections.m2.parts.pno1b, 'the split voice is a lane of its own');
  const arr = arrange(r.song);
  assert.deepEqual([arr.errors, arr.repairs], [[], []]);
  assert.deepEqual(critic(r.song, arr).warnings, []);
  assert.equal(scoreFormat(text), 'kern');
  assert.equal((await importScore(text, quiet)).format, 'kern');
});

test('kern keeps pedal changes on either staff, including simultaneous marks, and explains a dry piano', () => {
  const score = ['**kern\t**kern', '*M4/4\t*M4/4', '*MM60\t*MM60', '*ped\t*ped', '4C\t4c', '4D\t4d',
    '*Xped\t*', '*\t*ped', '4E\t4e', '*\t*Xped', '4F\t4f', '*-\t*-'].join('\n');
  const result = importKern(score, { pedal: 'bass' });
  assert.equal(result.report.pedal, 3);
  assert.deepEqual(arrange(result.song).pedal, [{ t: 0, type: 'P' }, { t: 2, type: 'P' }, { t: 3, type: 'U' }]);
  assert.match(importKern(text).report.warnings[0], /No pedal marks/);
  assert.match(importKern(text, { pedal: 'bass' }).report.warnings[0], /follows the bass/);
  assert.ok(!importKern('**kern\n*I"Flute\n4c\n*-').report.warnings?.length);
});

const kern = (...lines) => ['**kern', '*M4/4', ...lines, '==', '*-'].join('\n');
const first = (r) => Object.values(r.song.sections)[0].parts;

test('without *staff marks, a spine that splits keeps its staff and leaves the others theirs', () => {
  const split = ['**kern\t**kern', '*M4/4\t*M4/4', '=1\t=1', '4C\t4c', '*^\t*', '4D\t4FF\t4d', '4E\t4GG\t4e', '*v\t*v\t*', '4F\t4f', '==\t==', '*-\t*-'].join('\n');
  const r = importKern(split, quiet);
  assert.equal(r.report.parts.length, 2);
  assert.equal(first(r).pno2, '| C4 D4 E4 F4 |', 'the staff beside it, whole');
  if (process.env.MGA_PYTHON) {
    const py = spawnSync('python3', ['-I', '-c', "import sys\nsys.path.insert(0, 'tools')\nimport kern\nprint(sorted((s, len(n)) for s, n in kern.read(sys.stdin.read())[0].items()))"], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8', input: split });
    assert.equal(py.stdout.trim(), '[(0, 6), (1, 4)]', py.stderr);
  }
});

test('a trill goes to the note its letter says, repeated grace notes are all played, and the last bar is as long as its notes', () => {
  assert.match(first(importKern(kern('=1', '4ct', '4d', '4e', '4f'), quiet)).pno, /^\| C#4 C4_ C#4_/, 't: a semitone');
  assert.match(first(importKern(kern('=1', '4cT', '4d', '4e', '4f'), quiet)).pno, /^\| D4 C4_ D4_/, 'T: a whole tone');
  assert.match(first(importKern(kern('=1', '8qd', '8qd', '4c', '4d', '4e', '4f'), quiet)).pno, /^\| \{D4 D4\}C4 /);
  assert.match(first(importKern(kern('=1', '8qd', '8qe', '8qd', '4c', '4d', '4e', '4f'), quiet)).pno, /^\| \{D4 E4 D4\}C4 /);
  const r = importKern(kern('*MM60', '4g', '=1', '1c', '=2', '2.d'), quiet);
  assert.equal(arrange(r.song).duration, 8, 'a pickup of one beat, a bar, and the three beats that complete it');
});

test('a score whose notes stand after another spine is Humdrum too', async () => {
  const text = ['**text\t**kern', '*\t*M4/4', '=1\t=1', 'la\t1c', '==\t==', '*-\t*-'].join('\n');
  assert.equal(scoreFormat(text), 'kern');
  assert.equal(first(await importScore(text, quiet)).pno, '| C4:4 |');
});
