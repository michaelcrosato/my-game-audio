// Seamless loops: a cue's head and loop play as one continuous piece of music, with no gap and no click at either
// seam (head into loop, loop into itself); layers are stems that add up to the mix. Heavier songs are in
// loop-seams.test.mjs and loop-orchestral.test.mjs, so the files run in parallel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCue, renderOnce, cuesOf, layersOf, tailOf, freeze, cueKey, estimateNorm, guessNorm, knownNorm, normKey } from '../engine/loop.mjs';
import { renderSong, renderStream, renderPart, soundFor, overAfter, leadOf } from '../engine/render.mjs';
import { arrange } from '../engine/score.mjs';
import { build, RANGES } from '../engine/instruments.mjs';
import { PRESETS } from '../engine/orchestra.mjs';
import { VERSION } from '../engine/version.mjs';
import { SR } from '../engine/dsp.mjs';
import { loadSong } from './helpers.mjs';
import { playback, click, cueOf, checkFold, checkSeams } from './loophelpers.mjs';

test('cues: named loops, intro and loop, or the whole form', async () => {
  const chip = await loadSong('chiptune');
  assert.deepEqual(cuesOf(chip), { main: { intro: ['intro'], body: ['A', 'B', 'A2'] } });
  const orch = await loadSong('orchestral');
  assert.deepEqual(Object.keys(cuesOf(orch)), ['main', 'climax']);
  assert.deepEqual(cuesOf({ form: ['x', 'y'] }), { main: { intro: [], body: ['x', 'y'] } });
});

test('layers: named groups of parts, the rest in "base"', async () => {
  const chip = await loadSong('chiptune');
  assert.deepEqual(layersOf(chip), { drums: ['noise'], base: ['pulse1', 'pulse2', 'tri'] });
  assert.deepEqual(layersOf({ parts: { a: {}, b: {} } }), { base: ['a', 'b'] });
  assert.throws(() => layersOf({ parts: { a: {} }, layers: { x: ['nope'] } }), /layer x: unknown part "nope"/);
  assert.throws(() => layersOf({ parts: { a: {} }, layers: { x: ['a'], y: ['a'] } }), /already assigned/);
});

test('a long opening rest is preserved but the preview gain uses the first notes', async () => {
  const s = {
    bpm: 60, grid: 4, form: ['A'], instruments: { x: 'chip_pulse' },
    parts: { p: { inst: 'x', gain: -12 } }, sections: { A: { bars: 2, parts: { p: '| .:4 | G4:4 |' } } },
  };
  const g = estimateNorm(s);
  assert.ok(g > 3 && g <= 30, String(g));
  s.sections.A.parts.p = '| .:4 |';
  assert.equal(estimateNorm(s), 0);
});

test('the tail covers the longest ring and reverb', async () => {
  const orch = await loadSong('orchestral');
  assert.ok(tailOf(orch) >= 8, `orchestral tail ${tailOf(orch)} s (harp rings 8 s)`);
});

test('chiptune: head and loop equal a continuous render of intro and body played three times (dry, unmastered)', () => checkFold('chiptune', 'main'));

test('chiptune: no click at the head-to-loop seam or the loop seam, with every effect and the master', () => checkSeams('chiptune'));

test('layer stems add up to the mix, and each layer alone is clean at the seams', async () => {
  const r = await cueOf('chiptune');
  assert.deepEqual(r.layers, ['drums', 'base']);
  const drums = playback(r, (st) => st.drums);
  for (const s of drums.seams) assert.ok(click(drums.x, s) <= 1.5, `drums layer seam at ${(s / SR).toFixed(3)} s`);
  // with one layer muted the other still loops seamlessly
  const base = playback(r, (st) => st.base);
  for (const s of base.seams) assert.ok(click(base.x, s) <= 1.5, `base layer seam at ${(s / SR).toFixed(3)} s`);
});

test('bars and beats: the timing a player needs for bar and beat callbacks', async () => {
  const r = await cueOf('chiptune');
  assert.equal(r.introBars.length, 2);
  assert.equal(r.bodyBars.length, 20);
  assert.ok(Math.abs(r.intro - 3.2) < 1e-9 && Math.abs(r.body - 32) < 1e-9);
  for (const b of r.bodyBars) assert.equal(b.beats, 4);
  assert.deepEqual(r.bodyBars.slice(0, 3).map((b) => +b.t.toFixed(6)), [0, 1.6, 3.2]);
});

test('a second cue enters without its intro; renders are deterministic; keys follow the song', async () => {
  const song = await loadSong('orchestral');
  const chip = await loadSong('chiptune');
  const c = await cueOf('chiptune'), d = renderCue(chip);
  for (const n of c.layers) assert.deepEqual(c.loop[n].L, d.loop[n].L);
  assert.notEqual(c.entry, c.head, 'a cue with an intro has a separate entry');
  assert.equal(c.entry.base.L.length, Math.round(c.headLoopAt * SR));
  assert.throws(() => renderCue(song, { cue: 'nope' }), /no cue "nope"/);
  assert.equal(cueKey(song), cueKey(song));
  assert.notEqual(cueKey(song), cueKey({ ...song, seed: 99 }));
  assert.notEqual(cueKey(song, 'main'), cueKey(song, 'climax'));
  const f = freeze({ ...song, sections: { ...song.sections, intro: { ...song.sections.intro, parts: { ...song.sections.intro.parts, harp: () => '| .:16 | .:16 |' } } } });
  assert.equal(f.sections.intro.parts.harp, '| .:16 | .:16 |');
});

test('a one-shot render (a stinger) is mastered like a song', async () => {
  const song = await loadSong('chiptune');
  const r = renderOnce(song, song.stingers.win);
  assert.ok(r.seconds > 3.2 && r.seconds < 3.2 + 3, `${r.seconds} s: two bars at 150 BPM and no more of its 3 s tail than sounds`);
  assert.ok(r.L.subarray(-441).every((x) => Math.abs(x) < 1e-3), 'it has died away');
  let peak = 0;
  for (let i = 0; i < r.L.length; i++) peak = Math.max(peak, Math.abs(r.L[i]), Math.abs(r.R[i]));
  assert.ok(peak < 0.8 && peak > 0.1, `peak ${peak}`);
});

test('a note is over when soundFor says: every instrument, held, short, rolled and pedalled', () => {
  const at = 0.5;
  for (const [name, { spec, family }] of Object.entries(PRESETS.instruments)) {
    const tokens = name === 'percussion' ? Object.keys(spec.kit) : [null];
    for (const drum of tokens) for (const [dur, art] of [[0.15, ''], [1.2, ''], [0.8, '~']]) {
      const [lo, hi] = RANGES[name] ?? [36, 84], N = 32 * SR, L = new Float32Array(N), R = new Float32Array(N);
      const ev = { t: at, dur, midi: drum ? null : Math.round((lo + hi) / 2), drum, vel: 1, art, seed: 5, pan: 0, ci: 0, cn: 1, level: 0.9, next: 5, quarter: 0.5, vowel: 'a', syl: family === 'voices' ? 'strengths' : undefined };
      const damperAt = (t) => t + 0.4; // the pedal comes up a little after the key
      build(spec).render(ev, { L, R }, { pan: () => [1, 1], levelAt: () => 0.9, damperAt });
      const end = Math.ceil((at + soundFor(spec, ev, damperAt)) * SR);
      let last = N - 1;
      while (last > 0 && L[last] === 0 && R[last] === 0) last--;
      assert.ok(last < end, `${name}${drum ? ` ${drum}` : ''} ${dur} s ${art}: sounds until ${(last / SR - at).toFixed(2)} s, soundFor says ${(end / SR - at).toFixed(2)}`);
    }
  }
});

test('the loudness gain guessed before the exact render: from the loudest passage, for a loop and for a piece that opens softly', () => {
  const quiet = Array(8).fill('| C5:4 E5:4 G5:4 E5:4 |').map((x) => x.slice(1, -1)).join('|'), loud = Array(8).fill('| [C4 E4 G4 C5]:4 [C4 E4 G4 C5]:4 [B3 D4 G4 B4]:8 |').map((x) => x.slice(1, -1)).join('|');
  const song = {
    title: 'soft, then loud', bpm: 120, meter: [4, 4], grid: 16, seed: 3, tail: 2, stage: { seat: 'stalls' },
    instruments: { fl: 'flute', br: 'trombone', vn: 'violins' }, buses: { hall: PRESETS.hall }, master: PRESETS.master,
    parts: { fl: { inst: 'fl', sends: { hall: -8 } }, br: { inst: 'br', sends: { hall: -8 } }, vn: { inst: 'vn', sends: { hall: -12 } } },
    sections: { soft: { bars: 8, parts: { fl: `|${quiet}|` }, dyn: { fl: '| pp |' } }, full: { bars: 8, parts: { fl: `|${quiet}|`, br: `|${loud}|`, vn: `|${quiet}|` }, dyn: { '*': '| ff |' } } },
    form: ['soft', 'full'],
  };
  const exact = renderSong(song).stats.normDb, guess = estimateNorm(song, { form: song.form });
  assert.ok(Math.abs(guess - exact) < 3, `a piece: guessed ${guess.toFixed(1)}, exact ${exact.toFixed(1)}`);
  const cue = { ...song, form: ['full'] }, loop = renderCue(cue).normDb, near = estimateNorm(cue);
  assert.ok(Math.abs(near - loop) < 2, `a loop: guessed ${near.toFixed(1)}, exact ${loop.toFixed(1)}`);
  // a gain the song carries is used if it is this engine's, and this music's: a game may have changed it since
  const carries = (more, norm) => ({ ...cue, ...more, norm: { engine: VERSION, of: normKey(cue), main: -4.2, ...norm } });
  assert.equal(knownNorm(carries()), -4.2);
  assert.equal(knownNorm(carries({ title: 'Another name' })), -4.2);
  assert.equal(knownNorm(carries({}, { engine: '0.1.0' })), null);
  assert.equal(knownNorm(carries(), 'once'), null);
  assert.equal(knownNorm(carries({ master: { lufs: -26 } })), null);
  assert.equal(cueKey(carries()), cueKey(cue), 'and it is no reason to render again');
});

test('a piece played once ends when its sound does, not after the longest sound an instrument could make', () => {
  const one = (inst) => renderOnce({ bpm: 120, grid: 4, form: ['A'], instruments: { x: inst }, parts: { a: { inst: 'x' } }, sections: { A: { bars: 1, parts: { a: '| C5:2 E5:2 |' } } }, master: { lufs: -20 } });
  for (const inst of ['harp', 'chip_pulse', 'violins']) {
    const r = one(inst);
    let last = r.L.length - 1;
    while (last > 0 && Math.abs(r.L[last]) < 1e-4 && Math.abs(r.R[last]) < 1e-4) last--;
    assert.ok(r.seconds >= last / SR && r.seconds < 12, `${inst}: ${r.seconds.toFixed(1)} s, heard for ${(last / SR).toFixed(1)}`);
  }
});

test('a cue whose numbers do not add up says which, and makes no silence', () => {
  const bad = (more) => ({ bpm: 120, grid: 4, form: ['A'], instruments: { x: 'chip_pulse' }, parts: { a: { inst: 'x', ...more } }, sections: { A: { bars: 1, parts: { a: '| C5:4 |' } } } });
  assert.throws(() => renderCue(bad({ gain: '-6 dB' }).parts.a.gain === '-6 dB' ? { ...bad({}), master: { lufs: 'loud' } } : bad({})), /master: lufs is "loud"/);
  assert.throws(() => renderCue({ ...bad({ sends: { r: -6 } }), buses: { r: { type: 'reverb', rt60: 0 } } }), /bus r: rt60 is 0/);
  assert.throws(() => renderOnce(bad({ pan: 'left' })), /part a: pan is "left"/);
});

test('the guess at a cue\'s loudness: from its opening as it streams, and right where notes are held, sparse or swelling', () => {
  const make = (parts, lines, bars, dyn = {}) => ({ bpm: 100, grid: 4, form: ['A'], room: 'hall', instruments: Object.fromEntries(Object.entries(parts).map(([p, inst]) => [p, inst])), parts: Object.fromEntries(Object.keys(parts).map((p) => [p, { inst: p }])), sections: { A: { bars, parts: lines, dyn } } });
  const cases = {
    'strings hold, a flute joins in bar 5': make({ s: 'violins', f: 'flute' }, { s: '| [G3 D4 B4]:4 |' + ' -:4 |'.repeat(7), f: '| .:4 | .:4 | .:4 | .:4 | D5 E5 F#5 G5 | A5:4 | B5 A5 G5 F#5 | G5:4 |' }, 8),
    'soft piano, then the strings': make({ p: 'piano', s: 'violins' }, { p: '| C4 E4 G4 C5 |' + ' C4 E4 G4 C5 |'.repeat(7), s: '| .:4 | .:4 | .:4 | .:4 | [C4 E4 G4]:4 | [C4 F4 A4]:4 | [B3 D4 G4]:4 | [C4 E4 G4]:4 |' }, 8, { p: '| p |' + ' - |'.repeat(7), s: '| f |' + ' - |'.repeat(7) }),
    'a plucked note every two bars': make({ s: 'synth_pluck' }, { s: '| C5 .:3 | .:4 | G4 .:3 | .:4 |' }, 4),
    'one chord that swells': make({ s: 'cellos' }, { s: '| [C3 G3 E4]:4 |' + ' -:4 |'.repeat(7) }, 8, { s: '| pp< |' + ' - |'.repeat(6) + ' ff |' }),
  };
  for (const [name, song] of Object.entries(cases)) {
    const exact = renderCue(song).normDb, guess = estimateNorm(song);
    assert.ok(Math.abs(guess - exact) < (/every two bars/.test(name) ? 4 : 2), `${name}: guessed ${guess.toFixed(1)}, exact ${exact.toFixed(1)}`);
  }
  // music that opens as it goes on needs nothing rendered for it: the stream says how loud it is
  const even = make({ s: 'violins' }, { s: '| C5 D5 E5 D5 | E5 F5 G5 F5 | E5 D5 C5 D5 | C5:4 |' }, 4), guess = guessNorm(even);
  assert.equal(typeof guess, 'function');
  const chunks = [], { normDb } = renderCue(even);
  renderStream(even, { first: 2, normDb: guess, onChunk: (c) => chunks.push(c) });
  assert.ok(chunks.length > 1 && chunks.every((c) => c.normDb === chunks[0].normDb) && Math.abs(chunks[0].normDb - normDb) < 1.5, `${chunks[0].normDb.toFixed(1)}, exact ${normDb.toFixed(1)}`);
});

test('a held note keeps its level to its end, and small notes and long releases sound in full', () => {
  const S = (inst, line, dyn, more) => ({ bpm: 60, grid: 4, form: ['A'], instruments: { x: inst }, parts: { a: { inst: 'x', humanize: 0.02 } }, sections: { A: { bars: line.split('|').length - 2, parts: { a: line }, ...(dyn ? { dyn: { a: dyn } } : {}) } }, master: { lufs: false }, ...more });
  const level = (r, a, b) => { let e = 0; for (let i = Math.round(a * SR); i < b * SR; i++) e += r.L[i] ** 2 + r.R[i] ** 2; return 10 * Math.log10(e / ((b - a) * SR) + 1e-30); };
  // pp to the bar line, where ff is marked over a rest: it used to burst at the end, 5 to 17 dB louder
  for (const inst of ['violins', 'organ', 'flute']) {
    const r = renderSong(S(inst, '| E4:4 | .:4 |', '| pp | ff |'));
    assert.ok(level(r, 3.95, 4.05) < level(r, 3, 3.9) + 1, `${inst}: ${level(r, 3.95, 4.05).toFixed(1)} dB after ${level(r, 3, 3.9).toFixed(1)}`);
  }
  // a pad that fades for six seconds, under nothing else
  const pad = renderSong(S({ type: 'va', amp: { a: 0.1, s: 1, r: 6 } }, '| C4:4 | .:4 | .:4 | .:4 |'));
  assert.ok(level(pad, 9, 9.5) > -100 && level(pad, 10.5, 11) < -150, `${level(pad, 9, 9.5).toFixed(0)}, ${level(pad, 10.5, 11).toFixed(0)}`);
  // a cymbal written as the small note before a snare stroke rings on over it
  const kit = { c: { type: 'plate', f: [300, 9000], d: 2.5 }, s: { type: 'snare', tone: [190, 330], td: 0.1, nd: 0.15, nf: [1500, 10000] } };
  const long = soundFor({ type: 'drums', kit }, { dur: 1, drum: 'c', art: '', ci: 0 });
  assert.ok(overAfter({ type: 'drums', kit }, { t: 0, dur: 1, drum: 's', art: '', ci: 0, grace: ['c'] }) > long - 0.1);
  // thirty small notes take a second and a half, and start that long before
  const run = Array.from({ length: 30 }, (_, k) => 60 + k), ev = { t: 5, dur: 1, midi: 91, art: '', ci: 0, grace: run };
  assert.ok(leadOf(ev) > 1.5 && leadOf(ev) < 1.8);
});

test('renderPart gives a part\'s whole track, rests and all', () => {
  const song = { bpm: 60, grid: 4, form: ['A'], instruments: { x: 'chip_pulse' }, parts: { a: { inst: 'x' }, b: { inst: 'x', double: 0.5 } }, sections: { A: { bars: 6, parts: { a: '| C5:4 | .:4 | .:4 | .:4 | .:4 | C5:4 |', b: '| .:4 | .:4 | .:4 | C4:4 | .:4 | .:4 |' } } } };
  const arr = arrange(song), N = 26 * SR, [one] = renderPart(song, arr, 'a', N), two = renderPart(song, arr, 'b', N);
  assert.deepEqual([one.L.length, two.length, two[0].L.length, two[0].R], [N, 2, N, null]);
  assert.ok(one.L[Math.round(20.5 * SR)] !== 0 && one.L[Math.round(10 * SR)] === 0 && two[0].L[Math.round(12.5 * SR)] !== 0);
});
