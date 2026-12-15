// A pool of Node worker threads that render song parts (engine/parallel.mjs's partJob), for tools and tests:
//   const pool = createPool(4);
//   const r = await renderSongParallel(song, { run: pool.run });
//   pool.close();
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { partJob, partTransfer } from '../engine/parallel.mjs';

if (!isMainThread) {
  parentPort.on('message', ({ id, job }) => {
    try {
      const tracks = partJob(job);
      parentPort.postMessage({ id, tracks }, partTransfer(tracks));
    } catch (e) {
      parentPort.postMessage({ id, error: String(e?.stack ?? e) });
    }
  });
}

/** A pool of `size` worker threads (default: one per core); run(job) renders one part. */
export function createPool(size = availableParallelism()) {
  if (!Number.isSafeInteger(size) || size < 1) throw new Error('workers must be a positive integer');
  // An agent checking one melody does not need one copy of the engine per CPU.
  // Each worker owns at most one request. A lost worker must settle that request.
  const workers = new Map(), queue = [];
  let nextId = 0, closed = false;
  function addWorker() {
    const w = new Worker(new URL(import.meta.url));
    workers.set(w, null);
    w.on('message', ({ id, tracks, error }) => {
      const p = workers.get(w);
      if (p?.id !== id) return;
      workers.set(w, null);
      if (error) p.reject(new Error(error));
      else p.resolve(tracks);
      pump();
    });
    const lost = (err) => {
      const p = workers.get(w);
      if (!workers.delete(w)) return;
      p?.reject(err);
      pump();
    };
    w.on('error', lost);
    w.on('exit', (code) => lost(new Error(`render worker exited (${code})`)));
    return w;
  }
  function pump() {
    while (queue.length && !closed) {
      let w;
      for (const [worker, task] of workers) if (!task) { w = worker; break; }
      if (!w && workers.size >= size) return;
      const p = queue.shift();
      try {
        w ??= addWorker();
        w.postMessage({ id: p.id, job: p.job });
        workers.set(w, p);
      } catch (err) {
        p.reject(err);
      }
    }
  }
  return {
    size,
    run: (job) => new Promise((resolve, reject) => {
      if (closed) return reject(new Error('render pool closed'));
      queue.push({ id: ++nextId, job, resolve, reject });
      pump();
    }),
    close() {
      closed = true;
      for (const p of [...queue, ...workers.values()]) p?.reject(new Error('render pool closed'));
      const done = Promise.all([...workers.keys()].map((w) => w.terminate()));
      queue.length = 0;
      workers.clear();
      return done;
    },
  };
}
