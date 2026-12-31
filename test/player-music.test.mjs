// The player under a game that changes its mind: tiers asked for faster than they render, endings cut short, and what is
// heard through every crossfade (test/audiocontext.mjs). Four bars of one second each go round in all of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../engine/player.mjs';
import { audioContext } from './audiocontext.mjs';

const wait = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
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
