// The player under a game that changes its mind: tiers asked for faster than they render, endings cut short, and what is
// heard through every crossfade (test/audiocontext.mjs). Four bars of one second each go round in all of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../engine/player.mjs';
import { fewer } from '../engine/loop.mjs';
import { renderSong } from '../engine/render.mjs';
import { audioContext } from './audiocontext.mjs';

const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
const bars = (n) => `| ${Array(n).fill('C5:8').join(' | ')} |`;
const song = (more) => ({
  bpm: 240, meter: [4, 4], grid: 8, tail: 0.1, instruments: { i: 'chip_pulse' }, parts: { a: { inst: 'i' }, b: { inst: 'i' }, c: { inst: 'i' } },
  sections: {
    one: { bars: 4, parts: { a: '| C5:8 | D5:8 | E5:8 | F5:8 |', b: '| C4:8 | D4:8 | E4:8 | F4:8 |', c: '| G4:8 | G4:8 | G4:8 | G4:8 |' } },
    two: { bars: 4, parts: { a: '| C6:8 | D6:8 | E6:8 | F6:8 |' } }, three: { bars: 4, parts: { a: '| G6:8 | A6:8 | B6:8 | C7:8 |' } }, end: { bars: 1, parts: { a: '| C5:8 |' } },
  },
  form: ['one'], ...more,
});
const tiered = (more) => song({
  loops: { soft: { body: ['one'] }, mid: { body: ['two'] }, full: { body: ['three'] } },
  tiers: [{ cue: 'soft', from: 0 }, { cue: 'mid', from: 0.33 }, { cue: 'full', from: 0.67 }], ...more,
});
const layered = (more) => song({ layers: { winds: ['b'], brass: ['c'] }, intensity: ['winds', 'brass'], ...more });
async function player(t, s, cues = ['main']) {
  const ctx = audioContext(), p = createPlayer({ context: ctx, cache: false, workers: 0 });
  t.after(() => p.dispose());
  p.volume('music', 1);
  const label = async (from, names) => {
    for (const cue of names) {
      const d = await p.prepare(from, cue);
      for (const buffers of [d.head, d.loop, d.entry]) for (const b of Object.values(buffers)) b.label ??= from.title ?? cue;
    }
  };
  await label(s, cues);
  // the loudness of each piece of music at time t, by its label
  const heard = (at) => ctx.heard(at).reduce((all, [name, gain]) => ({ ...all, [name]: Math.round(((all[name] ?? 0) + gain) * 1000) / 1000 }), {});
  return { p, ctx, label, heard };
}
const TIERS = ['soft', 'mid', 'full'];

test('intensity: asked again during a crossfade, called off before the bar line, or back again: no jump and no burst', async (t) => {
  const { p, ctx, heard } = await player(t, tiered(), TIERS);
  const { t0 } = await p.music(tiered({}), { intensity: 0 });
  ctx.currentTime = t0 + 0.5;
  p.intensity(0.4);
  await wait();
  ctx.currentTime = t0 + 1.1; // a tenth of a second into the half-second fade to mid
  p.intensity(1);
  await wait();
  assert.deepEqual(heard(t0 + 1.25), { soft: 0.5, mid: 0.5 }, 'the first fade goes on');
  assert.deepEqual([heard(t0 + 1.9), heard(t0 + 2.25), heard(t0 + 2.6)], [{ mid: 1 }, { mid: 0.5, full: 0.5 }, { full: 1 }]);
  // up and down again within a bar: the loud tier never sounds
  ctx.currentTime = t0 + 3.2;
  p.intensity(0);
  await wait();
  ctx.currentTime = t0 + 3.5;
  p.intensity(1);
  await wait();
  for (const at of [3.9, 4.01, 4.2, 4.6]) assert.deepEqual(heard(t0 + at), { full: 1 }, `at ${at} s`);
  assert.equal(p.cur.cue, 'full');
});

test('intensity: only the last value counts while a tier renders, before the music starts, and beside other music', async (t) => {
  // 0.9 and then 0.1 before the loud tier is there: it stays where it was
  const a = await player(t, tiered(), ['soft']), s = tiered();
  await a.p.music(s, { intensity: 0.1 });
  a.p.intensity(0.9);
  a.p.intensity(0.1);
  await wait(300);
  assert.deepEqual([a.p.cur.cue, a.p.intensity()], ['soft', 0.1]);
  // asked in the same frame as music(): it is not lost
  const b = await player(t, s, TIERS);
  const start = b.p.music(s);
  b.p.intensity(1);
  await start;
  await wait();
  assert.equal(b.p.cur.cue, 'full');
  // a value for the race that is still heard does not keep the menu from starting
  const c = await player(t, s, TIERS), menu = song({ title: 'menu' });
  await c.p.music(s, { intensity: 0.1 });
  const next = c.p.music(menu);
  c.p.intensity(0.9);
  const inst = await next;
  assert.ok(inst && c.p.cur.song.title === 'menu', 'the menu plays');
  await wait(100);
  assert.equal(c.p.cur.song.title, 'menu');
  assert.throws(() => a.p.intensity('loud'), /'calm', 'tense' or 'full'/);
});

test('music(): for the song that plays, whatever its tier, only layers and intensity change; both can be given', async (t) => {
  const s = tiered(), { p } = await player(t, s, TIERS), first = await p.music(s, { intensity: 1 });
  assert.ok(await p.music(s) === first && await p.music(s, { intensity: 0.9 }) === first, 'the loud tier is the song still');
  const l = layered(), q = (await player(t, l)).p;
  await q.music(l, { intensity: 0.5, layers: { base: 0.7, brass: 0.25 } });
  assert.deepEqual(q.layers(), { winds: 1, brass: 0.25, base: 0.7 });
  const on = q.cur;
  await q.music(l, { intensity: 1, layers: { base: 1 } });
  assert.ok(q.cur === on);
  assert.deepEqual([q.layers(), q.intensity()], [{ winds: 1, brass: 1, base: 1 }, 1]);
});

test('ready() and prepare() for the strength a scene starts with', async (t) => {
  const s = tiered(), { p } = await player(t, s, ['soft']);
  assert.deepEqual([p.ready(s, 'soft'), p.ready(s, { intensity: 0.2 }), p.ready(s, { intensity: 0.8 })], [true, true, false]);
  await p.prepare(s, { intensity: 0.8 });
  assert.ok(p.ready(s, { intensity: 'full' }) && p.ready(s, 'full') && !p.ready(s, 'mid'));
});

test('a change of tier keeps the clock: bars, passes and time go on, and no bar line sounds twice', async (t) => {
  const s = tiered(), { p, ctx } = await player(t, s, TIERS), { t0 } = await p.music(s, { intensity: 0 }), bars = [];
  p.onBar((pos) => bars.push(pos.bar));
  for (let x = 0; x < 11; x += 0.25) {
    ctx.currentTime = t0 + x + 0.01;
    if (x === 9.25) p.intensity(1);
    await wait(30);
  }
  assert.deepEqual(bars, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual([p.pos.cue, p.pos.bar, p.pos.pass, Math.round(p.pos.time)], ['full', 10, 2, 11]);
});

test('a tier asked for in the intro waits for the body, and an ending counts its phrases from after an upbeat', async (t) => {
  const s = tiered({ loops: { soft: { intro: ['three'], body: ['one'] }, mid: { body: ['two'] }, full: { body: ['three'] } } });
  const { p, ctx, heard } = await player(t, s, TIERS), { t0 } = await p.music(s, { cue: 'soft', intensity: 0 });
  ctx.currentTime = t0 + 1.5;
  p.intensity(0.5);
  await wait();
  assert.deepEqual([heard(t0 + 3.9), heard(t0 + 4.6)], [{ soft: 1 }, { mid: 1 }]);
  ctx.currentTime = t0 + 5.5;
  assert.equal(p.pos.bar, 5);
  const up = song({ form: ['up', 'one'], stingers: { end: ['end'] } });
  up.sections = { ...up.sections, up: { bars: 1, meter: [1, 4], parts: { a: '| G4:2 |' } } };
  const q = await player(t, up), start = await q.p.music(up);
  q.ctx.currentTime = start.t0 + 0.6;
  assert.ok(Math.abs((await q.p.finish()).at - start.t0 - 4.25) < 1e-6, 'a quarter of a second, then four bars');
});

test('finish(): one ending however often it is asked for, and stop() or other music before it means it never sounds', async (t) => {
  const s = song({ title: 'race', stingers: { end: ['end'] } }), menu = song({ title: 'menu' });
  const begin = async (more) => {
    const x = await player(t, s), { t0 } = await x.p.music(s);
    await x.label(menu, ['main']);
    if (more) for (const src of [await x.p.sting('end', { at: 'now', duck: 1 })]) src.stop(); // render the ending ahead
    x.ctx.currentTime = t0 + 0.5;
    const seen = x.ctx.sources.length;
    return { ...x, t0, endings: () => x.ctx.sources.slice(seen).filter((y) => y.buffer.label === undefined && !(y.until <= y.at)).length };
  };
  for (const ready of [true, false]) {
    const x = await begin(ready), [one, two] = await Promise.all([x.p.finish(), x.p.finish()]);
    assert.deepEqual([one.at - x.t0, two.at - x.t0].map((v) => Math.round(v * 1000) / 1000), [4, 4]);
    assert.equal((await x.p.finish()).at, one.at);
    assert.equal(x.endings(), 1);
    // until then the loop is what is heard, and a game's frame loop may go on asking
    assert.deepEqual([x.p.pos.playing, x.p.pos.cue, x.p.intensity(0.5)], [true, 'main', 0.5]);
    assert.deepEqual(x.heard(x.t0 + 3.9), { race: 1 });
    x.ctx.currentTime = x.t0 + 4.5;
    assert.equal(x.p.pos.cue, 'end');
    x.ctx.currentTime = one.at + one.duration + 0.1;
    assert.equal(x.p.pos.playing, false);
  }
  const rendering = await begin(false), pending = rendering.p.finish();
  rendering.p.stop({ fade: 0.1 });
  assert.equal(await pending, null);
  assert.equal(rendering.endings(), 0);
  const waiting = await begin(true);
  await waiting.p.finish();
  waiting.p.stop({ fade: 0.1 });
  assert.deepEqual([waiting.heard(waiting.t0 + 0.7), waiting.endings()], [{}, 0]);
  const other = await begin(true);
  await other.p.finish();
  await other.p.music(menu);
  assert.deepEqual([other.heard(other.t0 + 0.7), other.heard(other.t0 + 4.2), other.endings()], [{ menu: 1 }, { menu: 1 }, 0]);
});

test('finish() without an ending says when the fade is, and stop() at a bar line keeps its place until then', async (t) => {
  const s = song(), { p, ctx, heard } = await player(t, s), { t0 } = await p.music(s);
  ctx.currentTime = t0 + 0.5;
  const r = await p.finish();
  assert.deepEqual([Math.round((r.at - t0) * 1000) / 1000, r.duration], [4, 2]);
  assert.deepEqual([heard(t0 + 3.9), heard(t0 + 5), heard(t0 + 6.1)], [{ main: 1 }, { main: 0.5 }, {}]);
  ctx.currentTime = t0 + 3;
  assert.equal(p.pos.playing, true);
  p.stop({ fade: 0.5 }); // sooner after all
  assert.deepEqual([heard(t0 + 3.25), heard(t0 + 3.6)], [{ main: 0.5 }, {}]);
  assert.equal(p.pos.playing, false);
  const fresh = (await player(t, s)).p;
  assert.equal(await fresh.finish(), null);
});

test('a sting over a sting holds the music down, and lets it up once', async (t) => {
  const s = song({ stingers: { win: ['one'] } }), { p, ctx, heard } = await player(t, s), { t0 } = await p.music(s);
  ctx.currentTime = t0 + 0.1;
  await p.sting('win', { duck: 0.4 });
  ctx.currentTime = t0 + 1;
  const { at, duration } = await p.sting('win', { duck: 0.2 }), level = (x) => ctx.heard(x).find(([name]) => name === 'main')[1];
  assert.ok(Math.abs(level(t0 + 0.9) - 0.4) < 1e-6 && Math.abs(level(at + 0.5) - 0.2) < 1e-6);
  assert.ok(level(at + duration - 2 - 0.1) < 0.21 && level(at + duration) > 0.99);
});

// A player whose renders are in the test's hands: what was asked for, and a way to answer
function waiting(t, more = {}) {
  const ctx = audioContext(), p = createPlayer({ context: ctx, cache: false, workers: 0, ...more }), asked = [], cues = new Map();
  t.after(() => p.dispose());
  p.volume('music', 1);
  const stems = (label, seconds = 4) => { const x = { L: new Float32Array(seconds * 44100), R: new Float32Array(seconds * 44100) }; return Object.assign(x, { label }); };
  // `rank`: 2 for what a player waits for, 1 for the loop of what plays, 0 for later
  p.renderer.run = (req, onMsg, rank = 0) => {
    let settle, fail;
    const promise = new Promise((a, b) => ([settle, fail] = [a, b])), job = { ...req, rank, cancelled: false };
    job.chunk = (start = 0, seconds = 1, level = 0) => onMsg({ type: 'chunk', L: new Float32Array(seconds * 44100).fill(level), R: new Float32Array(seconds * 44100).fill(level), start: start * 44100, total: 12 * 44100, sr: 44100, normDb: 0 });
    job.done = (m) => settle(m);
    job.fail = (e) => fail(new Error(e));
    // (`level(x)`: how loud it is, x seconds into the loop)
    job.cue = ({ intro = 0, level = () => 0 } = {}) => {
      const loop = stems('loop'), bars = (n) => Array.from({ length: n }, (_, k) => ({ t: k, dur: 1, beats: 4 }));
      for (const x of [loop.L, loop.R]) for (let i = 0; i < x.length; i++) x[i] = level(i / 44100);
      settle({ meta: { cue: req.cue, sr: 44100, layers: ['base'], intro, body: 4, headLoopAt: 0.5, introBars: bars(intro), bodyBars: bars(4), normDb: 0 }, head: { base: stems('head', intro + 1) }, loop: { base: loop }, entry: intro ? { base: stems('entry', 1) } : null });
    };
    asked.push(job);
    return { promise, cancel: () => { job.cancelled = true; fail(new Error('cancelled')); }, hurry: (to) => (job.rank = Math.max(job.rank, to)), more: (until) => (job.until = until) };
  };
  return { p, ctx, asked, cues };
}

test('music that is being prepared streams meanwhile, and a stream goes ahead of other renders', async (t) => {
  const { p, asked } = waiting(t), s = song();
  p.prepare(s).catch(() => {});
  await wait();
  assert.deepEqual(asked.map((j) => [j.type, j.rank]), [['cue', 0]]);
  const playing = p.music(s);
  await wait();
  assert.deepEqual(asked.map((j) => [j.type, Math.floor(j.rank)]), [['cue', 1], ['stream', 2]], 'one render of it, ahead of others now, and a stream at once');
  asked[1].chunk();
  const inst = await playing;
  assert.ok(inst.streaming && p.cur === inst);
  asked[0].cue();
  await wait();
  assert.ok(p.cur !== inst && p.cur.d.loop, 'the exact loop takes over when it is there');
});

test('a render that is done before its stream has begun plays from the start, and the stream is called off', async (t) => {
  const { p, asked } = waiting(t), s = song();
  p.prepare(s).catch(() => {});
  await wait();
  const playing = p.music(s);
  await wait();
  asked[0].cue();
  const inst = await playing;
  assert.ok(!inst.streaming && inst.d.loop && p.cur === inst && asked[1].cancelled);
  assert.equal(asked.length, 2);
  // asked for other music first, the late render is only kept
  const b = waiting(t), one = song(), two = song({ seed: 5 });
  b.p.prepare(one).catch(() => {});
  await wait();
  const first = b.p.music(one);
  await wait();
  const second = b.p.music(two);
  await wait();
  b.asked[0].cue();
  assert.equal(await first, null);
  b.asked.find((j) => j.type === 'stream' && !j.cancelled).chunk();
  assert.equal((await second).song, two);
});

test('an ending is rendered once, however often it is asked for, and at once when it is wanted', async (t) => {
  const { p, asked } = waiting(t), s = song({ stingers: { end: ['end'] } });
  const playing = p.music(s);
  await wait();
  asked[0].chunk();
  await playing;
  asked[1].cue();
  await wait();
  const ahead = asked.filter((j) => j.type === 'once');
  assert.deepEqual(ahead.map((j) => j.rank), [0], 'behind the music');
  const over = p.finish();
  await wait();
  assert.deepEqual(asked.filter((j) => j.type === 'once').map((j) => j.rank), [2]);
  ahead[0].done({ L: new Float32Array(44100), R: new Float32Array(44100), sr: 44100 });
  assert.equal((await over).duration, 1);
});

test('a game may ask for the same intensity at every frame: it comes as soon as asked once', async (t) => {
  const s = layered(), { p, ctx } = await player(t, s), { t0 } = await p.music(s, { intensity: 0 });
  for (let k = 0; k < 60; k++) {
    ctx.currentTime = t0 + k / 60;
    p.intensity(1);
  }
  const brass = p.cur.layers.brass.gain;
  assert.ok(brass.at(t0 + 0.4) > 0.45 && brass.at(t0 + 0.82) === 1, `${brass.at(t0 + 0.4)}, ${brass.at(t0 + 0.82)}`);
  p.layer('brass', 0.2, 0.1);
  assert.equal(brass.at(ctx.currentTime + 0.11), 0.2, 'a fade that is given is taken');
});

test('what is no score says so: a name, or what a misspelt name finds', async (t) => {
  const p = createPlayer({ context: audioContext(), cache: false, workers: 0 });
  t.after(() => p.dispose());
  await assert.rejects(p.music(undefined), /music\(\): there is no such score \(undefined\)/);
  await assert.rejects(p.music('open-road'), /"open-road" is a name; pass the score itself/);
  await assert.rejects(p.prepare({ title: 'x' }), /this is no score/);
  assert.equal(await p.music(null), undefined, 'null is silence');
});

test('the pool: what is waited for does not wait behind other renders, and the worker lent to it goes again', async (t) => {
  const made = [];
  globalThis.Worker = class {
    constructor() { made.push(this); }
    postMessage(m) { this.got = m; }
    terminate() { this.gone = true; }
    answer(m) { this.onmessage({ data: { id: this.got.id, ...m } }); }
  };
  t.after(() => delete globalThis.Worker);
  const p = createPlayer({ context: audioContext(), cache: false, workers: 2 }), R = p.renderer;
  t.after(() => p.dispose());
  const jobs = ['a', 'b', 'c'].map((name) => R.run({ type: 'cue', name }));
  for (const j of jobs) j.promise.catch(() => {});
  assert.deepEqual(made.map((w) => w.got.name), ['a', 'b'], 'two at work, one waits');
  const now = R.run({ type: 'stream', name: 'now' }, () => {}, 2);
  now.promise.catch(() => {});
  assert.deepEqual(made.map((w) => w.got.name), ['a', 'b', 'now']);
  made[2].answer({ type: 'done' });
  await now.promise;
  assert.ok(made[2].gone && R.pool.length === 2);
  assert.equal(made.length, 3, 'the one that waits goes on waiting');
  jobs[2].hurry(2);
  assert.equal(made[3].got.name, 'c', 'until it is wanted');
});

test('the pool: a stream that waits to be asked for more leaves its place to others', async (t) => {
  const made = [];
  globalThis.Worker = class {
    constructor() { made.push(this); this.got = []; }
    postMessage(m) { this.got.push(m); }
    terminate() { this.gone = true; }
    chunk(start, seconds = 5) { this.onmessage({ data: { id: this.got[0].id, type: 'chunk', start: start * 10, L: { length: seconds * 10 }, sr: 10 } }); }
  };
  t.after(() => delete globalThis.Worker);
  const p = createPlayer({ context: audioContext(), cache: false, workers: 1 }), R = p.renderer;
  t.after(() => p.dispose());
  const long = R.run({ type: 'stream', until: 10 }, () => {}, 2), loop = R.run({ type: 'cue' });
  for (const j of [long, loop]) j.promise.catch(() => {});
  made[0].chunk(0);
  assert.equal(made.length, 1, 'one worker, one at work');
  made[0].chunk(5);
  assert.deepEqual(made.map((w) => w.got.at(-1).type), ['stream', 'cue'], 'it has its ten seconds');
  const told = () => made[0].got.filter((m) => m.type === 'more').map((m) => m.until);
  long.more(20);
  long.more(30);
  assert.deepEqual(told(), [20]);
  made[0].chunk(10, 10);
  assert.deepEqual(told(), [20, 30], 'told again when it gets there');
  // and speech does not wait for a sound that is being made
  p.sfx('coin');
  p.say('Go!', 'giant').catch(() => {});
  assert.deepEqual(made.slice(2).map((w) => w.got[0].type), ['sfx', 'speak']);
});

test('the exact loop that comes while its stream still fades in: one crossfade, and the loop takes over after it', async (t) => {
  for (const [at, bar] of [[undefined, 0.05], ['bar', 1]]) {
    const { p, ctx, asked } = waiting(t), one = song({ title: 'one' }), two = song({ title: 'two', seed: 2 });
    const first = p.music(one);
    await wait();
    asked[0].chunk(0, 12);
    const { t0 } = await first;
    asked[1].cue();
    await wait();
    ctx.currentTime = t0 + 4.2;
    const next = p.music(two, { fade: 2, at });
    await wait();
    const [stream, exact] = asked.slice(2);
    stream.chunk(0, 12);
    const inst = await next, from = inst.t0;
    assert.ok(Math.abs(from - (at ? t0 + 5 : ctx.currentTime + bar)) < 1e-6);
    exact.cue(); // at once: before the fade has begun, or as it begins
    await wait();
    const out = (x) => Math.round(inst.out.gain.at(from + x) * 100) / 100;
    assert.deepEqual([0, 0.5, 1, 1.5, 2].map(out), [0, 0.25, 0.5, 0.75, 1], `at ${at}`);
    assert.ok(p.cur !== inst && p.cur.d.loop && inst.stopAt > from + 2.5, 'the loop has taken over, later');
  }
});

test('a loop takes over at the level its stream has there, and before that runs out', async (t) => {
  // a loop whose second half is louder; the stream plays it three times and dies away in a second
  const level = (x) => (x < 2 ? 0.1 : 0.4);
  const cold = async (at, { s = song(), intro = 0, options = {} } = {}) => {
    const { p, ctx, asked } = waiting(t), playing = p.music(s, options);
    await wait();
    for (let k = 0; k < 6; k++) asked[0].chunk(2 * k, 2, level((2 * k) % 4));
    asked[0].chunk(12, 1);
    const inst = await playing;
    ctx.currentTime = inst.t0 + at;
    asked[1].cue({ intro, level });
    await wait();
    const exact = ctx.sources.find((x) => x.loop);
    return { at: Math.round((exact.at - inst.t0) * 100) / 100, gains: [...new Set(inst.out.gain.events.map((e) => Math.round(e.v * 100) / 100))] };
  };
  assert.deepEqual(await cold(4.5), { at: 6, gains: [1, 0] }, 'at a bar line');
  assert.deepEqual(await cold(11.5), { at: 12, gains: [1, 0] }, 'in its last bar');
  assert.deepEqual(await cold(12.3), { at: 12.35, gains: [1, 0] }, 'when it is just over');
  // without the song's intro, which the exact loop has
  const s = song({ sections: { ...song().sections, in: { bars: 2, parts: { a: '| C5:8 | D5:8 |' } } }, intro: ['in'], loop: ['one'] });
  assert.deepEqual(await cold(4.5, { s, intro: 2, options: { intro: false } }), { at: 6, gains: [1, 0] });
});

test('music asked for in place of music that has not begun: what plays fades for the one that comes', async (t) => {
  const s = song({ title: 'a' }), { p, ctx, label } = await player(t, s);
  const a = await p.music(s), others = [song({ title: 'b', seed: 2 }), song({ title: 'c', seed: 3 })];
  for (const x of others) await label(x, ['main']);
  ctx.currentTime = a.t0 + 4.2;
  await p.music(others[0], { at: 'bar' });
  await p.music(others[1], { at: 'bar', fade: 2 });
  const levels = (x) => ctx.heard(a.t0 + x).map(([name, g]) => [name, Math.round(g * 100) / 100]);
  assert.deepEqual([levels(4.9), levels(5.5), levels(6.5), levels(7.5)], [[['a', 1]], [['a', 0.75], ['c', 0.25]], [['a', 0.25], ['c', 0.75]], [['c', 1]]]);
});

test('a song that is about to play once stays as it is, whatever intensity is asked for meanwhile', async (t) => {
  const { p, ctx, asked } = waiting(t), s = tiered(), looped = p.music(s), last = (type) => asked.findLast((j) => j.type === type);
  await wait();
  last('stream').chunk(0, 12);
  const { t0 } = await looped;
  ctx.currentTime = t0 + 1;
  const once = p.music(s, { loop: false });
  p.intensity(0.9); // (the loop still plays)
  await wait();
  const fullest = last('cue');
  last('stream').chunk();
  const inst = await once;
  fullest.cue();
  await wait();
  assert.ok(inst.once && p.cur === inst, 'not a loop of its fullest tier');
});

test('a stream that fails or runs out keeps its place, and the exact loop goes on from there', async (t) => {
  const warned = [], warn = console.warn;
  console.warn = (...a) => warned.push(a.join(' '));
  t.after(() => (console.warn = warn));
  // fails after its first second; then other music is asked for, and is not called off by it
  const a = waiting(t), s = song(), first = a.p.music(s);
  await wait();
  a.asked[0].chunk();
  const inst = await first;
  a.asked[0].fail('out of memory');
  await wait();
  assert.match(warned.join(), /stopped rendering: out of memory/);
  assert.ok(a.p.cur === inst, 'it goes on with what is there');
  a.ctx.currentTime = inst.t0 + 2.3;
  a.asked[1].cue();
  await wait();
  assert.ok(a.p.cur !== inst && a.p.cur.t0 === inst.t0 && a.p.cur.d.loop);
  const loop = a.ctx.sources.find((x) => x.buffer.label === 'loop' || x.loop);
  assert.ok(Math.abs(loop.at - (inst.t0 + 3)) < 1e-6, 'at the next bar line, in its place');
  // three passes and no loop yet: silence, and the loop when it is there
  const b = waiting(t), long = b.p.music(s);
  await wait();
  b.asked[0].chunk(0, 12);
  const { t0 } = await long;
  b.ctx.currentTime = t0 + 20.5;
  assert.equal(b.p.pos.playing, true);
  b.asked[1].cue();
  await wait();
  assert.ok(b.p.cur?.d.loop, 'late is better than never');
  // neither comes: the music ends with what there was
  const c = waiting(t), lost = c.p.music(s);
  await wait();
  c.asked[0].chunk();
  const start = (await lost).t0;
  c.asked[0].fail('x');
  c.asked[1].fail('y');
  await wait();
  c.ctx.currentTime = start + 1.1;
  assert.equal(c.p.pos.playing, false);
});

test('music() at every frame asks for it once, and takes the layers and the intensity of the last', async (t) => {
  const { p, ctx, asked } = waiting(t), s = layered();
  const all = [];
  for (let k = 0; k < 30; k++) {
    ctx.currentTime = k / 60;
    all.push(p.music(s, { intensity: k / 30, layers: { base: 0.5 + k / 60 } }));
    if (k % 10 === 0) await wait();
  }
  assert.deepEqual(asked.map((j) => j.type), ['stream', 'cue']);
  asked[0].chunk();
  const got = await Promise.all(all);
  assert.ok(got.every((x) => x === p.cur));
  assert.equal(p.layers().base, 0.5 + 29 / 60);
  // other music, and the same again, are requests of their own
  const other = p.music(song({ title: 'other' }));
  await wait();
  assert.equal(asked.filter((j) => j.type === 'stream').length, 2);
  p.music(s).catch(() => {});
  assert.equal(await other, null);
});

test('a fade that has not begun gives way to one that begins sooner, and keeps to its time for one that comes later', async (t) => {
  const { p, ctx } = await player(t, song({ title: 'a' })), [a, b, c] = ['a', 'b', 'c'].map((title, k) => song({ title, seed: 5 + k }));
  for (const s of [b, c]) await p.prepare(s);
  const first = await p.music(a), gone = (x) => Math.round(first.exit.gain.at(first.t0 + x) * 100) / 100;
  ctx.currentTime = first.t0 + 0.5;
  await p.music(b, { at: 'phrase' }); // from second 4 on
  ctx.currentTime = first.t0 + 1;
  await p.music(c, { fade: 2 }); // now instead
  assert.deepEqual([1, 2.05, 3.05, 4].map(gone), [1, 0.5, 0, 0]);
  const last = p.cur, left = (x) => Math.round(last.exit.gain.at(last.t0 + x) * 100) / 100;
  ctx.currentTime = last.t0 + 0.2;
  p.stop({ at: 'bar', fade: 0.1 }); // at second 1
  p.stop({ at: 'phrase', fade: 0.1 }); // at second 4: it is gone by then
  assert.deepEqual([0.9, 1.05, 1.2].map(left), [1, 0.5, 0]);
});

test('a long piece is rendered a minute or so before it is heard, and no further', async (t) => {
  const { p, ctx, asked } = waiting(t), playing = p.music(song(), { loop: false });
  await wait();
  assert.equal(asked[0].until, 90);
  asked[0].chunk(0, 12);
  const { t0 } = await playing;
  ctx.currentTime = t0 + 5;
  void p.pos;
  assert.equal(asked[0].until, 90);
  ctx.currentTime = t0 + 11; // (this one is over at 12)
  p.cur.endsAt = t0 + 600;
  ctx.currentTime = t0 + 40;
  void p.pos;
  assert.equal(asked[0].until, 117);
});

test('two stings in a moment, in any order, and the music under them never jumps', async (t) => {
  const s = song({ stingers: { win: ['end'] } }), { p, ctx } = await player(t, s);
  const inst = await p.music(s), steps = [];
  ctx.currentTime = inst.t0 + 0.9;
  await p.sting('win', { at: 'bar' });
  for (const ms of [0.02, 0.03, 0.3]) {
    ctx.currentTime += ms;
    await p.sting('win');
  }
  const sum = p._sum.gain;
  for (let x = ctx.currentTime - 0.3, was = null; x < ctx.currentTime + 3; x += 0.001) {
    const v = sum.at(x);
    if (was !== null) steps.push(Math.abs(v - was));
    was = v;
  }
  assert.ok(Math.max(...steps) < 0.014, `${Math.max(...steps)}`);
});

test('pause() holds the sound whatever is tapped, and lets a host\'s own context go again', async (t) => {
  const states = [], ctx = Object.assign(audioContext(), { async suspend() { this.state = 'suspended'; states.push('held'); }, async resume() { this.state = 'running'; states.push('on'); } });
  const p = createPlayer({ context: ctx, cache: false, workers: 0 });
  await p.pause();
  assert.equal(await p.unlock(), 'suspended');
  await p.pause(false);
  assert.deepEqual([ctx.state, ...states], ['running', 'held', 'on']);
  await p.pause();
  p.dispose();
  await wait();
  assert.equal(ctx.state, 'running');
  // locked from the start: a tap during the pause counts when the pause is over
  const locked = Object.assign(audioContext(), { state: 'suspended', async resume() { this.state = 'running'; } }), q = createPlayer({ context: locked, cache: false, workers: 0 });
  t.after(() => q.dispose());
  await q.pause();
  await q.unlock();
  assert.equal(locked.state, 'suspended');
  await q.pause(false);
  assert.equal(locked.state, 'running');
});

test('a sound that was told to stop goes, though the game\'s loop goes on setting it', async (t) => {
  const { p, ctx } = await player(t, song()), loud = { layers: [{ type: 'tone', d: 0.2 }], loop: 1 };
  const car = p.sfx(loud, { volume: 1 }), gain = () => ctx.sources.at(-1).outs[0].gain;
  await wait();
  ctx.currentTime = 1;
  car.stop(0.5);
  for (let x = 1; x < 1.5; x += 1 / 60) {
    ctx.currentTime = x;
    car.set({ volume: 0.8 });
    car.stop(0.5);
  }
  assert.ok(Math.abs(gain().at(1.25) - 0.5) < 0.02 && gain().at(1.5) < 1e-6);
  assert.ok(ctx.sources.at(-1).until < 1.53);
});

test('what is missing is named: a score, a sound, a stinger', async (t) => {
  const p = createPlayer({ context: audioContext(), cache: false, workers: 0 });
  t.after(() => p.dispose());
  assert.throws(() => p.ready(undefined), /ready\(\): there is no such score \(undefined\)/);
  assert.throws(() => p.release('pit-lane'), /"pit-lane" is a name/);
  assert.throws(() => p.sfx(undefined), /a sound's name is expected, not undefined/);
  await assert.rejects(p.sting(undefined), /sting\(\): there is no such score/);
  await p.preload('coin');
  await assert.rejects(p.preload('coim'), /did you mean coin/);
});

test('memory: what is stored as well goes when there is too much, the longest unused first, and never the song that plays', async (t) => {
  const songs = ['a', 'b', 'c', 'd'].map((title, k) => song({ title, seed: 20 + k })), [a, b, c, d] = songs;
  // (a store that answers at once; a full one takes what it is given, and then says that it has not kept it)
  for (const full of [false, true]) {
    const disk = new Map(), answer = (f, from, on) => { const r = from ?? {}; setTimeout(() => { r.result = f(); r[on ?? 'onsuccess']?.(); }, 0); return r; };
    const store = (tx) => ({
      get: (k) => answer(() => disk.get(k)), getAllKeys: () => answer(() => [...disk.keys()]), delete: (k) => disk.delete(k),
      put: (v, k) => { answer(() => full || void disk.set(k, v), tx, full ? 'onabort' : 'oncomplete'); return answer(() => k); },
    });
    globalThis.indexedDB = { open: () => answer(() => ({ close() {}, transaction: () => { const tx = { objectStore: () => store(tx) }; return tx; } })) };
    t.after(() => delete globalThis.indexedDB);
    let made = 0;
    const ctx = audioContext(), { createBuffer } = ctx;
    ctx.createBuffer = (...x) => (made++, createBuffer(...x));
    const p = createPlayer({ context: ctx, workers: 0, memory: 4 }); // (a loop of four seconds with its head takes nearly 2 MB)
    t.after(() => p.dispose());
    await p.prepare(a);
    await p.music(a);
    for (const s of songs.slice(1)) await p.prepare(s);
    await wait(60);
    const kept = async (s) => { const n = made; await p.prepare(s); return made === n; }, { renders } = p.stats;
    assert.deepEqual([await kept(a), await kept(d), await kept(b), await kept(c)], full ? [true, true, true, true] : [true, true, false, false]);
    assert.deepEqual([songs.map((s) => p.ready(s)), p.stats.renders], [[true, true, true, true], renders], 'fetched from storage, not rendered again');
    p.release(b);
    assert.deepEqual([await kept(b), p.stats.renders - renders], [false, full ? 1 : 0]);
  }
});

test('a page that allows no workers renders on its own thread', async (t) => {
  let made = 0;
  globalThis.Worker = class {
    constructor() { made++; }
    postMessage() { setTimeout(() => this.onerror({ type: 'error' }), 0); } // as Chromium says it, of a blob its policy forbids
    terminate() {}
  };
  t.after(() => delete globalThis.Worker);
  const p = createPlayer({ context: audioContext(), cache: false, workers: 2 });
  t.after(() => p.dispose());
  const inst = await p.music(song());
  assert.ok(inst.t0 != null);
  const line = await p.say('Hi.', 'giant');
  assert.ok(line.duration > 0);
  const before = made;
  await p.prepare(song({ title: 'b', seed: 9 }));
  assert.equal(made, before, 'and does not try again');
  // and nothing holds a stream up there: the loop is rendered when it is done
  for (const workers of [0, 2]) {
    const q = createPlayer({ context: audioContext(), cache: false, workers }), { renderer: R } = q, came = [], run = R.run.bind(R);
    t.after(() => q.dispose());
    R.run = (req, onMsg, rank) => {
      const job = run(req, (m) => { came.push(m.type); onMsg?.(m); }, rank);
      return job;
    };
    await q.music(song({ seed: 10, sections: { ...song().sections, one: { bars: 8, parts: { a: bars(8) } } } }));
    for (let k = 0; k < 100 && !came.includes('cue'); k++) await wait(50);
    assert.match(came.join(' '), /^chunk( chunk)+ done cue$/, `workers: ${workers}`);
  }
});

test('on a slow device a stream that will not keep up begins again with fewer players, and the loop has them all', async (t) => {
  const asked = []; // every request, with the worker that got it
  globalThis.Worker = class {
    postMessage(m) { asked.push({ w: this, m }); }
    terminate() { this.gone = true; }
  };
  t.after(() => delete globalThis.Worker);
  const streams = () => asked.filter(({ m }) => m.type === 'stream'), players = ({ m }) => m.song.instruments.i.players;
  // the last stream's first SECONDS of music arrive, and it is over
  const comes = (seconds) => {
    const { w, m: { id } } = streams().at(-1), sr = 44100, n = seconds * sr;
    w.onmessage({ data: { id, type: 'chunk', start: 0, L: new Float32Array(n), R: new Float32Array(n), total: 60 * sr, sr, normDb: 0 } });
    w.onmessage({ data: { id, type: 'done' } });
  };
  t.mock.timers.enable({ apis: ['setInterval'] });
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const pass = (ms) => {
    now += ms;
    t.mock.timers.tick(ms);
  };
  const play = async (over, p) => {
    const music = p.music(song({ instruments: { i: 'violins' }, ...over }));
    music.catch(() => {});
    await wait();
    return { music, n: streams().length };
  };
  const p = createPlayer({ context: audioContext(), cache: false, workers: 2 });
  t.after(() => p.dispose());
  // its first seconds come in time: it plays on with the whole section
  const a = await play({}, p);
  pass(900);
  comes(2);
  await a.music;
  pass(9000);
  assert.deepEqual(streams().map(players), [undefined]);
  // and here they do not: three players, and the loop that is rendered beside it has all twelve
  const b = await play({ seed: 2 }, p);
  pass(2750);
  assert.deepEqual(streams().slice(1).map(players), [undefined, 3]);
  assert.ok(streams()[1].w.gone && !streams()[2].w.gone);
  const loops = [...p.renderer.jobs].filter((j) => j.req.type === 'cue');
  assert.ok(loops.length && loops.every((j) => players({ m: j.req }) === undefined));
  pass(1000);
  comes(2);
  assert.equal(await b.music, p.cur);
  // the next one begins so, until one shows that there is room: ten seconds of music in one
  const c = await play({ seed: 3 }, p);
  assert.equal(players(streams().at(-1)), 3);
  pass(1000);
  comes(10);
  await c.music;
  await play({ seed: 4 }, p);
  assert.equal(players(streams().at(-1)), undefined);
  comes(2);
  // a piece without sections is never begun again
  const { n } = await play({ seed: 5, instruments: { i: 'flute' } }, p);
  pass(20000);
  assert.equal(streams().length, n);
  // a page on a TV says so, and its first one has three already
  const tv = createPlayer({ context: audioContext(), cache: false, workers: 2, stream: 'light' });
  t.after(() => tv.dispose());
  await play({ seed: 6 }, tv);
  assert.equal(players(streams().at(-1)), 3);
});

test('fewer(): a section of three sounds as loud as one of twelve, and a song without sections stays itself', () => {
  const few = (instruments) => fewer(song({ instruments }), 3).instruments;
  assert.deepEqual(few({ i: 'violins' }), { i: { preset: 'violins', players: 3 } });
  assert.deepEqual(few({ i: { type: 'tone', players: 8 }, j: 'flute', k: { preset: 'cellos', players: 2 } }), { i: { type: 'tone', players: 3 }, j: 'flute', k: { preset: 'cellos', players: 2 } });
  const s = song({ instruments: { i: 'horn' } });
  assert.equal(fewer(s, 3), s);
  const level = (x) => {
    const { L } = renderSong(x);
    return 10 * Math.log10(L.reduce((n, v) => n + v * v, 0) / L.length);
  };
  const full = song({ instruments: { i: 'violins' }, master: { lufs: false } });
  assert.ok(Math.abs(level(full) - level(fewer(full, 3))) < 2);
});
