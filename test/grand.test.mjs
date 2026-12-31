// The grand piano tone, scores imported with their voices apart, and the pianist rules that use both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { piano } from '../engine/piano.mjs';
import { panGains, SR } from '../engine/dsp.mjs';
import { lufs } from '../engine/fx.mjs';
import { arrange } from '../engine/score.mjs';
import { importMusicXML } from '../engine/musicxml.mjs';
import { renderSong, renderStream } from '../engine/render.mjs';
import { diffDb } from './helpers.mjs';
import { pianist, roles } from '../arrangements/performances.mjs';
import { prepareScore } from '../tools/score-export.mjs';

const read = (path) => readFileSync(new URL(path, import.meta.url));
const MOONLIGHT = '../compare/scores/beethoven-moonlight-i.mxl';

function play(spec, notes, { seconds = 3, level = 0.5, damper = (t) => t } = {}) {
  const inst = piano(spec), L = new Float32Array(seconds * SR), R = new Float32Array(seconds * SR);
  notes.forEach((n, i) => inst.render({ t: 0.1, dur: 2.5, vel: 0.8, art: '', seed: 40 + i, ci: 0, cn: 1, grace: null, ...n }, { L, R }, { pan: panGains, levelAt: () => level, damperAt: damper }));
  return { L, R };
}
const correlation = ({ L, R }) => {
  let ll = 0, rr = 0, lr = 0;
  for (let i = 0; i < L.length; i++) (ll += L[i] * L[i]), (rr += R[i] * R[i]), (lr += L[i] * R[i]);
  return lr / Math.sqrt(ll * rr);
};
const energy = (x, a, b) => 10 * Math.log10(x.subarray(Math.round(a * SR), Math.round(b * SR)).reduce((s, v) => s + v * v, 0) / ((b - a) * SR) + 1e-20);
const chord = [44, 56, 61, 64, 68].map((midi) => ({ midi }));

test('the grand is heard by two microphones, the other tones by one', () => {
  // recorded pianos measured 0.28 to 0.50 on whole pieces, hall included
  assert.ok(correlation(play({}, chord)) > 0.95);
  assert.ok(correlation(play({ tone: 'concert' }, chord)) > 0.9);
  const wide = correlation(play({ tone: 'grand' }, chord));
  assert.ok(wide < 0.75 && wide > -0.2, `correlation ${wide.toFixed(2)}`);
  // at width 0 the two stand in one place, as the other tones' do
  for (const tone of [undefined, 'concert', 'grand']) assert.ok(correlation(play({ tone, width: 0 }, chord)) > 0.999999, tone);
});

test('a key of the grand is the same key at every strike', () => {
  const a = play({ tone: 'grand' }, [{ midi: 61, seed: 1 }]), b = play({ tone: 'grand' }, [{ midi: 61, seed: 999 }]);
  assert.deepEqual(a.L, b.L);
  assert.deepEqual(a.R, b.R);
  assert.notDeepEqual(a.L, play({ tone: 'concert' }, [{ midi: 61, seed: 1 }]).L);
  assert.ok(a.L.every(Number.isFinite));
});

test('the grand plays at the level of the standard piano, soft or loud, and stops when it is damped', () => {
  const phrase = [48, 52, 55, 60, 64, 67, 72, 67, 64, 60].map((midi, i) => ({ midi, t: 0.1 + i * 0.4, dur: 0.4 }));
  for (const level of [0.2, 0.45, 0.78]) {
    const [std, grand] = [{}, { tone: 'grand' }].map((spec) => { const { L, R } = play(spec, phrase, { seconds: 6, level }); return lufs(L, R); });
    assert.ok(Math.abs(std - grand) < 2, `at ${level}: standard ${std.toFixed(1)}, grand ${grand.toFixed(1)} LUFS`);
  }
  const { L } = play({ tone: 'grand' }, [{ midi: 60, dur: 0.8 }]);
  assert.ok(energy(L, 1.7, 2.2) < energy(L, 0.4, 0.8) - 50, 'the damper stops it');
  const held = play({ tone: 'grand' }, [{ midi: 60, dur: 0.8 }], { damper: () => Infinity }).L;
  assert.ok(energy(held, 1.7, 2.2) > energy(held, 0.4, 0.8) - 40, 'the pedal does not');
});

test('the lowest strings swell in without a step', () => {
  // A0: the slowest swell. Compare each sample with the line through its neighbours: a step would stand out.
  const { L } = play({ tone: 'grand', hammer: 0 }, [{ midi: 21 }]), jump = (a, b) => {
    let worst = 0;
    for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) worst = Math.max(worst, Math.abs(L[i] - (L[i - 1] + L[i + 1]) / 2));
    return worst;
  };
  assert.ok(jump(0.13, 0.4) < 1.5 * jump(0.4, 0.7) + 1e-7, `${jump(0.13, 0.4)} against ${jump(0.4, 0.7)}`);
});

test('the grand streams as it renders', () => {
  const song = {
    bpm: 72, grid: 12, seed: 3, tail: 1.5, form: ['a', 'a'], instruments: { p: { type: 'piano', tone: 'grand' } }, parts: { p: { inst: 'p', gain: 0 } }, master: { lufs: false },
    sections: { a: { bars: 1, pedal: '| P:12 |', parts: { p: '| C#3 G#3 C#4 E4 G#3 C#4 E4 G#3 C#4 E4 G#3 C#4 |' }, dyn: { p: '| pp< mp |' } } },
  };
  const whole = renderSong(song), L = new Float32Array(whole.L.length), R = new Float32Array(whole.R.length);
  renderStream(song, { first: 1, window: 2, onChunk: (c) => { L.set(c.L, c.start); R.set(c.R, c.start); } });
  assert.ok(diffDb(whole.L, whole.R, L, R) < -80);
});

test('voices: true keeps the hands and the tune apart, and loses no note', async () => {
  const { song: plain } = await importMusicXML(read(MOONLIGHT));
  const { song } = await importMusicXML(read(MOONLIGHT), { voices: true });
  const arr = arrange(song, { strict: true });
  assert.deepEqual(arr.errors, []);
  assert.deepEqual(Object.keys(song.parts).sort(), ['pno_v1', 'pno_v2', 'pno_v5', 'pno_v6']);
  // by default bar 7's tune is glued to the bass chord it starts with; here it is on its own
  assert.match(plain.sections.m5.parts.pno, /\[C#2 C#3 G#4\]/);
  assert.match(song.sections.m5.parts.pno_v2, /\| G#4:24 A4:24 \|/);
  // the same keys at the same times as the default import, each struck once, except for the bass octaves tied over the
  // bar lines before bars 16, 18, 36, 37, 52 and 54: those are held here, and struck again there
  const struck = (s) => {
    const a = arrange({ ...s, parts: Object.fromEntries(Object.entries(s.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) });
    return Object.values(a.parts).flatMap((p) => p.events.map((e) => `${a.timeline.findLastIndex((b) => b.t0 <= e.t + 1e-6) + 1} ${e.t.toFixed(3)} ${e.midi}`));
  };
  const all = struck(song), before = struck(plain);
  assert.equal(new Set(all).size, all.length, 'no key is struck twice at once');
  assert.ok(before.length > new Set(before).size, 'the default import does strike shared keys twice');
  assert.deepEqual(all.filter((x) => !before.includes(x)), []);
  assert.deepEqual([...new Set(before)].filter((x) => !all.includes(x)).map((x) => parseInt(x, 10)).sort((x, y) => x - y), [16, 16, 18, 18, 36, 36, 37, 37, 52, 52, 54, 54]);
});

// what is struck, without the players' small errors in time
const events = (song) => Object.values(arrange({ ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) }, { strict: true }).parts)
  .flatMap((p) => p.events).sort((a, b) => a.t - b.t || a.midi - b.midi);

test('voices: true rolls a chord from the bottom when some of its notes are held longer than the rest', async () => {
  // when each note of the chord on the bar's first beat is struck, in milliseconds after its lowest
  const roll = async (file, bars, chord) => {
    const { song } = await importMusicXML(read(`../library/scores/${file}.mxl`), { voices: true, bars });
    const at = chord.map((m) => events(song).find((e) => e.midi === m).t);
    return at.map((t) => Math.round((t - at[0]) * 1000));
  };
  // Schubert ties the tune's B5 on: it comes last, not together with the lowest note
  assert.deepEqual(await roll('schubert-standchen', '97-97', [67, 71, 76, 83]), [0, 35, 70, 105]);
  // Chopin ties the G#3 inside the chord on: it is struck second, between notes that end together. In the next bar it
  // is held, and the others roll
  assert.deepEqual(await roll('chopin-fantaisie-impromptu', '137-137', [54, 56, 60, 63]), [0, 35, 70, 105]);
  const next = (await importMusicXML(read('../library/scores/chopin-fantaisie-impromptu.mxl'), { voices: true, bars: '137-138' })).song;
  assert.equal(events(next).filter((e) => e.midi === 56 && e.art.includes('&')).length, 1);
});

test('voices: true keeps what is held into the chosen bars', async () => {
  // the bass octave of bar 15 is tied over the bar line
  const bass = async (bars) => Object.values((await importMusicXML(read(MOONLIGHT), { voices: true, bars })).song.sections).map((s) => s.parts.pno_v5);
  assert.deepEqual(await bass('15-16'), ['| [B1 B2]:12 | -:3 [E2 E3]:3 [G2 G3]:3 [E2 E3]:3 |']);
  assert.deepEqual(await bass('16-16'), ['| [B1 B2]:3 [E2 E3]:3 [G2 G3]:3 [E2 E3]:3 |']);
});

test('voices: true reads "sempre pp" and puts the hairpins on their beats', async () => {
  const { song: plain } = await importMusicXML(read(MOONLIGHT));
  const { song } = await importMusicXML(read(MOONLIGHT), { voices: true });
  assert.equal(plain.sections.m1.dyn.pno, '| mf | - | - | - |');
  assert.equal(song.sections.m1.dyn.pno_v1, '| pp | - | - | - |');
  assert.match(song.sections.m13.dyn.pno_v2, /<:5 p:1 >:5 pp:1 \|$/);
});

test('the pianist brings the tune out and keeps the bars in time', async () => {
  const bytes = read('../library/scores/chopin-prelude-e-minor.mxl');
  const { song } = await importMusicXML(bytes, { voices: true });
  const role = roles(song);
  assert.equal(role.pno_v1, 'tune');
  assert.equal(role.pno_v5, 'bass');
  const before = arrange(song).duration;
  const played = pianist(structuredClone(song), { role });
  const arr = arrange(played, { strict: true });
  assert.deepEqual(arr.errors, []);
  assert.ok(Math.abs(arr.duration / before - 1) < 0.002, 'a waited-on downbeat is given back within its bar');
  assert.equal(played.instruments.piano.tone, 'grand');
  assert.ok(arr.parts.pno_v1.levelAt(5) > arr.parts.pno_v5.levelAt(5));
  assert.ok(played.parts.pno_v1.shift < 0);
});

test('Moonlight on the grand is the first movement games can pick: every written note, but for a wrong one put right', async () => {
  const { song, loop } = await prepareScore('moonlight-grand');
  assert.equal(loop, false);
  assert.equal(song.credit.source.licence, 'CC0-1.0');
  assert.equal(song.credit.sha256.length, 64);
  const { song: written } = await importMusicXML(read(MOONLIGHT), { voices: true });
  assert.deepEqual(song.form, written.form);
  for (const [name, { parts }] of Object.entries(written.sections)) {
    // bar 48: E, not the transcription's F sharp
    if (name === 'm45') parts.pno_v1 = parts.pno_v1.replace(/C#4:4 F#4:4 G#4:4 \|$/, 'C#4:4 E4:4 G#4:4 |');
    assert.deepEqual(song.sections[name].parts, parts, name);
  }
  const listed = JSON.parse(read('../catalogue/index.json')).tracks.map((t) => t.id);
  assert.deepEqual(listed.filter((id) => id.includes('moonlight')).sort(), ['beethoven-moonlight-iii', 'moonlight', 'moonlight-grand']);
  assert.equal((await prepareScore('moonlight')).song.instruments.piano.tone, 'grand', 'the loop is made of the performance the owner chose');
});

test('any library piano score with its MusicXML can be auditioned with the pianist', async () => {
  const { song } = await prepareScore('satie-gymnopedie-1', { pianist: true });
  assert.equal(song.credit.pianist, true);
  assert.equal(song.instruments.piano.tone, 'grand');
  await assert.rejects(prepareScore('schumann-traumerei', { pianist: true }), /no MusicXML/);
  await assert.rejects(prepareScore('moonlight-phrased', { pianist: true }), /not an edition/);
  await assert.rejects(prepareScore('schubert-ave-maria', { pianist: true }), /piano alone/);
});

test('the rewrite in experiments/ is its own work, and its hand-typed score is the CC0 edition but for bar 48', async () => {
  const dir = new URL('../experiments/moonlight/scratch/', import.meta.url);
  for (const f of ['score', 'piano', 'room', 'perform', 'play', 'level', 'render', 'worker']) {
    for (const [, from] of readFileSync(new URL(`${f}.mjs`, dir), 'utf8').matchAll(/from '([^']+)'/g)) assert.match(from, /^(\.\/\w+\.mjs|node:\w+)$/, `${f}.mjs imports ${from}`);
  }
  const { readScore } = await import(new URL('score.mjs', dir).href);
  const { song } = await importMusicXML(read(MOONLIGHT), { voices: true });
  // strict time, so that a note's place is its bar and beat
  const flat = { ...song, parts: Object.fromEntries(Object.entries(song.parts).map(([k, p]) => [k, { ...p, humanize: 0 }])) };
  const arr = arrange(flat);
  const theirs = new Set(Object.values(arr.parts).flatMap((p) => p.events.map((e) => {
    const bar = arr.timeline.findLastIndex((b) => b.t0 <= e.t + 1e-6), { t0, t1 } = arr.timeline[bar];
    return `${bar + 1}:${Math.round(((e.t - t0) / (bar === 68 ? 1e9 : t1 - t0)) * 48)}:${e.midi}`;
  })));
  const ours = new Set(readScore().map((n) => `${n.bar}:${Math.round(n.beat * 12)}:${n.midi}`));
  assert.deepEqual([...ours].filter((x) => !theirs.has(x)), ['48:40:64']);
  assert.deepEqual([...theirs].filter((x) => !ours.has(x)), ['48:40:66']);
});
