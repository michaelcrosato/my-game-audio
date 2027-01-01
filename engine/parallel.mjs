// parallel.mjs: rendering a song's parts in parallel workers. Parts are independent until they are mixed, so each
// worker renders whole parts (partJob) and the caller adds them to the mix in the song's part order, which keeps
// every sum, and so every sample, the same as a render on one thread. Any pool works: `run(job)` returns a Promise
// of partJob(job) computed somewhere (a Web Worker, a Node worker thread, or this thread for tests).
import { hash } from './dsp.mjs';
import { arrange, freeze } from './score.mjs';
import { renderTracks, createMix, mixOrder, partFrames, planSong, busOut, masterCueJob, startingIn } from './render.mjs';
import { songOf } from './orchestra.mjs';

const now = () => (globalThis.performance ? performance.now() : Date.now());
// a turn of the event loop, so a page can draw a frame between the pieces of work done on its thread
const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));
const SLICE = 1 << 17; // samples summed between turns of the event loop

// a worker keeps its last few arrangements: every part of a window shares one
const arrangements = new Map();
function arrangementOf(song, key) {
  if (arrangements.has(key)) return arrangements.get(key);
  const arr = arrange(song);
  arrangements.set(key, arr);
  if (arrangements.size > 4) arrangements.delete(arrangements.keys().next().value);
  return arr;
}

/**
 * The worker's side: one part of a song rendered ([{ L, R, pan, at }], the stretches where it sounds, or null). The job is
 * { song (frozen: no functions), key (names the song and form, for the arrangement cache), pname, N, offset, range, lead }.
 * A bus job, { bus, spec, L, R, bpm }, returns the bus's output for that input as [{ L, R }] (busOut), and a master
 * job, { master }, a cue's mastered head, loop and entry (masterCueJob): the reverbs and the master run in the pool
 * too, not on the thread that mixes.
 */
export function partJob(job) {
  if (job.master) return masterCueJob(job.master); // a cue's master, { head, loop, entry, normDb } (renderCueParallel)
  if (job.bus) {
    const w = busOut(job.bus, job.spec, job.L, job.R, job.bpm);
    return [{ L: w.L, R: w.R, pan: 0 }];
  }
  const { key, pname, N, offset = 0, range = null, lead = false } = job;
  const song = songOf(job.song);
  const arr = arrangementOf(song, key ?? JSON.stringify(song).length + ':' + hash(JSON.stringify(song)));
  return renderTracks(song, arr, pname, N, { offset, range, lead });
}
/** The buffers a part job's result can transfer to the thread that asked for it: every typed array in it, once. */
export function partTransfer(result) {
  const out = new Set();
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    if (ArrayBuffer.isView(x)) out.add(x.buffer);
    else for (const v of Array.isArray(x) ? x : Object.values(x)) walk(v);
  };
  walk(result);
  return [...out];
}

/**
 * mixParts with the parts rendered by `run`: at most `ahead` parts in flight or waiting their turn (memory stays
 * bounded), each added in order as soon as it and those before it are back. Returns { L, R, partMs }.
 */
export async function mixPartsParallel(song, arr, N, { only = null, offset = 0, range = null, lead = false, stems = null, take = N, run, ahead = 8 } = {}) {
  if (!Number.isInteger(ahead) || ahead <= 0) throw new Error('ahead must be a positive integer');
  song = songOf(song); // a preset named in place of a spec, a room in one word (orchestra.mjs)
  const names = mixOrder(song, only).filter((p) => arr.parts[p].events.some(startingIn(range, lead)));
  const text = JSON.stringify(song);
  const key = `${text.length}:${hash(text)}`;
  const mix = createMix(song, take, { only, stems });
  const partMs = {};
  const jobs = new Array(names.length);
  const start = (k) => {
    const t = now();
    const n = partFrames(song, names[k], N, take);
    jobs[k] = Promise.resolve(run({ song, key, pname: names[k], N: n, offset, range, lead })).then((tr) => ((partMs[names[k]] = Math.round(now() - t)), tr));
    // We await in mix order. A later part may fail first or be cancelled with the whole pool.
    jobs[k].catch(() => {});
  };
  let next = 0;
  for (; next < Math.min(ahead, names.length); next++) start(next);
  for (let k = 0; k < names.length; k++) {
    const tracks = await jobs[k];
    jobs[k] = null;
    // in slices of about 3 s, a turn of the event loop before each: every sample still sums its parts in order
    for (let a = 0; a < take; a += SLICE) {
      await breathe();
      mix.add(names[k], tracks, a, Math.min(take, a + SLICE));
    }
    if (next < names.length) start(next++);
  }
  // the buses, each in the pool too
  const tb = now();
  const wets = {};
  await Promise.all(mix.buses().map(([name, b]) => Promise.resolve(run({ bus: name, spec: b.spec, L: b.L, R: b.R, bpm: song.bpm })).then((tr) => (wets[name] = tr[0]))));
  for (let a = 0; a < take; a += SLICE) {
    await breathe();
    mix.finish(wets, a, Math.min(take, a + SLICE));
  }
  partMs.buses = Math.round(now() - tb);
  return { L: mix.L, R: mix.R, partMs };
}

/** renderSong with its parts rendered in parallel by `run`: the same samples, stats and review. */
export async function renderSongParallel(song, { run, ahead, stems = false } = {}) {
  song = songOf(song);
  const { arr, N, buffers, finish } = planSong(song, stems);
  return finish(await mixPartsParallel(freeze(song), arr, N, { stems: buffers, run, ahead }));
}
