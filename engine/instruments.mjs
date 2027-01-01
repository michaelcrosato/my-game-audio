// instruments.mjs: every instrument is a small function of note events -> samples. Nothing is sampled.
// An instrument spec is plain data (see songs/*.mjs); build(spec) returns { range, render(ev, out, ctx) }.
// ev: { t, dur, midi | drum, vel, art, seed, pan, level, next, ci, prevMidi, legato }
// out: { L, R } part buffers. ctx: { pan(p) -> [gl, gr], levelAt(t) -> 0..1 }
import { tanh, exp, sin, cos } from './math.mjs';
import { pow, SR, frameOf, TAU, rng, mtof, db, clamp, Saw, Pulse, SVF, svfG, Biquad, OnePole, ADSR, levelGain } from './dsp.mjs';
import { piano } from './piano.mjs';
import { plate, bell } from './metal.mjs';

export const exp2s = (s) => {
  // 2^(s/12) for small s (|s| < 2 semitones): quadratic approximation, < 0.2 cent error.
  const x = s * 0.057762265;
  return 1 + x + x * x * 0.5 + x * x * x * 0.1666667;
};

export function noteLevels(ev, ctx, n) {
  // Sample dynamics every 64 frames. Convert to gain at that same rate once for the whole section of players.
  const blocks = Math.ceil(n / 64) + 1;
  const a = new Float64Array(blocks);
  for (let b = 0; b < blocks; b++) a[b] = ctx.levelAt(ev.t + (b * 64) / SR);
  return a;
}

// ---------------------------------------------------------------------------------------------------------------
// NES 2A03-style channels: 4-bit volume, NES period quantization, 32-step triangle, 15-bit LFSR noise.
// Instruments are FamiTracker-style macros at 60 Hz: vol, duty, arp, pitch (cents/frame), vib, release.
// ---------------------------------------------------------------------------------------------------------------
const CPU = 1789773;
const NOISE_PERIODS = [4, 8, 16, 32, 64, 96, 128, 160, 202, 254, 380, 508, 762, 1016, 2034, 4068];
const TRI_SEQ = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const DUTY = [0.125, 0.25, 0.5, 0.75];
const macro = (m, i) => (m && m.length ? m[Math.min(i, m.length - 1)] : 0);

export function chip(spec) {
  const { ch = 'pulse', vol = [15], duty = [2], arp = null, pitch = null, vib = null, release = [], kit = null, gain = 1 } = spec;
  const chGain = (ch === 'pulse' ? 1 : ch === 'tri' ? 1.13 : 0.66) * gain * 0.5;
  return {
    range: ch === 'tri' ? [28, 96] : [33, 108],
    render(ev, out, ctx) {
      const [gl, gr] = ctx.pan(ev.pan);
      const i0 = frameOf(ev.t);
      const p = ch === 'noise' && kit ? kit[ev.drum] : null;
      if (ch === 'noise' && kit && !p) throw new Error(`chip noise: unknown drum "${ev.drum}"`);
      const volM = p ? p.vol : vol;
      const relM = p ? p.release ?? [] : release;
      const gateS = p ? volM.length / 60 : ev.dur;
      const lenS = Math.min(ev.next, gateS + relM.length / 60);
      const n = Math.max(1, Math.round(lenS * SR));
      const gateN = Math.round(gateS * SR);
      const velScale = clamp(ev.vel / 0.8, 0.2, 1.25);
      const fade = Math.round(0.0015 * SR);
      const r = rng(ev.seed);
      let reg = (Math.floor(r() * 32766) + 1) & 0x7fff;
      const pulse = new Pulse(0);
      let triPh = 8 / 32; // start mid-wave: no click
      let acc = 0;
      for (let k = 0; k < n; k++) {
        const fr = Math.floor((k * 60) / SR);
        const gate = k < gateN;
        let v = gate ? macro(volM, fr) : macro(relM, fr - Math.floor((gateN * 60) / SR));
        if (ch !== 'tri') v = clamp(Math.round(v * velScale), 0, 15);
        else v = gate || relM.length ? 15 : 0;
        let y = 0;
        if (ch === 'noise') {
          const per = NOISE_PERIODS[clamp(Array.isArray(p.period) ? macro(p.period, fr) : p.period, 0, 15)];
          const short = p.mode === 'short';
          const cps = CPU / per / SR;
          acc += cps;
          let hi = 0, cnt = 0;
          if (acc < 1) {
            hi = (reg & 1) === 0 ? 1 : 0;
            cnt = 1;
          }
          while (acc >= 1) {
            const fb = (reg & 1) ^ ((reg >> (short ? 6 : 1)) & 1);
            reg = (reg >> 1) | (fb << 14);
            hi += (reg & 1) === 0 ? 1 : 0;
            cnt++;
            acc -= 1;
          }
          y = (2 * (hi / cnt) - 1) * (v / 15);
        } else {
          let semis = ev.midi + macro(arp, fr);
          let cents = 0;
          if (pitch) for (let q = 0; q <= Math.min(fr, pitch.length - 1); q++) cents += pitch[q];
          if (vib && fr >= (vib[2] ?? 0)) cents += vib[1] * sin((TAU * vib[0] * (fr - (vib[2] ?? 0))) / 60);
          const f = mtof(semis + cents / 100);
          if (ch === 'pulse') {
            const timer = clamp(Math.round(CPU / (16 * f) - 1), 8, 2047);
            const fq = CPU / (16 * (timer + 1));
            y = pulse.next(fq / SR, DUTY[macro(duty, fr) & 3]) * (v / 15);
          } else {
            const timer = clamp(Math.round(CPU / (32 * f) - 1), 2, 2047);
            const fq = CPU / (32 * (timer + 1));
            triPh += fq / SR;
            if (triPh >= 1) triPh -= 1;
            y = (TRI_SEQ[Math.floor(triPh * 32)] / 7.5 - 1) * (v / 15);
          }
        }
        if (k > n - fade) y *= (n - k) / fade;
        y *= chGain;
        const i = i0 + k;
        if (i < out.L.length) {
          out.L[i] += y * gl;
          out.R[i] += y * gr;
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Virtual analog: band-limited oscillators, unison, state-variable filter with envelope, glide, vibrato.
// ---------------------------------------------------------------------------------------------------------------
export function va(spec) {
  const {
    osc = 'saw', duty = 0.5, unison = 1, detune = 0, spread = 0, sub = 0, noise = 0, glide = 0, vib = null, gain = 1,
    range = [24, 108], filter = {}, amp = {},
  } = spec;
  const F = { type: 'lp24', cutoff: 3000, res: 0.15, env: 2, key: 0.3, a: 0.005, d: 0.3, s: 0.35, r: 0.3, vel: 0.5, ...filter };
  const A = { a: 0.005, d: 0.25, s: 0.8, r: 0.25, ...amp };
  return {
    range,
    render(ev, out, ctx) {
      const r = rng(ev.seed);
      const f0 = mtof(ev.midi);
      const fStart = glide > 0 && ev.legato && ev.prevMidi != null ? mtof(ev.prevMidi) : f0;
      const onN = Math.round(ev.dur * SR);
      const n = onN + Math.round(A.r * SR);
      const i0 = frameOf(ev.t);
      const voices = [];
      for (let u = 0; u < unison; u++) {
        const pos = unison > 1 ? (u / (unison - 1)) * 2 - 1 : 0;
        const cents = detune * pos + (unison > 1 ? (r() - 0.5) * detune * 0.15 : 0);
        const [gl, gr] = ctx.pan(clamp(ev.pan + spread * pos, -1, 1));
        voices.push({ saw: new Saw(r()), pul: new Pulse(r()), ph: r(), ratio: pow(2, cents / 1200), gl, gr });
      }
      const subOsc = new Pulse(0);
      const norm = gain / Math.sqrt(unison);
      const ampEnv = new ADSR(A.a, A.d, A.s, A.r);
      const filEnv = new ADSR(F.a, F.d, F.s, F.r, 'lin');
      const fL = [new SVF(), new SVF()], fR = [new SVF(), new SVF()];
      const k = 2 * (1 - 0.97 * clamp(F.res, 0, 1));
      const velF = 1 - F.vel + F.vel * ev.vel;
      const keyF = pow(f0 / 261.63, F.key);
      const stereo = unison > 1 && spread > 0;
      const [monoL, monoR] = ctx.pan(ev.pan);
      let g = svfG(F.cutoff);
      let vibPh = 0;
      for (let s = 0; s < n; s++) {
        const t = s / SR;
        const gate = s < onN;
        const ae = ampEnv.next(gate);
        const fe = filEnv.next(gate);
        if ((s & 3) === 0) {
          const fc = F.cutoff * keyF * pow(2, F.env * fe * velF);
          g = svfG(fc);
        }
        let semis = 0;
        if (vib && t > (vib[2] ?? 0)) {
          vibPh += (TAU * vib[0]) / SR;
          semis += vib[1] * sin(vibPh) * Math.min(1, (t - (vib[2] ?? 0)) / 0.3);
        }
        let f = fStart === f0 ? f0 : f0 * pow(fStart / f0, exp(-t / Math.max(1e-3, glide)));
        if (semis) f *= exp2s(semis);
        let sl = 0, sr = 0;
        for (let u = 0; u < voices.length; u++) {
          const V = voices[u];
          const dt = (f * V.ratio) / SR;
          let y;
          if (osc === 'saw') y = V.saw.next(dt);
          else if (osc === 'square' || osc === 'pulse') y = V.pul.next(dt, duty);
          else {
            V.ph += dt;
            if (V.ph >= 1) V.ph -= 1;
            y = osc === 'tri' ? 1 - 4 * Math.abs(V.ph - 0.5) : sin(TAU * V.ph);
          }
          if (stereo) {
            sl += y * V.gl;
            sr += y * V.gr;
          } else sl += y;
        }
        if (sub) {
          const y = subOsc.next(f / 2 / SR, 0.5) * sub;
          sl += y * 0.7;
          sr += y * 0.7;
        }
        if (noise) {
          const y = (r() * 2 - 1) * noise;
          sl += y;
          sr += y;
        }
        const yl = filt(fL, sl);
        const yr = stereo ? filt(fR, sr) : 0;
        const i = i0 + s;
        if (i >= out.L.length) break;
        const a = ae * norm * ev.vel;
        if (stereo) {
          out.L[i] += yl * a;
          out.R[i] += yr * a;
        } else {
          out.L[i] += yl * a * monoL;
          out.R[i] += yl * a * monoR;
        }
      }
      function filt(fs, x) {
        if (F.type === 'none') return x;
        if (F.type === 'hp') {
          fs[0].tick(x, g, k);
          return fs[0].hp;
        }
        if (F.type === 'bp') {
          fs[0].tick(x, g, k);
          return fs[0].bp;
        }
        let y = fs[0].tick(x, g, k);
        if (F.type === 'lp24') y = fs[1].tick(y, g, k);
        return y;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// FM (two parallel 2-operator stacks): electric pianos, bells, mallets.
// ---------------------------------------------------------------------------------------------------------------
export function fm(spec) {
  const {
    ratio = 1, index = 2.4, indexEnd = 0.4, indexTime = 0.9, ratio2 = 14, index2 = 0, time2 = 0.04, mix2 = 0.4,
    amp = {}, detune = 3, width = 0.25, gain = 1, range = [28, 103],
  } = spec;
  const A = { a: 0.002, d: 1.6, s: 0, r: 0.35, ...amp };
  return {
    range,
    render(ev, out, ctx) {
      const f0 = mtof(ev.midi);
      const onN = Math.round(ev.dur * SR);
      const n = onN + Math.round(A.r * SR);
      const i0 = frameOf(ev.t);
      const sides = [
        { ratio: pow(2, -detune / 1200), pan: ev.pan - width },
        { ratio: pow(2, detune / 1200), pan: ev.pan + width },
      ];
      const v = ev.vel;
      for (const S of sides) {
        const [gl, gr] = ctx.pan(S.pan);
        const env = new ADSR(A.a, A.d * pow(261.6 / f0, 0.3), A.s, A.r);
        let pc = 0, pm = 0, pm2 = 0;
        const fc = f0 * S.ratio;
        const dc = (TAU * fc) / SR, dm = dc * ratio, dm2 = dc * ratio2;
        for (let s = 0; s < n; s++) {
          const t = s / SR;
          const e = env.next(s < onN);
          if (e < 1e-5 && s > onN) break;
          const I = (indexEnd + (index - indexEnd) * exp(-t / indexTime)) * (0.5 + 0.5 * v);
          const I2 = index2 * exp(-t / time2) * v;
          pc += dc; pm += dm; pm2 += dm2;
          if (pc > TAU) pc -= TAU;
          if (pm > TAU) pm -= TAU;
          if (pm2 > TAU) pm2 -= TAU;
          let y = sin(pc + I * sin(pm));
          if (index2) y += mix2 * sin(pc + I2 * sin(pm2));
          y *= e * v * gain * 0.5;
          const i = i0 + s;
          if (i >= out.L.length) break;
          out.L[i] += y * gl;
          out.R[i] += y * gr;
        }
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Extended Karplus-Strong (Jaffe & Smith): plucked strings for guitar, bass, harp. Pick position comb,
// tuning allpass, loop-gain from a T60, palm mute (art ^), damping at note-off, strum offset for chords.
// ---------------------------------------------------------------------------------------------------------------
export function pluck(spec) {
  const {
    bright = 0.5, pick = 0.13, decay = 3, ref = 130.8, damp = 0.3, muteT = 0.08, pmT = 0.16, strum = 0.007,
    ring = false, gain = 1, range = [28, 100], vib = null, keyTrack = 0,
  } = spec;
  return {
    range,
    render(ev, out, ctx) {
      const r = rng(ev.seed);
      const f0 = mtof(ev.midi);
      const pm = ev.art.includes('^');
      const S = pm ? 0.5 : clamp(damp, 0.05, 0.5);
      const N = SR / f0;
      let L = Math.floor(N - S - 0.15);
      if (L < 2) L = 2;
      const dap = N - S - L;
      const C = (1 - dap) / (1 + dap);
      const T60 = pm ? pmT : decay * pow(ref / f0, 0.45);
      const w0 = (TAU * f0) / SR;
      const H = Math.hypot(1 - S + S * cos(w0), S * sin(w0));
      const rho = Math.min(0.99995, pow(10, -3 / (T60 * f0)) / H);
      const rhoM = Math.min(rho, pow(10, -3 / (muteT * f0)) / H);
      const soft = spec.dyn === 'touch' ? clamp(ctx.levelAt(ev.t) / 0.7, 0.3, 1.3) : 1; // plucked gently, a string is darker too
      const br = (pm ? bright * 0.45 : bright) * (0.55 + 0.45 * ev.vel) * (0.55 + 0.45 * soft);
      const lp = new OnePole(Math.min(18000, f0 * (1.5 + 40 * br * br)));
      const ex = new Float64Array(L);
      for (let k = 0; k < L; k++) ex[k] = lp.lp(r() * 2 - 1);
      const P = Math.max(1, Math.round(pick * L));
      const dl = new Float64Array(L);
      let mean = 0;
      for (let k = 0; k < L; k++) {
        dl[k] = ex[k] - (k >= P ? ex[k - P] : 0);
        mean += dl[k];
      }
      mean /= L;
      let rms = 0;
      for (let k = 0; k < L; k++) {
        dl[k] -= mean;
        rms += dl[k] * dl[k];
      }
      rms = Math.sqrt(rms / L) || 1;
      // keyTrack: dB per octave above middle C. A higher string decays faster, which suits an acoustic guitar, but an
      // electric's pickups and amplifier keep a lead line up there as present as the chords below it
      const amp = ((ev.vel * gain * 0.35) / rms) * (keyTrack ? db(keyTrack * Math.max(0, (ev.midi - 60) / 12)) : 1);
      for (let k = 0; k < L; k++) dl[k] *= amp;
      const [gl, gr] = ctx.pan(ev.pan);
      const off = Math.round((ev.ci || 0) * strum * SR);
      const i0 = frameOf(ev.t) + off;
      const onN = Math.round(ev.dur * SR);
      const maxN = Math.round((ring ? T60 * 1.1 : Math.min(T60 * 1.1, ev.dur + muteT * 4)) * SR) + 1;
      const fadeN = Math.round(0.006 * SR);
      const tailGain = (s) => (s > maxN - fadeN ? (maxN - s) / fadeN : 1);
      const xN = Math.round(0.01 * SR);
      let idx = 0, x1 = 0, ax1 = 0, ay1 = 0;
      if (vib) {
        // vibrato needs a moving delay: a longer ring buffer read with linear interpolation instead of the allpass
        const size = Math.ceil(N * 1.2) + 4;
        const ring2 = new Float64Array(size);
        for (let k = 0; k < L; k++) ring2[k] = dl[k];
        let w = L;
        let ph = 0;
        for (let s = 0; s < maxN; s++) {
          const t = s / SR;
          let g = rho;
          if (!ring && s > onN) g = s - onN < xN ? rho + ((rhoM - rho) * (s - onN)) / xN : rhoM;
          const semis = t > vib[2] ? vib[1] * Math.min(1, (t - vib[2]) / 0.25) * sin(ph) : 0;
          if (t > vib[2]) ph += (TAU * vib[0]) / SR;
          const d = SR / (f0 * exp2s(semis)) - S;
          let rp = w - d;
          while (rp < 0) rp += size;
          const i1 = Math.floor(rp), fr = rp - i1;
          const x = ring2[i1] + (ring2[i1 + 1 === size ? 0 : i1 + 1] - ring2[i1]) * fr;
          const f = (1 - S) * x + S * x1;
          x1 = x;
          ring2[w] = f * g;
          w = w + 1 === size ? 0 : w + 1;
          const i = i0 + s;
          if (i >= out.L.length) break;
          const xf = x * tailGain(s);
          out.L[i] += xf * gl;
          out.R[i] += xf * gr;
        }
        return;
      }
      for (let s = 0; s < maxN; s++) {
        let g = rho;
        if (!ring && s > onN) g = s - onN < xN ? rho + ((rhoM - rho) * (s - onN)) / xN : rhoM;
        const x = dl[idx];
        const f = (1 - S) * x + S * x1;
        x1 = x;
        const ap = C * f + ax1 - C * ay1;
        ax1 = f;
        ay1 = ap;
        dl[idx] = ap * g;
        idx = idx + 1 === L ? 0 : idx + 1;
        const i = i0 + s;
        if (i >= out.L.length) break;
        const xf = x * tailGain(s);
        out.L[i] += xf * gl;
        out.R[i] += xf * gr;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Modal synthesis: a bank of two-pole resonators excited by mallet strikes. Timpani, glockenspiel, celesta.
// Art ~ makes a roll (repeated strikes at rollRate for the note's length).
// ---------------------------------------------------------------------------------------------------------------
export function modal(spec) {
  const {
    modes = [[1, 1, 2]], hardness = 3000, noise = 0.2, noiseLP = 3000, velBright = 0.8, rollRate = 15, gain = 1,
    range = [24, 108], tail = 1, dyn = false, damp = 0,
  } = spec;
  return {
    range,
    render(ev, out, ctx) {
      const r = rng(ev.seed);
      const f0 = mtof(ev.midi);
      const roll = ev.art.includes('~');
      const strikes = [];
      if (roll) {
        for (let t = 0; t < ev.dur; t += 1 / rollRate) strikes.push([t + (r() - 0.5) * 0.01, 0.75 + r() * 0.25]);
      } else strikes.push([0, 1]);
      const lv = noteLevels(ev, ctx, Math.round((ev.dur + 0.1) * SR));
      const maxT = Math.max(...modes.map((m) => m[2]));
      // a timpanist lays a hand on the drum where the written note ends and nothing follows (`damp`: seconds to fall 60 dB)
      const hush = damp && ev.next > ev.dur + 0.05 ? Math.max(0.12, ev.dur) : Infinity;
      const n = Math.round(Math.min((roll ? ev.dur : 0) + maxT * tail, hush + 1.7 * damp) * SR);
      // impulses at the strikes; the mallet's softness is a per-mode weight (a soft mallet excites high modes less)
      const exc = new Float64Array(n);
      for (const [ts, sv] of strikes) {
        const s0 = Math.max(0, Math.round(ts * SR));
        const lvl = roll ? lv[Math.min(lv.length - 1, s0 >> 6)] : 1;
        if (s0 < n) exc[s0] += sv * (roll ? levelGain(lvl) : 1);
      }
      const [gl, gr] = ctx.pan(ev.pan);
      const i0 = frameOf(ev.t);
      const lvl0 = dyn ? ctx.levelAt(ev.t) : 1;
      const v = dyn ? clamp(ev.vel * (0.55 + 0.6 * lvl0), 0.05, 1) : ev.vel; // dynamics: louder blows are brighter too
      const dg = dyn && !roll ? levelGain(lvl0) : 1;
      const y = new Float64Array(n);
      modes.forEach(([ratio, amp, t60], j) => {
        const f = f0 * ratio;
        if (f > SR * 0.45) return;
        const w = (TAU * f) / SR;
        const rr = pow(10, -3 / (t60 * SR));
        const a1 = 2 * rr * cos(w), a2 = -rr * rr;
        const vb = pow(v, 1 + velBright * j * 0.5);
        const mallet = 1 / (1 + pow(f / (hardness * (0.6 + 0.4 * v)), 2));
        const scale = amp * vb * mallet * sin(w) * 0.6;
        let y1 = 0, y2 = 0;
        // a mode that dies before the others is left alone once it is 100 dB down
        for (let s = 0, end = Math.min(n, Math.round((strikes.at(-1)[0] + 1.7 * t60) * SR)); s < end; s++) {
          const yy = exc[s] * scale + a1 * y1 + a2 * y2;
          y2 = y1;
          y1 = yy;
          y[s] += yy;
        }
      });
      if (hush < Infinity) {
        const k = exp(-6.9 / (damp * SR));
        for (let s = Math.round(hush * SR), g = 1; s < n; s++) y[s] *= g *= k;
      }
      const nl = new OnePole(noiseLP);
      for (const [ts, sv] of strikes) {
        const s0 = Math.max(0, Math.round(ts * SR));
        const nn = Math.round(0.012 * SR);
        for (let k = 0; k < nn && s0 + k < n; k++) y[s0 + k] += nl.lp(r() * 2 - 1) * noise * sv * v * exp(-k / (0.003 * SR));
      }
      for (let s = 0; s < n; s++) {
        const i = i0 + s;
        if (i >= out.L.length) break;
        const val = y[s] * gain * v * dg;
        out.L[i] += val * gl;
        out.R[i] += val * gr;
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Drum kit: every token is a synthesized hit (kick, snare, hats, cymbals, toms, clap, swell).
// ---------------------------------------------------------------------------------------------------------------
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

// What an exponential loses in one sample: a fall by e in tau seconds, and by 60 dB in t60. Multiplied up sample by
// sample, they cost next to nothing beside working each value out
const perE = (tau) => exp(-1 / (tau * SR)), per60 = (t60) => pow(10, -3 / (t60 * SR));
/** One hit of a kit's sound `p`: { y, g }, the samples and how loud `v` makes them. Those of plates and bells are kept, so leave them be. */
export function hit(p, v, r, len) {
  const n = Math.round(len * SR), g = v * (p.gain ?? 1);
  if (p.type === 'plate') return { y: plate(p, v, r, n), g };
  if (p.type === 'bell') return { y: bell(p, r, n), g };
  const y = new Float64Array(n);
  const T = p.type;
  if (T === 'kick' || T === 'tom') {
    let ph = 0;
    const hp = new OnePole(2500), click = p.click ?? 0, thump = (p.thump ?? 0) * 0.3, top = p.drive ? tanh(p.drive) : 1;
    const kBend = perE(p.pd), kBody = per60(p.d), kClick = perE(0.0025), kThump = perE(0.02);
    let bend = 1, body = 1, tick = 1, thud = 1;
    for (let s = 0; s < n; s++) {
      ph += (TAU * (p.f0 + (p.f1 - p.f0) * bend)) / SR;
      let x = sin(ph) * body;
      x += click * hp.hp(r() * 2 - 1) * tick;
      x += thump * (r() * 2 - 1) * thud;
      y[s] = p.drive ? tanh(x * p.drive) / top : x;
      bend *= kBend; body *= kBody; tick *= kClick; thud *= kThump;
    }
  } else if (T === 'snare') {
    const [fa, fb] = p.tone;
    let pa = 0, pb = 0;
    const hp = new Biquad('hp', p.nf[0], 0.7), lp = new Biquad('lp', p.nf[1], 0.7);
    const gtl = new OnePole(5200), gth = new OnePole(450), snap = (p.snap ?? 0.5) * 3, bodyMix = p.bodyMix ?? 0.55, noiseMix = p.noiseMix ?? 0.85;
    const kBend = perE(0.01), kBody = per60(p.td), kWires = per60(p.nd), kSnap = perE(0.006);
    let bend = 1, tone = 1, wires = 1, crack = 1;
    for (let s = 0; s < n; s++) {
      const t = s / SR;
      pa += (TAU * fa * (1 + 0.25 * bend)) / SR;
      pb += (TAU * fb * (1 + 0.2 * bend)) / SR;
      const body = (sin(pa) * 0.65 + sin(pb) * 0.35) * tone;
      const white = r() * 2 - 1;
      const nz = lp.tick(hp.tick(white)) * wires * (1 + snap * crack);
      y[s] = body * bodyMix + nz * noiseMix;
      bend *= kBend; tone *= kBody; wires *= kWires; crack *= kSnap;
      if (p.gate) {
        // 1980s gated reverb: a dense plateau of filtered noise that is cut off hard
        const [lvl, hold, rel] = p.gate;
        const g = t < hold ? 1 - 0.35 * (t / hold) : exp(-(t - hold) / rel);
        y[s] += gtl.lp(gth.hp(r() * 2 - 1)) * lvl * g * Math.min(1, t / 0.008);
      }
    }
  } else if (T === 'metal') {
    const oscs = METAL.map((f) => new Pulse(r()));
    const scale = p.scale ?? 1;
    const bp = new Biquad('bp', p.bp ?? 10000, p.q ?? 0.9), hp = new Biquad('hp', p.hp ?? 7000, 0.7), hp2 = new Biquad('hp', p.hp ?? 7000, 0.7);
    const ns = new Biquad('hp', p.hp ?? 7000, 0.7), sw = p.swell ?? 0, metal = p.metal ?? 0.6, attack = p.attack ?? 0.6, steps = METAL.map((f) => (f * scale) / SR);
    const kRing = per60(p.d), kTick = perE(0.004);
    let ring = 1, tick = 1;
    for (let s = 0; s < n; s++) {
      const t = s / SR;
      let m = 0;
      for (let k = 0; k < 6; k++) m += oscs[k].next(steps[k], 0.5);
      const x = hp2.tick(hp.tick(bp.tick(m * metal))) + ns.tick(r() * 2 - 1) * (1 - metal);
      y[s] = x * (sw ? Math.min(1, (t / sw) * (t / sw)) : 1) * ring * (1 + attack * tick);
      if (t >= sw) ring *= kRing;
      tick *= kTick;
    }
  } else if (T === 'clap') {
    const bp = new Biquad('bp', 1250, 1.4), hands = [0, 0.011, 0.023, 0.034].map((o) => ({ o, g: 1 })), kHand = perE(0.006), kRoom = perE(p.d ?? 0.18);
    let room = 1;
    for (let s = 0; s < n; s++) {
      const t = s / SR;
      let env = 0;
      for (const h of hands) if (t >= h.o && t - h.o < 0.03) {
        env += h.g;
        h.g *= kHand;
      }
      env += room * 0.35;
      room *= kRoom;
      y[s] = bp.tick(r() * 2 - 1) * env * 2;
    }
  } else if (T === 'noise') {
    const bp = new Biquad('bp', p.bp ?? 5000, p.q ?? 0.6), sw = p.swell ?? 0, k = per60(p.d);
    let fall = 1;
    for (let s = 0; s < n; s++) {
      const t = s / SR;
      y[s] = bp.tick(r() * 2 - 1) * (sw ? Math.min(1, (t / sw) * (t / sw)) : 1) * fall;
      if (t >= sw) fall *= k;
    }
  } else throw new Error(`drums: unknown hit type ${T}`);
  return { y, g };
}

export function drums(spec) {
  const { kit, gain = 1 } = spec;
  return {
    range: [0, 127],
    render(ev, out, ctx) {
      let p = kit[ev.drum];
      if (!p) throw new Error(`drums: unknown token "${ev.drum}"`);
      if (p.swell === 'dur') p = { ...p, swell: ev.dur }; // a swell lasts as long as the written note
      const r = rng(ev.seed);
      const len = p.len ?? (p.type === 'metal' || p.type === 'noise' ? p.d * 1.05 + (p.swell ?? 0) : (p.d ?? p.nd ?? 0.4) * 1.1);
      const v = ev.vel * (1 + (r() - 0.5) * 0.06);
      const { y, g } = hit(p, v, r, Math.max(0.02, p.swell ? ev.dur + p.d : len));
      const [gl, gr] = ctx.pan(clamp(ev.pan + (p.pan ?? 0), -1, 1));
      const i0 = frameOf(ev.t) + Math.round((p.late ?? 0) * SR);
      for (let s = 0; s < y.length; s++) {
        const i = i0 + s;
        if (i >= out.L.length) break;
        const val = y[s] * g * gain;
        out.L[i] += val * gl;
        out.R[i] += val * gr;
      }
    },
  };
}

export const BUILDERS = { chip, va, fm, pluck, modal, drums, piano }; // tone.mjs adds `tone` and `choir`

// The types with no dynamics of their own: a plucked string, an FM or analog synth, the chip, a drum kit
const NO_DYN = new Set(['pluck', 'fm', 'va', 'chip', 'drums']);

export function build(spec) {
  const b = BUILDERS[spec.type];
  if (!b) throw new Error(`unknown instrument type "${spec.type}" (known: ${Object.keys(BUILDERS).join(', ')})`);
  const inst = b(spec);
  // dyn: such an instrument plays the score's dynamic at each note's start, on the orchestra's scale (pp to ff about
  // 17 dB), and unmarked music (level 0.7) as before; 'touch': in its tone as well (a plucked string). Each of them takes
  // its output gain from ctx.pan.
  if (spec.dyn && NO_DYN.has(spec.type)) {
    const render = inst.render;
    const ref = levelGain(0.7);
    inst.render = (ev, out, ctx) => {
      const g = levelGain(ctx.levelAt(ev.t)) / ref;
      return render(ev, out, { ...ctx, pan: (p) => { const [l, r] = ctx.pan(p); return [l * g, r * g]; } });
    };
  }
  return inst;
}

// Shared ranges (MIDI, sounding) so the critic can flag notes an instrument cannot play.
export const RANGES = {
  violin: [55, 100], viola: [48, 88], cello: [36, 79], bass: [28, 67], horn: [34, 77], trumpet: [52, 82],
  trombone: [40, 72], tuba: [28, 65], timpani: [38, 57], harp: [24, 103], glock: [79, 108], celesta: [60, 108],
  soprano: [60, 81], alto: [53, 74], tenor: [48, 69], baritone: [43, 65], guitar: [38, 88], bassguitar: [26, 60],
  piano: [21, 108],
};
export { db, levelGain };
