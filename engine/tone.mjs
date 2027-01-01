// tone.mjs: the instruments that sustain (bowed strings, brass, woodwinds) from their measured spectra, and singers from
// the shape of their throats (singer.mjs). Nothing is
// sampled: spectra.json holds how loud each instrument is at each frequency, played softly, moderately and loudly, as
// fitted to recorded notes, and every waveform here is computed from those curves.
//
// How a note is made:
// - Its partials are read off the curve at their own frequencies, so formants stay where they are while the melody
//   moves, and one cycle of the wave is built from them (an inverse FFT) at each loudness.
// - A player crossfades between the loudnesses as the note swells, so loud playing is brighter as well as louder.
// - An instrument's body answers every frequency a little differently. Vibrato sweeps each partial over those peaks and
//   dips, which is most of what makes a violin's vibrato shimmer. The wave is built at several points across the
//   vibrato, and the player crossfades between them as the pitch swings.
// - Between joined notes the level falls and climbs again, by as much as was measured on players: a new bow or tongue
//   stroke leaves a gap of 20 to 30 dB, a slur one of about 10. The hall fills it, and the ear hears someone playing.
// - A section is that many players, each with a seat, a body, a pitch, a vibrato and an entry of their own.
// The score's techniques (sul ponticello, spiccato, flutter-tongue, rips...) reshape the curve or the envelope.
import { exp, sin, cos, naturalLog } from './math.mjs';
import { pow, SR, frameOf, TAU, rng, gauss, mtof, db, clamp, hash, levelGain } from './dsp.mjs';
import { BUILDERS } from './instruments.mjs';
import { fft } from './hall.mjs';
import { singer, syllable, consonants, vowelFor } from './singer.mjs';
import SPECTRA from './spectra.json' with { type: 'json' };

const BLOCK = 64; // samples between control values: pitch, loudness and the crossfades glide in straight lines between
const POINTS = SPECTRA.levels.violin[0].length;

// ---------------------------------------------------------------------------------------------------------------
// The spectrum: how loud (dB) partial k sounds at frequency f, at loudness `at` (0 pp, 1 mf, 2 ff)
// ---------------------------------------------------------------------------------------------------------------
const log2 = (x) => naturalLog(x) * Math.LOG2E;
function onCurve(row, f) {
  const x = log2(f / SPECTRA.start) / SPECTRA.step;
  if (x <= 0) return row[0];
  // past the last point (14.7 kHz) the fall goes on
  if (x >= POINTS - 1) return row[POINTS - 1] - 8 * (x - POINTS + 1);
  const i = Math.floor(x);
  return row[i] + (row[i + 1] - row[i]) * (x - i);
}
/** Rows for one note of an instrument: a clarinet's odd and even partials follow curves of their own. */
function rowsOf(name, midi) {
  const all = SPECTRA.levels[name];
  if (!all) throw new Error(`tone: no spectrum "${name}" (${Object.keys(SPECTRA.levels).join(', ')})`);
  if (all.length === 3) return { odd: all, even: all };
  const upper = midi >= (name === 'clarinet' ? 70 : 58) ? 6 : 0; // the register above the break
  return { odd: all.slice(upper, upper + 3), even: all.slice(upper + 3, upper + 6) };
}

// ---------------------------------------------------------------------------------------------------------------
// The body
// ---------------------------------------------------------------------------------------------------------------
// One instrument of a section, or a wind's bore: smooth noise along frequency, its bumps 45 Hz wide at the bottom and a
// fourteenth of the frequency above 630 Hz. -1 to 1. `seed` is the instrument in this player's hands.
function grain(seed, f) {
  const u = f < 630 ? f / 45 : 14 + 14 * naturalLog(f / 630), i = Math.floor(u), t = u - i, s = t * t * (3 - 2 * t);
  const at = (k) => (Math.imul(Math.imul(k + 101, 0x9e3779b1) ^ seed, 0x85ebca6b) >>> 8) / 0x7fffff - 1;
  return at(i) + (at(i + 1) - at(i)) * s;
}
// A soloist's string instrument: a wooden box as a sum of damped modes. The lowest are the known ones (the air in the
// box, then the first bendings of the wood: Bissinger 2008 for the violin), the rest fall about as far apart as they do
// on real boxes, at places and strengths drawn from the seed. In dB about its own third-octave average, which
// spectra.json already holds. A vibrato of a quarter-tone then moves a partial by 3 dB or so, as on recorded violins.
const BOXES = { violin: [45, 275, 407, 475, 541], viola: [36, 230, 330, 361, 452], cello: [22, 98, 145, 175, 200], bass: [14, 62, 90, 104, 118] };
const CENTS = 5, LOWEST = 50, MADE = new Map();
function box(name, seed) {
  const key = `${name}:${seed}`;
  let table = MADE.get(key);
  if (table) return table;
  const [gap, ...known] = BOXES[name], r = rng(seed ^ 0x2545f491), sign = () => (r() < 0.5 ? -1 : 1);
  const modes = known.map((f, i) => [f * (1 + 0.03 * (r() * 2 - 1)), (i === 1 ? 0.4 : 1) * sign()]);
  for (let f = known.at(-1) + gap; f < 10500; f += gap * (0.52 + 0.96 * r())) modes.push([f, db(3 * clamp(gauss(r), -2.5, 2.5)) * sign()]);
  const n = Math.ceil((1200 * log2(10000 / LOWEST)) / CENTS), level = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const f = LOWEST * pow(2, (i * CENTS) / 1200);
    let re = 0, im = 0;
    for (const [m, a] of modes) {
      const x = f / m - m / f;
      if (Math.abs(x) > 1.2) continue; // far from this mode
      // how fast it dies: 1.3% of critical damping at the violin's 400 Hz, less above, twice that where it is held
      const q = 1 / (4 * 0.013 * pow(m / (known[0] * 1.4545), -0.4)), d = 1 + q * q * x * x;
      re += a / d;
      im -= (a * q * x) / d;
    }
    level[i] = 10 * Math.LOG10E * naturalLog(re * re + im * im + 1e-7);
  }
  // about its own average over a third of an octave
  const w = 80, bell = Float64Array.from({ length: 2 * w + 1 }, (_, i) => exp(-0.5 * pow(((i - w) * CENTS) / 204, 2)));
  table = Float32Array.from(level, (v, i) => {
    let sum = 0, all = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) {
      sum += bell[j - i + w] * level[j];
      all += bell[j - i + w];
    }
    return v - sum / all;
  });
  MADE.set(key, table);
  return table;
}
function boxAt(table, f) {
  const x = (1200 * log2(f / LOWEST)) / CENTS, i = Math.floor(x);
  if (i < 0 || i >= table.length - 1) return 0;
  return (table[i] + (table[i + 1] - table[i]) * (x - i)) * (f < 2000 ? 0.85 : Math.max(0.5, 0.85 - 0.35 * log2(f / 2000)));
}

// ---------------------------------------------------------------------------------------------------------------
// One cycle of a wave from its partials
// ---------------------------------------------------------------------------------------------------------------
// Loudness as a meter weighs it, so every note of a scale comes out equally loud whatever its partials
const heard = (f) => {
  const r = (f / 1500) ** 2, low = (f / 60) ** 2;
  return ((1 + (1.51 * r) / (1 + r)) * low) / (1 + low);
};
/** Each partial's level (dB) at a loudness, before any body: [0] is not used. */
function partials(sound, midi, at) {
  const key = `${midi}:${at}`;
  let out = sound.partials.get(key);
  if (!out) {
    const f0 = mtof(midi), rows = sound.voice ? null : rowsOf(sound.spectrum, midi);
    out = new Float64Array(Math.max(1, Math.floor(Math.min(16500, SR * 0.45) / f0)) + 1);
    for (let k = 1; k < out.length; k++) out[k] = rows ? onCurve((k % 2 ? rows.odd : rows.even)[at], (k * f0) / sound.shift) + sound.curve(k * f0, k) : sound.voice.source(k * f0, k, at);
    sound.partials.set(key, out);
  }
  return out;
}
// The waves are kept: every player and part of a kind shares them. Oldest out when they pass 48 MB.
const WAVES = new Map();
let kept = 0;
/**
 * A note's waves at loudness `at`: one cycle at each of `sound.nodes` points across the vibrato, from its lowest pitch
 * to its highest, each with its first sample repeated at the end.
 */
function waves(sound, midi, at, seed) {
  const key = `${sound.key}:${midi}:${at}:${seed}`, old = WAVES.get(key);
  if (old) return old;
  const { nodes: M, body, swing } = sound, f0 = mtof(midi), level = partials(sound, midi, at);
  const K = level.length - 1, wood = sound.box && box(sound.spectrum, seed);
  // what the level of a partial depends on besides its number: the box, the bore or the throat it passes through
  const shape = sound.voice ? sound.voice.throat(sound.vowel, seed, f0) : wood ? (f) => body * boxAt(wood, f) : (f) => body * grain(seed, f);
  const bend = M === 1 ? [1] : Array.from({ length: M }, (_, e) => pow(swing, (2 * e) / (M - 1) - 1));
  let n = 256;
  while (n < 16 * K && n < 4096) n *= 2;
  const amp = Array.from({ length: M }, () => new Float64Array(K + 1));
  let power = 0;
  for (let k = 1; k <= K; k++) {
    const f = k * f0, w = heard(f);
    for (let e = 0; e < M; e++) {
      const a = db(level[k] + shape(f * bend[e]));
      amp[e][k] = a;
      power += (a * a * w) / M;
    }
  }
  // one gain for all the points: the swing moves the partials, and with them the loudness, as it does on the instrument
  const g = 0.5 / Math.sqrt(power * 0.5 || 1), out = [];
  for (let e = 0; e < M; e += 2) {
    // two waves in one transform, the second in the imaginary part
    const re = new Float64Array(n), im = new Float64Array(n), A = amp[e], B = amp[e + 1];
    for (let k = 1; k <= K; k++) {
      // the partials start nearly together, as the string or the lips let go of them, then the body delays each a little
      const phase = 2.6 * grain(seed ^ 0x3c6ef372, k * f0) * sound.scatter, c = sin(phase) * g, s = -cos(phase) * g;
      const a = A[k], b = B ? B[k] : 0;
      re[k] = a * c - b * s; im[k] = a * s + b * c;
      re[n - k] = a * c + b * s; im[n - k] = b * c - a * s;
    }
    fft(im, re); // the inverse: the same transform with the two parts exchanged
    for (const x of B ? [re, im] : [re]) {
      const w = new Float32Array(n + 1);
      w.set(x);
      w[n] = w[0];
      out.push(w);
    }
  }
  WAVES.set(key, out);
  kept += 4 * M * n;
  while (kept > 48e6) {
    const [first, w] = WAVES.entries().next().value;
    WAVES.delete(first);
    kept -= 4 * w.length * (w[0].length - 1);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// The bow's scrape and the player's breath: a second and a half of noise in the instrument's own measured colour, made
// once and read from a different place by every note. A microphone at the instrument hears it, a seat in the hall hardly
// ---------------------------------------------------------------------------------------------------------------
const HISS = new Map(), LOOP = 1 << 16;
function hissOf(name, shift) {
  const key = `${name}:${shift}`;
  let out = HISS.get(key);
  if (!out) {
    const re = new Float64Array(LOOP), im = new Float64Array(LOOP), r = rng(hash(`hiss:${key}`)), row = SPECTRA.noise[name];
    const width = pow(2, SPECTRA.step / 2) - pow(2, -SPECTRA.step / 2);
    for (let k = 40; k < LOOP / 2; k++) {
      const f = (k * SR) / LOOP / shift;
      // the band's level spread over the bins inside it
      const a = Math.sqrt(pow(10, onCurve(row, f) / 10) / ((width * f * shift * LOOP) / SR)) * Math.SQRT1_2, p = TAU * r();
      re[k] = re[LOOP - k] = a * cos(p);
      im[k] = a * sin(p);
      im[LOOP - k] = -im[k];
    }
    fft(im, re);
    out = { wave: Float32Array.from(re), rms: Math.sqrt(re.reduce((sum, x) => sum + x * x, 0) / LOOP) };
    HISS.set(key, out);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Playing techniques, and the kinds of instrument
// ---------------------------------------------------------------------------------------------------------------
const CURVES = { // dB added to the spectrum
  plain: () => 0,
  // near the bridge the fundamental fades and the upper partials come through; over the fingerboard they fall away
  pont: (f, k) => 5 * clamp(log2(f / 900), -1.5, 2) - (k === 1 ? 9 : k === 2 ? 4 : 0),
  tasto: (f) => -7 * Math.max(0, log2(f / 700)),
  harmonic: (f, k) => (k === 1 ? 0 : -16 - 5 * k), // a finger touching the node leaves one pure partial
};
const MUTE = (f) => -5 * Math.max(0, log2(f / 900)); // a mute on the bridge

const KINDS = {
  // body: how deep its peaks and dips are (dB; for a soloist's box, a share of what was modelled). swell: dB a long note
  // grows and falls. scatter: how far the body spreads the phases. late: how much of the brightness arrives after the
  // note does. join: how far the level falls between joined notes (dB, by a new stroke and by a slur) and the seconds it
  // takes to fall and to climb (depths from Strawn 1986). shake: what the vibrato does to loudness (dB) and brightness
  bow: { body: 4, swell: 2.2, scatter: 1, chiff: 3, late: 0.35, join: [22, 11, 0.045, 0.15], shake: [0, 0] },
  brass: { body: 1.2, swell: 1.6, scatter: 0.25, chiff: 2, late: 0.9, join: [32, 17, 0.055, 0.05], shake: [0.6, 0.12] },
  reed: { body: 2, swell: 1.4, scatter: 0.6, chiff: 2, late: 0.5, join: [24, 10, 0.045, 0.06], shake: [1.2, 0.2] },
  air: { body: 1.5, swell: 1.4, scatter: 1, chiff: 3.5, late: 0.4, join: [22, 9, 0.045, 0.08], shake: [1.2, 0.45] },
  voice: { body: 0, swell: 2.4, scatter: 0.35, chiff: 0, late: 0.3, join: [12, 1, 0.05, 0.05], shake: [0.8, 0.1] },
};

const TRACKS = [0, 0, 0].map(() => new Float64Array(512)); // one note's curves, used again by the next
const shakeOf = (vib, kind) => (vib[1] > 0.03 ? kind.shake : [0, 0]);

/**
 * An instrument from its spectrum. The spec: `spectrum` (a name in spectra.json) and `kind` ('bow', 'brass', 'reed',
 * 'air'); `shift` moves the curve along frequency (2: a piccolo from a flute); `players`, `detune` (cents), `timing`
 * (s: how far apart a section enters) and `spread` for a section; `vib` [Hz, semitones, delay s]; `attack`, `release`;
 * `reach` (dB from pp to ff: a violin's is wide, a flute's narrow); `drift` (cents a player's pitch wanders), `swell`
 * (dB), `scoop` (semitones into the note), `muted`, `shortBows` (quick plain notes lifted off the string), and `noise`
 * (bow or breath, beside what a close microphone measured), `gap` (how deep the level falls between joined notes: 0 for
 * a bagpipe, whose bag never stops blowing). A `kind: 'voice'` has a `voice` (soprano, alto, tenor, bass) and a `vowel`
 * for the notes that name none, instead of a spectrum.
 */
export function tone(spec) {
  const kind = Object.hasOwn(KINDS, spec.kind ?? 'bow') && KINDS[spec.kind ?? 'bow'];
  if (!kind) throw new Error(`tone: unknown kind "${spec.kind}" (${Object.keys(KINDS).join(', ')})`);
  const bow = kind === KINDS.bow, solo = (spec.players ?? 1) === 1;
  const {
    spectrum = 'violin', shift = 1, players = 1, detune = solo ? 0 : 6, timing = solo ? 0 : 0.03, spread = 0.25,
    attack = 0.09, release = 0.18, reach: span = 17, noise = 0, drift = 3, swell = kind.swell,
    scoop = 0, gap = 1, flutter = kind === KINDS.brass ? 24 : 18, gain = 1, range = [24, 108], muted = false,
  } = spec;
  const vib = spec.vib === undefined ? [5.6, 0.2, 0.25] : [spec.vib?.[0] ?? 5.6, spec.vib?.[1] ?? 0, spec.vib?.[2] ?? 0]; // null: none
  const sung = kind === KINDS.voice ? singer(spec.voice, { solo }) : null;
  const wooden = bow && solo && !!BOXES[spectrum], body = spec.body ?? (wooden ? 1 : kind.body);
  const widest = Math.max(0.02, vib[1] * 1.3), swing = pow(2, widest / 12); // the widest any player swings, each way
  // points of the swing with a wave each, at most 20 cents apart, or 40. A horn or a clarinet, which hardly swings, needs one
  const nodes = (wooden || sung) && vib[1] >= 0.02 ? Math.max(2, Math.ceil((widest * 200) / (wooden ? 20 : 40)) + 1) : vib[1] > 0.03 ? 2 : 1;
  const kit = hash(sung ? `voice:${spec.voice}` : `${spectrum}:${shift}`), slope = span / 0.72, sounds = new Map();
  const soundOf = (name) => {
    let S = sounds.get(name);
    if (!S) {
      const own = CURVES[name];
      if (sung) S = { voice: sung, vowel: name, nodes, swing, scatter: kind.scatter, partials: new Map(), key: `voice:${spec.voice}:${solo}:${nodes}:${widest}:${name}` };
      else S = { spectrum, shift, body, box: wooden, nodes, swing, scatter: kind.scatter, partials: new Map(), curve: muted ? (f, k) => own(f, k) + MUTE(f) : own, key: `${spectrum}:${shift}:${kind.scatter}:${body}:${wooden}:${nodes}:${widest}:${muted}:${name}` };
      sounds.set(name, S);
    }
    return S;
  };
  // the players of a section keep their seats
  const seats = Array.from({ length: players }, (_, p) => (solo ? 0 : (((p * 0.618034 + 0.21) % 1) * 2 - 1) * spread));

  return {
    range,
    render(ev, out, ctx) {
      // a syllable: the vowel starts on the beat, and what comes before it takes its time from the note before
      const zero = ctx.zero ?? -Infinity; // where the piece begins: nobody sings or plays before it
      const sing = (dur) => (sung && (ev.syl || ev.coda) ? syllable(ev.syl ?? ev.coda, dur, ev.syl ? (ev.open ? 'start' : null) : 'end') : null);
      let words = sing(ev.dur);
      if (words && ev.t - words.lead < zero) { // on the very first beat the consonant has the beat, and the vowel comes after it
        const wait = Math.min(zero - ev.t + words.lead, 0.5 * ev.dur);
        ev = { ...ev, t: ev.t + wait, dur: ev.dur - wait, next: ev.next - wait };
        words = sing(ev.dur);
      }
      const beat = frameOf(ev.t);
      if (words) ev = { ...ev, t: ev.t - words.early, dur: ev.dur + words.early, next: (ev.next ?? Infinity) + words.early };
      const r = rng(ev.seed), a = ev.art, tech = ev.tech ?? [], has = (t) => tech.includes(t);
      const stacc = a.includes('^'), acc = a.includes('!'), leg = a.includes('_');
      const spicc = bow && has('spicc'), legno = bow && has('legno'), port = has('port'), rip = !bow && has('rip');
      const roll = a.includes('~') || has('flz'); // unmeasured: a tremolo on strings, flutter-tongue on winds
      const measured = tech.find((k) => /^trem\d+$/.test(k));
      const stroke = measured ? ((ev.quarter ?? 0.5) * 4) / Number(measured.slice(4)) : 0;
      const sound = soundOf(sung ? vowelFor(ev, spec.vowel ?? 'a') : a.includes('*') && bow ? 'harmonic' : has('pont') ? 'pont' : has('tasto') ? 'tasto' : 'plain');
      const plain = !stacc && !spicc && !legno;

      // shortBows: quick notes the score leaves plain are lifted off, up to three tenths of their length
      const lift = spec.shortBows && bow && !a && !tech.length && !ev.slurNext && ev.dur < 0.35 ? Math.min(1, (0.35 - ev.dur) / 0.18) : 0;
      // the shape of the note: a short note never spends more than a third of itself arriving
      const usual = legno ? 0.002 : spicc ? 0.008 : stacc ? Math.min(0.022, attack) : acc ? Math.min(0.032, attack) : Math.min(attack, 0.34 * ev.dur);
      const att = usual + lift * (Math.min(usual, 0.18 * ev.dur) - usual), rel = legno || spicc ? 0.12 : stacc ? 0.1 : release; // (s to fall 60 dB)
      const durS = lift ? ev.dur * (1 - 0.3 * lift) : legno ? Math.min(ev.dur, 0.09) : spicc ? Math.min(ev.dur * 0.5, 0.12) : stacc ? Math.min(ev.dur * 0.55, 0.22) : words ? words.early + words.ends : ev.dur;
      const dieT = legno ? 0.05 : spicc ? 0.08 : 0, floor = acc ? 0.72 : 0.9, settle = acc ? 0.12 : 0.3;
      // the gap between joined notes, shallower and quicker in fast ones
      const [byStroke, bySlur, fall, climb] = kind.join, brisk = Math.min(1, ev.dur / 0.3), depth = gap * (0.5 + 0.5 * brisk);
      const before = plain && ev.legato ? (leg ? bySlur : byStroke) * depth : 0;
      const after = plain && !lift && (ev.slurNext || Math.abs((ev.next ?? Infinity) - ev.dur) < 0.012) ? (ev.slurNext ? bySlur : byStroke) * depth : 0;
      const envAt = (t) => {
        let e = floor + (1 - floor) * exp((-6.9 * Math.max(0, t - att)) / settle), down = 0;
        if (before) {
          // a slur is back within 35 ms. A new stroke is most of the way back in 20 ms, then grows
          const quick = 0.02 * brisk;
          down = leg ? before * Math.max(0, 1 - t / (0.035 * brisk)) : t < quick ? before + (6 - before) * (t / quick) : 6 * pow(Math.max(1e-6, 1 - (t - quick) / (climb * brisk)), 1.5);
        } else if (t < att) e *= sin((Math.PI / 2) * (t / att));
        if (after) {
          const from = durS - fall * brisk;
          if (t > from) down += after * Math.min(1, (t - from) / (fall * brisk)) + (t > durS ? ((t - durS) / (ev.slurNext ? 0.012 : 0.03)) * 20 : 0);
        } else if (t > durS) down += (60 * (t - durS)) / rel;
        if (down) e *= db(-down);
        return dieT ? e * exp(-t / dieT) : e;
      };
      const nB = Math.ceil(((durS + (after ? 0.1 : rel * 1.2)) * SR) / BLOCK);
      // a long note grows and falls away; a slurred one carries the line instead
      const arc = ev.dur > 0.45 && !roll && !stroke ? (swell / slope) * Math.min(1, (ev.dur - 0.45) / 0.8) * (leg || ev.slurNext ? 0.5 : 1) : 0;

      // what every player shares, at the ends of the blocks: how loud the note is, and how bright that makes it
      if (TRACKS[0].length <= nB) TRACKS.forEach((_, i) => { TRACKS[i] = new Float64Array(2 * nB + 64); });
      const [env, amp, bright] = TRACKS;
      const hotter = (acc ? 0.35 : 0) + (has('brassy') ? 0.9 : 0) + (spicc || stacc ? 0.1 : 0), mf = levelGain(0.6);
      for (let b = 0; b <= nB; b++) {
        const t = (b * BLOCK) / SR, open = words ? words.gate(t) : 1, e = envAt(t) * open, x = Math.min(1, t / Math.max(0.01, ev.dur));
        const lv = clamp(ctx.levelAt(ev.t + t) + arc * (1.7 * sin(Math.PI * pow(x, 0.85)) - 0.85), 0, 1);
        env[b] = e;
        amp[b] = e * mf * db(slope * (lv - 0.6));
        // pp, mf and ff sit at levels 0.2, 0.6 and 0.92. The top of the spectrum arrives after the note does
        bright[b] = (lv < 0.6 ? (lv - 0.2) / 0.4 : 1 + (lv - 0.6) / 0.32) + hotter - kind.late * (1 - Math.min(1, e)) - 0.6 * (1 - open);
      }
      if (words?.noises.length) consonants(words.noises, out, beat, 1.4 * gain * (0.55 + 0.45 * ev.vel) * mf * db(slope * (ctx.levelAt(ev.t) - 0.6)), ev.seed);

      let soft = 3, hard = 0;
      for (let b = 0; b <= nB; b++) {
        soft = Math.min(soft, bright[b]);
        hard = Math.max(hard, bright[b]);
      }
      const wide = shakeOf(vib, kind)[1] + 1e-6, layers = [soft - wide < 1, true, hard + wide > 1]; // the loudnesses this note reaches

      const per = ((gain * (0.55 + 0.45 * ev.vel)) / Math.sqrt(players)) * (legno ? 0.5 : 1);
      const nP = ev.cn > 1 && !solo ? Math.max(1, Math.round(players / ev.cn)) : players; // divisi
      const from = ev.prevMidi != null && ev.ci === 0 && Math.abs(ev.prevMidi - ev.midi) <= 12 ? ev.prevMidi - ev.midi : 0;
      const glideT = !from ? 0 : port ? Math.min(0.22, 0.4 * ev.dur) : leg ? 0.012 : 0;
      const ripT = rip ? Math.min(0.22, 0.5 * ev.dur) : 0, i0 = frameOf(ev.t), N = out.L.length;
      const still = a.includes('*') ? 0.4 : 1, [shakeDb, shakeBright] = shakeOf(vib, kind);
      // a section enters scattered, a little ahead of the beat, and closer together in fast or slurred notes
      const apart = Math.min(timing, 0.1 * ev.dur) * (leg || stroke ? 0.4 : 1) * (stacc || spicc || legno ? 0.5 : 1) * (words ? 0.5 : 1), lead = solo || words ? 0 : 0.25 * att; // a consonant brings singers together
      for (let p = 0; p < nP; p++) {
        const seat = ((ev.place ?? ev.ci ?? 0) * nP + p) % players;
        const base = (solo ? (r() - 0.5) * 2 : clamp(gauss(r), -2, 2) * detune) / 100;
        const start = Math.max(Math.round(zero * SR), i0 + Math.round((solo ? 0 : clamp(gauss(r), -2, 2) * apart - lead) * SR));
        const [gl, gr] = ctx.pan(clamp(ev.pan + seats[seat], -1, 1));
        const vRate = (TAU * vib[0] * (1 + (r() - 0.5) * 0.18)) / SR, vDepth = vib[1] * (0.7 + 0.6 * r()) * still, vDelay = Math.max(0.02, vib[2] * (0.6 + 0.8 * r())), sway = vDepth > 0 ? 1 / vDepth : 0;
        const slow = (TAU * (0.3 + 0.5 * r())) / SR, slower = (TAU * (0.9 + 0.8 * r())) / SR;
        let vPh = r() * TAU, wA = r() * TAU, wB = r() * TAU, tPh = r() * TAU, ph = r();
        const touch = 0.88 + 0.24 * r(), tRate = (TAU * (bow ? 11 + 3 * r() : flutter * (0.9 + 0.2 * r()))) / SR, late = r() * 0.006;
        const seed = Math.imul(kit ^ (1 + (seat % 4)), 0x9e3779b1) >>> 0; // four instruments to a section
        const lay = layers.map((on, i) => (on ? waves(sound, ev.midi, i, seed) : null));
        const size = lay[1][0].length - 1, last = nodes - 1, scoops = leg || rip || before ? 0 : scoop * (0.7 + 0.6 * r());
        // the pitch at a moment, in cycles per sample
        const pitch = (t, v) => {
          let semis = base + v + (drift / 100) * (0.65 * sin(wA) + 0.35 * sin(wB));
          if (t < glideT) {
            const x = t / glideT;
            semis += from * (port ? (1 - x) * (1 - x) : 1 - x * x * (3 - 2 * x));
          }
          if (scoops) semis -= scoops * exp(-t / 0.03);
          if (t < ripT) semis -= Math.round(9 * (1 - t / ripT));
          return mtof(ev.midi + semis) / SR;
        };
        const loud = (b, t, v) => {
          let g = amp[b] * per * touch;
          if (shakeDb) g *= db(shakeDb * v * sway);
          if (roll) g *= bow ? 0.62 + 0.38 * sin(tPh) : 0.64 + 0.36 * sin(tPh);
          if (stroke && t > 0) {
            // each stroke bites and eases off; a double-tongued "k" is a little softer than its "t"
            const at = (t + late) % stroke, k = Math.floor((t + late) / stroke) & 1;
            g *= (!bow && k ? 0.82 : 1) * (0.3 + 0.7 * Math.min(1, at / 0.012)) * (1 - 0.35 * (at / stroke)) * (1 + 0.3 * exp(-at / 0.02));
          }
          return t < ripT ? g * (0.35 + 0.65 * (t / ripT)) : g;
        };
        const swinging = (t) => vDepth * clamp(t / vDelay - 0.25, 0, 1) * sin(vPh);
        let v0 = swinging(0), inc = pitch(0, v0), g0 = loud(0, 0, v0);
        for (let b = 0; b < nB; b++) {
          const at = start + b * BLOCK, t1 = ((b + 1) * BLOCK) / SR;
          if (at >= N) break;
          vPh += vRate * BLOCK;
          tPh += tRate * BLOCK;
          wA += slow * BLOCK;
          wB += slower * BLOCK;
          const v1 = swinging(t1), inc1 = pitch(t1, v1), g1 = loud(b + 1, t1, v1);
          if (at + BLOCK <= 0 || (g0 < 1e-7 && g1 < 1e-7)) {
            ph = (ph + (inc + inc1) * 0.5 * BLOCK) % 1;
          } else {
            // the four waves this block lies between (two loudnesses, two points of the vibrato), and how much of each it
            // starts and ends with
            const s0 = clamp(bright[b] + shakeBright * v0 * sway, 0, 2.6), s1 = clamp(bright[b + 1] + shakeBright * v1 * sway, 0, 2.6);
            const k = s0 + s1 < 2 && layers[0] ? 0 : layers[2] ? 1 : 0;
            if (nodes === 1) { // two waves: the loudnesses alone
              const A = lay[k][0], C = lay[k + 1][0], y0 = s0 - k, y1 = s1 - k, L = out.L, R = out.R, end = Math.min(BLOCK, N - at), di = (inc1 - inc) / BLOCK;
              let wa = (1 - y0) * g0, wc = y0 * g0, step = inc;
              const da = ((1 - y1) * g1 - wa) / BLOCK, dc = (y1 * g1 - wc) / BLOCK;
              for (let s = 0; s < end; s++) {
                ph += step;
                step += di;
                if (ph >= 1) ph -= 1;
                const x = ph * size, i = x | 0, f = x - i;
                const y = wa * (A[i] + (A[i + 1] - A[i]) * f) + wc * (C[i] + (C[i + 1] - C[i]) * f);
                wa += da; wc += dc;
                const q = at + s;
                if (q < 0) continue;
                L[q] += y * gl;
                R[q] += y * gr;
              }
              v0 = v1;
              inc = inc1;
              g0 = g1;
              continue;
            }
            const p0 = (0.5 + (0.5 * v0) / widest) * last, p1 = (0.5 + (0.5 * v1) / widest) * last, e = clamp(Math.floor((p0 + p1) / 2), 0, last - 1);
            const A = lay[k][e], B = lay[k][e + 1], C = lay[k + 1][e], D = lay[k + 1][e + 1];
            const y0 = s0 - k, y1 = s1 - k, x0 = p0 - e, x1 = p1 - e;
            let wa = (1 - y0) * (1 - x0) * g0, wb = (1 - y0) * x0 * g0, wc = y0 * (1 - x0) * g0, wd = y0 * x0 * g0;
            const da = ((1 - y1) * (1 - x1) * g1 - wa) / BLOCK, dbb = ((1 - y1) * x1 * g1 - wb) / BLOCK;
            const dc = (y1 * (1 - x1) * g1 - wc) / BLOCK, dd = (y1 * x1 * g1 - wd) / BLOCK, di = (inc1 - inc) / BLOCK;
            const L = out.L, R = out.R, end = Math.min(BLOCK, N - at);
            let step = inc;
            for (let s = 0; s < end; s++) {
              ph += step;
              step += di;
              if (ph >= 1) ph -= 1;
              const x = ph * size, i = x | 0, f = x - i;
              const y = wa * (A[i] + (A[i + 1] - A[i]) * f) + wb * (B[i] + (B[i + 1] - B[i]) * f) + wc * (C[i] + (C[i + 1] - C[i]) * f) + wd * (D[i] + (D[i + 1] - D[i]) * f);
              wa += da; wb += dbb; wc += dc; wd += dd;
              const q = at + s;
              if (q < 0) continue;
              L[q] += y * gl;
              R[q] += y * gr;
            }
          }
          v0 = v1;
          inc = inc1;
          g0 = g1;
        }
      }

      // col legno is mostly the click of the stick, whatever the microphone hears of the bow
      const hiss = (legno ? 1 : noise * (has('pont') ? 2.5 : has('tasto') || a.includes('*') ? 0.6 : 1)) * gain * (0.55 + 0.45 * ev.vel);
      if (!(hiss > 0)) return;
      const { wave: loop, rms } = hissOf(spectrum, legno ? 4 * shift : shift), mask = LOOP - 1, [gl, gr] = ctx.pan(ev.pan);
      let pl = (r() * LOOP) | 0, pr = solo ? pl + 7 : (r() * LOOP) | 0; // a section hisses from all over, one player from one place
      const chiff = leg ? 0 : kind.chiff * (stacc || acc || spicc ? 1.5 : 1);
      const wind = (b) => { // strongest as the note starts, and falling less than the tone does in soft playing
        const t = (b * BLOCK) / SR;
        if (legno) return (hiss / rms) * amp[Math.min(2, nB)] * exp(-t / 0.004);
        let puff = chiff * exp(-t / 0.028);
        if (stroke && t > 0) puff += 0.7 * kind.chiff * exp(-((t % stroke) / 0.012));
        return hiss * (pow(amp[b] + 1e-9, 0.8) * 0.8 + Math.min(env[b], amp[b] * 2.5) * puff);
      };
      let g = wind(0);
      for (let b = 0; b < nB; b++) {
        const at = i0 + b * BLOCK, g1 = wind(b + 1), dg = (g1 - g) / BLOCK;
        if (at >= N) break;
        for (let s = Math.max(0, -at), end = Math.min(BLOCK, N - at); s < end; s++) {
          const x = g + dg * s;
          out.L[at + s] += loop[(pl + s) & mask] * x * gl;
          out.R[at + s] += loop[(pr + s) & mask] * x * gr;
        }
        pl += BLOCK;
        pr += BLOCK;
        g = g1;
      }
    },
  };
}
BUILDERS.tone = tone;
/** Singers: a section or a soloist (`players: 1`), as `{ type: 'choir', voice, vowel, players, vib, attack, release }`. */
BUILDERS.choir = ({ type, voice = 'alto', ...spec }) => {
  const solo = spec.players === 1;
  return tone({ kind: 'voice', voice, players: 8, detune: solo ? 0 : 11, drift: solo ? 6 : 9, timing: solo ? 0 : 0.028, spread: 0.35, reach: 20, scoop: solo ? 0.12 : 0, ...spec });
};
export { SPECTRA };
