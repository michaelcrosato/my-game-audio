// singer.mjs: what a singer is to tone.mjs, which plays the notes. An instrument there has a measured spectrum. A singer
// has a source (the vocal folds: a buzz that is brighter the louder it is) and a throat: resonances that stand where
// the vowel puts them, a little differently in every head. The harmonics of the note pass under them, so a vibrato
// makes a sung vowel shimmer. A syllable's consonants come before the beat, and its vowel starts on it.
//
// Resonances from measured choir singers and soloists (Ternström 1991, Sundberg 1970 and 1973).
import { exp, cos, naturalLog } from './math.mjs';
import { SR, TAU, rng, gauss, clamp, Biquad } from './dsp.mjs';

// The first five resonances (Hz) of each vowel. ö and ü as in German
const THROATS = {
  soprano: { a: [680, 1150, 2900, 4000, 5300], e: [420, 2050, 2850, 4000, 5300], i: [310, 2200, 2950, 4000, 5300], o: [450, 820, 2850, 4000, 5300], u: [360, 750, 2750, 3950, 5300], ö: [420, 1650, 2650, 3950, 5300], ü: [300, 1850, 2550, 3950, 5300] },
  alto: { a: [700, 1100, 2950, 3700, 4250], e: [420, 1900, 2750, 3650, 4250], i: [320, 2050, 2850, 3700, 4250], o: [460, 800, 2850, 3500, 4100], u: [370, 760, 2750, 3300, 3900], ö: [420, 1500, 2550, 3500, 4100], ü: [310, 1700, 2450, 3500, 4100] },
  tenor: { a: [580, 1050, 2700, 3300, 3800], e: [420, 1750, 2550, 3300, 3800], i: [290, 1950, 2650, 3300, 3750], o: [430, 800, 2600, 3200, 3700], u: [320, 680, 2500, 3100, 3520], ö: [410, 1400, 2350, 3200, 3700], ü: [285, 1600, 2250, 3200, 3650] },
  bass: { a: [540, 920, 2550, 3200, 3700], e: [400, 1600, 2400, 3150, 3650], i: [270, 1750, 2400, 3000, 3500], o: [410, 760, 2450, 3000, 3500], u: [300, 630, 2300, 2860, 3300], ö: [390, 1300, 2250, 3000, 3500], ü: [270, 1500, 2150, 3000, 3450] },
};
const WIDTHS = [65, 90, 150, 210, 260];
// a trained soloist draws the upper three together, a ring that carries over an orchestra. Sopranos have none
const RING = { alto: [3000, 3250, 3550], tenor: [2650, 2850, 3150], bass: [2350, 2550, 2850] };
const dB = (x) => 20 * Math.LOG10E * naturalLog(x);

/**
 * A voice: { source(f, k, at), throat(vowel, seed, f0) }. `source` is the level (dB) of harmonic k at frequency f, sung
 * at loudness `at` (0 pp, 1 mf, 2 ff); `throat` gives a function of frequency (dB) for one singer's head.
 */
export function singer(voice = 'alto', { solo = false } = {}) {
  const table = Object.hasOwn(THROATS, voice) && THROATS[voice];
  if (!table) throw new Error(`choir: no voice "${voice}" (${Object.keys(THROATS).join(', ')})`);
  const high = voice === 'soprano' || voice === 'alto', fall = high ? [1000, 2400, 5000] : [800, 1900, 4200];
  return {
    source: (f, k, at) => -dB(k) - 0.5 * dB(1 + (f / fall[at]) ** 2) + (k === 1 && at === 0 ? 3 : 0),
    throat(vowel, seed, f0) {
      const r = rng(seed ^ 0x6a09e667), own = 1 + 0.03 * clamp(gauss(r), -1.5, 1.5), top = 1 + 0.07 * clamp(gauss(r), -1.5, 1.5);
      const F = (Object.hasOwn(table, vowel) ? table[vowel] : table.a).map((x, i) => x * (i < 2 ? own : solo && RING[voice] ? 1 : top));
      if (solo && RING[voice]) for (let i = 0; i < 3; i++) F[i + 2] = RING[voice][i] * (0.5 + 0.5 * top);
      // where the note lies above the first resonance, a singer opens the mouth until it follows
      F[0] = Math.max(F[0], 1.06 * f0);
      F[1] = Math.max(F[1], F[0] + 220);
      const poles = F.map((x, i) => [x, WIDTHS[i] * (i ? 1 : 1 + f0 / 2500)]);
      for (let k = Math.ceil(F[4] / (high ? 1150 : 1000) + 0.8); k < 12; k++) poles.push([(k - 0.5) * (high ? 1150 : 1000), 60 * (k - 1)]);
      return (f) => {
        let level = 0;
        for (const [p, w] of poles) level += dB((p * p) / Math.sqrt((p * p - f * f) ** 2 + (w * f) ** 2));
        return level;
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Consonants
// ---------------------------------------------------------------------------------------------------------------
// By spelling, longest first: [letters, kind, band centre Hz, Q, seconds, level]. Kinds: f a hiss, p a burst, v voiced (the
// voice itself, through nearly closed lips or tongue), r a tapped r
const PHONES = [
  ['tsch', 'f', 3000, 1.2, 0.11, 0.45], ['sch', 'f', 3000, 1.2, 0.1, 0.45], ['ch', 'f', 2400, 0.8, 0.08, 0.3],
  ['sh', 'f', 3000, 1.2, 0.1, 0.45], ['th', 'f', 5500, 0.6, 0.06, 0.15], ['ph', 'f', 4500, 0.5, 0.07, 0.22],
  ['ck', 'p', 2200, 1.4, 0.025, 0.5], ['qu', 'p', 2200, 1.4, 0.025, 0.5], ['ng', 'v', 0, 0, 0.06, 0],
  ['s', 'f', 6500, 1.6, 0.09, 0.5], ['ß', 'f', 6500, 1.6, 0.09, 0.5], ['z', 'f', 6000, 1.4, 0.08, 0.45],
  ['x', 'f', 6000, 1.4, 0.08, 0.4], ['c', 'p', 2200, 1.4, 0.025, 0.5], ['k', 'p', 2200, 1.4, 0.025, 0.5],
  ['g', 'p', 2000, 1.2, 0.02, 0.3], ['t', 'p', 4500, 0.9, 0.018, 0.6], ['d', 'p', 3500, 0.9, 0.015, 0.35],
  ['p', 'p', 900, 0.9, 0.015, 0.45], ['b', 'p', 700, 0.9, 0.012, 0.3], ['f', 'f', 4500, 0.5, 0.07, 0.22],
  ['v', 'f', 4500, 0.5, 0.06, 0.15], ['h', 'f', 1600, 0.4, 0.05, 0.18], ['w', 'v', 0, 0, 0.05, 0],
  ['m', 'v', 0, 0, 0.06, 0], ['n', 'v', 0, 0, 0.06, 0], ['l', 'v', 0, 0, 0.05, 0], ['j', 'v', 0, 0, 0.04, 0],
  ['y', 'v', 0, 0, 0.04, 0], ['r', 'r', 0, 0, 0.05, 0],
];
const SUNG_VOWELS = /[aeiouyäöüéèêëàâáíîïóôúûœæ]+/g;
const phonesOf = (letters) => {
  const out = [];
  for (let i = 0; i < letters.length;) {
    const ph = PHONES.find(([sp]) => letters.startsWith(sp, i));
    if (!ph) i++;
    else {
      out.push(ph);
      i += ph[0].length;
    }
  }
  return out;
};
/** A sung syllable's consonants: those before its first vowel (onset) and after its last (coda). */
export function syllableParts(syl) {
  const t = (syl ?? '').toLowerCase();
  const runs = [...t.matchAll(SUNG_VOWELS)];
  if (!runs.length) return { onset: phonesOf(t), coda: [] };
  const first = runs[0], last = runs[runs.length - 1];
  // the y of "you" and the u of "quel" are consonants: a vowel follows them. Alone, as in Ky-rie, a y is the vowel
  const glide = first[0].length > 1 && (first[0][0] === 'y' || (first[0][0] === 'u' && t[first.index - 1] === 'q')) ? 1 : 0;
  return { onset: phonesOf(t.slice(0, first.index + glide)), coda: phonesOf(t.slice(last.index + last[0].length)) };
}
/**
 * The vowel a note is sung on: the score's a, e, i, o or u, or the ö or ü its syllable has. German may write them oe and
 * ue (schoen, fuer), where a consonant follows; "blue", "goes" and "quel" are something else.
 */
export function vowelFor(ev, plain) {
  const syl = ev.syl ?? '';
  if (/ö|œ|oe(?=[^\Waeiousy])/.test(syl)) return 'ö';
  if (/ü|(?<![qg])ue(?=[^\Waeiouy])/.test(syl)) return 'ü';
  return ev.vowel ?? plain;
}

const voiced = (ph) => ph[1] === 'v' || ph[1] === 'r', length = (list) => list.reduce((a, ph) => a + ph[4], 0);
/**
 * A syllable around a note of `dur` seconds: { early, lead, ends, gate(t), noises }. The voice starts `early` seconds
 * before the beat, for a voiced consonant, and stops at `ends`; `lead` is when the first consonant starts, before the
 * beat; `gate` is how open the mouth is (0 to 1) at t seconds from the voice's start; `noises` are the hisses and bursts,
 * [phone, seconds from the beat]. Held over several notes, it has its first consonants on the first (`part: 'start'`) and
 * its last ones on the last (`'end'`).
 */
export function syllable(syl, dur, part = null) {
  const whole = syllableParts(syl), onset = part === 'end' ? [] : whole.onset, coda = part === 'start' ? [] : whole.coda, noises = [];
  const lastNoise = onset.findLastIndex((ph) => !voiced(ph)), humming = onset.slice(lastNoise + 1), early = Math.min(length(humming), 0.12), tap = humming.some((ph) => ph[1] === 'r');
  const lead = early + length(onset.slice(0, lastNoise + 1));
  let at = -lead;
  for (const ph of onset.slice(0, lastNoise + 1)) {
    if (!voiced(ph)) noises.push([ph, at]);
    at += ph[4];
  }
  const shut = coda.filter((ph) => !voiced(ph)), hum = Math.min(0.3 * dur, length(coda.filter(voiced))), ends = Math.max(0.4 * dur, dur - Math.min(length(shut), 0.3 * dur));
  at = ends;
  for (const ph of shut) {
    noises.push([ph, at]);
    at += ph[4];
  }
  return {
    early, lead, ends, noises,
    gate(t) {
      let g = 1;
      if (t < early) g = 0.3 + 0.25 * (t / early) * (tap ? 1 + 0.7 * cos(TAU * 25 * t) : 1);
      else if (early && t < early + 0.03) g = 0.55 + (0.45 * (t - early)) / 0.03;
      const left = early + ends - t;
      if (hum && left < hum) g *= 0.4 + 0.6 * Math.max(0, 1 - (hum - left) / 0.04);
      return g;
    },
  };
}
/** Add a syllable's hisses and bursts to a part: `amp` is how loud its vowel is, `i0` the sample of its beat. */
export function consonants(noises, out, i0, amp, seed) {
  const r = rng(seed ^ 0x5bd1e995);
  for (const [[, kind, fc, q, dur, level], at] of noises) {
    const bp = new Biquad('bp', fc, q), m = Math.round(dur * SR), i1 = i0 + Math.round(at * SR), side = 0.1 * (r() - 0.5);
    for (let s = 0; s < m; s++) {
      const x = s / m, env = kind === 'p' ? exp(-x * 5) : Math.min(1, x / 0.2) * Math.min(1, (1 - x) / 0.25);
      const y = bp.tick(r() * 2 - 1) * env * level * amp, i = i1 + s;
      if (i < 0 || i >= out.L.length) continue;
      out.L[i] += y * (1 + side);
      out.R[i] += y * (1 - side);
    }
  }
}
