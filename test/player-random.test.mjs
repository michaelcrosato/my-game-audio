// The player under games that call anything at any time, in a simulated page (test/page.mjs): whatever they do, no promise is left
// hanging, nothing clicks, what was asked for last is what plays at the end, at its level, and nothing is left over.
//
//   PLAYS=5000 FROM=1 node --test test/player-random.test.mjs      more of them, from another one on
import { Context, disk, farm, pass, settle, world } from './page.mjs'; // (first: it takes over the page's timers)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../engine/player.mjs';
import { cueTiming, layersOf } from '../engine/loop.mjs';
import { rng } from '../engine/dsp.mjs';

const bars = (n, note) => `| ${Array(n).fill(`${note}:8`).join(' | ')} |`;
/** A loop of some bars, of one second each. */
const song = (title, more = {}, body = 4) => ({
  title, bpm: 240, meter: [4, 4], grid: 8, tail: 0.1, instruments: { i: 'chip_pulse' }, parts: { a: { inst: 'i' }, b: { inst: 'i' }, c: { inst: 'i' } },
  sections: {
    in: { bars: 2, parts: { a: bars(2, 'C5') } }, one: { bars: body, parts: { a: bars(body, 'C5'), b: bars(body, 'C4') } }, two: { bars: body, parts: { a: bars(body, 'D5') } },
    three: { bars: body, parts: { a: bars(body, 'E5') } }, end: { bars: 1, parts: { a: bars(1, 'C5') } },
  },
  form: ['one'], stingers: { end: ['end'], win: ['end', 'end'] }, ...more,
});
const TIERS = { loops: { soft: { body: ['one'] }, mid: { body: ['two'] }, full: { body: ['three'] } }, tiers: [{ cue: 'soft', from: 0 }, { cue: 'mid', from: 0.33 }, { cue: 'full', from: 0.67 }] };
const SONGS = {
  plain: song('plain', { stingers: { win: ['end', 'end'] } }), intro: song('intro', { intro: ['in'], loop: ['one'] }),
  layers: song('layers', { layers: { winds: ['b'], brass: ['c'] }, intensity: ['winds', 'brass'] }), tiers: song('tiers', TIERS),
  bar: song('bar', {}, 1), two: song('two', TIERS, 2), eight: song('eight', { intro: ['in'], loop: ['one'] }, 8), long: song('long', {}, 200),
};
// the same for a section of strings, which a slow device streams with fewer players
const SECTIONS = Object.fromEntries(Object.entries(SONGS).map(([name, s]) => [name, { ...s, instruments: { i: 'violins' } }]));
const times = new Map();
farm.timing = (s, cue) => {
  if (!s.loops && cue !== 'main') throw new Error(`no cue "${cue}"`);
  if (s.loops && !s.loops[cue]) throw new Error(`no cue "${cue}"`);
  const key = `${s.title} ${cue} ${!!s.loops} ${!!s.loop}`;
  if (!times.has(key)) times.set(key, { ...cueTiming(s, s.loops ? cue : 'main'), layers: Object.keys(layersOf(s)) });
  return times.get(key);
};

/** A game's calls, [[ms to wait, call, ...its arguments]], how long renders take, what fails, and the player's options. */
function play(seed) {
  const r = rng(seed * 7919), pick = (list) => list[Math.floor(r() * list.length)], chance = (p) => r() < p, calls = [];
  const names = pick([Object.keys(SONGS), ['plain', 'intro', 'layers', 'tiers'], ['plain', 'bar', 'two'], ['tiers', 'two', 'layers'], ['eight', 'long', 'intro']]);
  let paused = false;
  for (let n = 3 + Math.floor(r() * 9); n > 0; n--) {
    const wait = Math.round(pick([0, 0, 16, 60, 100, 400, 900, 1700, 4200, 8000]) * (0.6 + 0.8 * r())), x = r();
    if (paused && chance(0.6)) calls.push([wait, 'pause', (paused = false)]);
    else if (x < 0.36) {
      calls.push([wait, 'music', pick(names), {
        ...(chance(0.5) ? { fade: pick([0.05, 0.3, 1, 2, 6]) } : {}), ...(chance(0.3) ? { at: pick(['bar', 'beat', 'phrase']) } : {}), ...(chance(0.3) ? { intensity: pick([0, 0.2, 0.5, 1]) } : {}),
        ...(chance(0.1) ? { restart: true } : {}), ...(chance(0.1) ? { loop: false } : {}), ...(chance(0.15) ? { intro: false } : {}),
      }]);
    } else if (x < 0.46) calls.push([wait, 'stop', pick([{}, { fade: 1 }, { at: 'bar' }, { fade: 0.5, at: 'phrase' }])]);
    else if (x < 0.56) calls.push([wait, 'finish', pick([{}, { at: 'bar' }, { at: 'now' }])]);
    else if (x < 0.7) calls.push([wait, 'intensity', Math.round(r() * 20) / 20]);
    else if (x < 0.76) calls.push([wait, 'layer', pick(['winds', 'brass', 'base']), pick([0, 0.5, 1]), pick([undefined, 0.1, 2])]);
    else if (x < 0.81) calls.push([wait, 'sting', 'win', { at: pick(['now', 'beat', 'bar']) }]);
    else if (x < 0.86) calls.push([wait, 'cue', pick(['soft', 'full', 'main']), pick([{}, { at: 'beat', fade: 1 }, { keep: true }])]);
    else if (x < 0.91) calls.push([wait, 'prepare', pick(names)]);
    else if (x < 0.95) calls.push([wait, 'release', pick(names)]);
    else calls.push([wait, 'pause', (paused = true)]);
  }
  if (paused) calls.push([500, 'pause', false]);
  const plan = { first: pick([80, 600, 1500]), chunk: pick([100, 300, 900]), cue: pick([200, 1500, 3100, 7000, 15000]), once: pick([100, 1200, 4000]), ending: pick([1, 4]), tail: pick([0.5, 1.5, 3]), ...(chance(0.05) ? { breaks: pick([0, 1, 2]) } : {}) };
  return { calls, plan, options: { workers: pick([1, 2, 2, 3]), memory: pick([0, 3, 400]) }, storage: pick([0, 0, 1, 30, 400]) };
}

/** What goes wrong in it: a list of complaints, empty when all is well. */
async function wrong({ calls, plan, options, storage, slow }) {
  world.timers.clear();
  farm.workers.length = 0;
  farm.plan = ({ type, song }) => (slow && type === 'stream' && song.instruments.i === 'violins' ? { ...plan, first: 4000, chunk: 6000 } : plan);
  globalThis.indexedDB = storage ? disk(storage) : undefined;
  const ctx = new Context(), p = createPlayer({ context: ctx, cache: storage > 0, parallel: false, ...options }), bad = new Set(), open = [], gains = new Map(), streams = new Set();
  p.volume('music', 1);
  let last = null, heard = [], plays = null, full = false;
  const listen = () => {
    const now = ctx.currentTime, c = p.cur, sting = p._sum?.gain.at(now) ?? 1; // (music goes down under a sting)
    heard = ctx.heard().filter((x) => x.kind !== 'sting').map((x) => ({ ...x, gain: x.gain / sting }));
    const sum = heard.reduce((a, x) => a + x.gain, 0);
    // (a beginning rises by a tenth in a millisecond, and two may coincide; a stream that breaks off stops short)
    if (last !== null && plan.breaks == null && Math.abs(sum - last) > 0.25) bad.add(`a jump from ${last.toFixed(1)} to ${sum.toFixed(1)} at ${now.toFixed(1)} s`);
    last = sum;
    for (const s of ctx.sources) if (s.at <= now && ctx.ends(s) > now && s.buffer.tag?.kind !== 'sting') {
      const was = gains.get(s), is = ctx.through(s, now) / sting;
      if (was !== undefined && Math.abs(is - was) > 0.06) bad.add(`a ${s.buffer.tag?.kind} jumps from ${was.toFixed(2)} to ${is.toFixed(2)} at ${now.toFixed(1)} s`);
      gains.set(s, is);
    }
    if (c?.streaming) streams.add(c);
    // music at its full level stays there until it is told to go (a stream, as long as it has more)
    if (c?.startAt !== plays) [plays, full] = [c?.startAt, false];
    if (!c || c.stopped || c.once || plan.breaks != null || c.ending || c.song.title === 'layers' || (c.streaming && now > c.t0 + c.until - 1.01)) return void (full = false);
    const its = new Set([c, ...p._fading].filter((x) => x.startAt === c.startAt && x.song === c.song).flatMap((x) => x.sources)), own = heard.filter((x) => its.has(x.source)).reduce((a, x) => a + x.gain, 0);
    if (full && own < 0.9 && !calls.some(([, name]) => name === 'layer')) bad.add(`${c.song.title} falls to ${own.toFixed(1)} at ${now.toFixed(1)} s`);
    full ||= own > 0.98 && heard.some((x) => c.sources.includes(x.source)); // (a loop that came when its stream had run out is silent until its bar)
  };
  for (const [wait, name, ...args] of calls) {
    await pass(wait, ctx, listen);
    const call = { name: `${name}(${args.map((x) => JSON.stringify(x)).join(', ')})`, done: false };
    open.push(call);
    try {
      const song = ['music', 'prepare', 'release'].includes(name) ? [(slow ? SECTIONS : SONGS)[args[0]], ...args.slice(1)] : args;
      Promise.resolve(p[name](...song)).then(() => (call.done = true), (e) => {
        call.done = true;
        if (!/no music is playing|no stinger|no cue/.test(e.message) && plan.breaks !== 0) bad.add(`${call.name}: ${e.message}`);
      });
    } catch (e) {
      bad.add(`${call.name}: ${e.message}`);
    }
    await settle();
  }
  // until all is rendered, and then until every phrase and every ending is over
  let k = 0;
  do await pass(1000, ctx, listen); while (farm.workers.some((w) => w.alive && w.busy > 0) && ++k < 300);
  await pass(14000, ctx, listen);
  for (const call of open) if (!call.done) bad.add(`${call.name} never settles`);
  // a stream is as loud as the loop that takes over from it, and its level stays (it may fade in for longer than it lasts)
  for (const s of streams) for (const e of s.out.gain.events) if (e.v !== 0 && Math.abs(e.v - 1) > 0.05 && e.t >= s.risen) bad.add(`the stream of ${s.song.title} goes to ${e.v.toFixed(2)} at ${e.t.toFixed(1)} s`);
  // what should play now: the last music asked for, unless it was stopped or ended, or played once
  let want = null;
  for (const [, name, ...args] of calls) {
    if (name === 'music') want = args[1].loop === false && args[0] !== 'long' ? null : args[0];
    else if (name === 'stop' || name === 'finish') want = null;
    else if (name === 'cue') want ??= 'whatever'; // (it may call off an ending)
  }
  const level = heard.reduce((a, x) => a + x.gain, 0), names = [...new Set(heard.map((x) => x.song))].join(' and ') || 'silence';
  if (want !== 'whatever' && plan.breaks == null) {
    // (the layers of a piece played once keep the gains they began with)
    const layers = p.cur?.once && calls.some(([, name]) => name === 'layer') ? [level] : Object.values(p.layers()), right = want ? layers.reduce((a, g) => a + g, 0) / layers.length : 0;
    if (want ? names !== want && right > 0 : level > 1e-3) bad.add(`at the end ${names}, not ${want ?? 'silence'}`);
    if (Math.abs(level - right) > 0.02) bad.add(`at the end a level of ${level}, not ${right}`);
    if (!want && (p.cur || p._fading.size || ctx.sources.length)) bad.add('something is left over');
  }
  if (ctx.gains.filter((n) => p._sum && n.outs.includes(p._sum)).length > (p.cur ? 1 : 0)) bad.add('channels are still connected');
  const waits = p.cur?.once ? 1 : 0; // (a long piece has its worker wait for it)
  if (farm.workers.filter((w) => w.alive).length > options.workers + 1 + waits) bad.add('too many workers');
  p.dispose();
  await pass(plan.cue + storage + 1000, ctx); // (what a simulated worker or store had still to say)
  if (world.timers.size || farm.workers.some((w) => w.alive)) bad.add('something goes on after dispose()');
  return [...bad];
}

test('any calls in any order', async () => {
  const from = Number(process.env.FROM ?? 1), count = Number(process.env.PLAYS ?? 200), failed = [], warn = console.warn;
  console.warn = () => {}; // (of layers a song has not, and streams that break off)
  for (let seed = from; seed < from + count && failed.length < 3; seed++) {
    const scene = { ...play(seed), slow: seed % 3 === 0 }, bad = await wrong(scene);
    if (bad.length) failed.push(`play ${seed}: ${bad.join('; ')}\n${JSON.stringify(scene)}`);
  }
  console.warn = warn;
  assert.equal(failed.join('\n'), '');
});
