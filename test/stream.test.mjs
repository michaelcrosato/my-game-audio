// Playing while rendering: for every song that streams, the streamed render of its excerpt matches the whole render
// (dry: difference energy below -40 dB; with reverb and delay: integrated loudness within 0.2 LU).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSong, renderStream, streamable } from '../engine/render.mjs';
import { lufs } from '../engine/fx.mjs';
import { SR } from '../engine/dsp.mjs';
import { songNames, loadSong, excerpt, dry, diffDb } from './helpers.mjs';

function streamed(song, normDb, N, opts = {}) {
  const L = new Float32Array(N), R = new Float32Array(N);
  let last = 0, chunks = 0;
  renderStream(song, {
    ...opts, normDb,
    onChunk: (c) => {
      assert.equal(c.start, last, 'chunks arrive in order with no gaps');
      L.set(c.L, c.start);
      R.set(c.R, c.start);
      last = c.start + c.L.length;
      chunks++;
    },
  });
  assert.equal(last, N, 'the stream covers the whole render');
  return { L, R, chunks };
}

test('a stream wraps across rests and pads a final tail longer than its mix buffer', () => {
  const song = {
    bpm: 154, meter: [4, 4], grid: 4, seed: 17, tail: 19.5,
    form: ['a', 'rest', 'rest', 'rest', 'rest', 'rest', 'rest', 'a', 'a', 'rest', 'a'],
    instruments: { v: { type: 'tone', spectrum: 'violin', kind: 'bow', drift: 2.2 } },
    parts: { v: { inst: 'v' } },
    sections: { a: { bars: 1, parts: { v: '| .:2 E4:2 |' } }, rest: { bars: 1, parts: { v: '| .:4 |' } } },
    master: { comp: { threshold: -22 } },
  };
  // non-integer window boundaries and a first window shorter than the pre-roll, against one window over the whole piece
  const s = streamed(song, 0.43, 1615950, { first: 0.13, window: 0.72 });
  assert.equal(s.chunks, 24);
  const whole = streamed(song, 0.43, 1615950, { first: 40, window: 40 });
  assert.ok(diffDb(whole.L, whole.R, s.L, s.R) < -55, `${diffDb(whole.L, whole.R, s.L, s.R).toFixed(1)} dB`);
  assert.ok(s.L.subarray(-SR).every((x) => x === 0), 'the tail ends in silence');
});

for (const name of songNames()) {
  test(`${name}: streamed against whole`, async (t) => {
    const song = await loadSong(name);
    if (!streamable(song)) {
      const nl = Object.values(song.parts).flatMap((p) => (p.fx ?? []).map((f) => f[0])).filter((f) => ['comp', 'duck', 'drive', 'chorus'].includes(f));
      assert.ok(nl.length > 0, 'a song that does not stream uses a nonlinear part effect');
      t.skip(`does not stream (${[...new Set(nl)].join(', ')})`);
      return;
    }
    const d = dry(song);
    const a = renderSong(d);
    const s = streamed(d, a.stats.normDb, a.L.length);
    const diff = diffDb(a.L, a.R, s.L, s.R);
    assert.ok(diff < -40, `dry: streamed differs from whole by ${diff.toFixed(1)} dB`);
    const w = excerpt(song);
    const b = renderSong(w);
    const sw = streamed(w, b.stats.normDb, b.L.length);
    const dl = lufs(sw.L, sw.R) - lufs(b.L, b.R);
    assert.ok(Math.abs(dl) <= 0.2, `with effects: streamed loudness differs by ${dl.toFixed(2)} LU`);
  });
}

test('a plucked string with a long mute time rings as long in a stream as in a whole render', () => {
  const song = {
    bpm: 120, form: ['A'], tail: 9, instruments: { i: { type: 'pluck', muteT: 2, decay: 20 } }, parts: { p: { inst: 'i' } },
    sections: { A: { bars: 1, parts: { p: '| C3 .:15 |' } } }, master: { lufs: false },
  };
  const whole = renderSong(song), s = streamed(song, 0, whole.L.length);
  const level = (x, from, to) => Math.sqrt(x.slice(from * 44100, to * 44100).reduce((a, v) => a + v * v, 0));
  assert.ok(level(whole.L, 1.5, 3) > 1e-3, 'it rings on past a second');
  const db = diffDb(whole.L, whole.R, s.L, s.R);
  assert.ok(db < -60, `${db} dB`);
});
