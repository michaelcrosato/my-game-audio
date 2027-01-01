// An AudioContext for the player's tests: nothing sounds, and its gains follow the Web Audio automation rules, so a test
// can ask what would be heard, how loud and from where, at any moment.
import { SR } from '../engine/dsp.mjs';

export class Param {
  constructor(ctx, v) {
    Object.assign(this, { ctx, first: v, events: [] });
  }
  // as in a browser, what the audio thread last had, whatever has been scheduled since
  get value() {
    this.sync();
    return this.cur;
  }
  set value(v) {
    this.setValueAtTime(v, this.ctx.currentTime);
    this.cur = v;
  }
  sync() {
    if (this.synced !== this.ctx.currentTime) [this.cur, this.synced] = [this.at(this.ctx.currentTime), this.ctx.currentTime];
  }
  add(e) {
    if (!Number.isFinite(e.v) || !Number.isFinite(e.t) || e.t < 0) throw new TypeError(`not finite, or before the beginning: ${e.v} at ${e.t}`);
    this.sync();
    let i = this.events.length;
    while (i > 0 && this.events[i - 1].t > e.t) i--;
    this.events.splice(i, 0, e);
  }
  setValueAtTime(v, t) { this.add({ kind: 'set', v, t }); }
  linearRampToValueAtTime(v, t) { this.add({ kind: 'ramp', v, t }); }
  setTargetAtTime(v, t, tau) { this.add({ kind: 'target', v, t, tau }); }
  cancelScheduledValues(t) {
    this.sync();
    this.events = this.events.filter((e) => e.t < t);
  }
  at(t) {
    let v = this.first, since = 0, goal = null;
    const now = (x) => (goal ? goal.v + (goal.from - goal.v) * Math.exp(-(x - goal.t) / goal.tau) : v);
    for (const e of this.events) {
      if (e.kind === 'ramp') {
        const from = now(since);
        if (e.t > t) return from + (e.v - from) * Math.max(0, Math.min(1, (t - since) / (e.t - since))); // one under way
        [v, since, goal] = [e.v, e.t, null];
        continue;
      }
      if (e.t > t) break;
      const from = now(e.t);
      if (e.kind === 'set') [v, goal] = [e.v, null];
      else goal = { v: e.v, from, t: e.t, tau: e.tau };
      since = e.t;
    }
    return now(t);
  }
}
export function audioContext() {
  const ctx = { sampleRate: SR, state: 'running', currentTime: 0, destination: { name: 'out' }, sources: [], close: async () => {} };
  const node = (more) => ({ outs: [], connect(to) { this.outs.push(to); }, disconnect() { this.outs = []; }, ...more });
  ctx.createGain = () => node({ gain: new Param(ctx, 1) });
  ctx.createBuffer = (_, length, rate) => ({ duration: length / rate, length, sampleRate: rate, copyToChannel(x, i) { this[i] = x; }, getChannelData(i) { return (this[i] ??= new Float32Array(length)); } });
  ctx.createBufferSource = () => {
    const source = node({
      playbackRate: new Param(ctx, 1),
      start(at = ctx.currentTime, offset = 0) { Object.assign(this, { at: Math.max(at, ctx.currentTime), offset }); },
      stop(t = ctx.currentTime) { this.until = Math.max(t, ctx.currentTime); },
    });
    ctx.sources.push(source);
    return source;
  };
  const through = (n, t) => n.outs.reduce((sum, o) => sum + (o === ctx.destination ? 1 : (o.gain ? o.gain.at(t) : 1) * through(o, t)), 0);
  /** What sounds at time t: [[label of the buffer, gain, seconds into it]], gains under a ten thousandth left out. */
  ctx.heard = (t) => ctx.sources.filter((s) => s.at <= t && !(s.until <= t) && (s.loop || t < s.at + s.buffer.duration - s.offset))
    .map((s) => [s.buffer.label ?? '?', through(s, t), s.loop ? (s.offset + t - s.at) % s.buffer.duration : s.offset + t - s.at]).filter(([, g]) => g > 1e-4);
  return ctx;
}
