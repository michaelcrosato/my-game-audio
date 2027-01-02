// A page in a box: its clock, its timers, its workers and its AudioContext are simulated, so that a game's hour of calls runs in
// seconds, and what is heard is known at every millisecond. Music is a constant 1 that begins in 10 ms and dies away at its end, so
// a jump in the sum is a click, and its height is a level. (Its samples, for a player that measures them, are quiet in the second
// half of a loop.) Renders take as long as the test says (`farm.plan`).
import { SR } from '../engine/dsp.mjs';
import { Param } from './audiocontext.mjs';

const turn = setImmediate;
/** Let promises settle. */
export const settle = async (turns = 3) => { for (let i = 0; i < turns; i++) await new Promise((next) => turn(next)); };
export const world = { ms: 0, timers: new Map(), id: 1, stirred: false };
const timer = (every) => (fn, ms = 0, ...args) => {
  const wait = Math.max(every ? 1 : 0, ms || 0), id = world.id++;
  world.timers.set(id, { at: world.ms + wait, fn: () => fn(...args), every: every ? wait : 0 });
  return id;
};
globalThis.setTimeout = timer(false);
globalThis.setInterval = timer(true);
globalThis.clearTimeout = globalThis.clearInterval = (id) => world.timers.delete(id);
performance.now = () => world.ms;

/** An AudioContext that plays by that clock. */
export class Context {
  constructor() {
    Object.assign(this, { sampleRate: SR, state: 'running', currentTime: 0, destination: { name: 'out' }, sources: [], gains: [] });
  }
  node(more) {
    return { outs: [], connect(to) { this.outs.push(to); }, disconnect() { this.outs = []; }, ...more };
  }
  createGain() {
    const n = this.node({ gain: new Param(this, 1) });
    this.gains.push(n);
    return n;
  }
  createBuffer(_, length, rate) {
    return {
      duration: length / rate, length, sampleRate: rate, copyToChannel(x, i) { if (i === 0) this.tag = x.tag; },
      getChannelData() {
        const { amp, place = () => 0 } = this.tag;
        return (this.data ??= Float32Array.from({ length }, (_, i) => amp(i / rate) * (place(i / rate) < 0.5 ? 1 : 0.25)));
      },
    };
  }
  createBufferSource() {
    const ctx = this, s = this.node({
      playbackRate: new Param(this, 1),
      start(at = 0, offset = 0) {
        if (this.at !== undefined) throw new Error('started twice');
        Object.assign(this, { at: Math.max(at, ctx.currentTime), offset });
        ctx.sources.push(this);
      },
      stop(t = 0) {
        if (this.at === undefined) throw new Error('stopped before it was started');
        if (!this.over) this.until = Math.max(t, ctx.currentTime);
      },
    });
    return s;
  }
  async suspend() { await new Promise((next) => setTimeout(next, 15)); this.state = 'suspended'; }
  async resume() { await new Promise((next) => setTimeout(next, 15)); this.state = 'running'; }
  async close() { this.state = 'closed'; }
  ends(s) { return Math.min(s.until ?? Infinity, s.loop ? Infinity : s.at + s.buffer.duration - s.offset); }
  through(n, t) { return n.outs.reduce((sum, o) => sum + (o === this.destination ? 1 : (o.gain ? o.gain.at(t) : 1) * this.through(o, t)), 0); }
  /** What sounds now: [{ song, cue, kind, gain, source }] */
  heard(t = this.currentTime) {
    return this.sources.filter((s) => s.at <= t && this.ends(s) > t).map((s) => {
      const x = s.loop ? (s.offset + t - s.at) % s.buffer.duration : s.offset + t - s.at, { amp = () => 1, place, ...tag } = s.buffer.tag ?? {};
      return { ...tag, gain: this.through(s, t) * amp(x), source: s };
    });
  }
  tick(seconds) {
    if (this.state !== 'running') return;
    this.currentTime += seconds;
    for (const s of this.sources) if (!s.over && this.ends(s) <= this.currentTime) {
      s.over = true;
      s.onended?.();
    }
    this.sources = this.sources.filter((s) => !s.over);
  }
}
/** Let `ms` milliseconds go by, one at a time; `each` sees every one. */
export async function pass(ms, ctx, each) {
  for (let k = 0; k < ms; k++) {
    world.ms++;
    ctx.tick(0.001);
    for (const [id, x] of [...world.timers]) if (world.timers.has(id) && x.at <= world.ms) {
      if (x.every) x.at = world.ms + x.every;
      else world.timers.delete(id);
      x.fn();
      world.stirred = true;
    }
    if (world.stirred) await settle(2);
    world.stirred = false;
    each?.();
  }
  await settle();
}

// ---- storage: a store that answers after `ms` milliseconds
export function disk(ms) {
  const data = new Map();
  const answer = (f, on = 'onsuccess') => {
    const rq = {};
    setTimeout(() => { rq.result = f(); rq[on]?.(); }, ms);
    return rq;
  };
  const store = (t) => ({
    get: (k) => answer(() => data.get(k)), getAllKeys: () => answer(() => [...data.keys()]), delete: (k) => data.delete(k),
    put: (v, k) => void setTimeout(() => { data.set(k, v); t.oncomplete?.(); }, ms),
  });
  return { open: () => answer(() => ({ close() {}, transaction: () => { const t = {}; return Object.assign(t, { objectStore: () => store(t) }); } })) };
}

// ---- workers: farm.plan(request) says how many ms a stream's first chunk, each further one, a loop and an ending take, or that it
// fails (`fails`: after how long; `breaks`: after how many chunks of a stream)
export const farm = { workers: [], plan: null, timing: null };
const stem = (seconds, tag) => {
  const L = new Float32Array(1);
  Object.defineProperty(L, 'length', { value: Math.round(seconds * SR) });
  return { L: Object.assign(L, { tag }), R: L };
};
const begins = (x) => Math.min(1, x / 0.01);
globalThis.Worker = class {
  constructor() { Object.assign(this, { alive: true, busy: 0, streams: new Map() }); farm.workers.push(this); }
  terminate() { this.alive = false; }
  say(ms, m) {
    this.busy++;
    setTimeout(() => {
      this.busy--;
      if (this.alive) this.onmessage?.({ data: m });
    }, ms);
  }
  postMessage({ id, type, song, cue, entry, form, store, gains = {}, until = Infinity }) {
    if (type === 'more') return void this.streams.get(id)?.(until);
    const plan = farm.plan({ type, song, cue }), name = song?.title;
    if (plan.fails) return void this.say(plan.fails, { id, type: 'error', message: 'failed on purpose' });
    if (type === 'once') {
      const both = stem(plan.ending, { song: name, kind: form.length > 1 ? 'sting' : 'ending', amp: (x) => begins(x) * Math.min(1, (plan.ending - x) / 0.5) });
      return void this.say(plan.once, { id, type, sr: SR, ...both, small: store && both });
    }
    let t;
    try { t = farm.timing(song, cue); } catch (e) { return void this.say(20, { id, type: 'error', message: e.message }); }
    if (type === 'cue') {
      const place = (x) => x / t.body, tail = Math.min(plan.tail, t.body), each = (seconds, kind, amp) => Object.fromEntries(t.layers.map((l) => [l, stem(seconds, { song: name, cue, kind, place, amp: (x) => amp(x) / t.layers.length })]));
      const meta = { cue, sr: SR, layers: t.layers, intro: t.intro, body: t.body, headLoopAt: tail, introBars: t.introBars, bodyBars: t.bodyBars, normDb: 0 };
      const stems = { head: each(t.intro + tail, 'head', begins), loop: each(t.body, 'loop', () => 1), entry: t.intro ? each(tail, 'entry', begins) : null };
      this.say(plan.cue, { id, type, meta, ...stems, small: store && stems });
    } else { // a stream: a chunk of a second, and chunks of five, its last second dying away; it waits at `until` to be asked for more
      const intro = entry ? 0 : t.intro, music = form ? t.intro + t.body : intro + 3 * t.body, all = music + 1;
      const level = t.layers.reduce((sum, l) => sum + (gains[l] ?? 1), 0) / t.layers.length;
      let at = 0, k = 0;
      const next = (ms) => {
        if (plan.breaks === k) return this.say(ms, { id, type: 'error', message: 'broke off on purpose' });
        if (at >= all) return this.say(ms, { id, type: 'done' });
        const from = at, seconds = Math.min(all - at, k++ ? 5 : 1);
        at += seconds;
        const amp = (x) => level * Math.min(from ? 1 : begins(x), Math.max(0, all - from - x)), place = (x) => (from + x < intro ? 0 : ((from + x - intro) / t.body) % 1);
        this.say(ms, { id, type: 'chunk', start: Math.round(from * SR), total: Math.round(all * SR), sr: SR, normDb: 0, ...stem(seconds, { song: name, cue, kind: 'stream', amp, place }) });
        if (at < until) setTimeout(() => this.alive && next(plan.chunk), ms);
        else this.streams.set(id, (more) => { until = more; this.streams.delete(id); next(plan.chunk); });
      };
      next(plan.first);
    }
  }
};
