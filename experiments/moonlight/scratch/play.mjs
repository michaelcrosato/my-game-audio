// The whole chain, one stretch of the piece at a time: strings, the other strings, the hall. Everything after the
// hammers is linear, so stretches can be rendered in any order, on any core, and simply added up where they overlap.
import { RATE, LOW, tracks, strike, upsample } from './piano.mjs';
import { halo, inHall, HALL } from './room.mjs';

/** When each key's sound is stopped: at its release or, with the pedal down, when the pedal next comes up. */
export function dampers({ notes, pedal }) {
  const last = new Map(), sorted = [...notes].sort((a, b) => a.at - b.at);
  for (const n of sorted) {
    const held = pedal.find(([down, up]) => down <= n.off && n.off < up);
    n.damped = held ? held[1] : n.off;
    n.again = Infinity;
    const before = last.get(n.key);
    if (before && before.damped > n.at) before.again = n.at; // the same key, struck while it still rings
    last.set(n.key, n);
  }
  return sorted;
}

/** Everything heard of the notes that start in seconds [from, to): { start (a sample), ears: [left, right] }. */
export function stretch(show, from, to) {
  show.struck ??= dampers(show);
  const mine = show.struck.filter((n) => n.at >= from && n.at < to);
  const start = Math.floor((from - 0.05) * LOW) / LOW, end = Math.max(to, ...mine.map((n) => n.damped)) + 1.5;
  const out = tracks(end - start + Math.max(...Object.values(HALL.seconds)));
  for (const n of mine) strike(out, n.key, n.speed, n.at - start, n.damped - start, n.again - start);
  halo(out, show.pedal.filter(([down, up]) => up > start && down < end).map(([down, up]) => [down - start, up - start, down >= from && down < to]));
  const ears = out.low.map((x, c) => upsample(x, out.high[c]));
  inHall(ears);
  return { start: Math.round(start * RATE), ears };
}
/** Add a stretch into the whole. */
export function lay(whole, { start, ears }) {
  ears.forEach((x, c) => {
    const into = whole[c];
    for (let i = Math.max(0, -start), n = Math.min(x.length, into.length - start); i < n; i++) into[start + i] += x[i];
  });
}
