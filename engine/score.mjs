// score.mjs: the text format, its validators, chord symbols, generators, arrangement and the score critic.
//
// A part line is bars of tokens separated by `|`. Steps are grid units (16 per 4/4 bar by default).
//   C4  F#3  Bb2      a note, 1 step          C4:4        a note held 4 steps
//   [D3 F3 A3]:8      a chord, 8 steps        .  .:4      a rest (1 or 4 steps)
//   -   -:3           extend the previous note
//   suffixes: ! accent  ? ghost  ^ staccato / palm mute  _ legato  ~ roll / tremolo  & arpeggiated chord (rolled
//   from the bottom)  && the same with one note of the roll already struck in another part (&&& two)  * harmonic
//   (flageolet)
//   {G#4 A4}B4:2      grace notes, played quickly just before the note or chord they precede
//   C5:4@o            the vowel a voice sings (a e i o u); it carries on through held notes
//   C5:4@freu         a syllable: the voice sings its consonants and its vowel (Freu-de: @freu then @de)
//   C5:4%pont         a playing technique, after the suffixes (several may follow each other):
//     strings  %pont sul ponticello  %tasto sul tasto  %spicc spiccato  %legno col legno  %port portamento from
//              the previous note  %trem8 %trem16 %trem32 measured tremolo (strokes of that note value; ~ unmeasured)
//     winds and brass  %flz flutter-tongue  %trem16 (etc.) tongued repeats, double-tongued  %rip a rip up into the
//              note (brass)  %brassy cuivre (brass; it also comes on by itself at ff)
// Drum lines use kit tokens instead of notes:  k . h . s . h k | ...
// Pedal lines (a section's `pedal`) use P (press, or lift and press again) and U (lift):  | P . . . . . P . . . . . |
//   A press comes down 50 ms after its step, so keys let go with a change are damped (legato pedalling).
// Dynamics lines give one marking per bar, optional hairpin to the next marking:  | p< | - | mf | f> | p |, or
//   several at their steps, written like notes:  | mf:12 <:4 | f |  (mf, then a crescendo over the last beat to f)
import { hash, DYN, clamp } from './dsp.mjs';
import { RANGES } from './instruments.mjs';
// registers every preset's range in RANGES; without it the critic checked a preset's range only when something else
// had loaded the presets first, so `ode` had 11 critic notes or 12 depending on what was imported before
import { songOf } from './orchestra.mjs';

const PEDAL_CATCH = 0.05;
const NOTE_RE = /^([A-Ga-g])([#b]{0,2})(-?\d)$/;
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export function noteToMidi(s) {
  const m = NOTE_RE.exec(s);
  if (!m) return null;
  let n = PC[m[1].toUpperCase()];
  for (const c of m[2]) n += c === '#' ? 1 : -1;
  return (Number(m[3]) + 1) * 12 + n;
}
export const midiToName = (m) => `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
const pcOf = (name) => {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) return null;
  return (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
};

const TOKEN_RE = /(?:\{[^}]*\})?\[[^\]]*\][^\s|]*|(?:\{[^}]*\})?[^\s|{\[]+|\|/g;
const PARTS_RE = /^(?:\{([^}]*)\})?(\[[^\]]*\]|[^:!?^_~&*{}@%]+)(?::(\d+))?([!?^_~&*]*)((?:%[a-z]+\d*)*)(?:@([^\s|:@%]+))?$/;
// marks written before the length (D4!:3, A2^:2) mean what they mean after it (D4:3!): models write both orders, and
// a note left out for it leaves a hole in the bar
const MARKS_FIRST_RE = /^((?:\{[^}]*\})?(?:\[[^\]]*\]|[^:!?^_~&*{}@%]+))([!?^_~&*]+):(\d+)/;
/** The playing techniques a note may carry (%name). */
export const TECHNIQUES = ['pont', 'tasto', 'spicc', 'legno', 'port', 'trem8', 'trem16', 'trem32', 'flz', 'rip', 'brassy'];
const VOWEL_LETTERS = 'aeiouyäöüéèêëàâáíîïóôúûœæ';
const SINGLE_VOWEL = { a: 'a', à: 'a', â: 'a', á: 'a', e: 'e', é: 'e', è: 'e', ê: 'e', ë: 'e', ä: 'e', æ: 'e', œ: 'e', ö: 'e', i: 'i', î: 'i', ï: 'i', í: 'i', y: 'i', ü: 'i', o: 'o', ô: 'o', ó: 'o', u: 'u', û: 'u', ú: 'u' };
const DIGRAPH_VOWEL = { eu: 'o', äu: 'o', oi: 'o', oy: 'o', ei: 'a', ai: 'a', ay: 'a', au: 'a', ie: 'i', ee: 'i', oo: 'u', ou: 'u', ae: 'e', oe: 'e' };
/** The vowel (a e i o u) a syllable is sung on, or `prev` when it has none (German, Latin, Italian, English spellings). */
export function vowelOf(text, prev = null) {
  const t = (text ?? '').toLowerCase();
  const m = new RegExp(`[${VOWEL_LETTERS}]+`).exec(t);
  if (!m) return prev;
  let run = m[0];
  // the y of "yes" and the u of "quam" and "guer-ra" are consonants
  if (run.length > 1 && (run[0] === 'y' || (run[0] === 'u' && 'qg'.includes(t[m.index - 1])))) run = run.slice(1);
  if (/^(t|h|f|d|w|j|r|g)oe?s?$/.test(t) && run === 'oe') return 'o'; // English toe, woe and goes: elsewhere oe is Latin (coe-lum)
  return DIGRAPH_VOWEL[run.slice(0, 2)] ?? SINGLE_VOWEL[run[0]] ?? prev;
}

/**
 * Parse one part line into events with step positions. Returns errors instead of throwing, so a checker can list them
 * all. With `lenient`, what can be repaired is, and listed in `repairs` instead: a bar that does not add up is padded
 * with rest or cut at the bar line, an unreadable token or note becomes a rest, an unknown technique is left out.
 */
export function parseLine(line, { spb = 16, drum = false, where = '', lenient = false } = {}) {
  const clean = line
    .split('\n')
    .map((l) => l.replace(/(^|\s)#.*$/, '')) // comments start with " #" (a sharp in F#5 has no space before it)
    .join(' ');
  const tokens = clean.match(TOKEN_RE) || [];
  const events = [];
  const errors = [], repairs = [];
  // a problem: an error, or with `lenient` a repair (the message says what was done)
  const problem = (msg, done) => (lenient ? repairs.push(`${msg}; ${done}`) : errors.push(msg));
  let step = 0, barStart = 0, bar = 0, last = null, sawBarLine = false, lead = 0;
  // a bar that does not add up: an error, or padded with rest or cut at the bar line
  const closeBar = (len) => {
    const msg = `${where} bar ${bar + 1}: ${len} steps, expected ${spb} (${len < spb ? 'missing ' + (spb - len) : (len - spb) + ' too many'})`;
    if (!lenient) return errors.push(msg);
    repairs.push(`${msg}; ${len < spb ? 'filled out with rest' : 'cut at the bar line'}`);
    const end = barStart + spb;
    for (let k = events.length - 1; k >= 0 && events[k].step + events[k].steps > end; k--) {
      if (events[k].step >= end) events.splice(k, 1);
      else events[k].steps = end - events[k].step;
    }
    if (len < spb) last = null; // the rest ends the note before it: a hold in the next bar has nothing to hold
    else if (last && !events.includes(last)) last = events[events.length - 1] ?? null;
    step = end;
  };
  for (const tok of tokens) {
    if (tok === '|') {
      if (step > barStart) {
        const len = step - barStart;
        if (len !== spb) closeBar(len);
        bar++;
        barStart = step;
      }
      sawBarLine = true;
      continue;
    }
    const m = PARTS_RE.exec(tok.replace(MARKS_FIRST_RE, '$1:$3$2'));
    if (!m) {
      // "_6", a gap a game wrote for six steps: a rest keeps the bar in time, where leaving it out moved every note
      // after it (52in1, 2026-11-20)
      const gap = /^_(\d+)$/.exec(tok);
      if (gap) {
        problem(`${where} bar ${bar + 1}: can't read "${tok}": a rest is .:${gap[1]}, a hold -:${gap[1]}`, 'played as a rest');
        step += Number(gap[1]);
        last = null;
        continue;
      }
      problem(`${where} bar ${bar + 1}: can't read "${tok}"`, 'left out');
      continue;
    }
    const [, graceS, body, lenS, arts, techS, sung] = m;
    let tech = techS ? techS.slice(1).split('%') : [];
    const bad = tech.find((x) => !TECHNIQUES.includes(x));
    if (bad) {
      problem(`${where} bar ${bar + 1}: unknown technique "%${bad}" in "${tok}" (${TECHNIQUES.map((x) => '%' + x).join(' ')})`, 'left out');
      tech = tech.filter((x) => TECHNIQUES.includes(x));
    }
    // @a sings a vowel; @freu a syllable, its vowel and the consonants around it
    const syl = sung && !/^[aeiou]$/.test(sung) ? sung.toLowerCase() : null;
    const vowel = sung ? (syl ? vowelOf(syl, 'a') : sung) : null;
    const len = lenS ? Number(lenS) : 1;
    // a rest is '.'; on a line of notes R and r are rests too, as models write them (a drum line's r is the ride)
    if (body === '.' || (!drum && (body === 'R' || body === 'r'))) {
      step += len;
      last = null;
      continue;
    }
    if (body === '-') {
      if (last) last.steps += len;
      else if (step === lead) lead += len; // a note held over from the section before
      else problem(`${where} bar ${bar + 1}: "-" with no note before it`, 'played as a rest');
      step += len;
      continue;
    }
    let notes;
    if (drum) notes = [body];
    else if (body.startsWith('[')) notes = body.slice(1, -1).trim().split(/\s+/).map(noteToMidi);
    else if (body.includes('+')) notes = body.split('+').map(noteToMidi); // D3+A3:16 is the chord [D3 A3]:16
    else notes = [noteToMidi(body)];
    if (!drum && notes.some((x) => x == null)) {
      problem(`${where} bar ${bar + 1}: bad note in "${tok}" (a note is C4, F#3 or Bb5; a chord [C4 E4 G4] or C4+E4+G4; a rest .)`, 'played as a rest');
      step += len;
      last = null;
      continue;
    }
    let grace = null;
    if (graceS != null) {
      // on a drum line, grace notes are kit tokens: {s}s is a flam, {s s}s a drag
      grace = graceS.trim().split(/\s+/).filter(Boolean).map((g) => (drum ? g : noteToMidi(g)));
      if (!grace.length || grace.some((x) => x == null)) {
        problem(`${where} bar ${bar + 1}: bad grace notes in "${tok}"`, 'left out');
        grace = null;
      }
    }
    const vel = arts.includes('!') ? 1 : arts.includes('?') ? 0.42 : 0.8;
    const ev = { step, steps: len, notes, art: arts, vel, bar, grace, vowel, ...(tech.length ? { tech } : {}), ...(syl ? { syl } : {}) };
    events.push(ev);
    last = ev;
    step += len;
  }
  if (step > barStart) {
    const len = step - barStart;
    if (!sawBarLine && step > spb) {
      if (!lenient) errors.push(`${where}: ${step} steps with no bar lines; write | between bars`);
      else {
        // read as bars of `spb` steps, the last filled out with rest
        repairs.push(`${where}: ${step} steps with no bar lines; read as bars of ${spb}`);
        for (const e of events) e.bar = Math.floor(e.step / spb);
        bar = Math.ceil(step / spb) - 1;
        barStart = bar * spb;
        step = barStart + spb;
      }
    } else if (len !== spb) {
      if (!lenient) errors.push(`${where} bar ${bar + 1}: ${len} steps, expected ${spb}`);
      else closeBar(len);
    }
    bar++;
  }
  return { events, bars: bar, steps: step, errors, repairs, lead };
}

// ---------------------------------------------------------------------------------------------------------------
// Chord symbols
// ---------------------------------------------------------------------------------------------------------------
const QUAL = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dim: [0, 3, 6],
  dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14], 5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14],
};

export function parseChord(sym) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m) return null;
  const root = pcOf(m[1]);
  const iv = QUAL[m[2]];
  if (root == null || !iv) return null;
  const bass = m[3] ? pcOf(m[3]) : root;
  return { sym, root, bass, intervals: iv, tones: iv.map((i) => (root + i) % 12) };
}

/** '| Dm | Bb F | ...' -> [{ bar, step, steps, chord }] relative to the line start. */
export function parseChords(line, spb = 16, where = 'chords') {
  const bars = line.split('|').map((b) => b.trim()).filter((b, i, a) => b.length || (i > 0 && i < a.length - 1));
  const out = [];
  const errors = [];
  bars.forEach((b, bi) => {
    // chords share the bar evenly ('| G D7 |'), or take the steps written after them like notes ('| G:4 D7:4 G:8 |'),
    // the others sharing what is left
    const syms = b.split(/\s+/).filter(Boolean).map((x) => {
      const m = /^(.*?):(\d+)$/.exec(x);
      return m ? { s: m[1], len: +m[2] } : { s: x, len: null };
    });
    const fixed = syms.reduce((a, x) => a + (x.len ?? 0), 0), free = syms.filter((x) => x.len == null).length;
    const each = free ? Math.max(0, spb - fixed) / free : 0;
    let at = 0;
    syms.forEach(({ s, len }) => {
      const c = parseChord(s);
      if (!c) errors.push(`${where} bar ${bi + 1}: unknown chord "${s}"`);
      const n = len ?? each;
      out.push({ bar: bi, step: bi * spb + Math.round(at), steps: Math.round(at + n) - Math.round(at), chord: c }); // two in a bar of 3 steps: 2 and 1
      at += n;
    });
  });
  return { chords: out, bars: bars.length, errors };
}

// ---------------------------------------------------------------------------------------------------------------
// Generators: code that writes part lines. They return text, so their output is validated like hand-written lines.
// ---------------------------------------------------------------------------------------------------------------
function chordPitches(chord, lo, hi) {
  const out = [];
  for (let m = lo; m <= hi; m++) if (chord.tones.includes(m % 12)) out.push(m);
  return out;
}

/** Voice-led voicings: for each chord, pick `notes` chord tones in [lo, hi] closest to the previous voicing. */
export function voiceLead(chordsLine, { lo = 'C3', hi = 'C5', notes = 4, spb = 16 } = {}) {
  const { chords } = parseChords(chordsLine, spb);
  const L = noteToMidi(lo), H = noteToMidi(hi);
  let prev = null;
  return chords.map((c) => {
    const pool = chordPitches(c.chord, L, H);
    // candidate voicings: windows of `notes` consecutive pool pitches that include root and third if possible
    let best = null, bestCost = Infinity;
    for (let i = 0; i + notes <= pool.length; i++) {
      const v = pool.slice(i, i + notes);
      const pcs = new Set(v.map((x) => x % 12));
      let cost = pcs.has(c.chord.tones[1]) ? 0 : 6;
      cost += pcs.has(c.chord.root) ? 0 : 4;
      if (prev) cost += v.reduce((a, x, k) => a + Math.abs(x - (prev[k] ?? prev[prev.length - 1])), 0) / notes;
      else cost += Math.abs((v[0] + v[v.length - 1]) / 2 - (L + H) / 2) * 0.2;
      if (cost < bestCost) {
        bestCost = cost;
        best = v;
      }
    }
    prev = best ?? pool.slice(0, notes);
    return { ...c, notes: prev };
  });
}

/** A held chord per chord symbol: `[A3 C4 E4]:16 | ...`. */
export function padLine(chordsLine, opts = {}) {
  const spb = opts.spb ?? 16;
  const vs = voiceLead(chordsLine, opts);
  return barsFrom(vs, spb, (v) => `[${v.notes.map(midiToName).join(' ')}]:${v.steps}${opts.art ?? ''}`);
}

/** Arpeggio over the voice-led chord tones, `rate` steps per note (the last one as many as its chord has left), `pattern` indexes into the voicing. */
export function arpLine(chordsLine, { pattern = [0, 1, 2, 3, 2, 1], rate = 1, art = '', ...opts } = {}) {
  const spb = opts.spb ?? 16;
  const vs = voiceLead(chordsLine, { notes: 4, ...opts });
  return barsFrom(vs, spb, (v) => {
    const toks = [];
    for (let s = 0, k = 0; s < v.steps; s += rate, k++) {
      const idx = pattern[k % pattern.length];
      const pitch = idx >= v.notes.length ? v.notes[idx % v.notes.length] + 12 : v.notes[idx];
      const n = Math.min(rate, v.steps - s);
      toks.push(`${midiToName(pitch)}${n > 1 ? ':' + n : ''}${art}`);
    }
    return toks.join(' ');
  });
}

/** Bass from a rhythm per chord: x root, o octave up, 5 fifth, 3 third, . rest, - hold. */
export function bassLine(chordsLine, { rhythm = 'x.x.x.x.', octave = 2, art = '', spb = 16 } = {}) {
  const { chords } = parseChords(chordsLine, spb);
  return barsFrom(chords, spb, (c) => {
    const step = spb / rhythm.length;
    const root = (octave + 1) * 12 + c.chord.bass;
    const toks = [];
    const n = Math.round(c.steps / step);
    for (let k = 0; k < n; k++) {
      const ch = rhythm[k % rhythm.length];
      const d = step > 1 ? ':' + step : '';
      if (ch === '.') toks.push('.' + d);
      else if (ch === '-') toks.push('-' + d);
      else {
        const p = ch === 'o' ? root + 12 : ch === '5' ? root + 7 : ch === '3' ? root + c.chord.intervals[1] : root;
        toks.push(midiToName(p) + d + (ch === 'x' || ch === 'o' ? art : ''));
      }
    }
    return toks.join(' ');
  });
}

function barsFrom(items, spb, fmt) {
  const bars = [];
  for (const it of items) {
    const b = Math.floor(it.step / spb);
    (bars[b] ??= []).push(fmt(it));
  }
  return '| ' + bars.map((b) => b.join(' ')).join(' | ') + ' |';
}

export const repeat = (line, n) => {
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '').trim();
  return '| ' + Array.from({ length: n }, () => body).join(' | ') + ' |';
};

export function transposeLine(line, semis) {
  if (!semis) return line;
  return line.replace(/([A-G][#b]{0,2})(-?\d)(?![\w])/g, (m) => {
    const x = noteToMidi(m);
    return x == null ? m : midiToName(x + semis);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Dynamics lines
// ---------------------------------------------------------------------------------------------------------------
// the time of a step in one bar of the timeline (held steps last longer)
function barStepTime(bar, s) {
  if (!bar.holds) return bar.t0 + s * bar.stepDur;
  let x = s * bar.stepDur;
  for (const h of bar.holds) x += Math.max(0, Math.min(s, h.s + h.n) - h.s) * bar.stepDur * (h.f - 1);
  return bar.t0 + x;
}
const DYN_MARK = /^(\.|ppp|pp|p|mp|mf|f|ff|fff)?([<>]?)(?::(\d+))?$/;

// A dynamics line's points [time, level]. A bar holds one marking ('mf', 'p<' a crescendo from p to the next marking,
// '-' as before) or several at their steps, written like notes: 'mf:12 <:4' is mf for 12 steps, then a crescendo
// from step 12 to the next marking; 'p:8 f:8'; '.:8 f:8' changes nothing until step 8. Marks without a length share
// what is left of the bar ('p f' puts f half way). A bare '<' or '>' swells from the level before it.
function dynPoints(line, barTimes, where, errors, lenient = false) {
  const problem = (msg, done) => errors.push(lenient ? `${msg}; ${done}` : msg);
  const cells = line.split('|').map((c) => c.trim()).filter((c, i, a) => c.length || (i > 0 && i < a.length - 1));
  const pts = [];
  let prevLevel = null, hair = false;
  cells.forEach((c, i) => {
    const bt = barTimes[i];
    if (!bt) return !lenient || i === barTimes.length ? problem(`${where}: more dynamics bars than the section has`, 'the rest left out') : null;
    if (c === '-' || c === '') {
      if (!hair && prevLevel != null) pts.push([bt.t0, prevLevel], [bt.t1 - 1e-3, prevLevel]);
      return;
    }
    const marks = [];
    for (const tok of c.split(/\s+/)) {
      const m = DYN_MARK.exec(tok);
      if (!m || (!m[1] && !m[2])) problem(`${where} bar ${i + 1}: bad dynamic "${tok}"`, 'left out');
      else marks.push({ lv: m[1] && m[1] !== '.' ? DYN[m[1]] : null, hair: !!m[2], len: m[3] != null ? +m[3] : null });
    }
    const fixed = marks.reduce((a, k) => a + (k.len ?? 0), 0), free = marks.filter((k) => k.len == null).length;
    const share = free ? Math.max(0, bt.spb - fixed) / free : 0;
    let s = 0;
    marks.forEach((mk, k) => {
      const len = mk.len ?? share;
      const t = barStepTime(bt, Math.min(s, bt.spb));
      const tEnd = k + 1 < marks.length ? barStepTime(bt, Math.min(s + len, bt.spb)) : bt.t1;
      if (mk.lv != null) {
        pts.push([t, mk.lv]);
        prevLevel = mk.lv;
        hair = mk.hair;
      } else if (mk.hair) {
        if (prevLevel != null && !hair) pts.push([t, prevLevel]);
        hair = true;
      } else if (!hair && prevLevel != null) pts.push([t, prevLevel]);
      if (!hair && prevLevel != null) pts.push([tEnd - 1e-3, prevLevel]);
      s += len;
    });
  });
  return pts;
}

function curve(points, dflt = 0.7) {
  const p = points.sort((a, b) => a[0] - b[0]);
  return (t) => {
    if (!p.length) return dflt;
    if (t <= p[0][0]) return p[0][1];
    if (t >= p[p.length - 1][0]) return p[p.length - 1][1];
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (p[mid][0] <= t) lo = mid;
      else hi = mid;
    }
    const [t0, a] = p[lo], [t1, b] = p[hi];
    return t1 > t0 ? a + ((b - a) * (t - t0)) / (t1 - t0) : b;
  };
}

// How a player shades a line the score says nothing about, as offsets in level (1/24 is a decibel). Rises into the middle
// of every eight bars and every four, falls away at their ends (the phrase arch of the KTH performance rules, at half
// its default strength), and a high note a little louder than a low one. Where the marks already move the music, the
// arch steps back to a fifth of itself. Measured on recordings, lyrical movements swell and fade by 2.5 to 3.3 dB
// between marks, where a score played as printed moves 1.3.
const ARCH = [[8, 1.5, 3.5], [4, 1.5, 2.5]]; // bars, dB down at the start and at the end
const STRIDE = 0.05; // seconds between points of the finished curve
function phraseShape(P, level, timeline, passes) {
  const notes = P.events.filter((e) => e.midi != null && e.ci === 0).sort((a, b) => a.t - b.t);
  if (!notes.length || !timeline.length) return null;
  const n = Math.ceil(timeline.at(-1).t1 / STRIDE) + 2, out = new Float32Array(n);
  // every pass by itself, so a loop is shaped alike each time round, whatever came before it
  const starts = [...new Set([0, ...passes])].sort((a, b) => a - b);
  let i = 0, note = 0;
  for (const [k, from] of starts.entries()) {
    const to = Math.min(starts[k + 1] ?? timeline.length, timeline.length);
    if (from >= to) continue;
    const t1 = timeline[to - 1].t1, long = (bar) => timeline[bar].t1 - timeline[bar].t0;
    const mine = notes.filter((e) => e.t >= timeline[from].t0 - 1e-4 && e.t < t1 - 1e-4), middle = mine.reduce((a, e) => a + e.midi, 0) / (mine.length || 1);
    const first = from + (to - from > 1 && long(from) < 0.8 * long(from + 1) ? 1 : 0); // a short first bar is an upbeat: phrases start after it
    const group = (bar, bars) => {
      const a = first + Math.floor((bar - first) / bars) * bars, z = Math.min(a + bars, to);
      return [timeline[a].t0, timeline[z - 1].t1];
    };
    const gates = new Map(); // how far each eight bars are already shaped by their marks: 1 not at all, 0.2 fully
    const gateAt = (bar) => {
      const [a, z] = bar < first ? [timeline[from].t0, timeline[first].t0] : group(bar, ARCH[0][0]);
      if (!gates.has(a)) {
        let sum = 0, sq = 0;
        for (let j = 0; j < 24; j++) {
          const v = 24 * level(a + ((z - a) * (j + 0.5)) / 24);
          sum += v;
          sq += v * v;
        }
        gates.set(a, Math.max(0.2, 1 - Math.sqrt(Math.max(0, sq / 24 - (sum / 24) ** 2)) / 3));
      }
      return gates.get(a);
    };
    for (let bar = from; i < n; i++) {
      const t = i * STRIDE;
      if (t >= t1 && to < timeline.length) break;
      while (bar < to - 1 && timeline[bar + 1].t0 <= t) bar++;
      while (note < notes.length - 1 && notes[note + 1].t <= t + 1e-4) note++;
      let dB = 0;
      if (bar >= first) for (const [bars, rise, fall] of ARCH) {
        const [a, z] = group(bar, bars), x = clamp((t - a) / (z - a), 0, 1), turn = 0.55;
        dB -= x < turn ? rise * ((turn - x) / turn) ** 2 : fall * ((x - turn) / (1 - turn)) ** 2;
      } else dB = -2.6;
      out[i] = (gateAt(bar) * (dB + 2.6) + clamp(0.25 * (notes[note].midi - middle), -2.5, 2.5)) / 24;
    }
  }
  return (t) => {
    const x = clamp(t / STRIDE, 0, n - 1.001), i = Math.floor(x);
    return out[i] + (out[i + 1] - out[i]) * (x - i);
  };
}

/**
 * A song as plain data that can be posted to a worker, stored and hashed: part lines written as functions of the
 * song are called and replaced by the text they return.
 */
export function freeze(song) {
  const sections = {};
  for (const [name, sec] of Object.entries(song.sections)) {
    const parts = {};
    for (const [p, raw] of Object.entries(sec.parts ?? {})) parts[p] = typeof raw === 'function' ? raw(song) : raw;
    sections[name] = { ...sec, parts };
  }
  return JSON.parse(JSON.stringify({ ...song, sections }));
}

// ---------------------------------------------------------------------------------------------------------------
// Arrangement: sections in form order -> timed note events per part, dynamics curves, trigger lists.
// ---------------------------------------------------------------------------------------------------------------
/**
 * How the parts of an arrangement sound against each other, at every sixteenth of a second: { pairs, worst, parts }.
 * `pairs`: the mean number of notes a semitone apart that sound at once (0.1 to 0.6 in a full score by anyone from Bach to
 * Holst; over 0.7, some parts are in the wrong key). `worst`: the twenty seconds with the most, { t, pairs } (up to 2;
 * over 2.5, some parts are out of step there). `parts`: the lanes that clash with the others where they are and would
 * fit `by` semitones away, as { lane, clash, by }: a horn or a clarinet whose transposition is wrong or left out.
 */
// The notes of a major seventh (with a ninth or a sixth) or a minor ninth, with their third and fifth, are a semitone apart
// and in tune. By the twelve bits of what sounds: 1 for such a chord, 2 for anything else
const CHORDS = new Uint8Array(4096);
function isChord(bits) {
  if (!CHORDS[bits]) {
    CHORDS[bits] = 2;
    for (let r = 0; r < 12; r++) {
      const m = ((bits >> r) | (bits << (12 - r))) & 4095;
      if (((m & 0x91) === 0x91 && !(m & ~0xa95)) || ((m & 0x89) === 0x89 && !(m & ~0x48d))) CHORDS[bits] = 1;
    }
  }
  return CHORDS[bits] === 1;
}
export function discord(arr) {
  const GRID = 0.0625, N = Math.ceil(arr.duration / GRID) + 1, all = new Uint16Array(N * 12), lanes = [];
  const pc = (m) => ((m % 12) + 12) % 12, bitsAt = (row) => {
    let bits = 0;
    for (let c = 0; c < 12; c++) if (all[row + c]) bits |= 1 << c;
    return bits;
  };
  for (const [lane, p] of Object.entries(arr.parts)) {
    const own = new Map();
    for (const e of p.events) {
      if (typeof e.midi !== 'number') continue;
      const a = Math.round((e.t + 0.02) / GRID), b = Math.max(a + 1, Math.round((e.t + Math.min(e.dur, 2)) / GRID));
      for (let i = a; i < b && i < N; i++) {
        const k = i * 12 + pc(e.midi);
        own.set(k, (own.get(k) ?? 0) + 1);
        all[k]++;
      }
    }
    if (own.size) lanes.push([lane, own]);
  }
  const cells = new Uint32Array(N + 1), pairs = new Uint32Array(N + 1); // running totals
  for (let i = 0; i < N; i++) {
    let n = 0, near = 0;
    for (let c = 0; c < 12; c++) if (all[i * 12 + c]) {
      n++;
      if (all[i * 12 + ((c + 1) % 12)]) near++;
    }
    cells[i + 1] = cells[i] + (n > 1 ? 1 : 0);
    pairs[i + 1] = pairs[i] + (n > 1 && near && !isChord(bitsAt(i * 12)) ? near : 0);
  }
  const W = Math.min(N, 20 / GRID), worst = { t: 0, pairs: 0 };
  for (let i = 0; i + W <= N; i += 8) {
    const n = cells[i + W] - cells[i], x = (pairs[i + W] - pairs[i]) / Math.max(1, n);
    if (n > W / 4 && x > worst.pairs) Object.assign(worst, { t: i * GRID, pairs: x });
  }
  // the part that would gain most by moving is the wrong one; it is moved, and the rest are asked again
  const parts = [], asked = lanes.length > 3 ? lanes.filter(([, own]) => own.size >= 10 / GRID) : []; // fewer: too little to tell
  while (asked.length) {
    let found = null;
    for (const [lane, own] of asked) {
      const clash = new Float64Array(12), fit = new Float64Array(12);
      for (const k of own.keys()) {
        const c = k % 12, row = k - c, others = (x) => all[row + pc(x)] > (own.get(row + pc(x)) ?? 0);
        if ((others(c + 1) || others(c - 1)) && isChord(bitsAt(row))) {
          fit[0]++;
          continue;
        }
        for (let d = 0; d < 12; d++) {
          if (others(c + d + 1) || others(c + d - 1)) clash[d]++;
          if (others(c + d)) fit[d]++;
        }
      }
      const good = Array.from(fit, (f, d) => (f - clash[d]) / own.size), best = good.indexOf(Math.max(...good)), gain = good[best] - good[0];
      if (good[0] < -0.2 && gain > (found?.gain ?? 0.5)) found = { lane, own, gain, clash: clash[0] / own.size, by: best > 6 ? best - 12 : best };
    }
    if (!found) break;
    const { lane, own, clash, by } = found;
    parts.push({ lane, clash, by });
    asked.splice(asked.findIndex(([l]) => l === lane), 1);
    for (const [k, n] of own) all[k] -= n;
    for (const [k, n] of own) all[k - (k % 12) + pc((k % 12) + by)] += n;
  }
  return { pairs: pairs[N] / Math.max(1, cells[N]), worst, parts };
}

/**
 * Arrange a song: its sections in form order as timed note events per part, with dynamics curves and triggers.
 * `errors` are what stop it playing. By default what can be repaired is, and listed in `repairs` (a bar that does not
 * add up is padded with rest or cut at the bar line, a part with too few bars repeats to fill its section, an unknown
 * part or dynamic is left out); `{ strict: true }` makes them errors instead.
 */
export function arrange(song, { strict = false } = {}) {
  song = songOf(song); // a preset named in place of a spec, a room in one word (orchestra.mjs)
  const lenient = !strict;
  const spbSong = song.grid ?? 16;
  const beats = song.meter?.[0] ?? 4;
  const errors = [], repairs = [];
  const problem = (msg, done) => (lenient ? repairs.push(`${msg}; ${done}`) : errors.push(msg));
  const timeline = [];
  const starts = [];
  let t = 0;
  const positive = (x) => Number.isFinite(x) && x > 0;
  const form = Array.isArray(song.form) ? song.form : [];
  if (!form.length) errors.push('form: list at least one section');
  if (song.tail != null && (!Number.isFinite(song.tail) || song.tail < 0)) errors.push('tail: expected non-negative seconds');
  for (const name of form) {
    const sec = song.sections?.[name];
    if (!sec) {
      errors.push(`form: unknown section "${name}"`);
      continue;
    }
    // a section may set its own meter (beats per bar), grid (steps per bar) and tempo line (bpm per bar)
    const spbS = sec.grid ?? spbSong, beatsS = sec.meter?.[0] ?? beats;
    const unit = sec.meter?.[1] ?? song.meter?.[1] ?? 4;
    if (!Number.isSafeInteger(sec.bars) || sec.bars < 1 || !Number.isSafeInteger(spbS) || spbS < 1) {
      errors.push(`${name}: bars and grid must be positive integers`);
      continue;
    }
    if (!positive(beatsS) || !positive(unit)) {
      errors.push(`${name}: invalid meter (use [4, 4] for common time)`);
      continue;
    }
    let tempos = null;
    if (sec.tempo) {
      const cells = sec.tempo.split('|').map((c) => c.trim()).filter(Boolean);
      if (cells.length !== sec.bars) problem(`${name}.tempo: ${cells.length} bars, section has ${sec.bars}`, cells.length < sec.bars ? 'the last tempo carries on' : 'the rest left out');
      // Even in strict mode, keep a valid timeline so we can report the other mistakes too.
      let last = sec.bpm ?? song.bpm, bad = false;
      tempos = cells.map((c) => {
        if (c !== '-') {
          if (positive(Number(c))) last = Number(c);
          else bad = true;
        }
        return last;
      });
      if (bad) problem(`${name}.tempo: bad tempo in "${sec.tempo}"`, 'read as the tempo before it');
      while (tempos.length < sec.bars) tempos.push(last);
    }
    // a hold line stretches steps of a bar (a fermata over a note, a caesura): '| - | 8:4*2 |' makes steps 8 to 11
    // of bar 2 last twice as long; several holds in a bar are separated by spaces
    let holds = null;
    if (sec.hold) {
      const cells = sec.hold.split('|').map((c) => c.trim()).filter((c, i, a) => c.length || (i > 0 && i < a.length - 1));
      if (cells.length !== sec.bars) problem(`${name}.hold: ${cells.length} bars, section has ${sec.bars}`, cells.length < sec.bars ? 'the rest held as written' : 'the rest left out');
      holds = cells.map((c) => (c === '-' || c === '' ? [] : c.split(/\s+/).map((h) => {
        const m = /^(\d+):(\d+)\*(\d+(?:\.\d+)?)$/.exec(h);
        if (!m || +m[3] < 1 || !Number.isFinite(+m[3]) || !+m[2] || +m[1] + +m[2] > spbS) {
          problem(`${name}.hold: can't read "${h}" (step:steps*factor, e.g. 8:4*2)`, 'left out');
          return null;
        }
        return { s: +m[1], n: +m[2], f: +m[3] };
      }).filter(Boolean)));
    }
    const bar0 = timeline.length;
    for (let b = 0; b < sec.bars; b++) {
      const bpm = tempos?.[b] ?? (sec.rit ? sec.rit[0] + ((sec.rit[1] - sec.rit[0]) * b) / Math.max(1, sec.bars - 1) : sec.bpm ?? song.bpm);
      const dur = (60 / bpm) * beatsS;
      if (!positive(bpm) || !positive(dur)) {
        errors.push(`${name} bar ${b + 1}: expected a positive bpm, got ${bpm}`);
        break;
      }
      const stepDur = dur / spbS;
      const hs = holds?.[b]?.length ? holds[b] : null;
      const extra = hs ? hs.reduce((a, h) => a + h.n * stepDur * (h.f - 1), 0) : 0;
      const quarter = ((60 / bpm) * unit) / 4; // a quarter note's length, for measured tremolo
      timeline.push(hs ? { t0: t, t1: t + dur + extra, stepDur, spb: spbS, quarter, holds: hs } : { t0: t, t1: t + dur, stepDur: dur / spbS, spb: spbS, quarter });
      t += dur + extra;
    }
    if (timeline.length - bar0 === sec.bars) starts.push({ name, bar0, spb: spbS, beats: beatsS });
    else {
      timeline.length = bar0;
      t = timeline.at(-1)?.t1 ?? 0;
    }
  }
  const timeAt = (barIdx, step) => {
    let b = barIdx, s = step;
    while (b < timeline.length - 1 && s >= timeline[b].spb) {
      s -= timeline[b].spb;
      b++;
    }
    if (b >= timeline.length) b = timeline.length - 1;
    const bar = timeline[b];
    if (!bar.holds) return bar.t0 + s * bar.stepDur;
    // held steps last f times as long: add their extra time for the part of each hold before this step
    let x = s * bar.stepDur;
    for (const h of bar.holds) x += Math.max(0, Math.min(s, h.s + h.n) - h.s) * bar.stepDur * (h.f - 1);
    return bar.t0 + x;
  };
  const parts = {};
  for (const p of Object.keys(song.parts)) parts[p] = { events: [], dyn: [] };
  const pedal = [];
  const lastChord = {}; // per part: the events of its last note or chord, for holds that cross into the next section
  const lines = {};
  const resolve = (raw, secName, partName, depth = 0) => {
    if (typeof raw === 'function') raw = raw(song);
    const m = /^@(\w+)\.(\w+)([+-]\d+)?$/.exec(raw.trim());
    if (!m) return raw;
    if (depth > 4) {
      problem(`${secName}.${partName}: reference loop`, 'left silent');
      return '';
    }
    const target = song.sections[m[1]]?.parts?.[m[2]];
    if (target == null) {
      problem(`${secName}.${partName}: unknown reference ${raw}`, 'left silent');
      return '';
    }
    return transposeLine(resolve(target, m[1], m[2], depth + 1), Number(m[3] ?? 0));
  };
  starts.forEach(({ name, bar0, spb, beats: secBeats }) => {
    const sec = song.sections[name];
    if (sec.chords) {
      const pc = parseChords(sec.chords, spb, `${name}.chords`);
      for (const e of pc.errors) problem(e, 'left out');
      if (pc.bars !== sec.bars) problem(`${name}.chords: ${pc.bars} bars, section has ${sec.bars}`, 'the critic reads the bars there are');
    }
    for (const [p, raw] of Object.entries(sec.parts ?? {})) {
      const part = song.parts[p];
      if (!part) {
        problem(`${name}: unknown part "${p}"`, 'left out');
        continue;
      }
      const inst = song.instruments[part.inst];
      if (!inst) {
        problem(`part ${p}: unknown instrument "${part.inst}"`, 'left out');
        continue;
      }
      const drum = inst.type === 'drums' || inst.type === 'perc' || (inst.type === 'chip' && inst.ch === 'noise');
      const text = resolve(raw, name, p);
      lines[`${name}.${p}`] = text;
      const res = parseLine(text, { spb, drum, where: `${name}.${p}`, lenient });
      errors.push(...res.errors);
      repairs.push(...res.repairs);
      if (!res.bars) continue;
      // a line shorter than its section repeats to fill it (a one-bar drum pattern); with `lenient`, one that does not
      // divide it repeats and stops where the section ends, and one that is longer is cut there
      if (sec.bars % res.bars !== 0) {
        problem(`${name}.${p}: ${res.bars} bars do not fill the section's ${sec.bars}`, res.bars > sec.bars ? `cut after bar ${sec.bars}` : 'repeated to fill it');
        if (!lenient) continue;
      }
      for (let rep = 0; rep < Math.ceil(sec.bars / res.bars); rep++) {
        const barOff = bar0 + rep * res.bars;
        const left = (sec.bars - rep * res.bars) * spb; // the section's steps from here: a note cut with its line ends there
        if (res.lead) {
          const held = lastChord[p];
          if (!held) problem(`${name}.${p}: starts with "-" but nothing is held from the section before`, 'the hold left out; start the section with a note or a rest');
          else {
            const add = timeAt(barOff, res.lead) - timeAt(barOff, 0);
            for (const ev of held) ev.dur += add;
          }
        }
        res.events.forEach((e, k) => {
          if (e.bar + rep * res.bars >= sec.bars) return; // past the section's end (a line that does not divide it)
          const group = [];
          const t0 = timeAt(barOff, e.step);
          const t1 = timeAt(barOff, Math.min(e.step + e.steps, left));
          // an arpeggiated chord (&) rolls from its lowest note up, 35 ms a note, all ending together; each further &
          // is a note of the roll below these, in another part
          const below = Math.max(0, e.art.split('&').length - 2), rolled = e.notes.length + below;
          const roll = e.art.includes('&') && rolled > 1 ? Math.min(0.035, (t1 - t0) / (2 * rolled)) : 0;
          const order = roll ? e.notes.map((n, i) => i).sort((a, b) => e.notes[a] - e.notes[b]) : null;
          e.notes.forEach((nt, ci) => {
            const delay = roll ? (below + order.indexOf(ci)) * roll : 0;
            group.push({
              t: t0 + delay, dur: Math.max(0.01, t1 - t0 - delay), midi: drum ? null : nt, drum: drum ? nt : null, vel: e.vel, art: e.art,
              ci, cn: e.notes.length, grace: ci === 0 ? e.grace : null, vowel: e.vowel, ...(e.tech ? { tech: e.tech } : {}), ...(e.syl ? { syl: e.syl } : {}),
              quarter: timeline[Math.min(timeline.length - 1, barOff + Math.floor(e.step / spb))].quarter, where: `${name} bar ${e.bar + 1 + rep * res.bars}`, sec: name, barInSec: e.bar + rep * res.bars, step: e.step % spb, spb, beats: secBeats,
              seed: hash(`${song.seed ?? 1}:${p}:${name}:${rep}:${k}:${ci}`),
            });
          });
          parts[p].events.push(...group);
          lastChord[p] = group;
        });
      }
    }
    if (sec.pedal) {
      const res = parseLine(sec.pedal, { spb, drum: true, where: `${name}.pedal`, lenient });
      errors.push(...res.errors);
      repairs.push(...res.repairs);
      if (res.bars && sec.bars % res.bars !== 0) problem(`${name}.pedal: ${res.bars} bars do not fill the section's ${sec.bars}`, 'no pedal in this section');
      else if (res.bars) {
        for (let rep = 0; rep < sec.bars / res.bars; rep++) {
          for (const e of res.events) {
            if (e.notes[0] !== 'P' && e.notes[0] !== 'U') problem(`${name}.pedal: "${e.notes[0]}" is not P or U`, 'left out');
            else pedal.push({ t: timeAt(bar0 + rep * res.bars, e.step), type: e.notes[0] });
          }
        }
      }
    }
    const dynEntries = Object.entries(sec.dyn ?? {}).flatMap(([p, line]) =>
      p === '*' ? Object.keys(sec.parts ?? {}).map((q) => [q, line]) : [[p, line]]); // '*' = every part in the section
    for (const [p, line] of dynEntries) {
      if (!parts[p]) {
        problem(`${name}.dyn: unknown part "${p}"`, 'left out');
        continue;
      }
      parts[p].dyn.push(...dynPoints(line, timeline.slice(bar0, bar0 + sec.bars), `${name}.dyn.${p}`, lenient ? repairs : errors, lenient));
    }
  });
  // finish events: sort, humanize, next/prev, level
  // players shape a phrase the score leaves flat. A song on a stage is played so (`phrasing: 0` for as marked)
  const phrasing = song.phrasing ?? (song.stage ? 1 : 0);
  // phrases are counted from here: the start, and each pass of a loop (loop.mjs says where they begin in the form)
  const passes = (song.passes ?? [0]).map((i) => starts[i]?.bar0).filter((b) => b != null);
  for (const [p, P] of Object.entries(parts)) {
    const part = song.parts[p];
    const lv = curve(P.dyn, part.level ?? 0.7);
    // song.dynamics stretches the range between the marks (1: pp to ff is about 17 dB; 1.4: about 24 dB, as an
    // orchestra in a hall), keeping ff where it is. { range: 0.6, about: 0.55 } draws the marks together around a
    // level instead, as a loop under a game needs
    const k = song.dynamics ?? 1;
    P.levelRaw = lv;
    const shape = phrasing ? phraseShape(P, lv, timeline, passes) : null;
    const marked = k === 1 ? lv : typeof k === 'object' ? (t) => clamp((k.about ?? 0.6) + (lv(t) - (k.about ?? 0.6)) * (k.range ?? 1), 0, 1) : (t) => clamp(1 - (1 - lv(t)) * k, 0, 1);
    P.levelAt = shape ? (t) => clamp(marked(t) + phrasing * shape(t), 0, 1) : marked;
    const hz = part.humanize ?? 0;
    for (const e of P.events) {
      const h = (((e.seed >>> 8) % 1000) / 1000 - 0.5) * 2;
      const hv = (((e.seed >>> 3) % 1000) / 1000 - 0.5) * 2;
      if (hz) e.t = Math.max(0, e.t + h * hz);
      if (part.shift) e.t = Math.max(0, e.t + part.shift);
      e.vel = clamp(e.vel * (1 + hv * (part.velVar ?? 0.06)), 0.05, 1);
      e.pan = part.pan ?? 0;
    }
    P.events.sort((a, b) => a.t - b.t || a.ci - b.ci);
    const onsets = [...new Set(P.events.map((e) => e.t))].sort((a, b) => a - b);
    let prev = null, oi = 0;
    for (const e of P.events) {
      while (oi < onsets.length && onsets[oi] <= e.t + 1e-6) oi++;
      e.next = oi < onsets.length ? onsets[oi] - e.t : Infinity;
      e.level = P.levelAt(e.t);
      if (e.ci === 0) {
        e.prevMidi = prev ? prev.midi : null;
        e.legato = !!prev && Math.abs(prev.t + prev.dur - e.t) < 0.01;
        if (e.legato && e.art.includes('_')) prev.slurNext = true; // the next note is slurred to this one: it takes over
        prev = e;
      }
    }
  }
  // the times a part's notes (or one kit token) start; `p` may name several parts (a kick on two drum lanes)
  const triggers = (p, token) => {
    const ts = (Array.isArray(p) ? p : [p]).flatMap((q) => (parts[q]?.events ?? []).filter((e) => !token || e.drum === token).map((e) => e.t));
    return Array.isArray(p) ? ts.sort((a, b) => a - b) : ts;
  };
  pedal.sort((a, b) => a.t - b.t);
  /**
   * When a key released at `keyUp` is damped: at once with the pedal up, else at the pedal's next lift. A press
   * comes down PEDAL_CATCH seconds after its step (legato pedalling: the foot follows the new notes), so a key
   * released with the change is damped, not carried into the next harmony.
   */
  const damperAt = (keyUp) => {
    let lo = 0, hi = pedal.length; // first event after keyUp
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pedal[mid].t <= keyUp + 1e-6) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && pedal[lo - 1].type === 'P' && keyUp < pedal[lo - 1].t + PEDAL_CATCH) return keyUp;
    const down = lo > 0 && pedal[lo - 1].type === 'P';
    if (!down) return keyUp;
    return lo < pedal.length ? pedal[lo].t : Infinity;
  };
  return { duration: t, timeline, parts, lines, errors, repairs, triggers, spb: spbSong, beats, starts, pedal, damperAt };
}

// ---------------------------------------------------------------------------------------------------------------
// The score critic: the checks an agent runs before anyone renders audio.
// ---------------------------------------------------------------------------------------------------------------
export function critic(song, arr = arrange(song)) {
  song = songOf(song);
  // what the arranger had to repair comes first: the score plays, but not as written
  const warnings = (arr.repairs ?? []).map((r) => `repaired: ${r}`);
  const report = {};
  const spb = arr.spb;
  const beatSteps = spb / arr.beats;
  const chordMap = {};
  // chord positions on each section's own grid (an imported section may use 12, 24 or 48 steps a bar)
  for (const [name, sec] of Object.entries(song.sections)) if (sec.chords) chordMap[name] = parseChords(sec.chords, sec.grid ?? spb).chords;
  for (const [p, P] of Object.entries(arr.parts)) {
    const part = song.parts[p];
    const inst = song.instruments[part.inst];
    const notes = P.events.filter((e) => e.midi != null);
    const r = { events: P.events.length };
    if (notes.length) {
      const range = part.range ? part.range.map(noteToMidi) : inst.rangeName ? RANGES[inst.rangeName] : null;
      const lo = Math.min(...notes.map((e) => e.midi)), hi = Math.max(...notes.map((e) => e.midi));
      r.range = `${midiToName(lo)}-${midiToName(hi)}`;
      if (range) {
        const out = notes.filter((e) => e.midi < range[0] || e.midi > range[1]);
        if (out.length) warnings.push(`${p}: ${out.length} note${out.length === 1 ? "" : "s"} outside ${midiToName(range[0])}-${midiToName(range[1])}, e.g. ${midiToName(out[0].midi)} at ${out[0].where}; move ${out.length === 1 ? 'it' : 'them'} an octave, or give the part an instrument whose range has ${out.length === 1 ? 'it' : 'them'}`);
      }
      if (part.role === 'harmony' || part.role === 'bass' || part.role === 'melody') {
        let on = 0, hits = 0;
        const bad = [];
        for (const e of notes) {
          const per = (e.spb ?? spb) / (e.beats ?? arr.beats), nb = e.beats ?? arr.beats;
          if (e.step % per !== 0 || e.ci > 0) continue;
          // a bass holds the chord on the strong beats (1 and 3 of four, the first of three, and in 6/8 and 12/8 each half
          // of the bar); between them it may pass or lead into the next chord (C over Dm on the fourth beat, walking to
          // Bb), as bass lines do
          const beat = e.step / per, compound = nb > 3 && nb % 3 === 0;
          if (part.role === 'bass' && (compound ? beat % (nb % 2 === 0 ? nb / 2 : nb) !== 0 : nb % 2 === 0 ? beat % 2 !== 0 : beat !== 0)) continue;
          const cs = chordMap[e.sec];
          if (!cs) continue;
          const c = cs.filter((x) => x.step <= e.barInSec * (e.spb ?? spb) + e.step).pop();
          if (!c?.chord) continue;
          on++;
          // a slash chord's bass note is in the chord, for every part (D over Am/D)
          const ok = e.midi % 12 === c.chord.bass || c.chord.tones.includes(e.midi % 12);
          if (ok) hits++;
          else bad.push(`${midiToName(e.midi)} over ${c.chord.sym} (${e.where})`);
        }
        if (on) {
          r.chordTones = `${Math.round((100 * hits) / on)}% of on-beat notes`;
          const floor = part.role === 'melody' ? 0.6 : 0.85;
          if (hits / on < floor) warnings.push(`${p}: only ${r.chordTones} are chord tones; e.g. ${bad.slice(0, 3).join('; ')}; put a chord's note on the beat (a passing note between beats), or change the chord`);
        }
      }
    }
    report[p] = r;
  }
  // variety: share of distinct bars per part line. A drum groove repeats by nature: a lane on a drum kit, percussion or
  // the chip's noise channel is left out, whatever it is called (the games call theirs kit, beat, upper, rain)
  const drumLane = (key) => {
    const s = song.instruments[song.parts[key.slice(key.indexOf('.') + 1)]?.inst];
    return !!s && (s.type === 'drums' || s.type === 'perc' || (s.type === 'chip' && s.ch === 'noise'));
  };
  for (const [key, text] of Object.entries(arr.lines)) {
    const bars = text.split('|').map((b) => b.trim()).filter(Boolean);
    if (bars.length >= 4) {
      const uniq = new Set(bars).size;
      if (uniq === 1 && !/drum|perc|hat|kick|noise/.test(key) && !drumLane(key)) warnings.push(`${key}: all ${bars.length} bars identical; vary one (a turn or a fill in the last bar), or write the bar once and repeat the section in the form`);
    }
  }
  for (const { lane, clash, by } of discord(arr).parts) warnings.push(`${lane}: ${Math.round(100 * clash)}% of its notes clash with another part's, and ${Math.abs(by)} semitone${Math.abs(by) > 1 ? 's' : ''} ${by > 0 ? 'higher' : 'lower'} they would fit; check its key, or the transposition its file gives it`);
  return { warnings, report };
}
