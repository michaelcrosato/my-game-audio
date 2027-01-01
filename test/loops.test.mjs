// Bars of a score as a loop (engine/excerpt.mjs), found in its notes (engine/loopfind.mjs), and played harder or softer
// or to its end by the player: the notes stay the composer's, and every pass is the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gainsOf } from '../tools/gains.mjs';
import { trustedIds } from '../tools/game-list.mjs';
import { prepareScore } from '../tools/score-export.mjs';
import { excerpt, loopOf, familyLayers, findLoops, findLadders, arrange, importABC, importScore, renderCue, cueForm, cuesOf, createPlayer, SR } from '../engine/index.mjs';

const quiet = { log: () => {} };
const score = async (id) => {
  const lib = JSON.parse(readFileSync(new URL('../library/library.json', import.meta.url), 'utf8')), p = lib.pieces.find((x) => x.id === id);
  return (await importScore(readFileSync(new URL(`../library/${p.file}`, import.meta.url)), { fileName: p.file, ...quiet, ...p.import })).song;
};
// what sounds in [t0, t1): "time from t0 : pitch", without the players' looseness
const strict = (song) => ({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0, velVar: 0 }])) });
const heard = (arr, t0 = 0, t1 = Infinity) => Object.values(arr.parts).flatMap((p) => p.events.filter((e) => e.t >= t0 - 1e-4 && e.t < t1 - 1e-4).map((e) => `${(e.t - t0).toFixed(2)}:${e.midi ?? e.drum}`)).sort();

const TUNE = `X:1
T:Tune
M:4/4
L:1/4
Q:1/4=120
K:C
V:1 name="Violins"
V:2 name="Trumpet"
[V:1] !p!C D E F|!f!G A B c|c B A G|F E D C|C D E F|G A B c|c B A G|F E D [CEG]-|[CEG]4|]
[V:2] z4|z4|c4|d4|z4|z4|c4|d4|e4|]
`;

test('an excerpt is those bars of the whole: its notes, its tempo, the dynamic in force and a note held into it', async () => {
  const song = strict(importABC(TUNE, quiet).song), whole = arrange(song), bars = whole.timeline;
  const cut = excerpt(song, { from: 3, to: 4 }), arr = arrange(cut);
  assert.deepEqual(arr.errors, []);
  assert.deepEqual(heard(arr), heard(whole, bars[2].t0, bars[4].t0));
  assert.ok(Math.abs(arr.duration - (bars[4].t0 - bars[2].t0)) < 1e-6);
  assert.ok(Math.abs(arr.parts.vn.levelRaw(0.1) - whole.parts.vn.levelRaw(bars[2].t0 + 0.1)) < 0.03, 'forte since bar 2');
  // bar 9 only holds the chord struck in bar 8: alone, it is struck again
  assert.deepEqual(heard(arrange(excerpt(song, { from: 9, to: 9 }))).filter((x) => /:(60|64|67)$/.test(x)).length, 3);
  assert.deepEqual(Object.keys(excerpt(song, { from: 1, to: 2 }).parts), ['vn'], 'the trumpet rests in these bars, so it is not there');
  assert.throws(() => excerpt(song, { from: 3, to: 99 }), /bars 3 to 99 of 9/);
});

test('a loop: an intro once, the bars for ever at one tempo, an ending, families as layers; no note changed', async () => {
  const song = await score('beethoven-symphony-7-ii');
  const loop = loopOf(song, { bars: [75, 98], intro: [3, 6], ending: [271, 278] });
  assert.ok(loop.stingers.end.length);
  const { intro, body } = cuesOf(loop).main, whole = arrange(strict(song)), cut = arrange({ ...strict(loop), form: body });
  assert.ok(intro.length && body.length);
  const notes = (arr, a, b) => heard(arr, a, b).map((x) => x.split(':')[1]).sort().join(' ');
  assert.equal(notes(cut, 0, Infinity), notes(whole, whole.timeline[74].t0, whole.timeline[98].t0), 'the same notes');
  const tempos = new Set(cut.timeline.map((b) => (b.t1 - b.t0).toFixed(5)));
  assert.equal(tempos.size, 1, 'steady');
  assert.equal(loop.dynamics.range, 0.6);
  assert.deepEqual(loop.intensity, Object.keys(loop.layers));
  assert.ok(loop.layers.brass.length && !loop.layers.strings, `the strings carry it: ${loop.intensity}`);
  assert.deepEqual(familyLayers(loopOf(song, { bars: [3, 26] })), { layers: {}, intensity: [] }, 'the strings alone are no layers');
});

test('phrases are shaped alike in every pass, so the loop is the same music as the bars before it', async () => {
  const song = await score('mozart-eine-kleine-nachtmusik');
  const loop = { ...loopOf(song, { bars: [11, 26], intro: [5, 10], layers: false }), stage: song.stage };
  const full = { ...loop, ...cueForm(cuesOf(loop).main) }, arr = arrange(full);
  const [, one, two, three] = [...full.passes, full.form.length].map((i) => (arr.starts[i] ? arr.timeline[arr.starts[i].bar0].t0 : arr.duration));
  assert.ok(two - one > 5);
  for (const [name, p] of Object.entries(arr.parts)) {
    const pass = (a, b) => p.events.filter((e) => e.step != null && e.t >= a - 0.05 && e.t < b - 0.05);
    const first = pass(one, two), second = pass(two, three);
    assert.equal(first.length, second.length, name);
    // the curve is kept in steps of 50 ms, so a note on a phrase's edge may land a hair either side of it
    const off = first.map((e, i) => Math.abs(e.level - second[i].level));
    assert.ok(Math.max(0, ...off) < 0.03, `${name}: ${Math.max(...off).toFixed(3)}`);
    assert.ok(off.reduce((a, x) => a + x, 0) / (off.length || 1) < 0.002, name);
  }
});

test('findLoops: a strain the composer repeats is a loop whose seam is written, and a full stop costs it its place', () => {
  // A A B A: bars 1 to 8 come back, so the way from bar 8 into bar 1 is in the score
  const a = 'E2 G2|A2 c2|B A G E|D2 G,2|E2 G2|A2 c2|B d c A|G F E D|', b = 'c4|B2 A2|G4|F2 E2|D4|E2 F2|G2 A2|B4|';
  const { song } = importABC(`X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\n${a}${a}${b}${a}C4|]`, quiet);
  const [best] = findLoops(song);
  assert.equal(best.join, 'written');
  assert.equal(best.bars[1] - best.bars[0] + 1, best.whole);
  assert.ok(best.whole % 8 === 0 && (best.bars[0] - 1) % 8 === 0, `whole strains: ${best.bars}`);
  assert.ok(Math.abs(best.seconds - best.whole * 2.4) < 0.1);
});

test('findLadders: Pachelbel\'s ground comes round seven times, eight bars each, fuller as it goes', async () => {
  const [ladder] = findLadders(await score('pachelbel-canon'));
  assert.equal(ladder.bars, 8);
  assert.deepEqual([ladder.steps[0], ladder.steps.at(-1)], [[2, 9], [50, 57]]);
  assert.ok(Math.max(...ladder.density) > 1.5 * ladder.density[0]);
});

// four bars of 4/4, a second each, with what a test adds
const bars = (sections, form, more = {}) => ({ bpm: 240, meter: [4, 4], grid: 16, instruments: { i: 'flute', j: 'violins' }, parts: { a: { inst: 'i', humanize: 0, velVar: 0 }, b: { inst: 'j', humanize: 0, velVar: 0 } }, sections, form, phrasing: 0, ...more });
const raw = (song, part = 'a') => { const { parts, timeline } = arrange(song); return timeline.map((b) => [0.02, 0.5, 0.97].map((x) => Math.round(parts[part].levelRaw(b.t0 + x * (b.t1 - b.t0)) * 100) / 100)); };

test('a crescendo that the last bar of an excerpt cuts off still gets there, and the same bars earlier on are left alone', () => {
  const song = bars({ s: { bars: 4, parts: { a: '| C5:16 | D5:16 | E5:16 | F5:16 |' }, dyn: { a: '| p | - | p< | ff |' } } }, ['s']);
  const whole = raw(song), cut = raw(excerpt(song, { from: 1, to: 3 })), loop = raw(loopOf(song, { bars: [1, 3], range: 1 }));
  for (const [k, x] of [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]) assert.ok(Math.abs(cut[k][x] - whole[k][x]) < 0.07 && Math.abs(loop[k][x] - whole[k][x]) < 0.07, `bar ${k + 1}: ${cut[k]} and ${loop[k]} for ${whole[k]}`);
  // from an earlier bar, and in a bar with marks of its own
  const long = bars({ s: { bars: 4, parts: { a: '| C5:16 | D5:16 | E5:16 | F5:16 |' }, dyn: { a: '| p< | - | - | ff |' } }, u: { bars: 2, parts: { a: '| C5:16 | D5:16 |' }, dyn: { a: '| f | mf:8 p<:8 |' } } }, ['s', 'u', 'u', 's']);
  assert.ok(raw(excerpt(long, { from: 1, to: 3 }))[2][2] > 0.7);
  const twice = excerpt(long, { from: 5, to: 8 });
  assert.equal(twice.form.length, 2);
  assert.notEqual(twice.form[0], twice.form[1], 'the second time round ends otherwise');
  assert.deepEqual(raw(twice)[1], raw(long)[5]);
});

test('an excerpt keeps a pedal that is down, a tremolo, a technique, a vowel and a roll that go on, and each meter its tempo', () => {
  const song = bars({
    one: { bars: 1, parts: { a: '| C5:16 |' }, pedal: '| P:16 |' }, two: { bars: 1, parts: { a: '| G4:8 A4:8 |' } }, three: { bars: 1, parts: { a: '| G4:16 |' }, pedal: '| U:16 |' },
  }, ['one', 'two', 'three']);
  const cut = arrange(excerpt(song, { from: 2, to: 3 }));
  assert.deepEqual(cut.errors, []);
  assert.deepEqual(cut.pedal.map((e) => [e.type, e.t]), [['P', 0], ['U', 1]]);
  const held = arrange(excerpt(bars({ x: { bars: 2, parts: { b: '| D5:16~%pont | -:16 |' } } }, ['x']), { from: 2, to: 2 })).parts.b.events[0];
  assert.deepEqual([held.art, held.tech], ['~', ['pont']]);
  const sung = bars({ x: { bars: 2, parts: { a: '| E4:16@freu | -:16 |', b: '| bd:16~ | -:8 bd:8 |' } } }, ['x'], { instruments: { i: 'soprano_choir', j: 'percussion' } }), rest = arrange(excerpt(sung, { from: 2, to: 2 }));
  assert.equal(rest.parts.a.events[0].vowel, 'o');
  assert.deepEqual(rest.parts.b.events.map((e) => [e.drum, e.art]), [['bd', '~'], ['bd', '']], 'a roll goes on, and a stroke would not');
  const meters = bars({ six: { bars: 2, meter: [6, 8], grid: 12, bpm: 90, parts: { a: '| C5:12 | D5:12 |' } }, two: { bars: 1, meter: [2, 4], grid: 8, bpm: 60, parts: { a: '| E5:8 |' } } }, ['six', 'two']);
  const seconds = (s) => arrange(s).timeline.map((b) => Math.round((b.t1 - b.t0) * 100) / 100);
  assert.deepEqual(seconds(excerpt(meters, { from: 1, to: 3, steady: true })), seconds(meters));
  assert.deepEqual(seconds(excerpt(meters, { from: 1, to: 3, steady: 180 })).map((x, i) => Math.round((seconds(meters)[i] / x) * 10) / 10), [2, 2, 2]);
});

test('a loop of a song written with presets by name has its families as layers, and none of the tiers it was cut from', async () => {
  const song = bars({ s: { bars: 4, parts: { a: '| C5:16 | D5:16 | E5:16 | F5:16 |', b: '| C4:16 | . | . | D4:16 |' } } }, ['s'], { instruments: { i: { preset: 'violins', attack: 0.1 }, j: 'trumpet' } });
  assert.deepEqual(familyLayers(song), { layers: { brass: ['b'] }, intensity: ['brass'] });
  const cut = excerpt({ ...song, tiers: [{ cue: 'main', from: 0 }, { cue: 'full', from: 0.5 }], loops: { main: { body: ['s'] }, full: { body: ['s'] } }, intensity: ['brass'] }, { from: 1, to: 2 });
  assert.deepEqual(['tiers', 'loops', 'intensity'].filter((k) => k in cut), []);
  assert.deepEqual(cueForm({ body: ['s'] }).form, ['s', 's', 's']);
  // a range with no middle of its own turns about mf
  assert.ok(arrange({ ...song, dynamics: { range: 0.5 } }).parts.a.events.every((e) => Number.isFinite(e.level)));
});

test('findLoops: best first, and never silence', () => {
  const rests = 'z4|'.repeat(8), a = 'E2 G2|A2 c2|B A G E|D2 G,2|E2 G2|A2 c2|B d c A|G F E D|', b = 'c4|B2 A2|G4|F2 E2|D4|E2 F2|G2 A2|B4|';
  const found = findLoops(importABC(`X:1\nT:t\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\n${rests}${a}${a}${b}${a}C4|]`, quiet).song);
  assert.ok(found.length > 2 && found.every((x) => Number.isFinite(x.score) && x.bars[0] > 8), JSON.stringify(found.map((x) => x.bars)));
  assert.deepEqual(found.map((x) => x.score), found.map((x) => x.score).sort((x, y) => y - x));
});

// ---- the player -----------------------------------------------------------------------------------------------------
function context() {
  const param = () => ({ value: 1, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; } });
  const node = () => ({ connect(to) { this.to = to; }, disconnect() { this.to = null; } });
  return {
    sampleRate: SR, state: 'running', currentTime: 0, destination: {}, sources: [],
    createGain: () => ({ ...node(), gain: param() }),
    createBuffer: (_, length, rate) => ({ duration: length / rate, length, copyToChannel(x, i) { this[i] = x; } }),
    createBufferSource() {
      const src = { ...node(), playbackRate: param(), start(at, offset) { this.at = at; this.offset = offset; }, stop(t = 0) { this.until = t; } };
      this.sources.push(src);
      return src;
    },
    close() {},
  };
}
const player = (t) => {
  const p = createPlayer({ context: context(), cache: false, workers: 0 });
  t.after(() => p.dispose());
  return p;
};
const chip = (more) => ({
  bpm: 240, meter: [4, 4], grid: 8, tail: 0.1, instruments: { i: 'chip_pulse' }, parts: { a: { inst: 'i' }, b: { inst: 'i' }, c: { inst: 'i' } },
  sections: {
    one: { bars: 4, parts: { a: '| C5:8 | D5:8 | E5:8 | F5:8 |', b: '| C4:8 | D4:8 | E4:8 | F4:8 |', c: '| G4:8 | G4:8 | G4:8 | G4:8 |' } },
    two: { bars: 4, parts: { a: '| C6:8 | D6:8 | E6:8 | F6:8 |' } }, end: { bars: 1, parts: { a: '| C5:8 |' } },
  },
  form: ['one'], ...more,
});

test('intensity: the score\'s layers join one after another, and leave again', async (t) => {
  const p = player(t), song = chip({ layers: { winds: ['b'], brass: ['c'] }, intensity: ['winds', 'brass'] });
  await p.prepare(song);
  await p.music(song, { intensity: 'calm' });
  assert.ok(p.layers().winds > 0 && p.layers().winds < 1 && p.layers().brass === 0, JSON.stringify(p.layers()));
  assert.equal(p.intensity(1), 1);
  assert.deepEqual([p.layers().winds, p.layers().brass, p.layers().base], [1, 1, 1]);
  p.intensity(0.5);
  assert.deepEqual([p.layers().winds, p.layers().brass], [1, 0]);
  p.intensity(-3);
  assert.deepEqual([p.layers().winds, p.layers().brass, p.intensity()], [0, 0, 0]);
  assert.throws(() => p.intensity('loud'), /'calm', 'tense' or 'full'/);
  assert.equal(player(t).intensity(1), 1, 'with no music a game\'s loop may go on asking');
});

test('intensity: tiers are the same music in the same place, and a trembling value does not switch back and forth', async (t) => {
  const p = player(t), song = chip({ loops: { soft: { body: ['one'] }, full: { body: ['two'] } }, tiers: [{ cue: 'soft', from: 0 }, { cue: 'full', from: 0.6 }] });
  await p.prepare(song, 'soft');
  await p.prepare(song, 'full');
  const first = await p.music(song, { intensity: 0.1 });
  assert.equal(p.cur.cue, 'soft');
  p.ctx.currentTime = first.t0 + 2.5; // in the third bar of four, a second each
  p.intensity(0.7);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.cur.cue, 'full');
  assert.ok(Math.abs(p.cur.t0 - first.t0) < 1e-9, 'it goes on from the same bar');
  p.intensity(0.55);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.cur.cue, 'full', 'a little under the threshold is not yet a retreat');
  p.intensity(0.2);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.cur.cue, 'soft');
});

test('finish: the score\'s own ending from the next phrase, or a fade where it has none', async (t) => {
  const p = player(t), song = chip({ stingers: { end: ['end'] }, phrase: 2 });
  await p.prepare(song);
  const cur = await p.music(song);
  p.ctx.currentTime = cur.t0 + 0.5;
  const r = await p.finish();
  assert.ok(Math.abs(r.at - (cur.t0 + 2)) < 1e-6, `at the third bar, where a phrase starts: ${(r.at - cur.t0).toFixed(2)} s in`);
  assert.equal(p.cur.cue, 'end', 'the ending is the music from then on');
  const q = player(t), plain = chip();
  await q.prepare(plain);
  await q.music(plain);
  assert.equal((await q.finish()).duration, 2);
  assert.equal(await player(t).finish(), null);
});

test('a score goes out with the loudness gain of each of its cues, as measured', async () => {
  const { gains } = JSON.parse(readFileSync(new URL('../library/gains.json', import.meta.url), 'utf8'));
  for (const [id, { of, ...found }] of Object.entries(gains)) for (const dB of Object.values(found)) assert.ok(Number.isFinite(dB) && Math.abs(dB) < 40, `${id}: ${dB} dB`);
  const loops = trustedIds().filter((id) => gains[id]?.main != null);
  for (const id of loops.filter((_, i) => i % 20 === 0)) {
    const { song } = await prepareScore(id);
    assert.deepEqual(Object.keys(song.norm ?? {}).sort(), ['engine', 'of', ...Object.keys(cuesOf(song))].sort(), `${id}: a gain for every cue`);
    assert.deepEqual(song.norm, gainsOf(id, song));
  }
});
