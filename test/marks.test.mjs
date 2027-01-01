// Marks that the plain case gets right and the next case does not: at a repeat's bar line, over a section of the song, on the
// second note of a tie, on a chord, on a rest. Each was found by reading scores made for the purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { importMusicXML } from '../engine/musicxml.mjs';
import { importABC, importABCBook } from '../engine/abc.mjs';
import { importKern } from '../engine/kern.mjs';
import { exportMidi, importMidi, parseMidi } from '../engine/midi.mjs';
import { arrange, critic, midiToName } from '../engine/score.mjs';
import { excerpt } from '../engine/excerpt.mjs';

// ---- small scores: n('C5', 4, { tie, chord, voice, marks }) is a note of four quarters of a quarter note
const n = (p, d, { tie = [], chord = false, voice = 1, marks = '' } = {}) => {
  const [, step, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(p) ?? [];
  const pitch = step ? `<pitch><step>${step}</step>${sign ? `<alter>${sign === '#' ? 1 : -1}</alter>` : ''}<octave>${octave}</octave></pitch>` : `<rest${p === 'bar' ? ' measure="yes"' : ''}/>`;
  return `<note>${chord ? '<chord/>' : ''}${pitch}<duration>${d}</duration>${[tie].flat().map((t) => `<tie type="${t}"/>`).join('')}<voice>${voice}</voice>${marks ? `<notations>${marks}</notations>` : ''}</note>`;
};
const line = (...names) => names.map((p) => n(p, 4)).join('');
const direction = (x) => `<direction><direction-type>${x}</direction-type></direction>`;
const pedal = (type) => direction(`<pedal type="${type}" line="yes"/>`), wedge = (type) => direction(`<wedge type="${type}"/>`), level = (d) => direction(`<dynamics><${d}/></dynamics>`);
const edge = (side, { repeat, ending, type } = {}) => `<barline location="${side}">${ending ? `<ending number="${ending}" type="${type}"/>` : ''}${repeat ? `<repeat direction="${repeat}"/>` : ''}</barline>`;
const attributes = ({ time = '4/4', fifths = 0 } = {}) => `<attributes><divisions>4</divisions><key><fifths>${fifths}</fifths></key><time><beats>${time.split('/')[0]}</beats><beat-type>${time.split('/')[1]}</beat-type></time></attributes>`;
const file = (parts) => `<?xml version="1.0"?><score-partwise version="3.1"><part-list>${parts.map((p, i) => `<score-part id="P${i + 1}"><part-name>${p.name}</part-name></score-part>`).join('')}</part-list>${parts.map((p, i) => `<part id="P${i + 1}">${p.bars.map((b, k) => `<measure number="${k + 1}">${k ? '' : attributes(p)}${b}</measure>`).join('')}</part>`).join('')}</score-partwise>`;
const read = (parts, opt = {}) => importMusicXML(file(parts), { title: 'A test', tempo: 60, ...opt });
const abc = (body, { K = 'C', M = '4/4', name = 'Flute', head = '', ...opt } = {}) => importABC(`X:1\n${head}M:${M}\nL:1/4\nQ:1/4=60\nK:${K}\nV:1 name="${name}"\n${body}\n`, { title: 'A test', ...opt });
// what sounds in a lane: [beat from the start, note, beats, articulation], at a beat a second, as written
const still = (song) => arrange({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) });
const r2 = (x) => Math.round(x * 100) / 100;
const played = ({ song }, lane = null) => {
  const arr = still(song);
  assert.deepEqual([arr.errors, arr.repairs], [[], []]);
  return arr.parts[lane ?? Object.keys(arr.parts)[0]].events.sort((a, b) => a.t - b.t || a.midi - b.midi).map((e) => [r2(e.t), e.midi == null ? e.drum : midiToName(e.midi), r2(e.dur), e.art].filter((x) => x !== ''));
};

test('at a repeat\'s bar line a pedal comes up and a hairpin ends, each time round', async () => {
  const song = async (marks) => (await read([{ name: 'Piano', bars: [edge('left', { repeat: 'forward' }) + line('C4', 'D4', 'E4', 'F4'), marks(line('G4', 'B4', 'D5', 'G5')) + edge('right', { repeat: 'backward' }), line('C5', 'C5', 'C5', 'C5')] }])).song;
  const arr = still(await song((notes) => pedal('start') + notes + pedal('stop')));
  assert.deepEqual(arr.pedal.map((p) => [p.type, Math.round(p.t)]), [['P', 4], ['U', 8], ['P', 12], ['U', 16]]);
  // pressed on every first beat and lifted at every bar line: it is down again as the music returns
  const twice = abc('|: !ped!c4 !ped-up!| !ped!d4 !ped-up!:|', { name: 'Piano' });
  assert.deepEqual([0, 4, 8, 12].map((t) => still(twice.song).damperAt(t + 1) > t + 3.9), [true, true, true, true]);
  // pressed and lifted on one beat, it is up; lifted and pressed there, whichever is written first, it is a change
  const foot = (type) => `<direction><direction-type><pedal type="${type}"/></direction-type></direction>`, ends = async (...marks) => {
    const [a, b, c] = marks.map((list) => list.map(foot).join('')), { song } = await read([{ name: 'Piano', bars: [a + n('C5', 4) + b + n('D5', 4) + c + n('E5', 8), n('bar', 16)] }]);
    return still(song).pedal.map((p) => p.type).join('');
  };
  assert.deepEqual([await ends(['start', 'stop'], [], []), await ends(['start'], ['start', 'stop'], ['stop']), await ends(['start'], ['stop', 'start'], ['stop'])], ['U', 'PPU', 'PPU']); // (P on a pedal that is down: changed)
  const loud = still(await song((notes) => level('p') + wedge('crescendo') + notes + wedge('stop'))).parts.pno, at = (t) => loud.levelRaw(t);
  assert.ok(at(7.9) > at(4.1) + 0.1 && at(15.9) > at(12.1) + 0.1, 'it grows both times');
  assert.ok(Math.abs(at(16.5) - at(19.5)) < 1e-6, 'and goes no further in the bar after');
});

test('a note tied into a first ending is tied into the second too, and back to where a repeat begins', async () => {
  const both = await read([{ name: 'Flute', bars: [
    edge('left', { repeat: 'forward' }) + n('C5', 8) + n('D5', 8, { tie: 'start' }),
    edge('left', { ending: 1, type: 'start' }) + n('D5', 8, { tie: 'stop' }) + n('E5', 8) + edge('right', { ending: 1, type: 'stop', repeat: 'backward' }),
    edge('left', { ending: 2, type: 'start' }) + n('D5', 8, { tie: 'stop' }) + n('F5', 8) + edge('right', { ending: 2, type: 'discontinue' })] }]);
  assert.deepEqual(played(both), [[0, 'C5', 2], [2, 'D5', 4], [6, 'E5', 2], [8, 'C5', 2], [10, 'D5', 4], [14, 'F5', 2]]);
  const back = await read([{ name: 'Flute', bars: [edge('left', { repeat: 'forward' }) + n('D5', 8, { tie: 'stop' }) + n('C5', 8), n('E5', 8) + n('D5', 8, { tie: 'start' }) + edge('right', { repeat: 'backward' }), n('G5', 16)] }]);
  assert.deepEqual(played(back).map(([t, p, d]) => [t, p, d]), [[0, 'D5', 2], [2, 'C5', 2], [4, 'E5', 2], [6, 'D5', 4], [10, 'C5', 2], [12, 'E5', 2], [14, 'D5', 2], [16, 'G5', 4]]);
  // held over the sign where the repeat begins: as it returns, tied to the note before or struck
  assert.deepEqual(played(abc('c2 d2- |: d2 d2- :| d2 f2 |]')), [[0, 'C5', 2], [2, 'D5', 4], [6, 'D5', 4], [10, 'D5', 4], [14, 'F5', 2]]);
  assert.deepEqual(played(abc('c2 d2- |: d2 e2 :| d2 f2 |]')), [[0, 'C5', 2], [2, 'D5', 4], [6, 'E5', 2], [8, 'D5', 2], [10, 'E5', 2], [12, 'D5', 2], [14, 'F5', 2]]);
  // two voices in unison, tied into both endings
  const two = await read([{ name: 'Violins', bars: [1, 2].map((voice) => n('C5', 8, { voice }) + n('D5', 8, { tie: 'start', voice })).join('<backup><duration>16</duration></backup>') }].map((p) => ({ ...p, bars: [
    edge('left', { repeat: 'forward' }) + p.bars,
    edge('left', { ending: 1, type: 'start' }) + [1, 2].map((voice) => n('D5', 8, { tie: 'stop', voice }) + n('E5', 8, { voice })).join('<backup><duration>16</duration></backup>') + edge('right', { ending: 1, type: 'stop', repeat: 'backward' }),
    edge('left', { ending: 2, type: 'start' }) + [1, 2].map((voice) => n('D5', 8, { tie: 'stop', voice }) + n('F5', 8, { voice })).join('<backup><duration>16</duration></backup>') + edge('right', { ending: 2, type: 'discontinue' })] })));
  for (const lane of Object.values(still(two.song).parts)) for (const e of lane.events) assert.ok(r2(e.dur) === (midiToName(e.midi) === 'D5' ? 4 : 2), `${midiToName(e.midi)} at ${e.t} lasts ${e.dur}`);
});

test('a hairpin over several sections goes one way all along, and an excerpt that starts inside it starts at its level there', async () => {
  const bars = Array.from({ length: 10 }, (_, k) => (k === 1 ? level('p') + wedge('crescendo') : '') + (k === 8 ? wedge('stop') + level('f') : '') + line('C5', 'C5', 'C5', 'C5'));
  const { song } = await read([{ name: 'Violins', bars }]), lane = Object.keys(song.parts)[0], part = still(song).parts[lane];
  const levels = Array.from({ length: 28 }, (_, i) => part.levelRaw(4 + i + 0.5));
  for (let i = 1; i < levels.length; i++) assert.ok(levels[i] > levels[i - 1] && levels[i] - levels[i - 1] < 0.04, `beat ${i + 1}: ${levels[i - 1]} to ${levels[i]}`);
  const cut = still(excerpt(song, { bars: [6, 9] })).parts[lane];
  assert.ok(Math.abs(cut.levelRaw(0.5) - part.levelRaw(20.5)) < 0.03, `${cut.levelRaw(0.5)} where the whole has ${part.levelRaw(20.5)}`);
});

test('no chord is silence: before the first symbol, and under N.C.', () => {
  const r = abc('c2 d2 | "Am"e4 | "N.C."f4 | "G"g4 |]');
  const secs = Object.values(r.song.sections);
  assert.match(secs[0].chords, /^\| \.(:\d+)? \| Am(:\d+)? \| \.(:\d+)? \| G(:\d+)? \|$/);
  const arr = still(r.song), acc = Object.entries(arr.parts).filter(([k]) => k !== 'fl').flatMap(([, p]) => p.events);
  assert.ok(acc.length > 0 && acc.every((e) => (e.t > 3.99 && e.t < 8) || e.t > 11.99), 'the accompaniment plays in the second bar and the fourth');
  assert.deepEqual(critic(r.song).warnings.filter((w) => !/identical/.test(w)), []);
});

test('repeats after an ending with no bracket, and at the start of each movement', async () => {
  const order = async (bars) => (await read([{ name: 'Flute', bars: bars.map(([p, ...edges]) => edges.filter((x) => /left/.test(x)).join('') + n(p, 16) + edges.filter((x) => /right/.test(x)).join('')) }])).song;
  const letters = (song) => played({ song }).map(([, p]) => p[0]).join('');
  // the second ending has no bracket of its own; the next strain is repeated all the same
  assert.equal(letters(await order([['C5', edge('left', { repeat: 'forward' })], ['D5', edge('left', { ending: 1, type: 'start' }), edge('right', { ending: 1, type: 'stop', repeat: 'backward' })], ['E5'], ['F5', edge('left', { repeat: 'forward' }), edge('right', { repeat: 'backward' })], ['G5']])), 'CDCEFFG');
  // the next repeat may begin with a second ending, and then goes back to it
  assert.equal(letters(await order([['C5', edge('left', { repeat: 'forward' })], ['D5', edge('left', { ending: 1, type: 'start' }), edge('right', { ending: 1, type: 'stop', repeat: 'backward' })], ['E5', edge('left', { repeat: 'forward', ending: 2, type: 'start' }), edge('right', { ending: 2, type: 'discontinue' })], ['F5', edge('right', { repeat: 'backward' })], ['G5']])), 'CDCEFEFG');
  // a thick bar line between a repeat's sign and its endings begins nothing
  const C = ['C5', edge('left', { repeat: 'forward' })], D = ['D5', '<barline location="right"><bar-style>light-heavy</bar-style></barline>'];
  assert.equal(letters(await order([C, D, ['E5', edge('left', { ending: 1, type: 'start' }), edge('right', { ending: 1, type: 'stop', repeat: 'backward' })], ['F5', edge('left', { ending: 2, type: 'start' }), edge('right', { ending: 2, type: 'discontinue' })]])), 'CDECDF');
  // ABC's thick bar line that opens one
  assert.equal(played(abc('C4 | D4 [|: E4 | F4 :|] G4 |]')).map(([, p]) => p[0]).join(''), 'CDEFEFG');
});

test('a correction moves the whole of a tied note, by where it is struck, and a moved note\'s trill keeps to its key', async () => {
  const tied = [{ name: 'Flute', bars: [n('C5', 8) + n('G5', 8, { tie: 'start' }), n('G5', 8, { tie: 'stop' }) + n('G5', 8)] }];
  const fixed = async (rule) => played(await read(tied, { transpose: { Flute: [rule] } })).map(([, p, d]) => [p, d]);
  assert.deepEqual(await fixed({ bars: '1', notes: 'G5', by: 1 }), [['C5', 2], ['G#5', 4], ['G5', 2]].map(([p, d]) => [p === 'G#5' ? midiToName(80) : p, d]));
  assert.deepEqual(await fixed({ bars: '2', notes: 'G5', by: 1 }), [['C5', 2], ['G5', 4], [midiToName(80), 2]], 'the tied half of bar 2 was struck in bar 1');
  // a slur taken for a tie: the second note is cut off, moved and struck
  assert.deepEqual(await fixed({ bars: '2', notes: 'G5', by: 2, cut: true }), [['C5', 2], ['G5', 2], ['A5', 2], ['G5', 2]]);
  // an artificial harmonic is one note: A over E sounds E two octaves up, and a semitone higher F
  const harmonic = '<technical><harmonic><artificial/><base-pitch/></harmonic></technical>', touch = '<technical><harmonic><artificial/><touching-pitch/></harmonic></technical>';
  const flageolet = [{ name: 'Violin', bars: [n('A4', 16, { marks: harmonic }) + n('D5', 16, { chord: true, marks: touch })] }];
  assert.deepEqual([played(await read(flageolet))[0][1], played(await read(flageolet, { transpose: { Violin: [{ bars: '1', by: 1 }] } }))[0][1]], ['A6', 'Bb6']);
  // and a note moved onto the scale is spelt by it: E with a turn in C
  const turned = await read([{ name: 'Flute', bars: [n('F5', 16, { marks: '<ornaments><turn/></ornaments>' })] }], { transpose: { Flute: [{ bars: '1', by: -1 }] } });
  assert.deepEqual(played(turned).map(([, p]) => p), ['F5', 'E5', 'D5', 'E5']);
  // written B flat in F major sounds A flat in E flat major: the note above is B flat, not A
  const upper = (r) => [...new Set(played(r).map(([, p]) => p))].sort();
  const trill = '<ornaments><trill-mark/></ornaments>';
  assert.deepEqual(upper(abc('!trill!B4 |]', { K: 'F', name: 'Clarinet" transpose="-2' })), [midiToName(68), 'Bb4'].sort());
  assert.deepEqual(upper(await read([{ name: 'Flute', fifths: 1, bars: [n('C5', 16, { marks: trill })] }], { transpose: { Flute: -4 } })), [midiToName(68), 'Bb4'].sort());
});

test('ABC: what is marked on the second note of a tie, and an accidental over a tie', () => {
  assert.deepEqual(played(abc('c4 | G4- | !fermata!G4 |]')), [[0, 'C5', 4], [4, 'G4', 12]], 'the held bar lasts twice as long');
  assert.deepEqual(played(abc('G4- | !breath!G2 c2 |]')), [[0, 'G4', 5.5], [6, 'C5', 2]]);
  const trill = played(abc('G4- | !trill!G2 c2 |]'));
  assert.deepEqual([trill[0], trill[1].slice(0, 2), trill.at(-1)], [[0, 'G4', 4], [4, 'A4'], [6, 'C5', 2]]);
  assert.deepEqual(played(abc('!trem!C4- | C z3 |]', { name: 'Timpani' })), [[0, 'C4', 4, '~'], [4, 'C4', 1]], 'a roll ends on a stroke');
  assert.deepEqual(played(abc('!-(!C2 !-)!F2 |]', { name: 'Flute' })).length, 6);
  // and a tie goes on after an ornament, on a drum staff and for a harmonic
  assert.deepEqual(played(abc('!turn!c4- | c2 e2 |]')).slice(-2), [[0.25, 'C5', 5.75, '_'], [6, 'E5', 2]]);
  const kit = still(abc('[C,,^C,]4- | [C,,^C,]4 |]', { name: 'Drum Kit' }).song);
  assert.deepEqual(Object.values(kit.parts).flatMap((p) => p.events.map((e) => [e.drum, r2(e.dur)])), [['k', 8], ['c', 8]]);
  assert.deepEqual(played(abc('!harmonic![A,D]4- | [A,D]4 |]', { name: 'Violin' })).map(([t, p, d]) => [t, p, d]), [[0, 'A5', 8]]);
  // the raised seventh of C minor goes on over the bar line for the tied note, and for no other
  assert.deepEqual(played(abc('c2 =B2- | B2 B2 |]', { K: 'Cm' })), [[0, 'C5', 2], [2, 'B4', 4], [6, 'Bb4', 2]]);
});

test('ABC: a dotted pair after a tie or a rest, lengths of nothing, and keys of many sharps', () => {
  assert.deepEqual(played(abc('c4- | c>d e2 |]')), [[0, 'C5', 5.5], [5.5, 'D5', 0.5], [6, 'E5', 2]]);
  assert.deepEqual(played(abc('c2 z>d |]')), [[0, 'C5', 2], [3.5, 'D5', 0.5]]);
  assert.deepEqual(played(abc('c0/0 d e f |]')).length, 4);
  const scale = (K) => played(abc('G A B c | d e f g |]', { K })).map(([, p]) => p);
  assert.deepEqual(scale('G#m'), [56, 58, 59, 61, 63, 64, 66, 68].map((m) => midiToName(m + 12)), 'five sharps');
  assert.deepEqual(scale('D#m').map((p) => p), [56, 58, 59, 61, 63, 65, 66, 68].map((m) => midiToName(m + 12)), 'six');
  for (const K of ['B-flat major', 'Bb octave=0', 'Bb bass', 'Bbmaj clef=treble']) assert.deepEqual([K, scale(K), abc('c4 |]', { K }).report.warnings], [K, scale('Bb'), []]);
  assert.deepEqual([scale('Bb blues'), scale('C bass'), scale('B flat'), scale('F #m'), scale('Bb-minor')], [scale('Bb'), scale('C'), scale('Bb'), scale('F#m'), scale('Bbm')]);
});

test('a part that only rests does not say how long a bar is', async () => {
  const r = await read([{ name: 'Flute', time: '3/4', bars: [line('C5', 'D5', 'E5'), n('F5', 12)] }, { name: 'Horn', time: '9/8', bars: [n('bar', 18), n('bar', 18)] }]);
  assert.deepEqual(still(r.song).timeline.map((b) => r2(b.t1 - b.t0)), [3, 3]);
  // six eighths beside two quarters: the bars go on as long where only those who count two play (Holst's Mercury)
  const both = await read([{ name: 'Flute', time: '6/8', bars: [n('C5', 12), n('bar', 12), n('D5', 12)] }, { name: 'Harp', time: '2/4', bars: [line('C4', 'D4'), line('E4', 'F4'), line('G4', 'A4')] }]);
  assert.deepEqual(still(both.song).timeline.map((b) => r2(b.t1 - b.t0)), [3, 3, 3]);
  assert.deepEqual(played(both, 'hp').map(([t, , d]) => [t, d]), [0, 1.5, 3, 4.5, 6, 7.5].map((t) => [t, 1.5]));
  const lengths = async (...parts) => still((await read(parts)).song).timeline.map((b) => r2(b.t1 - b.t0));
  // a last rest left out, where notes go on past the shorter meter, into that of a part that rests
  assert.deepEqual(await lengths({ name: 'Flute', bars: [n('C5', 16)] }, { name: 'Trumpet', time: '12/8', bars: [n('G4', 12) + n('G4', 10)] }, { name: 'Violins', time: '12/8', bars: [n('bar', 24)] }), [6]);
  // and where the part with the longer meter ends with the shorter, that is the bar
  assert.deepEqual(await lengths({ name: 'Flute', time: '3/4', bars: [n('bar', 12), line('C5', 'D5', 'E5'), line('C5', 'D5', 'E5')] }, { name: 'Piano', time: '2/2', bars: [line('C4', 'D4', 'E4', 'F4'), line('C4', 'D4', 'E4'), line('C4', 'D4', 'E4')] }), [4, 3, 3]);
});

test('a bar that no part fills, or that all overfill, is played as it is, and named', async () => {
  const flute = (...bars) => [{ name: 'Flute', bars }];
  const r = await read(flute(n('C5', 16), line('D5', 'E5', 'F5'), n('G5', 20), n('C5', 16)));
  assert.match(r.report.warnings.join(), /bar 2 has 3 quarter notes where its meter has 4, bar 3 has 5 quarter notes/);
  // (an upbeat and the bar that gives it back, or two halves of a bar around a repeat sign, are as they should be)
  const whole = await read(flute(n('G4', 4), n('C5', 16), n('D5', 12) + edge('right', { repeat: 'backward' }), n('G4', 4), n('C5', 12)));
  assert.equal(whole.report.warnings, undefined);
  // the piece is as long as its longest part
  assert.equal((await read([{ name: 'Flute', bars: [n('C5', 16)] }, { name: 'Cello', bars: [n('C3', 16), n('G2', 16)] }])).report.bars, 2);
});

test('an ornament on a chord is its top note\'s, and every player\'s where two share a staff; a slide goes from every note', async () => {
  const trill = '<ornaments><trill-mark/></ornaments>', turn = '<ornaments><turn/></ornaments>';
  const chord = (marks) => [n('E4', 16, { marks }) + n('C5', 16, { chord: true })];
  const arr = still((await read([{ name: 'Piano', bars: chord(turn) }])).song), all = Object.values(arr.parts).flatMap((p) => p.events).map((e) => [r2(e.t), midiToName(e.midi)]);
  assert.deepEqual(all.filter(([, p]) => p === 'E4'), [[0, 'E4']]);
  assert.deepEqual(all.filter(([, p]) => p !== 'E4').map(([, p]) => p), ['D5', 'C5', 'B4', 'C5']);
  const flutes = still((await read([{ name: 'Flutes 1.2', bars: chord(trill) }])).song);
  assert.deepEqual(['fl', 'fl_2'].map((l) => [...new Set(flutes.parts[l].events.map((e) => midiToName(e.midi)))]), [['D5', 'C5'], ['F4', 'E4']]);
  const slide = (type, number) => `<glissando type="${type}" number="${number}"/>`;
  const harp = await read([{ name: 'Harp', bars: [n('C4', 8, { marks: slide('start', 1) }) + n('C5', 8, { chord: true, marks: slide('start', 2) }) + n('G4', 8, { marks: slide('stop', 1) }) + n('G5', 8, { chord: true, marks: slide('stop', 2) })] }]);
  const octaves = (r) => played(r).map(([, p]) => p).join(' ');
  assert.equal(octaves(harp), 'C4 C5 D4 D5 E4 E5 F4 F5 G4 G5');
  assert.equal(octaves(abc('!-(![Cc]2 !-)![Gg]2 |]', { name: 'Harp' })), 'C4 C5 D4 D5 E4 E5 F4 F5 G4 G5');
});

test('a pause over a rest holds the silence, where nobody plays', async () => {
  const pause = '<fermata/>', fl = { name: 'Flute', bars: [n('C5', 8) + n('rest', 8, { marks: pause }), n('E5', 16)] };
  assert.deepEqual(played(await read([fl])), [[0, 'C5', 2], [6, 'E5', 4]]);
  assert.deepEqual(played(abc('c2 !fermata!z2 | e4 |]')), [[0, 'C5', 2], [6, 'E5', 4]]);
  assert.deepEqual(played(abc('c4 | !fermata!Z | e4 |]')).at(-1), [10, 'E5', 4], 'two beats more, however long the rest is');
  const cello = { name: 'Cello', bars: [line('C3', 'D3', 'E3', 'F3'), n('G3', 16)] };
  assert.deepEqual(played(await read([fl, cello])).at(-1), [4, 'E5', 4], 'somebody plays there');
});

test('a slide under a playing technique keeps its notes', () => {
  for (const [words, name, technique] of [['^sul pont.', 'Violins', '%pont'], ['^flz.', 'Flute', '%flz']]) {
    const r = abc(`"${words}"!-(!C2 !-)!F2 | G4 |]`, { name });
    assert.deepEqual(critic(r.song).warnings, []);
    assert.equal(played(r).length, 7);
    assert.match(Object.values(Object.values(r.song.sections)[0].parts)[0], new RegExp(`C#4:\\d+_${technique}`));
  }
});

test('what an importer leaves out, it says', () => {
  const said = (body, opt) => abc(body, opt).report.warnings.join(' | ');
  const two = abc('c4 | d4 |\n\n[V:2] C,4 | G,4 |]', { head: 'V:2 name="Cello"\n' });
  assert.match(two.report.warnings[0], /^a blank line ends a tune, and there is music after one/);
  assert.equal(Object.keys(two.song.parts).length, 2);
  for (const more of ['"F"f4 | "G"g4 |]', '% the second half\nf4 | g4 |]', '%%MIDI program 73\nf4 | g4 |]', 'K:G\n!f!f4 | [K:C]g4 |]', 'f4 | g4 |!']) assert.equal(played(abc(`c4 | d4 |\n\n${more}`)).length, 4, more);
  for (const text of ['Traditional, arranged | played slowly', 'A bad cab.', 'W:the last words']) assert.deepEqual([played(abc(`c4 | d4 |]\n\n${text}`)).length, abc(`c4 | d4 |]\n\n${text}`).report.warnings], [2, []], text);
  assert.match(said('c4 |]', { head: 'V:2 name="Cello"\n' }), /Cello has no music/);
  assert.match(said('P:A\nc4 |\nP:B\nd4 |]', { head: 'P:AC\n' }), /names C, which no P: line in the tune begins.*leaves out B/);
  assert.match(said('c4 | d4 !D.S.! |]'), /a D\.S\., and no sign \(segno\)/);
  assert.match(said('c4 |]', { K: 'Cblues' }), /K:Cblues is not a key/);
  // words under a tune after a blank line, and the next tune, are not its music
  assert.deepEqual(importABC('X:1\nL:1/4\nK:C\nc4 |]\n\nA note about the tune.\n\nX:2\nL:1/4\nK:C\nd4 |]\n', { title: 'x' }).report.warnings, []);
});

test('a meter is the same one in a MIDI file and back, and in Humdrum', () => {
  for (const [M, len, pulse] of [['4/4', 8, 4], ['6/8', 6, 2], ['2/2', 8, 2], ['12/8', 12, 4], ['3/2', 12, 3], ['6/4', 12, 2], ['5/8', 5, 2.5], ['9/8', 9, 3], ['3/8', 3, 1]]) {
    const bar = 'c'.repeat(len), { song } = importABC(`X:1\nM:${M}\nL:1/8\nK:C\nV:1 name="Flute"\n${bar} | ${bar} |]\n`, { title: 'x' }), bytes = exportMidi(song);
    const meters = parseMidi(bytes).tracks[0].events.filter((e) => e.type === 'meter').map((e) => `${e.num}/${e.den}`), again = arrange(importMidi(bytes).song).starts[0];
    assert.deepEqual([M, meters, again.pulse], [M, [M], pulse]);
  }
  const kern = importKern(['**kern', '*MM60', '*M6/8', '=1', '4.c', '4.d', '=2', '4.e', '4.f', '==', '*-'].join('\n'));
  assert.equal(arrange(kern.song).starts[0].pulse, 2);
  // 6/8 and 3/4 last as long, and are not felt alike
  const r = importABC('X:1\nM:6/8\nL:1/8\nK:C\nV:1 name="Flute"\ncde fga | [M:3/4] c2 e2 g2 |]\n', { title: 'x' });
  assert.deepEqual(arrange(r.song).starts.map((s) => s.pulse), [2, 3]);
});

test('a songbook\'s notes name the cue, and count its own bars', () => {
  const upper = 'c2 e2 g2 e2 | B2 d2 g2 d2 | A2 c2 e2 c2 | F2 A2 c2 A2 | '.repeat(2), lower = ['[C,G,]8', '[G,,D,]8', '[A,,E,]8', '[F,,C,]8', '[C,G,]8', '[G,,D,]8', '[A,,E,]8', '[F,,C,]8'];
  const tune = (x, cue, bass) => `X:${x}\nT:${cue}\n%%cue ${cue}\nM:4/4\nL:1/8\nQ:1/4=120\nK:C\nV:1 name="Violins"\nV:2 name="Cellos"\n[V:1] ${upper}\n[V:2] ${bass.join(' | ')} |]\n`;
  const r = importABCBook(tune(1, 'calm', lower) + '\n' + tune(2, 'fight', ['z8', ...lower.slice(0, 7)]));
  assert.match(critic(r.song).warnings.join('\n'), /fight, bars 2 to 7 fit the other voices better a bar/);
});
