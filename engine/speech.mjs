// speech.mjs: a vocal tract that says words. Nothing is recorded: a pulse for the vocal folds and noise for the breath
// run through resonators set where the tongue, the lips and the size of the head put them, after Klatt's synthesizer
// (JASA 67:971, 1980) and the published rules of MITalk (Allen, Hunnicutt and Klatt, From Text to Speech, 1987).
//
//   utter(words, voice, { rate, emotion, seed })   words from spelling.mjs, as { y, seconds, words: [{ t, dur }] }
//
// How a sentence is made: each sound has a target for the first three resonances, a length and a loudness. Rules
// stretch and shrink the lengths by stress and place, bend each resonance from one target to the next the way the
// tongue moves, and draw the pitch. Hisses and bursts are separate events of filtered noise. The tables below started from
// the published values and were moved, by at most a tenth in pitch and a quarter in length, to where a speech recogniser
// follows 88 sentences written for it best. It then followed sixty others better too, and so did a second recogniser.
import { exp, sin, cos, naturalLog } from './math.mjs';
import { pow, SR, TAU, rng, db, clamp } from './dsp.mjs';

const FS = SR / 2; // the tract is modelled up to 11 kHz, where its resonances are known, and doubled at the end
const FRAME = 0.005; // seconds between points of the tracks

// ---------------------------------------------------------------------------------------------------------------
// The sounds of English. Vowels: resonances (Hz) at the start and at the end (0: the same), their widths, level (dB),
// shortest and usual length (ms), and for one that moves, how long the move takes (ms) and where its middle is (%)
// ---------------------------------------------------------------------------------------------------------------
const VOWELS = {
  AA: [[640, 1160, 2380], 0, [130, 70, 160], -1.5, 100, 300, 0, 80], AE: [[620, 1520, 2430], [680, 1420, 2470], [70, 130, 300], -3, 80, 260, 120, 75],
  AH: [[620, 1220, 2550], 0, [80, 50, 140], -1, 60, 140, 0, 0], AO: [[570, 900, 2440], [600, 950, 2730], [90, 100, 80], -2, 100, 300, 90, 95],
  AW: [[670, 1350, 2550], [440, 990, 2350], [80, 70, 110], -3, 100, 260, 85, 80], AX: [[580, 1260, 2470], 0, [80, 50, 140], 0, 60, 135, 0, 0],
  AY: [[720, 1140, 2550], [440, 1880, 2380], [100, 120, 200], -4.7, 150, 250, 80, 55], EH: [[530, 1680, 2630], [620, 1530, 2410], [60, 90, 200], 1, 70, 150, 85, 70],
  ER: [[470, 1270, 1620], [420, 1310, 1540], [100, 60, 110], 2, 80, 180, 180, 50], EY: [[500, 1720, 2400], [350, 2200, 2600], [70, 100, 200], -1, 100, 190, 140, 55],
  IH: [[400, 1800, 2670], [470, 1600, 2600], [50, 100, 140], 0, 40, 150, 90, 65], IX: [[420, 1680, 2520], 0, [50, 100, 140], 0, 60, 100, 0, 0],
  IY: [[330, 2200, 2820], [290, 2070, 3130], [50, 200, 400], 1.5, 55, 135, 200, 45], OW: [[540, 1200, 2300], [450, 900, 2420], [80, 70, 70], 0, 80, 220, 150, 50],
  OY: [[500, 880, 2280], [380, 1820, 2450], [80, 120, 160], 2, 150, 315, 105, 80], UH: [[450, 1100, 2350], [460, 1240, 2390], [80, 100, 80], 3, 60, 180, 90, 65],
  UW: [[350, 1250, 2310], [350, 860, 2310], [65, 110, 140], 4, 70, 210, 140, 55], YU: [[280, 1900, 2840], [330, 1100, 2100], [70, 160, 220], 4, 150, 230, 100, 45],
  // before an r: bar, bear, beer, boar, poor
  AAR: [[710, 1170, 2260], [480, 1330, 1730], [60, 60, 110], -1.5, 120, 230, 155, 40], EHR: [[480, 1730, 2400], [450, 1430, 1620], [60, 80, 140], 0, 130, 270, 100, 50],
  IHR: [[300, 1740, 3170], [460, 1630, 1600], [70, 80, 120], -1.5, 100, 305, 70, 60], AOR: [[550, 820, 2200], [490, 1300, 1500], [60, 60, 60], 0, 130, 195, 110, 60],
  UHR: [[360, 800, 2000], [390, 1150, 1500], [60, 60, 80], 0, 110, 230, 150, 50],
};
// Consonants: kind (g glide, l and r liquids, n nasal, f fricative, s stop, a affricate, h breath), voiced, place (l lips,
// d teeth, a ridge, t palate, k soft palate), resonances, widths, lengths [shortest, usual], then what only some have:
// av their level (dB), tc how long the tongue takes to leave (ms), bu the burst (ms)
const CONSONANTS = {
  W: ['g', 1, 'l', [320, 630, 2200], [60, 80, 70], [60, 90], { av: -7 }], Y: ['g', 1, 't', [250, 2150, 2900], [40, 220, 400], [40, 70], { av: -8.5 }],
  R: ['r', 1, 'r', [330, 1110, 1380], [70, 100, 120], [30, 100], { av: -2.5 }], RX: ['r', 1, 'r', [460, 1260, 1560], [60, 60, 70], [70, 80], { av: -3 }],
  L: ['l', 1, 'a', [360, 1100, 2710], [80, 120, 110], [40, 80], { av: -5 }], LX: ['l', 1, 'a', [450, 880, 2850], [65, 60, 80], [70, 110], { av: -1.5 }],
  HH: ['h', 0, 'h', null, [300, 160, 300], [20, 100], {}],
  M: ['n', 1, 'l', [400, 1200, 2250], [80, 180, 140], [65, 95], { av: -1, tc: 60 }], N: ['n', 1, 'a', [390, 1500, 2500], [60, 280, 270], [55, 75], { av: 1.7, tc: 65 }],
  NG: ['n', 1, 'k', [420, 1710, 2250], [50, 330, 150], [60, 105], { av: -2, tc: 80 }],
  F: ['f', 0, 'l', [400, 1130, 2100], [225, 120, 175], [80, 115], { tc: 60 }], V: ['f', 1, 'l', [320, 1130, 2100], [55, 95, 125], [50, 95], { tc: 60 }],
  TH: ['f', 0, 'd', [400, 1150, 2700], [225, 95, 200], [60, 80], { tc: 80 }], DH: ['f', 1, 'd', [300, 1150, 2700], [60, 95, 185], [30, 50], { tc: 80 }],
  S: ['f', 0, 'a', [400, 1400, 2700], [200, 95, 220], [60, 105], { tc: 80 }], Z: ['f', 1, 'a', [300, 1530, 2570], [70, 85, 190], [45, 85], { tc: 80 }],
  SH: ['f', 0, 't', [400, 1650, 2400], [200, 110, 280], [80, 105], { tc: 100 }], ZH: ['f', 1, 't', [300, 1650, 2630], [220, 140, 250], [40, 70], { tc: 100 }],
  P: ['s', 0, 'l', [300, 900, 2100], [300, 190, 185], [50, 115], { tc: 55, bu: 5 }], B: ['s', 1, 'l', [200, 900, 2000], [65, 90, 125], [60, 75], { tc: 60, bu: 5 }],
  T: ['s', 0, 'a', [290, 1470, 2700], [300, 180, 220], [50, 65], { tc: 80, bu: 15 }], D: ['s', 1, 'a', [200, 1470, 2700], [70, 115, 180], [50, 65], { tc: 65, bu: 10 }],
  DX: ['s', 1, 'a', [190, 1600, 2700], [120, 140, 250], [20, 20], { av: -16, tc: 40, bu: 0 }],
  K: ['s', 0, 'k', [350, 1600, 1900], [280, 220, 250], [60, 70], { tc: 70, bu: 25 }], G: ['s', 1, 'k', [250, 1600, 1900], [70, 145, 190], [60, 70], { tc: 70, bu: 20 }],
  CH: ['a', 0, 't', [290, 1700, 2520], [200, 110, 270], [90, 145], { tc: 100, bu: 75 }], JH: ['a', 1, 't', [200, 1700, 2400], [50, 110, 270], [80, 115], { tc: 100, bu: 55 }],
};
export const PHONES = { SIL: { k: '-', v: 0, d: [0, 0] } };
for (const [n, [F, G, B, av, min, usual, move, mid]] of Object.entries(VOWELS)) PHONES[n] = { k: 'v', v: 1, F, G: G || F, B, av, d: [min, usual], move, mid };
for (const [n, [k, v, p, F, B, d, more]] of Object.entries(CONSONANTS)) PHONES[n] = { k, v, p, F, B, d, ...more };
// The noise of each: its level beside a stressed vowel (dB), then bands [Hz, width, dB]. A k or a g bursts where the vowel is
const NOISE = {
  F: [-26, [1600, 2500, -6], [7500, 7000, 0]], V: [-25.6, [1400, 2500, -6], [7000, 7000, 0]], TH: [-26, [1800, 2500, -8], [7000, 5000, 0]], DH: [-28, [1900, 2500, -8], [6500, 5000, 0]],
  S: [-9, [4000, 900, -9], [5300, 1200, -2], [7600, 2600, 0]], Z: [-15, [4300, 900, -10], [5300, 1200, -3], [7600, 2600, 0]],
  SH: [-9, [2400, 400, -3], [3600, 900, 0], [6000, 3000, -1]], ZH: [-11, [2400, 400, -3], [3200, 900, 0], [6000, 3000, -3]],
  CH: [-4, [2800, 450, -2], [3200, 1000, 0], [6000, 3000, 0]], JH: [-10, [2800, 450, -2], [3100, 1000, 0], [6000, 3000, -3]],
  T: [-7, [4000, 1100, 0], [6500, 3000, 0], [2000, 1500, -9]], D: [-17, [3800, 1200, 0], [6000, 3000, -3], [1800, 1500, -9]],
  P: [-13, [1000, 1500, 0], [3500, 4000, -2]], B: [-19, [800, 1200, 0], [2800, 4000, -5]], K: [-6], G: [-13],
};
const is = (kinds) => (p) => !!p && kinds.includes(p.k);
const vowel = is('v'), sonorant = is('vglrn'), noisy = is('fsa'), stop = is('sa'), nasal = is('n'), liquid = is('glr');
const HIGH = new Set(['IY', 'IH', 'IX', 'UH', 'UW', 'YU', 'IHR', 'UHR', 'EY']), FRONT = new Set(['AE', 'EH', 'EHR', 'EY', 'IH', 'IX', 'IHR', 'IY', 'YU']);
const ROUND = new Set(['AO', 'OW', 'AOR', 'OY', 'UH', 'UW', 'W', 'YU', 'UHR']);

/**
 * Speaking voices: f0 (Hz), size (of the head's resonances: 1 a man, 1.17 a woman, 1.33 a child), rd (0.5 pressed, 1 plain,
 * 2.4 breathy), bright, breath (dB under the voice), range (how far the pitch moves), and `tremble` [Hz, semitones],
 * `growl` [Hz, depth], `flat` (a machine's: no waver at all).
 */
export const SPEAKERS = {
  man: { f0: 110, size: 1, rd: 0.8, bright: 12, breath: -34, range: 1 },
  woman: { f0: 205, size: 1.17, rd: 0.9, bright: 9, breath: -30, range: 1.1 },
  child: { f0: 290, size: 1.33, rd: 0.95, bright: 8, breath: -28, range: 1.2 },
};

// ---------------------------------------------------------------------------------------------------------------
// From words to timed sounds
// ---------------------------------------------------------------------------------------------------------------
/** The sounds of a sentence, with stress, place in the word and length (ms). Words as spelling.mjs gives them (`stretch`: drawn out). */
function layOut(words, rate) {
  const seg = [];
  words.forEach((w, wi) => {
    const vowels = w.phones.filter(([n]) => vowel(PHONES[n])).length;
    let vi = 0;
    w.phones.forEach(([n, stress], k) => {
      const v = vowel(PHONES[n]);
      seg.push({ n, stress: v ? stress ?? 0 : null, w: wi, first: k === 0, vowels, vi: v ? vi++ : vi, small: w.small, stretch: w.stretch ?? 1 });
    });
    if (w.end) seg.push({ n: 'SIL', w: wi, pause: w.end });
  });
  const same = (a, b) => b && b.n !== 'SIL' && b.w === a.w;
  // a consonant belongs to the vowel after it when it opens its syllable
  seg.forEach((s, i) => {
    if (s.n === 'SIL' || s.stress !== null) return;
    let j = i;
    while (same(s, seg[j + 1]) && seg[j + 1].stress === null) j++;
    s.onset = same(s, seg[j + 1]) && j - i <= 1;
    s.strong = s.onset && seg[j + 1].stress > 0;
  });
  // the l of "ball" is darker than that of "lap", and the t of "water" is a tap
  seg.forEach((s, i) => {
    const a = seg[i - 1], b = seg[i + 1];
    if (s.n === 'L' && a?.stress != null && !(same(s, b) && b.stress > 0)) s.n = 'LX';
    if ((s.n === 'T' || s.n === 'D') && a && b && (a.stress != null || a.n === 'R' || a.n === 'RX') && b.stress === 0 && !s.first) s.n = 'DX';
  });
  // the last syllable before a pause is drawn out
  let last = false;
  for (let i = seg.length - 1; i >= 0; i--) {
    if (seg[i].n === 'SIL') last = true;
    else {
      seg[i].final = last;
      if (seg[i].stress != null) last = false;
    }
  }
  seg.forEach((s, i) => {
    if (s.n === 'SIL') {
      s.ms = ({ ',': 220, ';': 300, '.': 400, '?': 400, '!': 350 }[s.pause] ?? 300) / rate;
      return;
    }
    const p = PHONES[s.n], a = seg[i - 1], b = seg[i + 1], v = s.stress != null, stress = v ? s.stress : s.strong ? 1 : 0;
    let [min, usual] = p.d, f = s.final ? 1.55 : 1;
    if (s.final && !v && 'nlr'.includes(p.k)) usual += 55;
    if (v && !s.final) f *= 0.81;
    if (v && s.vi < s.vowels - 1) f *= 1.02;
    if (v && s.vowels > 1) f *= 0.8;
    if (!v && !s.first) f *= 1.02;
    if (stress === 0) min *= v ? 0.5 : 0.8;
    if (stress !== 1) f *= v ? (s.vi > 0 && s.vi < s.vowels - 1 ? 0.5 : 0.63) : liquid(p) && s.onset ? 0.6 : 0.85;
    if (v) {
      // a vowel is long before a voiced sound and at a word's end, and short before p, t and k
      let k = 1.2;
      if (same(s, b)) {
        const q = PHONES[b.n], q2 = same(s, seg[i + 2]) ? PHONES[seg[i + 2].n] : null, o = sonorant(q) && !vowel(q) && noisy(q2) ? q2 : q;
        k = o.k === 'f' && o.v ? 1.6 : stop(o) ? (o.v ? 1.2 : 0.7) : nasal(o) ? 0.85 : 1;
      }
      f *= s.final ? k : 0.7 + 0.3 * k;
      if (b?.stress != null) f *= 1.2;
      if (a?.stress != null) f *= 0.7;
    } else {
      const ca = a && a.n !== 'SIL' && a.stress == null, cb = b && b.n !== 'SIL' && b.stress == null;
      if (ca && cb) f *= 0.65;
      else if (ca || cb) f *= 0.8;
    }
    s.ms = Math.max(20, ((usual - min) * f + min + (v && s.stress > 0 && a && ['P', 'T', 'K', 'CH'].includes(a.n) ? 25 : 0)) / rate);
    if (v ? s.stress > 0 : !s.vowels && !stop(p) && !same(s, b)) s.ms *= s.stretch; // Nooo! Shhh!
  });
  return seg;
}

/** The pitch (Hz) at each frame: a slow fall, a plateau from the first stress to the last, a push on each, and an end. */
function melody(seg, n, V, E) {
  const want = new Float64Array(n), at = (t) => clamp(Math.round(t / FRAME), 0, n - 1), phrases = [], R = V.range * (E.range ?? 1);
  let cur = [], sentence = 0;
  for (const s of seg) {
    if (s.n === 'SIL') {
      if (cur.length) phrases.push([cur, s.pause]);
      cur = [];
    } else cur.push(s);
  }
  if (cur.length) phrases.push([cur, '.']);
  const add = (t0, t1, f) => { for (let i = at(t0); i <= at(t1); i++) want[i] += typeof f === 'number' ? f : f(i * FRAME); };
  for (const [s, end] of phrases) {
    const z = s.at(-1), t0 = s[0].t, t1 = z.t + z.ms / 1000, content = s.filter((x) => x.stress > 0 && !x.small);
    const strong = content.length ? content : s.filter((x) => x.stress > 0), excited = end === '!' ? 1.35 : 1;
    add(t0, t1, (t) => (1.3 - 2.6 * Math.min(1, (t - sentence) / 1.25)) * 0.7 * R);
    if (strong.length) {
      const last = strong.at(-1), top = last.t + last.ms * (last === s.filter((x) => x.stress != null).at(-1) ? 0.00045 : 0.0008);
      add(strong[0].t - 0.03, top, 2.4 * R * excited);
      strong.forEach((x, k) => {
        const a = x === last ? x.t - 0.05 : x.t - 0.01;
        add(a, a + 0.15, 4.2 * R * excited * (x.stress === 2 ? 0.5 : 1) * pow(0.85, Math.min(3, k)) * (x === last && strong.length > 1 ? 0.8 : 1));
      });
      if (end === '?') add(top, t1 + 0.1, (t) => 7 * R * Math.min(1, (t - top) / Math.max(0.08, t1 - top)));
      else if (end === ',') add(t1 - 0.12, t1 + 0.05, 2 * R);
      else add(top, t1 + 0.1, -3.2 * (E.fall ?? 1) * R);
    }
    if (end !== ',') sentence = t1 + 0.3;
  }
  const k = 1 - exp(-FRAME / 0.045), f0 = new Float64Array(n);
  let a = want[0], b = want[0];
  for (let i = 0; i < n; i++) {
    a += (want[i] - a) * k;
    b += (a - b) * k;
    const shake = V.tremble || E.tremble ? sin(TAU * (E.tremble ?? V.tremble)[0] * i * FRAME) * (E.tremble ?? V.tremble)[1] : 0;
    f0[i] = V.f0 * pow(2, (b + (E.shift ?? 0) + shake) / 12);
  }
  return f0;
}

/** Where the resonances are at the moment one sound becomes the next: x and y are the first's end and the second's start. */
function meet(a, b, x, y) {
  const A = PHONES[a.n], B = PHONES[b.n], held = stop(A) || nasal(A) ? a : stop(B) || nasal(B) ? b : null;
  const S = held && PHONES[held.n], open = held === a ? b : a, O = held === a ? B : A;
  if (held && !stop(O) && !nasal(O)) {
    // beside a stop or a nasal the place of its closure settles them, whatever the vowel
    const to = held === a ? y : x, own = held === a ? x : y, front = FRONT.has(open.n) || O.p === 't', nose = nasal(S), r = O.k === 'r' || open.n === 'ER';
    const f1 = nose ? to[0] : 0.5 * to[0] + 0.5 * own[0];
    let f2, f3;
    if (S.p === 'l') {
      const w = front ? (nose ? 0.55 : 0.65) : 0.2;
      f2 = w * to[1] + (1 - w) * 900;
      f3 = r ? 0.2 * to[2] + 1360 : front ? 0.2 * to[2] + 1680 : 0.7 * to[2] + 630;
    } else if (S.p === 'a') {
      f2 = open.n === 'W' ? 1200 : O.k === 'l' ? 1100 : 1120 + 0.38 * to[1];
      f3 = open.n === 'W' ? 2050 : r ? 2100 : 2620;
    } else if (S.p === 't') {
      f2 = 0.2 * to[1] + 1360;
      f3 = 0.3 * to[2] + 1680;
    } else {
      if (r) [f2, f3] = [open.n === 'ER' ? 1350 : 1100, 1500];
      else if (front) [f2, f3] = [['IY', 'IH', 'Y'].includes(open.n) ? 2200 : 1950, 2800];
      else {
        f2 = ROUND.has(open.n) || O.k === 'g' || O.k === 'l' ? 986 + 0.42 * to[1] : 1600;
        f3 = Math.max(f2 + 450, 2000);
      }
      if (nose) [f2, f3] = [(f2 + to[1]) / 2, (f3 + to[2]) / 2];
    }
    return [f1, f2, f3];
  }
  const kind = (p) => (vowel(p) ? 0 : stop(p) || nasal(p) ? 1 : p.k === 'f' ? 2 : 3);
  const share = [[50, 35, 50, 75], [65, 50, 50, 65], [50, 50, 50, 75], [25, 35, 25, 50]][kind(A)][kind(B)] / 100;
  const out = x.map((v, i) => v + (y[i] - v) * share);
  if (A.p === 't' && A.k === 'f') out[1] = 0.2 * y[1] + 0.8 * x[1];
  return out;
}

/** Everything the tract does, frame by frame, and the noises, for timed sounds. */
function gestures(seg, V, E) {
  let t = 0.06;
  for (const s of seg) {
    s.t = t;
    t += s.ms / 1000;
  }
  const n = Math.ceil((t + 0.12) / FRAME), flat = (v) => new Float64Array(n).fill(v), fr = (x) => clamp(Math.round(x / FRAME), 0, n - 1);
  const f4 = V.f4 ?? 3400;
  const K = {
    n, f0: melody(seg, n, V, E), voice: flat(-99), breath: flat(-99), rd: flat(V.rd * (E.rd ?? 1)), dull: flat(0), nose: flat(270),
    F: [flat(500), flat(1450), flat(2450), flat(f4)], B: [flat(90), flat(110), flat(170), flat(V.b4 ?? 160)],
  };
  const line = (T, t0, v0, t1, v1) => {
    const a = fr(t0), b = fr(t1);
    for (let i = a; i <= b; i++) T[i] = b === a ? v1 : v0 + ((v1 - v0) * (i - a)) / (b - a);
  };
  const set = (T, t0, t1, v) => { for (let i = fr(t0); i < fr(t1); i++) T[i] = v; };

  // where each sound is going: a short vowel does not get there, and an r or an l leans to what follows
  const goal = seg.map((s, i) => {
    const p = PHONES[s.n], next = PHONES[seg[i + 1]?.n];
    if (p.k === '-') return null;
    if (p.k === 'h') return { a: [...(next?.F ?? [500, 1450, 2450])], b: [...(next?.F ?? [500, 1450, 2450])] };
    let a = [...p.F], b = [...(p.G ?? p.F)];
    if (vowel(p)) {
      const miss = exp(-s.ms / 60), drift = (F) => F.map((v, k) => v + ([490, 1450, 2500][k] - v) * (s.n === 'ER' && k > 0 ? 0 : miss));
      a = drift(a);
      b = drift(b);
    }
    if (s.n === 'R' && next?.F) {
      a[1] = b[1] = 0.75 * p.F[1] + 0.25 * next.F[1];
      a[2] = b[2] = a[1] + 320;
    }
    if (s.n === 'L' && next?.F) a[1] = b[1] = 0.9 * p.F[1] + 0.1 * next.F[1];
    return { a, b };
  });
  seg.forEach((s, i) => {
    const g = goal[i], p = PHONES[s.n], t0 = s.t, d = s.ms / 1000, t1 = t0 + d;
    if (!g) { // a silence keeps its neighbour's shape
      const q = goal[i - 1] ?? goal[i + 1];
      if (q) for (let k = 0; k < 3; k++) line(K.F[k], t0, q.b[k], t1, q.b[k]);
      return;
    }
    for (let k = 0; k < 3; k++) {
      if (p.move) {
        const c = t0 + (d * p.mid) / 100, w = Math.min(p.move * 0.0005 * (1 + s.ms / 225), d * 0.6), x = Math.max(t0, c - w), y = Math.min(t1, c + w);
        line(K.F[k], t0, g.a[k], x, g.a[k]);
        line(K.F[k], x, g.a[k], y, g.b[k]);
        line(K.F[k], y, g.b[k], t1, g.b[k]);
      } else line(K.F[k], t0, g.a[k], t1, g.b[k]);
      line(K.B[k], t0, p.B[k], t1, p.B[k]);
    }
    if (nasal(p)) line(K.nose, t0, 450, t1, 450);
    if (ROUND.has(s.n)) line(K.F[3], t0, f4 - 100, t1, f4 - 100);
  });
  // the moves from one to the next
  for (let i = 1; i < seg.length; i++) {
    const a = seg[i - 1], b = seg[i], A = PHONES[a.n], B = PHONES[b.n], bt = b.t;
    if (!goal[i - 1] || !goal[i]) continue;
    const mid = A.k === 'h' ? [...goal[i].a] : B.k === 'h' ? [...goal[i - 1].b] : meet(a, b, goal[i - 1].b, goal[i].a);
    if (stop(B) && !B.v && vowel(A)) mid[0] = 0.25 * B.F[0] + 0.75 * goal[i - 1].b[0];
    let out = stop(B) || nasal(B) ? (B.tc ?? 80) / 1000 : 0.072, back = stop(A) || nasal(A) ? (A.tc ?? 80) / 1000 : 0.067;
    if (liquid(A)) back = 0.075;
    if (liquid(B)) out = 0.07;
    if ((stop(B) || nasal(B)) && HIGH.has(a.n)) out = 0.03; // from a high vowel the tongue is nearly there
    back = Math.min(back, (b.ms / 1000) * 0.75);
    out = Math.min(out, (a.ms / 1000) * 0.6);
    for (let k = 0; k < 3; k++) {
      const T = K.F[k], W = K.B[k], i0 = fr(bt), e = fr(bt + (k === 0 && stop(A) ? Math.min(back, 0.045) : back)), s0 = fr(bt - (k === 0 && stop(B) ? Math.min(out, 0.045) : out));
      const left = T[s0], right = T[e];
      for (let j = s0; j < i0; j++) T[j] = left + ((mid[k] - left) * (j - s0)) / Math.max(1, i0 - s0);
      for (let j = i0; j <= e; j++) T[j] = mid[k] + ((right - mid[k]) * (j - i0)) / Math.max(1, e - i0);
      if (k === 0) { // the first resonance is low inside a closure, and jumps as it opens
        if (stop(A) || nasal(A)) for (let j = fr(a.t + (nasal(A) ? 0 : 0.02)); j < i0; j++) T[j] = A.F[0];
        if (nasal(B)) for (let j = i0; j < fr(bt + b.ms / 1000); j++) T[j] = B.F[0];
        if (stop(B)) for (let j = i0; j < fr(bt + b.ms / 1000); j++) T[j] = Math.max(B.F[0], mid[0] - (mid[0] - B.F[0]) * Math.min(1, (j - i0) / 3));
      }
      const x = W[s0], y = W[e], m = (x + y) / 2, sb = fr(bt - out * 0.4), eb = fr(bt + back * 0.5);
      for (let j = sb; j < i0; j++) W[j] = x + ((m - x) * (j - sb)) / Math.max(1, i0 - sb);
      for (let j = i0; j <= eb; j++) W[j] = m + ((y - m) * (j - i0)) / Math.max(1, eb - i0);
    }
    if (nasal(A) && vowel(B)) line(K.nose, bt, 450, Math.min(bt + 0.1, bt + b.ms / 1000), 270);
    if (nasal(B) && vowel(A)) line(K.nose, Math.max(a.t, bt - 0.1), 270, bt, 450);
  }
  for (let k = 1; k < 4; k++) for (let j = 0; j < n; j++) K.F[k][j] = Math.max(K.F[k][j], K.F[k - 1][j] + (k < 3 ? 200 : 250));

  // the voice, the breath and the noises
  const noises = [], crisp = E.crisp ?? 0;
  seg.forEach((s, i) => {
    const p = PHONES[s.n];
    if (p.k === '-') return;
    const t0 = s.t, d = s.ms / 1000, t1 = t0 + d, a = seg[i - 1], b = seg[i + 1], A = a && PHONES[a.n], B = b && PHONES[b.n];
    if (sonorant(p)) set(K.voice, t0, t1, (p.av ?? 0) + (s.stress === 0 ? -2.5 : s.stress === 2 ? -1 : 0) + (vowel(p) && s.small ? -1 : 0));
    if (p.k === 'h') {
      set(K.breath, t0 - 0.01, t1, -4);
      if (sonorant(A)) { // between vowels an h is a sigh, not a stop
        set(K.voice, t0, t1, -9);
        set(K.rd, t0, t1, 2.4);
        set(K.breath, t0, t1, -6);
      }
    }
    if (p.k === 'f') {
      const [level, ...bands] = NOISE[s.n];
      if (p.v) {
        set(K.voice, t0, t1, sonorant(A) && sonorant(B) ? -8 : -11);
        set(K.dull, t0, t1, 24);
        set(K.rd, t0, t1, 1.8);
      }
      noises.push({ t: t0 - 0.015, d: d + 0.02, level: level + crisp + (s.strong ? 0 : -2), bands, rise: 0.035, fall: 0.03, voiced: p.v });
    }
    if (!stop(p) || s.n === 'DX') return;
    const [level, ...own] = NOISE[s.n], burst = p.k === 'a' ? d * 0.6 : p.bu / 1000, opens = t1 - burst, silent = !B || B.k === '-';
    if (p.v) {
      const shut = Math.max(t0, opens);
      set(K.voice, t0, shut, A && A.k !== '-' && (sonorant(A) || A.v) ? -7 : -14);
      set(K.dull, t0, shut, 34);
      set(K.rd, t0, shut, 1.8);
    }
    if (p.k === 's' && B && stop(B) && !p.v && !B.v) return; // the first of two (act, apt) is not let go
    let bands = own;
    const near = silent ? a : b, N = near && PHONES[near.n];
    if (p.p === 'k') {
      const f2 = vowel(N) ? (FRONT.has(near.n) ? Math.max(2300, 0.5 * (N.F[1] + 2900)) : clamp(N.F[1] + 350, 1100, 2000)) : N?.k === 'l' ? 1400 : N?.k === 'r' ? 1500 : 1700;
      bands = [[f2, 380, 0], [f2 * 1.9, 1200, -9]];
    } else if (p.p === 'a' && N && (ROUND.has(near.n) || N.k === 'r')) bands = N.k === 'r' ? [[2700, 700, 0], [4000, 1500, -3]] : [[3000, 800, 0], [4500, 2000, -3]];
    const loud = level + (s.strong ? 0 : -3) + crisp;
    if (p.k === 'a') noises.push({ t: opens, d: burst + 0.015, level: loud, bands, rise: 0.006, fall: 0.03 });
    else noises.push({ t: opens, d: burst + 0.012, level: loud + 2, bands, burst: true });
    if (p.v && silent && B) { // a last b, d or g ends in a murmur
      set(K.voice, t1, t1 + 0.04, -13);
      set(K.rd, t1, t1 + 0.04, 1.6);
      line(K.F[0], t1, 300, t1 + 0.04, 450);
    }
    if (!p.v && p.k === 's' && (silent || sonorant(B))) {
      // a p, t or k is followed by breath before the voice comes in; not after an s (spin, star, sky)
      const puff = silent ? 0.045 : a?.n === 'S' && a.w === s.w ? 0.012 : s.strong ? (vowel(B) ? 0.050 : 0.06) : 0.022, wait = silent ? puff : Math.min(puff, (b.ms / 1000) * 0.6);
      if (b) b.waits = wait;
      set(K.breath, opens + burst * 0.5, t1 + wait, (s.strong ? -1 : -6) + (B?.k === 'r' && p.p === 'a' ? 7 : 0) - (silent ? 7 : 0));
      set(K.B[0], t1, t1 + wait, 220);
    }
  });
  for (const s of seg) if (s.waits) set(K.voice, s.t, s.t + s.waits, -99);
  for (let i = 0; i < n; i++) if (K.voice[i] > -50) K.breath[i] = Math.max(K.breath[i], K.voice[i] + V.breath + (E.breath ?? 0));
  // a voice falls off into breath at the end of a phrase
  seg.forEach((s, i) => {
    if (PHONES[s.n].k !== '-' || !i || !sonorant(PHONES[seg[i - 1].n])) return;
    const e = s.t, level = PHONES[seg[i - 1].n].av ?? 0;
    for (let j = fr(e - 0.09); j < fr(e + 0.05); j++) {
      const x = (j * FRAME - (e - 0.09)) / 0.14;
      K.breath[j] = Math.max(K.breath[j], -26 + 6 * Math.min(1, x * 2) - (x > 0.7 ? 60 * (x - 0.7) : 0));
      K.rd[j] = Math.max(K.rd[j], V.rd + 1.2 * x);
      K.voice[j] = j >= fr(e) ? level - (40 * (j * FRAME - e)) / 0.05 : K.voice[j] - 5 * x;
    }
  });
  // no level jumps: the voice climbs 5 dB a frame and falls 12, the breath 6 and 8
  for (let i = 1; i < n; i++) {
    const v = K.voice, h = K.breath, was = v[i - 1], up = v[i] - was;
    if (up > 5) v[i] = was < -60 ? Math.max(v[i] - 14, was + 5) : was + 5;
    else if (up < -12) v[i] = was - 12;
    if (h[i] > h[i - 1] + 6) h[i] = Math.max(h[i] - 24, h[i - 1] + 6);
    else if (h[i] < h[i - 1] - 8) h[i] = h[i - 1] - 8;
    K.dull[i] = clamp(K.dull[i], K.dull[i - 1] - 8, K.dull[i - 1] + 8);
  }
  seg.forEach((s, i) => {
    const p = PHONES[s.n];
    if (!noisy(p) || p.v || !i) return;
    const a = fr(s.t);
    if (a > 1) K.voice[a - 1] = Math.min(K.voice[a - 1], K.voice[a - 2] - 5);
    for (let j = a; j < fr(s.t + s.ms / 1000); j++) K.voice[j] = -99;
  });
  for (let i = 0; i < n; i++) if (K.voice[i] < -45) K.voice[i] = -99;
  return { K, noises };
}

// ---------------------------------------------------------------------------------------------------------------
// The tract
// ---------------------------------------------------------------------------------------------------------------
const resonator = (o, F, B) => {
  const r = exp((-Math.PI * B) / FS);
  o.c = -r * r;
  o.b = 2 * r * cos((TAU * F) / FS);
  o.a = 1 - o.b - o.c;
  return o;
};
const still = () => ({ a: 1, b: 0, c: 0, y1: 0, y2: 0 });

/** The voiced part and the breath: a glottal pulse through the resonances in series. Returns { y, open }. */
function tract(K, V, seed) {
  const { size = 1, flutter = 25, jitter = 0.004, shimmer = 0.03, growl = null, bright = 12, flat: machine = false } = V, wide = Math.max(1, Math.sqrt(size));
  const N = Math.ceil(K.n * FRAME * FS), y = new Float64Array(N), open = new Float32Array(N), r = rng(seed), r2 = rng(seed ^ 0x9e3779b9);
  // the resonances above the fourth, up to the top: without them the rest come out dull
  const upper = [];
  for (let k = 5; k < 30; k++) {
    const F = (k === 5 ? 3950 : (k - 0.5) * 1000) * size;
    if (F > FS / 2 - 200) break;
    upper.push(resonator(still(), F, k === 5 ? 180 : 50 * (k - 1)));
  }
  const moving = [0, 1, 2, 3].map(still), to = {}, NOSE = 270 * Math.sqrt(size), pole = resonator(still(), NOSE, 100), zero = { a: 1, b: 0, c: 0, x1: 0, x2: 0 };
  const at = (T, x) => {
    const i = Math.min(K.n - 1, x | 0), b = T[Math.min(K.n - 1, i + 1)];
    return T[i] + (b - T[i]) * Math.min(1, x - i);
  };
  let ph = 1, dt = 0, part = 0.6, amp = 0, low = 0, low2 = 0, close = 1, on = false, gph = 0;
  const STEP = 32;
  for (let s0 = 0; s0 < N; s0 += STEP) {
    const t = s0 / FS, x = t / FRAME, x2 = (s0 + STEP) / FS / FRAME, end = Math.min(N, s0 + STEP);
    moving.forEach((q, k) => {
      resonator(to, Math.min(FS / 2 - 300, at(K.F[k], x2) * size), at(K.B[k], x2) * wide);
      if (s0 === 0) [q.b, q.c] = [to.b, to.c];
      // moved a little every sample: in steps they click
      q.db = (to.b - q.b) / STEP;
      q.dc = (to.c - q.c) / STEP;
    });
    resonator(to, Math.max(NOSE, at(K.nose, x) * Math.sqrt(size)), 100);
    [zero.a, zero.b, zero.c] = [1 / to.a, -to.b / to.a, -to.c / to.a];
    const voice = at(K.voice, x), level = voice > -50 ? db(voice) : 0, breath = db(at(K.breath, x)) * 0.035, f0 = at(K.f0, x), rd = at(K.rd, x);
    const g = db(-Math.max(0.01, at(K.dull, x))), q = (1 - g * g * cos((TAU * 3000) / FS)) / (1 - g * g), tilt = q - Math.sqrt(q * q - 1);
    for (let i = s0; i < end; i++) {
      let u = 0;
      if (ph >= 1) { // a new cycle: only here do pitch, shape and strength change
        if (level > 0) {
          const waver = machine ? 0 : (flutter / 5000) * (sin(TAU * 12.7 * t) + sin(TAU * 7.1 * t) + sin(TAU * 4.7 * t));
          const f = f0 * (1 + waver) * (1 + (machine ? 0 : jitter) * (r() * 2 - 1) * 2);
          dt = f / FS;
          part = Math.min(0.92, rd < 0.7 ? 0.25 + (rd - 0.3) * 0.6 : rd < 1.4 ? 0.49 + (rd - 0.7) * 0.36 : 0.74 + (rd - 1.4) * 0.25); // the share of the cycle the folds are open
          close = 1 - exp(-1 / Math.max(0.6, Math.max(0.002, (4.8 * rd - 1) / 100) / (dt * bright)));
          amp = level * (1 + (machine ? 0 : shimmer) * (r() * 2 - 1) * 2);
          if (growl) {
            gph += (TAU * growl[0]) / f;
            amp *= 1 - growl[1] * (0.5 + 0.5 * sin(gph + 0.6 * r()));
          }
          if (!on) ph = 0;
          else ph -= Math.floor(ph);
          on = true;
        } else [on, ph, dt, amp] = [false, 1, 0, 0];
      }
      open[i] = 1;
      if (on) {
        const z = ph / part, d = (ph - part) / dt;
        if (ph < part) u = amp * z * (2 - 3 * z);
        else open[i] = 0.5;
        // the folds slap shut: a step, spread over two samples so that it does not alias
        if (d >= 0 && d < 1) u -= amp * 0.5 * (1 - d) * (1 - d);
        else if (d < 0 && d > -1) u += amp * 0.5 * (1 + d) * (1 + d);
        ph += dt;
      }
      low += (u - low) * close;
      low2 = low * (1 - tilt) + low2 * tilt;
      let v = low2 + breath * (r2() + r2() + r2() - 1.5) * open[i];
      const z = zero.a * v + zero.b * zero.x1 + zero.c * zero.x2;
      zero.x2 = zero.x1;
      zero.x1 = v;
      v = pole.a * z + pole.b * pole.y1 + pole.c * pole.y2;
      pole.y2 = pole.y1;
      pole.y1 = v;
      for (const o of moving) {
        o.b += o.db;
        o.c += o.dc;
        v = (1 - o.b - o.c) * v + o.b * o.y1 + o.c * o.y2;
        o.y2 = o.y1;
        o.y1 = v;
      }
      for (const o of upper) {
        v = o.a * v + o.b * o.y1 + o.c * o.y2;
        o.y2 = o.y1;
        o.y1 = v;
      }
      y[i] = v;
    }
  }
  return { y, open };
}

/** The hisses and bursts, each as loud beside a stressed vowel (`ref`, its rms) as its sound is. */
function hiss(y, open, noises, ref, size, seed) {
  const r = rng(seed ^ 0x51ed270b);
  for (const { t, d, level, bands, rise = 0.03, fall = 0.03, burst, voiced } of noises) {
    const i0 = Math.max(0, Math.round(t * FS)), n = Math.round(d * FS);
    const qs = bands.map(([F, B, dB]) => {
      const o = resonator(still(), Math.min(FS / 2 - 400, F * pow(size, 0.8)), Math.min(6000, B * size));
      o.a = Math.sqrt(((1 + o.c) * ((1 - o.c) ** 2 - o.b * o.b)) / (1 - o.c)); // so that noise comes out as strong as it went in
      return { ...o, g: db(dB) };
    });
    const k = (ref * db(level)) / Math.sqrt(qs.reduce((a, q) => a + q.g * q.g, 0));
    for (let i = 0; i < n && i0 + i < y.length; i++) {
      const w = (r() + r() + r() - 1.5) * 2;
      let v = 0, sign = 1;
      for (const q of qs) {
        const o = q.a * w + q.b * q.y1 + q.c * q.y2;
        q.y2 = q.y1;
        q.y1 = o;
        v += o * q.g * sign;
        sign = -sign;
      }
      const e = burst ? Math.min(1, i / 8) * exp((-3 * i) / n)
        : db(-30 * (Math.max(0, 1 - i / (rise * FS)) + Math.max(0, 1 - (n - i) / (fall * FS)))) * Math.min(1, i / 40) * Math.min(1, (n - i) / 40);
      y[i0 + i] += v * e * k * (voiced ? 0.2 + 0.8 * open[i0 + i] : 1);
    }
  }
}

// Twice the rate: a low-pass at the old half rate, windowed, whose every second weight is zero
const HALF = Float64Array.from({ length: 24 }, (_, i) => {
  const x = i + 0.5, w = 0.42 + 0.5 * cos((Math.PI * x) / 24) + 0.08 * cos((TAU * x) / 24);
  return (sin(Math.PI * x) / (Math.PI * x)) * w;
});
function doubled(y) {
  const out = new Float32Array(2 * y.length);
  for (let i = 0; i < y.length; i++) {
    out[2 * i] = y[i];
    let v = 0;
    for (let k = 0; k < 24; k++) v += HALF[k] * ((y[i - k] ?? 0) + (y[i + 1 + k] ?? 0));
    out[2 * i + 1] = v;
  }
  return out;
}

/**
 * Say words (spelling.mjs's `wordsOf`) in a voice: a name in SPEAKERS or its settings. `rate` 1 is a clear announcer.
 * emotion: { shift (semitones), range, fall, rd, breath (dB), crisp (dB), tremble }. Returns { y, seconds, words }, at the
 * engine's rate, with when each word sounds.
 */
export function utter(words, voice = 'man', { rate = 1, emotion = {}, seed = 1 } = {}) {
  const V = { ...SPEAKERS.man, ...(typeof voice === 'string' ? Object.hasOwn(SPEAKERS, voice) && SPEAKERS[voice] : voice) }, seg = layOut(words, rate), { K, noises } = gestures(seg, V, emotion);
  const { y, open } = tract(K, V, seed);
  // how loud the stressed vowels are, or the light ones of a line that has no other
  let sum = 0, m = 0;
  for (const least of [1, 0]) for (const s of m ? [] : seg) if (s.stress >= least && s.stress !== null) for (let i = Math.round((s.t + s.ms * 0.0003) * FS); i < Math.round((s.t + s.ms * 0.0007) * FS); i++) {
    sum += y[i] * y[i];
    m++;
  }
  hiss(y, open, noises, Math.sqrt(sum / Math.max(1, m)) || 0.1, V.size, seed);
  const spans = words.map((_, i) => {
    const mine = seg.filter((s) => s.w === i && s.n !== 'SIL'), z = mine.at(-1);
    return mine.length ? { t: mine[0].t, dur: z.t + z.ms / 1000 - mine[0].t } : null;
  });
  return { y: doubled(y), seconds: (2 * y.length) / SR, words: spans };
}
