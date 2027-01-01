// The finer points of notation, each with its own score in test/scores/notation/ (made by
// tools/make_notation_scores.mjs): shared percussion staves, harmonics, glissandi, ornaments and arpeggio marks,
// "a 2" and "1." in shared staves, breath marks and caesuras, cue notes against small print, fermatas that hold
// only their note, and the optional expression model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importMusicXML } from '../engine/musicxml.mjs';
import { arrange, midiToName } from '../engine/score.mjs';

const score = (n) => readFileSync(new URL(`./scores/notation/${n}.musicxml`, import.meta.url));
const imp = async (n, o = {}) => (await importMusicXML(score(n), o)).song;
const sec = (song) => Object.values(song.sections)[0];
const still = (song) => ({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) });

test('a shared percussion staff: each note plays its own instrument (by name, or by its General MIDI number)', async () => {
  assert.equal(sec(await imp('percussion')).parts.perc, '| bd sd cym tri |');
});

test('harmonics: a natural one plays as written, an artificial one two octaves over its stopped note; both marked *', async () => {
  assert.equal(sec(await imp('harmonics')).parts.vns, '| E5:2* A6:2* |');
});

test('glissandi: a harp runs the white keys, a violin slides chromatically, in the time of the first note', async () => {
  const s = sec(await imp('glissando'));
  assert.equal(s.parts.hp, '| C4:2 D4:2_ E4:2_ F4:2_ G4:2_ A4:2_ B4:4_ C5:16 |');
  assert.equal(s.parts.vns, '| A4 Bb4_ B4_ C5_ C#5_ D5_ Eb5:2_ E5:8 E5:16 |');
});

test('ornaments on the key\'s neighbours: mordent, inverted mordent, turn; an arpeggio mark rolls its chord (&)', async () => {
  const song = await imp('ornaments');
  const s = sec(song);
  assert.equal(s.parts.fl, '| B4 A4_ B4:10_ G4 A4_ G4:10_ F#5 E5_ D5_ E5:21_ |', 'G major: the turn above E is F sharp; at 60 a quarter, a twelfth of it is quick');
  assert.equal(s.parts.hp, '| [C4 E4 G4 C5]:48& |');
  // the rolled chord: each note 35 ms after the one below, all ending together
  const hp = arrange(still(song)).parts.hp.events.sort((a, b) => a.midi - b.midi);
  assert.deepEqual(hp.map((e) => +(e.t * 1000).toFixed(1)), [0, 35, 70, 105]);
  assert.ok(Math.abs(hp[0].t + hp[0].dur - (hp[3].t + hp[3].dur)) < 1e-9);
});

test('two flutes on one staff: a chord splits, "a 2" doubles, "1." and "2." each play alone', async () => {
  const song = await imp('a2');
  assert.deepEqual(sec(song).parts, { fl: '| G5 D5 C5 . |', fl_2: '| E5 D5 . B4 |' });
  assert.ok(song.parts.fl_2.pan !== song.parts.fl.pan, 'the second player sits beside the first');
});

test('a breath mark takes the end of its note; a caesura also stops the music there (a hold)', async () => {
  const song = await imp('breath');
  const s = sec(song);
  assert.equal(s.parts.ob, '| C5:6 .:2 D5:3 . E5:4 |');
  assert.equal(s.hold, '| 11:1*3 |');
  const ev = arrange(still(song)).parts.ob.events;
  // at 60 BPM: the caesura's sixteenth-note gap lasts three sixteenths, so E5 comes 0.5 s later than written
  assert.deepEqual(ev.map((e) => +e.t.toFixed(4)), [0, 2, 3.5]);
});

test('cue notes are not played; small-printed notes are', async () => {
  assert.deepEqual(Object.values((await imp('cue')).sections).map((s) => s.parts.cl).join(' '), '| C5:4 | .:4 | D5:2 E5:2 |');
});

test('a fermata holds its own note (and what sounds with it), not its whole bar', async () => {
  const song = await imp('fermata');
  const s = sec(song);
  assert.equal(s.hold, '| 3:1*2 | - |');
  assert.equal(s.tempo, '| 60 | 60 |');
  const arr = arrange(still(song));
  const vn = arr.parts.vns.events;
  assert.deepEqual(vn.map((e) => +e.t.toFixed(4)), [0, 1, 2, 3, 5], 'F5 is held for two beats; G5 comes after it');
  assert.equal(+arr.parts.vcs.events[0].dur.toFixed(4), 5, 'the cello\'s whole note lasts through the hold');
});

test('hold lines in the score: steps stretched, bars longer, every later note later', () => {
  const song = {
    bpm: 60, meter: [4, 4], grid: 4, instruments: { s: { type: 'va' } }, parts: { a: { inst: 's' } },
    sections: { A: { bars: 2, hold: '| 1:2*1.5 | - |', parts: { a: '| C4 D4 E4 F4 | G4:4 |' } } }, form: ['A'],
  };
  const arr = arrange(song);
  assert.deepEqual(arr.errors, []);
  assert.deepEqual(arr.parts.a.events.map((e) => e.t), [0, 1, 2.5, 4, 5]);
  assert.equal(arr.duration, 9);
  assert.match(arrange({ ...song, sections: { A: { ...song.sections.A, hold: '| 1:2x2 | - |' } } }, { strict: true }).errors[0], /can't read "1:2x2"/);
  assert.match(arrange({ ...song, sections: { A: { ...song.sections.A, hold: '| - |' } } }, { strict: true }).errors[0], /hold: 1 bars, section has 2/);
});

test('the expression model (an option): phrase rubato and agogic accents', async () => {
  const fx = readFileSync(new URL('./scores/features.musicxml', import.meta.url));
  const plain = (await importMusicXML(fx)).song, expr = (await importMusicXML(fx, { expression: true })).song;
  const tempos = (s) => s.form.map((n) => s.sections[n].tempo).join(' ');
  assert.notEqual(tempos(expr), tempos(plain));
  assert.match(tempos(expr), /122\.4/, 'the second bar of a phrase moves on (2%)');
  const holds = Object.values(expr.sections).map((s) => s.hold ?? '').join(' ');
  assert.match(holds, /\*1\.12/, 'the phrase\'s highest note is held 12% longer');
  assert.ok(arrange(expr).duration > arrange(plain).duration);
});

test('pedal marks: a pedal line; a key let go with a change is damped, a held one rings to the next change', async () => {
  const song = await imp('pedal');
  assert.equal(sec(song).pedal, '| P:2 P:2 | .:2 U:2 |');
  const arr = arrange(still(song));
  assert.deepEqual(arr.pedal.map((p) => `${p.type}@${p.t}`), ['P@0', 'P@2', 'U@6']);
  // at 60 BPM: C4 (released at 1) rings to the change at 2; E4, let go with the change, stops at once; G4 and C5 ring
  // to the lift at 6
  assert.deepEqual([1, 2, 3, 4].map((t) => arr.damperAt(t)), [2, 2, 6, 6]);
});

test('playing techniques from words and marks: sul pont., spiccato, col legno and ord. on strings, flz. on a flute', async () => {
  const s = sec(await imp('techniques'));
  assert.equal(s.parts.vn, '| A4%pont B4^%spicc C5%legno D5 |');
  assert.equal(s.parts.fl, '| A5:2%flz G5:2 |');
});

// Small scores written here: bars of notes with their marks
const note = (name, quarters, { tie = '', marks = '', orn = '', art = '', chord = false, unpitched = false, direction = '', grace = false, voice = 1 } = {}) => {
  const [, step, alter, octave] = /^([A-G])([#b]?)(\d)$/.exec(name), pitch = unpitched ? `<unpitched><display-step>${step}</display-step><display-octave>${octave}</display-octave></unpitched>` : `<pitch><step>${step}</step>${alter ? `<alter>${alter === '#' ? 1 : -1}</alter>` : ''}<octave>${octave}</octave></pitch>`;
  const not = `${marks}${orn && `<ornaments>${orn}</ornaments>`}${art && `<articulations>${art}</articulations>`}`;
  return `${direction}<note>${chord ? '<chord/>' : ''}${grace ? '<grace/>' : ''}${pitch}${grace ? '' : `<duration>${quarters * 24}</duration>`}${tie.split(' ').filter(Boolean).map((t) => `<tie type="${t}"/>`).join('')}<voice>${voice}</voice>${not && `<notations>${not}</notations>`}</note>`;
};
const says = (x, more = '') => `<direction><direction-type>${x}</direction-type>${more}</direction>`, level = (x) => says(`<dynamics><${x}/></dynamics>`), wedge = (t) => says(`<wedge type="${t}"/>`), slur = (t) => `<slur type="${t}" number="1"/>`;
const written = (parts, quarter = 60) => `<score-partwise><part-list>${parts.map(([name], i) => `<score-part id="P${i + 1}"><part-name>${name}</part-name></score-part>`).join('')}</part-list>${parts.map(([, ...bars], i) => `<part id="P${i + 1}">${bars.map((b, k) => `<measure number="${k + 1}">${k ? '' : `<attributes><divisions>24</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${i ? '' : says(`<metronome><beat-unit>quarter</beat-unit><per-minute>${quarter}</per-minute></metronome>`)}`}${b}</measure>`).join('')}</part>`).join('')}</score-partwise>`;
const read = async (parts, quarter, opt) => (await importMusicXML(written(parts, quarter), { log: () => {}, ...opt })).song;
const line = (song, p) => song.form.map((n) => song.sections[n].parts[p] ?? '-').join(' ').replaceAll('| |', '|');
const dyn = (song, p) => song.form.map((n) => song.sections[n].dyn[p] ?? '-').join(' ').replaceAll('| |', '|');

test('a slur joins every note after its first; dashes and dots under it set the notes apart; a small note\'s slur is its own', async () => {
  const s = (t) => ({ marks: slur(t) });
  const song = await read([['Oboe', note('C5', 1, s('start')) + note('D5', 1) + note('E5', 1, s('stop')) + note('F5', 1), note('C5', 1, { marks: slur('start'), art: '<tenuto/>' }) + note('C5', 1, { art: '<tenuto/>' }) + note('C5', 2, { marks: slur('stop'), art: '<staccato/>' }),
    note('C5', 2) + note('B4', 0, { grace: true, marks: slur('start') }) + note('C5', 2, s('stop'))]]);
  assert.equal(line(song, 'ob'), '| C5 D5_ E5_ F5 | C5 C5 C5:2^_ | C5:2 {B4}C5:2 |');
});

test('a hairpin runs from where it opens to where it closes, under one note too, and to the level written within a beat of its end', async () => {
  const song = await read([['Violin', level('p') + wedge('crescendo') + note('A4', 4) + wedge('stop'), level('f') + note('A4', 2) + wedge('diminuendo') + note('B4', 1) + wedge('stop') + note('C5', 1), level('p') + note('A4', 4),
    wedge('crescendo') + note('A4', 2) + wedge('stop') + note('A4', 2)]]);
  assert.equal(dyn(song, 'vns'), '| p< | f:2 >:2 | p | <:2 mp:2 |', 'the last one has nothing to lead to: a level up');
  // "cresc. - - -": the words' dashes are its length
  const dashes = await read([['Violin', level('p') + says('<words>cresc.</words>') + says('<dashes type="start" number="1"/>') + note('A4', 2) + says('<dashes type="stop" number="1"/>') + note('A4', 2), note('A4', 4)]]);
  assert.equal(dyn(dashes, 'vns'), '| p<:2 mp:2 | - |');
  // one left open in a part is not closed by another's
  const two = await read([['Violins', level('p') + wedge('crescendo') + note('A4', 4), level('f') + note('A4', 4)], ['Violas', level('f') + note('A3', 2) + wedge('stop') + note('A3', 2), note('A3', 4)]]);
  assert.equal(dyn(two, 'va'), '| f | - |');
});

test('a part whose rests are left out, or whose bar is a hair too long, stays in step with the others', async () => {
  const song = await read([['Flute', note('C5', 4), note('D5', 4), note('E5', 4)], ['Oboe', note('C5', 3), note('D5', 4.25), note('E5', 4)]]);
  const arr = arrange(still(song));
  assert.deepEqual(Object.values(arr.parts).map((p) => p.events.filter((e) => e.midi === 76).map((e) => e.t)), [[8], [8]]);
});

test('a chord\'s tied notes are held and the others struck; a section\'s players divide between its lines', async () => {
  const chord = (names, ties) => names.map((n, i) => note(n, 4, { tie: ties[i], chord: i > 0 })).join('');
  const song = await read([['Violins', chord(['C4', 'E4', 'G4'], ['start', 'start', '']), chord(['C4', 'E4', 'A4'], ['stop', 'stop', ''])]]);
  assert.deepEqual([line(song, 'vn'), line(song, 'vnb')], ['| [C4 E4]:4 | -:4 |', '| G4:4 | A4:4 |']);
  assert.equal(song.parts.vnb.divides, 'vn');
  const ev = Object.values(arrange(still(song)).parts).flatMap((p) => p.events);
  assert.deepEqual(ev.map((e) => e.cn), [3, 3, 3, 3], 'a third of them on each note');
  assert.equal(new Set(ev.slice(0, 3).map((e) => e.place)).size, 3);
  // two flutes on one staff: the tied note stays with its player
  const flutes = await read([['Flutes 1.2', chord(['E5', 'G5'], ['start', '']), chord(['E5', 'A5'], ['stop', ''])]]);
  assert.deepEqual([line(flutes, 'fl'), line(flutes, 'fl_2')], ['| G5:4 | A5:4 |', '| E5:4 | -:4 |']);
});

test('a trill goes on over its ties and as far as its line, with the accidental over it, about twelve notes a second', async () => {
  const tr = (more = '') => ({ orn: `<trill-mark/>${more}` }), start = '<wavy-line type="start" number="1"/>', stop = '<wavy-line type="stop" number="1"/>';
  const trill = async (bars, quarter) => arrange(still(await read([['Flute', ...bars]], quarter))).parts.fl.events;
  const long = await trill([note('B4', 4, { tie: 'start', ...tr(start) }), note('B4', 4, { tie: 'stop', orn: stop })]);
  assert.ok(long.filter((e) => e.t >= 4).length > 20 && long.every((e, i) => i === 0 || e.art.includes('_')), 'two bars of it, in one breath');
  const ended = await trill([note('B4', 4, { tie: 'start', ...tr(start + stop) }), note('B4', 4, { tie: 'stop' })]);
  assert.deepEqual(ended.filter((e) => e.t >= 4 - 1e-6).map((e) => [e.midi, e.dur, e.art]), [[71, 4, '_']], 'then the note under it is held');
  assert.deepEqual([...new Set((await trill([note('B4', 4, tr('<accidental-mark placement="above">sharp</accidental-mark>'))])).map((e) => e.midi))], [73, 71], 'B with C sharp');
  for (const quarter of [40, 60, 120, 200]) {
    const ev = await trill([note('B4', 4, tr())], quarter), rate = 1 / ev[0].dur;
    assert.ok(rate > 9.5 && rate < 15, `${rate.toFixed(1)} notes a second at ${quarter}`);
    assert.equal(ev.at(-1).midi, 71, 'it ends on its own note');
  }
  const sign = await trill([note('B4', 4, { art: '<other-articulation smufl="ornamentTrill"/>' })]);
  assert.ok(sign.length > 20, 'a trill written as a sign of the music font');
});

test('a two-note tremolo alternates, and a roll ends where its marks do, on a stroke', async () => {
  const orn = (type, marks = 3) => ({ orn: `<tremolo type="${type}">${marks}</tremolo>` });
  const strings = await read([['Violins', note('C4', 2, orn('start', 2)) + note('E4', 2, orn('stop', 2))]]);
  assert.equal(line(strings, 'vn'), '| C4 E4_ C4_ E4_ C4_ E4_ C4_ E4_ C4_ E4_ C4_ E4_ C4_ E4_ C4_ E4_ |', 'sixteenths');
  const fast = arrange(still(await read([['Violins', note('C4', 2, orn('start')) + note('E4', 2, orn('stop'))]]))).parts.vn.events;
  assert.ok(fast.length >= 40 && fast.length <= 60, `${fast.length} notes in 4 s`);
  const timp = await read([['Timpani', note('C3', 4, { tie: 'start', ...orn('single') }), note('C3', 4, { tie: 'start stop', ...orn('single') }), note('C3', 4, { tie: 'stop' })]]);
  assert.equal(line(timp, 'timp'), '| C3:4~ | -:4 | C3:4 |');
  const line2 = await read([['Timpani', note('C3', 4, { tie: 'start', orn: '<trill-mark/><wavy-line type="start" number="1"/>' }), note('C3', 4, { tie: 'stop', orn: '<wavy-line type="stop" number="1"/>' })]]);
  assert.equal(line(line2, 'timp'), '| C3:4~ | -:4 |', 'its line goes to the end');
  const crash = await read([['Cymbals', note('C5', 4, { tie: 'start', unpitched: true }), note('C5', 4, { tie: 'stop', unpitched: true })]]);
  assert.equal(line(crash, 'perc'), '| cym:4 | -:4 |', 'left to ring, not struck twice');
});

test('a harp glissando runs over the notes of its key', async () => {
  const gliss = (t) => ({ marks: `<glissando type="${t}" number="1"/>` });
  const xml = written([['Harp', note('D4', 2, gliss('start')) + note('D5', 2, gliss('stop'))]]).replace('<fifths>0</fifths>', '<fifths>2</fifths>');
  const ev = arrange(still((await importMusicXML(xml, { log: () => {} })).song)).parts.hp.events;
  assert.deepEqual(ev.map((e) => e.midi), [62, 64, 66, 67, 69, 71, 73, 74], 'D major: F sharp and C sharp');
});

test('a key that two voices of a part share is struck once, by the longer of them', async () => {
  const song = await read([['Piano', note('C5', 2, { voice: 1 }) + note('D5', 2, { voice: 1 }) + '<backup><duration>96</duration></backup>' + ['C5', 'G4', 'E4', 'G4'].map((n) => note(n, 1, { voice: 2 })).join('')]]);
  const ev = Object.values(arrange(still(song)).parts).flatMap((p) => p.events).map((e) => [e.t, e.midi, e.dur]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  assert.deepEqual(ev, [[0, 72, 2], [1, 67, 1], [2, 64, 1], [2, 74, 2], [3, 67, 1]]);
  // two flutes are two players
  const two = await read([['Flute', note('C5', 2, { voice: 1 }) + note('D5', 2, { voice: 1 }) + '<backup><duration>96</duration></backup>' + ['C5', 'G4', 'E4', 'G4'].map((n) => note(n, 1, { voice: 2 })).join('')]]);
  assert.equal(Object.values(arrange(still(two)).parts).flatMap((p) => p.events).filter((e) => e.t === 0 && e.midi === 72).length, 2);
});
