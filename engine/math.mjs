// Only for DSP. Node 22, Node 24 and Chromium round native math differently. Tiny
// differences accumulate in feedback paths, spoiling byte-for-byte reproduction.
// These series use binary64 arithmetic throughout. test/math.test.mjs checks the
// audio range against native functions, and the page test checks the rendered bytes.
//
// Use one reduction to [-pi/4, pi/4], then the sine or cosine series. Splitting the
// quadrant size keeps the small offset accurate after many turns of an oscillator.
const HALF_PI_HI = 1.5707963267341256, HALF_PI_LO = 6.077100506506192e-11;
function trig(a, phase) {
  const k = Math.round(a * (2 / Math.PI));
  const x = (a - k * HALF_PI_HI) - k * HALF_PI_LO;
  return series(x, (k + phase) & 3);
}
// Even powers through x^16 or odd through x^15, in Horner order.
function series(x, q) {
  const z = -x * x;
  let y;
  if (q & 1) {
    const high = 1/3628800 + z * (1/479001600 + z * (1/87178291200 + z/20922789888000));
    y = 1 + z * (1/2 + z * (1/24 + z * (1/720 + z * (1/40320 + z * high))));
  } else {
    const high = 1/362880 + z * (1/39916800 + z * (1/6227020800 + z/1307674368000));
    y = x + x * z * (1/6 + z * (1/120 + z * (1/5040 + z * high)));
  }
  return (q & 2) ? -y : y;
}

export const sin = (x) => trig(x, 0);
export const cos = (x) => trig(x, 1);

// Sines at successive phases of a slow oscillator. Advance by repeated
// addition, exactly as for single samples. When both ends round to the
// same quadrant, monotonicity lets the whole block share its reduction.
export function fillSin(buf, phase, rate) {
  for (let i = 0; i < buf.length; i++) {
    phase += rate;
    buf[i] = phase;
  }
  const k = Math.round(buf[0] * (2 / Math.PI));
  if (Math.round(phase * (2 / Math.PI)) === k) {
    const a = k * HALF_PI_HI, b = k * HALF_PI_LO;
    for (let i = 0; i < buf.length; i++) {
      const x = (buf[i] - a) - b;
      buf[i] = series(x, k & 3);
    }
  } else {
    for (let i = 0; i < buf.length; i++) buf[i] = sin(buf[i]);
  }
  return phase;
}

// DSP values are normal doubles. Decompose a positive number as m*2^k with m near 1,
// so |(m-1)/(m+1)| <= 0.172. The atanh series then needs just ten terms.
const bits = new DataView(new ArrayBuffer(8));
export function naturalLog(x) {
  if (x === 2) return Math.LN2;
  if (x === 10) return Math.LN10;
  if (!(x >= 2.2250738585072014e-308 && x < Infinity)) return Math.log(x);
  bits.setFloat64(0, x);
  // The high word holds the biased exponent and 20 bits of the mantissa.
  // Above sqrt(2), use the next exponent and halve m.
  const hi = bits.getUint32(0);
  const k = (hi >>> 20) - 1023 + ((hi & 0xfffff) >= 434335 ? 1 : 0);
  bits.setUint32(0, hi - k * 0x100000);
  const m = bits.getFloat64(0), t = (m - 1) / (m + 1), z = t * t;
  const high = 1/11 + z * (1/13 + z * (1/15 + z * (1/17 + z/19)));
  const y = 1 + z * (1/3 + z * (1/5 + z * (1/7 + z * (1/9 + z * high))));
  return k * Math.LN2 + 2 * t * y;
}
export const log10 = (x) => naturalLog(x) * Math.LOG10E;

// Around the nearest power of two, the remaining exponent is between -0.347 and 0.347.
export function exp(a) {
  if (a > 709 || a < -708) return Math.exp(a);
  const k = Math.round(a * Math.LOG2E);
  const x = a - k * Math.LN2;
  const high = 1/362880 + x * (1/3628800 + x * (1/39916800 + x * (1/479001600 + x/6227020800)));
  const mid = 1/120 + x * (1/720 + x * (1/5040 + x * (1/40320 + x * high)));
  const y = 1 + x * (1 + x * (1/2 + x * (1/6 + x * (1/24 + x * mid))));
  if (!k) return y;
  bits.setUint32(0, (k + 1023) * 0x100000);
  bits.setUint32(4, 0);
  return bits.getFloat64(0) * y;
}
export const tanh = (x) => 1 - 2 / (1 + exp(2 * x));
