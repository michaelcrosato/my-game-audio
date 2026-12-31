// loop.mjs: songs as game music. A cue is an optional intro and a loop body; it renders to a head (the intro and the
// first seconds of the body) and a loop that repeats with no gap and no click, each as one stem per layer.
//
// Why the loop is seamless by construction: the body renders once on its own, with a second of pre-roll before it and
// its whole tail after it (notes ringing, reverb decaying). Everything up to the master is a sum of parts and buses,
// so the steady sound of the body repeating forever is that render folded onto one period: the tail adds into the
// start, the pre-roll (grace notes before the downbeat) into the end. The folded signal is continuous across the
// seam because the render it came from is continuous. The head plays the intro with the body's first pass, unfolded,
// for as long as the tail lasts, and then the loop takes over at that same point of the body.
//
// The master chain (EQ, compressor, loudness, limiter) is not a sum, so it runs once over the head followed by
// copies of the loop, and the loop is cut from the last copy, where the compressor and limiter have settled. Their
// gain curves come from the whole mix and apply to every stem, so the stems always add up to the mix.
import { log10 } from './math.mjs';
import { SR, db, hash } from './dsp.mjs';
import { arrange, critic, freeze } from './score.mjs';
import { mixParts, ringOf, busTail, masterCueJob, sumStems } from './render.mjs';
import { mixPartsParallel } from './parallel.mjs';
import { eq, compress, limitGain, lufs } from './fx.mjs';
import { VERSION } from './version.mjs';
import { songOf } from './orchestra.mjs';

const PRE = 1; // seconds of pre-roll before the body: grace notes and humanized notes may start before the downbeat
const now = () => (globalThis.performance ? performance.now() : Date.now());

/**
 * The cues of a song: name -> { intro: [section names], body: [section names] }. A song names them in `loops`
 * (`{ main: { intro: ['intro'], body: ['A', 'B'] }, tense: { body: ['C'] } }`), or gives one with `intro` and `loop`;
 * a song with neither loops its whole form. A cue of `loops` may have a loudness of its own (`lufs`), beside the
 * master's: the quiet and the full statement of one tune are not equally loud.
 */
export function cuesOf(song) {
  if (song.loops) return Object.fromEntries(Object.entries(song.loops).map(([k, v]) => [k, { intro: v.intro ?? [], body: v.body, ...(v.lufs != null ? { lufs: v.lufs } : {}) }]));
  if (song.loop) return { main: { intro: song.intro ?? [], body: song.loop } };
  return { main: { intro: [], body: song.form } };
}

/**
 * The layers of a song: name -> [part names]. A song groups parts in `layers` (`{ drums: ['kick', 'hats'] }`);
 * parts in no layer form the layer `base`. A song without layers has one, `base`, with every part.
 */
export function layersOf(song) {
  const out = {};
  const taken = new Set();
  for (const [name, parts] of Object.entries(song.layers ?? {})) {
    for (const p of parts) {
      if (!Object.hasOwn(song.parts, p)) throw new Error(`layer ${name}: unknown part "${p}"`);
      if (taken.has(p)) throw new Error(`layer ${name}: part "${p}" already assigned to a layer`);
      taken.add(p);
    }
    out[name] = [...parts];
  }
  const rest = Object.keys(song.parts).filter((p) => !taken.has(p));
  if (rest.length) out.base = [...(out.base ?? []), ...rest];
  return out;
}

/** Seconds of sound after the last note of a song: the longest ring of its instruments or tail of its buses. */
export function tailOf(song) {
  song = songOf(song); // a preset named in place of a spec, a room in one word (orchestra.mjs)
  let t = song.tail ?? 3;
  for (const p of Object.values(song.parts)) if (song.instruments[p.inst]) t = Math.max(t, ringOf(song.instruments[p.inst]));
  for (const b of Object.values(song.buses ?? {})) t = Math.max(t, busTail(b, song.bpm));
  return t;
}

/** A song's master for one of its cues, which may be meant to be quieter or louder than the others. */
export const masterFor = (song, def) => ({ ...(song.master ?? {}), ...(def.lufs != null && song.master?.lufs !== false ? { lufs: def.lufs } : {}) });

/** Bars of an arrangement as { t, dur, beats } (seconds from its start; beats per bar). */
function barsOf(arr) {
  const out = [];
  for (const s of arr.starts) {
    const n = (arr.starts.find((x) => x.bar0 > s.bar0)?.bar0 ?? arr.timeline.length) - s.bar0;
    for (let b = 0; b < n; b++) {
      const bar = arr.timeline[s.bar0 + b];
      const bInfo = { t: bar.t0, dur: bar.t1 - bar.t0, beats: s.beats, sec: s.name };
      // A fermata only stretches the written hold. Other beats in this bar keep their own length.
      if (bar.holds) bInfo.offsets = Array.from({ length: Math.ceil(s.beats) }, (_, k) => {
        const step = k * bar.spb / s.beats;
        return bar.stepDur * bar.holds.reduce((x, h) => x + Math.max(0, Math.min(h.n, step - h.s)) * (h.f - 1), step);
      });
      out.push(bInfo);
    }
  }
  return out;
}

export { freeze };

/** A key for rendered audio: changes with the song's content, the cue and the engine version. */
export function cueKey(song, cue = 'main') {
  const text = JSON.stringify(freeze(song));
  const a = hash(text), b = hash(text + '\u0001' + text.length);
  return `${VERSION}:${cue}:${a.toString(16).padStart(8, '0')}${b.toString(16).padStart(8, '0')}`;
}

// Samples needed to hold every note that starts in [t0, t1) with its whole sound, rendered `offset` seconds early.
// Instruments stop a note at the end of the buffer, and some draw random numbers per sample, so a note cut short
// would change how the next player of the same note sounds: windows always render long enough, then are cut.
function spanOf(song, arr, [t0, t1], offset, only) {
  let end = 0;
  for (const [p, part] of Object.entries(song.parts)) {
    if (only && !only.includes(p)) continue;
    if (!arr.parts[p].events.length) continue;
    const ring = ringOf(song.instruments[part.inst]);
    for (const e of arr.parts[p].events) if (e.t >= t0 && e.t < t1) end = Math.max(end, e.t - offset + e.dur + ring + 0.1);
  }
  return Math.ceil(end * SR);
}
// mixParts over a window, rendered long enough (see spanOf) and returned at length N (cut, or padded with silence).
// `mix` renders the window: mixParts on this thread, or the parts in parallel workers (renderCueParallel).
export function windowSpan(song, arr, N, opts) {
  return Math.max(N, spanOf(song, arr, opts.range, opts.offset ?? 0, opts.only));
}
export function windowCut(y, N) {
  return y.L.length === N ? y : { L: y.L.subarray(0, N), R: y.R.subarray(0, N), full: y };
}
function windowMix(song, arr, N, opts) {
  return windowCut(mixParts(song, arr, windowSpan(song, arr, N, opts), opts), N);
}

function checkSong(song, form) {
  const arr = arrange({ ...song, form });
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  if (!(Math.round(arr.duration * SR) > 0)) throw new Error('the cue needs at least one sample of music');
  return arr;
}

/**
 * A cue laid out as it plays: its intro (left out for an `entry` from another cue) and `times` passes of its body, as
 * a song's `form`, with the places where a pass begins (`passes`: its phrases are counted from there).
 */
export function cueForm({ intro = [], body }, { entry = false, times = 3 } = {}) {
  const before = entry ? [] : intro, form = [...before], passes = [0];
  for (let i = 0; i < times; i++) {
    passes.push(form.length);
    form.push(...body);
  }
  return { form, passes: [...new Set(passes)] };
}

/**
 * Render one cue of a song for a game. Returns
 *   { cue, sr, layers, head: { layer: { L, R } }, loop: { layer: { L, R } }, entry,
 *     intro, body, headLoopAt, introBars, bodyBars, normDb, stats }
 * The player plays `head` from its start, then `loop` from `headLoopAt` seconds in, repeating forever. `entry` is
 * the head without the intro (for coming into this cue from another at a bar line); it is `head` when there is no
 * intro. Times are in seconds: `intro` is the intro's length, `body` the loop's. `introBars` and `bodyBars` list each
 * bar's start, length and beats, for bar and beat callbacks.
 */
export function renderCue(song, { cue = 'main', log = () => {} } = {}) {
  song = songOf(song);
  const steps = cueSteps(song, { cue, log });
  let r = steps.next();
  while (!r.done) r = steps.next(r.value.master ? masterCueJob(r.value.master) : r.value.map((w) => windowMix(w.song, w.arr, w.N, w.opts)));
  return r.value;
}

/**
 * renderCue with each window's parts rendered by `run(job)` (a Promise of renderPart's tracks, from a worker that
 * calls partJob) and mixed here in order: the same samples as renderCue, in parallel.
 */
export async function renderCueParallel(song, { cue = 'main', run, log = () => {}, ahead } = {}) {
  song = songOf(song);
  const frozen = freeze(song);
  const steps = cueSteps(frozen, { cue, log });
  let r = steps.next();
  while (!r.done) {
    if (r.value.master) {
      r = steps.next(await run({ master: r.value.master }));
      continue;
    }
    // every window of the batch at once, so the pool has all their parts to work on
    const ys = await Promise.all(r.value.map(({ song: s, arr, N, opts }) => mixPartsParallel(s, arr, windowSpan(s, arr, N, opts), { ...opts, run, ahead }).then((y) => windowCut(y, N))));
    r = steps.next(ys);
  }
  return r.value;
}

// The cue's work, as a generator: it yields the windows it needs mixed ([{ song, arr, N, opts }], all independent)
// and takes back their mixes, so one body serves the single-thread renderCue and the parallel renderCueParallel.
function* cueSteps(song, { cue = 'main', log = () => {} } = {}) {
  const t0 = now();
  const def = cuesOf(song)[cue];
  if (!def) throw new Error(`no cue "${cue}" (cues: ${Object.keys(cuesOf(song)).join(', ')})`);
  if (!def.body?.length) throw new Error(`cue "${cue}" has no body`);
  const layers = layersOf(song);
  const names = Object.keys(layers);
  const tailS = tailOf(song);
  const P = Math.round(PRE * SR), Tt = Math.round(tailS * SR);

  // One arrangement of the intro and three passes of the body, so every note knows its neighbours (the note before
  // a legato one, the next onset that cuts a monophonic channel) as it would in a game that loops forever. The loop
  // is the middle pass: its notes render alone, with pre-roll and their whole tails, then fold onto one period.
  const arrI = def.intro.length ? checkSong(song, def.intro) : null;
  const arrB = checkSong(song, def.body);
  const tI = arrI ? arrI.duration : 0, tB = arrB.duration;
  const full = { ...song, ...cueForm(def) };
  const arr = checkSong(full, full.form);
  const TI = Math.round(tI * SR), Lb = Math.round(tB * SR);
  const EARLY = 0.1; // a note up to 0.1 s before a pass (humanized) still belongs to it
  const m0 = tI + tB;
  // The head: the intro and the body's first pass as they sound from the start, until the loop's tail has been added
  // in (Tw samples into the body); from there the loop plays the same music. The entry: the same without the intro,
  // for coming into this cue from another one at a bar line.
  const Tw = Math.min(Tt, Lb);
  const H = TI + Tw;
  const plain = arrI ? { ...song, ...cueForm(def, { entry: true, times: 2 }) } : null;
  const arrP = arrI ? checkSong(plain, plain.form) : null;
  // Every tail of the middle pass folds back into the loop. The head and
  // entry hand over to that loop, so their buses only need the frames heard.
  const windows = names.flatMap((name) => [
    { song: full, arr, N: P + Lb + Tt, opts: { only: layers[name], offset: m0 - PRE, range: [m0 - EARLY, m0 + tB - EARLY], log } },
    { song: full, arr, N: H, opts: { only: layers[name], range: [-1, H / SR], take: H } },
    ...(arrI ? [{ song: plain, arr: arrP, N: Tw, opts: { only: layers[name], range: [-1, Tw / SR], take: Tw } }] : []),
  ]);
  const mixes = yield windows;
  const per = arrI ? 3 : 2;
  const loop = {}, head = {};
  const entry = arrI ? {} : null;
  for (const [li, name] of names.entries()) {
    head[name] = mixes[li * per + 1];
    if (entry) entry[name] = mixes[li * per + 2];
    const w = mixes[li * per];
    const y = w.full ?? w;
    const NB = y.L.length; // the whole render is folded: every tail, however long, lands in the loop
    const L = new Float32Array(Lb), R = new Float32Array(Lb);
    for (let j = 0; j < NB; j++) {
      let k = (j - P) % Lb;
      if (k < 0) k += Lb;
      L[k] += y.L[j];
      R[k] += y.R[j];
    }
    loop[name] = { L, R };
  }

  // the master: on this thread (renderCue) or in the pool (renderCueParallel), the same samples either way
  const mastered = yield { master: { head, loop, entry, Tw, M: masterFor(song, def) } };
  const { head: headM, loop: loopM, normDb } = mastered;
  const entryM = mastered.entry ?? headM;

  // loudness and peak of the loop as heard
  const mix = sumStems(loopM, Lb);
  let peak = 0;
  for (let i = 0; i < Lb; i++) peak = Math.max(peak, Math.abs(mix.L[i]), Math.abs(mix.R[i]));
  const stats = { renderMs: Math.round(now() - t0), lufs: +lufs(mix.L, mix.R).toFixed(2), peakDb: +(20 * log10(peak + 1e-12)).toFixed(2), normDb: +normDb.toFixed(3), tail: +tailS.toFixed(2) };
  return {
    cue, sr: SR, layers: names, head: headM, loop: loopM, entry: entryM,
    intro: TI / SR, body: Lb / SR, headLoopAt: Tw / SR,
    introBars: arrI ? barsOf(arrI) : [], bodyBars: barsOf(arrB),
    normDb, stats, review: critic({ ...song, form: [...def.intro, ...def.body] }),
  };
}

/**
 * A one-shot render (a stinger, a jingle, a song that does not loop): the given sections of a song, or its form,
 * rendered whole with its tail, mastered like a song. Returns { L, R, sr, seconds, normDb }.
 */
export function renderOnce(song, form = song.form) {
  song = songOf(song);
  const s = { ...song, form };
  const arr = checkSong(song, form);
  const N = Math.ceil((arr.duration + tailOf(song)) * SR);
  const y = mixParts(s, arr, N);
  const normDb = masterOnce(y, song.master ?? {});
  return { L: y.L, R: y.R, sr: SR, seconds: N / SR, normDb };
}

function masterOnce(y, M) {
  const { L, R } = y;
  if (M.eq) {
    eq(L, M.eq);
    eq(R, M.eq);
  }
  const mul = (g, shift = 0) => {
    for (let i = 0; i < L.length; i++) {
      const x = typeof g === 'number' ? g : g[Math.min(L.length - 1, i + shift)];
      L[i] *= x;
      R[i] *= x;
    }
  };
  if (M.comp) compress(L, R, M.comp);
  let normDb = 0;
  for (let pass = 0; pass < (M.lufs === false ? 0 : 2); pass++) {
    const g = (M.lufs ?? -16) - lufs(L, R);
    normDb += g;
    mul(db(g));
    const { gain, delay } = limitGain(L, R, { ceiling: M.ceiling ?? -2 });
    mul(gain, delay);
  }
  return normDb;
}

/**
 * A quick estimate of a cue's loudness gain (dB), for streaming before the exact render exists: the notes of the
 * body's first few seconds (up to `seconds`), rendered with their effects and the master EQ and compressor, measured
 * and brought to the master's target. Usually within 2 dB of the exact gain; a player corrects it smoothly.
 */
export function estimateNorm(song, { cue = 'main', seconds = 3 } = {}) {
  song = songOf(song);
  const def = cuesOf(song)[cue];
  if (!def) throw new Error(`no cue "${cue}"`);
  const M = masterFor(song, def);
  if (M.lufs === false) return 0;
  const arr = checkSong(song, def.body);
  // A rest longer than the preview should not leave the whole streamed piece at raw gain.
  const first = Object.values(arr.parts).reduce((t, p) => Math.min(t, p.events[0]?.t ?? Infinity), Infinity);
  if (!Number.isFinite(first)) return 0;
  const offset = first >= seconds ? first - Math.min(0.1, first) : 0;
  const t1 = Math.min(arr.duration, offset + seconds);
  const N = Math.round((t1 - offset) * SR) + Math.round(0.5 * SR);
  const { L, R } = windowMix({ ...song, form: def.body }, arr, N, { range: [offset - 1, t1], offset, take: N });
  if (M.eq) {
    eq(L, M.eq);
    eq(R, M.eq);
  }
  if (M.comp) compress(L, R, M.comp);
  const cur = lufs(L, R);
  return cur <= -70 ? 0 : Math.max(-30, Math.min(30, (M.lufs ?? -16) - cur));
}

/**
 * A cue's timing without rendering it: { intro, body (seconds), introBars, bodyBars }. Cheap (it only arranges), so
 * a player knows where the bars and beats fall while the audio is still rendering.
 */
export function cueTiming(song, cue = 'main') {
  song = songOf(song);
  const def = cuesOf(song)[cue];
  if (!def) throw new Error(`no cue "${cue}" (cues: ${Object.keys(cuesOf(song)).join(', ')})`);
  const arrI = def.intro.length ? checkSong(song, def.intro) : null;
  const arrB = checkSong(song, def.body);
  return {
    intro: arrI ? Math.round(arrI.duration * SR) / SR : 0, body: Math.round(arrB.duration * SR) / SR,
    introBars: arrI ? barsOf(arrI) : [], bodyBars: barsOf(arrB),
  };
}
