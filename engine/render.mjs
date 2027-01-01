// render.mjs: song (text + data) -> stereo samples. Parts render one at a time into scratch buffers, run their
// insert effects, then mix into the master and the send buses; the master is normalized to a loudness target.
import { log10, naturalLog } from './math.mjs';
import { SR, panGains, db, mtof, pow } from './dsp.mjs';
import { build } from './instruments.mjs';
import { rings, RUN } from './piano.mjs';
import { reverb, pingpong, chorus, compress, compressGain, limitGain, duck, limit, drive, CABS, eq, formant, dynlp, lufs } from './fx.mjs';
import { arrange, critic } from './score.mjs';
import { stageTaps, stage } from './stage.mjs';
import { hallBus } from './hall.mjs';
import { songOf } from './orchestra.mjs'; // also registers the woodwind, organ, ensemble and orchestral-percussion builders

const now = () => (globalThis.performance ? performance.now() : Date.now());

function noteTime(v, bpm) {
  if (typeof v === 'number') return v;
  const [a, b] = v.split('/').map(Number);
  return ((60 / bpm) * 4 * a) / b;
}

function applyFx(list, L, R, mono, ctx, arr) {
  if (mono && list.some((f) => f[0] === 'duck' || f[0] === 'comp' || f[0] === 'chorus')) R = new Float32Array(L.length); // scratch channel
  for (const fx of list) {
    const [type, a, b, c] = fx;
    const both = (f) => {
      f(L);
      if (!mono) f(R);
    };
    if (type === 'eq') both((x) => eq(x, a));
    else if (type === 'cab') both((x) => eq(x, CABS[a]));
    else if (type === 'dynlp') both((x) => dynlp(x, ctx.levelAt, a, b, c ?? 0.6));
    else if (type === 'drive') both((x) => drive(x, a));
    else if (type === 'formant') both((x) => formant(x, a, b));
    else if (type === 'chorus') chorus(L, R, a); // a mono part's one channel sways on its own, as from one speaker
    else if (type === 'comp') compress(L, R, a);
    else if (type === 'duck') duck(L, R, arr.triggers(a.source, a.token), a);
    else throw new Error(`unknown fx "${type}"`);
  }
}

// Grace notes: the piano strikes its own. Every other instrument plays them as short notes just before the note they
// belong to (55 ms each, as the piano does), joined to each other; a drum kit plays them as flams and drags, softer
// hits 30 ms apart.
const GRACE = 0.055, FLAM = 0.03;
function smallNotes(spec, ev, zero = -Infinity) {
  if (!ev.grace?.length || ev.ci !== 0 || spec.type === 'piano') return [];
  // in whole samples: 55 ms is 2425.5, and a start on a half sample rounds one way in a whole render and the
  // other in a streamed window
  const drum = ev.drum != null, n = ev.grace.length, each = Math.floor(Math.min(drum ? FLAM : GRACE, RUN / n) * SR + 0.5) / SR;
  let prev = ev.prevMidi ?? null;
  return ev.grace.map((g, i) => {
    const t = Math.max(zero, ev.t - (n - i) * each), end = Math.max(t + 0.01, ev.t - (n - i - 1) * each);
    const small = {
      ...ev, t, dur: end - t, next: end - t, midi: drum ? null : g, drum: drum ? g : null, vel: ev.vel * (drum ? 0.5 : 0.85),
      art: i > 0 && !drum ? '_' : '', grace: null, ci: 0, cn: 1, legato: i > 0 && !drum, prevMidi: prev, slurNext: false,
      tech: undefined, syl: undefined, seed: (ev.seed ^ Math.imul(i + 7, 0x85ebca6b)) >>> 0,
    };
    if (!drum) prev = g;
    return small;
  });
}
export function playEvent(inst, spec, ev, out, ctx) {
  // A note keeps to its own levels: from its first sample to its last, though it may come and go a hair before its marks, or
  // after them (`early`, in seconds), and as it rings on over the next one. Its small notes have the level it starts at
  const early = ev.early ?? 0, first = ev.t + early + 1e-6, last = Math.max(first, ev.t + early + ev.dur - 1e-3);
  const small = smallNotes(spec, ev, ctx.zero ?? 0);
  if (small.length) {
    const as = { ...ctx, levelAt: () => ctx.levelAt(first) };
    for (const g of small) inst.render(g, out, as);
  }
  inst.render(ev, out, { ...ctx, levelAt: (t) => ctx.levelAt(Math.min(t + early + 1e-6, last)) });
}

// A synchronous mix takes its parts one at a time, so one pair of long tracks serves them all and then the buses: a part's
// stretches lie in it one after another. A standalone renderPart or worker job returns buffers owned by its caller.
function arena(N) {
  const pairs = [];
  let k = 0, used = 0;
  return {
    clear() { [k, used] = [0, 0]; },
    take(n) {
      if (n > N) return { L: new Float32Array(n), R: new Float32Array(n) };
      if (used + n > N) [k, used] = [k + 1, 0];
      pairs[k] ??= [new Float32Array(N), new Float32Array(N)];
      const [L, R] = pairs[k].map((x) => x.subarray(used, used + n).fill(0));
      used += n;
      return { L, R };
    },
  };
}
const channels = (n, scratch) => scratch?.take(n) ?? { L: new Float32Array(n), R: new Float32Array(n) };

/**
 * How long a note sounds: seconds from its start until its instrument is done with it, at most. Its last sample is never
 * cut, so a buffer this long holds the note as a longer one would.
 */
export function soundFor(spec, ev, damperAt) {
  const { dur, art } = ev;
  switch (spec.type) {
    case 'tone': case 'choir': return dur + 1.25 * (spec.release ?? 0.5) + 2.2 * (spec.timing ?? 0.035) + 0.3 + 0.05 * (ev.syl ?? ev.coda ?? '').length;
    case 'va': return dur + (spec.amp?.r ?? 0.25) + 0.01;
    case 'fm': return dur + (spec.amp?.r ?? 0.35) + 0.01;
    case 'organ': return dur + 1.3 * (spec.release ?? 0.12) + 0.01;
    case 'chip': {
      const hit = spec.ch === 'noise' && spec.kit?.[ev.drum];
      return (hit ? hit.vol.length / 60 : dur) + ((hit ? hit.release : spec.release)?.length ?? 0) / 60 + 0.01;
    }
    case 'pluck': {
      const t60 = art.includes('^') ? spec.pmT ?? 0.16 : (spec.decay ?? 3) * pow((spec.ref ?? 130.8) / mtof(ev.midi), 0.45);
      return (ev.ci || 0) * (spec.strum ?? 0.007) + Math.min(1.1 * t60, spec.ring ? Infinity : dur + 4 * (spec.muteT ?? 0.08)) + 0.02;
    }
    case 'modal': {
      const rings = (art.includes('~') ? dur : 0) + Math.max(...(spec.modes ?? [[1, 1, 2]]).map((m) => m[2])) * (spec.tail ?? 1);
      return Math.min(rings, spec.damp && ev.next > dur + 0.05 ? Math.max(0.12, dur) + 1.7 * spec.damp : Infinity) + 0.05;
    }
    case 'piano': return rings(spec, ev, damperAt);
    case 'perc': case 'drums': {
      const p = spec.kit?.[ev.drum] ?? {}, swell = p.swell === 'dur' || (art.includes('~') && p.roll === 'swell') ? dur : p.swell ?? 0;
      return (art.includes('~') || swell ? dur : 0) + Math.max(p.len ?? 0, (p.d ?? p.nd ?? 0.4) * 1.1) + swell + (p.late ?? 0) + 0.05;
    }
    case 'ensemble': return soundFor(spec.inner, ev, damperAt) + (spec.timing ?? 0.016) + 0.02;
    default: return dur + 3;
  }
}
/** Seconds from a note's start until it and the small notes before it are over: a cymbal may ring on over a drum. */
export const overAfter = (spec, ev, damperAt) => Math.max(soundFor(spec, ev, damperAt), ...smallNotes(spec, ev).map((g) => g.t - ev.t + soundFor(spec, g, damperAt)));
/** Seconds of room that a note's first sound may need before it: a run of small notes, a consonant, a section's first player. */
const early = (ev) => Math.min(RUN, GRACE * (ev.grace?.length ?? 0)) + 0.1;
export const leadOf = (ev) => Math.max(1, early(ev));
/** Which notes a window renders: those that start in `range`, or with `lead`, begin to sound in it. */
export const startingIn = (range, lead = false) => (e) => !range || (e.t >= range[0] && e.t - (lead ? early(e) : 0) < range[1]);
// Most parts are silent for bars at a time. Only the stretches where one plays are rendered, sent through its effects and
// mixed: [first sample, last, its notes]. REST lets its filters and its first reflections ring out.
const REST = 0.4;
const STEADY = new Set(['eq', 'cab', 'dynlp', 'formant']); // effects that remember nothing of what came long before
function stretches(evs, spec, part, damperAt, offset, N) {
  if ((part.fx ?? []).some(([type]) => !STEADY.has(type))) return [[0, N, evs]];
  const at = evs.map((e) => [e.t - offset - leadOf(e), e.t - offset + overAfter(spec, e, damperAt) + REST]), out = [];
  for (const [a, b] of [...at].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out.map(([a, b]) => [Math.max(0, Math.floor(a * SR)), Math.min(N, Math.ceil(b * SR)), evs.filter((_, i) => at[i][0] >= a && at[i][0] <= b)]).filter(([a, b]) => b > a);
}

/**
 * One part of an arranged song, rendered: its notes through its instrument and insert effects, placed on the stage.
 * Returns its tracks ([{ L, R, pan }] of N samples each, R null for a mono part; a doubled part has two), or null when it
 * has no notes in `range`. Parts are independent, so they can render in any order or in parallel workers.
 */
export function renderPart(song, arr, pname, N, opts = {}) {
  const sides = new Map();
  for (const { L, R, pan, at } of renderTracks(song, arr, pname, N, opts) ?? []) {
    const side = sides.get(pan) ?? sides.set(pan, { L: new Float32Array(N), R: R && new Float32Array(N), pan }).get(pan);
    side.L.set(L, at);
    side.R?.set(R, at);
  }
  return sides.size ? [...sides.values()] : null;
}

/**
 * The same as mixParts wants it: a part that rests for long comes as several tracks, each from sample `at` on. They lie in
 * `scratch`, if it is given, until the next part clears it.
 */
export function renderTracks(song, arr, pname, N, { offset = 0, range = null, lead = false } = {}, scratch) {
  song = songOf(song); // a preset named in place of a spec, a room in one word (orchestra.mjs)
  const part = song.parts[pname];
  const evs = range ? arr.parts[pname].events.filter(startingIn(range, lead)) : arr.parts[pname].events;
  if (!evs.length) return null;
  const spec = song.instruments[part.inst];
  const inst = build(spec);
  const tracks = part.double
    ? [{ salt: 0x11, pan: -part.double, shift: 0 }, { salt: 0x22, pan: part.double, shift: 0.009 }]
    : [{ salt: 0, pan: part.pan ?? 0, shift: 0 }];
  const mono = !!part.mono || !!part.double;
  const placed = mono ? null : stageTaps(song, part); // its place on the stage (song.stage), stereo parts only
  scratch?.clear();
  return tracks.flatMap((tr) => stretches(evs, spec, part, arr.damperAt, offset, N).map(([a, b, notes]) => {
    const off = offset + a / SR; // this stretch's zero, in the song's time
    const arrO = off ? { ...arr, triggers: (src, tok) => arr.triggers(src, tok).map((t) => t - off) } : arr;
    const levelAt = off ? (t) => arr.parts[pname].levelAt(t + off) : arr.parts[pname].levelAt;
    const damperAt = off && arr.damperAt ? (t) => arr.damperAt(t + off) - off : arr.damperAt;
    // mono parts pan with [1, 0]: R only ever receives zeros, into a scratch buffer
    const out = channels(b - a, scratch);
    const { L, R } = out;
    const ctx = { pan: mono ? () => [1, 0] : panGains, levelAt, damperAt, zero: -off };
    for (const ev of notes) {
      const e = { ...ev, t: ev.t - off + tr.shift, seed: (ev.seed ^ Math.imul(tr.salt, 0x9e3779b1)) >>> 0 };
      playEvent(inst, spec, e, out, ctx);
    }
    applyFx(part.fx ?? [], L, mono ? null : R, mono, ctx, arrO);
    if (placed) stage(L, R, placed);
    return { L, R: mono ? null : R, pan: tr.pan, at: a };
  }));
}

/** Add a stereo track that starts at sample `at` onto a mix, `from` one of its samples `to` another. */
function onto({ L: mL, R: mR }, L, R, g, from, to, at) {
  for (let i = from, j = from - at; i < to; i++, j++) {
    mL[i] += L[j] * g;
    mR[i] += R[j] * g;
  }
}

/**
 * A mix being built: add each part's tracks (from renderPart) in the song's part order, then finish() runs the
 * buses. Adding in a fixed order keeps the sums, and so the samples, the same however the parts were rendered.
 */
export function createMix(song, N, { only = null, stems = null, scratch } = {}) {
  song = songOf(song);
  const mL = new Float32Array(N), mR = new Float32Array(N);
  const buses = {};
  for (const [b, spec] of Object.entries(song.buses ?? {})) buses[b] = { spec, L: new Float32Array(N), R: new Float32Array(N), used: false };
  return {
    L: mL, R: mR,
    /** Add a part's tracks to the mix and its sends; `i0`, `i1` limit it to those samples (a mix built in slices,
     *  so the page's thread can draw between them, adds every slice of a part before the next part). */
    add(pname, tracks, i0 = 0, i1 = N) {
      if (!tracks) return;
      const part = song.parts[pname];
      const g = db(part.gain ?? 0);
      const sends = Object.entries(part.sends ?? {}).map(([b, sdb]) => {
        if (!buses[b]) throw new Error(`part ${pname}: unknown bus ${b}`);
        buses[b].used = true;
        return { bus: buses[b], sg: g * db(sdb) };
      });
      const st = stems ? (stems[pname] ??= { L: new Float32Array(N), R: new Float32Array(N) }) : null;
      for (const { L, R, pan, at = 0 } of tracks) {
        const from = Math.max(i0, at), to = Math.min(i1, at + L.length);
        if (!R) {
          const [gl, gr] = panGains(pan);
          for (let i = from; i < to; i++) {
            const x = L[i - at];
            if (x === 0) continue;
            mL[i] += x * g * gl;
            mR[i] += x * g * gr;
            if (st) {
              st.L[i] += x * g * gl;
              st.R[i] += x * g * gr;
            }
            for (const { bus, sg } of sends) {
              bus.L[i] += x * sg * gl;
              bus.R[i] += x * sg * gr;
            }
          }
        } else {
          for (const [to2, k] of [[{ L: mL, R: mR }, g], ...(st ? [[st, g]] : []), ...sends.map(({ bus, sg }) => [bus, sg])]) onto(to2, L, R, k, from, to, at);
        }
      }
    },
    /** The buses finish() runs, in order: [name, { spec, L, R }] (their inputs). A layer's mix runs only those its
     *  parts send to. */
    buses() {
      return Object.entries(buses).filter(([, bus]) => !only || bus.used);
    },
    /** Run the buses and add their output to the mix. `wets` (name -> { L, R }) gives outputs computed elsewhere (in
     *  a worker, by busOut); the sums are the same either way. */
    finish(wets = null, i0 = 0, i1 = N) {
      for (const [name, bus] of this.buses()) {
        const w = wets?.[name] ?? busOut(name, bus.spec, bus.L, bus.R, song.bpm, scratch);
        for (let i = i0; i < i1; i++) {
          mL[i] += w.L[i];
          mR[i] += w.R[i];
        }
      }
      return { L: mL, R: mR };
    },
  };
}

/** A bus's output (its wet signal alone) for its input: a reverb or a ping-pong delay. */
export function busOut(name, spec, L, R, bpm, scratch) {
  scratch?.clear();
  const out = channels(L.length, scratch);
  if (spec.type === 'hall') hallBus(L, R, out.L, out.R, spec);
  else if (spec.type === 'reverb') reverb(L, R, out.L, out.R, spec);
  else if (spec.type === 'delay') pingpong(L, R, out.L, out.R, { ...spec, time: noteTime(spec.time, bpm) });
  else throw new Error(`bus ${name}: unknown type ${spec.type}`);
  return out;
}

/** The parts a mix renders, in the order it adds them. */
export const mixOrder = (song, only = null) => Object.keys(song.parts).filter((p) => !only || only.includes(p));

// A preview, head or entry only consumes a prefix. Each piano strike has
// its own seed, so its discarded decay can stop there. Other instruments
// can share a random stream across players and need the full note span.
export function partFrames(song, pname, span, take) {
  return take < span && song.instruments[song.parts[pname].inst].type === 'piano' ? take : span;
}

/**
 * Render parts of an arranged song into a pre-master stereo mix of N samples: each part through its insert effects,
 * gain and pan, plus its sends through the song's buses. `only` limits it to some parts (a layer's), `offset` moves
 * every event (and the curves notes read) earlier by that many seconds (negative: later, to leave a pre-roll).
 * `stems` collects each part's dry contribution. `range: [t0, t1]` renders only the notes that start in it (each
 * with its whole tail), which is how a window of one long arrangement renders with every note's neighbours known; with
 * `lead`, also a later note whose run of small notes begins in it.
 * `take` mixes only the first samples requested, including on the causal send buses.
 * `tracks` (a Map from part name to renderPart's result) supplies parts rendered elsewhere, in parallel workers.
 */
export function mixParts(song, arr, N, { only = null, offset = 0, stems = null, range = null, lead = false, tracks = null, take = N, log = () => {} } = {}) {
  song = songOf(song);
  const scratch = arena(Math.max(N, take));
  const mix = createMix(song, take, { only, stems, scratch });
  const partMs = {};
  for (const pname of mixOrder(song, only)) {
    const tp = now();
    const n = partFrames(song, pname, N, take);
    const tr = tracks?.has(pname) ? tracks.get(pname) : renderTracks(song, arr, pname, n, { offset, range, lead }, scratch);
    mix.add(pname, tr);
    if (!tr) continue;
    partMs[pname] = Math.round(now() - tp);
    log(`  ${pname.padEnd(12)} ${partMs[pname]} ms`);
  }
  const tb = now();
  mix.finish();
  partMs.buses = Math.round(now() - tb);
  return { L: mix.L, R: mix.R, partMs };
}

/** The master chain, in place: EQ, glue compression, loudness normalization and the true-peak limiter. Returns the gain (dB). */
export function master(mL, mR, song) {
  const N = mL.length;
  const M = song.master ?? {};
  if (M.eq) {
    eq(mL, M.eq);
    eq(mR, M.eq);
  }
  if (M.comp) compress(mL, mR, M.comp);
  const target = M.lufs ?? -16;
  let normDb = 0; // the total loudness gain, kept so a streamed render can apply the same gain up front
  for (let pass = 0; pass < (M.lufs === false ? 0 : 2); pass++) { // lufs: false keeps the raw level (calibration)
    const cur = lufs(mL, mR);
    normDb += target - cur;
    const g = db(target - cur);
    for (let i = 0; i < N; i++) {
      mL[i] *= g;
      mR[i] *= g;
    }
    limit(mL, mR, { ceiling: M.ceiling ?? -2 }); // twice: the limiter costs a little loudness
  }
  return normDb;
}

// One value that is no number, in an effect or a gain, makes every sample after it none, and a page's whole sound with it
export function audible(L, R) {
  let sum = 0;
  for (let i = 0; i < L.length; i++) sum += L[i] + R[i];
  if (!Number.isFinite(sum)) throw new Error('non-finite audio in the mix: check the numbers of its instruments, parts, effects and buses');
}

/** A render with the critic's notes on its score, `review`: written when they are first read, as a game never does. */
export const reviewed = (result, song, arr) => Object.defineProperty(result, 'review', { enumerable: true, configurable: true, get() {
  const value = critic(song, arr);
  Object.defineProperty(result, 'review', { value, enumerable: true });
  return value;
} });

// Both render paths use one arrangement, master and measurement. Only the mix runs differently.
export function planSong(song, stems) {
  const t0 = now();
  const arr = arrange(song);
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  const N = Math.ceil((arr.duration + (song.tail ?? 3)) * SR);
  const buffers = stems ? {} : null;
  function finish({ L, R, partMs }) {
    const normDb = master(L, R, song);
    let peak = 0;
    for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    if (!Number.isFinite(peak)) throw new Error('non-finite audio in the mix');
    const stats = {
      seconds: +(N / SR).toFixed(2), lufs: +lufs(L, R).toFixed(2), peakDb: +(20 * log10(peak)).toFixed(2),
      renderMs: Math.round(now() - t0), partMs, normDb: +normDb.toFixed(3),
    };
    return reviewed({ L, R, sr: SR, stats, arr, stems: buffers ?? {} }, song, arr);
  }
  return { arr, N, buffers, finish };
}

export function renderSong(song, { log = () => {}, stems = false } = {}) {
  song = songOf(song);
  const { arr, N, buffers, finish } = planSong(song, stems);
  return finish(mixParts(song, arr, N, { stems: buffers, log }));
}

// ---------------------------------------------------------------------------------------------------------------
// Streaming render: playback can start after the first window instead of after the whole piece. Each window renders
// the notes that start in it, with their full tails, through the part effects, the send buses and the master EQ,
// and the windows overlap-add into the mix. That is exact for linear effects (EQ, formants, the dynamic lowpass,
// delay; the reverb's slow modulation restarts per window). The master compressor, gain and limiter then run, in
// order, on audio no later window can touch, which goes to onChunk. Loudness cannot be measured before the end, so
// the gain comes in as normDb (stats.normDb of an offline render, or a function that reads it from the first window, as
// loop.mjs's guessNorm gives); without it the mix plays at its raw level.
// Songs whose parts use compressors, ducking, drive or chorus stream approximately: see streamable().
// A mix with some layers down (`fuller`: how much louder the whole would be at a time, as a factor) is pressed as the whole
// would be, like the stems of the exact loop, which share the whole mix's curves.
// ---------------------------------------------------------------------------------------------------------------
const NONLINEAR = new Set(['comp', 'duck', 'drive', 'chorus']);
export const streamable = (song) => Object.values(songOf(song).parts).every((p) => !(p.fx ?? []).some((f) => NONLINEAR.has(f[0])));

/** Seconds a note of this instrument may sound after its written end: its lowest, the last of a big chord, its longest drum. */
export function ringOf(spec) {
  if (spec.type === 'piano') return (spec.maxLen ?? 24) + 1;
  const ev = { t: 0, dur: 0, midi: 21, art: '', ci: 8, cn: 9, next: 0 };
  return Math.max(...(spec.kit ? Object.keys(spec.kit) : [null]).map((drum) => soundFor(spec, { ...ev, drum })));
}
/** Seconds of room a window of an arrangement needs before it: a second, or as long as its longest run of small notes (in whole samples). */
export const preRoll = (arr) => Math.ceil(Object.values(arr.parts).reduce((a, { events }) => events.reduce((x, e) => Math.max(x, leadOf(e)), a), 1) * SR) / SR;
/** Seconds a bus keeps sounding after its input stops (reverb decay, delay repeats), plus a margin. */
export const busTail = (s, bpm) => (s.type === 'hall' ? (s.rt60 ?? 2.2) * Math.max(1.1, s.bass ?? 1.12) * 1.12 + 0.1 : s.type === 'reverb' ? (s.rt60 ?? 2.2) * 1.6 + (s.predelay ?? 0.02) : (naturalLog(1e-4) / naturalLog(s.feedback ?? 0.38)) * noteTime(s.time ?? 0.375, bpm)) + 0.3;

export function renderStream(song, { onChunk, ...opts } = {}) {
  const steps = streamChunks(song, opts);
  let r = steps.next();
  for (; !r.done; r = steps.next()) onChunk(r.value);
  return r.value;
}
/** renderStream a chunk at a time, for whoever plays them to ask for the next when it is wanted. */
export function* streamChunks(song, { first = 3, window = 8, normDb = 0, fuller = null, log = () => {} } = {}) {
  if (![first, window].every((s) => Number.isFinite(s) && s * SR >= 1)) throw new Error('stream: first and window must span at least one sample');
  song = songOf(song);
  const t0 = now();
  const arr = arrange(song);
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  const PRE = preRoll(arr); // seconds of room before a window: grace notes, rolls and humanized notes start early
  const N = Math.ceil((arr.duration + (song.tail ?? 3)) * SR);
  const M = song.master ?? {};
  const buses = Object.entries(song.buses ?? {}).map(([name, spec]) => ({ name, spec, tail: Math.round(busTail(spec, song.bpm) * SR) }));
  const parts = [];
  for (const [pname, part] of Object.entries(song.parts)) {
    if (!arr.parts[pname].events.length) continue;
    const spec = song.instruments[part.inst], placed = part.mono || part.double ? null : stageTaps(song, part);
    const evs = [...arr.parts[pname].events].sort((a, b) => a.t - b.t), over = evs.map((e) => overAfter(spec, e, arr.damperAt)); // how long each sounds
    parts.push({ pname, part, spec, inst: build(spec), evs, over, next: 0, levelAt: arr.parts[pname].levelAt, placed });
  }
  const span = Math.ceil((PRE + Math.max(first, window) + parts.reduce((a, p) => p.over.reduce((x, y) => Math.max(x, y), a), 1) + 0.5) * SR);
  const len = span + Math.max(0, ...buses.map((b) => b.tail));
  const wL = new Float32Array(len), wR = new Float32Array(len), sL = new Float32Array(len), sR = new Float32Array(len), zR = new Float32Array(len);
  for (const b of buses) {
    b.L = new Float32Array(len);
    b.R = new Float32Array(len);
  }
  let gain = M.lufs === false ? 0 : typeof normDb === 'number' ? normDb : null; // (dB)
  const CTX = Math.round(1.5 * SR), LOOK = Math.round(0.02 * SR);
  // The next window starts LOOK frames beyond the last chunk and can
  // contribute at most len frames, including held notes and bus tails.
  // Retain the compressor's raw history too, independent of song duration.
  const capacity = Math.min(N, CTX + LOOK + len);
  const mL = new Float32Array(capacity), mR = new Float32Array(capacity);
  let done = 0;
  const factors = (from, n) => fuller && Float64Array.from({ length: n }, (_, i) => fuller((from + i) / SR));
  // the mix times a curve, and the whole mix it stands for
  const times = (list, curve, shift = 0) => {
    const last = curve.length - 1;
    for (const x of list) for (let i = 0; i < x.length; i++) x[i] *= curve[Math.min(last, i + shift)];
  };
  const finish = (upTo) => {
    upTo = Math.min(N, upTo);
    if (upTo <= done) return null;
    // the compressor and limiter see 1.5 s of audio already sent, so their state carries over between chunks
    const c0 = Math.max(0, done - CTX), c1 = Math.min(N, upTo + LOOK);
    const read = (mix) => {
      if (capacity === N) return mix.slice(c0, c1);
      const start = c0 % capacity, count = c1 - c0;
      const out = new Float32Array(count);
      const first = Math.min(count, capacity - start);
      out.set(mix.subarray(start, start + first));
      // A final, unusually long song tail can extend past all live audio.
      if (count > first) out.set(mix.subarray(0, Math.min(start, count - first)), first);
      // Clear only frames that are too old to affect the next chunk.
      const drop = Math.max(0, upTo - CTX) - c0;
      mix.fill(0, start, start + drop);
      if (start + drop > capacity) mix.fill(0, 0, start + drop - capacity);
      return out;
    };
    if (gain == null) { // as loud as the first window says: a later one adds no more to it than a grace note
      const heard = [mL, mR].map((mix) => mix.slice(0, Math.min(N, Math.round(w0 * SR)))), whole = factors(0, heard[0].length);
      if (M.comp && whole) times(heard, compressGain(...heard.map((x) => x.map((v, i) => v * whole[i])), M.comp));
      else if (M.comp) compress(...heard, M.comp);
      gain = normDb({ L: heard[0], R: heard[1] });
    }
    const L = read(mL), R = read(mR), G = db(gain), whole = factors(c0, L.length), all = whole ? [L, R, L.map((x, i) => x * whole[i]), R.map((x, i) => x * whole[i])] : [L, R];
    if (M.comp && whole) times(all, compressGain(all[2], all[3], M.comp));
    else if (M.comp) compress(L, R, M.comp);
    for (const x of all) for (let i = 0; i < x.length; i++) x[i] *= G;
    // like the whole-piece render: two limiter passes, none for lufs: false (LOOK has room for what they look ahead)
    for (let pass = 0; pass < (M.lufs === false ? 0 : 2); pass++) {
      if (!whole) limit(L, R, { ceiling: M.ceiling ?? -2 });
      else {
        const { gain: g, delay } = limitGain(all[2], all[3], { ceiling: M.ceiling ?? -2 });
        times(all, g, delay);
      }
    }
    const chunk = { L: L.slice(done - c0, upTo - c0), R: R.slice(done - c0, upTo - c0), start: done, total: N, sr: SR, normDb: gain };
    audible(chunk.L, chunk.R);
    done = upTo;
    return chunk;
  };
  let w0 = 0, k = 0;
  while (w0 < arr.duration + 1e-9 || parts.some((p) => p.next < p.evs.length)) {
    // the windows grow from the first to the full size, so that the second is ready before the first has played
    const w1 = w0 + (k === 0 ? first : Math.min(window, first + k - 1));
    const off = Math.round((w0 - PRE) * SR) / SR;
    let mixEnd = 0;
    for (const b of buses) b.end = 0;
    for (const p of parts) {
      const a = p.next;
      while (p.next < p.evs.length && p.evs[p.next].t < w1) p.next++;
      if (p.next === a) continue;
      const part = p.part;
      const mono = !!part.mono || !!part.double;
      const tracks = part.double
        ? [{ salt: 0x11, pan: -part.double, shift: 0 }, { salt: 0x22, pan: part.double, shift: 0.009 }]
        : [{ salt: 0, pan: part.pan ?? 0, shift: 0 }];
      const ctx = {
        pan: mono ? () => [1, 0] : panGains,
        levelAt: (t) => p.levelAt(t + off),
        damperAt: arr.damperAt ? (t) => arr.damperAt(t + off) - off : undefined,
        zero: -off,
      };
      const arrS = { ...arr, triggers: (src, tok) => arr.triggers(src, tok).map((t) => t - off) };
      let bound = 0;
      for (let i = a; i < p.next; i++) bound = Math.max(bound, p.evs[i].t - off + p.over[i]);
      bound = Math.min(span, Math.ceil((bound + 0.05) * SR));
      const clearTo = Math.min(len, bound + Math.round(0.35 * SR)); // effects may read up to 0.3 s past the sound
      for (const tr of tracks) {
        sL.fill(0, 0, clearTo);
        if (!mono) sR.fill(0, 0, clearTo);
        const R = mono ? zR : sR;
        const out = { L: sL, R };
        for (let i = a; i < p.next; i++) {
          const ev = p.evs[i];
          playEvent(p.inst, p.spec, { ...ev, t: ev.t - off + tr.shift, seed: (ev.seed ^ Math.imul(tr.salt, 0x9e3779b1)) >>> 0 }, out, ctx);
        }
        // where this part's sound really ends in the window, plus room for its effects to ring
        let end = bound;
        while (end > 0 && sL[end - 1] === 0 && (mono || sR[end - 1] === 0)) end--;
        if (end === 0) continue;
        end = Math.min(len, end + Math.round(0.3 * SR));
        applyFx(part.fx ?? [], sL.subarray(0, end), mono ? null : sR.subarray(0, end), mono, ctx, arrS);
        if (p.placed) stage(sL.subarray(0, end), sR.subarray(0, end), p.placed); // linear: exact window by window
        const g = db(part.gain ?? 0);
        const sends = Object.entries(part.sends ?? {}).map(([bn, sdb]) => {
          const bus = buses.find((x) => x.name === bn);
          if (!bus) throw new Error(`part ${p.pname}: unknown bus ${bn}`);
          bus.L.fill(0, bus.end, end);
          bus.R.fill(0, bus.end, end);
          bus.end = Math.max(bus.end, end);
          return { bus, sg: g * db(sdb) };
        });
        if (end > mixEnd) {
          wL.fill(0, mixEnd, end);
          wR.fill(0, mixEnd, end);
          mixEnd = end;
        }
        const [gl, gr] = mono ? panGains(tr.pan) : [1, 1];
        for (let i = 0; i < end; i++) {
          const xl = sL[i], xr = mono ? xl : sR[i];
          if (xl === 0 && xr === 0) continue;
          wL[i] += xl * g * gl;
          wR[i] += xr * g * gr;
          for (const { bus, sg } of sends) {
            bus.L[i] += xl * sg * gl;
            bus.R[i] += xr * sg * gr;
          }
        }
      }
    }
    for (const bus of buses) {
      if (!bus.end) continue;
      const e = Math.min(len, bus.end + bus.tail);
      bus.L.fill(0, bus.end, e);
      bus.R.fill(0, bus.end, e);
      if (e > mixEnd) {
        wL.fill(0, mixEnd, e);
        wR.fill(0, mixEnd, e);
        mixEnd = e;
      }
      const [iL, iR, oL, oR] = [bus.L, bus.R, wL, wR].map((x) => x.subarray(0, e));
      if (bus.spec.type === 'hall') hallBus(iL, iR, oL, oR, bus.spec);
      else if (bus.spec.type === 'reverb') reverb(iL, iR, oL, oR, bus.spec);
      else pingpong(iL, iR, oL, oR, { ...bus.spec, time: noteTime(bus.spec.time, song.bpm) });
    }
    if (mixEnd) {
      if (M.eq) {
        eq(wL.subarray(0, mixEnd), M.eq);
        eq(wR.subarray(0, mixEnd), M.eq);
      }
      const i0 = Math.round(off * SR), start = Math.max(0, -i0);
      let j = (i0 + start) % capacity;
      for (let i = start; i < mixEnd && i0 + i < N; i++) {
        mL[j] += wL[i];
        mR[j] += wR[i];
        if (++j === capacity) j = 0;
      }
    }
    log(`  window ${k + 1}: ${w0.toFixed(1)}-${w1.toFixed(1)} s, ${Math.round(now() - t0)} ms`);
    w0 = w1;
    k++;
    const chunk = finish(Math.round((w0 - PRE) * SR) - LOOK); // no later window reaches back past its own pre-roll
    if (chunk) yield chunk;
  }
  const last = finish(N);
  if (last) yield last;
  return { seconds: +(N / SR).toFixed(2), renderMs: Math.round(now() - t0), windows: k };
}

/** 16-bit PCM stereo WAV. */
export function wav(L, R, sr = SR) {
  const n = L.length;
  const buf = new ArrayBuffer(44 + n * 4);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), true);
    v.setInt16(46 + i * 4, Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), true);
  }
  return new Uint8Array(buf);
}

// ---------------------------------------------------------------------------------------------------------------
// A cue's master (engine/loop.mjs)
// ---------------------------------------------------------------------------------------------------------------
/** The sum of some stems ({ name: { L, R } }), n samples from `from`. */
export function sumStems(stems, n, from = 0) {
  const L = new Float32Array(n), R = new Float32Array(n);
  for (const s of Object.values(stems)) {
    for (let i = 0; i < n; i++) {
      L[i] += s.L[from + i];
      R[i] += s.R[from + i];
    }
  }
  return { L, R };
}

// The master chain over [head, loop from Tw on, loop x k]: the last copy of the loop has at least 2 s of the loop
// before it, so the compressor's and limiter's state there is the loop's own. Loudness is measured on that copy.
// `fixedDb` uses a known loudness gain (an entry shares its head's) instead of measuring.
function masterCue(head, loop, Tw, M, fixedDb = null) {
  const names = Object.keys(loop);
  const H = head[names[0]].L.length, Lb = loop[names[0]].L.length;
  const k = 1 + Math.max(0, Math.ceil((2 * SR - (Lb - Tw)) / Lb));
  // after the last pass, the start of the next: the limiter looks ahead, and at a loop's end what follows is its start
  const X = Math.min(Lb, Math.round(0.05 * SR));
  const NT = H + (Lb - Tw) + k * Lb + X;
  const T = {};
  for (const n of names) {
    const L = new Float32Array(NT), R = new Float32Array(NT);
    L.set(head[n].L);
    R.set(head[n].R);
    let o = H;
    L.set(loop[n].L.subarray(Tw), o);
    R.set(loop[n].R.subarray(Tw), o);
    o += Lb - Tw;
    for (let c = 0; c < k; c++, o += Lb) {
      L.set(loop[n].L, o);
      R.set(loop[n].R, o);
    }
    L.set(loop[n].L.subarray(0, X), o);
    R.set(loop[n].R.subarray(0, X), o);
    if (M.eq) {
      eq(L, M.eq);
      eq(R, M.eq);
    }
    T[n] = { L, R };
  }
  const apply = (g, shift = 0) => {
    for (const n of names) {
      const { L, R } = T[n];
      if (typeof g === 'number') {
        for (let i = 0; i < NT; i++) {
          L[i] *= g;
          R[i] *= g;
        }
        continue;
      }
      const whole = NT - shift, last = g[NT - 1];
      for (let i = 0; i < whole; i++) {
        const x = g[i + shift];
        L[i] *= x;
        R[i] *= x;
      }
      for (let i = whole; i < NT; i++) {
        L[i] *= last;
        R[i] *= last;
      }
    }
  };
  if (M.comp) {
    const m = sumStems(T, NT);
    apply(compressGain(m.L, m.R, M.comp));
  }
  let normDb = 0;
  const passes = M.lufs === false ? 0 : 2;
  for (let pass = 0; pass < passes; pass++) {
    const g = fixedDb != null ? (pass === 0 ? fixedDb : 0) : (M.lufs ?? -16) - (() => {
      const last = sumStems(T, Lb, NT - X - Lb);
      return lufs(last.L, last.R);
    })();
    normDb += g;
    apply(db(g));
    // the limiter's lookahead is taken out (the gain for sample i is read W samples on), so bars stay on the grid
    const m = sumStems(T, NT);
    const { gain, delay } = limitGain(m.L, m.R, { ceiling: M.ceiling ?? -2 });
    apply(gain, delay);
  }
  const stems = {}, loopOut = {};
  for (const n of names) {
    stems[n] = { L: T[n].L.slice(0, H), R: T[n].R.slice(0, H) };
    loopOut[n] = { L: T[n].L.slice(NT - X - Lb, NT - X), R: T[n].R.slice(NT - X - Lb, NT - X) };
  }
  return { stems, loop: loopOut, normDb };
}

/**
 * A cue's mastering as one job: the head and the loop (masterCue), then the entry with the same gain. Returns
 * { head, loop, entry, normDb }. renderCue runs it in place; renderCueParallel sends it to the pool (partJob).
 */
export function masterCueJob({ head, loop, entry = null, Tw, M }) {
  const a = masterCue(head, loop, Tw, M);
  return { head: a.stems, loop: a.loop, normDb: a.normDb, entry: entry ? masterCue(entry, loop, Tw, M, a.normDb).stems : null };
}
