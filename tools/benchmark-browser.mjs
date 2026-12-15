// Shared by headless Chromium and the standalone device page. Keep this function
// self-contained so the exact same workload runs on a phone with no development tools.
export async function trial({ source, scores, throttled, inspect, context, progress = () => {} }) {
  const now = () => performance.now();
  const ms = (start) => +(now() - start).toFixed(2);
  const times = {}, audio = {};
  // A change indicator for the report. The golden suite separately checks SHA-256.
  function fingerprint({ L, R }) {
    let h = 2166136261;
    for (const channel of [L, R]) {
      const words = new Uint32Array(channel.buffer, channel.byteOffset, channel.length);
      for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words[i], 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  const script = document.createElement('script');
  script.textContent = source;
  delete window.MyGameAudio;
  const start = now();
  document.head.append(script);
  times.init = ms(start);
  script.remove();
  const A = window.MyGameAudio;
  if (!A) throw new Error('The browser could not initialize the game script');

  // Worker scheduling is a different experiment from single-thread render speed.
  // DevTools slows the page thread. Do not report it as a slower worker pool.
  if (!throttled) {
    progress('Checking game playback');
    const p = A.createPlayer({ cache: false, context });
    let frame, last = 0;
    const gaps = [];
    const sample = () => {
      const t = now();
      if (last) gaps.push(t - last);
      last = t;
      frame = requestAnimationFrame(sample);
    };
    const wait = async (ready) => {
      const limit = now() + 120000;
      while (!ready()) {
        if (now() >= limit) throw new Error('Audio clock or render timed out');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    try {
      p.volume('master', 0);
      await p.unlock();
      if (p.ctx.state !== 'running') throw new Error('Allow audio playback, then retry');
      times.sampleRate = p.ctx.sampleRate;
      sample();
      const cold = now();
      const inst = await p.music(scores.chip);
      await wait(() => p.ctx.currentTime >= inst.t0);
      times.cold = ms(cold);
      const cue = await p.prepare(scores.chip);
      times.ready = ms(cold);
      cancelAnimationFrame(frame);
      gaps.push(now() - last);
      gaps.sort((a, b) => a - b);
      times.frame95 = +gaps[Math.ceil(gaps.length * 0.95) - 1].toFixed(2);
      times.frameMax = +gaps[gaps.length - 1].toFixed(2);
      const buffers = new Set([cue.head, cue.loop, cue.entry].flatMap((group) => Object.values(group ?? {})));
      times.pcm = [...buffers].reduce((bytes, b) => bytes + b.numberOfChannels * b.length * 4, 0);
      p.stop({ fade: 0 });
      const warm = now();
      const again = await p.music(scores.chip);
      await wait(() => p.ctx.currentTime >= again.t0);
      times.warm = ms(warm);
      if (!p.stats.cacheHits) throw new Error('The repeat did not reuse the prepared cue');
      p.stop({ fade: 0 });
      const fx = now();
      await p.preload(['coin']);
      times.preload = ms(fx);
    } finally {
      cancelAnimationFrame(frame);
      p.dispose();
    }
  }

  progress('Reading the ABC songbook');
  const imported = now();
  const book = A.importABCBook(scores.abc);
  times.abc = ms(imported);
  const metrics = { version: A.VERSION, times };
  if (inspect) {
    metrics.inventory = {
      presets: Object.keys(A.PRESETS.instruments), effects: Object.keys(A.SOUNDS),
      models: A.SFX_TYPES, voices: Object.keys(A.VOICES), emotions: Object.keys(A.EMOTIONS),
      techniques: A.TECHNIQUES, api: Object.keys(A).filter((k) => !['startWorker', 'setWorkerSource'].includes(k)),
    };
    metrics.import = {
      cues: Object.keys(A.cuesOf(book.song)), stingers: Object.keys(book.song.stingers ?? {}),
      warnings: book.report.warnings, errors: A.arrange(book.song, { strict: true }).errors,
    };
    metrics.audio = audio;
  }
  // Keep audio analysis outside all timed intervals.
  for (const name of ['chip', 'piano', 'orchestra', 'band', 'synth']) {
    progress('Rendering ' + name);
    const song = scores[name];
    const t = now();
    const r = A.renderSong(song);
    times[name] = ms(t);
    times[name + 'Rate'] = +(r.L.length / r.sr * 1000 / times[name]).toFixed(3);
    if (inspect) {
      const m = A.ears(r.L, r.R);
      audio[name] = {
        seconds: m.seconds, lufs: m.integrated_lufs, peak: m.true_peak_dbtp, clicks: m.clicks,
        ...A.checkAudio(m), critic: r.review.warnings.length, fingerprint: fingerprint(r),
      };
    }
  }
  progress('Rendering sound effects and dialogue');
  let effectsMs = 0;
  for (const name of ['coin', 'step_grass', 'thunder', 'amb_rain']) {
    const fx = now();
    const r = A.renderSfx(A.SOUNDS[name], { seed: 1 });
    effectsMs += now() - fx;
    if (inspect) audio[name] = { peak: +r.peakDb.toFixed(2), level: +r.loudness.toFixed(2), seconds: +r.seconds.toFixed(3), fingerprint: fingerprint(r) };
  }
  times.effects = +effectsMs.toFixed(2);
  const line = now();
  const speech = A.speak('Well met! Is that a dragon? Run.', 'villager', { seed: 1 });
  times.voice = ms(line);
  if (inspect) audio.speech = { seconds: +speech.seconds.toFixed(3), syllables: speech.syllables.length, fingerprint: fingerprint(speech) };
  return metrics;
}
