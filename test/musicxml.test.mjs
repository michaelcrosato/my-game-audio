// The MusicXML importer (engine/musicxml.mjs): what a full score becomes, notation by notation. The two big scores are
// the library's own (OpenScore Orchestra, CC0); features.musicxml was written for these tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importMusicXML, readMusicXMLText, parseXML, readScore, playOrder, mapPart, CONCERT_DYNAMICS } from '../engine/musicxml.mjs';
import { arrange, critic, discord } from '../engine/score.mjs';

const fixture = (n) => readFileSync(new URL(n.endsWith('.mxl') ? `../library/scores/${n}` : `./scores/${n}`, import.meta.url));
const FIFTH = 'beethoven-symphony-5-i.mxl', NINTH = 'beethoven-symphony-9-iv.mxl';

test('Beethoven 5, I: every bar and part, the repeat written out, the fermatas held, in seconds', async () => {
  const t0 = performance.now();
  const r = await importMusicXML(fixture(FIFTH), { title: 'Symphony No. 5, I', key: 'C minor' });
  const ms = performance.now() - t0;
  assert.equal(r.report.bars, 626, 'all 502 bars with the exposition repeat');
  assert.deepEqual(r.report.parts.map((p) => p.preset), ['flute', 'flute', 'oboe', 'oboe', 'clarinet', 'clarinet', 'bassoon', 'bassoon', 'horn', 'horn', 'trumpet', 'trumpet', 'timpani', 'violins', 'violins', 'violas', 'cellos', 'basses']);
  assert.ok(ms < 10000, `${Math.round(ms)} ms`);
  const arr = arrange(r.song);
  assert.deepEqual(arr.errors, []);
  // G G G E flat, fortissimo, with the last one held: twice its written half note
  const [a, b, c, d] = arr.parts.vn1.events;
  assert.deepEqual([a, b, c, d].map((e) => e.midi), [67, 67, 67, 63]);
  assert.ok(arr.parts.vn1.levelRaw(a.t) > 0.9, 'fortissimo');
  assert.ok(d.dur > 1.9 * (2 * 60) / r.song.bpm, `the held E flat lasts ${d.dur.toFixed(2)} s`);
  // the clarinets are written a tone up and sound with the violins
  assert.equal(arr.parts.cl1.events[0].midi, 67);
});

test('Beethoven 9, IV, bars 93 to 331: soloists, a choir that sings the words, and the dynamics in force where it starts', async () => {
  const r = await importMusicXML(fixture(NINTH), { title: 'Symphony No. 9, IV: Ode to Joy', key: 'D major', bars: '93-331', tempo: 160 });
  assert.equal(r.report.parts.length, 36);
  assert.equal(r.report.bars, 239);
  assert.equal(r.song.bpm, 160);
  const soloists = r.report.parts.filter((p) => p.preset.endsWith('_voice')).map((p) => p.preset);
  assert.deepEqual(soloists, ['soprano_voice', 'alto_voice', 'tenor_voice', 'bass_voice']);
  assert.match(JSON.stringify(r.song.sections), /@freu/, 'the choir sings the words');
  assert.deepEqual(arrange(r.song).errors, []);
});

test('the feature score: endings, voices, grace notes, triplets, ties, slurs, trills, tremolos, pizz., lyrics', async () => {
  const { song } = await importMusicXML(fixture('features.musicxml'), { title: 'Feature test' });
  assert.deepEqual(song.form, ['m1', 'm3', 'm4', 'm5', 'end'], 'bars 1 2 3 4 3 5: the second ending replaces the first');
  const parts = (n) => song.sections[n].parts;
  assert.deepEqual(parts('m1'), {
    fl: '| G5:8 A5:8 B5:8_ {B5}C6:8! | -:8 B5 A5_ B5_ A5_ B5_ A5_ B5_ A5_ B5_ A5_ B5_ A5_ B5_ A5_ B5_ A5_ [D5 F#5]:8 |',
    cl: '| {A3}G4:32 | E4:2 E4:2 E4:2 E4:2 E4:2 E4:2 E4:2 E4:2 D4:16 |', clb: '| B3:16 D4:16 | .:32 |',
    vn_pizz: '| G3:8 .:8 D4:8 .:8 | .:32 |', vn: '| .:32 | B4:32~ |', sop: '| .:16 D5:8@freu D5:8@de | E5:16@schöner F#5:16@götter |',
  });
  assert.deepEqual(parts('m3'), { fl: '| E5:2^ F#5:2^ G5:2^ A5:6 .:3 |', cl: '| C4:12 B3:3 |', vn: '| C5:6 B4:6 A4:3 |', sop: '| G5:12@funken F#5:3@tochter |' });
  assert.deepEqual([song.sections.m3.meter, song.sections.m3.grid], [[5, 4], 15], 'the overfull bar is as long as what it holds');
  assert.equal(song.sections.end.hold, '| 0:4*2 |', 'the last fermata');
  // each mark where it is written: a crescendo from the third beat, a diminuendo that closes
  assert.equal(song.sections.m1.dyn.fl, '| p:8 <:8 mp:16 | f |');
  assert.equal(song.sections.m3.dyn.vn, '| mf>:6 mp:9 |');
});

test('the song text is a module of the same song, and it arranges with no errors', async () => {
  const r = await importMusicXML(fixture('features.musicxml'), { title: 'Feature test' });
  const url = 'data:text/javascript;base64,' + Buffer.from(r.text).toString('base64');
  const mod = (await import(url)).default;
  assert.deepEqual(JSON.parse(JSON.stringify(mod)), JSON.parse(JSON.stringify(r.song)));
  assert.deepEqual(arrange(r.song).errors, []);
});

test('reading files: .mxl archives and MusicXML text give the same score', async () => {
  const fromZip = await readMusicXMLText(fixture(FIFTH));
  assert.match(fromZip, /<score-partwise/);
  const a = readScore(parseXML(fromZip)), b = readScore(parseXML(await readMusicXMLText(new TextEncoder().encode(fromZip))));
  assert.equal(a.parts.length, b.parts.length);
  assert.equal(a.parts[0].notes.length, b.parts[0].notes.length);
  assert.equal(a.meta.composer, 'Beethoven, Ludwig van');
  await assert.rejects(importMusicXML('<score-timewise/>'), /timewise/);
  await assert.rejects(importMusicXML('<html/>'), /not a MusicXML score/);
});

test('the order measures are played in: repeats, times, first and second endings', () => {
  const m = (o = {}) => ({ forward: false, backward: false, times: null, endings: [], ...o });
  // | 0 |: 1 | 2 :| 3 |
  assert.deepEqual(playOrder([m(), m({ forward: true }), m({ backward: true }), m()]), [0, 1, 2, 1, 2, 3]);
  // a backward repeat with no forward one goes back to the start; times="3" plays three times
  assert.deepEqual(playOrder([m(), m({ backward: true, times: 3 }), m()]), [0, 1, 0, 1, 0, 1, 2]);
  // |: 0 | [1. 1 :| [2. 2 | 3
  const e = [m({ forward: true }), m({ backward: true, endings: [{ numbers: [1], type: 'start' }, { numbers: [1], type: 'stop' }] }), m({ endings: [{ numbers: [2], type: 'start' }, { numbers: [2], type: 'discontinue' }] }), m()];
  assert.deepEqual(playOrder(e), [0, 1, 0, 2, 3]);
});

test('jumps: da capo, dal segno, to coda and fine; repeats not taken again after a jump', () => {
  const m = (jump = {}, o = {}) => ({ forward: false, backward: false, times: null, endings: [], jump, ...o });
  // D.C. al Fine: | 0 | 1 Fine | 2 | 3 D.C. |
  const dc = [m(), m({ fine: true }), m(), m({ dacapo: true })];
  assert.deepEqual(playOrder(dc), [0, 1, 2, 3, 0, 1]);
  // D.S. al Coda: | 0 | 1 segno | 2 to coda | 3 D.S. | 4 coda | 5 |
  const ds = [m(), m({ segno: 'segno' }), m({ tocoda: 'coda' }), m({ dalsegno: 'segno' }), m({ coda: 'coda' }), m()];
  assert.deepEqual(playOrder(ds), [0, 1, 2, 3, 1, 2, 4, 5]);
  // a repeat is taken once, before the jump; after it, only the last ending plays
  // |: 0 | [1. 1 :| [2. 2 | 3 D.C. |
  const e = [m({}, { forward: true }), m({}, { backward: true, endings: [{ numbers: [1], type: 'start' }, { numbers: [1], type: 'stop' }] }),
    m({}, { endings: [{ numbers: [2], type: 'start' }, { numbers: [2], type: 'discontinue' }] }), m({ dacapo: true })];
  assert.deepEqual(playOrder(e), [0, 1, 0, 2, 3, 0, 2, 3]);
});

// a one-part score of whole notes; `dirs` puts direction XML at the start of a measure
const tiny = (n, { time = '4/4', dirs = {} } = {}) => {
  const [b, t] = time.split('/');
  const measures = Array.from({ length: n }, (_, i) => `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>1</divisions><time><beats>${b}</beats><beat-type>${t}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`}${dirs[i + 1] ?? ''}<note><pitch><step>C</step><octave>5</octave></pitch><duration>${(4 * b) / t}</duration><type>whole</type></note></measure>`).join('');
  return `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
};
const words = (w, sound = '') => `<direction placement="above"><direction-type><words>${w}</words></direction-type>${sound}</direction>`;

test('soundTempo: a transcription plays at its own playback tempo, not its words', async () => {
  // 'Adagio.' over an alla breve bar: the word table reads a half-note beat; the score plays a quarter at 80
  const xml = tiny(4, { time: '2/2', dirs: { 1: words('Adagio.', '<sound tempo="80"/>') } });
  const byWord = await importMusicXML(xml, { title: 'w' });
  const bySound = await importMusicXML(xml, { title: 's', soundTempo: true });
  assert.notEqual(byWord.report.base, 80);
  assert.equal(bySound.report.base, 80);
  assert.equal(Math.round(arrange(bySound.song).duration), 12, '4 bars of 4 quarters at 80');
  // a tempo the word table does not know, and a score whose first mark comes late (it starts at MusicXML's 120)
  const late = tiny(4, { dirs: { 3: words('Tempo di valse', '<sound tempo="60"/>') } });
  const r = await importMusicXML(late, { title: 'late', soundTempo: true });
  assert.equal(Math.round(arrange(r.song).duration), 12, 'two bars at 120 (4 s), two at 60 (8 s)');
});

test('jumps in a score: <sound dacapo> with Fine, and the words "Menuetto D.C." when a score has no <sound> jumps', async () => {
  const fine = '<direction><direction-type><words>Fine</words></direction-type><sound fine="yes"/></direction>';
  const dc = '<direction><direction-type><words>D.C. al Fine</words></direction-type><sound dacapo="yes"/></direction>';
  const a = await importMusicXML(tiny(4, { dirs: { 2: fine, 4: dc } }), { title: 'dc' });
  assert.equal(Math.round(arrange(a.song).duration), 12, 'bars 1 2 3 4 1 2: six bars of 2 s');
  const w = await importMusicXML(tiny(3, { dirs: { 3: words('Menuetto D.C.') } }), { title: 'words' });
  assert.equal(Math.round(arrange(w.song).duration), 12, 'bars 1 2 3 1 2 3');
});

test('choosing presets: sound IDs, names in several languages, General MIDI programs, solo parts, percussion', () => {
  assert.equal(mapPart('Violoncelli', null, null, 0, false)[0], 'cellos');
  assert.equal(mapPart('Hörner in F', null, null, 0, false)[0], 'horn');
  assert.equal(mapPart('Part 3', null, 71, 0, false)[0], 'clarinet');
  assert.equal(mapPart('Violin solo', 'strings.violin', 40, 0, false)[0], 'violin_solo');
  assert.equal(mapPart('Something', null, null, 0, false)[0], 'piano');
  assert.deepEqual(mapPart('Triangle', null, null, 1, false).slice(0, 2), ['percussion', 'tri']);
  assert.equal(mapPart('Bass', 'voice.bass', null, 0, true)[0], 'bass_choir');
});

test('the concert stretch of dynamics is for ensembles: a piece for one instrument keeps its marks\' own range', async () => {
  // stretched, a solo piano's pp sank to the floor (Clair de lune's opening sat at -37 LUFS): 0.21.0 leaves it alone
  const notation = (n) => readFileSync(new URL(`./scores/notation/${n}.musicxml`, import.meta.url));
  assert.equal((await importMusicXML(notation('pedal'))).song.dynamics, undefined, 'a piano piece');
  assert.equal((await importMusicXML(notation('glissando'))).song.dynamics, CONCERT_DYNAMICS, 'a harp and a violin');
  assert.equal((await importMusicXML(fixture(FIFTH))).song.dynamics, CONCERT_DYNAMICS, 'an orchestra');
});

// a flute alone, a bar at a time: [what stands over the bar, its note]
const flute = (bars, { name = 'Flute', program = 74 } = {}) => `<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>${name}</part-name><score-instrument id="P1-I1"><instrument-name>${name}</instrument-name></score-instrument><midi-instrument id="P1-I1"><midi-program>${program}</midi-program></midi-instrument></score-part></part-list><part id="P1">${bars.map(([over, step], i) => `<measure number="${i + 1}">${i ? '' : '<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>'}${over}<note><pitch><step>${step}</step><octave>5</octave></pitch><duration>4</duration><type>whole</type></note></measure>`).join('')}</part></score-partwise>`;
const over = (x) => `<direction><direction-type>${x}</direction-type></direction>`;
const mark = (n) => over(`<metronome><beat-unit>quarter</beat-unit><per-minute>${n}</per-minute></metronome>`), level = (d) => over(`<dynamics><${d}/></dynamics>`);
const MARKED = flute([[mark(90) + level('p'), 'C'], ['', 'D'], [words('rit.'), 'E'], ['', 'F'], [words('a tempo') + level('f'), 'G'], ['', 'A'], [mark(60), 'B'], ['', 'C'], [words('Tempo I'), 'D']]);
const cells = (song, key) => song.form.flatMap((n) => (key(song.sections[n]) ?? '').split('|').slice(1, -1).map((c) => c.trim()));

test('an excerpt is those bars of the whole piece: the tempo it has reached, a rit. under way, and the dynamic in force', async () => {
  const quiet = { log: () => {} }, whole = (await importMusicXML(MARKED, quiet)).song, tempo = cells(whole, (s) => s.tempo);
  assert.deepEqual(tempo, ['90', '90', '81', '72', '90', '90', '60', '60', '90']);
  for (let a = 1; a <= 9; a++) {
    const cut = (await importMusicXML(MARKED, { ...quiet, bars: `${a}-9` })).song;
    // one that starts at a tempo mark (bar 7) is a section of its own, and goes back to that mark at its Tempo I
    assert.deepEqual(cells(cut, (s) => s.tempo), a === 7 ? ['60', '60', '60'] : tempo.slice(a - 1), `bars ${a}-9`);
    assert.match(cells(cut, (s) => s.dyn.fl)[0], a < 5 ? /^p/ : /^f/, `bars ${a}-9`);
  }
  await assert.rejects(importMusicXML(MARKED, { ...quiet, bars: '12-14' }), /bars 12-14: the piece has 9/);
});

test('the tempo option is the tempo a piece, or an excerpt, starts at; its other marks keep their proportions', async () => {
  const at = async (xml, opt) => cells((await importMusicXML(xml, { log: () => {}, ...opt })).song, (s) => s.tempo);
  assert.deepEqual(await at(MARKED, { tempo: 180 }), ['180', '180', '162', '144', '180', '180', '120', '120', '180']);
  // wherever an excerpt starts, in the middle of the rit. (bars 3 and 4) too
  const whole = (await at(MARKED, {})).map(Number);
  for (const a of [2, 3, 4, 5, 6, 8, 9]) {
    assert.deepEqual(await at(MARKED, { tempo: 120, bars: `${a}-9` }), whole.slice(a - 1).map((v) => String(+((120 * v) / whole[a - 1]).toFixed(2))), `bars ${a}-9`);
  }
  // a score that gives its tempo in words only: before 0.30.1 the word won
  assert.deepEqual(await at(flute([[words('Allegro'), 'C'], ['', 'D']]), { tempo: 100 }), ['100', '100']);
});

test('a voice is named by its staff: Bass and Bass II sing, whatever their program', async () => {
  for (const name of ['Bass', 'Bass II', 'Basso.']) {
    assert.equal((await importMusicXML(flute([['', 'C']], { name, program: 53 }), { log: () => {} })).report.parts[0].preset, 'bass_choir', name);
  }
});

test('one player or a section: a lone string part beside a piano, a quartet by its title, an orchestra', async () => {
  // one bar for each named part
  const score = (title, names) => `<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>${title}</work-title></work><part-list>${names.map((n, i) => `<score-part id="P${i}"><part-name>${n}</part-name></score-part>`).join('')}</part-list>${names.map((n, i) => `<part id="P${i}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>${/cello|bass/i.test(n) ? 3 : 5}</octave></pitch><duration>4</duration></note></measure></part>`).join('')}</score-partwise>`;
  const play = async (title, names, opt = {}) => (await importMusicXML(score(title, names), { log: () => {}, ...opt })).song;
  const who = (song) => Object.values(song.parts).map((p) => p.inst), four = ['Violin I', 'Violin II', 'Viola', 'Violoncello'];
  assert.deepEqual(who(await play('The Swan', ['Violoncello', 'Piano'])), ['cello_solo', 'piano']);
  const quartet = await play('String Quartet No. 1', four);
  assert.deepEqual(who(quartet), ['violin_solo', 'violin_solo', 'viola_solo', 'cello_solo']);
  const pans = Object.values(quartet.parts).map((p) => p.pan);
  assert.deepEqual(pans, [...pans].sort((a, b) => a - b), 'they sit from high to low, left to right');
  assert.deepEqual(who(await play('Air', four)), ['violins', 'violins', 'violas', 'cellos'], 'a string orchestra, unless the title says otherwise');
  assert.deepEqual(who(await play('Air', four, { strings: 'solo' })), ['violin_solo', 'violin_solo', 'viola_solo', 'cello_solo']);
  assert.deepEqual(who(await play('Quartet', four, { strings: 'section' })), ['violins', 'violins', 'violas', 'cellos']);
  assert.deepEqual(who(await play('Trio', ['Violin', 'Horn', 'Piano'])), ['violins', 'horn', 'piano'], 'a horn is company enough for a section');
});

test('a drum written on a pitched staff is found by its name', async () => {
  const xml = flute([['', 'C']], { name: 'Castanets', program: 1 });
  const r = await importMusicXML(xml, { log: () => {} });
  assert.deepEqual([r.report.parts[0].preset, r.report.parts[0].token], ['percussion', 'cast']);
});

// ---- what score files get wrong ------------------------------------------------------------------------------------
// A small orchestra around the part in question: violins, violas and cellos on a C major chord. `parts`: [name, instruments,
// attributes, notes], a note as [step, octave, (instrument id)]
const NOTE = (id) => ([step, octave, inst, before = '']) => `${before}<note><pitch><step>${step[0]}</step>${step[1] ? `<alter>${step[1] === 'b' ? -1 : 1}</alter>` : ''}<octave>${octave}</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type>${inst ? `<instrument id="${id}-I${inst}"/>` : ''}</note>`;
const file = (parts) => `<?xml version="1.0"?><score-partwise><part-list>${parts.map(([name, insts], i) => `<score-part id="P${i + 1}"><part-name>${name}</part-name>${insts.map((x, k) => `<score-instrument id="P${i + 1}-I${k + 1}"><instrument-name>${x}</instrument-name></score-instrument>`).join('')}</score-part>`).join('')}</part-list>${
  parts.map(([, , attr, notes], i) => `<part id="P${i + 1}">${notes.map((n, m) => `<measure number="${m + 1}">${m ? '' : `<attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time>${attr}</attributes>`}${NOTE(`P${i + 1}`)(n)}</measure>`).join('')}</part>`).join('')}</score-partwise>`;
const BASS = '<clef><sign>F</sign><line>4</line></clef>', TREBLE = '<clef><sign>G</sign><line>2</line></clef>', down = (n) => `<transpose><chromatic>${n}</chromatic></transpose>`;
const bars = (n, note) => Array.from({ length: n }, () => note);
const STRINGS = [['Violins', ['Violins'], TREBLE, bars(16, ['E', 5])], ['Violas', ['Violas'], TREBLE, bars(16, ['G', 4])], ['Violoncellos', ['Violoncellos'], BASS, bars(16, ['C', 3])], ['Contrabasses', ['Contrabasses'], BASS, bars(16, ['C', 2])]];
const heard = async (part, opt) => {
  const r = await importMusicXML(file([part, ...STRINGS]), { title: 'A test', ...opt }), arr = arrange(r.song);
  return { r, of: (preset) => Object.entries(arr.parts).filter(([p]) => r.song.instruments[r.song.parts[p].inst].rangeName === preset).flatMap(([, x]) => x.events.map((e) => e.midi)) };
};

test('a horn in F in the bass clef: old scores write it an octave lower than it sounds today', async () => {
  // written G2 and C3: a fifth below is C2 and F2 today, and the lowest horn has no more; in the old way C3... an octave up
  const change = `<attributes>${BASS}</attributes>`;
  const { r, of } = await heard(['Horn in F', ['Horn in F'], TREBLE + down(-7), [...bars(4, ['G', 4]), ['C', 2, null, change], ...bars(3, ['G', 2])]]);
  assert.deepEqual([...new Set(of('horn'))], [60, 41, 48], 'the treble clef stays, the bass clef goes up');
  assert.match(r.report.moved.join(), /Horn in F: the notes in the bass clef 1 octave up/);
  // an octave the instrument has is left alone
  const low = await heard(['Horn in F', ['Horn in F'], BASS + down(-7), bars(8, ['G', 3])]);
  assert.deepEqual([...new Set(low.of('horn'))], [48]);
  assert.equal(low.r.report.moved, undefined);
});

test('parts in an octave the instrument does not have move together; one with a few high notes does not', async () => {
  // a trumpet in F that a file puts a fifth below its notes, not a fourth above them
  const { of } = await heard(['Trumpet in F', ['F Trumpet'], TREBLE + down(-7), [...bars(6, ['G', 3]), ...bars(6, ['C', 5])]]);
  assert.deepEqual([...new Set(of('trumpet'))], [60, 77]);
  // no horn sounds above its notes
  assert.deepEqual([...new Set((await heard(['Horn in F', ['Horn in F'], TREBLE + down(5), bars(8, ['C', 5])])).of('horn'))], [65]);
  // Bach's trumpet is that high
  assert.deepEqual([...new Set((await heard(['Clarino', ['Trumpet'], TREBLE, [...bars(15, ['C', 6]), ['F', 6]]])).of('trumpet'))], [84, 89]);
  // and `octaves: false` plays a file as it is
  assert.deepEqual([...new Set((await heard(['Horn in F', ['Horn in F'], TREBLE + down(5), bars(8, ['C', 5])], { octaves: false })).of('horn'))], [77]);
});

test('a player who changes instrument: the piccolo passage is a piccolo, and the flute comes back at its own pitch', async () => {
  const up = '<attributes><transpose><chromatic>0</chromatic><octave-change>1</octave-change></transpose></attributes>';
  // the file does not say that the piccolo's transposition is over, as MuseScore's do not
  const { r, of } = await heard(['Flute 2', ['Flute', 'Piccolo', 'Flute'], TREBLE, [...bars(3, ['E', 5, 1]), ['G', 5, 2, up], ...bars(2, ['G', 5, 2]), ...bars(3, ['C', 6, 3])]]);
  assert.deepEqual(r.report.parts.slice(0, 2).map((p) => [p.name, p.preset]), [['Flute 2', 'flute'], ['Flute 2 (Piccolo)', 'piccolo']]);
  assert.deepEqual([...new Set(of('piccolo'))], [91]);
  assert.deepEqual([...new Set(of('flute'))], [76, 84]);
  // two horns in different keys are one part
  assert.deepEqual((await heard(['Horn', ['Horn in F', 'Horn in E'], TREBLE + down(-7), [...bars(3, ['C', 5, 1]), ['C', 5, 2, `<attributes>${down(-8)}</attributes>`], ...bars(3, ['C', 5, 2])]])).r.report.parts[0], { name: 'Horn', preset: 'horn', token: null, notes: 7, how: "name 'horn'" });
});

test('cellos and basses on one staff both play it, an octave apart', async () => {
  const strings = STRINGS.slice(0, 2), low = (name, inst) => importMusicXML(file([...strings, [name, [inst], BASS, bars(8, ['G', 2])]]), { title: 'A test' });
  for (const [name, inst] of [['Violoncello, Basso ed Organo.', 'Violoncellos'], ['Bassi', 'Violoncello'], ['Vc. e Cb.', 'Cello']]) {
    const { song, report } = await low(name, inst), arr = arrange(song);
    assert.deepEqual(report.parts.slice(2).map((p) => p.preset), ['cellos', 'basses'], name);
    assert.deepEqual([arr.parts.vc.events[0].midi, arr.parts.cb.events[0].midi], [43, 31], name);
  }
  assert.deepEqual((await low('Violoncello', 'Violoncello')).report.parts.slice(2).map((p) => p.preset), ['cellos']);
});

test('timpani notes in octaves no drum has fold back, and `transpose` moves a part whose key is wrong', async () => {
  assert.deepEqual([...new Set((await heard(['Timpani', ['Timpani'], BASS, [...bars(7, ['G', 2]), ['C', 5]]])).of('timpani'))], [43, 60]);
  const { of } = await heard(['Timpani', ['Timpani'], BASS, bars(8, ['G', 3])], { transpose: { Timpani: -5 } });
  assert.deepEqual([...new Set(of('timpani'))], [50]);
});

test('discord: the part in the wrong key, and how far off it is', async () => {
  // a clarinet in B flat whose file leaves out the transposition: E and G written as F sharp and A
  const line = Array.from({ length: 16 }, (_, i) => (i % 2 ? ['F#', 5] : ['A', 4]));
  const flute = ['Flute', ['Flute'], TREBLE, bars(16, ['G', 5])], tuned = async (attr) => ({ r: await importMusicXML(file([['Clarinet in B flat', ['Clarinet'], attr, line], flute, ...STRINGS]), { title: 'A test', tempo: 60 }) });
  const { r } = await tuned(TREBLE);
  const d = discord(arrange(r.song));
  assert.deepEqual(d.parts.map((x) => [x.lane, x.by]), [['cl', -2]]);
  assert.match(critic(r.song).warnings.join('\n'), /cl: \d+% of its notes clash with another part's, and 2 semitones lower they would fit/);
  const right = await tuned(TREBLE + down(-2));
  assert.deepEqual([discord(arrange(right.r.song)).parts, discord(arrange(right.r.song)).pairs], [[], 0]);
});
