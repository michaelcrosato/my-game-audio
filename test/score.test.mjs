// The text score format: the parser's errors, chord symbols, generators and the critic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  parseLine, parseChord, parseChords, noteToMidi, midiToName, voiceLead, padLine, arpLine, bassLine, repeat, transposeLine, critic, arrange,
} from '../engine/score.mjs';

test('note names and MIDI numbers', () => {
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('F#3'), 54);
  assert.equal(noteToMidi('Bb2'), 46);
  assert.equal(noteToMidi('Cb4'), 59);
  assert.equal(noteToMidi('B#3'), 60);
  assert.equal(noteToMidi('C-1'), 0);
  assert.equal(noteToMidi('H4'), null);
  assert.equal(noteToMidi('C'), null);
  assert.equal(midiToName(61), 'C#4');
  assert.equal(midiToName(70), 'Bb4');
  for (let m = 12; m < 120; m++) assert.equal(noteToMidi(midiToName(m)), m);
});

test('a line parses into events with step positions, lengths and articulations', () => {
  const r = parseLine('| C4:4 [E4 G4]:4 .:4 D4:2! -:2 |');
  assert.deepEqual(r.errors, []);
  assert.equal(r.bars, 1);
  assert.equal(r.events.length, 3);
  assert.deepEqual(r.events.map((e) => [e.step, e.steps, e.notes]), [[0, 4, [60]], [4, 4, [64, 67]], [12, 4, [62]]]);
  assert.equal(r.events[2].vel, 1, 'an accent plays at full velocity');
  const g = parseLine('| C4:8? D4:4^ E4:4_ |');
  assert.deepEqual(g.events.map((e) => e.art), ['?', '^', '_']);
  assert.ok(g.events[0].vel < 0.5, 'a ghost note is soft');
});

test('grace notes, vowels and comments', () => {
  const r = parseLine('| {G#4 A4}B4:8 C5:8@o | # a comment\n');
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.events[0].grace, [68, 69]);
  assert.equal(r.events[1].vowel, 'o');
  const sharp = parseLine('| F#5:16 |');
  assert.deepEqual(sharp.errors, [], 'a sharp is not a comment');
  assert.equal(sharp.events[0].notes[0], 78);
});

test('the parser reports every error with its bar, instead of throwing', () => {
  const short = parseLine('| C4:4 D4:4 | E4:16 |', { where: 'A.lead' });
  assert.equal(short.errors.length, 1);
  assert.match(short.errors[0], /^A\.lead bar 1: 8 steps, expected 16 \(missing 8\)/);
  const long = parseLine('| C4:12 D4:8 |', { where: 'A.lead' });
  assert.match(long.errors[0], /bar 1: 20 steps, expected 16 \(4 too many\)/);
  assert.match(parseLine('| C4:8 Q4:8 |').errors[0], /bar 1: can't read "Q4:8"|bad note/);
  assert.match(parseLine('| [C4 X9]:16 |').errors[0], /bad note in "\[C4 X9\]:16"/);
  assert.match(parseLine('| .:4 -:12 |').errors[0], /"-" with no note before it/);
  assert.match(parseLine('C4:16 D4:16').errors[0], /32 steps with no bar lines/);
  assert.match(parseLine('| {X9}C4:16 |').errors[0], /bad grace notes/);
  const many = parseLine('| C4:4 | D4:4 | E4:16 |');
  assert.equal(many.errors.length, 2, 'both short bars are reported');
});

test('a line may start by holding a note over from the section before', () => {
  const r = parseLine('| -:4 C4:12 |');
  assert.deepEqual(r.errors, []);
  assert.equal(r.lead, 4);
});

test('other grids: 12 steps for 3/4 in sixteenths', () => {
  assert.deepEqual(parseLine('| C4:4 D4:4 E4:4 |', { spb: 12 }).errors, []);
  assert.equal(parseLine('| C4:4 D4:4 E4:4 |').errors.length, 1);
});

test('drum lines take kit tokens', () => {
  const r = parseLine('| k . h . s . h . k . h k s . h . |', { drum: true });
  assert.deepEqual(r.errors, []);
  assert.equal(r.events.map((e) => e.notes[0]).join(''), 'khshkhksh');
});

test('chord symbols', () => {
  assert.deepEqual(parseChord('Am').tones, [9, 0, 4]);
  assert.deepEqual(parseChord('G7').tones, [7, 11, 2, 5]);
  assert.equal(parseChord('C/E').bass, 4);
  assert.deepEqual(parseChord('Bbmaj7').tones, [10, 2, 5, 9]);
  assert.equal(parseChord('Hm'), null);
  assert.equal(parseChord('Cfoo'), null);
  const c = parseChords('| Dm | Bb F | Gm | A7 |');
  assert.deepEqual(c.errors, []);
  assert.equal(c.bars, 4);
  assert.deepEqual(c.chords.map((x) => [x.step, x.steps]), [[0, 16], [16, 8], [24, 8], [32, 16], [48, 16]]);
  assert.match(parseChords('| Dm | Xq |').errors[0], /bar 2: unknown chord "Xq"/);
});

test('generators write lines that parse cleanly and follow the chords', () => {
  const chords = '| Dm | Bb | Gm | A |';
  for (const line of [padLine(chords), arpLine(chords, { lo: 'D3', hi: 'D5', rate: 2 }), bassLine(chords, { rhythm: 'x.x.o.5.' })]) {
    const r = parseLine(line);
    assert.deepEqual(r.errors, [], line);
    assert.equal(r.bars, 4);
  }
  const vl = voiceLead(chords, { lo: 'C3', hi: 'C5', notes: 4 });
  for (const v of vl) for (const n of v.notes) assert.ok(v.chord.tones.includes(n % 12), `${midiToName(n)} is in ${v.chord.sym}`);
  // voice leading keeps the voices close: no voice jumps more than a fifth between neighbouring chords
  for (let i = 1; i < vl.length; i++) for (let k = 0; k < 4; k++) assert.ok(Math.abs(vl[i].notes[k] - vl[i - 1].notes[k]) <= 7);
  assert.equal(repeat('| C4:16 |', 3), '| C4:16 | C4:16 | C4:16 |');
  assert.equal(transposeLine('| C4:8 [E4 G4]:8 |', 2), '| D4:8 [F#4 A4]:8 |');
});

const tiny = (over = {}) => ({
  bpm: 120, meter: [4, 4], grid: 16, seed: 1,
  instruments: { v: { type: 'va', rangeName: 'violin' }, b: { type: 'va' } },
  parts: { lead: { inst: 'v', role: 'melody' }, bass: { inst: 'b', role: 'bass' } },
  sections: { A: { bars: 4, chords: '| C | F | G | C |', parts: { lead: '| C5:16 | A4:16 | B4:16 | C5:16 |', bass: '| C2:16 | F2:16 | G2:16 | C2:16 |' } } },
  form: ['A'],
  ...over,
});

test('arrange reports unknown sections, parts, instruments and references (strict), or repairs them (by default)', () => {
  const song = tiny();
  assert.deepEqual(arrange(song).errors, []);
  assert.match(arrange({ ...song, form: ['A', 'Z'] }).errors[0], /form: unknown section "Z"/);
  const bad = tiny();
  bad.sections.A.parts.drums = '| k . . . |';
  assert.match(arrange(bad, { strict: true }).errors[0], /A: unknown part "drums"/);
  const ref = tiny();
  ref.sections.A.parts.lead = '@B.lead';
  assert.match(arrange(ref, { strict: true }).errors[0], /unknown reference @B\.lead/);
  const fill = tiny();
  fill.sections.A.parts.lead = '| C5:16 | A4:16 | B4:16 |';
  assert.match(arrange(fill, { strict: true }).errors[0], /3 bars do not fill the section's 4/);
  const chords = tiny();
  chords.sections.A.chords = '| C | F | G |';
  assert.match(arrange(chords, { strict: true }).errors[0], /A\.chords: 3 bars, section has 4/);
  const inst = tiny();
  inst.parts.lead.inst = 'nope';
  assert.match(arrange(inst, { strict: true }).errors[0], /unknown instrument "nope"/);
  // by default only the unknown section stops it; the rest are repaired
  for (const s of [bad, ref, fill, chords, inst]) assert.deepEqual([arrange(s).errors, arrange(s).repairs.length], [[], 1]);
});

test('the critic flags notes out of range, wrong chord tones and bars that never change', () => {
  assert.deepEqual(critic(tiny()).warnings, []);
  const low = tiny();
  low.sections.A.parts.lead = '| C3:16 | A4:16 | B4:16 | C5:16 |';
  const w = critic(low).warnings;
  assert.equal(w.length, 1);
  assert.match(w[0], /lead: 1 note outside G3-E7, e\.g\. C3 at A bar 1/);
  const wrong = tiny();
  wrong.sections.A.parts.bass = '| C#2:16 | F#2:16 | G#2:16 | C2:16 |';
  assert.match(critic(wrong).warnings[0], /bass: only 25% of on-beat notes are chord tones; e\.g\. C#2 over C/);
  const same = tiny();
  same.sections.A.parts.lead = '| C5:16 | C5:16 | C5:16 | C5:16 |';
  assert.match(critic(same).warnings.join('\n'), /A\.lead: all 4 bars identical/);
  // a part that stands still in many sections is one note, not one for each
  const often = { ...same, sections: Object.fromEntries(['A', 'B', 'C', 'D'].map((n) => [n, same.sections.A])), form: ['A', 'B', 'C', 'D'] };
  assert.deepEqual(critic(often).warnings.filter((w) => /identical/.test(w)).map((w) => w.split(';')[0]), ['lead: all bars identical in each of 4 sections (A, B, C, ...)']);
  const r = critic(tiny()).report;
  assert.equal(r.lead.range, 'A4-C5');
  assert.equal(r.bass.chordTones, '100% of on-beat notes');
});

test('the critic leaves alone what music does on purpose: a drum groove, a slash chord\'s bass, a bass leading on', () => {
  // a groove repeats by nature, whatever its lane is called (the games call theirs kit, beat, upper, rain)
  const groove = tiny();
  groove.instruments.kit = { type: 'drums', kit: { k: { type: 'kick' }, h: { type: 'metal' } } };
  groove.parts.beat = { inst: 'kit' };
  groove.sections.A.parts.beat = '| k . h . k . h . k . h . k . h . |'.repeat(4).replace(/\|\|/g, '|');
  assert.deepEqual(critic(groove).warnings, []);
  groove.parts.beat = { inst: 'v' }; // the same lane on a pitched instrument: four bars the same is a note
  groove.sections.A.parts.beat = '| C5:16 | C5:16 | C5:16 | C5:16 |';
  assert.match(critic(groove).warnings.join('\n'), /A\.beat: all 4 bars identical/);
  // D over Am/D is in the chord, for a melody as for the bass
  const slash = tiny({ sections: { A: { bars: 4, chords: '| C | Am/D | G | C |', parts: { lead: '| C5:16 | D5:16 | B4:16 | C5:16 |', bass: '| C2:16 | D2:16 | G2:16 | C2:16 |' } } } });
  assert.deepEqual(critic(slash).warnings, []);
  // a bass walking to the next chord on the fourth beat (B over C, to C) is not off its chord; on the first beat it is
  const walk = tiny();
  walk.sections.A.parts.bass = '| C2:12 E2:4 | F2:12 F#2:4 | G2:12 B1:4 | C2:16 |';
  assert.deepEqual(critic(walk).warnings, []);
  assert.equal(critic(walk).report.bass.chordTones, '100% of on-beat notes');
  walk.sections.A.parts.bass = '| C#2:16 | F#2:16 | G2:16 | C2:16 |';
  assert.match(critic(walk).warnings[0], /bass: only 50% of on-beat notes are chord tones; e\.g\. C#2 over C/);
});

test('the spellings games write: D3+A3 is a chord, R a rest on a line of notes, and _6 a gap that keeps the bar in time', () => {
  // two games (52in1, built 2026-11-20) wrote their pads as D3+A3:16, which played rests, and gaps as _6, which were
  // left out and moved every note after them; another wrote its rests as R:2
  const chord = parseLine('| D3+A3:16 | C3+G3+E4:16 |', { lenient: true });
  assert.deepEqual(chord.events.map((e) => e.notes), [[50, 57], [48, 55, 64]]);
  assert.deepEqual(chord.repairs, []);
  const gaps = parseLine('| A5:2 _6 C6:2 _6 |', { lenient: true });
  assert.deepEqual(gaps.events.map((e) => [e.step, e.steps]), [[0, 2], [8, 2]]);
  assert.match(gaps.repairs[0], /can't read "_6": a rest is \.:6, a hold -:6; played as a rest/);
  assert.match(parseLine('| A5:2 _6 C6:2 _6 |').errors[0], /a rest is \.:6/);
  const rests = parseLine('| D4:4 F4:2 E4:2 A3:6 R:2 | r:16 |', { lenient: true });
  assert.deepEqual(rests.events.map((e) => [e.step, e.steps]), [[0, 4], [4, 2], [6, 2], [8, 6]]);
  assert.deepEqual(rests.repairs, []);
  const ride = parseLine('| k . r . s . r . k . r . s . r . |', { drum: true });
  assert.equal(ride.events.filter((e) => e.notes[0] === 'r').length, 4, 'on a drum line r is the ride');
});

test('a score with mistakes still plays: arrange repairs what it can and says what it did; strict makes them errors', () => {
  const song = {
    bpm: 120, meter: [4, 4], grid: 16,
    instruments: { a: { type: 'chip', ch: 'pulse' } },
    parts: { lead: { inst: 'a' }, bass: { inst: 'a' } },
    sections: {
      A: {
        bars: 4, tempo: '| 120 | 120 | x |',
        parts: { lead: '| C5:4 D5:4 E5:4 | F5:8 G5:12 | A5:16 | Q9:4 B5:12 |', bass: '| C3:16 | G2:16 | A2:16 |', ghost: '| C4:16 |' },
        dyn: { lead: '| mf | f | zz | - | - |' },
      },
    },
    form: ['A'],
  };
  const a = arrange(song);
  assert.deepEqual(a.errors, []);
  assert.deepEqual(a.repairs, [
    'A.tempo: 3 bars, section has 4; the last tempo carries on',
    'A.tempo: bad tempo in "| 120 | 120 | x |"; read as the tempo before it',
    'A.lead bar 1: 12 steps, expected 16 (missing 4); filled out with rest',
    'A.lead bar 2: 20 steps, expected 16 (4 too many); cut at the bar line',
    'A.lead bar 4: bad note in "Q9:4" (a note is C4, F#3 or Bb5; a chord [C4 E4 G4] or C4+E4+G4; a rest .); played as a rest',
    "A.bass: 3 bars do not fill the section's 4; repeated to fill it",
    'A: unknown part "ghost"; left out',
    'A.dyn.lead bar 3: bad dynamic "zz"; left out',
    'A.dyn.lead: more dynamics bars than the section has; the rest left out',
  ]);
  // the bars after a mistake stay in time: G5 is cut to the bar line, A5 starts bar 3, B5 plays after a rest
  const at = (p) => a.parts[p].events.map((e) => [e.midi, +e.t.toFixed(2), +e.dur.toFixed(2)]);
  assert.deepEqual(at('lead').slice(3), [[77, 2, 1], [79, 3, 1], [81, 4, 2], [83, 6.5, 1.5]]);
  assert.deepEqual(at('bass').map((x) => x[0]), [48, 43, 45, 48], 'the three-bar bass repeats and stops with the section');
  assert.equal(a.duration, 8);
  assert.match(critic(song, a).warnings[0], /^repaired: A\.tempo/);
  const strict = arrange(song, { strict: true });
  assert.equal(strict.errors.length, 9);
  assert.equal(strict.errors[2], 'A.lead bar 1: 12 steps, expected 16 (missing 4)');
  // a line with no bar lines reads as bars of the grid
  const flat = parseLine('C4:16 D4:8 E4:8', { lenient: true });
  assert.deepEqual([flat.bars, flat.errors, flat.events.map((e) => e.bar)], [2, [], [0, 1, 1]]);
});

test('the critic checks a preset\'s range when only score.mjs is loaded', () => {
  // a song file an importer wrote is plain data: its instruments name their preset (rangeName) and nothing else loads
  // the presets, so score.mjs has to (it did not before 0.15.0: ode had 11 critic notes alone and 12 after a render)
  const code = `
    import { arrange, critic } from './engine/score.mjs';
    const song = {
      bpm: 120, meter: [4, 4], grid: 16, form: ['A'],
      instruments: { violins: { type: 'strings', rangeName: 'violins' } },
      parts: { vn: { inst: 'violins' } },
      sections: { A: { bars: 1, parts: { vn: '| C3:16 |' } } },
    };
    console.log(JSON.stringify(critic(song, arrange(song)).warnings));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(JSON.parse(r.stdout)[0] ?? '', /^vn: 1 note outside G3-/);
});

test('chords in a bar share it evenly, or take the steps written after them', () => {
  const at = (line) => parseChords(line, 16).chords.map((c) => [c.chord.sym, c.step, c.steps]);
  assert.deepEqual(at('| G D |'), [['G', 0, 8], ['D', 8, 8]]);
  assert.deepEqual(at('| G:4 D7:4 G:8 |'), [['G', 0, 4], ['D7', 4, 4], ['G', 8, 8]]);
  assert.deepEqual(at('| C:12 G |'), [['C', 0, 12], ['G', 12, 4]], 'an unmarked chord takes what is left');
});

test('a dynamics bar can hold several markings at their steps, written like notes', () => {
  const song = {
    bpm: 60, meter: [4, 4], grid: 16, form: ['A'],
    instruments: { s: { type: 'strings' } },
    parts: { a: { inst: 's' } },
    sections: { A: { bars: 4, parts: { a: '| C4:16 | C4:16 | C4:16 | C4:16 |' }, dyn: { a: '| p:8 f:8 | mf:12 <:4 | ff | p f |' } } },
  };
  const arr = arrange(song);
  assert.deepEqual(arr.errors, []);
  const at = (t) => +arr.parts.a.levelRaw(t).toFixed(3);
  // bar 1 (0-4 s): p, then f from step 8 (2 s)
  assert.equal(at(1), 0.32);
  assert.equal(at(3), 0.78);
  // bar 2 (4-8 s): mf until step 12 (7 s), then a crescendo to ff at bar 3 (8 s)
  assert.equal(at(5), 0.6);
  assert.equal(at(7.5), +((0.6 + 0.92) / 2).toFixed(3));
  assert.equal(at(9), 0.92);
  // bar 4 (12-16 s): marks without a length share the bar, p then f half way
  assert.equal(at(13), 0.32);
  assert.equal(at(15), 0.78);
  // one marking a bar reads as it always has
  const old = arrange({ ...song, sections: { A: { ...song.sections.A, dyn: { a: '| p< | - | f | f> |' } } } });
  assert.equal(+old.parts.a.levelRaw(4).toFixed(3), +((0.32 + 0.78) / 2).toFixed(3));
  assert.match(arrange({ ...song, sections: { A: { ...song.sections.A, dyn: { a: '| p:8 loud:8 | - | - | - |' } } } }).repairs[0], /bar 1: bad dynamic "loud:8"/);
});

test('a bar filled out with rest ends its last note, and a held note ends with the section its line was repeated to fill', () => {
  const [c, d] = parseLine('| C4:4 | -:4 D4:12 |', { lenient: true }).events;
  assert.deepEqual([c.step, c.steps, d.step], [0, 4, 20]);
  const song = {
    bpm: 120, form: ['A', 'B'], instruments: { i: { type: 'va' } }, parts: { p: { inst: 'i', humanize: 0 } },
    sections: { A: { bars: 3, parts: { p: '| C4:16 | -:16 |' } }, B: { bars: 1, parts: { p: '| D4:16 |' } } },
  };
  const arr = arrange(song), last = arr.parts.p.events.filter((e) => e.midi === 60).at(-1);
  assert.deepEqual([last.t, last.dur], [4, 2], 'the third bar only: section A ends at 6 seconds');
  assert.equal(arr.repairs.length, 1);
});

test('chords and arpeggios fill bars they do not divide evenly', () => {
  assert.deepEqual(parseChords('| C G |', 3).chords.map((c) => [c.step, c.steps]), [[0, 2], [2, 1]]);
  assert.equal(arpLine('| C:3 G:5 |', { lo: 'C4', hi: 'C5', notes: 3, pattern: [0], rate: 2, spb: 8 }), '| E4:2 E4 D4:2 D4:2 D4 |', 'the last note of a chord is as long as the chord has left');
});

test('in compound meters the critic checks a bass on each half of the bar, or on the first beat of nine', () => {
  const bass = (meter, grid, bar) => critic({
    meter, grid, bpm: 90, form: ['A'], instruments: { i: { type: 'va' } }, parts: { bass: { inst: 'i', role: 'bass' } },
    sections: { A: { bars: 2, chords: '| C | C |', parts: { bass: `| ${bar} | ${bar} |` } } },
  }).warnings.filter((w) => /chord tones/.test(w)).length;
  assert.equal(bass([6, 8], 12, 'C2:6 F#2:6'), 1, 'F# over C through the second half');
  assert.equal(bass([6, 8], 12, 'C2:4 F#2:2 G2:4 F#2:2'), 0, 'passing notes between them');
  assert.equal(bass([12, 8], 24, 'C2:12 F#2:12'), 1);
  assert.equal(bass([12, 8], 24, 'C2:6 F#2:6 G2:6 F#2:6'), 0, 'the second and fourth of four beats may pass, as in 4/4');
  assert.equal(bass([9, 8], 18, 'C2:6 F#2:6 A#2:6'), 0, 'as in 3/4');
  assert.equal(bass([3, 4], 12, 'C2:4 F#2:8'), 0);
});

test('a number of the mix that is none stops the song and says which, before anything plays', () => {
  const song = (part = {}, more = {}) => ({ bpm: 120, form: ['A'], instruments: { s: 'flute' }, parts: { a: { inst: 's', sends: { room: -9 }, ...part } }, buses: { room: { type: 'reverb', rt60: 1, ...more } }, sections: { A: { bars: 1, parts: { a: '| C5:16 |' } } } });
  assert.deepEqual(arrange(song()).errors, []);
  assert.deepEqual(arrange(song({ gain: -Infinity })).errors, [], 'silence is a level');
  assert.match(arrange(song({ gain: '-6 dB' })).errors[0], /part a: gain is "-6 dB": it has to be a number/);
  assert.match(arrange(song({ sends: { room: 'wet' } })).errors[0], /part a: its send to room is "wet"/);
  assert.match(arrange(song({}, { rt60: 0 })).errors[0], /bus room: rt60 is 0: it has to be a number above 0/);
  assert.match(arrange(song({ fx: [['eq', [['peak', 1000, 0, 3]]]] })).errors[0], /part a: eq: the q of band 1 is 0/);
});

test('hairpins: to the next level, or a level up (or down) and a sudden mark; a cell with nothing in it changes nothing', () => {
  const at = (dyn, bars = 4) => {
    const arr = arrange({ bpm: 60, grid: 4, phrasing: 0, form: ['A'], instruments: { s: { type: 'va' } }, parts: { a: { inst: 's' } }, sections: { A: { bars, parts: { a: '| C4:4 |' }, dyn: { a: dyn } } } });
    assert.deepEqual(arr.errors, []);
    return Array.from({ length: bars * 2 }, (_, k) => +arr.parts.a.levelRaw(2 * k).toFixed(2));
  };
  const [pp, p, mp, mf, f] = [0.2, 0.32, 0.45, 0.6, 0.78];
  assert.deepEqual(at('| p< | - | f | - |'), [p, 0.43, 0.55, 0.66, f, f, f, f].map((x, i) => at('| p< | - | f | - |')[i]));
  const sub = at('| p< | p | - | - |');
  assert.ok(sub[1] > p + 0.05 && sub[2] === p, `a crescendo to a subito piano: ${sub}`);
  const swell = at('| p< | > | p | - |');
  assert.deepEqual([swell[0], swell[2], swell[4]], [p, mp, p]);
  const down = at('| f> | f | - | - |');
  assert.ok(down[1] < f - 0.05 && down[2] === f);
  assert.deepEqual(at('| mf | - | - | p |'), [mf, mf, mf, mf, mf, mf, p, p], 'no slide through empty bars');
  assert.deepEqual(at('| p< | < | f | - |'), at('| p< | - | f | - |'), 'written again, it goes on');
  assert.equal(at('| pp< | - | - | - |')[2], p, 'with nothing after it, a level by the end of its bar');
  assert.ok(pp < p);
});
