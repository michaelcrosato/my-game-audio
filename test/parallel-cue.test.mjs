// A cue rendered with its parts, buses and master on worker threads (renderCueParallel) is the same, sample for
// sample, as one rendered on this thread (renderCue): the work moves off the page's thread, the music does not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderCue, renderCueParallel, freeze } from '../engine/loop.mjs';
import { createPool } from '../tools/workers.mjs';
import { loadSong } from './helpers.mjs';

test('a cue rendered on three worker threads equals the cue rendered on this one', async () => {
  const song = freeze(await loadSong('chiptune'));
  const pool = createPool(3);
  try {
    const a = renderCue(song), b = await renderCueParallel(song, { run: pool.run });
    assert.equal(b.normDb, a.normDb);
    for (const part of ['head', 'loop', 'entry']) {
      for (const [layer, s] of Object.entries(a[part])) {
        for (const ch of ['L', 'R']) assert.deepEqual(b[part][layer][ch], s[ch], `${part}.${layer}.${ch}`);
      }
    }
  } finally {
    await pool.close();
  }
});

test('a worker recovers after a failed post, and closing the pool releases active and waiting callers', async () => {
  const pool = createPool(1);
  try {
    await assert.rejects(pool.run({ bad: () => {} }), /clon/i);
    const bus = { bus: 'echo', spec: { type: 'delay', time: 0.3 }, L: new Float32Array(10), R: new Float32Array(10), bpm: 90 };
    const r = await pool.run(bus);
    assert.equal(r[0].L.length, 10);
    const done = Promise.allSettled([pool.run(bus), pool.run(bus)]);
    await pool.close();
    assert.deepEqual((await done).map((x) => x.status), ['rejected', 'rejected']);
    await assert.rejects(pool.run(bus), /closed/);
  } finally { await pool.close(); }
});
