// abc.mjs: ABC notation (abcnotation.com, the text format of folk tunes) to songs, through the MusicXML importer's
// layout. Reads the header (X T C M L Q K V), notes with accidentals, octaves and lengths, rests, chords, ties,
// slurs, broken rhythm, tuplets, grace notes, decorations (staccato, accent, fermata, trill, roll, dynamics,
// hairpins, the sustain pedal), bar lines with repeats and endings, D.C., D.S., Fine and Coda, inline fields, several
// voices, lyrics (w:), and chord symbols ("Am"), which become each section's chords line and, unless `accompany: false`, a
// harp and a bass that play them.
//
//   const { song, text, report } = importABC(abcText, { instrument: 'flute', title, tempo });
import { log10 } from './math.mjs';
import { buildSong, jumpWords, ROOMS, mapPart, gmPreset, GM_PERC } from './musicxml.mjs';
import { padLine, arpLine, NO_CHORD, parseChord, parseChords, midiToName } from './score.mjs';
import PRESETS from './orchestra-presets.json' with { type: 'json' };
import { GM_DRUM, useDrumKit } from './midi.mjs';
import { tiersOf } from './excerpt.mjs';

const INST = PRESETS.instruments;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const TPQ = 20160; // ticks per quarter: divisible by every ABC length and tuplet in practice (2^6 3^2 5 7)
const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ORDER_SHARPS = 'FCGDAEB';
const MODES = { '': 0, maj: 0, ion: 0, m: -3, min: -3, aeo: -3, mix: -1, dor: -2, phr: -4, lyd: 1, loc: -5 };
const TONIC_FIFTHS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6, 'C#': 7, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6, Cb: -7, 'G#': 8, 'D#': 9, 'A#': 10, 'E#': 11 }; // (the last four for minor keys and modes)
const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const spell = (step, alter, oct) => `${step}${alter > 0 ? '#'.repeat(alter) : alter < 0 ? 'b'.repeat(-alter) : ''}${oct}`;

// Whether a tune goes on from line `i` although a blank one came before: past comments and fields, a line that is notes and bar
// lines from end to end (between its words, marks and fields), and no sentence about the tune
const goesOnAt = (lines, i) => {
  while (i < lines.length && (/^\s*(%.*)?$/.test(lines[i]) || /^[A-WYZa-z]:/.test(lines[i]))) i++;
  const notes = (lines[i] ?? '').replace(/"[^"]*"|![^!\s]*!|\+[^+\s]+\+|\[[A-Za-z]:[^\]]*\]|%.*$/g, ' ');
  return !/^X:/.test(lines[i] ?? '') && notes.includes('|') && /[A-Ga-gzxZ]/.test(notes) && /^[\sA-Ga-gzxyZXHLMOPSTuv\d,'/^_=[\]|:()<>{}.~&$*!`\\-]+$/.test(notes);
};
// a K: field's tonic and mode: 'F#m', 'B-flat major', 'D dorian', 'G clef=bass'
const keyOf = (k) => {
  const m = /^\s*([A-G])(b|\s*[#♯♭]|[\s-]*(?:sharp|flat)\b)?[\s-]*([A-Za-z]*)(.*)$/i.exec(k ?? '');
  if (!m || m[1] !== m[1].toUpperCase()) return null;
  // what follows may be the mode, or already a setting of the staff: clef=bass, octave=-1, a clef by its name
  const sign = { '#': '#', '♯': '#', sharp: '#', b: 'b', '♭': 'b', flat: 'b' }[(m[2] ?? '').toLowerCase().replace(/[\s-]/g, '')] ?? '', word = m[3].toLowerCase();
  const staff = m[4][0] === '=' || /^(treble|bass|alto|tenor|soprano|mezzosoprano|baritone|perc|none|auto|clef)$/.test(word), mode = staff ? '' : word, rest = staff ? m[3] + m[4] : m[4];
  const known = mode === '' || mode === 'exp' || MODES[mode.slice(0, 3)] != null;
  // ('Cblues' is a word after C, not C flat)
  return !known && /^\s*[A-G]b[A-Za-z]/.test(k) ? { tonic: m[1], mode: '', rest, known } : { tonic: m[1] + sign, mode, rest, known };
};
const keyKnown = (k) => !k?.trim() || /^\s*(none|hp|[_^=]|clef|exp)/i.test(k) || !!keyOf(k)?.known;
/** The key signature's place on the circle of fifths (sharps positive): K:D 2, K:Dm -1, K:Amix 2. */
export function keyFifths(k) {
  const key = /^\s*(none|hp)/i.test(k ?? '') ? null : keyOf(k);
  return key ? (TONIC_FIFTHS[key.tonic] ?? 0) + (MODES[key.mode.slice(0, 3)] ?? 0) : 0;
}

/** The accidental (-1, 0, +1) a key signature gives each letter: K:G, K:Dm, K:Amix, K:F ^c. */
export function keyAccidentals(k) {
  const key = keyOf(k), acc = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  if (!key || /^none/i.test(k)) return acc;
  const fifths = keyFifths(k);
  for (let i = 0; i < Math.min(7, fifths); i++) acc[ORDER_SHARPS[i]] = 1;
  for (let i = 0; i < Math.min(7, -fifths); i++) acc[ORDER_SHARPS[6 - i]] = -1;
  // explicit accidentals after the key: K:D =c ^g
  for (const x of key.rest.matchAll(/(\^{1,2}|_{1,2}|=)([A-Ga-g])/g)) acc[x[2].toUpperCase()] = x[1] === '=' ? 0 : x[1][0] === '^' ? x[1].length : -x[1].length;
  return acc;
}

const frac = (s, dflt = 1) => {
  if (!s) return dflt;
  const m = /^(\d+)\/(\d+)$/.exec(s.trim());
  return m ? +m[1] / +m[2] : +s || dflt;
};
// a note length after a note: 2, /2, /, //, 3/2, 3/
function lengthOf(s) {
  if (!s) return 1;
  const m = /^(\d*)(\/*)(\d*)$/.exec(s);
  if (!m) return 1;
  const num = m[1] ? +m[1] : 1;
  let den = 1;
  if (m[2]) den = m[3] ? +m[3] * 2 ** (m[2].length - 1) : 2 ** m[2].length;
  return num / den > 0 && den ? num / den : 1; // (c0 and c/0 have no length of their own)
}

// The lines of an ABC text, as its reader wants them: I: lines are %% lines by another name, a +: line goes on with the
// field above it, and what stands between %%begintext and %%endtext is for the page
function linesOf(abc) {
  const out = [];
  let block = null;
  for (let l of abc.replace(/\r/g, '').split('\n')) {
    const edge = /^%%\s*(begin|end)(text|ps|svg|ml)\b/i.exec(l);
    if (edge) block = edge[1].toLowerCase() === 'begin' ? edge[2].toLowerCase() : null;
    if (edge || (block && !/^X:/.test(l))) {
      out.push('%'); // (a line is still a line: a blank one would end the tune)
      continue;
    }
    block = null;
    if (/^I:\s*\S/.test(l)) l = l.replace(/^I:\s*/, '%%');
    if (/^\+:/.test(l) && out.length) out[out.length - 1] += ` ${l.slice(2).trim()}`;
    else out.push(l);
  }
  return out;
}
// what a file header (the lines before the first tune) gives every tune: everything but a tune's own fields
const headOf = (lines, end) => lines.slice(0, Math.max(0, end)).filter((l) => /^(%%|[A-Za-z]:)/.test(l) && !/^[XTKVPw]:/.test(l));

/**
 * Import ABC notation (the first tune in the text, or the one numbered `opt.index`). Options: instrument (a preset
 * name, or a name the presets answer to: 'flute', 'violin', 'piano'...), accompany (default true when the tune has
 * chord symbols), title, key, tempo, source, log. Returns { song, text, report }. A piano pedals where the score
 * marks it: `!ped!` presses (again, a change), `!ped-up!` lifts.
 */
export function importABC(abc, opt = {}) {
  const lines = linesOf(abc);
  const warnings = [];
  // the tune: from its X: line to the next blank line. Music that goes on after one, with no X: of its own, is the same tune's:
  // the line was only meant to part its voices
  let start = lines.findIndex((l) => /^X:/.test(l) && (opt.index == null || +l.slice(2) === opt.index));
  if (start < 0) start = 0;
  const next = lines.findIndex((l, i) => i > start && /^X:/.test(l)), last = next < 0 ? lines.length : next, tune = [];
  for (let i = start, body = false; i < last; i++) {
    if (body && !lines[i].trim()) {
      while (i < last && !lines[i].trim()) i++;
      if (i >= last || !goesOnAt(lines.slice(0, last), i)) break;
      if (!warnings.length) warnings.push('a blank line ends a tune, and there is music after one: it is read as the same tune; take the blank line out, or write % on it');
    }
    body ||= /^K:/.test(lines[i]);
    tune.push(lines[i]);
  }
  if (!opt.book && /^X:/.test(tune[0] ?? '')) tune.splice(1, 0, ...headOf(lines, lines.findIndex((l) => /^X:/.test(l))));
  const H = { M: '4/4', L: null, Q: null, K: 'C', T: null, C: null, P: null, program: null, drums: false };
  const signs = { ...SIGNS }, unread = new Set(); // the one-letter marks, with the tune's own (U:T=!trill!)
  const voices = new Map(); // id -> { name, body: [], program, drums }
  let cur = null, inBody = false, lastV = null;
  // Parts (P:) in the order they are played. A heading is for every voice when the voices follow it (P:B, then V: or
  // [V:1] lines), and with it the fields under it (K: M: L: Q:); one with music right under it is the part of the
  // voice being read, which may be a part another voice has already named. `shared` is what was written for every
  // voice, so that a voice met later starts from it.
  const parted = [], shared = [];
  let sharedAt = -1; // the last part headed for every voice
  let heading = null, byLine = false; // a heading not yet placed; voices written line by line ([V:1] ...)
  const voiceOf = (id) => {
    if (!voices.has(id)) voices.set(id, { id, name: null, body: [...shared], program: null, drums: false, at: sharedAt });
    return voices.get(id);
  };
  const forAll = (item) => {
    shared.push(item);
    for (const vo of voices.values()) vo.body.push(item);
  };
  const place = (own) => {
    if (!heading) return;
    const { label, fields } = heading;
    heading = null;
    if (own) {
      let at = parted.findIndex((l, k) => l === label && k > cur.at);
      if (at < 0) at = parted.push(label) - 1;
      cur.at = at;
      cur.body.push({ part: label, at }, ...fields);
      return;
    }
    sharedAt = parted.push(label) - 1;
    for (const vo of voices.values()) vo.at = sharedAt;
    for (const item of [{ part: label, at: sharedAt }, ...fields]) forAll(item);
  };
  // what a V: or K: field says of the pitch its notes sound at, in semitones: transpose=-2 (a B flat instrument's part),
  // octave=-1, and a clef with an 8 under or over it (treble-8, a tenor's)
  const soundsAt = (v) => {
    const n = (re) => +(re.exec(v)?.[1] ?? 0);
    const by = n(/\btranspose="?(-?\d+)/) + 12 * n(/\boctave="?(-?\d+)/) + (/\bclef="?\w+([-+])8/.exec(v)?.[1] === '-' ? -12 : /\bclef="?\w+\+8/.test(v) ? 12 : 0);
    return /\b(transpose|octave)=|\bclef="?\w+[-+]8/.test(v) ? by : null;
  };
  // a V: field's voice, with its name (name= or nm=, else its short name snm=) and a percussion clef
  const voiceField = (v) => {
    const id = v.trim().split(/\s+/)[0];
    const vo = voiceOf(id);
    vo.transpose = soundsAt(v) ?? vo.transpose;
    const nm = /(?:name|nm)="([^"]*)"/.exec(v) ?? /(?:subname|snm)="([^"]*)"/.exec(v);
    if (nm) vo.name = nm[1];
    if (/clef=perc/.test(v)) vo.drums = true;
    lastV = vo;
    return vo;
  };
  const directives = [];
  // a voice's own settings; false for a line that is none of them
  const setVoice = (vo, d, arg) => {
    const ctl = /^MIDI$/i.test(d) ? /^control\s+(7|10)\s+(\d+)/.exec(arg) : null, n = parseFloat(arg), num = Number.isFinite(n);
    // its level and place in the mix: %%gain +3 (dB) and %%pan -0.5 (-1 left to 1 right), or as abc2midi writes them,
    // %%MIDI control 7 (volume, 100 as it is) and %%MIDI control 10 (pan, 64 the centre)
    if (ctl?.[1] === '7') vo.gainDb = +(40 * log10(Math.max(1, +ctl[2]) / 100)).toFixed(1);
    else if (ctl) vo.pan = clamp((+ctl[2] - 64) / 63, -1, 1);
    else if (/^gain$/i.test(d) && num) vo.gainDb = n;
    else if (/^pan$/i.test(d) && num) vo.pan = clamp(n, -1, 1);
    // %%duty: a chip pulse voice's duty cycle, 0 to 3 (12.5%, 25%, 50%, 75%): thin to round, so two pulses differ
    else if (/^duty$/i.test(d) && /^[0-3]$/.test(arg)) vo.duty = +arg;
    // %%duck: the voice ducks under the kick, pumping as synthwave's pad and bass do (depth 0.1 to 0.9, default 0.45)
    else if (/^duck$/i.test(d)) vo.duck = clamp(num ? n : 0.45, 0.1, 0.9);
    // %%delay 3/16 -9: a send to a delay of that note value (default a dotted eighth) at that level in dB (default -9)
    else if (/^delay$/i.test(d)) {
      const [tm, sd] = arg.split(/\s+/);
      vo.delay = { time: /^[1-9]\d*\/[1-9]\d*$/.test(tm ?? '') ? tm : '3/16', send: Number.isFinite(parseFloat(sd)) ? parseFloat(sd) : num && !/\//.test(tm) ? n : -9 };
    }
    // %%double: the voice double-tracked, two takes played apart and panned to either side (0 to 1, default 0.85)
    else if (/^double$/i.test(d)) vo.double = clamp(num ? n : 0.85, 0.1, 1);
    // %%MIDI transpose -2: the semitones its notes sound from where they are written
    else if (/^MIDI$/i.test(d) && /^transpose\s+-?\d+/.test(arg)) vo.transpose = parseInt(arg.slice(9), 10);
    else return false;
    return true;
  };
  const early = []; // settings written before any voice: a tune of one voice's own
  let prevMusic = null; // the music line just read, which a w: line under it sings
  for (let raw of tune) {
    // %%MIDI program n (0 to 127) and %%MIDI channel 10 name the instrument of the voice declared last; other %%
    // lines are kept for the songbook (%%cue, %%layer, %%stinger) or ignored
    const dm = /^%%\s*(\S+)\s*(.*)$/.exec(raw);
    if (dm) {
      const [, d, arg] = dm;
      const midi = /^MIDI$/i.test(d) ? /^(program|channel)\s+(?:\d+\s+)?(\d+)/.exec(arg.trim()) : null;
      const target = lastV ?? (inBody ? cur : null);
      if (midi && midi[1] === 'program') (target ?? H).program = +midi[2];
      else if (midi && midi[1] === 'channel' && +midi[2] === 10) (target ?? H).drums = true;
      else if (setVoice(target ?? {}, d, arg.trim())) {
        if (!target) early.push([d, arg.trim()]);
      } else directives.push({ name: d.toLowerCase(), arg: arg.trim() });
      continue;
    }
    const line = raw.replace(/(^|[^\\])%.*$/, '$1');
    if (/^\s*$/.test(line)) continue;
    const f = /^([A-Za-z]):\s*(.*)$/.exec(line);
    if (f && !(inBody && f[1] === '|')) {
      const [, k, v] = f;
      if (k !== 'w') prevMusic = null;
      if (k === 'U') {
        const u = /^([H-Wh-w~.])\s*=?\s*(?:!([^!\s]+)!|\+([^+\s]+)\+|"([^"]*)")/.exec(v);
        if (u) signs[u[1]] = u[4] != null ? { words: u[4] } : /^(nil|none)$/.test(u[2] ?? u[3]) ? undefined : u[2] ?? u[3];
        continue;
      }
      if (k === 's' || k === 'm') {
        unread.add(k === 's' ? 's: lines (marks lined up under the notes) are not read; write each mark before its note' : 'm: macros are not read; write their notes out');
        continue;
      }
      if (k === 'V') {
        place(false);
        const vo = voiceField(v);
        if (inBody) [cur, byLine] = [vo, false];
        continue;
      }
      if (k === 'P' && inBody && cur) {
        place(false);
        heading = { label: v.trim(), fields: [] };
        continue;
      }
      // a w: line is sung by the music line just above it (ABC 2.1), a second one under it being another verse; one
      // with no music above it (after a V: line) by the voice's next music line. Before 0.15.0 every w: line waited
      // for the next music line, so words written under their notes were sung a line late
      if (k === 'w' && inBody && cur) {
        if (prevMusic && cur.body.includes(prevMusic)) (prevMusic.words ??= []).push(v);
        else cur.body.push({ lyrics: v });
        continue;
      }
      if (!inBody) {
        if (k === 'T' && H.T) continue; // the first title is the tune's
        H[k] = v.trim();
        if (k === 'K') {
          inBody = true;
          cur = voices.size ? [...voices.values()][0] : voiceOf('1');
        }
        continue;
      }
      // a field on a line of its own (K: M: L: Q:) applies from here: with the heading it stands under, to every voice
      // where they are written line by line, else to the voice being read
      if (cur) (heading ? (f) => heading.fields.push(f) : byLine ? forAll : (f) => cur.body.push(f))({ field: k, value: v.trim() });
      continue;
    }
    if (!inBody) continue;
    // [V:2] switches to that voice, at the start of a line (the usual way to write a score's voices) or within it, and
    // [P:B] starts a part; between them is the voice's music
    for (const piece of line.split(/(\[[VP]:[^\]]*\])/)) {
      const field = /^\[([VP]):\s*([^\]]*)\]$/.exec(piece);
      if (field) {
        place(false);
        prevMusic = null;
        if (field[1] === 'P') heading = { label: field[2].trim(), fields: [] };
        else {
          [cur, byLine] = [voiceField(field[2]), true];
          lastV = null;
        }
      } else if (piece.trim() && cur) {
        place(!byLine || /\[P:/.test(line));
        cur.body.push((prevMusic = { music: piece }));
      }
    }
  }
  if (!voices.size) throw new Error('no tune in the ABC text (a K: line ends the header)');
  // M: 6/8, C, C|, (3+2)/8 or 2+2+3/8; anything else, and free meter (none), is counted as 4/4
  const meter = (m) => {
    const x = /^\(?\s*(\d+(?:\s*\+\s*\d+)*)\s*\)?\s*\/\s*(\d+)/.exec(m), beats = x ? x[1].split('+').reduce((a, b) => a + +b, 0) : 0;
    if (/^C\|/.test(m)) return [2, 2];
    if (beats > 0 && [1, 2, 4, 8, 16, 32].includes(+x[2])) return [beats, +x[2]];
    if (!/^(C|none|free)?\s*$/i.test(m)) meterless.add(m);
    return [4, 4];
  }, meterless = new Set();
  const [mb, mu] = meter(H.M);
  const unit = H.L ? frac(H.L) : mb / mu < 0.75 ? 1 / 16 : 1 / 8;
  const parseQ = (q) => {
    const m = /(\d+\/\d+)\s*=\s*(\d+(?:\.\d+)?)/.exec(q ?? '') ?? /^\s*(\d+(?:\.\d+)?)\s*$/.exec(q ?? '');
    if (!m) return null;
    return m[2] ? { number: +m[2], referent: frac(m[1]) * 4 } : { number: +m[1], referent: unit * 4 };
  };

  if (!keyKnown(H.K)) warnings.push(`K:${H.K} is not a key this reader knows, so the tune is read ${keyFifths(H.K) ? `as in ${Math.abs(keyFifths(H.K))} ${keyFifths(H.K) > 0 ? 'sharps' : 'flats'}` : 'without sharps or flats'}; write K:C, K:F#m, K:Ddor or K:none`);
  // P:ABAC in the header plays the parts in that order (P:A2B, P:(AB)2C repeat them)
  if (H.P) {
    const named = partOrder(H.P), order = named.filter((l) => parted.includes(l)), none = [...new Set(named.filter((l) => !parted.includes(l)))], left = [...new Set(parted.filter((l) => !named.includes(l)))];
    if (none.length && parted.length) warnings.push(`the header's P:${H.P} names ${none.join(', ')}, which no P: line in the tune begins, so ${none.length > 1 ? 'they are' : 'it is'} left out`);
    if (left.length && order.length) warnings.push(`the header's P:${H.P} leaves out ${left.join(', ')}, so ${left.length > 1 ? 'they are' : 'it is'} not played`);
    for (const v of voices.values()) {
      const head = [], chunks = new Map();
      let label = null;
      for (const it of v.body) {
        if (it.part != null) {
          label = it.part;
          if (!chunks.has(label)) chunks.set(label, []);
          continue;
        }
        (label == null ? head : chunks.get(label)).push(it);
      }
      if (!chunks.size) {
        if (order.length && head.some((it) => it.music)) warnings.push(`${v.name ?? `voice ${v.id}`} has no P: lines, so it plays straight through while the header's P:${H.P} orders the other voices' parts; write its P: lines too`);
        continue;
      }
      v.body = [...head];
      order.forEach((l, at) => v.body.push({ part: l, at }, ...(chunks.get(l) ?? [])));
    }
    if (order.length) parted.splice(0, parted.length, ...order);
  }
  const parts = [];
  const harmony = [];
  const vlist = [...voices.values()].filter((v) => v.body.some((it) => it.music));
  if (!vlist.length) throw new Error('no music in the ABC text');
  if (!opt.book) for (const v of voices.values()) if (!vlist.includes(v)) warnings.push(`${v.name ?? `voice ${v.id}`} has no music`);
  for (const [d, arg] of early) {
    const set = {};
    setVoice(set, d, arg);
    if (vlist.length === 1) for (const k of Object.keys(set)) vlist[0][k] ??= set[k];
    else warnings.push(`%%${d} ${arg} stands before any voice, so it is no voice's and is ignored; write it under the V: line of the voice it is for`);
  }
  // the caller's instrument for a tune of one voice comes before anything the voice's name suggests
  const given = vlist.length === 1 && !!opt.instrument;
  const chosen = given ? { ...opt.presets } : voicePresets(vlist, opt.presets);
  // a percussion clef, channel 10, or a voice named for the drums or an orchestral percussion instrument, with no
  // program of its own; its notes are drum sounds, so the key signature does not touch them
  const isDrums = (v) => v.drums || (H.drums && vlist.length === 1) || (v.program == null && PERC_NAME.test(v.name ?? ''));
  // the band's drum kit, or the orchestra's percussion: the orchestra's when the score has an orchestral instrument and
  // no voice is named as a drum kit ("Drums", "Drum Kit"); a voice named for one instrument ("Cymbals") plays only it
  const kitVoice = vlist.some((v) => isDrums(v) && (!v.name || KIT_NAME.test(v.name)));
  const orchestral = !kitVoice && vlist.some((v) => !isDrums(v) && !(INST[chosen[v.id] ?? mapPart(v.name ?? '', null, v.program, 0, false)[0]]?.family in ROOMS));
  // Every voice plays the same bars, so they are settled across the voices before any is read for good: a first reading
  // takes each voice's bars as it writes them, and barPlan says how long each is and where each part starts
  const Q = parseQ(H.Q);
  const read = (v, more, chords = null) => readVoice(v, { signs, unit, meter: [mb, mu], key: isDrums(v) ? 'C' : H.K, Q, parseQ, meterOf: meter, voices: vlist.length, drums: isDrums(v), ...more }, chords);
  const first = vlist.map((v) => read(v)), plan = barPlan(first, parted), reads = [];
  const extraDrums = [];
  vlist.forEach((v, vi) => {
    const drums = isDrums(v);
    // a percussion voice plays General MIDI drum notes, each its own kit sound (one named for an instrument plays it)
    const one = drums && orchestral ? percByName(v.name) : null;
    const drumName = drums && !one ? (m) => DRUM_NAMES[orchestral ? GM_ORCH[m] : GM_DRUM[m]] : null;
    const res = read(v, { plan, lead: plan.leads[vi], drumName, warn: (w) => warnings.includes(w) || warnings.push(w) }, vi === 0 ? harmony : null);
    reads.push(res);
    const stacked = [];
    if (drums) {
      // a chord on a drum staff is several hits at once (kick and hi-hat). A drum line plays one hit at a time, so
      // the second hit of every chord goes to a second lane of the same voice, the third to a third
      const tokenOf = (m) => (orchestral ? one ?? GM_ORCH[m] ?? 'sd' : GM_DRUM[m] ?? 's');
      const hits = res.notes.flatMap((n) => [...n.pitches].sort((a, b) => a - b).map((m, k) => ({ ...n, pitches: [m], names: [String(m)], tie: n.ties ? n.ties[n.pitches.indexOf(m)] : n.tie, ties: undefined, unpitched: true, token: tokenOf(m), stack: k })));
      res.notes = hits.filter((h) => h.stack === 0);
      for (const h of hits) if (h.stack > 0) (stacked[h.stack] ??= []).push(h);
    }
    // a voice named only as a choir ("Choir", "Chorus", "Voices") sings the part its register is: its middle note
    if (!drums && !given && !chosen[v.id] && v.program == null && /\b(choir|chorus|chor|coro|voices|aahs?)\b/i.test(v.name ?? '') && res.notes.length) {
      const ps = res.notes.flatMap((n) => n.pitches).sort((a, b) => a - b), mid = ps[ps.length >> 1];
      chosen[v.id] = mid >= 67 ? 'soprano_choir' : mid >= 60 ? 'alto_choir' : mid >= 53 ? 'tenor_choir' : 'bass_choir';
    }
    parts.push({
      id: `P${vi + 1}`, name: (vlist.length > 1 ? v.name ?? opt.instrument : opt.instrument ?? v.name) ?? H.T ?? 'Melody', instName: null,
      instSound: drums ? 'drum.group' : null, program: v.program ?? H.program, preset: chosen[v.id] ?? null, transpose: v.transpose ?? soundsAt(H.K), gainDb: v.gainDb, pan: v.pan, double: v.double, duty: v.duty, duck: v.duck, delay: v.delay,
      measures: res.measures, notes: res.notes, dyns: res.dyns, words: res.words, wedges: res.wedges, metros: vi === 0 ? res.metros : res.metros.slice(Q ? 1 : 0), keys: res.keys, // the header's tempo once
      pedal: res.pedal, pauses: res.pauses,
    });
    for (let k = 1; k < stacked.length; k++) extraDrums.push({ ...parts[parts.length - 1], id: `P${vi + 1}.${k}`, notes: stacked[k], words: [], metros: [], pedal: [] });
  });
  // the drum staves' second and third hits, as lanes after every voice's own (so P1, P2... stay the voices in order)
  parts.push(...extraDrums);
  // the bars are the first voice's, with its repeats and endings, or the next one's where it writes none
  // where the music goes on from (D.C., Fine, the coda) may stand over any voice; a P: line in the header has said it all
  const measures = plan.bars.map((b, i) => ({ ...(reads.find((r) => r.written[i]) ?? reads[0]).measures[i], part: b.part, partStart: b.partStart, jump: H.P ? {} : Object.assign({}, ...reads.map((r) => r.measures[i]?.jump)) }));
  for (const p of parts) p.measures = measures;
  const score = { tpq: TPQ, parts, meta: { title: opt.title ?? H.T ?? 'Tune', composer: H.C ?? null }, harmony };
  // the chord symbols are written over the first voice: it is the melody the critic checks against them
  const r = buildSong(score, { rooms: true, octaves: false, tremoloTechnique: true, ...(harmony.length ? { melody: 'P1' } : {}), ...opt, title: opt.title ?? H.T ?? 'Tune', fileName: opt.fileName ?? 'tune.abc', key: opt.key ?? H.K }, opt.log);
  // drum voices play the General MIDI band kit (the noise channel in a chip song), unless they are the orchestra's
  if (!orchestral && parts.some((p) => p.instSound === 'drum.group')) useDrumKit(r);
  // %%accompany off in a tune: its chord symbols are only the critic's chords
  const accOff = directives.some((d) => d.name === 'accompany' && /^(off|no|none|false)$/i.test(d.arg));
  if (harmony.length && opt.accompany !== false && !accOff) accompany(r);
  // a part named Intro (or the parts %%intro names) plays once, before the rest loops: in a game, and in the ears.
  // A songbook does this for each of its tunes itself, from the same directive.
  if (!opt.book) {
    const introParts = new Set([...directives.filter((d) => d.name === 'intro').flatMap((d) => d.arg.split(/[\s,]+/)), ...Object.keys(r.report.partSections ?? {}).filter((l) => /^intro/i.test(l))]);
    const introSecs = new Set([...introParts].flatMap((l) => r.report.partSections?.[l] ?? []));
    const form = r.song.form;
    let ni = 0;
    while (ni < form.length - 1 && introSecs.has(form[ni])) ni++;
    if (ni > 0) {
      Object.assign(r.song, { intro: form.slice(0, ni), loop: form.slice(ni) });
      r.text = r.text.replace(/\n  form: /, `\n  intro: ${JSON.stringify(r.song.intro)},\n  loop: ${JSON.stringify(r.song.loop)},\n  form: `);
    }
  }
  // a voice named after nothing an instrument is called plays the piano: say so, and how to name it (the newest
  // games' stingers "Net", "Gloves" and "Silverware" played the piano, unnoticed)
  if (!opt.instrument) {
    vlist.forEach((v, vi) => {
      const p = r.report.parts[vi];
      if (v.name && p?.how === 'no match: piano' && p.notes) warnings.push(`the voice "${v.name}" matched no instrument, so it plays the piano; name it after its instrument (Trumpet, Strings, Electric Bass, Flute, Synth Lead...) or give it %%MIDI program N`);
      else if (!v.name && vlist.length > 1 && v.program == null && !v.drums && p?.preset === 'piano') warnings.push(`voice ${v.id} has no name, so it plays the piano; name its instrument where it is declared: V:${v.id} name="Trumpet"`);
    });
  }
  // what stands on %% lines: this importer's own, a page's layout (abcm2ps, abc2svg), and what nobody here reads
  const lost = [...new Set(directives.filter((d) => !OWN.has(d.name) && !LAYOUT.test(d.name)).map((d) => `%%${d.name}${d.name === 'midi' ? ` ${d.arg.split(/\s+/)[0]}` : ''}`))];
  if (lost.length) warnings.push(`${lost.join(', ')}: not read, so ignored; the %% lines read are ${[...OWN].filter((n) => n !== 'midi').map((n) => `%%${n}`).join(' ')}, %%gain %%pan %%double %%duty %%duck %%delay and %%MIDI program, channel, control 7 and 10, transpose`);
  r.report.voices = vlist.length;
  r.report.voiceIds = vlist.map((v) => v.id);
  warnings.push(...unread);
  for (const m of meterless) warnings.push(`M:${m} is no meter this reads, so the bars are counted as 4/4; write it as M:3/4, M:6/8 or M:(3+2)/8`);
  warnings.push(...(r.report.warnings ?? []).filter((w) => !warnings.includes(w)));
  r.report.warnings = warnings;
  r.report.directives = directives;
  r.report.chordSymbols = harmony.length;
  if (!opt.book && directives.some((d) => ['layer', 'intensity', 'tiers', 'ending'].includes(d.name))) {
    const named = (n) => directives.filter((d) => d.name === n).flatMap((d) => d.arg.split(/[\s,]+/)).filter(Boolean);
    strengths(r, named('tiers'), named('ending'), warnings);
    addLayers(r.song, r.report, (l) => l, warnings);
    if (!r.song.tiers) joining(r.song, named('intensity'), warnings);
    else if (named('intensity').length) warnings.push('%%tiers and %%intensity are two ways to the same end: the tiers are used');
    r.report.layers = r.song.layers;
    r.text = songText(r.song);
  }
  return r;
}
const OWN = new Set(['cue', 'stinger', 'intro', 'ending', 'layer', 'intensity', 'tiers', 'accompany', 'midi']);
const LAYOUT = /^(abc|ann|aligncomp|autoclef|bar|begin|end(text|svg|ps|ml)|bg|bot|break|cancel|capo|center|chord|cleftran|clip|combine|composer|contb|continueall|copyright|custos|dateformat|deco|dblrep|dynalign|dynamic|encoding|eps|eqbar|equal|exp|flat|font|footer|format|fullsvg|gchord|glyph|grace|graceslurs|gutter|hyphen|header|history|hor|hwf|image|indent|infoline|infospace|info|keep|key|land|left|line|linewarn|logo|lyrics|lyric|magnify|maps?|max|measure|ml|multi|music|newpage|notespacing|oneperpage|page|paper|parsk|part|percmap|pos|postscript|print|ps|repbra|repeat|right|sep|setbarnb|setdef|setfont|scale|score|shift|sig|slur|smallcaps|space|squarebreve|stafflines|staff|staves|stems?|straight|stretch|sub|svg|sync|sys|tablature|temperament|text|tie|time|title|top|trans|tstemdown|tune|tuplets|user|vocal|voice|vskip|voicecolor|volta|warn|wedge|word|writeout|writefields)/;

// %%tiers A B C: parts that are the same music, quietest first, each a strength of one loop; %%ending D: the part that is
// its own ending. Without tiers, all the other parts go round and the ending is kept for the end
function strengths(r, tiers, ending, warnings) {
  const bars = (label) => {
    const secs = r.report.partSections?.[label], at = secs ? r.song.form.indexOf(secs[0]) : -1, count = (names) => names.reduce((a, n) => a + r.song.sections[n].bars, 0);
    if (at < 0) return warnings.push(`no part ${label} to make a strength or an ending of (P:${label})`), null;
    const from = count(r.song.form.slice(0, at)) + 1;
    return [from, from + count(secs) - 1];
  };
  const T = tiers.map(bars), E = ending.length ? bars(ending[0]) : null;
  if (T.length > 1 && T.every(Boolean)) {
    try {
      r.song = tiersOf(r.song, { tiers: T, ending: E, steady: false, range: 1 });
      r.report.cues = Object.fromEntries(Object.entries(r.song.loops).map(([cue, { body }]) => [cue, { intro: [], body }]));
    } catch (e) {
      warnings.push(`%%tiers ${tiers.join(' ')}: ${e.message}`);
    }
  } else if (tiers.length === 1) warnings.push('%%tiers needs two parts or more, quietest first (%%tiers A B)');
  else if (E) {
    const secs = new Set(r.report.partSections[ending[0]]), loop = (r.song.loop ?? r.song.form).filter((n) => !secs.has(n));
    if (loop.length) Object.assign(r.song, { loop, stingers: { end: r.report.partSections[ending[0]] } });
  }
}
// %%intensity strings brass: the layers that join, in this order, as a game turns the intensity up
function joining(song, names, warnings) {
  const known = names.filter((n) => song.layers?.[n]), unknown = names.filter((n) => !song.layers?.[n]);
  if (unknown.length) warnings.push(`%%intensity ${unknown.join(' ')}: no such layer (name them with %%layer ${unknown[0]} Voice, Voice)`);
  if (known.length) song.intensity = known;
}

// Percussion voices: a drum kit by name, or an orchestral percussion instrument (its notes are General MIDI drum
// notes either way); and the orchestral sound General MIDI's drum notes stand for (a Chinese cymbal is the tam-tam)
const PERC_NAME = /\b(drums?|drum ?kit|drum ?set|batterie|schlagzeug|percussion|cymbals?|bass drum|snare|triangle(?! ?wave)|tam-?tam|gong|tambourine|wood ?blocks?|castanets|sleigh bells|cowbell|whip)\b/i;
// what a drum note plays, for warnings: the band kit's tokens and the orchestra's
const DRUM_NAMES = {
  k: 'kick', s: 'snare', rim: 'cross-stick', clap: 'clap', t1: 'high tom', t2: 'middle tom', t3: 'low tom', h: 'closed hi-hat',
  o: 'open hi-hat', c: 'crash', r: 'ride', bell: 'ride bell', tamb: 'tambourine', cb: 'cowbell', bd: 'bass drum', sd: 'snare drum',
  cym: 'cymbals', scym: 'suspended cymbal', tri: 'triangle', tam: 'tam-tam', wb: 'wood block', cast: 'castanets', sleigh: 'sleigh bells',
  cowbell: 'cowbell', whip: 'whip',
};
const KIT_NAME = /^\s*(drums?|drum ?kit|drum ?set|kit|batterie|schlagzeug)(\s+\d+)?\s*$/i;
const GM_ORCH = { ...GM_PERC, 52: 'tam' };
const percByName = (name) => {
  const n = ` ${(name ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, ' ').trim()} `;
  let best = null;
  for (const [tok, p] of Object.entries(PRESETS.percussion)) for (const a of p.aliases) if (n.includes(` ${a} `) && (!best || a.length > best[1])) best = [tok, a.length];
  return best?.[0] ?? null;
};

// A voice part as a choir names it, the whole name: Soprano, Alto, Tenor, Baritone, Bass (and "Sopranos", "Tenor I",
// "Alto 2", "Solo Alto", "Bass voices"); not "Alto Sax" or "Bass Clarinet"
const CHOIR_PART = /^\s*(?:solo\s+)?(soprano|alto|tenor|baritone|bass)(?:es|s)?(?:\s+(?:\d+|[ivx]+|voices?|choir|section))?\s*$/i;

/**
 * Presets the voice names settle better than one name alone can, by voice id. Two or more voices named as a choir's
 * parts are a choir, sung with or without words (alone, "Alto" is a viola and "Bass" nothing). A voice named only
 * "Bass" is the bass of the music around it: the bass guitar in a band, the synth bass among synths, the triangle in a
 * chip tune, and the string basses otherwise (a jazz trio's, an orchestra's). A %%MIDI program, or opt.presets,
 * decides first.
 */
function voicePresets(vlist, presets = {}) {
  const out = { ...presets };
  const sung = vlist.filter((v) => v.program == null && !v.drums && CHOIR_PART.test(v.name ?? ''));
  if (sung.length >= 2) {
    for (const v of sung) {
      if (out[v.id]) continue;
      const part = CHOIR_PART.exec(v.name)[1].toLowerCase().replace('baritone', 'bass');
      out[v.id] = /\bsolo\b/i.test(v.name) ? `${part}_voice` : `${part}_choir`;
    }
  }
  for (const v of vlist) {
    if (out[v.id] || v.program != null || v.drums || !/^\s*bass(?:\s+\d+)?\s*$/i.test(v.name ?? '')) continue;
    const fams = new Set(vlist.filter((o) => o !== v && !o.drums && o.name).map((o) => INST[out[o.id] ?? mapPart(o.name, null, o.program, 0, false)[0]]?.family));
    out[v.id] = fams.has('band') ? 'electric_bass' : fams.has('synth') ? 'synth_bass' : fams.has('chip') ? 'chip_triangle' : 'basses';
  }
  // a voice named with General MIDI's name for an instrument ("Acoustic Bass", "String Ensemble") or "Strings" or
  // "Brass", where no preset's own name matched: the preset its program plays
  for (const v of vlist) {
    if (out[v.id] || v.program != null || v.drums || !v.name || mapPart(v.name, null, null, 0, false)[2] !== 'no match: piano') continue;
    const g = gmPreset(v.name);
    if (g) out[v.id] = g;
  }
  return out;
}

// A drum voice can occupy several lanes. Resolve each requested voice independently so one
// correct name never hides a typo in the others, and never mix a lane into two stems.
function addLayers(song, report, lane, warnings) {
  for (const { name, arg } of report.directives) {
    if (name !== 'layer') continue;
    const m = /^(\S+)\s+(.+)$/.exec(arg);
    if (!m || Object.hasOwn(Object.prototype, m[1])) {
      warnings.push(`bad %%layer ${arg} (use %%layer drums Drums)`);
      continue;
    }
    const layer = m[1];
    for (const who of m[2].split(',').map((x) => x.trim().replace(/^"|"$/g, '')).filter(Boolean)) {
      const w = who.toLowerCase();
      const i = report.parts.findIndex((p, pi) => String(p.name).toLowerCase() === w || `p${pi + 1}` === w || report.voiceIds?.[pi]?.toLowerCase() === w);
      const lanes = i < 0 ? [who]
        : Object.entries(report.partLanes).filter(([id]) => id === `P${i + 1}` || id.startsWith(`P${i + 1}.`)).flatMap(([, ls]) => ls);
      const got = lanes.map(lane).filter((n) => n && Object.hasOwn(song.parts, n));
      if (!got.length) warnings.push(`layer ${layer}: ` + (i < 0 ? `no voice or lane named ${who}` : `${who} plays no notes in this tune`));
      for (const n of got) {
        const other = Object.keys(song.layers ?? {}).find((k) => song.layers[k].includes(n));
        if (other && other !== layer) warnings.push(`layer ${layer}: ${n} already plays in ${other}`);
        else if (!other) ((song.layers ??= {})[layer] ??= []).push(n);
      }
    }
  }
}

/**
 * A songbook: every tune in the ABC text becomes a cue of one song, so a game plays them with
 * `player.music(song, { cue: 'battle' })`. In each tune (its header or anywhere in it):
 *   %%cue battle            the cue's name (default: the title, as an identifier)
 *   %%stinger victory       a stinger instead of a cue: played once over the music (player.sting)
 *   %%intro A               the parts (P:) played once before the rest loops; a part named Intro is one already
 *   %%layer drums Drums     a layer (player.layer) of these voices (names or ids, comma separated) or lanes
 *   %%intensity drums       the layers that join in this order as player.intensity() rises
 * Lines before the first X: (a file header) apply to every tune. Voices with the same instrument and name share their
 * lane across cues. Options: as importABC's (for every tune), title. Returns { song, text, report } with
 * report.cues ({ name: { intro, body, bars, warnings } }), report.stingers, report.layers and report.warnings.
 */
export function importABCBook(abc, opt = {}) {
  const lines = linesOf(abc);
  const starts = lines.flatMap((l, i) => (/^X:/.test(l) ? [i] : []));
  if (!starts.length) starts.push(0);
  const fileHead = headOf(lines, starts[0]), named = lines.slice(0, starts[0]).find((l) => /^T:/.test(l))?.slice(2).trim();
  const song = { title: opt.title ?? (named || null), style: '', bpm: 120, meter: [4, 4], grid: 16, key: '', seed: 5, tail: 2, instruments: {}, parts: {}, buses: {}, sections: {}, loops: {}, form: [] };
  const report = { tunes: 0, cues: {}, stingers: {}, layers: {}, warnings: [], parts: [], bars: 0 };
  const rooms = [];
  const ident = (t) => (t ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  starts.forEach((st, k) => {
    const end = starts[k + 1] ?? lines.length;
    const tl = lines.slice(st, end);
    const text = [tl[0], ...fileHead, ...tl.slice(1)].join('\n');
    const r = importABC(text, { ...opt, title: undefined, index: undefined, book: true });
    report.tunes++;
    const dir = (n) => r.report.directives.filter((d) => d.name === n).map((d) => d.arg.trim());
    const sting = dir('stinger')[0];
    let cue = ident(sting ?? dir('cue')[0] ?? r.song.title) ?? `cue${k + 1}`;
    while (song.loops[cue] || song.stingers?.[cue]) cue += '_' + (k + 1);
    rooms.push(r.report.room);
    if (k === 0) Object.assign(song, { bpm: r.song.bpm, meter: r.song.meter, key: r.song.key, title: song.title ?? (starts.length > 1 ? 'Songbook' : r.song.title) });
    song.tail = Math.max(song.tail, r.song.tail);
    // instruments and lanes: shared when the same, renamed when a name is taken by something else
    const instMap = {}, laneMap = {};
    for (const [n, spec] of Object.entries(r.song.instruments)) {
      let m = n, j = 1;
      while (song.instruments[m] && !same(song.instruments[m], spec)) m = `${n}${++j}`;
      song.instruments[m] = spec;
      instMap[n] = m;
    }
    // A book shares its room, but each tune's echoes still follow that tune's tempo.
    const sends = {};
    for (const [n, bus] of Object.entries(r.song.buses)) {
      if (bus.type !== 'delay') continue;
      if (r.song.bpm === song.bpm) song.buses[n] = bus;
      else {
        const [a, b] = bus.time.split('/').map(Number);
        sends[n] = n + '_' + r.song.bpm;
        song.buses[sends[n]] = { ...bus, time: (240 / r.song.bpm) * a / b };
      }
    }
    // Resolve kick lanes before the parts that duck under them. Lanes with the same name
    // in different cues may have different kit, level or pan settings.
    const ducks = ([, pt]) => pt.fx?.some((f) => f[0] === 'duck') ? 1 : 0;
    for (const [n, part] of Object.entries(r.song.parts).sort((a, b) => ducks(a) - ducks(b))) {
      const pt = { ...part, inst: instMap[part.inst] };
      if (Object.keys(sends).length) pt.sends = Object.fromEntries(Object.entries(pt.sends ?? {}).map(([b, v]) => [sends[b] ?? b, v]));
      if (pt.fx?.length) pt.fx = pt.fx.map((f) => f[0] === 'duck'
        ? ['duck', { ...f[1], source: f[1].source.map((id) => laneMap[id]) }] : f);
      // a lane is shared whatever its role: the melody in one tune may be an inner voice in the next, and the critic
      // checks it as the melody wherever a tune has chords
      const unroled = ({ role, name, ...rest }) => rest;
      if (pt.divides) pt.divides = laneMap[pt.divides] ?? pt.divides;
      let m = n, j = 1;
      while (song.parts[m] && !same(unroled(song.parts[m]), unroled(pt))) m = `${n}${++j}`;
      if (song.parts[m]?.role && !pt.role) pt.role = song.parts[m].role;
      song.parts[m] = pt;
      laneMap[n] = m;
    }
    const secName = (n) => `${cue}_${n}`;
    for (const [n, sec] of Object.entries(r.song.sections)) {
      const lanes = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([l, v]) => [laneMap[l], v]));
      song.sections[secName(n)] = { ...sec, parts: lanes(sec.parts), dyn: lanes(sec.dyn) };
    }
    const form = r.song.form.map(secName);
    // the intro: the form's opening run of sections from the intro parts (P:Intro, or those %%intro names)
    const introParts = new Set([...dir('intro').flatMap((a) => a.split(/[\s,]+/)), ...Object.keys(r.report.partSections ?? {}).filter((l) => /^intro/i.test(l))]);
    const introSecs = new Set([...introParts].flatMap((l) => r.report.partSections?.[l] ?? []).map(secName));
    let ni = 0;
    while (ni < form.length - 1 && introSecs.has(form[ni])) ni++;
    const bars = form.reduce((a, n) => a + song.sections[n].bars, 0);
    report.bars += bars;
    addLayers(song, r.report, (l) => laneMap[l], r.report.warnings);
    const warns = r.report.warnings.map((w) => `${cue}: ${w}`);
    report.warnings.push(...warns);
    report.parts.push(...r.report.parts.map((p) => ({ ...p, cue })));
    if (sting) {
      (song.stingers ??= {})[cue] = form;
      report.stingers[cue] = { sections: form, bars, warnings: warns };
    } else {
      song.loops[cue] = { intro: form.slice(0, ni), body: form.slice(ni) };
      report.cues[cue] = { intro: form.slice(0, ni), body: form.slice(ni), bars, warnings: warns };
    }
    song.form.push(...form);
  });
  // the room: the concert hall if any tune is orchestral, else the band's, the synths' or the chip's
  const room = rooms.includes('hall') ? 'hall' : rooms.every((x) => x === 'chip') ? 'chip' : rooms.includes('band') ? 'band' : 'synth';
  const R = room === 'hall' ? { style: 'Orchestra', hall: PRESETS.hall, master: PRESETS.master, stage: PRESETS.stage } : ROOMS[room];
  song.style = `${R.style}: ${starts.length > 1 ? `a songbook of ${Object.keys(song.loops).length} cues` : 'an ABC tune'}`;
  song.buses = { hall: R.hall, ...song.buses };
  song.master = R.master;
  if (R.stage) song.stage = R.stage;
  if (!song.stingers) delete song.stingers;
  const asked = lines.flatMap((l) => /^%%\s*(intensity|tiers|ending)\s+(.*)$/.exec(l)?.slice(1) ?? []);
  joining(song, asked.filter((_, i) => i % 2 && asked[i - 1] === 'intensity').flatMap((x) => x.trim().split(/[\s,]+/)), report.warnings);
  if (asked.some((x, i) => i % 2 === 0 && x !== 'intensity')) report.warnings.push('%%tiers and %%ending are read in a text of one tune with no %%cue; here, write the ending as a tune of its own with %%stinger end');
  report.room = room;
  report.layers = song.layers ?? {};
  const head = `// ${song.title}: imported from ABC by engine/abc.mjs importABCBook: ${report.tunes} tunes, ${report.bars} bars.\n`;
  return { song, text: songText(song, head), report };
}

/**
 * P:ABAC, P:A2B, P:(AB)2C, P:Intro A2 B: the order to play parts in, as part labels. A label is a capital letter and
 * the small letters after it (A, B, Intro, Verse), a number after a label or a bracket repeats it.
 */
export function partOrder(p) {
  const s = p.replace(/[\s.,]+/g, '');
  const read = (i) => {
    const seq = [];
    while (i < s.length && s[i] !== ')') {
      let unit;
      if (s[i] === '(') {
        const r = read(i + 1);
        unit = r.seq;
        i = r.i + 1;
      } else if (/[A-Za-z]/.test(s[i])) {
        const m = /^[A-Za-z][a-z_]*/.exec(s.slice(i));
        unit = [m[0]];
        i += m[0].length;
      } else {
        i++;
        continue;
      }
      const m = /^\d+/.exec(s.slice(i));
      const n = m ? +m[0] : 1;
      if (m) i += m[0].length;
      for (let k = 0; k < n; k++) seq.push(...unit);
    }
    return { seq, i };
  };
  return read(0).seq;
}

/**
 * The bars a tune's voices share, from a first reading of each ({ raw: its bars as written, marks: where its parts
 * start }) and the parts in order. Returns { bars: [{ len (ticks), meter, short, part, partStart }], starts (the bar
 * each part starts at), leads (the rest a voice needs before its pickup, where the others' first bar is longer) }.
 *
 * A part starts where the longest voice before it ends, so a voice with a bar missing, or none of its own there, is
 * with the others again at the next part. A bar shorter than its meter is meant to be when every voice with notes in it
 * says so and it is the tune's pickup, or makes a whole bar with a pickup: the last bar of a strain with the first (they
 * meet at the repeat), or two bars on either side of a repeat or double bar. Any other is filled out with rest.
 */
function barPlan(voices, parts) {
  const starts = [], end = (from, v, k) => from + (v.marks[k + 1]?.from ?? v.raw.length) - v.marks[k].from;
  const at = (mark) => (mark.at < 0 ? 0 : starts[mark.at]);
  parts.forEach((_, p) => {
    starts.push(0);
    for (const v of voices) v.marks.forEach((m, k) => { if (v.marks[k + 1]?.at === p) starts[p] = Math.max(starts[p], end(at(m), v, k)); });
  });
  const here = [];
  for (const v of voices) v.marks.forEach((m, k) => {
    const from = at(m);
    for (let j = from; j < end(from, v, k); j++) (here[j] ??= []).push(v.raw[m.from + j - from]);
  });
  const bars = here.map((all, i) => {
    const heard = all.filter((b) => b.sounds), by = heard.length ? heard : all, { want, meter } = all[0];
    const partStart = starts.includes(i);
    return {
      len: want, meter, want, short: false, partStart, part: null, cut: by[0].len < want && by.every((b) => b.len === by[0].len) ? by[0].len : 0,
      open: by.some((b) => b.open), closes: i === here.length - 1 || starts.includes(i + 1) || all.some((b) => b.closes), ending: all.some((b) => b.ending),
    };
  });
  // a part's name over its bars: the first one named, where two voices' own parts overlap
  for (const v of voices) v.marks.forEach((m, k) => {
    if (m.at >= 0) for (let j = at(m); j < end(at(m), v, k); j++) bars[j].part ??= parts[m.at];
  });
  bars.forEach((b, i) => (b.opens = i === 0 || b.partStart || (bars[i - 1].closes && !b.ending)));
  let pickup = 0; // of the strain being read
  bars.forEach((b, i) => {
    if (b.opens) pickup = b.cut;
    if (!b.cut) return;
    const whole = (x) => x > 0 && x + b.cut === b.want;
    const meets = [];
    if (b.closes) meets.push(b.opens ? 0 : pickup, bars[0].cut, bars[i + 1]?.opens ? bars[i + 1].cut : 0);
    if (b.opens && i > 0) {
      meets.push(bars[i - 1].closes ? bars[i - 1].cut : 0);
      for (let j = i + 1; j < bars.length && !bars[j].opens; j++) if (bars[j].closes) meets.push(bars[j].cut);
    }
    if (i === 0 || b.open || meets.some(whole)) Object.assign(b, { short: true, len: b.cut });
  });
  // a pickup of up to half a bar that another voice does not have comes at the end of the bar, before the next one; a
  // longer first bar is a miscounted one, filled out after its notes as any other
  const leads = voices.map(({ raw: [b], marks }) => (b?.sounds && at(marks.findLast((m) => m.from === 0)) === 0 && 2 * b.len <= bars[0].len && !bars[0].short ? bars[0].len - b.len : 0));
  return { bars, starts, leads };
}

// One voice's music: measures (bar lines, repeats, endings), notes, dynamics, hairpins, words, tempo marks. Without a
// plan (ctx.plan), only the bars as this voice writes them, for barPlan.
// The decorations this reader plays, and those it accepts without a sound of their own (bowings, fingerings,
// navigation marks, tenuto: a note is held its full length anyway); any other is ignored with a warning
const SIGNS = { '.': 'staccato', '~': 'roll', H: 'fermata', L: 'accent', M: 'mordent', O: 'coda', P: 'pralltriller', S: 'segno', T: 'trill', u: 'upbow', v: 'downbow' };
const ORNAMENT = { trill: 'Trill', 'trill(': 'Trill', tr: 'Trill', mordent: 'Mordent', lowermordent: 'Mordent', pralltriller: 'InvertedMordent', uppermordent: 'InvertedMordent', turn: 'Turn', turnx: 'Turn', invertedturn: 'InvertedTurn', invertedturnx: 'InvertedTurn' };
// an ornament with the accidental of its other note: !trill^!, !trill=!, !turn_! (or as they look: !trill#!, !trillb!)
const SIGNED = /^(trill|tr|mordent|lowermordent|pralltriller|uppermordent|turn|turnx|invertedturn|invertedturnx)(\^\^?|__?|=|#|b)$/;
const LEVEL_DECO = /^(p{1,4}|mp|mf|f{1,4}|s?fp|s?ff?z|sf|rfz?|sfpp)$/;
// where the music goes on from: what stands at the end of its bar (or on the bar line), and the signs it goes back or on to
const GOES = { fine: { fine: true }, 'd.c.': { dacapo: true }, dacapo: { dacapo: true }, 'd.s.': { dalsegno: '' }, dalsegno: { dalsegno: '' }, dacoda: { tocoda: '' } };
const COMES = { segno: { segno: '' }, coda: { coda: '' } };
const KNOWN_DECO = new RegExp('^(' + [
  'ped', 'ped-down', 'pedal', 'ped-?up', 'ped-?end', 'ped-?off',
  'staccato', 'accent', '>', 'emphasis', 'fermata', 'invertedfermata', 'trill\\)', 'roll', '/{1,3}', 'trem', 'tremolo',
  'marcato', '\\^', 'staccatissimo', 'wedge', 'arpeggio', 'breath', 'caesura', 'tenuto', 'upbow', 'downbow', 'open', 'thumb',
  'snap', '[0-5]', '\\+', 'plus', 'shortphrase', 'mediumphrase', 'longphrase', 'harmonic', 'ghost', 'courtesy', 'editorial',
].join('|') + ')$');
const knownDeco = (d) => KNOWN_DECO.test(d) || LEVEL_DECO.test(d) || SIGNED.test(d) || Object.hasOwn(ORNAMENT, d) || Object.hasOwn(GOES, d) || Object.hasOwn(COMES, d);
const DECO_HINT = {
  rit: 'a ritardando is words above the staff: "^rit." (or "^poco rit."), and "^a tempo" ends it',
  'rit.': 'a ritardando is words above the staff: "^rit." (or "^poco rit."), and "^a tempo" ends it',
  ritardando: 'a ritardando is words above the staff: "^rit." (or "^poco rit."), and "^a tempo" ends it',
  rall: 'a rallentando is words above the staff: "^rall.", and "^a tempo" ends it',
  accel: 'an accelerando is words above the staff: "^accel.", and "^a tempo" ends it; an inline [Q:1/4=132] sets a new tempo',
  cresc: 'a crescendo is a hairpin: !<(! ... !<)!, ending on a dynamic',
  crescendo: 'a crescendo is a hairpin: !<(! ... !<)!, ending on a dynamic',
  dim: 'a diminuendo is a hairpin: !>(! ... !>)!, ending on a dynamic',
  decresc: 'a diminuendo is a hairpin: !>(! ... !>)!, ending on a dynamic',
  diminuendo: 'a diminuendo is a hairpin: !>(! ... !>)!, ending on a dynamic',
  legato: 'a slur is round brackets: (c d e)',
  pizz: 'a technique is words above the staff: "^pizz."',
  'pizz.': 'a technique is words above the staff: "^pizz."',
  arco: 'a technique is words above the staff: "^arco"',
  glissando: 'a glissando is a line from one note to the next: !-(! before the first and !-)! before the second (or !~(! and !~)!)',
  slide: 'a slide into a note has no sound here; a glissando is a line from one note to the next: !-(! before the first and !-)! before the second (or !~(! and !~)!)',
};
// a mark's name this reader plays, accepts or has a hint for: what a mark left open (!mf C2) was meant to be
const isDeco = (d) => knownDeco(d) || /^(crescendo|diminuendo|<|>)[()]$/.test(d) || /^[-~][()]$/.test(d) || Object.hasOwn(DECO_HINT, d);

function readVoice(v, ctx, harmony) {
  let unit = ctx.unit, [mb, mu] = ctx.meter;
  let keyAcc = keyAccidentals(ctx.key);
  const keys = [{ off: 0, fifths: keyFifths(ctx.key) }]; // for trills: their upper note is the key's
  const metros = ctx.Q ? [{ off: 0, number: ctx.Q.number, referent: ctx.Q.referent }] : [];
  const notes = [], dyns = [], words = [], wedges = [], pedal = [], pauses = [];
  const measures = [], plan = ctx.plan;
  const raw = [], marks = [{ at: -1, from: 0 }]; // the first reading: this voice's bars, and the bars its parts start at
  const written = []; // which of its measures this voice wrote, and which were added to keep it with the others
  let t = ctx.lead ?? 0, barStart = 0, barAcc = {}, sounds = false; // sounds: the bar being read has a note in it
  let mFlags = { forward: false, endings: [], jump: {} };
  // repeats: how often the open one is played by the sign at its start (|:: three times), or null with none open; the bar
  // after the last double bar line, where a section with no sign at its start begins; and the endings of this section
  let opened = null, doubled = 0, volta = null;
  let part = null, partStart = 0; // the part (P:A) being read and the bar it starts on
  const warn = ctx.warn ?? (() => {});
  const vname = v.name ?? (ctx.voices > 1 ? `voice ${v.id}` : null);
  let seq = 0;
  let tuplet = null; // { left, factor }
  let broken = null; // the length factor the next note takes from a > or <
  let pendGrace = [];
  let pendDeco = [];
  let slurDepth = 0, slurOpen = [];
  const tieOpen = new Map();
  let lastNote = null, before = null; // the last note, and the last note or rest, { dur, el }, for a '>' after it
  let sliding = 1; // how many notes slide from the last chord that a glissando leaves
  // the words being sung (ABC 2.1's alignment): a syllable a note, - between syllables, _ holding the last syllable
  // over the next note, * leaving a note without one, ~ keeping words on one note, | going on to the next bar; a tied
  // note takes no syllable of its own, nor does a rest or a grace note
  let lyr = [], lyrBar = 0, lyrWhere = '';
  const setWords = (text, where) => {
    const out = [];
    let cur = '';
    const flush = () => {
      if (cur) out.push({ t: 'syl', text: cur.replace(/~/g, ' ') });
      cur = '';
    };
    for (let k = 0; k < text.length; k++) {
      const c = text[k];
      if (c === '\\' && text[k + 1] === '-') {
        cur += '-';
        k++;
      } else if (c === ' ' || c === '\t' || c === '-') flush();
      else if (c === '_' || c === '*' || c === '|') {
        flush();
        out.push({ t: c === '|' ? 'bar' : 'hold' });
      } else cur += c;
    }
    flush();
    [unsung, worded] = [0, out.some((w) => w.t === 'syl')];
    lyr = out;
    lyrBar = measures.length;
    lyrWhere = where;
  };
  const takeWord = () => {
    while (lyr.length && lyr[0].t === 'bar') {
      if (measures.length <= lyrBar) return null; // notes left in the bar before the |: no syllable
      lyr.shift();
      lyrBar++;
    }
    const w = lyr.shift();
    unsung += !w;
    if (w) lyrBar = measures.length; // the next | goes on from the bar this syllable is in, wherever the line began
    return w?.t === 'syl' ? w.text : null;
  };
  let unsung = 0, worded = false; // notes of this line after its last syllable
  const wordsLeft = () => {
    if (worded && unsung) warn(`${lyrWhere}: the words run out ${unsung} note${unsung === 1 ? '' : 's'} before their line does; a syllable is missing, or write _ to hold the last one and * for a note without one`);
    const left = lyr.filter((w) => w.t === 'syl');
    if (left.length) warn(`${lyrWhere}: ${left.length} syllable${left.length === 1 ? '' : 's'} of its words had no note to be sung on, from "${left[0].text}"; a syllable takes a note (_ holds one over the next note, * leaves a note without one)`);
    lyr = [];
  };
  const openWedges = [];
  const fullBar = () => Math.round((mb * 4 * TPQ) / mu);
  const barLen = () => plan?.bars[measures.length]?.len ?? fullBar();
  const beats = (x, unitOf = mu) => +((x / TPQ) * (unitOf / 4)).toFixed(3);
  // A bar that is not as long as the plan has it is padded with rest or cut at the bar line, with a warning: a miscounted
  // bar costs a beat, not every bar after it. A voice that only rests in a short bar rests for as long as the bar is.
  let reach = 0; // how far a bar's other lines have come (& starts the bar again for a second line in it)
  const closeBar = (kind, own = true) => {
    t = Math.max(t, reach);
    reach = 0;
    if (t > barStart || kind) {
      let len = t - barStart;
      if (!plan) {
        if (len > 0) raw.push({ len, want: fullBar(), meter: [mb, mu], sounds, open: !kind, closes: false, ending: mFlags.endings.length > 0 });
      } else if (len > 0 && len !== barLen()) {
        const want = barLen(), bar = plan.bars[measures.length];
        if (sounds || !bar?.short) {
          const [n, d] = bar?.meter ?? [mb, mu];
          warn(`${place()}: ${beats(len, d)} beats in a ${n}/${d} bar; ${len < want ? 'filled out with rest' : 'cut at the bar line'}`);
        }
        if (len > want) {
          const end = barStart + want;
          for (let k = notes.length - 1; k >= 0 && notes[k].off + notes[k].dur > end; k--) {
            if (notes[k].off >= end) notes.splice(k, 1);
            else notes[k].dur = end - notes[k].off;
          }
          for (const [mi, n] of [...tieOpen]) if (n.off >= end) tieOpen.delete(mi);
          if (lastNote && lastNote.off >= end) lastNote = notes[notes.length - 1] ?? null;
        }
        t = barStart + want;
        len = want;
      }
      if (len > 0) {
        measures.push({ number: measures.length + 1, suffix: '', offset: barStart, length: len, meter: plan?.bars[measures.length]?.meter ?? [mb, mu], forward: mFlags.forward, backward: false, times: null, endings: mFlags.endings, jump: mFlags.jump });
        written.push(own);
        mFlags = { forward: false, endings: [], jump: {} };
      }
      barStart = t;
      barAcc = {};
      sounds = false;
    }
  };
  // bars this voice has not written, to the bar the others are at: rests, and a warning if it had begun the part
  const catchUp = (to) => {
    const own = measures.length - partStart, short = to - measures.length;
    if (own > 0 && short > 0) warn(`${vname ?? 'the tune'}${part != null ? `, part ${part}` : ''}: ${own} bar${own === 1 ? '' : 's'} where another voice has ${own + short}, so it rests for the last ${short === 1 ? 'one' : short}; write a bar of rest as Z`);
    while (measures.length < to) {
      t = barStart + barLen();
      closeBar(true, false);
    }
  };
  const lastMeasure = () => measures[measures.length - 1];
  // where a warning points: the part and bar being read, as a miscounted bar's warning names them
  const place = () => `${vname ? vname + ', ' : ''}${part != null ? `part ${part}, bar ${measures.length - partStart + 1}` : `bar ${measures.length + 1}`}`;
  const closing = []; // hairpins whose closing mark waits for the note it is written before
  // the marks written before the note, rest or whole-bar rest that starts here: dynamics, the pedal, hairpins and pauses
  // take effect now, and the note reads the rest of them
  const readMarks = () => {
    const decos = pendDeco.map((d) => (typeof d === 'string' ? d.toLowerCase() : d));
    pendDeco = [];
    for (const d of decos) {
      if (LEVEL_DECO.test(d)) dyns.push({ off: t, value: d });
      else if (Object.hasOwn(GOES, d)) Object.assign(mFlags.jump, GOES[d]);
      else if (Object.hasOwn(COMES, d)) Object.assign(mFlags.jump, COMES[d]);
      // the sustain pedal, as abcm2ps writes it: !ped! presses (again: a change), !ped-up! lifts
      else if (/^(ped|ped-down|pedal)$/.test(d)) pedal.push({ off: t, type: 'P' });
      else if (/^(ped-?up|ped-?end|ped-?off)$/.test(d)) pedal.push({ off: t, type: 'U' });
      else if (/^(crescendo|<)\($/.test(d) || d === 'crescendo(') openWedges.push({ cls: 'Crescendo', from: null, where: place() });
      else if (/^(diminuendo|>)\($/.test(d)) openWedges.push({ cls: 'Diminuendo', from: null, where: place() });
      else if (/^(crescendo|diminuendo|<|>)\)$/.test(d)) {
        // a hairpin ends on the note its closing mark is written before, as every ABC mark belongs to the note after it
        const w = openWedges.pop();
        if (w) closing.push(w);
      } else if (/^[-~][()]$/.test(d)) continue; // a glissando's line, read with the note below
      else if (!knownDeco(d)) warn(`${place()}: !${d}! is not read, so it is ignored${DECO_HINT[d] ? `; ${DECO_HINT[d]}` : ''}`);
    }
    return decos;
  };
  // the marks before a bar line: where the music goes on from is said of the bar that ends, a sign to come back to of the
  // one that begins; a breath comes after the last note, and so does the pause a fermata over the bar line asks for
  let coming = {};
  const marksAtBar = () => {
    pendDeco = pendDeco.filter((x) => {
      const d = x.toLowerCase();
      if (Object.hasOwn(GOES, d)) Object.assign(mFlags.jump, GOES[d]);
      else if (Object.hasOwn(COMES, d)) Object.assign(coming, COMES[d]);
      else if (lastNote && /^(breath|caesura|(inverted)?fermata)$/.test(d)) lastNote.arts.push(d === 'breath' ? 'BreathMark' : 'Caesura');
      else return true;
      return false;
    });
  };
  const comes = () => {
    Object.assign(mFlags.jump, coming);
    coming = {};
  };
  // an ending is over where its section is: at a double bar or a repeat sign, and a part's end (a first ending, though,
  // only at its repeat sign). Where nothing says so before the next section's endings, it was as long as the first
  const endOver = (section) => {
    if (!openEnding(measures)) return;
    if (section && volta?.first && volta.at > volta.first.at) {
      const last = volta.at + volta.first.bars - 1;
      if (last < measures.length - 1) measures[last].endings.push({ numbers: [], type: 'stop' });
    }
    if (openEnding(measures)) closeEnding(measures);
    if (section) volta = null;
  };
  const startEnding = (text) => {
    const numbers = text.replace('[', '').split(',').flatMap((x) => {
      const [a, b = a] = x.split('-').map(Number);
      return a > 0 && b >= a && b < 100 ? Array.from({ length: b - a + 1 }, (_, k) => a + k) : [];
    });
    const again = volta && numbers.some((n) => volta.numbers.includes(n));
    endOver(again);
    if (volta?.first && volta.first.bars == null) volta.first.bars = measures.length - volta.first.at;
    volta = { numbers: [...(again ? [] : volta?.numbers ?? []), ...numbers], first: again ? undefined : volta?.first, at: measures.length };
    volta.first ??= { at: measures.length, bars: null };
    mFlags.endings.push({ numbers, type: 'start' });
  };
  const closeWedges = (end) => {
    for (const w of closing.splice(0)) {
      if (w.from != null && end.off > w.from) wedges.push({ cls: w.cls, from: w.from, to: end.off });
      else warn(`${w.where}: a hairpin over one note is not heard; open it before one note and close it before a later one`);
    }
  };
  const restHere = () => {
    closeWedges({ off: t });
    for (const w of openWedges) w.from ??= t;
  };
  if (t > 0) warn(`${place()}: the voices' first bars differ, so ${beats(barLen() - t)} beat${beats(barLen() - t) === 1 ? '' : 's'} here start${beats(barLen() - t) === 1 ? 's' : ''} after a rest; write the same pickup in every voice, with rests in one that is silent`);
  for (const it of v.body) {
    if (it.part != null) {
      closeBar(false);
      endOver(true);
      [opened, doubled] = [null, measures.length];
      if (plan) catchUp(plan.starts[it.at]);
      else marks.push({ at: it.at, from: raw.length });
      part = it.part;
      partStart = measures.length;
      continue;
    }
    if (it.field) {
      if (it.field === 'K') {
        if (!ctx.drums) keyAcc = keyAccidentals(it.value);
        keys.push({ off: t, fifths: keyFifths(it.value) });
      } else if (it.field === 'L') unit = frac(it.value);
      else if (it.field === 'M') [mb, mu] = ctx.meterOf(it.value);
      else if (it.field === 'Q') {
        const q = ctx.parseQ(it.value);
        if (q) metros.push({ off: t, ...q });
      }
      continue;
    }
    if (it.lyrics != null) {
      wordsLeft();
      setWords(it.lyrics, `${vname ?? 'the tune'}, bar ${measures.length + 1}`);
      continue;
    }
    if (it.words) {
      wordsLeft();
      setWords(it.words[0], `${vname ?? 'the tune'}, bar ${measures.length + 1}`);
      if (it.words.length > 1) warn(`${vname ?? 'the tune'}, bar ${measures.length + 1}: only the first verse of words under a line is sung (${it.words.length} w: lines)`);
    }
    const s = it.music.replace(/\\\s*$/, '');
    let i = 0, lineEnd = -1; // lineEnd: where the last bar line ends, so || is seen as one
    while (i < s.length) {
      const rest = s.slice(i);
      let m;
      if ((m = /^\s+/.exec(rest))) { i += m[0].length; continue; }
      // inline fields [K:D] [M:3/4] [L:1/16] [Q:120] [V:2]
      if ((m = /^\[([KMLQV]):([^\]]*)\]/.exec(rest))) {
        const [, k, val] = m;
        if (k === 'K') {
          keyAcc = keyAccidentals(val);
          keys.push({ off: t, fifths: keyFifths(val) });
        } else if (k === 'L') unit = frac(val);
        else if (k === 'M') [mb, mu] = ctx.meterOf(val);
        else if (k === 'Q') {
          const q = ctx.parseQ(val);
          if (q) metros.push({ off: t, ...q });
        }
        i += m[0].length;
        continue;
      }
      if (s[i] === '&') {
        reach = Math.max(reach, t);
        t = barStart;
        i++;
        continue;
      }
      // any other ([I:...], [N:...], [r:a remark]) has nothing to play, and is not a chord of the letters in it
      if ((m = /^\[[A-Za-z]:[^\]]*\]/.exec(rest))) { i += m[0].length; continue; }
      // bar lines, repeats and endings
      if ((m = /^(:*\|\]|\[\|:*|:*\|:*|::|:+)(\[?[0-9][0-9,\-]*)?/.exec(rest)) && /[|:]/.test(m[1])) {
        const bar = m[1], end = m[2], colons = (re) => re.exec(bar)[0].length, both = /^:+$/.test(bar);
        const backward = bar.startsWith(':'), forward = bar.endsWith(':'), double = lineEnd === i || /[:[\]]/.test(bar);
        marksAtBar();
        closeBar(true);
        comes();
        if (!plan && raw.length && double) raw[raw.length - 1].closes = true;
        lineEnd = i + bar.length;
        if (double && !backward && !volta?.numbers.every((n) => n === 1)) endOver(true);
        if (backward && lastMeasure()) {
          // :| twice, ::| three times; with no |: before it, from the last double bar line or the repeat before this one
          const times = Math.max(opened ?? 0, 1 + (both ? Math.max(1, Math.floor(bar.length / 2)) : colons(/^:+/)));
          Object.assign(lastMeasure(), { backward: true, ...(times > 2 ? { times } : {}) });
          const from = measures[volta ? Math.min(doubled, volta.first.at) : doubled];
          if (opened == null && from && doubled > 0 && !(volta && doubled > volta.first.at)) from.forward = true;
          if (openEnding(measures)) closeEnding(measures);
          opened = null;
          if (!volta) doubled = measures.length;
        }
        if (double && !volta) doubled = measures.length;
        if (forward) {
          mFlags.forward = true;
          opened = 1 + (both ? Math.max(1, Math.ceil(bar.length / 2)) : colons(/:+$/));
          volta = null;
        }
        if (end) startEnding(end);
        i += m[0].length;
        continue;
      }
      if ((m = /^\[([0-9][0-9,\-]*)/.exec(rest))) {
        startEnding(m[1]);
        i += m[0].length;
        continue;
      }
      // chord symbols and annotations in quotes
      if ((m = /^"([^"]*)"/.exec(rest))) {
        const q = m[1], sym = q.replace('min', 'm').replace(/^([A-G][#b]?)M(?=\/|$)/, '$1'); // Cmin is Cm, CM is C
        if (/^[\^_<>@]/.test(q)) {
          words.push({ off: t, content: q.slice(1) });
          Object.assign(mFlags.jump, jumpWords(q.slice(1)));
        }
        else if (harmony && parseChord(sym)) harmony.push({ off: t, sym });
        else if (harmony && NO_CHORD.test(q)) harmony.push({ off: t, sym: '.' }); // "N.C."
        // a chord symbol the critic cannot read, or one over another voice, would be dropped without a word
        else if (/^[A-G]/.test(q) && harmony) warn(`${place()}: the chord symbol "${q}" is not one this reader knows, so it is ignored; it reads C, Cm, C7, Cmaj7, Cm7, Cdim, Cdim7, Cm7b5, Caug, Csus2, Csus4, C6, Cm6, C9, Cm9, Cadd9, C5, and a bass note after a slash`);
        else if (/^[A-G]/.test(q) && !ctx.drums) warn(`${place()}: the chord symbol "${q}" is over a voice other than the first, so it is ignored; write chord symbols over the first voice`);
        i += m[0].length;
        continue;
      }
      // decorations: !name! +name+ and the one-letter ones. A name has no spaces, so a mark left open (!mf C2 D2 !p!)
      // cannot run on to the next mark's ! and take the notes between them for its name
      if ((m = /^(?:!([^!\s]*)!|\+([^+\s]*)\+)/.exec(rest))) {
        pendDeco.push(m[1] ?? m[2]);
        i += m[0].length;
        continue;
      }
      // a mark left open: read letter by letter, its name would play as notes (the f of !mf an F). A name this reader
      // knows, ending at a space or a bar line, is read as the mark it was meant to be; any other is read as before,
      // and the warning says why its bar went wrong
      if ((m = /^([!+])([^\s|!+]+)/.exec(rest))) {
        if (/^[\s|]|^$/.test(rest.slice(m[0].length)) && isDeco(m[2].toLowerCase())) {
          warn(`${place()}: ${m[0]} has no closing ${m[1]}, so it is read as ${m[0]}${m[1]}`);
          pendDeco.push(m[2]);
          i += m[0].length;
          continue;
        }
        warn(`${place()}: ${m[0].slice(0, 12)} has no closing ${m[1]}, so it is no mark and its letters are read as notes; a mark is written ${m[1]}name${m[1]}`);
      }
      if (ctx.signs[rest[0]] && /^[.~H-Wh-w](?=[\^_=A-Ga-gxz\[{(!"+.~H-Wh-w]|$)/.test(rest)) {
        const sign = ctx.signs[rest[0]];
        if (sign.words != null) words.push({ off: t, content: sign.words.replace(/^[\^_<>@]/, '') });
        else pendDeco.push(sign);
        i += 1;
        continue;
      }
      // tuplets: (3 (3:2 (3:2:3
      if ((m = /^\((\d)(?::(\d*))?(?::(\d*))?/.exec(rest))) {
        const p = +m[1];
        const q = m[2] ? +m[2] : { 2: 3, 3: 2, 4: 3, 6: 2, 8: 3 }[p] ?? (mu === 8 && mb % 3 === 0 ? 3 : 2);
        tuplet = { left: m[3] ? +m[3] : p, factor: q / p };
        i += m[0].length;
        continue;
      }
      if (rest[0] === '(') {
        slurDepth++;
        slurOpen.push(null);
        i++;
        continue;
      }
      if (rest[0] === ')') {
        if (slurOpen.length) {
          const first = slurOpen.pop();
          if (lastNote && lastNote !== first) lastNote.slurred = true;
        }
        slurDepth = Math.max(0, slurDepth - 1);
        i++;
        continue;
      }
      // grace notes {gab}
      if ((m = /^\{\/?([^}]*)\}/.exec(rest))) {
        for (const g of m[1].matchAll(/(\^{1,2}|_{1,2}|=)?([A-Ga-g])([',]*)/g)) pendGrace.push(pitchOf(g[1], g[2], g[3], keyAcc, barAcc, false).midi);
        i += m[0].length;
        continue;
      }
      // broken rhythm
      if ((m = /^(>+|<+)/.exec(rest))) {
        const n = m[1].length, f = 1 - 0.5 ** n;
        if (before) {
          const extra = Math.round(before.dur * (m[1][0] === '>' ? f : -f));
          before.dur += extra;
          if (before.el) before.el.dur += extra;
          t += extra;
          broken = m[1][0] === '>' ? 0.5 ** n : 2 - 0.5 ** n;
        }
        i += m[0].length;
        continue;
      }
      // a chord [CEG]2, a note ^c'2, a rest z2 x Z4
      let pitches = null, len = 1, isRest = false, mm;
      // an accidental lasts to the bar line, and with a tie over it: for the tied note, and no other
      const pitchHere = (acc, letter, marks) => {
        const p = pitchOf(acc, letter, marks, keyAcc, barAcc, true), at = p.name.replace(/[#b]/g, '');
        if (acc) return p;
        for (const [midi, el] of tieOpen) if (el.off + el.dur === t) {
          const name = el.names[el.pitches.indexOf(midi)];
          if (name?.replace(/[#b]/g, '') === at) return { midi, name };
        }
        return p;
      };
      // on a drum staff an accidental lasts to the bar line too, so after ^F,, (closed hi-hat) a plain F,, is the
      // hi-hat again, not the low tom: say so, as the drummer meant another instrument
      const carried = (acc, letter, marks) => {
        if (!ctx.drumName || acc) return;
        const step = letter.toUpperCase();
        let oct = letter === step ? 4 : 5;
        for (const c of marks) oct += c === "'" ? 1 : -1;
        const alter = barAcc[`${step}${oct}`];
        if (!alter) return;
        const plain = (oct + 1) * 12 + STEP_PC[step], heard = plain + alter;
        const sign = alter > 0 ? '^'.repeat(alter) : '_'.repeat(-alter);
        warn(`${place()}: ${letter}${marks} plays as ${sign}${letter}${marks} (${ctx.drumName(heard) ?? 'that drum'}), as an accidental lasts to the bar line on a drum staff too; write =${letter}${marks} for the ${ctx.drumName(plain) ?? 'drum without it'}`);
      };
      if ((mm = /^\[([^\]]*)\]([\d/]*)(-?)/.exec(rest))) {
        pitches = [...mm[1].matchAll(/(\^{1,2}|_{1,2}|=)?([A-Ga-g])([',]*)([\d/]*)(-?)/g)].map((g) => (carried(g[1], g[2], g[3]), { ...pitchHere(g[1], g[2], g[3]), len: lengthOf(g[4]), tie: !!g[5] }));
        len = (pitches[0]?.len ?? 1) * lengthOf(mm[2]);
        if (mm[3]) for (const p of pitches) p.tie = true;
        i += mm[0].length;
      } else if ((mm = /^(\^{1,2}|_{1,2}|=)?([A-Ga-g])([',]*)([\d/]*)(-?)/.exec(rest))) {
        carried(mm[1], mm[2], mm[3]);
        pitches = [{ ...pitchHere(mm[1], mm[2], mm[3]), tie: !!mm[5] }];
        len = lengthOf(mm[4]);
        i += mm[0].length;
      } else if ((mm = /^([zx])([\d/]*)/.exec(rest))) {
        isRest = true;
        len = lengthOf(mm[2]);
        i += mm[0].length;
      } else if ((mm = /^[ZX](\d*)/.exec(rest))) {
        // a multi-bar rest: whole bars, however long the voices' bars are here
        const nbar = mm[1] ? +mm[1] : 1;
        if (readMarks().some((d) => /fermata$/.test(d))) pauses.push({ off: t, dur: t > barStart ? fullBar() : barLen() });
        restHere();
        for (let k = 0; k < nbar; k++) {
          t += t > barStart ? fullBar() : barLen();
          if (k < nbar - 1) closeBar(true);
        }
        i += mm[0].length;
        continue;
      } else {
        i++; // anything else (a stray character) is skipped
        continue;
      }
      let dur = Math.round(len * unit * 4 * TPQ);
      if (tuplet) {
        dur = Math.round(dur * tuplet.factor);
        if (--tuplet.left <= 0) tuplet = null;
      }
      if (broken != null) {
        dur = Math.round(dur * broken);
        broken = null;
      }
      const decos = readMarks();
      if (isRest) {
        restHere();
        if (decos.some((d) => /fermata$/.test(d))) pauses.push({ off: t, dur });
        before = { dur };
        t += dur;
        continue;
      }
      sounds = true;
      const arts = [], exprs = [];
      if (decos.includes('staccato')) arts.push('Staccato');
      if (decos.includes('ghost')) arts.push('Ghost');
      if (decos.includes('accent') || decos.includes('>') || decos.includes('emphasis')) arts.push('Accent');
      if (decos.includes('fermata') || decos.includes('invertedfermata')) exprs.push({ k: 'Fermata' });
      if (decos.includes('roll')) exprs.push({ k: 'Tremolo', marks: 3 });
      // !/! !//! !///!: a measured tremolo of eighths, sixteenths, or an unmeasured one; !trem! is unmeasured
      const trem = decos.find((d) => /^\/{1,3}$/.test(d) || d === 'trem' || d === 'tremolo');
      if (trem) exprs.push({ k: 'Tremolo', marks: trem[0] === '/' ? trem.length : 3 });
      if (decos.includes('marcato') || decos.includes('^')) arts.push('StrongAccent');
      if (decos.includes('staccatissimo') || decos.includes('wedge')) arts.push('Staccatissimo');
      if (decos.includes('breath')) arts.push('BreathMark');
      if (decos.includes('caesura')) arts.push('Caesura');
      const ps = pitches.slice().sort((a, b) => a.midi - b.midi);
      for (const d of decos) {
        const [, name = d, sign] = SIGNED.exec(d) ?? [];
        if (!ORNAMENT[name]) continue;
        // the accidental over an ornament is its other note's: the letter above, or below for a mordent
        const k = ORNAMENT[name], alter = { '^': 1, '#': 1, '^^': 2, '=': 0, _: -1, b: -1, __: -2 }[sign];
        exprs.push({ k, ...(sign ? { [k === 'Mordent' ? 'down' : 'up']: toNext(ps.at(-1), k === 'Mordent' ? -1 : 1, alter) } : {}) });
      }
      // ties: each note of a chord says whether it goes on from the same one before it, and the importer holds those and
      // strikes the rest (collectPart). One that goes on whole has no syllable of its own
      const goesOn = (p) => tieOpen.has(p.midi) && tieOpen.get(p.midi).off + tieOpen.get(p.midi).dur === t;
      const el = {
        off: t, dur, grace: false, rest: false, voice: '1', pitches: ps.map((p) => p.midi), names: ps.map((p) => p.name),
        unpitched: false, tie: null, arts, exprs, lyric: ps.every(goesOn) ? null : takeWord(), seq: seq++,
        ...(decos.includes('arpeggio') ? { arp: true } : {}),
      };
      // a glissando, as abcm2ps and abc2svg write it: !-(! (or the wavy !~(!) before the note it leaves, !-)! before
      // the note it reaches; it runs in the time of the first note (on a harp or a keyboard over the white keys). Each note
      // of a chord slides to its own in the next one
      const slides = (type, n) => Array.from({ length: n }, (_, k) => ({ type, number: k + 1, kind: 'glissando', at: Math.min(k, ps.length - 1) }));
      const gl = [...(decos.some((d) => d === '-)' || d === '~)') ? slides('stop', sliding) : []),
        ...(decos.some((d) => d === '-(' || d === '~(') ? slides('start', (sliding = ps.length)) : [])];
      if (gl.length) el.gliss = gl;
      // !harmonic!: a natural harmonic on its note, sounding as written; on a two-note chord, an artificial one (the
      // stopped note and the touch above it: a fourth sounds two octaves over the stopped note)
      if (decos.includes('harmonic')) el.harmonic = { artificial: ps.length > 1, kind: 'natural' };
      if (pendGrace.length) {
        for (const g of pendGrace) notes.push({ ...el, grace: true, dur: 0, pitches: [g], names: [NAMES[g % 12] + (Math.floor(g / 12) - 1)], arts: [], exprs: [], lyric: null, seq: seq++ });
        pendGrace = [];
        el.seq = seq++;
      }
      // a slur joins every note after its first to the one before, as a player phrases it (strings in one bow, winds
      // in one breath)
      if (slurOpen.some((f) => f !== null)) el.slurred = true;
      for (let k = 0; k < slurOpen.length; k++) if (slurOpen[k] === null) slurOpen[k] = el;
      closeWedges(el);
      for (const w of openWedges) w.from ??= el.off;
      notes.push(el);
      for (const p of ps) {
        if (goesOn(p)) {
          tieNote(tieOpen.get(p.midi), p.midi, 'start');
          tieNote(el, p.midi, 'stop');
        }
        if (p.tie) tieOpen.set(p.midi, el);
        else tieOpen.delete(p.midi);
      }
      lastNote = el;
      before = { dur, el };
      t += dur;
    }
    // words left over at the end of their line are lost: say so
    if (it.words || it.lyrics == null) wordsLeft();
  }
  for (const d of pendDeco) if (typeof d === 'string' && /^(crescendo|diminuendo|<|>)\)$/i.test(d) && openWedges.length) closing.push(openWedges.pop());
  if (closing.length) {
    for (const w of closing.splice(0)) if (w.from != null && t > w.from) wedges.push({ cls: w.cls, from: w.from, to: t });
  }
  closeBar(false);
  if (!plan) return { raw, marks };
  catchUp(plan.bars.length);
  if (openEnding(measures)) closeEnding(measures);
  notes.sort((a, b) => a.off - b.off || (a.grace ? 0 : 1) - (b.grace ? 0 : 1) || a.seq - b.seq);
  return { measures, written, notes, dyns, words, wedges, metros, keys, pedal, pauses };
}

// One note of a chord, or a note alone, tied to the next ('start') or from the one before ('stop')
function tieNote(el, midi, way) {
  const both = (was) => (was && was !== way ? 'continue' : way);
  if (el.pitches.length === 1) el.tie = both(el.tie);
  else (el.ties ??= el.pitches.map(() => null))[el.pitches.indexOf(midi)] = both(el.ties[el.pitches.indexOf(midi)]);
}

const openEnding = (ms) => {
  for (let k = ms.length - 1; k >= 0; k--) {
    if (ms[k].endings.some((e) => e.type === 'stop' || e.type === 'discontinue')) return false;
    if (ms[k].endings.some((e) => e.type === 'start')) return true;
  }
  return false;
};
const closeEnding = (ms) => ms[ms.length - 1]?.endings.push({ numbers: [], type: 'stop' });

// the semitones from a note to the letter next to it, above (way 1) or below (-1), altered by `alter`
function toNext({ midi, name }, way, alter) {
  const [, letter, oct] = /^([A-G])[#b]*(-?\d+)$/.exec(name), at = 'CDEFGAB'.indexOf(letter) + way, step = 'CDEFGAB'[(at + 7) % 7];
  return (+oct + 1 + Math.floor(at / 7)) * 12 + STEP_PC[step] + alter - midi;
}

// a note's pitch: its letter and octave marks, its own accidental (kept for the rest of the bar) or the bar's or
// the key's
function pitchOf(acc, letter, marks, keyAcc, barAcc, remember) {
  const step = letter.toUpperCase();
  let oct = letter === step ? 4 : 5;
  for (const c of marks) oct += c === "'" ? 1 : -1;
  const k = `${step}${oct}`;
  let alter;
  if (acc) {
    alter = acc === '=' ? 0 : acc[0] === '^' ? acc.length : -acc.length;
    if (remember) barAcc[k] = alter;
  } else alter = barAcc[k] ?? keyAcc[step];
  return { midi: (oct + 1) * 12 + STEP_PC[step] + alter, name: spell(step, alter, oct) };
}

// chord symbols to a harp playing the chords and a bass playing their roots, section by section
// The accompaniment chord symbols get, by the song's room: the orchestra's harp and pizzicato cellos, a band's strummed
// guitar and electric bass, a synth pad and bass, or a chip pulse arpeggio and the triangle. The bass's number is the
// lowest note it plays. The bass sits out when the tune has a bass part of its own; lane names the tune already uses
// are not taken.
const ACCOMPANY = {
  hall: { acc: ['harp', { lo: 'G3', hi: 'E5', notes: 3 }], bass: ['cellos_pizz', 36] },
  band: { acc: ['acoustic_guitar', { lo: 'E3', hi: 'E5', notes: 4 }], bass: ['electric_bass', 28] },
  synth: { acc: ['synth_pad', { lo: 'F3', hi: 'E5', notes: 4 }], bass: ['synth_bass', 24] },
  chip: { acc: ['chip_pulse', { lo: 'B3', hi: 'B4', notes: 3, arp: [0, 1, 2, 1] }], bass: ['chip_triangle', 36] },
};
const BASSY = new Set(['basses', 'cellos', 'contrabass_solo', 'cellos_pizz', 'basses_pizz', 'tuba', 'bassoon', 'contrabassoon',
  'bass_trombone', 'bass_choir', 'bass_voice', 'electric_bass', 'synth_bass', 'chip_triangle']);
function accompany(r) {
  const song = r.song;
  const A = ACCOMPANY[r.report.room] ?? ACCOMPANY.hall;
  const free = (n) => {
    let k = 1;
    while (song.parts[k === 1 ? n : n + k]) k++;
    return k === 1 ? n : n + k;
  };
  const hasBass = r.report.parts.some((p) => BASSY.has(p.preset));
  const add = (lane, key, pan, gainDb) => {
    const P = INST[key];
    song.instruments[key] ??= { ...P.spec, rangeName: key };
    const sends = { hall: P.send - 2 };
    song.parts[lane] = { inst: key, gain: +(P.gain + gainDb).toFixed(1), pan, sends, ...(P.fx.length ? { fx: P.fx } : {}), role: lane === 'bass' ? 'bass' : 'harmony' };
  };
  const accLane = free('acc'), bassLane = hasBass ? null : free('bass');
  add(accLane, A.acc[0], 0.3, -5);
  if (bassLane) add(bassLane, A.bass[0], -0.1, -3);
  for (const sec of Object.values(song.sections)) {
    if (!sec.chords) continue;
    // a chip's arpeggio goes in eighths, or in the longest shorter note the section's grid has (a triplet's third);
    // grid / 8 was an eighth in 4/4 only, and 1.5 steps in 3/4 or among triplets, which no line can hold
    const o = A.acc[1], quarter = sec.grid / sec.meter[0];
    const rate = [quarter / 2, quarter / 3].find((x) => Number.isInteger(x) && x >= 1) ?? 1;
    sec.parts[accLane] = o.arp ? arpLine(sec.chords, { ...o, pattern: o.arp, rate, spb: sec.grid }) : padLine(sec.chords, { ...o, spb: sec.grid });
    sec.dyn[accLane] = '| mp |' + ' - |'.repeat(sec.bars - 1);
    if (!bassLane) continue;
    // the bass: each chord's bass note, held for as long as the chord, in the octave from the instrument's lowest note
    // up (before 0.30.1 it was counted from that note as if it were a C, so an electric bass, whose lowest is E1, played
    // every root a major third too high)
    const lo = A.bass[1], bars = [];
    for (const c of parseChords(sec.chords, sec.grid).chords) (bars[c.bar] ??= []).push(!c.chord ? `.:${c.steps}` : `${midiToName(lo + ((c.chord.bass - lo) % 12 + 12) % 12)}${c.steps > 1 ? ':' + c.steps : ''}`);
    sec.parts[bassLane] = '| ' + bars.map((b) => b.join(' ')).join(' | ') + ' |';
    sec.dyn[bassLane] = '| mp |' + ' - |'.repeat(sec.bars - 1);
  }
  r.text = songText(song);
  r.report.accompanied = true;
}

/** A song as the text of a song module: `export default {...};`, each value on one line when it fits in 118 columns. */
export function songText(song, head = '') {
  const flat = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? `[${v.map(flat).join(', ')}]` : `{ ${Object.entries(v).map(([k, x]) => `${key(k)}: ${flat(x)}`).join(', ')} }`.replace('{  }', '{}')) : JSON.stringify(v));
  const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
  const fmt = (v, ind, pre = 0) => {
    const one = flat(v);
    if (!v || typeof v !== 'object' || one.length + ind.length + pre < 118) return one;
    const inner = ind + '  ';
    if (Array.isArray(v)) return `[\n${v.map((x) => inner + fmt(x, inner)).join(',\n')},\n${ind}]`;
    return `{\n${Object.entries(v).map(([k, x]) => `${inner}${key(k)}: ${fmt(x, inner, key(k).length + 2)}`).join(',\n')},\n${ind}}`;
  };
  return `${head}export default ${fmt(song, '')};\n`;
}
