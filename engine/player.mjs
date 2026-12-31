// player.mjs: game audio in the browser. Music that loops seamlessly, crossfades and changes section on the next bar
// or beat, layers with live gains, stingers, bar and beat callbacks; sound effects and voices; all through music,
// sfx and voice buses with volume, mute and ducking. Rendering runs in Workers and is cached, in memory and in
// IndexedDB, keyed by the song's content and the engine version.
//
//   const player = createPlayer();               // or createPlayer({ context, buses: { music, sfx, voice } })
//   await player.music(song, { fade: 1 });       // the intro, then the loop forever
//   player.layer('drums', 0, 2);                 // fade the drums layer out over 2 s
//   player.cue('climax', { at: 'bar' });         // the next cue, from the next bar line
//   player.intensity(0.8);                       // calm to full: the score's layers or tiers follow
//   player.finish();                             // the score's own ending, from the next phrase
//   player.sting(song.stingers.win ? 'win' : jingle, { at: 'beat' });
//   player.onBeat(({ bar, beat }) => pulse());
//
// The music clock is the AudioContext's: positions come from what has been scheduled, so callbacks fire on the beat
// that is being heard (within the scheduler's 25 ms tick).
import { SR, db } from './dsp.mjs';
import { renderSfx } from './sfx.mjs';
import { SOUNDS, nearestSounds } from './sounds.mjs';
import { freeze, cueKey, layersOf, cueTiming, renderCueParallel } from './loop.mjs';
import { handle } from './worker.mjs';
import { VERSION } from './version.mjs';

const BUSES = ['music', 'sfx', 'voice'];
const unit = (x) => {
  if (!Number.isFinite(x)) throw new Error('expected a finite gain');
  return Math.max(0, Math.min(1, x));
};
let workerSource = null; // set by the bundle (dist/), which runs its own code as the worker
/** The code a bundled build runs as its render worker (internal; the dist build calls it). */
export function setWorkerSource(src) {
  workerSource = src;
}

// ---------------------------------------------------------------------------------------------------------------
// Rendering service: a pool of workers (or the main thread), with a memory cache and an IndexedDB cache
// ---------------------------------------------------------------------------------------------------------------
function makeWorker() {
  if (typeof Worker === 'undefined') return null;
  try {
    if (workerSource) {
      const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
      try { return new Worker(url); } finally { URL.revokeObjectURL(url); }
    }
    return new Worker(new URL('./worker-entry.mjs', import.meta.url), { type: 'module' });
  } catch {
    return null;
  }
}

class Renderer {
  constructor({ workers = 2, idb = true, name = 'my-game-audio' } = {}) {
    this.size = workers;
    this.dbName = name;
    this.pool = [];
    this.queue = [];
    this.jobs = new Set();
    this.seq = 0;
    this.useIdb = idb && typeof indexedDB !== 'undefined';
    this.db = null;
    this.mem = new Map();
    this.pending = new Map();
  }
  _worker() {
    let w = this.pool.find((x) => !x.busy);
    if (!w && this.pool.length < this.size) {
      const wk = makeWorker();
      if (!wk) return null;
      w = { wk, busy: false };
      this.pool.push(w);
    }
    return w ?? null;
  }
  /**
   * Run a request; onMsg gets every message for it. A `front` job goes ahead of the others waiting (after the front
   * jobs already waiting). Returns { promise, cancel }.
   */
  run(req, onMsg, front = false) {
    if (this.closed) throw new Error('player disposed');
    const id = ++this.seq;
    let settle, fail;
    const promise = new Promise((a, b) => ((settle = a), (fail = b)));
    const job = { id, req: { ...req, id }, onMsg, settle, fail, w: null, cancelled: false, front };
    this.jobs.add(job);
    const at = front ? this.queue.findIndex((j) => !j.front) : -1;
    this.queue.splice(at < 0 ? this.queue.length : at, 0, job);
    this._pump();
    return { promise, cancel: () => this._cancel(job) };
  }
  _pump() {
    while (!this.closed && this.queue.length) {
      const w = this._worker();
      if (w === null && this.pool.length === 0) {
        // no workers at all (old browsers, some test pages): render on the main thread, one job at a time
        const job = this.queue.shift();
        setTimeout(() => this._inline(job), 0);
        continue;
      }
      if (!w) return;
      const job = this.queue.shift();
      w.busy = true;
      job.w = w;
      w.wk.onmessage = (e) => this._receive(job, e.data);
      w.wk.onerror = w.wk.onmessageerror = (e) => {
        w.wk.terminate();
        this.pool = this.pool.filter((x) => x !== w);
        this._receive(job, { id: job.id, type: 'error', message: e.message || 'worker failed' });
      };
      try { w.wk.postMessage(job.req); }
      catch (e) { this._receive(job, { id: job.id, type: 'error', message: e.message }); }
    }
  }
  _inline(job) {
    if (!job.cancelled) handle(job.req, (m) => this._receive(job, m));
  }
  _receive(job, m) {
    if (job.cancelled || job.done) return;
    try { job.onMsg?.(m); }
    catch (e) { this._cancel(job, e); return; }
    if (m.type === 'chunk') return;
    // finished: the worker is free for the next job, and this job must never touch it again (cancelling a finished
    // job would otherwise terminate a worker that is busy with someone else's render)
    job.done = true;
    this.jobs.delete(job);
    if (job.w) job.w.busy = false;
    job.w = null;
    if (m.type === 'error') job.fail(new Error(m.message));
    else job.settle(m);
    this._pump();
  }
  _cancel(job, reason = new Error('cancelled')) {
    if (job.cancelled || job.done) return;
    job.cancelled = true;
    this.jobs.delete(job);
    const qi = this.queue.indexOf(job);
    if (qi >= 0) this.queue.splice(qi, 1);
    else if (job.w) {
      // a worker cannot be interrupted mid-render: end it, and the pool makes a new one when needed
      job.w.wk.terminate();
      this.pool = this.pool.filter((x) => x !== job.w);
    }
    job.fail(reason);
    this._pump();
  }
  dispose() {
    this.closed = true;
    for (const job of this.jobs) this._cancel(job);
    for (const w of this.pool) w.wk.terminate();
    this.pool = [];
    this.mem.clear();
    this.pending.clear();
    this.db?.close();
    this.db = null;
  }
  async _open() {
    if (!this.useIdb || this.closed) return null;
    if (this.db) return this.db;
    if (this.opening) return this.opening;
    this.opening = new Promise((resolve) => {
      const rq = indexedDB.open(this.dbName, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('renders');
      rq.onsuccess = () => {
        if (this.closed) rq.result.close();
        else {
          this.db = rq.result;
          this._prune();
        }
        resolve(this.db);
      };
      rq.onerror = () => resolve(null);
    }).catch(() => null);
    return this.opening;
  }
  // renders made by other engine versions can never be used again (the database is this page's own: see cacheName)
  _prune() {
    try {
      const st = this.db.transaction('renders', 'readwrite').objectStore('renders');
      const rq = st.getAllKeys();
      rq.onsuccess = () => {
        for (const k of rq.result) if (!String(k).startsWith(VERSION + ':')) st.delete(k);
      };
    } catch { /* storage refused */ }
  }
  async idbGet(key) {
    const db = await this._open();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const rq = db.transaction('renders').objectStore('renders').get(key);
        rq.onsuccess = () => resolve(rq.result ?? null);
        rq.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  async idbPut(key, value) {
    const db = await this._open();
    if (!db) return;
    try {
      db.transaction('renders', 'readwrite').objectStore('renders').put(value, key);
    } catch { /* full or refused: the memory cache still has it */ }
  }
}

// 16-bit storage halves what a cue takes in IndexedDB; playback quality is unchanged (peaks sit at -2 dBFS)
const toI16 = (f) => {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) o[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
  return o;
};
const toF32 = (s) => {
  const o = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s[i] / 32767;
  return o;
};
const mapStems = (stems, f) => (stems ? Object.fromEntries(Object.entries(stems).map(([n, s]) => [n, { L: f(s.L), R: f(s.R) }])) : null);

// ---------------------------------------------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------------------------------------------
/**
 * Make a player. Options:
 *   context      an AudioContext (or OfflineAudioContext) to play on; made on first use otherwise (44.1 kHz)
 *   destination  where the master bus goes (default: context.destination)
 *   buses        { music, sfx, voice }: AudioNodes of the host (a game engine's own buses) to play into instead
 *   workers      render workers (default 2; 0 renders on the main thread)
 *   parallel     render a cue's parts across all the workers, mixing them on this thread (default: true with
 *                3 or more workers); the samples are the same either way
 *   cache        keep renders in IndexedDB (default true): a database of this page's own; a string names it
 *   stream       play a cue that is not cached yet while it renders (default true)
 *   voiceDuck    music level while a voice speaks (default 0.6; 1 for none)
 */
// The render cache's IndexedDB database: the page's own, so games that share a site (52in1 serves all of its games
// from one) never touch each other's renders. One database for every page made each page prune the renders of
// every other engine version, so games pinned to different versions deleted each other's music on every visit, and
// 28 of the 31 newest games there turned the cache off. `cache: 'name'` names the database instead.
const cacheName = (c) => (typeof c === 'string' && c ? `${c}:my-game-audio` : `my-game-audio:${globalThis.location?.pathname ?? ''}`);

export function createPlayer(opts = {}) {
  const R = new Renderer({ workers: opts.workers ?? 2, idb: opts.cache !== false, name: cacheName(opts.cache) });
  // quick jobs (sound-effect takes, speech) get their own worker, so they never wait behind a music render
  const Q = new Renderer({ workers: opts.workers === 0 ? 0 : 1, idb: false });
  // Stingers, dialogue and ambient sounds can outlive the current music instance.
  const active = new Set();
  function track(src, ended) {
    active.add(src);
    src.onended = () => {
      if (active.delete(src)) ended?.();
    };
  }
  const parallel = (opts.parallel ?? R.size >= 3) && R.size > 1 && typeof Worker !== 'undefined';
  // a cue rendered part by part in the pool, mixed here in order (engine/parallel.mjs), packed as the worker packs it
  const cueInParallel = async (frozen, cue) => {
    const r = await renderCueParallel(frozen, { cue, run: (job) => R.run({ type: 'part', job }).promise.then((m) => m.tracks) });
    const own = (stems) => stems && Object.fromEntries(Object.entries(stems).map(([n, s]) => [n, { L: s.L.slice(), R: s.R.slice() }]));
    const meta = { cue: r.cue, sr: r.sr, layers: r.layers, intro: r.intro, body: r.body, headLoopAt: r.headLoopAt, introBars: r.introBars, bodyBars: r.bodyBars, normDb: r.normDb, stats: r.stats };
    return { meta, head: own(r.head), loop: own(r.loop), entry: r.entry === r.head ? null : own(r.entry) };
  };
  const P = {
    version: VERSION,
    ctx: opts.context ?? null,
    renderer: R,
    _buses: null,
    // music starts at 10%, the level games play it under their effects and voices (every game set it, 108 calls in
    // 248, as its brief asks); player.volume('music', v) sets another
    _vol: { master: 1, music: 0.1, sfx: 1, voice: 1 },
    _mute: { master: false, music: false, sfx: false, voice: false },
    _duck: 1,
    _voiceDuckDepth: opts.voiceDuck ?? 0.6,
    _speaking: 0,
    cur: null, // the music instance playing (its song, cue, timing and nodes)
    _fading: new Set(),
    _beats: [],
    _bars: [],
    _timer: null,
    _lastBeat: null,
    _layerGains: {}, // per song key: the gains asked for each layer, kept across cues of that song
    stats: { cacheHits: 0, renders: 0, streams: 0 },
  };

  P.context = function () {
    if (R.closed) throw new Error('player disposed');
    if (P.ctx) return P.ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) throw new Error('Web Audio is not available');
    try {
      P.ctx = new AC({ sampleRate: SR, latencyHint: 'playback' });
    } catch {
      P.ctx = new AC();
    }
    return P.ctx;
  };

  function buses() {
    if (P._buses) return P._buses;
    const c = P.context();
    const master = c.createGain();
    master.connect(opts.destination ?? c.destination);
    const b = { master };
    for (const n of BUSES) {
      b[n] = c.createGain();
      b[n].connect(opts.buses?.[n] ?? master);
    }
    // the music bus: instances -> duck -> music volume. Stingers skip the duck.
    b.musicIn = c.createGain();
    b.musicIn.connect(b.music);
    P._buses = b;
    applyVolumes();
    return b;
  }
  function applyVolumes(fade = 0.02) {
    if (!P._buses) return;
    const c = P.ctx, t = c.currentTime, b = P._buses;
    // a running context glides to the new level (no zipper noise); one not running yet (suspended before the first
    // tap, or offline) takes it at once, so sounds scheduled before it starts already hear it
    const instant = c.state !== 'running';
    const set = (node, v) => {
      node.gain.cancelScheduledValues(t);
      if (instant) node.gain.setValueAtTime(v, t);
      else node.gain.setTargetAtTime(v, t, Math.max(0.001, fade / 3));
    };
    const master = P._mute.master ? 0 : P._vol.master;
    set(b.master, master);
    // Buses routed to the host bypass our master node, so apply its gain here too.
    for (const n of BUSES) set(b[n], P._mute[n] ? 0 : P._vol[n] * (opts.buses?.[n] ? master : 1));
    set(b.musicIn, P._duck * (P._speaking > 0 ? P._voiceDuckDepth : 1));
  }

  /** A bus's GainNode ('master', 'music', 'sfx', 'voice') for nodes of your own. */
  P.bus = (name = 'sfx') => buses()[name === 'music' ? 'musicIn' : name];
  /** Get or set a bus's volume (0..1). */
  P.volume = (bus = 'master', v) => {
    if (v === undefined) return P._vol[bus];
    P._vol[bus] = unit(v);
    applyVolumes();
    return P._vol[bus];
  };
  /** Mute or unmute a bus (default: the master); returns the new state. */
  P.mute = (bus = 'master', on = !P._mute[bus]) => {
    P._mute[bus] = !!on;
    applyVolumes();
    return P._mute[bus];
  };
  /** Hold the music down (a pause menu, a dialog): `depth` is the level while on (default 0.35). */
  P.duck = (on = true, { depth = 0.35, fade = 0.25 } = {}) => {
    P._duck = on ? depth : 1;
    applyVolumes(fade);
  };
  /** Resume the context after a user gesture (browsers start audio suspended). */
  P.unlock = async () => {
    const c = P.context();
    if (c.state === 'suspended' && c.resume) await c.resume().catch(() => {});
    return c.state;
  };

  // ------------------------------------------------------------------------------------------------------------
  // Getting a cue's audio: memory, IndexedDB, or a render
  // ------------------------------------------------------------------------------------------------------------
  function decode(r) {
    const c = P.context();
    const buf = (s) => {
      const b = c.createBuffer(2, s.L.length, r.meta.sr);
      b.copyToChannel(s.L, 0);
      b.copyToChannel(s.R, 1);
      return b;
    };
    const conv = (stems) => (stems ? Object.fromEntries(Object.entries(stems).map(([n, s]) => [n, buf(s)])) : null);
    const head = conv(r.head);
    return { ...r.meta, head, loop: conv(r.loop), entry: r.entry ? conv(r.entry) : head };
  }
  /**
   * Render (or fetch from the caches) a cue of a song, without playing it: call it while a level loads so the music
   * starts at once later. `cue` is a cue's name, or { intensity } for the one that intensity will start. Resolves to the
   * decoded cue.
   */
  P.prepare = async (song, cue) => prepare(freeze(song), cueFor(song, cue));
  async function prepare(frozen, cue, known) {
    const key = cueKey(frozen, cue);
    if (R.mem.has(key)) {
      P.stats.cacheHits++;
      return R.mem.get(key);
    }
    if (R.pending.has(key)) return R.pending.get(key);
    const p = (async () => {
      const stored = known === undefined ? await R.idbGet(key) : known;
      let raw;
      if (stored) {
        P.stats.cacheHits++;
        raw = { meta: stored.meta, head: mapStems(stored.head, toF32), loop: mapStems(stored.loop, toF32), entry: mapStems(stored.entry, toF32) };
      } else {
        P.stats.renders++;
        raw = parallel ? await cueInParallel(frozen, cue) : await R.run({ type: 'cue', song: frozen, cue }).promise;
        if (R.useIdb) R.idbPut(key, { meta: raw.meta, head: mapStems(raw.head, toI16), loop: mapStems(raw.loop, toI16), entry: mapStems(raw.entry, toI16) });
      }
      const d = decode(raw);
      d.key = key;
      R.mem.set(key, d);
      R.pending.delete(key);
      return d;
    })();
    p.catch(() => R.pending.delete(key));
    R.pending.set(key, p);
    return p;
  }
  /** True when a cue (its name, or { intensity }) is in the memory cache: it will start at once. */
  P.ready = (song, cue) => R.mem.has(cueKey(song, cueFor(song, cue)));
  // the cue a request means: by its name, by an intensity, or the song's first
  const cueFor = (song, x) => (typeof x === 'string' ? x : x?.cue ?? tierAt(song, x?.intensity != null ? level(x.intensity) : 0) ?? 'main');

  // ------------------------------------------------------------------------------------------------------------
  // Music instances: a cue scheduled on the context's clock
  // ------------------------------------------------------------------------------------------------------------
  function layerGainsFor(songKey, layers) {
    const g = (P._layerGains[songKey] ??= {});
    return Object.fromEntries(layers.map((n) => [n, g[n] ?? 1]));
  }
  // An instance sounds through two gains: `out` fades it in and sets its level, `exit` fades it out
  function channel() {
    const c = P.context(), out = c.createGain(), exit = c.createGain();
    out.connect(exit);
    exit.connect(musicSum());
    return { out, exit };
  }
  // all music, before its bus: what a sting plays over ducks here
  const musicSum = () => (P._sum ??= (() => {
    const g = P.context().createGain();
    g.connect(buses().musicIn);
    return g;
  })());
  let clocks = 0;
  // A playing cue: { song, songKey, cue, d (decoded), out, exit, layers: { name: GainNode }, t0, startAt, sources }.
  // Its timeline: the head from t0 (the intro, then the body), then the loop from headLoopAt on, forever. It starts
  // sounding at context time `at`, from (at - t0) seconds into that timeline (t0 defaults to at: from the start). `after`:
  // the instance whose music it goes on with, on the same clock: its bars are counted on.
  function startInstance(song, songKey, d, at, { t0 = at, entry = false, gain = 1, fadeIn = 0, after = null } = {}) {
    const c = P.context(), { out, exit } = channel();
    if (fadeIn > 0) {
      out.gain.setValueAtTime(0, at);
      out.gain.linearRampToValueAtTime(gain, at + fadeIn);
    } else out.gain.setValueAtTime(gain, at);
    const lg = layerGainsFor(songKey, d.layers);
    const layers = {}, sources = [];
    const head = entry ? d.entry : d.head;
    const headDur = head[d.layers[0]].duration;
    const intro = entry ? 0 : d.intro;
    const s = at - t0; // seconds into the music when it starts sounding
    for (const n of d.layers) {
      const g = c.createGain();
      g.gain.value = lg[n];
      g.connect(out);
      layers[n] = g;
      if (s < headDur) {
        const h = c.createBufferSource();
        h.buffer = head[n];
        h.connect(g);
        h.start(at, s);
        sources.push(h);
      }
      const l = c.createBufferSource();
      l.buffer = d.loop[n];
      l.loop = true;
      l.loopStart = 0;
      l.loopEnd = d.loop[n].duration;
      l.connect(g);
      const from = Math.max(at, t0 + headDur);
      l.start(from, ((((from - t0 - intro) % d.body) + d.body) % d.body));
      sources.push(l);
    }
    return { song, songKey, d, cue: d.cue, out, exit, layers, sources, t0, startAt: at, intro, ...counted(d, intro, after), stopped: false };
  }
  // The seconds and bars before the body's first bar, and which clock counts them
  const counted = (d, intro, after) => (after ? { clock: after.clock, before: after.before + after.intro - intro, bars: after.bars } : { clock: ++clocks, before: 0, bars: intro > 0 ? d.introBars.length : 0 });
  // Keep scheduled fades on the audio clock. Wall timers run even while a game is suspended.
  function retire(inst, end) {
    inst.stopped = true;
    inst.stopAt = end;
    P._fading.add(inst);
    for (const src of inst.sources) try { src.stop(end); } catch { /* ended */ }
  }
  /** How far open an instance's exit is at time t, by the fade it was given. */
  const openAt = (leaving, t) => (!leaving ? 1 : t < leaving.at ? openAt(leaving.was, t) : t >= leaving.end ? 0 : leaving.from * (1 - (t - leaving.at) / (leaving.end - leaving.at)));
  // An instance leaves by its exit, from `at` on, in `fade` seconds. Told again, it goes by the sooner end, from where its
  // fade has got to by then; one that has not started by `at` never does.
  function stopInstance(inst, at, fade) {
    if (!inst || inst.startAt == null) return;
    const now = P.ctx.currentTime, g = inst.exit.gain, t = Math.max(at, now);
    if (now < inst.startAt && t <= inst.startAt + 1e-6) {
      if (inst.off) return;
      inst.off = true;
      inst.leaving = { at: now, end: now, from: 0, was: null };
      g.cancelScheduledValues(now);
      g.setValueAtTime(0, now);
      return retire(inst, now);
    }
    const end = t + Math.max(fade, 0), was = inst.leaving;
    if (was && was.end <= end + 1e-6) return;
    const from = openAt(was, t);
    g.cancelScheduledValues(t);
    if (was && t > was.at) g.linearRampToValueAtTime(from, t);
    else g.setValueAtTime(from, t);
    if (end > t) g.linearRampToValueAtTime(0, end);
    else g.setValueAtTime(0, t);
    inst.leaving = { at: t, end, from, was };
    retire(inst, end + 0.05);
  }
  /** Everything that sounds, or was going to, leaves from `at` on. */
  function leave(at, fade) {
    for (const x of new Set([...P._fading, P.cur])) stopInstance(x, at, fade);
  }
  /** The instance takes over from what plays, which leaves in `fade` seconds. */
  function takeOver(inst, fade) {
    const old = P.cur;
    if (old) leave(inst.startAt, fade);
    inst.prev = old?.off ? old.prev : old;
    P.cur = inst;
    ensureClock();
  }

  // Beat offsets are uniform except in bars with holds, such as a fermata on the first beat.
  const beatAt = (b, k) => b.offsets?.[k] ?? k * b.dur / b.beats;
  function nextBoundary(inst, t, at) {
    if (!inst || inst.t0 == null || !at || at === 'now') return t;
    const d = inst.d;
    const every = at === 'phrase' ? inst.song?.phrase ?? 4 : 1; // bars in a phrase
    const find = (list, start) => {
      const upbeat = list.length > 1 && list[0].beats < list[1].beats ? 1 : 0; // phrases are counted from the bar after it
      for (const [i, bar] of list.entries()) {
        const base = start + bar.t;
        if (base + bar.dur < t - 1e-6 || (i && (i - upbeat) % every)) continue;
        for (let k = 0; k < (at === 'beat' ? bar.beats : 1); k++) {
          const bt = base + beatAt(bar, k);
          if (bt >= t - 1e-6) return bt;
        }
      }
    };
    const body = inst.t0 + inst.intro;
    const pass = inst.once ? 0 : Math.max(0, Math.floor((t - body) / d.body));
    return (inst.intro && t < body ? find(d.introBars, inst.t0) : undefined)
      ?? find(d.bodyBars, body + pass * d.body)
      ?? (inst.once ? t : body + (pass + 1) * d.body);
  }

  // `token` counts the requests for music: what a request prepares is dropped if another has come since. A change of
  // intensity is no such request: it has `wanted`, the tier it asked for last, { song, cue }
  let token = 0, starting, opening, wanted = null;
  function nextRequest() {
    starting?.cancel();
    starting = null;
    return ++token;
  }
  /** The music that plays and goes on, not music on its way out. */
  const playing = () => (P.cur && !P.cur.stopped ? P.cur : null);

  /**
   * Play a song's cue: the intro, then its loop forever. Options:
   *   cue     which cue (default 'main'; see cuesOf)
   *   fade    seconds of crossfade from the music playing (default 0.05)
   *   at      'now' | 'beat' | 'bar': start on the playing music's next beat or bar (default 'now')
   *   layers  { name: gain } to start with (others keep their last gain, or 1)
   *   intensity  0 to 1 (or 'calm', 'tense', 'full') to start with, for a score that offers it: see intensity()
   *   intro   false skips the intro
   * Resolves when the music is scheduled. Asked for the song that plays (and no other cue of it), it plays on, and only
   * takes the layers and the intensity.
   */
  P.music = (song, o = {}) => {
    const ready = playMusic(song, o);
    // Some game adapters dispatch the first cue and then its layers or events in
    // the same frame, without waiting for IndexedDB or the first worker response.
    if (song && !P.cur) {
      opening = { song, ready };
      const clear = () => { if (opening?.ready === ready) opening = null; };
      ready.then(clear, clear);
    }
    return ready;
  };
  async function playMusic(song, o) {
    if (!song) return P.stop(o);
    const once = o.loop === false, want = o.intensity != null ? asked(song, o.intensity) : {};
    // Snapshot the score for this request. A game may edit it between calls, share it between
    // players or pass a read-only song. Never attach a stale frozen copy to the caller's object.
    const frozen = freeze(song), songKey = cueKey(frozen, '');
    const request = nextRequest(), on = playing();
    // whichever tier the music has reached, it is the song's main cue still
    if (on && !on.ending && on.songKey === songKey && !!on.once === once && !o.restart && !(once && P.ctx.currentTime >= on.endsAt) &&
        (o.cue ? on.cue === o.cue : on.cue === 'main' || (song.tiers ?? []).some((t) => t.cue === on.cue))) {
      if (o.intensity != null) P.intensity(o.intensity);
      for (const [name, gain] of Object.entries(o.layers ?? {})) P.layer(name, gain);
      return P.cur;
    }
    const cue = want.cue ?? cueFor(song, o.cue);
    wanted = want.cue ? { song, cue } : null;
    for (const [name, gain] of Object.entries({ ...want.layers, ...o.layers })) (P._layerGains[songKey] ??= {})[name] = unit(gain);
    const c = P.context();
    buses();
    if (once) return streamThenLoop(song, frozen, cue, songKey, o, true);
    const key = cueKey(frozen, cue);
    let stored;
    if (!R.mem.has(key) && !R.pending.has(key)) {
      stored = await R.idbGet(key);
      if (request !== token) return null;
      if (!stored && opts.stream !== false) return streamThenLoop(song, frozen, cue, songKey, o);
    }
    const d = await prepare(frozen, cue, stored);
    if (request !== token) return null;
    const at = nextBoundary(P.cur, c.currentTime + 0.05, o.at);
    const fade = o.fade ?? 0.05;
    const inst = startInstance(song, songKey, d, at, { entry: o.intro === false, fadeIn: P.cur ? fade : 0 });
    takeOver(inst, fade);
    readyTiers(song, frozen, cue);
    return inst;
  }
  // the other strengths of the same music, rendered behind the one that plays, so that intensity() need not wait
  function readyTiers(song, frozen, cue) {
    (song.tiers ?? []).filter((t) => t.cue !== cue).reduce((p, t) => p.then(() => (P.cur?.song === song ? prepare(frozen, t.cue) : null)), Promise.resolve())
      .catch((e) => { if (!R.closed && e.message !== 'cancelled') console.warn('my-game-audio: render failed:', e.message); });
  }

  // First play of a cue that is not cached: a worker streams the intro and the body's first passes, which play as
  // they arrive, while another renders the exact cue; at a bar line after it arrives, the loop takes over (the same
  // music at the same point), and the stream's estimated loudness glides to the exact one first.
  // With `once`, the song's form streams once and nothing loops (a long piece, a score dropped on a page).
  async function streamThenLoop(song, frozen, cue, songKey, o, once = false) {
    const c = P.context();
    // A one-shot uses the full form even in a songbook that has no cue named "main".
    const entry = !once && o.intro === false;
    const plan = once ? { ...frozen, loops: undefined, loop: undefined, intro: undefined } : frozen;
    const timing = cueTiming(plan, once ? 'main' : cue);
    if (entry) Object.assign(timing, { intro: 0, introBars: [] });
    const layers = Object.keys(layersOf(frozen));
    const gains = layerGainsFor(songKey, layers);
    const { out, exit } = channel();
    P.stats.streams++;
    const fade = o.fade ?? 0.05;
    const inst = { song, songKey, d: { ...timing, cue, layers }, cue, out, exit, layers: {}, sources: [], t0: null, startAt: null, intro: timing.intro, ...counted(timing, timing.intro), once, streaming: true };
    let resolveStart, rejectStart;
    const first = new Promise((resolve, reject) => { resolveStart = resolve; rejectStart = reject; });
    const requestedAt = c.currentTime;
    const job = R.run({ type: 'stream', song: plan, cue: once ? 'main' : cue, form: once ? plan.form : undefined, entry, gains }, (m) => {
      if (m.type !== 'chunk') return;
      // A future transition may need another chunk before the old stream fades out.
      if (inst.stopped && inst.t0 + m.start / m.sr >= inst.stopAt) return;
      if (inst.t0 === null) {
        starting = null;
        const old = P.cur;
        // If preparing the first chunk took longer than it will play, give
        // the next window a head start. Cap the extra wait at half a chunk
        // and leave transitions and already complete pieces on their clock.
        const now = c.currentTime, duration = m.L.length / m.sr;
        const reserve = !old && m.L.length < m.total
          ? Math.min(duration / 2, Math.max(0, now - requestedAt - duration)) : 0;
        inst.t0 = inst.startAt = nextBoundary(old, now + 0.05 + reserve, o.at);
        inst.streamNorm = m.normDb;
        if (old) {
          out.gain.setValueAtTime(0, inst.t0);
          out.gain.linearRampToValueAtTime(1, inst.t0 + fade);
        }
        takeOver(inst, fade);
      }
      const buf = c.createBuffer(2, m.L.length, m.sr);
      buf.copyToChannel(m.L, 0);
      buf.copyToChannel(m.R, 1);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      const when = inst.t0 + m.start / m.sr;
      // a chunk that arrives late plays from where the music is now (a gap is better than music out of time)
      if (when >= c.currentTime) src.start(when);
      else if (when + buf.duration > c.currentTime) src.start(c.currentTime, c.currentTime - when);
      else return;
      if (inst.stopped) src.stop(inst.stopAt);
      inst.sources.push(src);
      src.onended = () => { inst.sources = inst.sources.filter((s) => s !== src); };
      inst.endsAt = inst.t0 + m.total / m.sr;
      resolveStart(inst);
    });
    starting = inst.stream = job;
    job.promise.catch((e) => {
      if (starting === job) starting = null;
      if (inst.t0 == null) exit.disconnect();
      if (inst.stopped || e.message === 'cancelled') resolveStart(null);
      else {
        if (P.cur === inst) P.stop();
        rejectStart(e);
      }
    });
    if (once) return first;
    // Wait for both: failures before a first chunk must settle music(), never strand its caller.
    Promise.all([prepare(frozen, cue, null), first]).then(([d, started]) => {
      if (!started) return;
      if (inst.stopped || P.cur !== inst) return;
      const earliest = Math.max(c.currentTime + 0.6, inst.t0 + d.intro + d.headLoopAt);
      const at = nextBoundary(inst, earliest, 'bar');
      const corr = db(d.normDb - inst.streamNorm);
      const g = out.gain;
      g.cancelScheduledValues(c.currentTime);
      g.setValueAtTime(g.value || 1, c.currentTime + 0.02);
      g.linearRampToValueAtTime(corr, at - 0.05); // the estimated loudness glides to the exact one
      g.setValueAtTime(corr, at);
      g.linearRampToValueAtTime(0, at + 0.05);
      const real = startInstance(song, songKey, d, at, { t0: inst.t0, entry, fadeIn: 0.05, after: inst });
      retire(inst, at + 0.1);
      real.startAt = inst.startAt; // the same music: it has been playing since then
      real.prev = inst.prev;
      P.cur = real;
      readyTiers(song, frozen, cue);
    }).catch((e) => {
      if (inst.t0 == null) {
        rejectStart(e);
        job.cancel();
      } else if (!R.closed && !inst.stopped) console.warn('my-game-audio: render failed:', e.message);
    });
    return first;
  }

  /**
   * Change to another cue of the song playing, on its next bar line (default) or beat: `at` 'bar' | 'beat' | 'now'.
   * The new cue enters without its intro unless `intro: true`. `fade` (default 0.08 s) is how long the old cue takes
   * to fade from the bar line. `keep: true` goes on from the same bar of the new cue, not from its start: for cues that
   * are the same music at different strengths (a song's `tiers`), whose bodies are equally long.
   */
  P.cue = async (name, o = {}) => {
    if (!P.cur && opening && !await opening.ready) return null;
    const cur = playing();
    if (!cur) throw new Error('no music is playing');
    const request = nextRequest();
    wanted = null;
    if (cur.cue === name && !o.restart && !cur.once) return cur;
    return change(name, o, () => request === token);
  };
  // `still(old)`: asked when the cue is ready, whether to change to it, from what plays by then (a cold stream may have
  // become the exact loop, which is the same music)
  async function change(name, o, still) {
    const { song } = P.cur, frozen = freeze(song);
    const d = await prepare(frozen, name);
    const old = P.cur;
    if (!old || !still(old)) return old;
    let at = nextBoundary(old, P.ctx.currentTime + 0.05, o.at ?? 'bar'), t0 = at;
    const fade = o.fade ?? 0.08, along = o.keep && old.d && Math.abs(old.d.body - d.body) < 0.02;
    if (along) {
      t0 = old.t0 + old.intro;
      at = Math.max(at, t0); // the tiers are the body: the intro plays out
    }
    const inst = startInstance(song, cueKey(frozen, ''), d, at, { t0, entry: !o.intro, fadeIn: along ? fade : 0, after: along ? old : null });
    takeOver(inst, fade);
    return inst;
  }

  /** Stop the music, fading over `fade` seconds (default 0.3), now or on the next 'beat' or 'bar'. */
  P.stop = (o = {}) => {
    nextRequest();
    opening = wanted = null;
    if (!P.ctx) return;
    const now = P.ctx.currentTime;
    end(nextBoundary(heard(now), now, o.at ?? 'now'), o.fade ?? 0.3);
  };
  // All music leaves from `at` on. Until it has gone, what is heard keeps its place in the music (`pos`)
  function end(at, fade) {
    const now = P.ctx.currentTime;
    leave(at, fade);
    const last = at > now + 0.02 ? heard(now) : null;
    if (last) last.endsAt = Math.min(last.endsAt ?? Infinity, at + fade);
    P.cur = last;
  }

  /** A layer's gain (0..1) on the music playing, faded over `fade` seconds (default 0.5); kept for the song's other cues. */
  P.layer = (name, gain = 1, fade = 0.5) => {
    const cur = P.cur;
    if (!cur && !opening) return;
    gain = unit(gain);
    const songKey = cur?.songKey ?? cueKey(opening.song, '');
    (P._layerGains[songKey] ??= {})[name] = gain;
    if (!cur) return;
    if (!cur.streaming && !cur.d.layers.includes(name)) return void console.warn(`my-game-audio: no layer "${name}" (layers: ${cur.d.layers.join(', ')})`);
    const t = P.ctx.currentTime;
    // the music that plays, and what of the same song is still heard while another cue or the ending comes
    for (const { layers, songKey: k } of new Set([cur, ...P._fading])) {
      const g = k === songKey && layers[name];
      if (!g) continue;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(gain, t + Math.max(0.01, fade));
    }
  };
  /** The layers of the music playing and their gains. */
  P.layers = () => (P.cur?.d ? layerGainsFor(P.cur.songKey, P.cur.d.layers) : {});

  // What an intensity asks of a score: the gains of the layers it brings in one after another (`song.intensity`, a list
  // of layer names), or the tier it has reached (`song.tiers`: [{ cue, from }], the same music at different strengths).
  // A tier is left again only a little below the point where it was entered, so a value that trembles does not switch
  const LEVELS = { calm: 0.15, tense: 0.55, full: 1 };
  function level(x) {
    x = typeof x === 'string' ? LEVELS[x] : x;
    if (!Number.isFinite(x)) throw new Error("intensity: a number from 0 to 1, or 'calm', 'tense' or 'full'");
    return unit(x);
  }
  /** The cue of a song's tier at intensity x, or null; `now`: the cue of the tier it is in. */
  function tierAt(song, x, now) {
    const tiers = song.tiers ?? [], i = tiers.findIndex((t) => t.cue === now);
    let to = tiers.findLastIndex((t) => x >= t.from);
    if (i > to && x > tiers[i].from - 0.1) to = i;
    return tiers[Math.max(0, to)]?.cue ?? null;
  }
  function asked(song, x, now) {
    P._intensity = x = level(x);
    const cue = tierAt(song, x, now), names = song.intensity ?? [];
    return cue ? { cue } : { layers: Object.fromEntries(names.map((n, i) => [n, sinQuarter(Math.max(0, Math.min(1, x * names.length - i)))])) };
  }
  const sinQuarter = (x) => Math.round(Math.sin((x * Math.PI) / 2) * 1000) / 1000;
  /**
   * How intense the music playing is: 0 to 1, or 'calm', 'tense' or 'full'. The score says what that means, so a game
   * needs no other control: its layers join one after another, or a fuller statement of the same music takes over from
   * the next bar, in the same place. Louder comes in within a second and quieter takes three. Returns the value.
   */
  P.intensity = (x, { fade } = {}) => {
    if (x === undefined) return P._intensity ?? 0;
    const was = P._intensity ?? 0, cur = playing(), song = cur?.song ?? opening?.song;
    if (!song) {
      if (!P.cur) throw new Error('no music is playing');
      return (P._intensity = level(x)); // the music is on its way out
    }
    const want = asked(song, x, wanted?.song === song ? wanted.cue : cur?.cue);
    if (want.cue) {
      wanted = { song, cue: want.cue };
      if (cur) follow(fade);
      else opening.ready.then(() => follow(fade), () => {});
    } else for (const [n, g] of Object.entries(want.layers)) P.layer(n, g, fade ?? (P._intensity >= was ? 0.8 : 3));
    return P._intensity;
  };
  // To the tier wanted last, from the next bar on. While it renders the game may want another, or other music
  function follow(fade = 0.5) {
    const cur = playing(), want = wanted, request = token;
    if (!cur || !want || cur.song !== want.song || cur.cue === want.cue || cur.once) return;
    change(want.cue, { keep: true, fade }, (old) => request === token && wanted === want && !old.stopped && old.song === want.song && old.cue !== want.cue)
      .catch((e) => { if (!R.closed && e.message !== 'cancelled') console.warn('my-game-audio:', e.message); });
  }
  /**
   * End the music as the score ends: from the next phrase (or `at` 'bar', 'beat', 'now') the loop gives way to the
   * song's own closing bars (its stinger 'end'), or fades over two seconds when it has none. Resolves when it is
   * scheduled, to { at, duration }, or to null when no music plays or other music (or a stop) was asked for since. The
   * ending is the music that plays from then on: music(next) and stop() cut it short, or keep it from starting.
   */
  P.finish = ({ at = 'phrase' } = {}) => {
    if (P.cur?.ending) return Promise.resolve(P.cur.ending);
    if (P._finishing?.token === token) return P._finishing.ready;
    const mine = P._finishing = { token, ready: closing(at) }, clear = () => { if (P._finishing === mine) P._finishing = null; };
    mine.ready.then(clear, clear);
    return mine.ready;
  };
  async function closing(at) {
    if (!playing() && opening && !await opening.ready) return null;
    const cur = playing(), request = token;
    if (!cur) return null;
    const { song } = cur, form = song.stingers?.end, now = () => P.ctx.currentTime;
    if (!form || cur.once) {
      const t = nextBoundary(cur, now(), at);
      nextRequest();
      wanted = null;
      end(t, 2);
      return { at: t, duration: 2 };
    }
    const frozen = freeze(song), buf = await passage(frozen, form), old = playing();
    if (request !== token || old?.song !== song) return null;
    nextRequest();
    wanted = null;
    const t = nextBoundary(old, now() + 0.03, at), timing = cueTiming({ ...frozen, loops: undefined, loop: undefined, intro: undefined, form }, 'main');
    const { out, exit } = channel(), src = P.context().createBufferSource();
    src.buffer = buf;
    src.connect(out);
    src.start(t);
    const inst = { song, songKey: old.songKey, d: { ...timing, cue: 'end', layers: old.d.layers }, cue: 'end', out, exit, layers: {}, sources: [src], t0: t, startAt: t, intro: 0, ...counted(timing, 0), once: true, stopped: false, endsAt: t + buf.duration };
    inst.ending = { at: t, duration: buf.duration, stop: () => { if (P.cur === inst) P.stop({ fade: 0.05 }); } };
    takeOver(inst, 0.12);
    return inst.ending;
  }

  /**
   * Play a short piece once over the music: the name of one of the playing song's `stingers` (sections), or a song
   * (its form). `at` 'now' | 'beat' | 'bar' | 'phrase'; `duck` the music's level under it (default 0.4); `gain` its level.
   */
  P.sting = async (what, o = {}) => {
    const c = P.context(), b = buses();
    let song, form;
    if (typeof what === 'string') {
      if (!P.cur && opening && !await opening.ready) return null;
      song = P.cur?.song;
      form = song?.stingers?.[what];
      if (!form) throw new Error(`no stinger "${what}" in the song playing`);
    } else {
      song = what;
      form = what.form;
    }
    const buf = await passage(freeze(song), form);
    const at = nextBoundary(P.cur, c.currentTime + 0.03, o.at ?? 'now');
    const g = c.createGain();
    g.gain.value = o.gain ?? 1;
    g.connect(b.music);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.connect(g);
    src.start(at);
    track(src);
    const depth = o.duck ?? 0.4;
    if (P.cur && depth < 1) {
      // the sting's body is its notes; its tail is reverb, under which the music returns. One sting over another holds the
      // music down from where the first has it
      const dg = musicSum().gain, len = Math.max(0.2, buf.duration - 2), from = duckedAt(P._sting, at);
      dg.cancelScheduledValues(at);
      dg.setValueAtTime(from, at);
      dg.linearRampToValueAtTime(depth, at + 0.05);
      dg.setValueAtTime(depth, at + len);
      dg.linearRampToValueAtTime(1, at + len + 0.6);
      P._sting = { at, len, depth, from };
    }
    return { at, duration: buf.duration, stop: () => src.stop() };
  };

  // sections of a song played once, as a buffer: rendered the first time, then from memory
  async function passage(frozen, form) {
    const key = `once:${cueKey({ ...frozen, form }, '')}`;
    if (R.mem.has(key)) return R.mem.get(key);
    const r = await R.run({ type: 'once', song: frozen, form }).promise, buf = P.context().createBuffer(2, r.L.length, r.sr);
    buf.copyToChannel(r.L, 0);
    buf.copyToChannel(r.R, 1);
    R.mem.set(key, buf);
    return buf;
  }
  /** Where a sting holds the music at time t: 1 when it does not. */
  function duckedAt(q, t) {
    if (!q || t <= q.at || t >= q.at + q.len + 0.6) return 1;
    if (t < q.at + 0.05) return q.from + ((q.depth - q.from) * (t - q.at)) / 0.05;
    return t <= q.at + q.len ? q.depth : q.depth + ((1 - q.depth) * (t - q.at - q.len)) / 0.6;
  }

  // ------------------------------------------------------------------------------------------------------------
  // The music clock: position, bar and beat callbacks
  // ------------------------------------------------------------------------------------------------------------
  /**
   * Where the music is: { playing, cue, time (seconds of music), bar (counted from the start, 0-based, the intro
   * included), beat (in the bar, 0-based), beats (in this bar), pass (times round the loop), inIntro }.
   */
  // the instance being heard at context time t: a cue or song scheduled to start later has not taken over yet
  function heard(t) {
    let inst = P.cur;
    while (inst && inst.startAt != null && t < inst.startAt && inst.prev) inst = inst.prev;
    if (P.cur && P.cur.startAt != null && t >= P.cur.startAt) P.cur.prev = null; // the old one is no longer needed
    return inst;
  }
  Object.defineProperty(P, 'pos', {
    get() {
      if (P.ctx) reap();
      const inst = P.ctx ? heard(P.ctx.currentTime) : P.cur;
      if (!inst || inst.t0 == null || !inst.d) return { playing: !!inst, cue: inst?.cue ?? null, time: 0, bar: 0, beat: 0, beats: 4, pass: 0, inIntro: true };
      return posAt(inst, P.ctx.currentTime);
    },
  });
  function posAt(inst, t) {
    const d = inst.d;
    const s = Math.max(0, t - inst.t0);
    const u0 = Math.max(0, s - inst.intro);
    const w = { s, inIntro: s < inst.intro, bodyAt: inst.once ? u0 : u0 % d.body, pass: inst.once ? 0 : Math.floor(u0 / d.body) };
    const list = w.inIntro ? d.introBars : d.bodyBars;
    const u = w.inIntro ? w.s : w.bodyAt;
    let i = 0;
    while (i + 1 < list.length && list[i + 1].t <= u + 1e-9) i++;
    const bar = list[i] ?? { t: 0, dur: 1, beats: 4 };
    let beat = 0;
    while (beat + 1 < bar.beats && beatAt(bar, beat + 1) <= u - bar.t + 1e-9) beat++;
    const barNo = w.inIntro ? i : inst.bars + w.pass * d.bodyBars.length + i;
    return { playing: true, cue: inst.cue, time: inst.before + w.s, bar: Math.max(0, barNo), beat, beats: bar.beats, pass: w.inIntro ? 0 : w.pass, inIntro: w.inIntro };
  }
  /** Call fn(pos) on every beat of the music (within 25 ms of when it is heard). Returns { cancel() }. */
  P.onBeat = (fn) => {
    const e = { fn };
    P._beats.push(e);
    return { cancel: () => (P._beats = P._beats.filter((x) => x !== e)) };
  };
  /** Call fn(pos) on every bar line. Returns { cancel() }. */
  P.onBar = (fn) => {
    const e = { fn };
    P._bars.push(e);
    return { cancel: () => (P._bars = P._bars.filter((x) => x !== e)) };
  };
  function ensureClock() {
    if (P._timer || typeof setInterval === 'undefined') return;
    P._timer = setInterval(tick, 25);
  }
  function reap() {
    const t = P.ctx.currentTime;
    for (const old of P._fading) if (t >= old.stopAt) {
      old.exit.disconnect();
      old.stream?.cancel();
      P._fading.delete(old);
    }
    const cur = P.cur;
    if (cur?.endsAt <= t) {
      cur.stream?.cancel();
      if (!P._fading.has(cur)) cur.exit.disconnect();
      P.cur = null;
    }
    if (!P.cur && !P._fading.size) {
      clearInterval(P._timer);
      P._timer = P._lastBeat = null;
    }
  }
  function tick() {
    if (!P.ctx) return;
    reap();
    const lat = P.ctx.outputLatency || P.ctx.baseLatency || 0;
    const t = P.ctx.currentTime - lat;
    const inst = heard(t);
    if (!inst || !inst.d || inst.startAt == null || t < inst.startAt) return;
    const p = posAt(inst, t);
    const bar = `${inst.clock}:${p.bar}`, id = `${bar}:${p.beat}`;
    if (P._lastBeat?.id === id) return;
    const isBar = P._lastBeat?.bar !== bar;
    P._lastBeat = { id, bar };
    for (const e of P._beats.slice()) try { e.fn(p); } catch (err) { console.error(err); }
    if (isBar) for (const e of P._bars.slice()) try { e.fn(p); } catch (err) { console.error(err); }
  }

  // ------------------------------------------------------------------------------------------------------------
  // Sound effects and voices
  // ------------------------------------------------------------------------------------------------------------
  const library = Object.assign(Object.create(null), SOUNDS);
  const takes = new Map(); // a sound's rendered takes: { bufs, next, asked }
  const VARIANTS = 4;
  const toBuffer = (L, R) => {
    const b = P.context().createBuffer(2, L.length, SR);
    b.copyToChannel(L, 0);
    b.copyToChannel(R, 1);
    return b;
  };
  const take = (r) => ({ buf: toBuffer(r.L, r.R), peak: db(r.peakDb) });
  // a sound's first take renders in the quick worker: rendered here, it held the page for 16 to 344 ms once per sound
  // (Chromium, 0.19.0), which a game drawing with WebGPU feels as dropped frames; with no workers it renders here
  function takesOf(key, spec) {
    if (Q.closed) throw new Error('player disposed');
    let e = takes.get(key);
    if (!e) takes.set(key, (e = { bufs: [], next: 0, asked: 0, ready: null }));
    if (!e.bufs.length && !e.ready) {
      const seed = ++e.asked;
      const here = () => {
        if (Q.closed) throw new Error('player disposed');
        e.bufs.unshift(take(renderSfx(spec, { seed })));
        return e;
      };
      if (Q.size === 0) {
        here();
        e.ready = Promise.resolve(e);
      } else {
        // ahead of other sounds' later takes, which only add variety; it goes first in the list, whatever order the
        // others arrive in; a failed render falls back to this thread
        e.ready = Q.run({ type: 'sfx', spec, seed }, null, true).promise.then((m) => (e.bufs.unshift(take(m)), e), here);
      }
    }
    while (!spec.loop && e.asked < (spec.takes ?? VARIANTS)) {
      const seed = ++e.asked;
      Q.run({ type: 'sfx', spec, seed }).promise.then((m) => e.bufs.push(take(m))).catch(() => {});
    }
    return e;
  }
  /** Add or replace a named sound (a spec for renderSfx); player.sfx(name) then plays it. */
  P.define = (name, spec) => {
    library[name] = spec;
    takes.delete(name);
  };
  /** The names of the sounds the player knows: the library (engine/sounds.mjs) and any defined. */
  P.sounds = () => Object.keys(library);
  /** Render sounds ahead (while a level loads), in the quick worker, so their first play is at once. Resolves when ready. */
  P.preload = async (names = []) => Promise.all(names.map((n) => takesOf(n, lookup(n)).ready));
  function lookup(name) {
    if (library[name]) return library[name];
    const near = nearestSounds(name, Object.keys(library));
    throw new Error(`no sound "${name}"${near.length ? `: did you mean ${near.join(', ')}?` : ''} (player.sounds() lists all ${Object.keys(library).length}; define() adds one)`);
  }
  /**
   * Play a sound effect through the sfx bus: a library name ('coin', 'step_grass', 'amb_rain', ...) or a spec.
   * Each play takes the next of several seeded takes, so repeats vary. Options: volume (0..1), pan (-1..1), pitch
   * (a playback-rate multiplier), loop (default: the spec's), fade (seconds, for a loop's start), at ('now', 'beat' or
   * 'bar' of the music: rhythm games), bus ('sfx' or 'voice'). Returns { stop(fade), set({ volume, pan }), duration }.
   */
  P.sfx = (what, o = {}) => {
    // the name first: a misspelt sound says so, with the names it may have meant, before any audio starts
    const spec = typeof what === 'string' ? lookup(what) : what;
    if (o.pitch != null && (!Number.isFinite(o.pitch) || o.pitch <= 0)) throw new Error('sfx: pitch must be positive');
    const key = typeof what === 'string' ? what : JSON.stringify(spec);
    const e = takesOf(key, spec);
    if (e.bufs.length) return startSfx(e, spec, o);
    // its first take is still rendering: it starts the moment it arrives (a few tens of ms); the handle works meanwhile
    const live = { h: null, stopped: false, set: null };
    e.ready.then(() => {
      if (live.stopped || Q.closed) return;
      live.h = startSfx(e, spec, o);
      if (live.set) live.h.set(live.set);
    }).catch((err) => {
      live.stopped = true;
      if (!Q.closed) console.warn('my-game-audio: a sound failed to start:', err.message);
    });
    return {
      get duration() { return live.h?.duration ?? 0; },
      get playing() { return live.h ? live.h.playing : !live.stopped && !Q.closed; },
      stop(fade) { if (live.h) live.h.stop(fade); else live.stopped = true; },
      set(x = {}) { if (live.h) live.h.set(x); else live.set = { ...live.set, ...x }; },
    };
  };
  function startSfx(e, spec, o) {
    const c = P.context(), b = buses();
    const { buf, peak } = e.bufs[e.next++ % e.bufs.length];
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = o.loop ?? !!spec.loop;
    if (o.pitch) src.playbackRate.value = o.pitch;
    const g = c.createGain();
    const vol = unit(o.volume ?? 1);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    // On a whole sample, so attacks scheduled together also share an exact start time.
    const at = Math.ceil(nextBoundary(heard(c.currentTime), c.currentTime + 0.005, o.at ?? 'now') * c.sampleRate) / c.sampleRate;
    let dest = b[o.bus ?? 'sfx'];
    if (!src.loop) {
      // A game can award many pickups in one frame. Bound the sum of their launch peaks
      // before playback, without compressing other sounds or delaying the attack.
      if (e.batch?.at !== at || e.batch.bus !== dest) {
        const sum = c.createGain();
        sum.connect(dest);
        e.batch = { at, bus: dest, sum, peak: 0 };
      }
      const batch = e.batch;
      dest = batch.sum;
      const repeated = batch.peak > 0;
      batch.peak += peak * vol * (pan && o.pan ? 2 : 1);
      if (repeated && batch.peak > db(-1)) dest.gain.value = db(-1) / batch.peak;
    }
    src.connect(g);
    if (pan) {
      pan.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0));
      g.connect(pan);
      pan.connect(dest);
    } else g.connect(dest);
    if (o.fade) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + o.fade);
    } else g.gain.value = vol;
    src.start(at);
    let playing = true;
    track(src, () => (playing = false));
    return {
      duration: buf.duration / src.playbackRate.value,
      get playing() { return playing; },
      stop(fade = 0.05) {
        if (!playing) return;
        const t = c.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + fade);
        try { src.stop(t + fade + 0.02); } catch { /* ended */ }
      },
      set({ volume, pan: p } = {}) {
        const t = c.currentTime;
        if (volume !== undefined) g.gain.setTargetAtTime(unit(volume), t, 0.02);
        if (p !== undefined && pan) pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, p)), t, 0.02);
      },
    };
  }

  /**
   * Say a line of dialogue through the voice bus: `character` a name from VOICES or a profile. It is gibberish unless the
   * character speaks in words (the announcer, the computer) or `words: true` asks for them. The music ducks while the
   * voice speaks. Options: emotion, words, said (how names are said, { Zhan: 'ZH AA1 N' }), seed, volume, pan,
   * onSyllable(syllable, index) (called as each syllable, or word, sounds: reveal the text up to syllable.to). Resolves
   * when it starts, to { duration, syllables, done (a promise), stop() }.
   */
  P.say = async (text, character = 'villager', o = {}) => {
    const c = P.context(), b = buses();
    const m = await Q.run({ type: 'speak', text, character, opts: { emotion: o.emotion, words: o.words, said: o.said, seed: o.seed } }, null, true).promise;
    const buf = toBuffer(m.L, m.R);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = o.volume ?? 1;
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    src.connect(g);
    if (pan) {
      pan.pan.value = o.pan ?? 0;
      g.connect(pan);
      pan.connect(b.voice);
    } else g.connect(b.voice);
    const at = Math.ceil((c.currentTime + 0.02) * c.sampleRate) / c.sampleRate;
    src.start(at);
    P._speaking++;
    applyVolumes(0.12);
    let timer, ended = false, finish;
    const done = new Promise((res) => (finish = res));
    const end = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      P._speaking = Math.max(0, P._speaking - 1);
      applyVolumes(0.4);
      finish();
    };
    track(src, end);
    if (o.onSyllable) {
      // The context may be suspended while a tab is hidden. Never reveal text ahead of the voice.
      let i = 0;
      const reveal = () => {
        while (!ended && i < m.syllables.length) {
          const s = m.syllables[i], wait = at + s.t - c.currentTime;
          if (wait > 0) {
            timer = setTimeout(reveal, Math.max(8, wait * 1000));
            return;
          }
          o.onSyllable(s, i++);
        }
      };
      reveal();
    }
    return {
      duration: buf.duration, syllables: m.syllables, done,
      stop(fade = 0.05) {
        clearTimeout(timer);
        const t = c.currentTime;
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + fade);
        try { src.stop(t + fade + 0.02); } catch { /* ended */ }
      },
    };
  };

  /**
   * Import a score in a worker: MusicXML (.mxl or .musicxml), MIDI or ABC, as bytes or text: { song, text, report,
   * format } (see importScore). Play it with music(song, { loop: false }); it streams, so it starts within seconds.
   */
  P.importScore = async (bytes, opts = {}) => {
    const m = await R.run({ type: 'import', bytes, opts }).promise;
    return { song: m.song, text: m.text, report: m.report, format: m.format };
  };

  /** Stop everything and release the workers. */
  P.dispose = () => {
    if (R.closed) return;
    P.stop({ fade: 0 });
    clearInterval(P._timer);
    P._timer = null;
    P._beats.length = P._bars.length = 0;
    for (const old of P._fading) old.exit.disconnect();
    P._fading.clear();
    P._sum?.disconnect();
    for (const src of active) {
      try { src.stop(); } catch { /* already ended */ }
      src.onended();
    }
    for (const b of Object.values(P._buses ?? {})) b.disconnect();
    takes.clear();
    R.dispose();
    Q.dispose();
    if (!opts.context && P.ctx?.state !== 'closed') P.ctx?.close?.().catch(() => {});
  };
  return P;
}
