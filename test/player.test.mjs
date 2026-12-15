// Deterministic Web Audio clock for races a real browser cannot reliably time. tools/page_test.mjs
// exercises the actual worker, audio graph, cached buffers and loop seams in Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer, SR, cueKey, cueTiming } from '../engine/index.mjs';

function context() {
  const param = () => ({
    value: 1, cancelScheduledValues() {},
    setValueAtTime(v) { this.value = v; },
    setTargetAtTime(v) { this.value = v; },
    linearRampToValueAtTime(v) { this.value = v; },
  });
  const node = () => ({ connect(to) { this.to = to; }, disconnect() { this.to = null; } });
  return {
    sampleRate: SR, state: 'running', currentTime: 0, destination: {}, sources: [],
    createGain: () => ({ ...node(), gain: param() }),
    createBuffer: (_, length, rate) => ({
      duration: length / rate, length, copyToChannel(x, i) { this[i] = x; },
    }),
    createBufferSource() {
      const src = { ...node(), playbackRate: param(), start(at, offset) { this.at = at; this.offset = offset; }, stop(t = 0) { this.until = t; } };
      this.sources.push(src);
      return src;
    },
    close() { this.closed = true; },
  };
}

function song() {
  return {
    bpm: 240, meter: [2, 4], grid: 8, tail: 0.1, seed: 11,
    instruments: { i: 'chip_pulse' }, parts: { p: { inst: 'i' } },
    sections: {
      intro: { bars: 1, parts: { p: '| G4:8 |' } }, a: { bars: 1, parts: { p: '| C5:8 |' } },
      b: { bars: 1, parts: { p: '| A4:4 B4:4 |' } },
    },
    form: ['intro', 'a', 'b'], loops: { calm: { intro: ['intro'], body: ['a'] }, battle: { body: ['b'] } },
    stingers: { win: ['b'] },
  };
}
function player(t, options = {}) {
  const p = createPlayer({ context: context(), cache: false, workers: 0, ...options });
  t.after(() => p.dispose());
  return p;
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const bounded = (p) => {
  let timer;
  const lost = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('request did not settle')), 1500); });
  return Promise.race([p, lost]).finally(() => clearTimeout(timer));
};

test('the cache follows edits, leaves no private fields on a song and accepts read-only songs', async (t) => {
  const p = player(t), s = song(), key = cueKey(s, 'calm');
  const before = await p.prepare(s, 'calm');
  assert.equal(cueKey(s, 'calm'), key);
  assert.ok(p.ready(s, 'calm'));
  s.bpm /= 2;
  assert.equal(p.ready(s, 'calm'), false);
  const after = await p.prepare(Object.freeze(s), 'calm');
  assert.equal(after.body, 2 * before.body);
  await p.music(s, { cue: 'calm' });
  await p.sting('win');
  assert.deepEqual(Object.keys(s).filter((k) => k.startsWith('__')), []);
});

test('one play uses the form of a book with no main cue and ends without looping the clock', async (t) => {
  const p = player(t), s = song();
  const once = await bounded(p.music(s, { loop: false }));
  assert.ok(once.once);
  assert.equal(once.endsAt - once.t0, 1.6);
  p.ctx.currentTime = once.endsAt - 0.01;
  assert.equal(p.pos.pass, 0, 'the tail belongs to the last bar');
  p.ctx.currentTime += 0.02;
  assert.equal(p.pos.playing, false);
  const replay = await bounded(p.music(s, { loop: false }));
  assert.ok(replay !== once);
});

test('a stream that fails before its first chunk rejects and the next request can play', async (t) => {
  const p = player(t), s = song();
  s.parts.p.fx = [['bad insert']];
  await assert.rejects(bounded(p.music(s, { loop: false })), /unknown fx "bad insert"/);
  delete s.parts.p.fx;
  assert.ok(await bounded(p.music(s, { loop: false })));
});

test('a slow first render gives the next chunk time to arrive without skipping audio', async (t) => {
  for (const [elapsed, chunks, lead] of [[0.2, 2, 0.05], [1.2, 2, 0.25], [3, 2, 0.55], [3, 1, 0.05]]) {
    const p = player(t);
    let deliver;
    p.renderer.run = (_, receive) => {
      deliver = (start) => receive({
        type: 'chunk', start, sr: SR, total: chunks * SR, normDb: 0,
        L: new Float32Array(SR), R: new Float32Array(SR),
      });
      return { promise: Promise.resolve(), cancel() {} };
    };
    const pending = p.music(song(), { loop: false });
    p.ctx.currentTime = elapsed;
    deliver(0);
    const inst = await pending;
    assert.ok(Math.abs(inst.t0 - elapsed - lead) < 1e-10);
    if (chunks > 1) {
      p.ctx.currentTime += elapsed > 1 ? 1.2 : 0.9;
      deliver(SR);
      assert.equal(p.ctx.sources[1].at, inst.t0 + 1);
      assert.equal(p.ctx.sources[1].offset, undefined);
    }
  }
});

test('a cold start honors intro: false and base gain before and after the loop takes over', async (t) => {
  const p = player(t), s = song();
  const stream = await p.music(s, { cue: 'calm', intro: false, layers: { base: 0 } });
  assert.equal(stream.intro, 0);
  assert.equal(stream.d.introBars.length, 0);
  assert.deepEqual(p.layers(), { base: 0 });
  assert.ok(stream.sources[0].buffer[0].every((x) => x === 0));
  await p.prepare(s, 'calm');
  await delay(0);
  assert.equal(p.cur.intro, 0);
  assert.equal(p.cur.layers.base.gain.value, 0);
  p.stop({ fade: 0 });
  assert.ok(stream.sources.every((s) => s.until <= 0.051), 'stop also silences the stream during the handover');
});

test('stopping a song cancels a pending cue and the latest cue request wins', async (t) => {
  const p = player(t, { stream: false }), s = song();
  const first = await p.music(s, { cue: 'calm' });
  const pending = p.cue('battle');
  await p.cue('calm');
  await pending;
  assert.ok(p.cur === first);
  const waiting = p.cue('battle');
  p.stop();
  await waiting;
  assert.equal(p.cur, null);
});

test('a cue requested during streaming survives the handover to the exact loop', async (t) => {
  const p = player(t), s = song();
  await p.music(s, { cue: 'calm' });
  await p.cue('battle');
  assert.equal(p.cur.cue, 'battle');
});

test('beats follow a held note, including the next beat for rhythm-game effects', async (t) => {
  const p = player(t, { stream: false }), s = song();
  s.sections.b.hold = '| 0:4*2 |';
  const inst = await p.music(s, { cue: 'battle' });
  const first = inst.t0;
  p.ctx.currentTime = first + 0.4;
  assert.equal(p.pos.beat, 0);
  p.sfx({ type: 'tone', takes: 1 }, { at: 'beat' });
  assert.ok(Math.abs(p.ctx.sources.at(-1).at - (first + 0.5)) < 2 / SR);
  p.ctx.currentTime = first + 0.51;
  assert.equal(p.pos.beat, 1);
  assert.equal(cueTiming(s, 'battle').body, 0.75);
});

test('dispose ends loops, dialogue, and stingers, leaving the host context alone', async (t) => {
  const p = player(t, { stream: false });
  await p.music(song(), { cue: 'calm' });
  const effect = p.sfx({ type: 'tone', loop: 0.1 });
  const voice = await p.say('Hello');
  await p.sting('win');
  p.dispose();
  assert.ok(p.ctx.sources.every((s) => s.until != null));
  assert.equal(effect.playing, false);
  await bounded(voice.done);
  assert.ok(!p.ctx.closed);
  assert.equal(p.pos.playing, false);
  assert.equal(p.renderer.mem.size, 0);
  assert.throws(() => p.sfx('coin'), /disposed/);
});

test('dispose cancels setup work, including jobs waiting to render inline', async (t) => {
  const p = player(t);
  const job = p.say('Soon.');
  p.dispose();
  await assert.rejects(bounded(job), /cancel|disposed/);
  assert.equal(p.ctx.sources.length, 0);
});

test('stopping before a delayed first chunk settles the caller and schedules no audio', async (t) => {
  const p = player(t);
  const pending = p.music(song(), { loop: false });
  p.stop();
  assert.equal(await bounded(pending), null);
  assert.equal(p.ctx.sources.length, 0);
});

test('the host mixer observes master volume, slower effects last longer, and typos fail at preload', async (t) => {
  const p = player(t, { buses: { sfx: {} } });
  p.volume('sfx', 0.5);
  p.volume('master', 0.5);
  assert.equal(p.bus('sfx').gain.value, 0.25);
  p.mute('master');
  assert.equal(p.bus('sfx').gain.value, 0);
  const s = p.sfx({ freq: 440, takes: 1 }, { pitch: 0.5 });
  assert.equal(s.duration, 2 * p.ctx.sources[0].buffer.duration);
  await assert.rejects(p.preload(['jumpp']), /did you mean jump/);
  assert.throws(() => p.sfx('constructor'), /no sound/);
});

test('caption callbacks wait for the audio clock, including while a game is suspended', async (t) => {
  const p = player(t), seen = [];
  const voice = await p.say('Bill!', 'critter', { onSyllable: (s) => seen.push(s.to) });
  await delay(90);
  assert.deepEqual(seen, []);
  p.ctx.currentTime = voice.duration;
  await delay(90);
  assert.deepEqual(seen, [1, 2, 3, 4]);
});

test('game adapters can issue layer, cue and stinger calls before the first music promise settles', async (t) => {
  const p = player(t), s = song();
  const music = p.music(s, { cue: 'calm' });
  p.layer('base', 0);
  const change = p.cue('battle'), win = p.sting('win');
  const [first, next, sting] = await bounded(Promise.all([music, change, win]));
  assert.equal(first.cue, 'calm');
  assert.equal(next.cue, 'battle');
  assert.ok(sting.duration > 0);
  assert.deepEqual(p.layers(), { base: 0 });
  assert.ok(first.sources[0].buffer[0].every((v) => v === 0));
});

test('an early stop prevents a pending start and its queued game events from starting', async (t) => {
  const p = player(t), s = song();
  const pending = [p.music(s, { cue: 'calm' }), p.cue('battle'), p.sting('win')];
  p.stop();
  const settled = await bounded(Promise.all(pending));
  assert.ok(settled.every((x) => x === null));
  assert.equal(p.ctx.sources.length, 0);
});
