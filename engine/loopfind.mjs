// loopfind.mjs: which bars of a score would make a loop, found in the notes.
//
// The best evidence for a cut is that the composer already wrote it. When the bars after bar 24 are the bars from 9 on,
// the music has already gone from the end of bar 24 into the notes of bar 9, so bars 9 to 24 can go round for ever and
// every join in them is in the score. Repeats are written out as they are played, so a repeat sign, a da capo and a
// return written out in full are one test: equal bars. Where no such return exists, a cut may still be a good one: a
// dominant falling home, phrases ending on both sides, a level that does not jump. Those are estimates, and marked so.
//
//   findLoops(song)    // [{ bars: [9, 24], seconds, score, join: 'written', ending: 'running', ... }], best first
//   findLadders(song)  // [{ steps: [[92, 115], [116, 139], ...], grow }]: a theme stated again and again, growing
//
// A loop that may be cut is not always one that flows: a strain that ends on a long chord and a rest stops the music
// every time round. `gap` says how long the longest wait for a new note is, and a full stop costs a loop its place.
import { arrange } from './score.mjs';

const TICK = 24; // ticks in a beat: triplets and sixteenths both fall on one
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const round = (x, n = 100) => Math.round(x * n) / n;

// A loop is played at one tempo with no holds, so it is judged that way: a section's own tempos become their middle
// one, unless they lie more than a third apart (that is a change of tempo, not a performance).
function steadied(song) {
  const sections = {};
  for (const [k, { hold, rit, ...sec }] of Object.entries(song.sections)) {
    const t = (sec.tempo ?? '').split('|').map((x) => Number(x.trim())).filter((x) => x > 0).sort((a, b) => a - b);
    if (t.length && t.at(-1) / t[0] < 1.34) {
      sec.bpm = t[t.length >> 1];
      delete sec.tempo;
    }
    if (rit) sec.bpm = rit[0];
    sections[k] = hold && t.length && t.at(-1) / t[0] >= 1.34 ? { ...sec, hold } : sec;
  }
  return { ...song, sections };
}

// ---------------------------------------------------------------------------------------------------------------
// The bars as played, each with what it takes to compare it with another
// ---------------------------------------------------------------------------------------------------------------
function readBars(song) {
  const arr = arrange(song);
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  const bars = arr.timeline.map((b, i) => ({ i, t0: b.t0, t1: b.t1, dur: b.t1 - b.t0, step: b.stepDur, spb: b.spb, held: !!b.holds, notes: [] }));
  arr.starts.forEach((s, i) => {
    for (let k = s.bar0; k < (arr.starts[i + 1]?.bar0 ?? bars.length); k++) bars[k].beats = s.beats;
  });
  for (const [p, { events }] of Object.entries(arr.parts)) {
    let at = 0;
    for (const e of events) {
      while (at < bars.length - 1 && bars[at].t1 <= e.t + 0.03) at++;
      // a humanized note may sound a hair before its bar: the bar whose own step it is nearest to
      const off = (b) => (b ? Math.abs(b.t0 + e.step * b.step - e.t) : Infinity);
      const b = [bars[at - 1], bars[at], bars[at + 1]].reduce((x, y) => (off(y) < off(x) ? y : x));
      b.notes.push({ q: Math.round((e.step / b.spb) * b.beats * TICK), t: e.t, end: e.t + e.dur, dur: e.dur, midi: e.midi, drum: e.drum, v: e.vel * e.level, p });
    }
  }
  for (const b of bars) {
    const beat = b.dur / b.beats, set = (f, notes = b.notes) => [...new Set(notes.map(f))].sort((x, y) => x - y), pitched = b.notes.filter((n) => n.midi != null);
    b.bpm = 60 / beat;
    b.pitched = pitched;
    b.set = set((n) => n.q * 256 + (n.midi ?? 200 + (String(n.drum).charCodeAt(0) % 50)));
    b.pcs = set((n) => n.q * 256 + (n.midi % 12), pitched);
    b.on = set((n) => n.q);
    b.parts = new Set(b.notes.map((n) => n.p));
    b.chroma = new Float64Array(12);
    for (const n of pitched) b.chroma[n.midi % 12] += Math.sqrt(Math.max(0.05, n.dur / beat));
    b.level = 10 * Math.log10(1e-4 + b.notes.reduce((x, n) => x + n.v * n.v * Math.min(n.dur, b.dur), 0) / b.dur);
    b.density = b.notes.length / b.dur;
  }
  return bars;
}

// ---------------------------------------------------------------------------------------------------------------
// How alike two bars are: 1 for the same notes, else by the notes, pitch classes, rhythm and harmony they share
// ---------------------------------------------------------------------------------------------------------------
function shared(a, b) { // Dice overlap of two sorted lists
  if (!a.length && !b.length) return 1;
  let i = 0, j = 0, n = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) n++, i++, j++;
    else if (a[i] < b[j]) i++;
    else j++;
  }
  return (2 * n) / (a.length + b.length);
}
const cosine = (a, b) => {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < 12; i++) x += a[i] * b[i], y += a[i] * a[i], z += b[i] * b[i];
  return y && z ? x / Math.sqrt(y * z) : y === z ? 1 : 0;
};
/** likeness(i, j) for bars up to `reach` apart, worked out once each. */
function likenessOf(bars, reach) {
  const N = bars.length, seen = Array.from({ length: N }, () => new Float32Array(reach + 1).fill(-1));
  return (i, j) => {
    if (i === j) return 1;
    if (i > j) [i, j] = [j, i];
    const d = j - i;
    if (d > reach) return 0;
    let v = seen[i][d];
    if (v >= 0) return v;
    const a = bars[i], b = bars[j];
    if (a.beats !== b.beats) v = 0;
    else if (!a.notes.length || !b.notes.length) v = a.notes.length === b.notes.length ? 1 : 0;
    else {
      const same = shared(a.set, b.set);
      v = same === 1 ? 1 : 0.5 * same + 0.2 * shared(a.pcs, b.pcs) + 0.1 * shared(a.on, b.on) + 0.2 * cosine(a.chroma, b.chroma);
    }
    return (seen[i][d] = v);
  };
}

// Where phrases begin (Foote's novelty): a checkerboard slid along the bars is high where the music on each side of a
// bar line is like itself and unlike the other side. Given as the share of the piece's bar lines that are less so.
function edgesOf(bars, like) {
  const N = bars.length, ranks = [8, 4].map((half) => {
    const out = new Float64Array(N + 1);
    for (let c = 0; c <= N; c++) {
      let x = 0, w = 0;
      for (let i = Math.max(0, c - half); i < Math.min(N, c + half); i++) for (let j = Math.max(0, c - half); j < Math.min(N, c + half); j++) {
        const g = Math.exp(-((i - c + 0.5) ** 2 + (j - c + 0.5) ** 2) / (half * half));
        x += (i < c === j < c ? 1 : -1) * g * like(i, j);
        w += g;
      }
      out[c] = w ? x / w : 0;
    }
    const inner = [...out].slice(1, N).sort((a, b) => a - b);
    return [...out].map((v, i) => (i === 0 || i === N ? 1 : inner.findIndex((x) => x >= v) / Math.max(1, inner.length)));
  });
  return ranks[0].map((v, i) => Math.max(v, ranks[1][i]));
}

// ---------------------------------------------------------------------------------------------------------------
// Harmony at the seam
// ---------------------------------------------------------------------------------------------------------------
const CHORDS = { maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], dim: [0, 3, 6], hdim: [0, 3, 6, 10], dim7: [0, 3, 6, 9], min7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };
/** The chord that best fits what sounds in beats [from, to) of bar i, notes held from the bar before included. */
function chordIn(bars, i, from, to) {
  const b = bars[i], beat = b.dur / b.beats, a = b.t0 + from * beat, z = b.t0 + to * beat, w = new Float64Array(12);
  let low = 999;
  for (const k of [i - 1, i]) for (const n of bars[k]?.pitched ?? []) {
    const o = Math.min(z, n.end) - Math.max(a, n.t);
    if (o <= 0.02 * beat) continue;
    w[n.midi % 12] += o / beat;
    low = Math.min(low, n.midi);
  }
  const total = w.reduce((x, y) => x + y, 0);
  if (!total) return null;
  let best = null;
  for (let root = 0; root < 12; root++) for (const [kind, tones] of Object.entries(CHORDS)) {
    const got = tones.map((t) => w[(root + t) % 12]);
    const fit = got.reduce((x, y) => x + y, 0) / total + (0.35 * got.filter((x) => x > 0.05 * total).length) / tones.length - 0.03 * tones.length + (low % 12 === root ? 0.15 : 0);
    if (!best || fit > best.fit) best = { root, kind, fit };
  }
  return best;
}
const PROFILE = { major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] };
/** The key of bars [a, b) by Krumhansl and Kessler's profiles: { root, mode }. */
function keyOf(bars, a, b) {
  const c = new Float64Array(12);
  for (let i = a; i < b; i++) for (let k = 0; k < 12; k++) c[k] += bars[i].chroma[k];
  const m = mean([...c]);
  let best = null;
  for (const [mode, p] of Object.entries(PROFILE)) for (let root = 0; root < 12; root++) {
    const pm = mean(p);
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 12; k++) {
      const u = c[(root + k) % 12] - m, v = p[k] - pm;
      x += u * v; y += u * u; z += v * v;
    }
    const s = x / Math.sqrt(y * z || 1);
    if (!best || s > best.s) best = { root, mode, s };
  }
  return best;
}
const dominant = (c, k) => !!c && ((c.root === (k + 7) % 12 && /^(maj|dom7)$/.test(c.kind)) || (c.root === (k + 11) % 12 && /dim/.test(c.kind)));
const tonic = (c, k) => !!c && c.root === k && !/dim|dom/.test(c.kind);

// How natural it is for bar a to follow bar z. The measures and their weights were learned from 19,558 bar lines of the
// library: real ones against random pairs of bars from the same piece. They tell the two apart 80 times in 100 with the
// piece left out, so this is a hint. [mean, spread, weight] of: the leap in the top line and in the bass (semitones),
// the jump in level (dB) and in density (octaves), the change of tempo, of players, of scale, chord and rhythm, pitches
// not heard before, and notes left hanging
const JOIN = [[6.75, 4.59, -0.457], [6.17, 6.36, -0.264], [3.34, 4.53, -0.639], [0.552, 0.653, -0.067], [0.047, 0.168, -0.38], [0.218, 0.277, -0.105], [0.311, 0.225, -0.171], [0.592, 0.311, -0.151], [0.192, 0.217, -0.262], [0.139, 0.209, -0.192], [0.161, 0.627, 0.045]];
function natural(bars, z, a) {
  const Z = bars[z], A = bars[a], beat = (b) => b.dur / b.beats;
  if (!Z.pitched.length || !A.pitched.length) return 0.3;
  const heard = (i, x, y) => { // pitch classes sounding between two times, up to bar i
    const c = new Float64Array(12);
    for (let k = Math.max(0, i - 4); k <= Math.min(i, bars.length - 1); k++) for (const n of bars[k].pitched) c[n.midi % 12] += Math.max(0, Math.min(y, n.end) - Math.max(x, n.t));
    return c;
  };
  const line = (b, last) => {
    const q = (last ? Math.max : Math.min)(...b.pitched.map((n) => n.q));
    return Math.max(...b.pitched.filter((n) => n.q === q).map((n) => n.midi));
  };
  const low = (b) => Math.min(...b.pitched.map((n) => n.midi));
  const before = heard(z, Z.t1 - 5, Z.t1), after = [...heard(a, A.t0, A.t0 + 1)].flatMap((x, i) => (x > 0.02 ? [i] : []));
  const goesOn = new Set(A.pitched.filter((n) => n.q === 0).map((n) => n.midi));
  const both = [...Z.parts].filter((p) => A.parts.has(p)).length;
  const f = [
    Math.min(12, Math.abs(line(Z, true) - line(A, false))), Math.min(24, Math.abs(low(Z) - low(A))),
    Math.min(20, Math.abs(Z.level - A.level)), Math.abs(Math.log2((Z.density + 0.3) / (A.density + 0.3))),
    Math.min(1, Math.abs(Math.log2(Z.bpm / A.bpm))), 1 - both / (Z.parts.size + A.parts.size - both),
    1 - cosine(before, heard(a + 2, A.t0, A.t0 + 5)), 1 - cosine(heard(z, Z.t1 - beat(Z), Z.t1), heard(a, A.t0, A.t0 + beat(A))),
    1 - shared(Z.on, A.on), after.length ? after.filter((i) => before[i] <= 0.02).length / after.length : 0,
    Math.min(4, Z.pitched.filter((n) => n.end > Z.t1 + 0.2 * beat(Z) && !goesOn.has(n.midi)).length),
  ];
  return 1 / (1 + Math.exp(0.126 - f.reduce((s, x, i) => s + JOIN[i][2] * ((x - JOIN[i][0]) / JOIN[i][1]), 0)));
}

// ---------------------------------------------------------------------------------------------------------------
// Loops
// ---------------------------------------------------------------------------------------------------------------
const NEAR = [0.4, 0.27, 0.2, 0.13]; // how much each of the four bars after a cut counts, and of the four before it
// a bar shorter than the ones around it: a pickup, or the end of a strain that gives its upbeat back
function meters(bars) {
  const beats = (k) => bars[k]?.beats ?? 0;
  const part = (k) => {
    const full = Math.max(beats(k - 2), beats(k - 1), beats(k + 1), beats(k + 2));
    return beats(k) < Math.max(beats(k - 1), beats(k + 1)) && (k === 0 || [beats(k - 1), beats(k + 1)].some((o) => Math.abs(o + beats(k) - full) < 0.01));
  };
  return bars.map((b, i) => {
    for (let d = 0; d < 4; d++) for (const k of [i + d, i - d]) if (beats(k) >= b.beats && !part(k)) return beats(k);
    return b.beats;
  });
}

// Everything a passage of a song is judged by: { bars, meter, like, at(s, e) }, where at() judges bars [s, e)
function study(song, max) {
  const bars = readBars(steadied(song)), N = bars.length, meter = meters(bars);
  // the longest loop in bars, for a table no bigger than it need be
  let reach = 8;
  for (let a = 0, z = 0; a < N; a++) {
    while (z < N && bars[z].t1 - bars[a].t0 <= max) z++;
    reach = Math.max(reach, z - a + 5);
  }
  const like = likenessOf(bars, Math.min(reach, N)), edge = edgesOf(bars, like);
  const ends = bars.map((b, i) => ({ first: chordIn(bars, i, 0, Math.max(1, b.beats / 2)), last: chordIn(bars, i, b.beats - Math.max(1, b.beats / 2), b.beats) }));
  const moves = new Map(), moveOf = (z, a) => (ends[z].last && ends[a].first ? `${(ends[a].first.root - ends[z].last.root + 12) % 12}${ends[z].last.kind}${ends[a].first.kind}` : '');
  for (let i = 1; i < N; i++) moves.set(moveOf(i - 1, i), (moves.get(moveOf(i - 1, i)) ?? 0) + 1);
  // do the bars after the cut (dir 1), or before it (dir -1), go on as they do at the other end?
  const agree = (s, e, dir) => {
    let x = 0, w = 0;
    for (let k = 0; k < 4; k++) {
      const i = dir > 0 ? s + k : s - 1 - k, j = dir > 0 ? e + k : e - 1 - k;
      if (i < 0 || j >= N) break;
      x += NEAR[k] * like(i, j);
      w += NEAR[k];
    }
    return w ? x / Math.max(w, 0.67) : 0;
  };
  const at = (s, e, any = true) => {
    const seconds = bars[e - 1].t1 - bars[s].t0, whole = bars.slice(s, e).reduce((x, b) => x + b.beats, 0) / meter[s];
    const after = e < N ? agree(s, e, 1) : 0, before = agree(s, e, -1);
    const written = clamp((0.97 * Math.max(after, before) + 0.03 * Math.min(after, before) - 0.55) / 0.45);
    const key = keyOf(bars, s, e), z = ends[e - 1].last, a = ends[s].first, home = tonic(a, key.root);
    const harmony = dominant(z, key.root) && home ? 1 : dominant(z, key.root) || (z && a && (a.root - z.root + 12) % 12 === 5) ? 0.9
      : tonic(z, key.root) && home ? 0.75 : (moves.get(moveOf(e - 1, s)) ?? 0) / Math.max(1, N - 1) > 0.01 ? 0.7 : 0.4;
    if (!any && written < 0.16 && !(harmony >= 0.75 && home)) return null;
    return judge(bars, s, e, { seconds, whole: Math.round(whole * 100) / 100, written, key, harmony, z, like, edge });
  };
  return { bars, meter, like, at };
}

/**
 * The passages of a song that would loop, best first: [{ bars: [from, to] (1-based, as played), whole (bars of music),
 * seconds, score (of 100), join: 'written' | 'estimated', ending: 'open' (on the dominant), 'running' or 'closed' (a
 * full stop), gap (the longest wait for a new note, s), range (dB between its loud and soft bars), jump (dB across the
 * seam), key, bpm, meter }]. `min` and `max` bound the length in seconds, `top` the number returned.
 */
export function findLoops(song, { min = 12, max = 150, top = 6 } = {}) {
  const { bars, meter, like, at } = study(song, max), N = bars.length, found = [];
  for (let s = 0; s < N - 3; s++) {
    let beats = 0;
    for (let e = s + 1; e <= N && meter[e - 1] === meter[s]; e++) {
      beats += bars[e - 1].beats;
      const seconds = bars[e - 1].t1 - bars[s].t0, whole = beats / meter[s];
      if (seconds > max) break;
      // a whole number of bars in all: an upbeat at one end is made up at the other
      if (seconds < min || whole < 4 || Math.abs(whole - Math.round(whole)) > 0.01) continue;
      const c = at(s, e, false);
      if (c && Number.isFinite(c.score)) found.push(c);
    }
  }
  found.sort((a, b) => b.score - a.score || a.s - b.s);
  return chosen(found, like, top).sort((a, b) => b.score - a.score).map(({ s, e, n, ...rest }) => ({ bars: [s + 1, e], ...rest }));
}

/** Bars [from, to] of a song judged as findLoops judges the ones it finds, whatever comes out. */
export function judgeLoop(song, [from, to]) {
  const { bars, at } = study(song, 150);
  if (!(from >= 1 && to > from && to <= bars.length)) throw new Error(`bars ${from} to ${to} of ${bars.length}`);
  const { s, e, n, ...rest } = at(from - 1, to);
  return { bars: [from, to], ...rest };
}

function judge(bars, s, e, { seconds, whole, written, key, harmony, z, like, edge }) {
  const inside = bars.slice(s, e), n = e - s, A = bars[s], Z = bars[e - 1], beat = A.dur / A.beats;
  const levels = inside.map((b) => b.level).sort((a, b) => a - b), at = (q) => levels[Math.round(q * (n - 1))];
  const range = at(0.95) - at(0.1), drift = Math.log2(Math.max(...inside.map((b) => b.bpm)) / Math.min(...inside.map((b) => b.bpm)));
  const notes = inside.flatMap((b) => b.notes).sort((a, b) => a.t - b.t);
  // the longest silence, and the longest wait for a new note, both counted round the seam
  let sounding = A.t0, silence = 0;
  for (const x of notes) {
    silence = Math.max(silence, x.t - sounding);
    sounding = Math.max(sounding, x.end);
  }
  silence = Math.max(silence, Z.t1 - sounding);
  const onsets = [...new Set(notes.map((x) => round(x.t - A.t0, 50)))].sort((a, b) => a - b), last = seconds - onsets.at(-1) + onsets[0];
  const gap = onsets.reduce((g, x, i) => (i ? Math.max(g, x - onsets[i - 1]) : g), last);
  // bars that return inside the loop: some are its form, too many make it a shorter loop played twice
  let again = 0;
  for (let i = 1; i < n; i++) for (let j = 0; j < i; j++) if (like(s + i, s + j) > 0.9) { again++; break; }
  let shorter = false;
  for (let L = 2; L <= n / 2 && !shorter; L++) shorter = n % L === 0 && inside.slice(L).every((_, i) => like(s + i, s + i + L) > 0.97);
  const first = new Set(A.pitched.filter((x) => x.q === 0).map((x) => x.midi));
  const hanging = Z.pitched.filter((x) => x.end > Z.t1 + 0.15 * beat && !first.has(x.midi)).length;
  const landmarks = inside.filter((b) => b.held || Math.abs(b.level - at(0.5)) > 6).length;
  // the loop starts where a passage that comes back begins, or at least where a phrase does
  let run = 0;
  while (e + run < bars.length && run < n && like(s + run, e + run) > 0.98) run++;
  const starts = run >= Math.min(4, n) && (s === 0 || like(s - 1, e - 1) < 0.9), alone = s === 0 || !bars[s - 1].notes.length;
  const phrase = starts ? 1 : written > 0.9 ? Math.max(alone ? 0.9 : 0, 0.85 * edge[s]) : 0.45 * Math.max(alone ? 1 : 0, edge[s]) + 0.45 * edge[e];
  const both = [...Z.parts].filter((p) => A.parts.has(p)).length, naturally = natural(bars, e - 1, s);
  // what is written settles it. An estimate earns at most four fifths of that
  const join = written + (1 - written) * 0.8 * (0.5 * harmony + 0.5 * naturally);
  const flow = clamp(1 - (gap - Math.max(0.6, 1.5 * beat)) / 1.6);
  const score = 100 * (0.3 * join + 0.15 * flow + 0.13 * phrase + 0.1 * (whole % 8 === 0 ? 1 : whole % 4 === 0 ? 0.9 : whole % 2 === 0 ? 0.55 : 0.3)
    + 0.1 * clamp(1 - Math.max(0, range - 3) / 9) + 0.07 * (seconds < 15 ? 0.45 : seconds < 25 ? 0.75 : seconds <= 100 ? 1 : seconds <= 130 ? 0.8 : 0.6)
    + 0.05 * (both / (Z.parts.size + A.parts.size - both || 1)) + 0.05 * clamp(1 - (again / n - 0.75) * 3)
    + 0.05 * Math.min(clamp(1 - hanging / 4), clamp(1 - landmarks / Math.max(4, n / 4))))
    * (inside.some((b) => b.held) ? 0.75 : 1) * (drift > 0.12 ? 0.7 : drift > 0.03 ? 0.9 : 1) * (silence > 2.5 ? 0.7 : 1) * (shorter ? 0.93 : 1);
  return {
    s, e, n, whole, seconds: round(seconds), score: round(score, 10), join: written >= 0.9 ? 'written' : 'estimated',
    ending: dominant(z, key.root) ? 'open' : tonic(z, key.root) && last >= beat * 0.95 ? 'closed' : 'running',
    gap: round(gap), range: round(range, 10), jump: round(Math.abs(Z.level - A.level), 10), density: round(mean(inside.map((b) => b.density)), 10),
    key: `${NAMES[key.root]} ${key.mode}`, bpm: round(inside.map((b) => b.bpm).sort((a, b) => a - b)[n >> 1], 10), meter: Math.max(...inside.map((b) => b.beats)),
  };
}

// Along one stretch of equal bars every start gives the same loop, turned round. Keep the start the composer gave it,
// where the stretch begins, unless that one is clearly worse, and drop what overlaps or repeats a better loop.
function chosen(found, like, top) {
  const at = new Map(found.map((c) => [c.s * 8192 + c.e, c])), kept = [];
  for (const best of found) {
    if (kept.length >= top) break;
    let first = best;
    for (let s = best.s - 1; s >= 0 && like(s, s + best.n) > 0.98; s--) first = at.get(s * 8192 + s + best.n) ?? first;
    const c = first.score >= best.score - 10 ? first : best;
    const overlap = (x) => Math.min(x.e, c.e) - Math.max(x.s, c.s) > 0.5 * (Math.max(x.e, c.e) - Math.min(x.s, c.s));
    const twin = (x) => {
      if (x.n !== c.n) return false;
      let m = 0;
      for (let i = 0; i < c.n; i++) m += like(x.s + i, c.s + i);
      return m / c.n > 0.95;
    };
    if (!kept.some((x) => overlap(x) || twin(x))) kept.push(c);
  }
  return kept;
}

// ---------------------------------------------------------------------------------------------------------------
// Ladders: a passage the composer states several times over, each time fuller. Its statements are the same length in
// the same tempo, so a game can climb from one to the next at any bar line
// ---------------------------------------------------------------------------------------------------------------
/**
 * Passages stated three times or more, one after the other, that grow: [{ steps: [[from, to], ...], bars (in each),
 * seconds (of one), grow, levels (dB), density (notes a beat) }]. A statement still holds `share` (0.72) of the notes
 * of the first, in any key.
 */
export function findLadders(song, { share = 0.72, top = 2 } = {}) {
  const bars = readBars(steadied(song)), N = bars.length, found = [];
  const sets = bars.map((b) => new Set(b.pitched.map((n) => n.q * 12 + (n.midi % 12))));
  const holds = (i, j, up) => {
    if (bars[i].beats !== bars[j].beats || !sets[i].size) return 0;
    let n = 0;
    for (const k of sets[i]) if (sets[j].has(k - (k % 12) + ((k + up) % 12))) n++;
    return n / sets[i].size;
  };
  for (const L of [4, 8, 12, 16, 24, 32]) for (let s = 0; s + 3 * L <= N; s++) {
    const seconds = bars[s + L - 1].t1 - bars[s].t0;
    if (seconds < 5 || seconds > 80 || bars.slice(s, s + L).some((b) => !b.notes.length)) continue;
    const chain = [s];
    for (let k = s + L; k + L <= N; k += L) {
      let best = 0;
      for (let up = 0; up < 12; up++) {
        let m = 0;
        for (let i = 0; i < L && m + L - i >= share * L; i++) m += holds(s + i, k + i, up);
        best = Math.max(best, m / L);
      }
      if (best < share) break;
      chain.push(k);
    }
    if (chain.length < 3) continue;
    const of = (f) => chain.map((k) => round(mean(bars.slice(k, k + L).map(f)), 10)), levels = of((b) => b.level), density = of((b) => b.notes.length / b.beats);
    const grow = Math.log2((Math.max(...density) + 0.2) / (density[0] + 0.2)) + Math.max(0, Math.max(...levels) - levels[0]) / 6;
    if (grow >= 0.8) found.push({ s, end: s + L * chain.length, steps: chain.map((k) => [k + 1, k + L]), bars: L, seconds: round(seconds), grow: round(grow), levels, density, worth: grow * Math.min(5, chain.length) * Math.sqrt(L) });
  }
  found.sort((a, b) => b.worth - a.worth);
  const kept = [];
  for (const c of found) if (kept.length < top && !kept.some((x) => c.s < x.end && x.s < c.end)) kept.push(c);
  return kept.map(({ s, end, worth, ...rest }) => rest);
}
