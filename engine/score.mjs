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
import { songOf, PRESETS } from './orchestra.mjs';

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
export const NO_CHORD = /^(\.|n\.?\s?c\.?)$/i;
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
      const c = parseChord(s); // ('.' or N.C.: no chord there)
      if (!c && !NO_CHORD.test(s)) errors.push(`${where} bar ${bi + 1}: unknown chord "${s}"`);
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
    if (!c.chord) return { ...c, notes: [] };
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
  return barsFrom(vs, spb, (v) => (v.notes.length ? `[${v.notes.map(midiToName).join(' ')}]:${v.steps}${opts.art ?? ''}` : `.:${v.steps}`));
}

/** Arpeggio over the voice-led chord tones, `rate` steps per note (the last one as many as its chord has left), `pattern` indexes into the voicing. */
export function arpLine(chordsLine, { pattern = [0, 1, 2, 3, 2, 1], rate = 1, art = '', ...opts } = {}) {
  const spb = opts.spb ?? 16;
  const vs = voiceLead(chordsLine, { notes: 4, ...opts });
  return barsFrom(vs, spb, (v) => {
    if (!v.notes.length) return `.:${v.steps}`;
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
    if (!c.chord) return `.:${c.steps}`;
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
const DYN_MARK = /^(\.|ppp|pp|p|mp|mf|f|ff|fff|[01]\.\d+)?(?:([<>])(ppp|pp|p|mp|mf|f|ff|fff|[01]\.\d+)?)?(?::(\d+))?$/;
const dynLevel = (text) => DYN[text] ?? clamp(+text, 0, 1);

// A dynamics line's marks: { t, lv, hair, to, bar, end } (level or null, '<' or '>' or '', the level it goes to or null, its
// bar's length and end). A bar holds one marking ('mf', 'p<' a crescendo from p to the next marking, '-' as before) or several
// at their steps, written like notes: 'mf:12 <:4' is mf for 12 steps, then a crescendo from step 12 to the next marking; 'p:8
// f:8'; '.:8 f:8' changes nothing until step 8. Marks without a length share what is left of the bar ('p f' puts f half way). A
// bare '<' or '>' swells from the level before it. 'p<f' is f by the next marking, whatever that says, and a number is a level
// between two names: '0.53<f' goes on from there.
function dynMarks(line, barTimes, where, errors, lenient = false) {
  const problem = (msg, done) => errors.push(lenient ? `${msg}; ${done}` : msg);
  const cells = line.split('|').map((c) => c.trim()).filter((c, i, a) => c.length || (i > 0 && i < a.length - 1));
  const out = [];
  cells.forEach((c, i) => {
    const bt = barTimes[i];
    if (!bt) return !lenient || i === barTimes.length ? problem(`${where}: more dynamics bars than the section has`, 'the rest left out') : null;
    if (c === '-' || c === '') return;
    const marks = [];
    for (const tok of c.split(/\s+/)) {
      const m = DYN_MARK.exec(tok);
      if (!m || (!m[1] && !m[2])) problem(`${where} bar ${i + 1}: bad dynamic "${tok}"`, 'left out');
      else marks.push({ lv: m[1] && m[1] !== '.' ? dynLevel(m[1]) : null, hair: m[2] ?? '', to: m[3] ? dynLevel(m[3]) : null, len: m[4] != null ? +m[4] : null });
    }
    const fixed = marks.reduce((a, k) => a + (k.len ?? 0), 0), free = marks.filter((k) => k.len == null).length;
    const share = free ? Math.max(0, bt.spb - fixed) / free : 0;
    let s = 0;
    for (const { lv, hair, to, len } of marks) {
      if (lv != null || hair) out.push({ t: barStepTime(bt, Math.min(s, bt.spb)), lv, hair, to, bar: bt.t1 - bt.t0, end: bt.t1 });
      s += len ?? share;
    }
  });
  return out;
}

/**
 * The level at any time, from a part's marks. A hairpin runs to the next mark. Where that is not louder (or not softer, for
 * a diminuendo), or there is none, it rises or falls a level by then, two when it lasts longer than a bar and a half, and
 * the next mark comes suddenly: "p < p" is a crescendo to a subito piano. One that says where it goes ("p<f") is there by then.
 */
function dynCurve(marks, dflt = 0.7) {
  const all = marks.sort((a, b) => a.t - b.t).filter((m, i, xs) => {
    let k = i - 1;
    while (k >= 0 && xs[k].lv == null && xs[k].hair === m.hair) k--; // '<' under way, written again
    return m.lv != null || i === k + 1 && xs[k]?.hair !== m.hair;
  });
  const points = [], steps = Object.values(DYN);
  let now = all.find((m) => m.lv != null)?.lv ?? dflt;
  all.forEach((m, i) => {
    const next = all[i + 1], up = m.hair === '<';
    now = m.lv ?? now;
    points.push([m.t, now]);
    if (m.hair) {
      const until = next?.t ?? m.end, by = until - m.t > 1.5 * m.bar ? 2 : 1;
      if (m.to != null) {
        points.push([Math.max(m.t, until - 1e-3), (now = m.to)]);
        return;
      }
      if (next?.lv != null && (up ? next.lv > now : next.lv < now)) return;
      const beyond = up ? steps.filter((x) => x > now + 0.01) : steps.filter((x) => x < now - 0.01).reverse();
      now = beyond[Math.min(by, beyond.length) - 1] ?? now;
      points.push([Math.max(m.t, until - 1e-3), now]);
    } else if (next) points.push([next.t - 1e-3, now]);
  });
  return curve(points, dflt);
}

function curve(p, dflt) {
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
  // every pass by itself, on a curve of its own from its own start: a loop is shaped alike each time round, whatever came
  // before it
  const starts = [...new Set([0, ...passes])].sort((a, b) => a - b), curves = [];
  for (const [k, from] of starts.entries()) {
    const to = Math.min(starts[k + 1] ?? timeline.length, timeline.length);
    if (from >= to) continue;
    const t0 = timeline[from].t0, t1 = timeline[to - 1].t1, long = (bar) => timeline[bar].t1 - timeline[bar].t0;
    const n = Math.ceil((t1 - t0) / STRIDE) + 2, out = new Float32Array(n), mine = notes.filter((e) => e.t >= t0 - 1e-4 && e.t < t1 - 1e-4);
    if (!mine.length) continue;
    curves.push({ t0, n, out });
    const middle = mine.reduce((a, e) => a + e.midi, 0) / (mine.length || 1);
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
    for (let i = 0, bar = from, note = 0; i < n; i++) {
      const t = t0 + i * STRIDE;
      while (bar < to - 1 && timeline[bar + 1].t0 <= t + 1e-9) bar++;
      while (note < mine.length - 1 && mine[note + 1].t <= t + 1e-4) note++;
      let dB = 0;
      if (bar >= first) for (const [bars, rise, fall] of ARCH) {
        const [a, z] = group(bar, bars), x = clamp((t - a) / (z - a), 0, 1), turn = 0.55;
        dB -= x < turn ? rise * ((turn - x) / turn) ** 2 : fall * ((x - turn) / (1 - turn)) ** 2;
      } else dB = -2.6;
      out[i] = (gateAt(bar) * (dB + 2.6) + clamp(0.25 * (mine[note].midi - middle), -2.5, 2.5)) / 24;
    }
  }
  if (!curves.length) return null;
  return (t) => {
    let c = curves[0];
    for (let k = 1; k < curves.length && curves[k].t0 <= t + 1e-6; k++) c = curves[k];
    const x = clamp((t - c.t0) / STRIDE, 0, c.n - 1.001), i = Math.floor(x);
    return c.out[i] + (c.out[i + 1] - c.out[i]) * (x - i);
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
  const GRID = 0.0625, N = Math.ceil(arr.duration / GRID) + 1, all = new Uint8Array(N * 12);
  const pc = (m) => ((m % 12) + 12) % 12, bitsAt = (row) => {
    let bits = 0;
    for (let c = 0; c < 12; c++) if (all[row + c]) bits |= 1 << c;
    return bits;
  };
  for (const p of Object.values(arr.parts)) {
    for (const e of p.events) {
      if (typeof e.midi !== 'number') continue;
      const a = Math.round((e.t + 0.02) / GRID), b = Math.max(a + 1, Math.round((e.t + Math.min(e.dur, 2)) / GRID));
      for (let i = a; i < b && i < N; i++) all[i * 12 + pc(e.midi)] = 1;
    }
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
  const parts = misplaced(arr).filter((m) => m.of === 'key').map(({ lane, clash, up }) => ({ lane, clash: clash / 100, by: up }));
  return { pairs: pairs[N] / Math.max(1, cells[N]), worst, parts };
}

// An instrument's settings that are numbers wherever a preset has them
const NUMBERS = (() => {
  const kinds = {}, walk = (o) => {
    for (const [k, v] of Object.entries(o)) {
      (kinds[k] ??= new Set()).add(typeof v);
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v);
    }
  };
  for (const { spec } of Object.values(PRESETS.instruments)) walk(spec);
  return new Set(Object.keys(kinds).filter((k) => kinds[k].size === 1 && kinds[k].has('number')));
})();

// The mix's settings that are no numbers ('-6 dB'), or numbers nothing can be made with (a reverb of 0 s): each would turn
// every sample after it into no number, and the whole page silent
function badNumbers(song) {
  const bad = [], check = (where, x, above = -Infinity) => {
    if (x == null || (Number.isFinite(x) && x > above) || (x === -Infinity && above === x)) return; // (a gain of -Infinity dB is silence)
    bad.push(`${where} is ${typeof x === 'number' ? x : JSON.stringify(x)}: it has to be a number${above === 0 ? ' above 0' : ''}`);
  };
  const bands = (where, list) => (Array.isArray(list) ? list : []).forEach((b, i) => {
    if (!Array.isArray(b)) return bad.push(`${where}: band ${i + 1} is ${JSON.stringify(b)}, where ['peak', 1000, 1, -3] is meant`);
    check(`${where}: the frequency of band ${i + 1}`, b[1], 0);
    check(`${where}: the q of band ${i + 1}`, b[2], 0);
    check(`${where}: the gain of band ${i + 1}`, b[3]);
  });
  const fields = (where, o, positive = []) => {
    for (const [k, v] of Object.entries(o ?? {})) if (!['type', 'inst', 'name', 'role', 'time', 'source', 'token'].includes(k) && !(v && typeof v === 'object') && typeof v !== 'boolean') check(`${where}: ${k}`, v, positive.includes(k) ? 0 : undefined);
  };
  // an instrument's own settings: those that are numbers in every preset, and whatever is written like one
  const settings = (where, o) => {
    for (const [k, v] of Object.entries(o ?? {})) {
      if (v && typeof v === 'object') settings(Array.isArray(o) ? where : `${where}: ${k}`, v);
      else if (k === 'swell' && v === 'dur') continue; // a cymbal that swells for as long as its note
      else if (typeof v === 'number' || NUMBERS.has(k) || (typeof v === 'string' && /^\s*[-+.]?\d/.test(v))) check(Array.isArray(o) ? where : `${where}: ${k}`, v);
    }
  };
  for (const [name, spec] of Object.entries(song.instruments ?? {})) settings(`instrument ${name}`, spec);
  settings('stage', song.stage);
  for (const k of ['tail', 'phrasing']) if (typeof song[k] !== 'boolean') check(k, song[k]);
  if (song.dynamics && typeof song.dynamics === 'object') settings('dynamics', song.dynamics); // { range, about }
  else check('dynamics', song.dynamics);
  for (const [p, part] of Object.entries(song.parts ?? {})) {
    for (const k of ['gain', 'pan', 'double', 'level', 'depth', 'shift', 'humanize', 'velVar']) check(`part ${p}: ${k}`, part[k]);
    for (const [bus, dB] of Object.entries(part.sends ?? {})) check(`part ${p}: its send to ${bus}`, dB);
    for (const [type, a, b, c] of Array.isArray(part.fx) ? part.fx : []) {
      if (type === 'eq') bands(`part ${p}: eq`, a);
      else if (type === 'dynlp') [a, b, c].forEach((x) => check(`part ${p}: dynlp`, x, 0));
      else if (a && typeof a === 'object') fields(`part ${p}: ${type}`, a, ['ratio', 'attack', 'release', 'rate', 'base']);
    }
  }
  for (const [name, bus] of Object.entries(song.buses ?? {})) fields(`bus ${name}`, bus, ['rt60', 'size', 'lowCut', 'highCut'].filter((k) => k === 'rt60' || k === 'size' || bus.type !== 'hall'));
  const M = song.master ?? {};
  bands('master: eq', M.eq);
  fields('master: comp', M.comp, ['ratio', 'attack', 'release']);
  for (const k of ['lufs', 'ceiling']) if (M[k] !== false) check(`master: ${k}`, M[k]);
  return bad;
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
  errors.push(...badNumbers(song));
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
        errors.push(`${name} bar ${b + 1}: expected a positive bpm, got ${typeof bpm === 'number' ? bpm : JSON.stringify(bpm)}`);
        break;
      }
      const stepDur = dur / spbS;
      const hs = holds?.[b]?.length ? holds[b] : null;
      const extra = hs ? hs.reduce((a, h) => a + h.n * stepDur * (h.f - 1), 0) : 0;
      const quarter = ((60 / bpm) * unit) / 4; // a quarter note's length, for measured tremolo
      timeline.push(hs ? { t0: t, t1: t + dur + extra, stepDur, spb: spbS, quarter, holds: hs } : { t0: t, t1: t + dur, stepDur: dur / spbS, spb: spbS, quarter });
      t += dur + extra;
    }
    if (timeline.length - bar0 === sec.bars) starts.push({ name, bar0, spb: spbS, beats: beatsS, pulse: positive(sec.pulse) ? sec.pulse : beatsS });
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
  starts.forEach(({ name, bar0, spb, beats: secBeats, pulse }) => {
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
      // a stroke on a drum that the kit does not have
      const foreign = drum && inst.kit ? [...new Set(res.events.flatMap((e) => [...e.notes, ...(e.grace ?? [])]))].filter((n) => !Object.hasOwn(inst.kit, n)) : [];
      if (foreign.length) {
        problem(`${name}.${p}: the kit has no ${foreign.map((n) => `"${n}"`).join(', ')} (it has ${Object.keys(inst.kit).join(' ')})`, 'left out');
        const ours = (list) => list?.filter((n) => !foreign.includes(n));
        res.events = res.events.map((e) => ({ ...e, notes: ours(e.notes), grace: ours(e.grace) ?? e.grace })).filter((e) => e.notes.length);
      }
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
              quarter: timeline[Math.min(timeline.length - 1, barOff + Math.floor(e.step / spb))].quarter, where: `${name} bar ${e.bar + 1 + rep * res.bars}`, bar: barOff + e.bar + 1, sec: name, barInSec: e.bar + rep * res.bars, step: e.step % spb, spb, beats: pulse, ...(pulse !== secBeats ? { compound: true } : {}),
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
      parts[p].dyn.push(...dynMarks(line, timeline.slice(bar0, bar0 + sec.bars), `${name}.dyn.${p}`, lenient ? repairs : errors, lenient));
    }
  });
  // finish events: sort, humanize, next/prev, level
  // players shape a phrase the score leaves flat. A song on a stage is played so (`phrasing: 0` for as marked)
  const phrasing = song.phrasing ?? (song.stage ? 1 : 0);
  // phrases are counted from here: the start, and each pass of a loop (loop.mjs says where they begin in the form)
  const passes = (song.passes ?? [0]).map((i) => starts[i]?.bar0).filter((b) => b != null);
  for (const [p, P] of Object.entries(parts)) {
    const part = song.parts[p];
    const lv = dynCurve(P.dyn, part.level ?? 0.7);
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
      const hv = (((e.seed >>> 3) % 1000) / 1000 - 0.5) * 2, written = e.t;
      if (hz) e.t = Math.max(0, e.t + h * hz);
      if (part.shift) e.t = Math.max(0, e.t + part.shift);
      // a note that comes a hair before its beat, or after it, has the levels of where it is written (playEvent)
      if (e.t !== written) e.early = written - e.t;
      e.vel = clamp(e.vel * (1 + hv * (part.velVar ?? 0.06)), 0.05, 1);
      e.pan = part.pan ?? 0;
    }
    P.events.sort((a, b) => a.t - b.t || a.ci - b.ci);
    const onsets = [...new Set(P.events.map((e) => e.t))].sort((a, b) => a - b);
    let prev = null, oi = 0;
    for (const e of P.events) {
      while (oi < onsets.length && onsets[oi] <= e.t + 1e-6) oi++;
      e.next = oi < onsets.length ? onsets[oi] - e.t : Infinity;
      e.level = P.levelAt(e.t + (e.early ?? 0) + 1e-6);
      if (e.ci === 0) {
        e.prevMidi = prev ? prev.midi : null;
        e.legato = !!prev && Math.abs(prev.t + prev.dur - e.t) < 0.01 + 2 * hz;
        if (e.legato && e.art.includes('_')) prev.slurNext = true; // the next note is slurred to this one: it takes over
        // a syllable held over this note too ends here, not on the note before
        if (e.legato && e.vowel && !e.syl && e.vowel === prev.vowel && (prev.syl || prev.coda)) {
          e.coda = prev.coda ?? prev.syl;
          if (prev.syl) prev.open = true;
          else delete prev.coda;
        }
        prev = e;
      }
    }
  }
  // the parts one section plays, where its staff has more than one line of notes, share its players
  const sections = new Map();
  for (const p of Object.keys(parts)) {
    if (!((song.instruments[song.parts[p].inst]?.players ?? 1) > 1)) continue;
    const name = song.parts[p].divides ?? p;
    sections.set(name, [...(sections.get(name) ?? []), ...parts[p].events]);
  }
  for (const [name, events] of sections) if (events.length > (parts[name]?.events.length ?? 0)) divide(events);
  // the times a part's notes (or one kit token) start; `p` may name several parts (a kick on two drum lanes)
  const triggers = (p, token) => {
    const ts = (Array.isArray(p) ? p : [p]).flatMap((q) => (parts[q]?.events ?? []).filter((e) => !token || e.drum === token).map((e) => e.t));
    return Array.isArray(p) ? ts.sort((a, b) => a - b) : ts;
  };
  pedal.sort((a, b) => a.t - b.t);
  /**
   * When a key released at `keyUp` is damped: at once with the pedal up, else at the pedal's next lift. A press
   * comes down PEDAL_CATCH seconds after its step (legato pedalling: the foot follows the new notes), so a key
   * released with the change is damped, not carried into the next harmony. A pedal nobody lifts comes up with the last bar:
   * many scores mark the press under the last chord and no more.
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
    return lo < pedal.length ? pedal[lo].t : Math.max(keyUp, t);
  };
  return { duration: t, timeline, parts, lines, errors, repairs, triggers, spb: spbSong, beats, starts, pedal, damperAt };
}

// How many of a section's players have a note: all of them, divided by the notes that sound with it, for as long as they do
// (`cn`); and which, those after the players who have a note already (`place`, in notes).
function divide(events) {
  const notes = events.filter((e) => e.midi != null).sort((a, b) => a.t - b.t || a.midi - b.midi), shared = new Map();
  let sounding = [];
  for (const e of notes) {
    sounding = sounding.filter((f) => f.t + f.dur > e.t + 0.01);
    let sum = 0;
    for (const f of sounding) {
      const both = Math.min(f.t + f.dur, e.t + e.dur) - e.t;
      sum += both;
      shared.set(f, shared.get(f) + both);
    }
    shared.set(e, sum);
    e.place = sounding.length;
    sounding.push(e);
  }
  for (const [e, sum] of shared) e.cn = 1 + sum / e.dur;
}

// ---------------------------------------------------------------------------------------------------------------
// A voice in the wrong place or the wrong key, from the notes alone
// ---------------------------------------------------------------------------------------------------------------
// How well a note sits among the others, by the pitch classes they sound: twelve bits, counted up from the note. It is in place
// if another voice has its pitch class; if not, its neighbours a semitone, a tone and a third away decide. The numbers are log
// odds, fitted on the library's scores: a bar of a voice where it stands, against the same bar moved or transposed
const SITS = Float64Array.from({ length: 4096 }, (_, set) => (set & 1 ? 1.25 : [-4, -1.6, 1.4, 1.4, 0, 0, 0, 1.4, 1.4, -1.6, -4].reduce((a, x, d) => a + x * ((set >> (d + 1)) & 1), 0)));
const CLASHES = SITS.map((x) => (x < -1 ? 1 : 0));
// A whole seventh or ninth chord (a third, a fifth and a seventh, with or without the ninth) is no clash: the library's scores have
// few, and popular music is made of them. For everything that sounds, a bit for each pitch class that is a root of one
const SEVENTH = Uint16Array.from({ length: 4096 }, (_, set) => {
  let roots = 0;
  for (let r = 0; r < 12; r++) {
    const m = ((set >> r) | (set << (12 - r))) & 4095, one = (x) => x && !(x & (x - 1));
    if ((m & 0x81) === 0x81 && one(m & 0x18) && one(m & 0xc00) && !(m & 0x362)) roots |= 1 << r;
  }
  return roots;
});
// What may be wrong with a voice: it is a bar or a beat out of step, or some semitones off
const MOVES = [
  ...[['bar', -1], ['bar', 1], ['beat', -1], ['beat', 1]].map(([of, late]) => ({ of, late, up: 0, words: `a ${of} ${late < 0 ? 'earlier' : 'later'}` })),
  ...[-1, 1, -2, 2, -3, 3, -4, 4, -5, 5, 6].map((up) => ({ of: 'key', late: 0, up, words: `${Math.abs(up)} semitone${Math.abs(up) > 1 ? 's' : ''} ${up > 0 ? 'higher' : 'lower'}` })),
];
const sum = (xs) => xs.reduce((a, x) => a + x, 0);

/**
 * The voices that seem to be in the wrong place, the clearest first: { lane, from, to, of, late, up, clash, text }. Bars are counted
 * from 1, as played. A voice that fits badly everywhere is dissonant music; one that fits badly here and well a bar away is a mistake.
 */
export function misplaced(arr, song = null) {
  let N = 0; // the piece in sixteenths
  const bars = arr.timeline.map(({ spb, stepDur, quarter }) => {
    const bar = Math.max(1, Math.round((4 * spb * stepDur) / quarter));
    return { at: (N += bar) - bar, bar, beat: 4 };
  });
  // the cues of a songbook count their own bars, and a voice that is out of step is so in one of them
  const cues = Object.entries({ ...song?.loops, ...song?.stingers }).flatMap(([cue, c]) => {
    const own = arr.starts.filter(({ name }) => [c.intro, c.body ?? c].flat().includes(name)).map((s) => s.bar0);
    return own.length ? [{ cue, bar0: Math.min(...own) }] : [];
  });
  const voices = {}, chords = new Uint16Array(N); // the chord symbols are heard as one more voice
  for (const { name, bar0, spb } of arr.starts) {
    const section = song?.sections[name];
    for (const { step, steps, chord } of section?.chords ? parseChords(section.chords, spb).chords : []) {
      if (!chord || step >= section.bars * spb) continue;
      const { at, bar } = bars[bar0 + Math.floor(step / spb)], from = at + ((step % spb) * bar) / spb;
      chords.fill(chord.tones.reduce((a, t) => a | (1 << t), 1 << chord.bass), Math.round(from), Math.round(from + (steps * bar) / spb));
    }
  }
  for (const [lane, { events }] of Object.entries(arr.parts)) {
    // the lanes of one written part are one voice: vn1, its second line vn1b, vn1_pizz; hn and the second player hn_2
    const notes = events.filter((e) => typeof e.midi === 'number'), part = lane.replace(/_(pizz|sord|2)(?=_|[a-z]?$)/g, ''), main = part.replace(/[b-e]$/, ''), name = arr.parts[main] ? main : part;
    if (!notes.length) continue;
    const v = (voices[name] ??= { lane, kind: name.replace(/\d+$/, ''), sounds: new Uint16Array(N), weight: new Float32Array(N), on: bars.map(() => 0), hit: bars.map(() => 0) });
    notes.forEach((e, k) => {
      const b = e.bar - 1, { at, bar } = bars[b], from = at + (e.step * bar) / e.spb - 0.25, to = from + (4 * e.dur) / arr.timeline[b].quarter, first = Math.ceil(from), onBeat = e.step % (e.spb / e.beats) === 0;
      bars[b].beat = bar / e.beats === 6 ? 6 : Math.max(1, Math.min(4, Math.round(bar / e.beats)));
      for (let i = first; i < to && i < N; i++) [v.sounds[i], v.weight[i]] = [v.sounds[i] | (1 << e.midi % 12), onBeat ? 1 : 0.5]; // (between two beats it may be passing)
      if (!onBeat || !chords[first]) return;
      // a trill is written out as quick notes, two in turn, and the one it ends on is its own: either may be the chord's
      let z = k;
      while (notes[z].dur < 0.15 && notes[z + 1]?.dur < 0.25 && Math.abs(notes[z + 1].midi - notes[z].midi) < 3 && (z === k || notes[z + 1].midi === notes[z - 1].midi)) z++;
      const fits = (i) => (chords[first] >> notes[i].midi % 12) & 1;
      v.on[b]++;
      v.hit[b] += fits(k) || (z - k > 2 ? fits(z) : 0);
    });
  }
  // what voices sound together, and what two or more of them do: without one's own notes, the others'
  const mix = (sets) => sets.reduce(([all, twice], set) => [all.map((x, i) => x | set[i]), twice.map((x, i) => x | (all[i] & set[i]))], [new Uint16Array(N), new Uint16Array(N)]);
  const list = Object.values(voices), everyone = mix([chords, ...list.map((v) => v.sounds)]), apart = {}, cases = [], found = [];
  // a table added up over what a voice plays in bar b, were it moved; and how much it plays there
  const over = (table, { sounds, weight }, b, move, [all, twice] = everyone) => {
    const { at, bar } = bars[b], late = move?.late ? move.late * bars[b][move.of] : 0, up = move?.up ?? 0, total = [0, 0];
    for (let i = at; i < at + bar; i++) {
      const j = i + late, own = sounds[i], set = own ? (all[j] & ~sounds[j]) | (twice[j] & sounds[j]) : 0, k = (up + 12) % 12;
      const roots = SEVENTH[set | (((own << k) | (own >> (12 - k))) & 4095)];
      let s = 0, n = 0;
      for (let m = set && own; m; m &= m - 1, n++) {
        const c = (31 - Math.clz32(m & -m) + k) % 12, x = table[((set >> c) | (set << (12 - c))) & 4095];
        s += !roots ? x : table === CLASHES ? 0 : Math.max(x, (roots >> c) & 1 ? 0.8 : 0); // (its root may be in the bass alone)
      }
      if (n) total[0] += (weight[i] * s) / n;
      if (n) total[1] += weight[i];
    }
    return total;
  };
  const share = (all) => sum(all.map((x) => x[0])) / Math.max(1, sum(all.map((x) => x[1])));
  const clip = (x) => Math.max(-1, Math.min(1.5, x)), size = 0.45 * (Math.log(list.length * bars.length) - 7.5);
  const fit = (v, b, move, mixed) => {
    const [s, heard] = over(SITS, v, b, move, mixed);
    return heard ? s / (heard + 1.5) : null;
  };
  // what a voice would gain by another key over everything it plays (two hundred bars are enough), less the 0.3 a bar that chance may give
  const keyed = (v, mixed) => {
    const all = [...bars.keys()].map((b) => [b, fit(v, b, null, mixed)]).filter((x) => x[1] != null), some = all.filter((_, i) => i % Math.ceil(all.length / 200) === 0);
    return (move) => sum(some.map(([b, was]) => clip(fit(v, b, move, mixed) ?? was) - clip(was) - 0.3));
  };
  for (const v of list) {
    const here = bars.map((_, b) => fit(v, b)), bits = bars.map(({ at, bar }) => v.sounds.subarray(at, at + bar)), tones = bits.map((x) => x.reduce((a, set) => a | set, 0)), seen = {};
    const times = bits.map((x) => (seen[x.join()] = (seen[x.join()] ?? 0) + 1)); // how often these very notes have come
    const gain = (b, move) => {
      const there = here[b] == null ? null : fit(v, b, move);
      return there == null ? 0 : clip(there) - clip(here[b]);
    };
    // the run of bars that says most for a move: what each bar gains by it, less the 0.3 that chance may give, two bars at least. A
    // rest where a late voice should have begun, or where an early one has run out, speaks for it too
    const run = (need, move, gains) => {
      const way = move.of === 'bar' ? move.late : 0;
      let best = { score: need }, s = 0, from = 0, strong = 0;
      for (let b = 0; b < bars.length; b++) {
        if (s <= 0 || cues.some((c) => c.bar0 === b)) [from, strong, s] = [b, 0, way < 0 && (tones[b] === 0 || tones[b - 1] === 0) ? 2.5 : 0];
        const g = gains(b), score = (s += g - 0.3) - size + (way > 0 && (!tones[b] || !tones[b + 1]) ? 2.5 : 0);
        if (g > 0.5) strong++;
        if (g > 0 && strong > 1 && score > best.score) best = { score, from, to: b };
      }
      if (!best.to) return;
      while (!tones[best.from] && !tones[best.from + 1]) best.from++; // (from the last rest before it enters)
      cases.push({ v, ...move, ...best, sure: best.score / need });
    };
    for (const move of MOVES) if (move.late) run(move.of === 'bar' ? 5.6 : 3.8, move, (b) => {
      const g = gain(b, move); // the same bar again, a beat off, says less each time: an accompaniment may wait for the second beat
      return move.of === 'beat' && g > 0 ? g / times[b] : g;
    });
    // notes that clash for bars on end, each different bar counted once
    run(5.7, { of: 'notes' }, (b) => (here[b] < 0 ? Math.min(3, -here[b]) / times[b] ** 2 : -Math.min(1.5, here[b] ?? 0)));
    // its notes on the beat against the chord symbols, where the other voices keep to them: a miss says more of a voice that seldom
    // misses. A pedal may hold through any chord, and timpani have only the notes they are tuned to
    const miss = Math.max(0.1, Math.min(0.25, (sum(v.on) - sum(v.hit) + 1) / (sum(v.on) + 4)));
    run(4.25, { of: 'chords' }, (b) => {
      const g = (v.on[b] - v.hit[b]) * Math.log(0.6 / miss) + v.hit[b] * Math.log(0.4 / (1 - miss)), all = (what) => sum(list.map((u) => (u === v ? 0 : u[what][b])));
      const held = !(tones[b] & (tones[b] - 1)) && (tones[b] === tones[b - 1] || tones[b] === tones[b + 1]);
      return g <= 0 ? g : held || v.kind === 'timp' || all('hit') < 0.6 * all('on') ? 0 : g / times[b];
    });
    // its key: against the other instruments where there are any, since two clarinets left at their written pitch agree with each other
    const strangers = list.filter((u) => u.kind !== v.kind).map((u) => u.sounds), mixed = strangers.length && strangers.length < list.length - 1 ? (apart[v.kind] ??= mix([chords, ...strangers])) : everyone, key = keyed(v, mixed);
    for (const move of MOVES) if (move.up && key(move) > 8) cases.push({ v, ...move, mixed, score: key(move), from: 0, to: bars.length - 1, sure: key(move) / 8 });
  }
  // One cause to a stretch of bars, the clearest: where a voice is late, one beside it seems early, and both clash
  for (const c of cases.sort((x, y) => !x.words - !y.words || y.sure - x.sure)) {
    if (found.some((f) => f.from <= c.to && c.from <= f.to && (f.v === c.v || !c.words || f.late * c.late < 0 || f.up * c.up < 0))) continue;
    const mean = (table, move) => share(bars.slice(c.from, c.to + 1).map((_, i) => over(table, c.v, c.from + i, move, c.mixed)));
    const own = cues.filter((x) => x.bar0 <= c.from).at(-1), first = own?.bar0 ?? 0;
    const clash = Math.round(100 * mean(CLASHES)), place = `${own ? `${own.cue}, ` : ''}bars ${c.from - first + 1} to ${c.to - first + 1}`, [hit, on] = [c.v.hit, c.v.on].map((x) => sum(x.slice(c.from, c.to + 1)));
    const words = c.words ?? MOVES.filter((m) => m.up).map((m) => [mean(SITS, m), m.words]).sort((x, y) => y[0] - x[0])[0][1];
    // (a bass may play roots a fifth from everybody's sevenths; a horn a fifth off is a horn at its written pitch)
    if (c.up && clash < (Math.abs(c.up) === 5 && !/^(hn|horn|m?tp|tru|cnt|b?cl|eh|.sx|eu)/.test(c.v.kind) ? 45 : 20)) continue;
    // and music that clashes wherever one listens has no wrong voice: put right, this piece has to be in tune (a hundred bars tell)
    const others = list.filter((u) => u !== c.v), alone = mix([chords, ...others.map((u) => u.sounds)]), tune = [];
    for (let b = 0; b < bars.length; b += Math.ceil(bars.length / 100)) {
      const inside = b >= c.from && b <= c.to;
      for (const u of others) tune.push(over(SITS, u, b, null, alone));
      if (!inside || c.words) tune.push(inside ? over(SITS, c.v, b, c, c.mixed) : over(SITS, c.v, b));
    }
    if (share(tune) < 0.1) continue;
    const either = list.length === 2 ? ' (or is it the other voice, the other way?)' : '';
    const text = c.late ? `${place} fit the other voices better ${words} (${clash}% of its notes clash, ${Math.round(100 * mean(CLASHES, c))}% there): did it enter a ${c.of} ${c.late < 0 ? 'late' : 'early, or lose one'}?${either}`
      : c.up ? `${clash}% of its notes clash with another part's, and ${words} they would fit${Math.abs(c.up) === 5 ? ` (or 7 ${c.up > 0 ? 'lower' : 'higher'})` : ''}; check its key, or the transposition its file gives it${either}`
        : `${place}: ${c.of === 'notes' ? `${clash}% of its notes clash with the other voices'` : `only ${hit} of its ${on} notes on the beat fit the chord symbols`}; ${words} they would fit better. Is its line, its clef or an accidental wrong${c.of === 'notes' ? '' : ', or a symbol'}?${either}`;
    found.push({ ...c, lane: c.v.lane, clash, text });
  }
  return found.sort((x, y) => y.sure - x.sure).map(({ lane, from, to, of, late = 0, up = 0, clash, text, score }) => ({ lane, from: from + 1, to: to + 1, of, late, up, clash, text, score }));
}

// ---------------------------------------------------------------------------------------------------------------
// The score critic: the checks an agent runs before anyone renders audio.
// ---------------------------------------------------------------------------------------------------------------
export function critic(song, arr = arrange(song)) {
  song = songOf(song);
  // what the arranger had to repair comes first: the score plays, but not as written
  const warnings = (arr.repairs ?? []).map((r) => `repaired: ${r}`);
  if (!Object.values(arr.parts).some((P) => P.events.length)) warnings.push('nothing plays: no voice has a note');
  const report = {}, spb = arr.spb, chordMap = {};
  // a lane by the name its voice has in the score too, and a place by the bar of the piece as it is played, where the
  // sections are an importer's (m25 bar 3) or repeat; the cues of a book each count their own bars
  const who = (p) => { const name = song.parts[p]?.name; return name && !(/^[a-z]+$/.test(p) && name.toLowerCase().startsWith(p)) ? `${p} (${name})` : p; };
  const at = (e) => (song.loops || arr.starts.length < 2 ? e.where : `bar ${e.bar} (${e.where})`);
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
        if (out.length) warnings.push(`${who(p)}: ${out.length} note${out.length === 1 ? '' : 's'} outside ${midiToName(range[0])}-${midiToName(range[1])}, e.g. ${midiToName(out[0].midi)} at ${at(out[0])}; move ${out.length === 1 ? 'it' : 'them'} an octave, or give the part an instrument whose range has ${out.length === 1 ? 'it' : 'them'}`);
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
          else bad.push(`${midiToName(e.midi)} over ${c.chord.sym}, ${at(e)}`);
        }
        if (on) {
          r.chordTones = `${Math.round((100 * hits) / on)}% of on-beat notes`;
          const floor = part.role === 'melody' ? 0.6 : 0.85;
          if (hits / on < floor) warnings.push(`${who(p)}: only ${r.chordTones} are chord tones; e.g. ${bad.slice(0, 3).join('; ')}; put a chord's note on the beat (a passing note between beats), or change the chord`);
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
  const still = new Map(); // part: [[section, bars]]: one note for a part, however many sections it stands still in
  for (const [key, text] of Object.entries(arr.lines)) {
    const bars = text.split('|').map((b) => b.trim()).filter(Boolean);
    if (bars.length >= 4) {
      const uniq = new Set(bars).size, [sec, p] = [key.slice(0, key.indexOf('.')), key.slice(key.indexOf('.') + 1)];
      if (uniq === 1 && !/drum|perc|hat|kick|noise/.test(key) && !drumLane(key)) (still.get(p) ?? still.set(p, []).get(p)).push([sec, bars.length]);
    }
  }
  for (const [p, list] of still) {
    const where = list.length === 1 ? `${list[0][0]}.${who(p)}: all ${list[0][1]} bars identical` : `${who(p)}: all bars identical in each of ${list.length} sections (${list.slice(0, 3).map(([s]) => s).join(', ')}${list.length > 3 ? ', ...' : ''})`;
    warnings.push(`${where}; vary one (a turn or a fill in the last bar), or write the bar once and repeat the section in the form`);
  }
  for (const { lane, text } of misplaced(arr, song)) warnings.push(`${who(lane)}: ${text}`);
  return { warnings, report };
}
