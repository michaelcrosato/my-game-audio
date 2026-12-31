// hall.mjs: a concert hall by convolution. The hall's answer to a hand clap (its impulse response) is computed here from
// a few numbers, never recorded: a gap before the first sound returns, a swell as reflections pile up, then a dense
// decay that dies sooner the higher the frequency, different in each ear. Every sample of the music is multiplied into
// it by FFT. Being linear and steady, it gives the same samples whether a piece renders whole or window by window.
import { exp, sin, cos, naturalLog } from './math.mjs';
import { pow, SR, TAU, clamp } from './dsp.mjs';

// ---------------------------------------------------------------------------------------------------------------
// FFT, radix 4 with a radix-2 step where needed, on separate real and imaginary arrays
// ---------------------------------------------------------------------------------------------------------------
const PLANS = new Map();
function plan(n) {
  let p = PLANS.get(n);
  if (!p) {
    const c = new Float64Array(n), s = new Float64Array(n), rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      c[i] = cos((TAU * i) / n);
      s[i] = -sin((TAU * i) / n);
    }
    const bits = 31 - Math.clz32(n);
    for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >>> 1) | ((i & 1) << (bits - 1));
    p = { c, s, rev };
    PLANS.set(n, p);
  }
  return p;
}
/** The transform of re + i im, in place. The inverse is the same with re and im exchanged (and divided by n). */
export function fft(re, im) {
  const n = re.length, { c, s, rev } = plan(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let x = re[i]; re[i] = re[j]; re[j] = x;
      x = im[i]; im[i] = im[j]; im[j] = x;
    }
  }
  let size = 2;
  if ((31 - Math.clz32(n)) & 1) {
    for (let i = 0; i < n; i += 2) {
      const xr = re[i + 1], xi = im[i + 1];
      re[i + 1] = re[i] - xr; im[i + 1] = im[i] - xi;
      re[i] += xr; im[i] += xi;
    }
    size = 4;
  }
  // two radix-2 passes at a time: fewer trips through memory, and a quarter fewer multiplications
  for (; size <= n / 2 || size === 2; size *= 4) {
    if (size * 2 > n) break;
    const q = size / 2, step = n / (size * 2), w = size * 2;
    // block by block, each within the cache, rather than every block once per twiddle: the same butterflies
    for (let base = 0; base < n; base += w) {
      for (let k = 0; k < q; k++) {
        const c1 = c[k * step * 2], s1 = s[k * step * 2], c2 = c[k * step], s2 = s[k * step];
        const a = base + k, b = a + q, d = b + q, e = d + q;
        // first pass: (a, b) and (d, e) with the twiddle of the half size
        let tr = re[b] * c1 - im[b] * s1, ti = re[b] * s1 + im[b] * c1;
        const ar = re[a] + tr, ai = im[a] + ti, br = re[a] - tr, bi = im[a] - ti;
        tr = re[e] * c1 - im[e] * s1; ti = re[e] * s1 + im[e] * c1;
        const dr = re[d] + tr, di = im[d] + ti, er = re[d] - tr, ei = im[d] - ti;
        // second pass: (a, d) with w, (b, e) with -i w
        tr = dr * c2 - di * s2; ti = dr * s2 + di * c2;
        re[a] = ar + tr; im[a] = ai + ti; re[d] = ar - tr; im[d] = ai - ti;
        tr = er * c2 - ei * s2; ti = er * s2 + ei * c2;
        re[b] = br + ti; im[b] = bi - tr; re[e] = br - ti; im[e] = bi + tr;
      }
    }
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
    fft(re, im);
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
    fft(re, im); // left in the real part, right in the imaginary: one transform for both
    // take the two apart, send each along its paths, and put the ears together again as one spectrum
    for (let k = 0; k <= n / 2; k++) {
      const j = (n - k) % n;
      const lr = (re[k] + re[j]) * 0.5, li = (im[k] - im[j]) * 0.5, rr = (im[k] + im[j]) * 0.5, ri = (re[j] - re[k]) * 0.5;
      const xr = lr * LL.re[k] - li * LL.im[k] + rr * RL.re[k] - ri * RL.im[k], xi = lr * LL.im[k] + li * LL.re[k] + rr * RL.im[k] + ri * RL.re[k];
      const yr = lr * LR.re[k] - li * LR.im[k] + rr * RR.re[k] - ri * RR.im[k], yi = lr * LR.im[k] + li * LR.re[k] + rr * RR.im[k] + ri * RR.re[k];
      re[k] = xr - yi; im[k] = xi + yr;
      re[j] = xr + yi; im[j] = yr - xi;
    }
    fft(im, re);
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
