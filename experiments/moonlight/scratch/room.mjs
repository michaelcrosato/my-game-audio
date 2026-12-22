// Everything between the strings and the listener that is a long echo: the other strings, answering while the dampers
// are up, and the hall. Both are convolutions, done with a plain radix-2 FFT.
import { RATE, LOW, SPLIT, keyOf, random, gaussian, DAMPER } from './piano.mjs';

const TAU = 2 * Math.PI, plans = new Map();
function plan(n) {
  if (!plans.has(n)) {
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), order = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n / 2; i++) (cos[i] = Math.cos((TAU * i) / n)), (sin[i] = Math.sin((TAU * i) / n));
    for (let i = 0; i < n; i++) order[i] = (order[i >> 1] >> 1) | ((i & 1) << (bits - 1));
    plans.set(n, { cos, sin, order });
  }
  return plans.get(n);
}
export function fft(re, im, inverse = false) {
  const n = re.length, { cos, sin, order } = plan(n), sign = inverse ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const j = order[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2, half = 1, stride = n / 2; size <= n; half = size, size *= 2, stride /= 2) {
    for (let k = 0; k < half; k++) {
      const c = cos[k * stride], s = sign * sin[k * stride];
      for (let i = k; i < n; i += size) {
        const j = i + half, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr;
        im[j] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) (re[i] /= n), (im[i] /= n);
}
export const sizeFor = (n) => 2 ** Math.ceil(Math.log2(n));

/** x through a pair of echoes, one for each ear. Two real answers come back in one complex transform. */
export function convolve(x, left, right, n = sizeFor(x.length + left.length)) {
  const xr = new Float64Array(n), xi = new Float64Array(n), hr = new Float64Array(n), hi = new Float64Array(n);
  xr.set(x);
  hr.set(left);
  hi.set(right);
  fft(xr, xi);
  fft(hr, hi);
  for (let i = 0; i < n; i++) { // x is real, so x * (left + i right) keeps the two apart
    const a = xr[i] * hr[i] - xi[i] * hi[i];
    xi[i] = xr[i] * hi[i] + xi[i] * hr[i];
    xr[i] = a;
  }
  fft(xr, xi, true);
  return [xr, xi];
}

// ---- the other strings --------------------------------------------------------------------------------------------
export const HALO = { level: 0.1, seconds: 6 };
let strings = null;
/** What every undamped string on the instrument would say to one sharp tap on the bridge, for each ear. */
function harp() {
  if (strings) return strings;
  const n = Math.ceil(HALO.seconds * LOW), L = new Float32Array(n), R = new Float32Array(n), r = random(88), dt = 1 / LOW;
  for (let key = 24; key <= 90; key++) {
    const k = keyOf(key);
    for (const q of k.partials) {
      if (q.f > SPLIT) break;
      const m = q.modes.reduce((a, b) => (b.decay < a.decay ? b : a)), fast = q.modes.reduce((a, b) => a + b.decay, 0) / q.modes.length;
      const take = 2 * k.f0 * k.impedance * k.strings * 1e-3 * HALO.level * dt, turn = TAU * r();
      const [lr, li, rr, ri] = q.ear, decay = 0.5 * (m.decay + fast);
      const c = Math.exp(-decay * dt) * Math.cos(q.w * dt), s = Math.exp(-decay * dt) * Math.sin(q.w * dt);
      let x = take * Math.cos(turn), y = take * Math.sin(turn);
      const end = Math.min(n, Math.ceil((9 / decay) * LOW));
      for (let i = 0; i < end; i++) {
        L[i] += x * lr - y * li;
        R[i] += x * rr - y * ri;
        const u = x * c - y * s;
        y = x * s + y * c;
        x = u;
      }
    }
  }
  return (strings = [L, R]);
}
/** Add the other strings' answer to the low tracks, for each stretch [down, up, brush?] (s) the pedal holds the dampers off. */
export function halo({ bridge, low: [L, R] }, stretches) {
  const [hl, hr] = harp(), fade = Math.ceil(0.6 * LOW), felt = Math.exp(-6.9 / (1.6 * DAMPER.seconds * LOW));
  for (const [down, up, fresh] of stretches) {
    const a = Math.max(0, Math.round(down * LOW)), b = Math.min(L.length, Math.round(up * LOW)), x = Float64Array.from(bridge.subarray(a, b));
    if (b <= a || (!fresh && x.every((v) => v === 0))) continue;
    if (fresh) { // sixty dampers leaving the strings brush them all
      const n = Math.min(x.length, Math.round(0.05 * LOW)), r = random(414 + Math.round(down * 100));
      for (let i = 0; i < n; i++) x[i] += PEDAL.brush * gaussian(r) * Math.sin((Math.PI * i) / n) ** 2;
    }
    const total = b - a + fade, [l, r] = convolve(x, hl.subarray(0, total), hr.subarray(0, total));
    for (let i = 0, g = 1; i < total && a + i < L.length; i++) {
      if (i > b - a) g *= felt;
      L[a + i] += l[i] * g;
      R[a + i] += r[i] * g;
    }
  }
}
export const PEDAL = { brush: 0.02 };

// ---- the hall -----------------------------------------------------------------------------------------------------
export const HALL = { level: 0.75, start: 0.012, early: 3, shared: 0.6, seconds: { 63: 2.3, 125: 2.25, 250: 2.1, 500: 2.0, 1000: 1.85, 2000: 1.55, 4000: 1.1, 8000: 0.65, 16000: 0.35 } };
let room = null;
/** The hall's answer to a clap, for each ear: a few early walls, then noise dying in each octave at its own pace. */
export function hall() {
  if (room) return room;
  const seconds = Math.max(...Object.values(HALL.seconds)), n = Math.ceil(seconds * 1.05 * RATE), size = sizeFor(n), r = random(1770);
  room = [0, 1].map(() => {
    const white = Float64Array.from({ length: size }, () => gaussian(r)), im = new Float64Array(size), out = new Float32Array(n);
    fft(white, im);
    for (const [centre, t60] of Object.entries(HALL.seconds)) {
      const re2 = new Float64Array(size), im2 = new Float64Array(size), c = Number(centre);
      for (let i = 1; i < size / 2; i++) {
        const octaves = Math.log2((i * RATE) / size / c), edge = (c === 63 && octaves < 0) || (c === 16000 && octaves > 0);
        const w = edge ? 1 : Math.abs(octaves) < 1 ? Math.cos((Math.PI / 2) * octaves) ** 2 : 0;
        if (!w) continue;
        re2[i] = white[i] * w; im2[i] = im[i] * w;
        re2[size - i] = white[size - i] * w; im2[size - i] = im[size - i] * w;
      }
      fft(re2, im2, true);
      const decay = -6.9 / (t60 * RATE);
      for (let i = 0; i < n; i++) out[i] += re2[i] * Math.exp(decay * i);
    }
    const start = Math.round(HALL.start * RATE);
    for (let i = n - 1; i >= 0; i--) out[i] = i < start ? 0 : out[i - start] * (1 - Math.exp(-(i - start) / (0.03 * RATE)));
    return out;
  });
  // the first walls: heard one by one, each a little duller than the last
  const taps = [[7.1, 0.5, -0.5], [11.3, 0.46, 0.6], [15.9, 0.4, 0.1], [19.7, 0.4, -0.8], [24.2, 0.36, 0.8], [29.8, 0.3, -0.2], [36.5, 0.28, 0.5], [43.9, 0.25, -0.6], [52.3, 0.22, 0.3], [63.1, 0.18, -0.4]];
  for (const [ms, g, side] of taps) {
    [0, 1].forEach((c) => {
      const at = Math.round(((ms + (c ? -0.35 : 0.35) * side) / 1000) * RATE), a = g * 11 * HALL.early * Math.sqrt(0.5 + (c ? 0.4 : -0.4) * side), dull = 5 + ms / 6;
      for (let i = 0; i < 12 * dull; i++) room[c][at + i] += (a / dull) * Math.exp(-i / dull);
    });
  }
  if (HALL.shared) { // long waves reach both ears alike
    const size = sizeFor(n), re = new Float64Array(size), im = new Float64Array(size);
    re.set(room[0]);
    im.set(room[1]);
    fft(re, im);
    for (let i = 0; i <= size / 2; i++) {
      const j = (size - i) % size, k = HALL.shared / (1 + ((i * RATE) / size / 220) ** 3), g = 1 / Math.sqrt(1 + k * k);
      const lr = (re[i] + re[j]) / 2, li = (im[i] - im[j]) / 2, rr = (im[i] + im[j]) / 2, ri = (re[j] - re[i]) / 2; // the two ears' spectra
      const Lr = g * (lr + k * rr), Li = g * (li + k * ri), Rr = g * (rr + k * lr), Ri = g * (ri + k * li);
      re[i] = Lr - Ri; im[i] = Li + Rr;
      re[j] = Lr + Ri; im[j] = Rr - Li;
    }
    fft(re, im, true);
    room[0].set(re.subarray(0, n));
    room[1].set(im.subarray(0, n));
  }
  const power = Math.sqrt(room[0].reduce((s, x) => s + x * x, 0));
  for (const ear of room) for (let i = 0; i < ear.length; i++) ear[i] /= power;
  return room;
}
/** Put [L, R] in the hall, in place, block by block. */
export function inHall([L, R]) {
  const ears = hall(), size = sizeFor(ears[0].length * 2), step = size - ears[0].length;
  const hr = new Float64Array(size), hi = new Float64Array(size), n = L.length;
  hr.set(ears[0]);
  hi.set(ears[1]);
  fft(hr, hi);
  const dry = Float32Array.from(L, (x, i) => (x + R[i]) * 0.5 * HALL.level);
  for (let a = 0; a < n; a += step) {
    const xr = new Float64Array(size), xi = new Float64Array(size);
    xr.set(dry.subarray(a, Math.min(n, a + step)));
    fft(xr, xi);
    for (let i = 0; i < size; i++) {
      const t = xr[i] * hr[i] - xi[i] * hi[i];
      xi[i] = xr[i] * hi[i] + xi[i] * hr[i];
      xr[i] = t;
    }
    fft(xr, xi, true);
    for (let i = 0, end = Math.min(size, n - a); i < end; i++) {
      L[a + i] += xr[i];
      R[a + i] += xi[i];
    }
  }
}
