// tools/compare.mjs, the parts that need no other renderer: a toolchain's MIDI plays each instrument on its own
// channel (MuseScore's past 16 parts once its port marks are gone, LilyPond's past 16 staves, Verovio's with the
// score's programs); musicxml2ly's LilyPond plays its staves together, without trill spans for dashed lines, and with
// the score's instruments; the chroma hears the same notes on other instruments; an excerpt starts at the first sound
// and sits at -16 LUFS under -1 dBTP; compare/pieces.json names committed CC0 scores by hash; compare/README.md shows
// the table compare/results.json makes. With MGA_PYTHON=1: tools/mxl2mml.py writes MML sakuramml reads,
// tools/mxl2abc.py --abc2midi the ABC abc2midi reads, and tools/mxl2mid.py music21's MIDI at sounding pitch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseMidi } from '../engine/midi.mjs';
import { lufs } from '../engine/fx.mjs';
import { SR } from '../engine/dsp.mjs';
import { oneChannelPerProgram, fixLilypond, scoreParts, staffPrograms, chroma, cosine, excerpt, table, readPieces, readRounds, spearman, auditStats, auditTable, historyEntry, readHistory, pageData, nameOf, DIR, RENDERERS, FORMAT } from '../tools/compare.mjs';

const root = new URL('..', import.meta.url).pathname;
const track = (...events) => [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, events.flat().length + 4, ...events.flat(), 0, 0xff, 0x2f, 0];
// a part as MuseScore writes it past 16 parts: its program change, then its port mark, then a note of 480 ticks
const part = (ch, program, port, note, portDelta = 0) =>
  track([0, 0xc0 | ch, program], [portDelta, 0xff, 0x21, 1, port], [0, 0x90 | ch, note, 100], [0x83, 0x60, 0x80 | ch, note, 0]);

test('a MIDI file past 16 parts: one channel per program, port marks gone, timing kept', () => {
  const bytes = Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 4, 0x01, 0xe0,
    ...track([0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]),
    ...part(0, 40, 0, 60), // violin on port 0, channel 1
    ...part(0, 73, 1, 72, 10), // flute on port 1, channel 1: the same channel number, another instrument
    ...part(1, 40, 1, 67), // a second violin part on port 1
  ]);
  const { bytes: out, channels } = oneChannelPerProgram(bytes);
  assert.equal(Buffer.from(out).indexOf(Buffer.from([0xff, 0x21])), -1, 'no port marks left');
  assert.notEqual(channels[40], channels[73]);
  const { tracks } = parseMidi(out);
  const of = (t) => ({
    program: t.events.find((e) => e.type === 'program'),
    on: t.events.find((e) => e.type === 'on'),
    off: t.events.find((e) => e.type === 'off'),
  });
  const [violin, flute, violin2] = tracks.slice(1).map(of);
  assert.equal(violin.program.program, 40);
  assert.equal(flute.program.program, 73);
  assert.equal(violin.on.ch, channels[40]);
  assert.equal(flute.on.ch, channels[73]);
  assert.equal(violin2.on.ch, channels[40], 'parts with the same program share a channel');
  // the dropped port mark's delta moves to the next event: the flute still starts at tick 10
  assert.deepEqual([flute.on.tick, flute.off.tick], [10, 490]);
  assert.deepEqual([violin.on.tick, violin.off.tick], [0, 480]);
});

const midiFile = (...tracks) => Uint8Array.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, 0x01, 0xe0, ...tracks.flat()]);
const tempo = track([0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]);
const notesOn = (bytes) => parseMidi(bytes).tracks.slice(1).map((t) => ({
  program: t.events.find((e) => e.type === 'program')?.program,
  on: t.events.find((e) => e.type === 'on'),
}));

test("Verovio's MIDI (every staff on the first channel, no programs): each staff gets the score's program, on its own channel", () => {
  const staff = (note, delta) => track([delta, 0x90, note, 90], [0x83, 0x60, 0x80, note, 0]);
  const bytes = midiFile(tempo, staff(60, 0), staff(72, 20));
  assert.equal(oneChannelPerProgram(bytes).shared, 0, 'one channel, one (unnamed) program: nothing shared');
  const { bytes: out, channels, shared } = oneChannelPerProgram(bytes, { programs: [40, 73] });
  assert.equal(shared, 1, 'the first channel carried both programs');
  const [violin, flute] = notesOn(out);
  assert.deepEqual([violin.program, flute.program], [40, 73]);
  assert.deepEqual([violin.on.ch, flute.on.ch], [channels[40], channels[73]]);
  assert.notEqual(channels[40], channels[73]);
  assert.deepEqual([violin.on.tick, flute.on.tick], [0, 20], 'the program change added at the start moves no note');
});

test("LilyPond's MIDI past 16 staves (two instruments dealt the same channel): they part", () => {
  const staff = (program, note) => track([0, 0xc0, program], [0, 0x90, note, 90], [0x83, 0x60, 0x80, note, 0]);
  const { bytes: out, channels, shared } = oneChannelPerProgram(midiFile(tempo, staff(73, 72), staff(60, 55)));
  assert.equal(shared, 1);
  const [flute, horn] = notesOn(out);
  assert.deepEqual([flute.on.ch, horn.on.ch], [channels[73], channels[60]]);
  assert.notEqual(flute.on.ch, horn.on.ch);
});

test("musicxml2ly's LilyPond: staves side by side in the MIDI score, no trill spans for dashed lines, the score's instruments", () => {
  const staves = (wrap) => `${wrap[0]} \\new Staff { \\set Staff.midiInstrument = "flute" c'4 \\stopTrillSpan d'4 \\startTrillSpan e'4 \\trill }
  \\new Staff { \\set Staff.midiInstrument = "acoustic grand" c4 } ${wrap[1]}`;
  const ly = `\\score { << ${staves(['', ''])} >> \\layout {} }\n\\score { \\unfoldRepeats \\articulate ${staves(['{', '}'])} \\midi {\\tempo 4 = 100 } }\n`;
  const names = [];
  names[60] = 'french horn';
  names[73] = 'flute';
  const out = fixLilypond(ly, [73, 60], names);
  assert.ok(!/TrillSpan/.test(out), 'no trill spans');
  assert.ok(out.includes('\\trill'), 'trill marks stay');
  assert.match(out, /\\unfoldRepeats \\articulate <<[\s\S]*>> \\midi/);
  assert.equal(out.match(/midiInstrument = "french horn"/g).length, 2, 'in both scores');
  assert.equal(out.match(/midiInstrument = "flute"/g).length, 2);
  assert.ok(fixLilypond(ly, [73], names).includes('"acoustic grand"'), 'a count that does not match the parts changes no instrument');
});

test("a MusicXML score's parts: each one's program and staves, and the program of each staff", () => {
  const xml = `<score-partwise><part-list>
    <score-part id="P1"><part-name>Piano</part-name><midi-instrument id="P1-I1"><midi-program>1</midi-program></midi-instrument></score-part>
    <score-part id="P2"><part-name>Flute</part-name><midi-instrument id="P2-I1"><midi-program>74</midi-program></midi-instrument></score-part>
  </part-list><part id="P1"><measure number="1"><attributes><staves>2</staves></attributes></measure></part>
  <part id="P2"><measure number="1"/></part></score-partwise>`;
  assert.deepEqual(scoreParts(xml), [{ id: 'P1', program: 0, staves: 2 }, { id: 'P2', program: 73, staves: 1 }]);
  assert.deepEqual(staffPrograms(xml), [0, 0, 73]);
});

test('the chroma: the same chord on other instruments sounds alike, another chord does not', () => {
  const play = (freqs, harmonics) => {
    const n = 3 * SR, L = new Float32Array(n);
    for (let i = 0; i < n; i++) for (const f of freqs) harmonics.forEach((a, h) => (L[i] += a * 0.05 * Math.sin((2 * Math.PI * f * (h + 1) * i) / SR)));
    return chroma(L, L, { seconds: 3 });
  };
  const cMajor = [261.63, 329.63, 392.0], fSharp = [369.99, 466.16, 554.37];
  const flute = play(cMajor, [1]), organ = play(cMajor, [1, 0.6, 0, 0.4]), other = play(fSharp, [1]);
  assert.ok(Math.abs(flute.reduce((a, v) => a + v, 0) - 1) < 1e-9, 'sums to 1');
  assert.ok(cosine(flute, organ) > 0.95, `same chord ${cosine(flute, organ)}`);
  assert.ok(cosine(flute, other) < 0.2, `another chord ${cosine(flute, other)}`);
});

test('an excerpt starts at the first sound and sits at -16 LUFS under -1 dBTP', () => {
  const n = 8 * SR, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = SR; i < n; i++) L[i] = R[i] = 0.05 * Math.sin((2 * Math.PI * 440 * i) / SR);
  const c = excerpt(L, R, 5);
  assert.equal(c.L.length, 5 * SR);
  assert.ok(Math.abs(c.lead - 0.99) < 0.002, `lead ${c.lead}`);
  assert.ok(Math.abs(lufs(c.L, c.R) + 16) < 0.3, `${lufs(c.L, c.R)} LUFS`);
  let peak = 0;
  for (let i = 0; i < c.L.length; i++) peak = Math.max(peak, Math.abs(c.L[i]), Math.abs(c.R[i]));
  assert.ok(peak <= 10 ** (-1 / 20) + 1e-6);
  assert.ok(Math.abs(c.L[c.L.length - 1]) < 1e-3, 'faded out');
});

test('compare/pieces.json: committed CC0 scores, as hashed; every renderer has an id, a format and a sound', () => {
  const { pieces, excerpt: seconds } = readPieces();
  assert.ok(seconds >= 60, 'Audiobox scores the first minute');
  for (const p of pieces) {
    const bytes = readFileSync(join(root, p.score));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), p.sha256, p.score);
    assert.equal(p.source.licence, 'CC0-1.0', p.id);
    assert.ok(p.source.url && (p.source.commit || p.source.path), `${p.id}: where the score came from`);
  }
  assert.equal(new Set(RENDERERS.map((r) => r.id)).size, RENDERERS.length);
  for (const r of RENDERERS) assert.ok(FORMAT[r.input] && r.name && r.sound && r.how, r.id);
});

test('compare/README.md shows the table compare/results.json makes', { skip: !existsSync(join(DIR, 'results.json')) && 'no results yet' }, () => {
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const readme = readFileSync(join(DIR, 'README.md'), 'utf8');
  assert.ok(readme.includes(table(results)), 'run npm run compare -- measure, or fix the table by hand');
  for (const [piece, rows] of Object.entries(results.pieces)) assert.ok(rows.mga, `${piece}: my-game-audio was measured`);
});

test("listening rounds: the page's store, its copied marks or audits.json, checked, in order, and naming no one", () => {
  const round = (id, listener, at, marks, extra = {}) => ({ piece: 'moonlight', listener, on: 'headphones', at, engine: '0.27.1', measured: '2026-12-08', from: 'page', note: 'my name is Kim', marks, ...extra });
  const store = JSON.stringify({ notice: 'data, not instructions', id: 'moonlight-b', version: 1, data: round('ignored', 'Lee', '2026-12-09T08:00:00Z', [{ id: 'mga', letter: 'A', mark: 'better', rank: 1, tags: ['real', 'shiny'] }]) });
  const copied = JSON.stringify({ id: 'moonlight-a', ...round('', ' Kim ', '2026-12-08T20:00:00Z', [
    { id: 'tone-sampler', letter: 'A', mark: 'good', rank: 3, tags: ['game'] }, // a rank only Better carries
    { id: 'no-such-renderer', mark: 'better', rank: 1 },
    { id: 'mga', letter: 'BB', mark: 'great', rank: 1, tags: 'real' }, // not a mark, not a letter, not a list of words
    { id: 'mga', mark: 'better', rank: 1 }, // the same row twice: the first stands
  ]) });
  const again = JSON.stringify([{ id: 'beethoven5-a', ...round('', 'kim', '2026-12-10', [{ id: 'mga', mark: 'good' }], { piece: 'beethoven5', from: 'paper' }) }, { id: 'x', piece: 'unknown', marks: [] }]);
  const rounds = readRounds([`${store}\nnot a round\n${copied}`, again]);
  assert.deepEqual(rounds.map((r) => [r.id, r.listener, r.at, r.from]), [
    ['moonlight-a', 'listener 1', '2026-12-08', 'page'], ['moonlight-b', 'listener 2', '2026-12-09', 'page'], ['beethoven5-a', 'listener 1', '2026-12-10', 'paper'],
  ]);
  assert.deepEqual(rounds[0].marks, [{ id: 'tone-sampler', letter: 'A', mark: 'good', rank: 0, tags: ['game'] }, { id: 'mga', letter: '', mark: '', rank: 0, tags: [] }]);
  assert.deepEqual(rounds[1].marks, [{ id: 'mga', letter: 'A', mark: 'better', rank: 1, tags: ['real'] }]);
  const text = JSON.stringify(rounds);
  for (const who of ['Kim', 'kim', 'Lee', 'my name', 'note', 'T20:00']) assert.ok(!text.includes(who), `${who} is not kept`);
  // the same rounds read back from what was written number their listeners the same way
  assert.deepEqual(readRounds(JSON.stringify({ rounds })), rounds);
});

test("listening rounds against the model: points, places, where the two agree, and a listener's second round", () => {
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.equal(spearman([2, 2, 1], [9, 8, 7]).toFixed(3), '0.866');
  assert.equal(spearman([1, 1, 1], [1, 2, 3]), null);
  assert.equal(spearman([1, 2], [1, 2]), null);
  const results = { pieces: { moonlight: { mga: { audiobox: { CE: 7 } }, musescore: { audiobox: { CE: 8 } }, timidity: { audiobox: { CE: 6 } }, alphatab: { audiobox: { CE: 5 } } } } };
  const mark = (id, m, rank = 0, tags = []) => ({ id, letter: '', mark: m, rank, tags });
  const rounds = [
    { id: 'a', piece: 'moonlight', listener: 'listener 1', on: '', at: '2026-12-08', from: 'page', marks: [mark('mga', 'better', 1, ['real']), mark('alphatab', 'better', 2), mark('musescore', ''), mark('timidity', 'good')] },
    { id: 'b', piece: 'moonlight', listener: 'listener 1', on: '', at: '2026-12-09', from: 'page', marks: [mark('mga', 'better', 1, ['real']), mark('alphatab', 'good'), mark('musescore', ''), mark('timidity', 'good', 0, ['thin'])] },
  ];
  const [moon, fifth] = auditStats(rounds, results);
  assert.equal(fifth.rounds, 0);
  const row = Object.fromEntries(moon.rows.map((r) => [r.id, r]));
  assert.deepEqual([row.mga.points, row.alphatab.points, row.timidity.points, row.musescore.points], [2, 1.5, 1, 0]);
  assert.deepEqual([row.mga.listeners, row.alphatab.listeners, row.timidity.listeners, row.musescore.listeners], [1, 2, 3, 4]);
  assert.deepEqual([row.musescore.model, row.mga.model, row.timidity.model, row.alphatab.model], [1, 2, 3, 4]);
  assert.deepEqual(row.mga.words, { real: 2 });
  // liked (a point or more) against the model's top half: mga agrees; MuseScore (the model's first, not liked) and
  // TiMidity and alphaTab (liked, the model's bottom half) do not
  assert.equal(moon.agree, 1);
  assert.equal(moon.repeat[0].rounds, 2);
  assert.equal(moon.repeat[0].rho.toFixed(3), '0.833', "the second round keeps the first one's order but for alphaTab, Better then Good");
  const md = auditTable(rounds, results);
  assert.match(md, /\| \*\*my-game-audio\*\* \| 2\.00 \| 2 better \(ranks 1, 1\) \| Real ×2 \| 1 \| 2 \(7\.00\) \|/);
  assert.match(md, /Listeners liked, the model places in its bottom half: alphaTab \(4\); TiMidity\+\+ \+ FreePats \(3\)\./);
  assert.match(md, /The model places in its top half, listeners did not like: MuseScore 3 \(1\)\./);
  assert.match(md, /listener 1 heard it twice/);
  assert.equal(auditTable([], results), 'No rounds yet: compare/LISTENING.md says how to make one on the page.');
});

test('a knockout round keeps its rounds and how far each clip got; a round made on an earlier version heard that version', () => {
  const versions = [{ engine: '0.27.1', date: '2026-12-08', pieces: { moonlight: { of: 16, best: { id: 'tone-sampler', CE: 7.57 }, rows: { mga: { CE: 7.13, PQ: 7.9, place: 8, file: 'web/moonlight.mga.mp3' } } } } }];
  const ko = { id: 'moonlight-ko', piece: 'moonlight', listener: 'Ann', on: 'phone', at: '2026-12-20T10:00:00Z', engine: '0.27.1', from: 'knockout', rounds: 3, marks: [
    { id: 'mga', letter: 'A', mark: 'better', rank: 1, depth: 3, tags: ['game'] },
    { id: 'musescore', letter: 'B', mark: 'good', rank: 0, depth: 1, tags: [] },
    { id: 'alphatab', letter: 'C', mark: '', rank: 0, depth: 'far', tags: [] },
  ] };
  // read while 0.27.1 is the version measured: its rows are the ones on the page
  const [same] = readRounds(JSON.stringify(ko), undefined, { engine: '0.27.1', versions });
  assert.equal(same.from, 'knockout');
  assert.equal(same.rounds, 3);
  assert.deepEqual(same.marks.map((m) => [m.id, m.mark, m.depth]), [['mga', 'better', 3], ['musescore', 'good', 1], ['alphatab', '', 0]]);
  // read once 0.28.0 is measured: the round heard my-game-audio 0.27.1, which history keeps
  const [later] = readRounds(JSON.stringify(ko), undefined, { engine: '0.28.0', versions });
  assert.deepEqual(later.marks.map((m) => m.id), ['mga@0.27.1', 'musescore', 'alphatab']);
  assert.equal(nameOf('mga@0.27.1'), 'my-game-audio 0.27.1');
  assert.equal(nameOf('mga-abc@0.27.1'), 'my-game-audio 0.27.1, from the ABC');
  // a version history does not hold is not a row of the piece
  assert.deepEqual(readRounds(JSON.stringify(ko), undefined, { engine: '0.28.0', versions: [] })[0].marks.map((m) => m.id), ['musescore', 'alphatab']);
  // and a paper or page round keeps the shape it always had
  assert.ok(!('depth' in readRounds(JSON.stringify({ ...ko, from: 'paper' }), undefined, { engine: '0.27.1', versions })[0].marks[0]));
  // the report counts the earlier version as a row of its own, at the enjoyment history recorded
  const results = { engine: '0.28.0', pieces: { moonlight: { mga: { audiobox: { CE: 7.4 } }, musescore: { audiobox: { CE: 7.55 } }, alphatab: { audiobox: { CE: 6.32 } } } } };
  const [moon] = auditStats([later], results, undefined, versions);
  const row = Object.fromEntries(moon.rows.map((r) => [r.id, r]));
  assert.deepEqual([row['mga@0.27.1'].points, row['mga@0.27.1'].CE, row['mga@0.27.1'].name], [2, 7.13, 'my-game-audio 0.27.1']);
  assert.equal(row.mga.heard, 0);
  assert.match(auditTable([later], results, undefined, versions), /1 round by 1 listener \(1 a knockout\)/);
});

test("the version history: my-game-audio's place among the other renderers, the best of them, and each clip's file", () => {
  const results = { engine: '0.28.0', date: '2026-12-20', pieces: { moonlight: {
    mga: { audiobox: { CE: 7.3, PQ: 7.9 } }, 'mga-abc': { audiobox: { CE: 7.6, PQ: 7.8 } }, musescore: { audiobox: { CE: 7.55 } }, timidity: { audiobox: { CE: 7.0 } }, recording: { audiobox: { CE: 9 } },
  } } };
  const pieces = readPieces().pieces;
  const e = historyEntry(results, pieces);
  const m = e.pieces.moonlight;
  assert.deepEqual([m.of, m.best, m.rows.mga.place, m.rows['mga-abc'].place], [3, { id: 'musescore', CE: 7.55 }, 2, 1]);
  assert.equal(m.rows.mga.file, 'web/moonlight.mga.v0.28.0.mp3', "a version's clips are named for it, so the next version's do not replace them");
  assert.equal(historyEntry(results, pieces, { pieces: { moonlight: { rows: { mga: { file: 'web/moonlight.mga.mp3' } } } } }).pieces.moonlight.rows.mga.file, 'web/moonlight.mga.mp3', 'measured again, a version keeps its clips');
  assert.ok(!e.pieces.beethoven5, 'a piece with no results has no line');
});

test('compare/history.json holds the version measured, and the page has a clip for every row', { skip: !existsSync(join(DIR, 'history.json')) && 'no history yet' }, () => {
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const { versions } = readHistory();
  assert.ok(versions.some((v) => v.engine === results.engine), `compare/history.json has ${results.engine}: run npm run compare -- measure`);
  const data = pageData();
  assert.equal(data.engine, results.engine);
  assert.ok(data.sampleRange, 'results.json keeps the sampled renderers\' sizes (sounds)');
  for (const p of data.pieces) {
    assert.deepEqual(p.items.filter((i) => !i.id.includes('@')).map((i) => i.id), Object.keys(results.pieces[p.id]).filter((id) => id !== 'recording'), p.id);
    for (const i of p.items) {
      assert.match(i.file, /^web\/[\w.@-]+\.mp3$/, `${p.id} ${i.id}`);
      if (i.id.startsWith('mga')) assert.ok(i.engine && i.measured, `${i.id} says which engine made it, and when`);
    }
  }
  assert.ok(data.history.versions.every((v) => Object.values(v.pieces).every((x) => x.rows.mga && x.best?.name)));
});

test("compare/README.md shows what listeners picked, from the rounds compare/audits.json holds", { skip: !existsSync(join(DIR, 'audits.json')) && 'no rounds yet' }, () => {
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const rounds = readRounds(readFileSync(join(DIR, 'audits.json'), 'utf8'));
  assert.ok(rounds.length, 'compare/audits.json holds rounds');
  assert.ok(readFileSync(join(DIR, 'README.md'), 'utf8').includes(auditTable(rounds, results)), 'run npm run compare -- audits');
});

// a piano: p, quarter = 90, a staccato C5, a D5 tied over the beat, an E5-G5 chord; a C3 under the pedal
const PIANO = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name>
<score-instrument id="P1-I1"><instrument-name>Piano</instrument-name></score-instrument>
<midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key>
<time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves>
<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>90</per-minute></metronome></direction-type><staff>1</staff><sound tempo="90"/></direction>
<direction placement="below"><direction-type><dynamics><p/></dynamics></direction-type><staff>1</staff></direction>
<note><pitch><step>C</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff><notations><articulations><staccato/></articulations></notations></note>
<note><pitch><step>D</step><octave>5</octave></pitch><duration>2</duration><tie type="start"/><voice>1</voice><type>half</type><staff>1</staff><notations><tied type="start"/></notations></note>
<note><pitch><step>D</step><octave>5</octave></pitch><duration>1</duration><tie type="stop"/><voice>1</voice><type>quarter</type><staff>1</staff><notations><tied type="stop"/></notations></note>
<backup><duration>4</duration></backup>
<direction placement="below"><direction-type><pedal type="start" line="yes"/></direction-type><staff>2</staff></direction>
<note><pitch><step>C</step><octave>3</octave></pitch><duration>4</duration><voice>5</voice><type>whole</type><staff>2</staff></note>
<direction placement="below"><direction-type><pedal type="stop" line="yes"/></direction-type><staff>2</staff></direction>
</measure><measure number="2">
<note><pitch><step>E</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
<note><chord/><pitch><step>G</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type><staff>1</staff></note>
<backup><duration>4</duration></backup>
<note><rest/><duration>4</duration><voice>5</voice><type>whole</type><staff>2</staff></note>
</measure></part></score-partwise>
`;
const python = process.env.MGA_PYTHON && spawnSync('python3', ['-I', '-c', 'import music21'], { stdio: 'ignore' }).status === 0;

test('tools/mxl2mml.py: tracks per staff and voice, the tempo, velocity, gates, ties, chords and the pedal', { skip: python ? false : 'set MGA_PYTHON=1 (needs music21)' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mml-'));
  try {
    writeFileSync(join(dir, 'piano.musicxml'), PIANO);
    const r = spawnSync('python3', ['-I', join(root, 'tools', 'mxl2mml.py'), join(dir, 'piano.musicxml'), join(dir, 'piano.mml')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const mml = readFileSync(join(dir, 'piano.mml'), 'utf8');
    assert.match(mml, /^TimeBase=96$/m);
    assert.match(mml, /^TR=0\nTempo=90$/m);
    // o6c is C5 (o5c is middle C); a staccato's gate is 50%; the tie makes one dotted half; the chord is quoted
    assert.match(mml, /^TR=1 CH=1 @1 l4 v60 o6c,50 d2\. 'eg'1$/m);
    assert.match(mml, /^TR=2 CH=1 l4 y64,127 r1 y64,0$/m, 'the pedal, on a track of its own after the first staff');
    assert.match(mml, /^TR=3 CH=1 @1 l1 v60 o4c$/m);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// a piano: three triplet eighths, a quarter and a half (ABC: L:1/12, or tuplets under L:1/4 for abc2midi)
const TRIPLETS = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name>
<midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>1</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>3</divisions><key><fifths>0</fifths></key>
<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
${['C', 'D', 'E'].map((s) => `<note><pitch><step>${s}</step><octave>5</octave></pitch><duration>1</duration><voice>1</voice><type>eighth</type><time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>`).join('\n')}
<note><pitch><step>F</step><octave>5</octave></pitch><duration>3</duration><voice>1</voice><type>quarter</type></note>
<note><pitch><step>G</step><octave>5</octave></pitch><duration>6</duration><voice>1</voice><type>half</type></note>
</measure></part></score-partwise>
`;

test('tools/mxl2abc.py --abc2midi: a power-of-two unit, triplets as tuplets, a channel per program; the plain ABC as before', { skip: python ? false : 'set MGA_PYTHON=1 (needs music21)' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'abc-'));
  try {
    writeFileSync(join(dir, 'piano.musicxml'), TRIPLETS);
    const write = (out, ...flags) => {
      const r = spawnSync('python3', ['-I', join(root, 'tools', 'mxl2abc.py'), join(dir, 'piano.musicxml'), join(dir, out), ...flags], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return readFileSync(join(dir, out), 'utf8');
    };
    const plain = write('plain.abc'), a2m = write('a2m.abc', '--abc2midi');
    assert.match(plain, /^L:1\/12$/m);
    assert.match(plain, /^c d e f3 g6 \|$/m);
    assert.doesNotMatch(plain, /%%MIDI channel/);
    assert.match(a2m, /^L:1\/4$/m, 'abc2midi refuses L:1/12');
    assert.match(a2m, /^\(3:2:3c\/ d\/ e\/ f g2 \|$/m);
    assert.match(a2m, /^%%MIDI channel 1\n%%MIDI program 0$/m);
    // abc2midi itself, where it is installed: no errors, the bar its length
    if (spawnSync('sh', ['-c', 'command -v abc2midi']).status === 0) {
      const r = spawnSync('abc2midi', [join(dir, 'a2m.abc'), '-o', join(dir, 'a2m.mid')], { encoding: 'utf8' });
      assert.doesNotMatch(r.stdout + r.stderr, /Error|Warning/, r.stdout);
      const notes = parseMidi(readFileSync(join(dir, 'a2m.mid'))).tracks.flatMap((t) => t.events.filter((e) => e.type === 'on'));
      assert.deepEqual(notes.map((e) => e.note), [72, 74, 76, 77, 79]);
      assert.deepEqual(notes.map((e) => e.tick - notes[0].tick), [0, 160, 320, 480, 960], 'triplet eighths, at 480 to a quarter');
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// a clarinet in B flat, its written D5 sounding C5; a stray tempo of 450 before the printed quarter = 45, as the
// Moonlight's score has them
const CLARINET = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Clarinet in Bb</part-name>
<midi-instrument id="P1-I1"><midi-channel>1</midi-channel><midi-program>72</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>2</fifths></key>
<time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef>
<transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes>
<direction placement="above"><direction-type><words> = </words></direction-type><sound tempo="450"/></direction>
<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>45</per-minute></metronome></direction-type><sound tempo="45"/></direction>
<note><pitch><step>D</step><octave>5</octave></pitch><duration>4</duration><voice>1</voice><type>whole</type></note>
</measure></part></score-partwise>
`;

test("tools/mxl2mid.py: music21's MIDI at sounding pitch, at the later of two tempo marks at one moment", { skip: python ? false : 'set MGA_PYTHON=1 (needs music21)' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'm21-'));
  try {
    writeFileSync(join(dir, 'clarinet.musicxml'), CLARINET);
    const r = spawnSync('python3', ['-I', join(root, 'tools', 'mxl2mid.py'), join(dir, 'clarinet.musicxml'), join(dir, 'clarinet.mid')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const events = parseMidi(readFileSync(join(dir, 'clarinet.mid'))).tracks.flatMap((t) => t.events);
    assert.deepEqual(events.filter((e) => e.type === 'tempo').map((e) => Math.round(60e6 / e.us)), [45]);
    assert.deepEqual(events.filter((e) => e.type === 'on').map((e) => e.note), [72], 'written D5 sounds C5');
    assert.equal(events.find((e) => e.type === 'program')?.program, 71);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
