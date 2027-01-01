// worker.mjs: renders for the player off the main thread. In development it runs as a module worker
// (worker-entry.mjs); the bundled file in dist/ runs its own code as the worker and calls startWorker().
// Messages in: { id, type: 'cue' | 'stream' | 'more' | 'once' | 'sfx' | 'speak' | 'import' | 'part' | 'halve', song (frozen), cue,
// form, normDb, until, spec, seed, text, character, bytes, opts, job, parts, store }. A 'part' renders one part of a window for a
// cue rendered in parallel (engine/parallel.mjs). `store` asks for a render in 16 bits as well, and 'halve' makes that of stems.
// A 'stream' stops when it has `until` seconds of music, if that is given, and a 'more' with its id has it go on.
// Messages out: { id, type: 'cue', ... } | { id, type: 'chunk', ... } | { id, type: 'done' } | { id, type: 'error', message }.
import { log10 } from './math.mjs';
import { renderCue, renderOnce, guessNorm, knownNorm, cuesOf, layersOf, cueForm, masterFor, fullerBy } from './loop.mjs';
import { streamChunks } from './render.mjs';
import { renderSfx } from './sfx.mjs';
import { speak } from './voice.mjs';
import { importScore } from './importers.mjs';
import { partJob, partTransfer } from './parallel.mjs';

// Samples in the 16 bits a page stores them in, which halves what a loop takes (its peaks sit at -2 dBFS, so nothing of it
// is heard)
function halve(x) {
  const y = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767)));
  return y;
}
// Streams that wait to be asked for more, by their request
const waiting = new Map();
function pour(id, chunks, until, post) {
  waiting.delete(id);
  for (;;) {
    const { done, value: c } = chunks.next();
    if (done) return post({ id, type: 'done' });
    const end = (c.start + c.L.length) / c.sr;
    post({ id, type: 'chunk', ...c }, [c.L.buffer, c.R.buffer]);
    if (end >= until) return waiting.set(id, (more) => pour(id, chunks, more, post));
  }
}
const halveStems = (stems) => Object.fromEntries(Object.entries(stems).map(([n, s]) => [n, { L: halve(s.L), R: halve(s.R) }]));

/** Handle one request; `post(message, transfer)` sends results back. Exported so a page without workers can run it. */
export function handle(msg, post) {
  const { id, type, song } = msg;
  try {
    if (type === 'cue') {
      const r = renderCue(song, { cue: msg.cue });
      const transfer = [];
      const pack = (stems) => {
        if (!stems) return null;
        const out = {};
        for (const [n, s] of Object.entries(stems)) {
          // a stem may be a view of a larger buffer: copy so each one transfers on its own
          const L = s.L.byteLength === s.L.buffer.byteLength ? s.L : s.L.slice();
          const R = s.R.byteLength === s.R.buffer.byteLength ? s.R : s.R.slice();
          out[n] = { L, R };
          transfer.push(L.buffer, R.buffer);
        }
        return out;
      };
      const head = pack(r.head), loop = pack(r.loop), entry = r.entry === r.head ? null : pack(r.entry);
      const meta = { cue: r.cue, sr: r.sr, layers: r.layers, intro: r.intro, body: r.body, headLoopAt: r.headLoopAt, introBars: r.introBars, bodyBars: r.bodyBars, normDb: r.normDb, stats: r.stats };
      // what the page will store is made here too, in 16 bits: on its own thread that would hold up a game's frames
      const small = msg.store ? { head: halveStems(head), loop: halveStems(loop), entry: entry && halveStems(entry) } : undefined;
      transfer.push(...partTransfer(small));
      post({ id, type: 'cue', meta, head, loop, entry, small }, transfer);
    } else if (type === 'stream') {
      // the intro and three passes of the body, played while they render, at an estimated loudness; the player
      // switches to the exact loop when it arrives and stops this stream
      // a cue streams as its intro and three passes of its body (the exact loop takes over); `form` streams those
      // sections once (a piece that does not loop)
      const def = cuesOf(song)[msg.cue ?? 'main'];
      const cue = msg.cue ?? 'main', given = msg.normDb ?? knownNorm(song, msg.form ? 'once' : cue), first = msg.first ?? 2;
      const parts = { ...song.parts };
      // Match the game's starting layer mix, including implicit base parts. Preserve muted parts'
      // notes as side-chain triggers. Estimate normalization on the full mix, just like the loop.
      if (msg.gains) for (const [layer, names] of Object.entries(layersOf(song))) {
        const gain = msg.gains[layer] ?? 1;
        if (gain !== 1) for (const name of names) {
          const p = parts[name];
          parts[name] = { ...p, gain: (p.gain ?? 0) + 20 * log10(gain) };
        }
      }
      const s = { ...song, parts, master: masterFor(song, def), ...(msg.form ? { form: msg.form } : cueForm(def, { entry: msg.entry })) };
      pour(id, streamChunks(s, {
        normDb: given ?? guessNorm(song, { cue, form: msg.form, entry: msg.entry, playing: s, first }), first, window: msg.window ?? 6,
        fuller: Object.values(msg.gains ?? {}).some((g) => g < 1) ? fullerBy(song, s) : null,
      }), msg.until ?? Infinity, post);
    } else if (type === 'more') {
      if (msg.until < 0) waiting.delete(id); // nobody wants it any more
      else waiting.get(id)?.(msg.until ?? Infinity);
    } else if (type === 'import') {
      // a score (MusicXML, MIDI or ABC; bytes or text) to a song: async, since .mxl archives unzip through a stream
      return importScore(msg.bytes, msg.opts ?? {})
        .then((r) => post({ id, type: 'import', song: r.song, text: r.text, report: r.report, format: r.format }))
        .catch((e) => post({ id, type: 'error', message: e?.message ?? String(e) }));
    } else if (type === 'sfx') {
      const r = renderSfx(msg.spec, { seed: msg.seed });
      post({ id, type: 'sfx', L: r.L, R: r.R, peakDb: r.peakDb, seed: msg.seed }, [r.L.buffer, r.R.buffer]);
    } else if (type === 'speak') {
      const r = speak(msg.text, msg.character, msg.opts ?? {});
      post({ id, type: 'speak', L: r.L, R: r.R, syllables: r.syllables, seconds: r.seconds }, [r.L.buffer, r.R.buffer]);
    } else if (type === 'part') {
      const tracks = partJob(msg.job);
      post({ id, type: 'part', tracks }, partTransfer(tracks));
    } else if (type === 'once') {
      const r = renderOnce(song, msg.form ?? song.form), small = msg.store ? { L: halve(r.L), R: halve(r.R) } : undefined;
      post({ id, type: 'once', L: r.L, R: r.R, sr: r.sr, normDb: r.normDb, small }, [r.L.buffer, r.R.buffer, ...partTransfer(small)]);
    } else if (type === 'halve') {
      const stems = {};
      for (const [part, layer, L, R] of msg.parts) (stems[part] ??= {})[layer] = { L: halve(L), R: halve(R) };
      post({ id, type: 'halve', stems }, partTransfer(stems));
    } else throw new Error(`unknown request "${type}"`);
  } catch (e) {
    post({ id, type: 'error', message: e?.message ?? String(e) });
  }
}

/** Install the message handler when running inside a worker. */
export function startWorker(scope = globalThis) {
  scope.onmessage = (e) => handle(e.data, (m, t) => scope.postMessage(m, t ?? []));
}
