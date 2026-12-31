// metal.mjs: cymbals, tam-tams and jingles. A plate has too many modes to tell apart, so what is kept is how it behaves
// band by band, as measured on recorded instruments: how loud a band gets, how late it peaks and how fast it dies.
// Below `hiss` Hz each mode is a sine of its own, spread evenly over the octaves; above, they lie so close that they are
// noise. A softer blow brings less of the top, and later: the energy climbs from the low modes to the high ones, and a
// hard blow drives it there at once.
import { exp, sin, cos, naturalLog } from './math.mjs';
import { pow, SR, TAU, Biquad, OnePole, clamp, db, rng, hash } from './dsp.mjs';

const log2 = (x) => naturalLog(x) * Math.LOG2E;
const FF = 0.64; // how hard a blow is at ff: the loudness the tables were measured at

/** A band's level (dB), decay (T60, s) and rise (s to within 3 dB of its peak) at a frequency, between the rows of a table. */
function bandAt(table, f) {
  let i = 0;
  while (i < table.length - 2 && f > table[i + 1][0]) i++;
  const a = table[i], b = table[i + 1], x = clamp(log2(f / a[0]) / log2(b[0] / a[0]), -0.5, 1.5);
  return [a[1] + (b[1] - a[1]) * x, Math.max(0.03, a[2] + (b[2] - a[2]) * x), Math.max(0.001, a[3] + (b[3] - a[3]) * x)];
}

function ring(p, under, r, n) {
  const { table, hiss = 6000, modes = 110, soft = 0, burst, thump } = p, swell = p.swell ? Math.round(p.swell * SR) : 0;
  const low = new Float64Array(n), high = swell ? new Float64Array(n) : low; // a roll's top grows later than its bottom
  const lo = table[0][0] / 1.4, top = Math.min(hiss, table.at(-1)[0] * 1.4), octaves = log2(top / lo);
  // a band's envelope: it rises, peaks and dies. During a roll it holds
  const shape = (f) => {
    const [level, t60, rise] = bandAt(table, f), late = rise * (1 + 0.4 * under * (f > 700 ? 1 : 0.3));
    const die = 6.9078 / t60, grow = 1.23 / late, at = naturalLog(1 + grow / die) / grow;
    const peak = swell ? 1 : exp(-die * at) * (1 - exp(-grow * at));
    return { a: db(level - soft * under * Math.max(0, log2(f / 1000))) / peak, fade: exp(-die / SR), up: exp(-grow / SR), last: Math.min(n, swell + Math.round((late + 1.3 * t60) * SR)) };
  };
  const share = Math.sqrt((2 * octaves) / modes) / 0.889; // so that an octave of modes sums to the band's level
  for (let j = 0; j < modes; j++) {
    const f = lo * pow(2, (octaves * (j + r())) / modes), { a, fade, up, last } = shape(f), y = f > 1000 ? high : low;
    const w = (TAU * f) / SR, c = cos(w), s = sin(w), ph = r() * TAU;
    let g = a * share * (0.4 + 0.9 * r()), dry = 1, re = cos(ph), im = sin(ph);
    for (let i = 0; i < last; i++) {
      const u = re * c - im * s;
      im = re * s + im * c;
      re = u;
      dry *= up;
      if (i >= swell) g *= fade;
      y[i] += g * (1 - dry) * im;
    }
  }
  for (const [f] of table) {
    if (f < hiss) continue;
    const q = 1.3, bp = new Biquad('bp', f, q), { a, fade, up, last } = shape(f), k = a / Math.sqrt((Math.PI * f) / (3 * q * SR));
    for (let i = 0, g = k, dry = 1; i < last; i++) {
      dry *= up;
      if (i >= swell) g *= fade;
      high[i] += bp.tick(r() * 2 - 1) * g * (1 - dry);
    }
  }
  if (burst) { // two plates meeting: noise from edge to edge, twice within a few hundredths of a second
    const [level, t60] = burst, hp = new OnePole(200), k = db(level) / 0.373, fade = exp(-6.9078 / (t60 * SR)), second = Math.round((0.02 + 0.02 * r()) * SR);
    for (let i = 0, g = 0, m = Math.min(n, Math.round(1.3 * t60 * SR)); i < m; i++) {
      if (i < 0.004 * SR) g += k / (0.004 * SR);
      else g *= fade;
      if (i >= second && i < second + 0.012 * SR) g += (0.6 * k) / (0.012 * SR);
      low[i] += hp.hp(r() * 2 - 1) * g;
    }
  }
  if (thump) { // the air between the plates, or the mallet on the metal
    const [f, level, t60] = thump, lp = new OnePole(f), k = db(level) / Math.sqrt((Math.PI * f) / (3 * SR)), fade = exp(-6.9078 / (t60 * SR));
    for (let i = 0, g = k, m = Math.min(n, Math.round(1.3 * t60 * SR)); i < m; i++, g *= fade) low[i] += lp.lp(r() * 2 - 1) * g;
  }
  for (let i = 0; i < Math.min(n, swell); i++) {
    const x = i / swell;
    low[i] *= x * x;
    high[i] *= x * x * x * Math.sqrt(x);
  }
  if (swell) for (let i = 0; i < n; i++) low[i] += high[i];
  return low;
}

// A blow is one of three, at a loudness to the nearest 2 dB, and is kept: an instrument struck a hundred times is made
// a few times. Oldest out past 32 MB
const BLOWS = new Map();
let kept = 0;
/** One blow on a plate: `v` is how hard (0 to 1), `r` the note's own random numbers, `n` how many samples. */
export function plate(p, v, r, n) {
  const under = clamp(-20 * Math.LOG10E * naturalLog(Math.max(v, 0.01) / FF), 0, 24);
  if (p.swell) return ring(p, under, r, n);
  const step = Math.round(under / 2), key = `${JSON.stringify(p)}:${step}:${Math.floor(r() * 3)}:${n}`;
  let y = BLOWS.get(key);
  if (!y) {
    y = Float32Array.from(ring(p, step * 2, rng(hash(key)), n));
    BLOWS.set(key, y);
    kept += y.byteLength;
    while (kept > 32e6 && BLOWS.size > 1) {
      const [first, old] = BLOWS.entries().next().value;
      BLOWS.delete(first);
      kept -= old.byteLength;
    }
  }
  return Float64Array.from(y);
}
