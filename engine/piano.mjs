// piano.mjs: a synthesized grand piano. Nothing is sampled.
//
// Additive synthesis of stiff strings, note by note:
// - Inharmonic partials: f_k = k f0 sqrt(1 + B k^2), with B rising into the treble, and stretch tuning to match.
// - A felt-hammer spectrum: a notch pattern from the strike point, and a low-pass that opens with velocity, so
//   loud notes are brighter as well as louder.
// - Soundboard radiation: weak fundamentals in the bass, as on a real instrument.
// - Two-stage decay: a fast "prompt" sound and a slow "aftersound" from the coupled unison strings, a fraction of a
//   cent apart, so partials beat slowly while they ring. Higher partials die sooner.
// - Hammer noise, chord voicing (top note forward), rolled chords, grace notes, and dampers that obey the score's
//   sustain pedal (ctx.damperAt). The top strings have no dampers, as on a real piano.
import { naturalLog, exp, sin, cos } from './math.mjs';
import { pow, SR, rng, mtof, db, clamp } from './dsp.mjs';

const LN1000 = naturalLog(1000); // a T60 time constant -> per-sample decay factor: exp(-ln(1000) / (T60 * SR))

/** Inharmonicity coefficient: smallest in the tenor, rising toward the treble (short stiff strings) and the bass. */
export function inharmonicity(m) {
  const lg = m >= 40 ? -4 + 0.024 * (m - 40) : -4 + 0.012 * (40 - m);
  return pow(10, lg);
}
/** Stretch tuning in cents (a Railsback-like curve): treble sharp, bass flat, so octaves match the stiff strings. */
export function stretchCents(m) {
  const d = m - 69;
  return d > 0 ? 0.009 * d * d : -0.0045 * d * d;
}

// Advance two partials together so the CPU can work on independent rotations
// while each unison pair waits for its previous sample. Accumulate in pitch
// order, exactly as if each partial traversed the whole note on its own.
function addPair(buf, n, p, q, damp) {
  const { c1, s1, c2, s2 } = p;
  const { c1: c3, s1: s3, c2: c4, s2: s4 } = q;
  let { x1, y1, x2, y2, g1, g2 } = p;
  let { x1: x3, y1: y3, x2: x4, y2: y4, g1: g3, g2: g4 } = q;
  const d1 = p.r1 * damp, d2 = p.r2 * damp, d3 = q.r1 * damp, d4 = q.r2 * damp;
  for (let i = 0; i < n; i++) {
    const u1 = x1 * c1 - y1 * s1;
    y1 = x1 * s1 + y1 * c1;
    x1 = u1;
    const u2 = x2 * c2 - y2 * s2;
    y2 = x2 * s2 + y2 * c2;
    x2 = u2;
    const u3 = x3 * c3 - y3 * s3;
    y3 = x3 * s3 + y3 * c3;
    x3 = u3;
    const u4 = x4 * c4 - y4 * s4;
    y4 = x4 * s4 + y4 * c4;
    x4 = u4;
    buf[i] += g1 * y1 + g2 * y2;
    buf[i] += g3 * y3 + g4 * y4;
    g1 *= d1; g2 *= d2; g3 *= d3; g4 *= d4;
  }
  p.x1 = x1; p.y1 = y1; p.x2 = x2; p.y2 = y2; p.g1 = g1; p.g2 = g2;
  q.x1 = x3; q.y1 = y3; q.x2 = x4; q.y2 = y4; q.g1 = g3; q.g2 = g4;
}

function partial(c1, s1, c2, s2, r1, r2, g1, g2, phase = 0) {
  const x = phase ? cos(phase) : 1, y = phase ? sin(phase) : 0;
  return { c1, s1, c2, s2, r1, r2, g1, g2, x1: x, y1: y, x2: x, y2: y };
}

export function piano(spec = {}) {
  const concert = spec.tone === 'concert';
  const S = {
    bright: spec.bright ?? 1, // hammer brightness
    felt: spec.felt ?? [500, 4400, 1.8], // the felt's cutoff: lo + hi * velocity^p Hz (soft blows are darker)
    bassBright: spec.bassBright ?? 0, // how much a hard blow brightens a bass note (its partials' fall-off eases)
    decay: spec.decay ?? (concert ? 1.12 : 1), // scales every decay time
    detune: spec.detune ?? (concert ? 1.95 : 1), // cents between unison strings
    after: spec.after ?? (concert ? 0.115 : 0.13), // aftersound level relative to the prompt sound
    hammer: spec.hammer ?? (concert ? 1.5 : 1), // hammer and key noise
    width: spec.width ?? (concert ? 0.74 : 0.5), // stereo spread by pitch (player's view: bass left)
    voicing: spec.voicing ?? (concert ? [1.2, -1.8, -1] : [2, -1.5, 0.5]), // dB for top, inner and bottom notes
    damp: spec.damp ?? 0.2, // damper T60 in seconds, mid range
    undamped: spec.undamped ?? 90, // MIDI note from which strings have no dampers
    roll: spec.roll ?? 0.028, // seconds between the notes of a rolled chord (~)
    grace: spec.grace ?? 0.055, // seconds per grace note
    release: spec.release ?? 0.96, // share of the written length the key stays down
    gain: spec.gain ?? 1,
    maxLen: spec.maxLen ?? 24,
  };

  // Bound scratch space even when the pedal sustains a note for many seconds.
  const buf = new Float64Array(256);
  const silent = partial(1, 0, 1, 0, 1, 1, 0, 0); // partner for an odd last partial

  function strike(out, ctx, t, m, hv, gainMul, keyUp, seed) {
    const N = out.L.length;
    const i0 = Math.round(t * SR);
    if (i0 >= N || m < 12 || m > 120) return;
    const r = rng(seed);
    const f0 = mtof(m) * pow(2, stretchCents(m) / 1200);
    const B = inharmonicity(m);
    const beta = 0.112 + 0.02 * r(); // strike point as a share of the string length
    const det = pow(2, (S.detune * (0.6 + 0.8 * r())) / 2400); // half the unison spread, each way
    // Calibrated against measurements of recorded grand-piano notes (tools/piano_compare.py): partial slopes,
    // the high cliff near 4.5 kHz, a fast first second (about -25 dB/s) and a quiet, slow aftersound.
    const fc = Math.max(1.5 * f0, (S.felt[0] + S.felt[1] * pow(hv, S.felt[2])) * S.bright);
    const slope = 2.5;
    // partials fall off as k^-gam; a hard blow on a bass string sets more of its upper partials going
    const gam = 1.2 - S.bassBright * hv * hv * clamp((60 - m) / 24, 0, 1);
    const T1 = 2.5 * S.decay * pow(f0 / 262, -0.12); // prompt-sound T60 of the fundamental
    const T2 = 24 * S.decay * pow(f0 / 262, -0.45); // aftersound T60
    const damped = m < S.undamped;
    const td = damped ? Math.max(keyUp, ctx.damperAt ? ctx.damperAt(keyUp) : keyUp) : Infinity;
    const dampT60 = S.damp * (f0 < 130 ? 2.4 : f0 < 260 ? 1.5 : 1);
    const lenSec = Math.min(S.maxLen, T2 * 1.15, damped ? td - t + dampT60 * 1.3 : Infinity);
    const n = Math.min(N - i0, Math.ceil(lenSec * SR));
    if (n <= 0) return;
    const nd = damped ? clamp(Math.round((td - t) * SR), 0, n) : n; // damper onset (sample)
    const rd = exp(-LN1000 / (dampT60 * SR));
    const partials = [];
    const thr = 2e-6;
    // On the concert piano the same key has the same soundboard response on
    // every strike. Keep this separate from the performer's varying touch.
    const board = concert ? rng(Math.imul(Math.round(m * 4), 0x9e3779b1)) : null;
    const treble = clamp((m - 51) / 21, 0, 1), bass = clamp((54 - m) / 18, 0, 1);
    const slopeK = concert ? gam + 0.95 * treble - 0.35 * bass : gam;
    for (let k = 1; k <= 72; k++) {
      const fk = k * f0 * Math.sqrt(1 + B * k * k);
      if (fk > 16000 || fk > 0.45 * SR) break;
      let a = pow(k, -slopeK);
      a *= 0.12 + 0.88 * Math.abs(sin(Math.PI * k * beta)); // strike-point comb
      a /= 1 + pow(fk / fc, slope); // hammer felt: opens with velocity
      a /= 1 + pow(fk / 4200, 8); // the high cliff every note shows
      const q4 = pow(fk / 120, 4);
      a *= q4 / (1 + q4); // soundboard radiation: weak bass fundamentals
      let phase = 0, spread = det, prompt = 1, ring = 1;
      if (board) {
        // Bass strings carry more upper partials for longer. In the treble
        // the fundamental stands out and the bright part of the attack dies early.
        a *= (1 + (2 * board() - 1) * (k === 1 ? 0.17 : 0.48)) * (1 + 0.35 * treble) / (1 + 0.75 * bass * bass);
        a *= 1 + 0.2 / (k * k);
        phase = (2 * board() - 1) * Math.PI;
        spread *= 1 + (2 * board() - 1) * 0.000225 * S.detune;
        const high = (k - 1) / 4;
        prompt = (1 + 0.45 * high) * (1 + 0.5 * treble - 0.25 * bass) * (0.64 + 0.72 * board());
        ring = 1 + 0.7 * high;
      }
      if (a < 2e-4) continue;
      const T1k = Math.max(0.05, (T1 * pow(k, 0.2)) / (1 + pow(fk / 3500, 2)));
      const T2k = Math.max(0.1, T2 / (1 + pow(fk / 4000, 2)));
      const r1 = exp(-LN1000 / (T1k * SR) * prompt);
      const r2 = exp(-LN1000 / (T2k * SR) * ring);
      const w1 = (2 * Math.PI * fk * spread) / SR, w2 = (2 * Math.PI * fk) / spread / SR;
      const c1 = cos(w1), s1 = sin(w1), c2 = cos(w2), s2 = sin(w2);
      partials.push(partial(c1, s1, c2, s2, r1, r2, a * (1 - S.after), a * S.after, phase));
    }
    // hammer contact: a short rise, longer for soft blows
    const na = Math.max(2, Math.round(((concert ? 0.008 : 0.0012) + 0.0035 * (1 - hv)) * SR));
    // hammer and key noise: a filtered click and a low knock, both scaled with the blow
    const nh = Math.min(n, Math.round(0.03 * SR));
    const kc = 1 - exp((-2 * Math.PI * (1200 + 3200 * hv)) / SR);
    const hn = 0.035 * S.hammer * hv * (1 + Math.max(0, m - 66) / 12); // the treble is more percussive
    const wk = (2 * Math.PI * (55 + 30 * r())) / SR;
    let lp = 0;
    // mix, panned by pitch
    const amp = 0.32 * hv * hv * S.gain * gainMul;
    const [gl, gr] = ctx.pan(clamp(((m - 62) / 36) * S.width, -1, 1));
    const L = out.L, R = out.R;
    for (let pos = 0; pos < n && (partials.length || pos < nh);) {
      // Test each partial's cutoff every 256 frames, restarting the interval
      // at the exact sample where the damper falls.
      const end = Math.min(pos < nd ? nd : n, pos + buf.length);
      const damp = pos < nd ? 1 : rd;
      buf.fill(0);
      let live = 0;
      for (let j = 0; j < partials.length; j += 2) {
        const p = partials[j], q = partials[j + 1] ?? silent;
        addPair(buf, end - pos, p, q, damp);
        if (p.g1 + p.g2 >= thr) partials[live++] = p;
        if (q.g1 + q.g2 >= thr) partials[live++] = q;
      }
      partials.length = live;
      for (let i = pos; i < Math.min(na, end); i++) buf[i - pos] *= 0.5 - 0.5 * cos((Math.PI * i) / na);
      for (let i = pos; i < Math.min(nh, end); i++) {
        lp += kc * (r() * 2 - 1 - lp);
        const e = exp(-i / (0.0035 * SR));
        buf[i - pos] += hn * (lp * e + 0.6 * sin(wk * i) * exp(-i / (0.012 * SR)));
      }
      for (let i = pos; i < end; i++) {
        const y = buf[i - pos] * amp;
        L[i0 + i] += y * gl;
        R[i0 + i] += y * gr;
      }
      pos = end;
    }
  }

  return {
    range: [21, 108],
    render(ev, out, ctx) {
      if (ev.midi == null) return;
      const lvl = ctx.levelAt(ev.t);
      let hv = clamp(0.1 + 0.88 * lvl, 0.05, 1) * Math.sqrt(ev.vel / 0.8);
      let vdb = 0;
      if (ev.cn > 1) vdb = ev.ci === ev.cn - 1 ? S.voicing[0] : ev.ci === 0 ? S.voicing[2] : S.voicing[1];
      hv = clamp(hv * db(vdb * 0.5), 0.03, 1);
      const roll = ev.art.includes('~') && ev.cn > 1 ? ev.ci * S.roll : 0;
      const t = ev.t + roll;
      const frac = ev.art.includes('^') ? 0.42 : ev.art.includes('_') ? 1.04 : S.release;
      strike(out, ctx, t, ev.midi, hv, db(vdb), t + Math.max(0.03, ev.dur * frac), ev.seed);
      if (ev.grace && ev.grace.length && ev.ci === 0) {
        const g = ev.grace;
        g.forEach((gm, i) => {
          const gt = Math.max(0, ev.t - (g.length - i) * S.grace);
          strike(out, ctx, gt, gm, hv * 0.85, 0.85, gt + S.grace * 1.2, (ev.seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0);
        });
      }
    },
  };
}
