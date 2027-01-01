// hall.mjs: a concert hall by convolution. The hall's answer to a hand clap (its impulse response) is computed here from
// a few numbers, never recorded: a gap before the first sound returns, a swell as reflections pile up, then a dense
// decay that dies sooner the higher the frequency, different in each ear. Every sample of the music is multiplied into
// it by FFT. Being linear and steady, it gives the same samples whether a piece renders whole or window by window.
import { exp, sin, cos, naturalLog } from './math.mjs';
import { pow, SR, TAU, clamp } from './dsp.mjs';

// ---------------------------------------------------------------------------------------------------------------
// FFT, radix 4 with a radix-2 step where needed, on separate real and imaginary arrays. A convolution multiplies two
// spectra value by value and goes back, so it leaves them in the disorder they come out in: two trips through memory less
// ---------------------------------------------------------------------------------------------------------------
const PLANS = new Map();
function plan(n) {
  let p = PLANS.get(n);
  if (!p) {
    const c = new Float64Array(n), s = new Float64Array(n), rev = new Uint32Array(n), bits = 31 - Math.clz32(n), odd = bits & 1;
    for (let i = 0; i < n; i++) {
      c[i] = cos((TAU * i) / n);
      s[i] = -sin((TAU * i) / n);
      if (i) rev[i] = (rev[i >> 1] >>> 1) | ((i & 1) << (bits - 1));
    }
    // each pass has its rotations side by side, in the order it needs them: a quarter turn's blocks of q, three to a value
    const passes = [];
    for (let q = odd ? 2 : 1; q < n; q *= 4) {
      const turn = new Float64Array(6 * q), step = n / (4 * q);
      for (let k = 0; k < q; k++) for (let m = 1; m <= 3; m++) {
        turn[6 * k + 2 * m - 2] = c[m * k * step];
        turn[6 * k + 2 * m - 1] = s[m * k * step];
      }
      passes.push({ q, turn });
    }
    p = { rev, odd, passes };
    PLANS.set(n, p);
  }
  return p;
}
/** The transform of re + i im, in place. The inverse is the same with re and im exchanged (and divided by n). */
export function fft(re, im) {
  const { rev } = plan(re.length);
  for (let i = 0; i < rev.length; i++) {
    const j = rev[i];
    if (j > i) {
      let x = re[i]; re[i] = re[j]; re[j] = x;
      x = im[i]; im[i] = im[j]; im[j] = x;
    }
  }
  gather(re, im);
}

/** The transform of values in the order of `rev`, which come out in their own: fft() after its shuffle. */
function gather(re, im) {
  const n = re.length, { odd, passes } = plan(n);
  if (odd) pairs(re, im);
  for (const { q, turn } of passes) {
    // block by block, each within the cache, rather than every block once per rotation: the same butterflies
    for (let base = 0; base < n; base += 4 * q) {
      for (let k = 0, t = 0; k < q; k++, t += 6) {
        const c1 = turn[t], s1 = turn[t + 1], c2 = turn[t + 2], s2 = turn[t + 3], c3 = turn[t + 4], s3 = turn[t + 5];
        const a = base + k, b = a + q, d = b + q, e = d + q;
        const br = re[b] * c2 - im[b] * s2, bi = re[b] * s2 + im[b] * c2, dr = re[d] * c1 - im[d] * s1, di = re[d] * s1 + im[d] * c1;
        const er = re[e] * c3 - im[e] * s3, ei = re[e] * s3 + im[e] * c3;
        const xr = re[a] + br, xi = im[a] + bi, yr = re[a] - br, yi = im[a] - bi, ur = dr + er, ui = di + ei, vr = dr - er, vi = di - ei;
        re[a] = xr + ur; im[a] = xi + ui; re[d] = xr - ur; im[d] = xi - ui;
        re[b] = yr + vi; im[b] = yi - vr; re[e] = yr - vi; im[e] = yi + vr;
      }
    }
  }
}

/** The transform of values in their own order, which come out in the order of `rev`: gather() backwards. */
function scatter(re, im) {
  const n = re.length, { odd, passes } = plan(n);
  for (let i = passes.length - 1; i >= 0; i--) {
    const { q, turn } = passes[i];
    for (let base = 0; base < n; base += 4 * q) {
      for (let k = 0, t = 0; k < q; k++, t += 6) {
        const c1 = turn[t], s1 = turn[t + 1], c2 = turn[t + 2], s2 = turn[t + 3], c3 = turn[t + 4], s3 = turn[t + 5];
        const a = base + k, b = a + q, d = b + q, e = d + q;
        const xr = re[a] + re[d], xi = im[a] + im[d], yr = re[a] - re[d], yi = im[a] - im[d];
        const ur = re[b] + re[e], ui = im[b] + im[e], vr = re[b] - re[e], vi = im[b] - im[e];
        re[a] = xr + ur; im[a] = xi + ui;
        let pr = xr - ur, pi = xi - ui;
        re[b] = pr * c2 - pi * s2; im[b] = pr * s2 + pi * c2;
        pr = yr + vi; pi = yi - vr;
        re[d] = pr * c1 - pi * s1; im[d] = pr * s1 + pi * c1;
        pr = yr - vi; pi = yi + vr;
        re[e] = pr * c3 - pi * s3; im[e] = pr * s3 + pi * c3;
      }
    }
  }
  if (odd) pairs(re, im);
}
function pairs(re, im) {
  for (let i = 0; i < re.length; i += 2) {
    const xr = re[i + 1], xi = im[i + 1];
    re[i + 1] = re[i] - xr; im[i + 1] = im[i] - xi;
    re[i] += xr; im[i] += xi;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The impulse response
// ---------------------------------------------------------------------------------------------------------------
const noiseFrom = (seed) => {
  let z = seed >>> 0;
  return () => {
    z = (z + 0x6d2b79f5) >>> 0;
    let t = z;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
};
/** Seconds to fall 60 dB at frequency f: `rt60` in the middle, longer below, and shorter above as air and seats absorb. */
const decayAt = (f, { rt60, bass, hf }) => {
  const low = rt60 * (1 + (bass - 1) / (1 + pow(f / 250, 2)));
  // `hf` is the share of rt60 left at 6 kHz; the fall is that of absorption growing with the square root of frequency
  return low / (1 + (1 / hf - 1) * pow(f / 6000, 1.15));
};

const HALLS = new Map();
/**
 * A hall's impulse responses, as spectra ready for `convolve`: from the left and the right of the stage to each ear.
 * opts: rt60 (s), bass (its ratio at low frequencies), hf (its share left at 6 kHz), predelay (s), swell (s to full
 * density), lowCut, highCut (Hz; 0: none), size (moves the predelay and the swell), seed. Each response carries unit energy.
 */
export function hall(opts = {}) {
  const o = { rt60: 2.2, bass: 1.12, hf: 0.42, predelay: 0.022, swell: 0.035, size: 1, lowCut: 110, highCut: 11000, seed: 7, ...opts };
  o.rt60 = clamp(o.rt60, 0.1, 12);
  o.bass = clamp(o.bass, 0.1, 4);
  o.hf = clamp(o.hf, 0.02, 1);
  for (const k of ['predelay', 'swell', 'size']) o[k] = Math.max(0, o[k]);
  const key = JSON.stringify([o.rt60, o.bass, o.hf, o.predelay, o.swell, o.size, o.lowCut, o.highCut, o.seed]);
  const old = HALLS.get(key);
  if (old) return old;
  const pre = Math.round(o.predelay * o.size * SR), len = pre + Math.ceil(o.rt60 * Math.max(1, o.bass) * 1.05 * SR);
  const F = 1024, H = F / 2, bands = F / 2 + 1;
  const gain = new Float64Array(bands), fall = new Float64Array(bands), window = new Float64Array(F);
  for (let i = 0; i < F; i++) window[i] = sin((Math.PI * (i + 0.5)) / F); // applied twice: overlapping halves sum to one
  for (let k = 0; k < bands; k++) {
    const f = (k * SR) / F, lo = o.lowCut > 0 ? pow(o.lowCut / Math.max(f, 1), 4) : 0, hi = o.highCut > 0 ? pow(f / o.highCut, 4) : 0;
    gain[k] = Math.sqrt(1 / ((1 + lo) * (1 + hi)));
    fall[k] = (-3 * naturalLog(10) * H) / (decayAt(Math.max(f, 20), o) * SR);
  }
  const response = (seed) => {
    const r = noiseFrom(seed), white = new Float64Array(len + F), out = new Float64Array(len);
    for (let i = 0; i < white.length; i++) white[i] = r();
    const re = new Float64Array(F), im = new Float64Array(F), swell = o.swell * o.size * SR;
    for (let at = -H, n = 0; at < len; at += H, n++) {
      const start = pre + at;
      if (start >= len) break;
      for (let i = 0; i < F; i++) {
        re[i] = white[n * H + i < white.length ? n * H + i : i] * window[i];
        im[i] = 0;
      }
      fft(re, im);
      for (let k = 0; k < F; k++) {
        const b = k <= F / 2 ? k : F - k, g = (gain[b] * exp(fall[b] * n)) / F;
        re[k] *= g; im[k] *= g;
      }
      fft(im, re);
      for (let i = 0; i < F; i++) {
        const q = start + i, t = q - pre;
        if (t < 0 || q >= len) continue;
        out[q] += re[i] * window[i] * (t < swell ? Math.sqrt((t + 1) / swell) : 1);
      }
    }
    let e = 0;
    for (const x of out) e += x * x;
    const g = 1 / Math.sqrt(e || 1);
    for (let i = 0; i < len; i++) out[i] *= g;
    return out;
  };
  // left and right of the stage reach each ear along paths of their own
  const paths = [0, 1, 2, 3].map((i) => response(Math.imul(o.seed + 13 * i, 0x9e3779b1)));
  // blocks long enough that their transforms cost little beside the length of the hall
  let n = 1024;
  while (n < len * 1.4) n *= 2;
  const spectrum = (h) => {
    const re = new Float64Array(n), im = new Float64Array(n);
    re.set(h);
    scatter(re, im);
    return { re, im };
  };
  const made = { n, len, block: n - len + 1, paths: paths.map(spectrum), response: paths };
  HALLS.set(key, made);
  while (HALLS.size > 6) HALLS.delete(HALLS.keys().next().value);
  return made;
}

/** Add the hall's answer to a stereo send onto outL and outR. `level` scales it (1: as loud as the send, in energy). */
export function convolve(inL, inR, outL, outR, room, level = 1) {
  const { n, block, paths: [LL, RL, LR, RR] } = room, N = inL.length;
  const re = new Float64Array(n), im = new Float64Array(n), g = (level * Math.SQRT1_2) / n;
  for (let a = 0; a < N; a += block) {
    const m = Math.min(block, N - a);
    let any = false;
    for (let i = 0; i < m; i++) {
      const l = inL[a + i], r = inR[a + i];
      re[i] = l; im[i] = r;
      if (l !== 0 || r !== 0) any = true;
    }
    if (!any) continue; // a rest costs nothing
    re.fill(0, m);
    im.fill(0, m);
    scatter(re, im); // left in the real part, right in the imaginary: one transform for both
    // take the two apart, send each along its paths, and put the ears together again as one spectrum. A frequency and
    // its negative lie in the same run (1, 2-3, 4-7 ...), as far from its two ends
    for (let k = 0, run = 1; k < n; k++) {
      if (k === run * 2) run = k;
      const j = k < 2 ? k : 3 * run - 1 - k;
      if (j < k) {
        k = 2 * run - 1; // the rest of the run is done
        continue;
      }
      const lr = (re[k] + re[j]) * 0.5, li = (im[k] - im[j]) * 0.5, rr = (im[k] + im[j]) * 0.5, ri = (re[j] - re[k]) * 0.5;
      const xr = lr * LL.re[k] - li * LL.im[k] + rr * RL.re[k] - ri * RL.im[k], xi = lr * LL.im[k] + li * LL.re[k] + rr * RL.im[k] + ri * RL.re[k];
      const yr = lr * LR.re[k] - li * LR.im[k] + rr * RR.re[k] - ri * RR.im[k], yi = lr * LR.im[k] + li * LR.re[k] + rr * RR.im[k] + ri * RR.re[k];
      re[k] = xr - yi; im[k] = xi + yr;
      re[j] = xr + yi; im[j] = yr - xi;
    }
    gather(im, re);
    for (let i = 0, end = Math.min(n, N - a); i < end; i++) {
      outL[a + i] += re[i] * g;
      outR[a + i] += im[i] * g;
    }
  }
}

/** A song's hall bus: `level` in dB beside the send's own energy. */
export function hallBus(inL, inR, outL, outR, spec = {}) {
  convolve(inL, inR, outL, outR, hall(spec), exp((clamp(spec.level ?? 0, -40, 20) * Math.LN10) / 20));
}
