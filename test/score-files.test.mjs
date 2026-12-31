// What real score files do that a neat one does not: several movements in one file, bars numbered twice, one staff for two
// players, instruments that sound lower than their names suggest, and MIDI tracks for a whole choir of instruments.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importMusicXML, mapPart } from '../engine/musicxml.mjs';
import { importMidi, exportMidi } from '../engine/midi.mjs';
import { importABC } from '../engine/abc.mjs';
import { arrange, midiToName } from '../engine/score.mjs';

// ---- a small writer of MusicXML: bars of quarter notes, one note (a name, null for a rest) or an object with more ----
const pitch = (s) => {
  const [, step, alter, octave] = /^([A-G])(#|b)?(-?\d)$/.exec(s);
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter === '#' ? 1 : -1}</alter>` : ''}<octave>${octave}</octave></pitch>`;
};
const SIGN = { bass: '<sign>F</sign><line>4</line>', treble: '<sign>G</sign><line>2</line>', alto: '<sign>C</sign><line>3</line>' };
const note = (id) => (n) => {
  const o = typeof n === 'string' ? { p: n } : n ?? {};
  return `${o.before ?? ''}<note>${o.p ? pitch(o.p) : '<rest/>'}<duration>4</duration><voice>1</voice><type>quarter</type>${o.by ? `<instrument id="${id}-${o.by}"/>` : ''}</note>`;
};
const words = (w, sound = '') => `<direction><direction-type><words>${w}</words></direction-type>${sound}</direction>`;
const transpose = (n) => `<attributes><transpose><chromatic>${n}</chromatic></transpose></attributes>`;
/** parts: { name, instruments: [names or { name, program }], clef, transpose, bars: [[notes]], numbers, bar: { index: xml at its end } } */
function score(parts, title = 'A test') {
  const one = (p, i) => {
    const id = `P${i + 1}`, players = (p.instruments ?? [p.name]).map((x) => (typeof x === 'string' ? { name: x } : x));
    const head = `<score-part id="${id}"><part-name>${p.name}</part-name>${players.map((x, k) => `<score-instrument id="${id}-${k + 1}"><instrument-name>${x.name}</instrument-name></score-instrument>`).join('')}${players.map((x, k) => (x.program ? `<midi-instrument id="${id}-${k + 1}"><midi-program>${x.program}</midi-program></midi-instrument>` : '')).join('')}</score-part>`;
    const bars = p.bars.map((bar, k) => `<measure number="${p.numbers?.[k] ?? k + 1}">${k ? '' : `<attributes><divisions>4</divisions><time><beats>${bar.length}</beats><beat-type>4</beat-type></time><clef>${SIGN[p.clef ?? 'treble']}</clef></attributes>${p.transpose ? transpose(p.transpose) : ''}`}${bar.map(note(id)).join('')}${p.bar?.[k] ?? ''}</measure>`);
    return [head, `<part id="${id}">${bars.join('')}</part>`];
  };
  const made = parts.map(one);
  return `<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>${title}</work-title></work><part-list>${made.map((x) => x[0]).join('')}</part-list>${made.map((x) => x[1]).join('')}</score-partwise>`;
}
const played = (song) => Object.fromEntries(Object.entries(arrange({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) }).parts).map(([k, p]) => [k, p.events.map((e) => (e.midi == null ? e.drum : midiToName(e.midi))).join(' ')]));
async function read(parts, opt = {}) {
  const { song, report } = await importMusicXML(score([parts].flat(), opt.title), { log: () => {}, ...opt });
  return { lanes: played(song), presets: report.parts.map((p) => p.preset), moved: report.moved ?? [], report, song };
}
const only = async (part, opt) => Object.values((await read(part, opt)).lanes)[0];
const each = (s) => s.split(' ').map((n) => [n, n, n, n]); // a bar of one note, for each

test('bars are played by their place in the file, whatever their numbers', async () => {
  const flute = (more) => ({ name: 'Flute', ...more });
  const bars = async (p) => (await only(flute(p))).split(' ').filter((_, i) => i % 4 === 0).join(' ');
  assert.equal(await bars({ bars: each('C5 D5 E5 F5'), numbers: [1, 2, 1, 2] }), 'C5 D5 E5 F5', 'a second movement numbered from 1');
  // a bar split by a repeat sign has a number of its own kind (X1), and comes back as itself
  const repeat = '<barline location="right"><repeat direction="backward"/></barline>';
  assert.equal(await bars({ bars: each('G5 C5 D5 E5'), numbers: ['X1', 1, 2, 'X1'], bar: { 3: repeat } }), 'G5 C5 D5 E5 G5 C5 D5 E5');
  const { song } = await importMusicXML(readFileSync(new URL('../library/scores/bach-prelude-and-fugue-c.mxl', import.meta.url)), { log: () => {} });
  const arr = arrange(song), fugue = arr.timeline[35].t0;
  assert.deepEqual(Object.values(arr.parts).flatMap((p) => p.events).filter((e) => e.t >= fugue - 0.02).sort((a, b) => a.t - b.t).slice(0, 8).map((e) => midiToName(e.midi)), ['C4', 'D4', 'E4', 'F4', 'G4', 'F4', 'E4', 'A4'], 'the fugue of a prelude and fugue');
});

test('a D.C. goes back to its own movement, a refrain comes back after each verse, and what follows is played', async () => {
  const end = '<barline location="right"><bar-style>light-heavy</bar-style></barline>', fine = words('Fine', '<sound fine="yes"/>'), dc = words('D.C.', '<sound dacapo="yes"/>'), ds = words('D.S.', '<sound dalsegno="s"/>');
  const bars = async (names, bar, before = {}) => (await only({ name: 'Flute', bars: names.split(' ').map((n, k) => [{ p: n, before: before[k] }, n]), bar })).split(' ').filter((_, i) => i % 2 === 0).join(' ');
  // I | minuet, Fine | trio, D.C. | finale
  assert.equal(await bars('C5 D5 E5 F5 G5 A5 B5 C6', { 1: end, 3: fine + end, 5: dc + end, 7: end }), 'C5 D5 E5 F5 G5 A5 E5 F5 B5 C6');
  // the same with no Fine written: the minuet ends at its double bar
  assert.equal(await bars('E5 F5 G5 A5 B5 C6', { 1: end, 3: dc + end, 5: end }), 'E5 F5 G5 A5 E5 F5 B5 C6');
  // verse and refrain, D.C.; two more verses that go to the refrain and on
  const segno = { 1: '<direction><direction-type><segno/></direction-type><sound segno="s"/></direction>' };
  assert.equal(await bars('C5 D5 E5 F5', { 1: dc + end, 2: ds, 3: ds + end }, segno), 'C5 D5 C5 D5 E5 D5 F5 D5');
  // the plain cases stay: a D.C. al Fine at the end, and one through to a coda
  assert.equal(await bars('C5 D5 E5 F5', { 1: fine, 3: dc }), 'C5 D5 E5 F5 C5 D5');
  assert.equal(await bars('C5 D5 E5 F5', { 0: words('To Coda', '<sound tocoda="c"/>'), 2: dc }, { 3: '<direction><direction-type><coda/></direction-type><sound coda="c"/></direction>' }), 'C5 D5 E5 C5 F5');
});

test('a staff\'s transposition holds for its second player, a mute, and an instrument that has the same one', async () => {
  const two = (names, first = 'C5', second = 'C5', more = {}) => ({ name: names[0], instruments: names, transpose: -2, bars: [[1, 1, 2, 2].map((by) => ({ p: by === 1 ? first : second, by }))], ...more });
  for (const names of [['Bb Clarinet 1', 'Bb Clarinet 2'], ['Trumpet in Bb', 'Trumpet in Bb, muted'], ['Clarinet in B♭', 'Soprano Saxophone']]) {
    const { lanes } = await read(two(names));
    assert.equal(Object.values(lanes).join(' '), 'Bb4 Bb4 Bb4 Bb4', names.join(' and '));
  }
  // another key, or an instrument that sounds as written, has done with it
  assert.equal(await only(two(['Trumpet in Bb', 'Trumpet in C'])), 'Bb4 Bb4 C5 C5');
  assert.deepEqual((await read(two(['Clarinet in Bb', 'Flute']))).lanes, { cl: 'Bb4 Bb4', fl: 'C5 C5' });
  // "Pizzicato Strings" on the cellos' staff are the cellos
  const { lanes, presets } = await read({ name: 'Violoncello', clef: 'bass', instruments: ['Violoncello', { name: 'Pizzicato Strings', program: 46 }], bars: [['C2', 'C2', 'G2', 'G2'].map((p, i) => ({ p, by: i < 2 ? 1 : 2 }))] });
  assert.deepEqual([presets, Object.values(lanes)], [['cellos', 'cellos_pizz'], ['C2 C2', 'G2 G2']]);
  assert.equal(mapPart('Piccolo Trumpet in A', null, null, 0, false)[0], 'trumpet');
});

test('low instruments keep their low notes; notes no player has are put right', async () => {
  const low = 'G3 B3 D4 A3 C4 E4 G3 B3';
  for (const name of ['Alto Flute', 'Altflöte', 'Flute in G', 'Flûte en sol', 'Flauto basso']) assert.equal(await only({ name, bars: [low.split(' ')] }), low, name);
  for (const [name, line] of [['Basset Horn in F', 'F3 A2 F2 C3'], ['Corno di bassetto', 'F3 A2 F2 C3'], ['Oboe da caccia', 'F4 C4 A3 F3'], ['Basstrompete', 'C3 E3 G2 C3'], ['Kontrabassklarinette', 'Bb1 D2 F1 Bb1'], ['Viola da gamba', 'E3 D3 C3 B2 A2 D2'], ['Basse de viole', 'C3 B2 A2 D2']]) {
    assert.equal(await only({ name, clef: 'bass', bars: [line.split(' ')] }), line, name);
  }
  // by what plays the note: one flutist, two flutes
  assert.equal(await only({ name: 'Flute 3', instruments: ['Flute', 'Alto Flute'], bars: [['E5', 'E5', 'E5', 'E5'].map((p) => ({ p, by: 1 })), ['G3', 'B3', 'D4', 'G3'].map((p) => ({ p, by: 2 }))] }), 'E5 E5 E5 E5 G3 B3 D4 G3');
  // a flute an octave too low is not a flute; one wrong note among many moves nobody else
  assert.equal(await only({ name: 'Flute', bars: [low.split(' '), low.split(' ')] }), 'G4 B4 D5 A4 C5 E5 G4 B4 G4 B4 D5 A4 C5 E5 G4 B4');
  const horn = { name: 'Horn in F', clef: 'bass', transpose: -7, bars: [...Array(4)].map((_, k) => (k ? ['C3', 'G3', 'E3', 'F3'] : ['C2', 'G3', 'E3', 'F3'])) };
  assert.match(await only(horn), /^\S+ C3 A2 Bb2 F2 C3 A2 Bb2/, 'a horn in the new notation with one pedal note');
  const old = await read({ ...horn, bars: [...Array(4)].map(() => ['C2', 'G2', 'C2', 'E2']) });
  assert.match(old.lanes.hn, /^F2 C3 F2 A2/, 'and one in the old, an octave below what it means');
  assert.equal(old.moved.length, 1);
});

test('cellos and basses: a "Basso" is both, a "Bass" is one player, and a sonata has one cello', async () => {
  const strings = (n, low, bars = [['C3', 'G3', 'E3', 'G3']]) => [...Array.from({ length: n }, (_, i) => ({ name: `Violino ${'I'.repeat(i + 1)}`, bars: [['E5', 'G5', 'E5', 'G5']] })), { name: low, clef: 'bass', bars }];
  assert.deepEqual((await read(strings(2, 'Basso'))).presets, ['violins', 'violins', 'cellos', 'basses']);
  assert.deepEqual((await read(strings(2, 'Violoncello e Basso'))).presets, ['violins', 'violins', 'cellos', 'basses']);
  assert.deepEqual((await read([{ name: 'Violin', bars: [['E5', 'G5']] }, { name: 'Acoustic Guitar', bars: [['E4', 'G4']] }, { name: 'Bass', clef: 'bass', transpose: -12, bars: [['A2', 'E3']] }])).presets, ['violin_solo', 'acoustic_guitar', 'contrabass_solo']);
  assert.deepEqual((await read(strings(1, 'Basso'), { title: 'Sonata in D' })).presets, ['violin_solo', 'cello_solo']);
  // a menuetto's trio is not three players
  const five = ['Violin I', 'Violin II', 'Viola', 'Violoncello', 'Contrabass'].map((name) => ({ name, bars: [['C4', 'C4']] }));
  assert.deepEqual((await read(five, { title: 'Symphony No. 13, III. Menuetto and Trio' })).presets, ['violins', 'violins', 'violas', 'cellos', 'basses']);
  assert.deepEqual((await read(five.slice(0, 4), { title: 'String Quartet No. 1' })).presets, ['violin_solo', 'violin_solo', 'viola_solo', 'cello_solo']);
});

test('a part transposed by the importer takes its key and its harmonics along', async () => {
  const trill = { name: 'Flute', bars: [['E5', 'E5', 'E5', 'E5']] };
  const xml = score([trill]).replace(/<type>quarter<\/type>/, '$&<notations><ornaments><trill-mark/></ornaments></notations>');
  const down = await importMusicXML(xml, { log: () => {}, transpose: { Flute: -2 } });
  assert.match(played(down.song).fl, /^(Eb5|D5) (Eb5|D5) /, 'the trill of D in B flat is to E flat, not E');
});

test('MIDI: a string pad keeps its bass, a console\'s triangle its tune', () => {
  const song = (preset, line) => ({ bpm: 120, form: ['A'], instruments: { x: preset }, parts: { x: { inst: 'x', humanize: 0 } }, sections: { A: { bars: 2, parts: { x: line } } } });
  const again = (preset, line, names = {}) => {
    const bytes = exportMidi(song(preset, line)), text = Buffer.from(bytes);
    // the track's name and program, as a sequencer would write them
    for (const [from, to] of Object.entries(names.program ?? {})) for (let i = 0; i < text.length - 1; i++) if ((text[i] & 0xf0) === 0xc0 && text[i + 1] === +from) text[i + 1] = to;
    return played(importMidi(text, { log: () => {} }).song);
  };
  const pad = '| [C2 G3 C4 E4]:8 [F2 A3 C4 F4]:8 | C4:4 G3:4 E3:4 C3:4 |', want = 'C2 G3 C4 E4 F2 A3 C4 F4 C4 G3 E3 C3';
  const gm = arrange(song('violins', pad)).parts.x.events.length;
  const [strings] = Object.values(again('violins', pad, { program: { 40: 48 } }));
  assert.equal(strings.split(' ').length, gm);
  assert.deepEqual(strings.split(' ').sort(), want.split(' ').sort());
  assert.equal(mapPart('Triangle', null, 38, 0, false, 'Triangle', false, 4)[0], 'synth_bass');
  assert.deepEqual(mapPart('Triangle', null, 38, 0, false, 'Triangle', false, 1).slice(0, 2), ['percussion', 'tri']);
  assert.equal(importABC('X:1\nT:t\nM:4/4\nL:1/4\nK:C\nV:1 name="Flute"\n[V:1] C D E F|]', { log: () => {} }).report.parts[0].preset, 'flute');
});
