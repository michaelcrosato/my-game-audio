// node render.mjs [OUT.wav] [--bars A-B] [--float]: the movement to a WAV file, on every core.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { RATE } from './piano.mjs';
import { stretch, lay } from './play.mjs';
import { perform } from './perform.mjs';
import { level, wav } from './level.mjs';

if (!isMainThread) {
  const show = perform();
  parentPort.on('message', ([from, to]) => {
    const s = stretch(show, from, to);
    parentPort.postMessage(s, s.ears.map((x) => x.buffer));
  });
} else {
  const args = process.argv.slice(2), file = args.find((a) => a.endsWith('.wav')) ?? 'moonlight.wav', t0 = performance.now(), show = perform();
  const bars = args.includes('--bars') ? args[args.indexOf('--bars') + 1].split('-').map(Number) : null;
  const [from, to] = bars ? [Math.max(0, show.when(bars[0], 0) - 0.4), show.when(bars[1] + 1, 0)] : [0, show.seconds];
  const whole = [0, 1].map(() => new Float32Array(Math.ceil((to - from + 2.5) * RATE))), jobs = [];
  for (let t = from; t < to; t += 9) jobs.push([t, Math.min(to, t + 9)]);
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => (jobs.length ? worker.postMessage(jobs.shift()) : (worker.terminate(), done()));
    worker.on('message', (s) => {
      lay(whole, { start: s.start - Math.round(from * RATE), ears: s.ears });
      next();
    });
    worker.on('error', fail);
    next();
  })));
  const report = level(whole), seconds = whole[0].length / RATE;
  writeFileSync(file, wav(whole, args.includes('--float')));
  const took = (performance.now() - t0) / 1000;
  console.log(`${file}: ${seconds.toFixed(1)} s of music in ${took.toFixed(1)} s (${(seconds / took).toFixed(0)}x real time); ${report}`);
}
