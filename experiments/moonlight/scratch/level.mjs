// Loudness as broadcasters measure it (ITU-R BS.1770, gated), one gain for the whole piece, and a hand on the fader
// for the rare peak. No compressor: the quiet stays quiet.
import { RATE } from './piano.mjs';

// The K curve at 44.1 kHz: a shelf for the head, then a high-pass. Each stage is one biquad, [b0, b1, b2, a1, a2].
const SHELF = [1.5308412300498355, -2.6509799951536985, 1.1690790799210682, -1.6636551132560202, 0.7125954280732254];
const HIGHPASS = [1, -2, 1, -1.9891696736297957, 0.9891990357870394];
function biquad(x, [b0, b1, b2, a1, a2]) {
  const y = new Float64Array(x.length);
  for (let i = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0; i < x.length; i++) {
    y[i] = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y[i];
  }
  return y;
}
const weigh = (x) => biquad(biquad(x, SHELF), HIGHPASS);
export function loudness(ears) {
  const [l, r] = ears.map(weigh), step = Math.round(0.1 * RATE), sums = [];
  for (let a = 0; a + step <= l.length; a += step) {
    let s = 0;
    for (let i = a; i < a + step; i++) s += l[i] * l[i] + r[i] * r[i];
    sums.push(s / step);
  }
  const blocks = sums.slice(3).map((_, i) => (sums[i] + sums[i + 1] + sums[i + 2] + sums[i + 3]) / 4), db = (x) => -0.691 + 10 * Math.log10(x + 1e-15);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
  const loud = blocks.filter((b) => db(b) > -70), gate = db(mean(loud)) - 10;
  return db(mean(loud.filter((b) => db(b) > gate)));
}
export function level(ears, target = -20, ceiling = -1) {
  const gain = 10 ** ((target - loudness(ears)) / 20), top = 10 ** (ceiling / 20), n = ears[0].length, look = Math.round(0.006 * RATE), back = Math.exp(-1 / (0.25 * RATE));
  const power = ears.map((x) => Math.sqrt(x.reduce((a, v) => a + v * v, 0)));
  ears.forEach((x, c) => { // the two channels at equal strength
    const even = Math.sqrt(power[1 - c] / power[c]);
    for (let i = 0; i < n; i++) x[i] *= even;
  });
  let peak = 0, held = 0;
  for (const x of ears) for (let i = 0; i < n; i++) (x[i] *= gain), (peak = Math.max(peak, Math.abs(x[i])));
  if (peak > top) { // ease the fader down ahead of a peak, and back
    const need = new Float32Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      const p = Math.max(Math.abs(ears[0][i]), Math.abs(ears[1][i]));
      if (p > top) for (let j = Math.max(0, i - look); j <= i; j++) need[j] = Math.min(need[j], top / p);
    }
    let g = 1;
    for (let i = 0; i < n; i++) {
      g = need[i] < g ? g + (need[i] - g) * 0.04 : 1 - (1 - g) * back;
      if (g < 0.999) held++;
      for (const x of ears) x[i] = Math.max(-0.98, Math.min(0.98, x[i] * g));
    }
  }
  return `${loudness(ears).toFixed(1)} LUFS (gain ${(20 * Math.log10(gain)).toFixed(1)} dB), peak ${(20 * Math.log10(peak)).toFixed(1)} dB before the fader, which moved for ${((100 * held) / n).toFixed(1)}% of the time`;
}
export function wav(ears, float = false) {
  const n = ears[0].length, size = float ? 4 : 2, out = new DataView(new ArrayBuffer(44 + n * 2 * size));
  const text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); out.setUint32(4, 36 + n * 2 * size, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, float ? 3 : 1, true); out.setUint16(22, 2, true); out.setUint32(24, RATE, true); out.setUint32(28, RATE * 2 * size, true);
  out.setUint16(32, 2 * size, true); out.setUint16(34, 8 * size, true); text(36, 'data'); out.setUint32(40, n * 2 * size, true);
  for (let i = 0, at = 44; i < n; i++) for (const x of ears) {
    if (float) out.setFloat32(at, x[i], true);
    else out.setInt16(at, Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), true);
    at += size;
  }
  return new Uint8Array(out.buffer);
}
