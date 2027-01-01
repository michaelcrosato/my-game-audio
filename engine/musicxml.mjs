// musicxml.mjs: full scores in MusicXML (.mxl or .musicxml) to song files, in a browser or in Node, with no
// dependencies.
//
//   const { song, text, report } = await importMusicXML(bytes, { title, key, bars: '93-331', tempo, source });
//   song: the song object (play it); text: the song file as an ES module (save it as songs/name.mjs)
//
// It unzips .mxl, reads the XML, lays out measures, voices, chords, ties and grace notes, writes transposing instruments
// at sounding pitch, expands repeats, endings and jumps, follows slurs, hairpins, pedal and playing directions, and
// chooses an instrument for every part by its name, its sound ID or its MIDI program. Times are integer ticks (the
// least common multiple of the score's divisions per quarter note), so every offset is exact.
import PRESETS from './orchestra-presets.json' with { type: 'json' };
import { noteToMidi, vowelOf } from './score.mjs';
import { DYN, dynName } from './dsp.mjs';
import { ROOMS } from './orchestra.mjs';

// the rooms band, synth and chip live with the presets (songOf gives a hand-written song one by name)
export { ROOMS };

const INST = PRESETS.instruments;
// song.dynamics for an imported concert score for an ensemble: the range between pp and ff stretched to match
// recorded orchestras. Two public-domain recordings of Beethoven's Fifth, I (kept outside the repository, analysis
// only) span 16.8 and 16.9 LU of loudness range; the import at 1 spanned 13.6, at 1.3 18.3 (first minute), so 1.2.
// A piece for one instrument keeps the marks' own range (below).
export const CONCERT_DYNAMICS = 1.2;
const LEVELS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];
const LEVEL_MAP = { pppp: 'ppp', ffff: 'fff', fp: 'p', sfp: 'p', sfpp: 'pp' };
const ACCENT_DYN = new Set(['sf', 'sfz', 'fz', 'sffz', 'rfz', 'rf', 'sfp', 'fp', 'sfpp', 'fzp']);
const ABBR = {
  violins: 'vn', violas: 'va', cellos: 'vc', basses: 'cb', violin_solo: 'vns', viola_solo: 'vas', cello_solo: 'vcs',
  contrabass_solo: 'cbs', flute: 'fl', piccolo: 'picc', recorder: 'rec', oboe: 'ob', english_horn: 'eh',
  clarinet: 'cl', bass_clarinet: 'bcl', bassoon: 'bn', contrabassoon: 'cbn', soprano_sax: 'ssx', alto_sax: 'asx',
  tenor_sax: 'tsx', baritone_sax: 'bsx', horn: 'hn', trumpet: 'tp', cornet: 'cnt', trombone: 'tb', bass_trombone: 'btb',
  tuba: 'tu', euphonium: 'eu', muted_trumpet: 'mtp', timpani: 'timp', glockenspiel: 'glk', xylophone: 'xyl',
  marimba: 'mar', vibraphone: 'vib', tubular_bells: 'bells', celesta: 'cel', crotales: 'crt', piano: 'pno',
  harp: 'hp', harpsichord: 'hpd', organ: 'org', soprano_choir: 'sop', alto_choir: 'alt', tenor_choir: 'ten',
  bass_choir: 'bas', soprano_voice: 'sopsolo', alto_voice: 'altsolo', tenor_voice: 'tensolo', bass_voice: 'bassolo',
  percussion: 'perc', acoustic_guitar: 'gtr', electric_guitar: 'egtr', distortion_guitar: 'dgtr', electric_bass: 'bass',
  electric_piano: 'ep', synth_lead: 'lead', synth_pluck: 'arp', synth_pad: 'pad', synth_bass: 'sbass', chip_pulse: 'pulse',
  chip_triangle: 'tri',
};

// ---------------------------------------------------------------------------------------------------------------
// Reading the file: unzip .mxl, parse XML
// ---------------------------------------------------------------------------------------------------------------
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const out = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
  return new Uint8Array(out);
}

/** The files of a zip archive (stored or deflated): { name: Uint8Array }. */
export async function unzip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // the end of central directory record, searched for from the end
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip archive');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad zip directory');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + csize);
    files[name] = method === 0 ? data : method === 8 ? await inflateRaw(data) : null;
    p += 46 + nlen + xlen + clen;
  }
  return files;
}

/** The MusicXML text of a file: an .mxl archive (its container names the score) or MusicXML bytes or text. */
export async function readMusicXMLText(input) {
  if (typeof input === 'string') return input;
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = await unzip(bytes);
    const dec = new TextDecoder();
    let path = null;
    if (files['META-INF/container.xml']) path = /full-path="([^"]+)"/.exec(dec.decode(files['META-INF/container.xml']))?.[1];
    path ??= Object.keys(files).find((f) => /\.(xml|musicxml)$/i.test(f) && !f.startsWith('META-INF'));
    if (!path || !files[path]) throw new Error('no score in the .mxl archive');
    return dec.decode(files[path]);
  }
  // UTF-16 files start with a byte order mark
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) return new TextDecoder(bytes[0] === 0xff ? 'utf-16le' : 'utf-16be').decode(bytes);
  return new TextDecoder().decode(bytes);
}

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescape = (s) => (s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m)) : s);

/** A small XML parser: elements as { n: name, a: attributes, c: children, t: text }. Enough for MusicXML. */
export function parseXML(text) {
  const root = { n: '#root', a: {}, c: [], t: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^[>]|\[[^\]]*\])*>|<\/([^\s>]+)\s*>|<([^\s/>]+)([^>]*?)(\/?)>|([^<]+)/g;
  const attrRe = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[3]) {
      const el = { n: m[3], a: {}, c: [], t: '' };
      if (m[4]) {
        let a;
        attrRe.lastIndex = 0;
        while ((a = attrRe.exec(m[4]))) el.a[a[1]] = unescape(a[2] ?? a[3]);
      }
      stack[stack.length - 1].c.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[6] !== undefined) {
      if (/\S/.test(m[6])) stack[stack.length - 1].t += unescape(m[6]);
    } else if (m[1] !== undefined) stack[stack.length - 1].t += m[1];
  }
  if (stack.length > 1) throw new Error(`the file ends inside its <${stack[1].n}>${stack.length > 2 ? ` (in a <${stack.at(-1).n}>)` : ''}: a part of it is missing`);
  return root;
}
const kid = (el, name) => el?.c.find((x) => x.n === name);
const kids = (el, name) => (el ? el.c.filter((x) => x.n === name) : []);
const txt = (el, name) => kid(el, name)?.t.trim();
const title = (el, name) => unescape(txt(el, name) ?? ''); // (some converters escape the names twice: "Horn 1 &amp; 2")

// ---------------------------------------------------------------------------------------------------------------
// Exact times: integer ticks, and fractions of a quarter note for the layout
// ---------------------------------------------------------------------------------------------------------------
const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
const lcm = (a, b) => (a / gcd(a, b)) * b;
// Python's round(): half to even (on exact rationals num / den, den > 0)
function roundHalfEven(num, den) {
  const f = Math.floor(num / den), r = num - f * den;
  if (2 * r < den) return f;
  if (2 * r > den) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}
// Python's round(x, 2) on a float: correctly rounded, ties (exact in binary) to even
function round2(x) {
  const s = x * 200;
  if (Number.isInteger(s) && s % 2 !== 0) {
    const lo = Math.floor(x * 100);
    return (lo % 2 === 0 ? lo : lo + 1) / 100;
  }
  return Number(x.toFixed(2));
}
// Python's f"{x:g}"
const fmtG = (x) => {
  if (Number.isInteger(x) && Math.abs(x) < 1e6) return String(x);
  const s = x.toPrecision(6);
  return s.includes('e') ? s : s.replace(/\.?0+$/, '');
};
// Python's json.dumps: ', ' and ': ' separators, non-ASCII escaped
function pyjson(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(pyjson).join(', ') + ']';
  return '{' + Object.entries(v).map(([k, x]) => `${pyjson(k)}: ${pyjson(x)}`).join(', ') + '}';
}
// a canonical key for "are these two sections the same"
const canon = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}') : JSON.stringify(v));

// ---------------------------------------------------------------------------------------------------------------
// Pitches
// ---------------------------------------------------------------------------------------------------------------
const STEP_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const STEPS = 'CDEFGAB';
// the spelling of a MIDI number with no context (grace notes)
const M21_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const midiName = (m) => `${M21_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
const pitchName = (step, alter, octave) => (Math.abs(alter) > 2 ? midiName((octave + 1) * 12 + STEP_PC[step] + alter) : `${step}${alter > 0 ? '#'.repeat(alter) : alter < 0 ? 'b'.repeat(-alter) : ''}${octave}`);
// transpose a spelled pitch by an interval (diatonic steps, chromatic semitones): the sounding pitch of a
// transposing instrument, spelled the way the interval spells it
function transposeSpelled({ step, alter, octave }, dia, chrom) {
  const si = STEPS.indexOf(step) + dia;
  const nstep = STEPS[((si % 7) + 7) % 7];
  const noct = octave + Math.floor(si / 7);
  const midi = (octave + 1) * 12 + STEP_PC[step] + alter + chrom;
  const nalter = midi - ((noct + 1) * 12 + STEP_PC[nstep]);
  return { step: nstep, alter: nalter, octave: noct, midi };
}

// ---------------------------------------------------------------------------------------------------------------
// The score: parts of measures of notes
// ---------------------------------------------------------------------------------------------------------------
/**
 * Read a parsed MusicXML document into parts: { id, name, instName, instSound, program, measures, notes, dyns,
 * words, wedges, metros, keys } with integer tick times, and `tpq` (ticks per quarter note).
 */
export function readScore(doc) {
  let root = kid(doc, 'score-partwise');
  if (!root) {
    if (kid(doc, 'score-timewise')) throw new Error('score-timewise MusicXML is not supported: export it as partwise');
    throw new Error('not a MusicXML score');
  }
  // ticks per quarter: the least common multiple of every divisions value
  let tpq = 48; // and a multiple of 48, for the notes of a trill, which are so many to a quarter as its tempo asks
  const scan = (el) => {
    for (const c of el.c) {
      if (c.n === 'divisions') tpq = lcm(tpq, Math.max(1, Math.round(+c.t)));
      else if (c.c.length) scan(c);
    }
  };
  scan(root);
  const info = {};
  for (const sp of kids(kid(root, 'part-list'), 'score-part')) {
    const si = kid(sp, 'score-instrument'), mi = kid(sp, 'midi-instrument');
    // every instrument of the part by id: a percussion staff may hold several (snare, bass drum, cymbal on one line)
    const instruments = {};
    for (const x of kids(sp, 'score-instrument')) instruments[x.a.id] = { name: title(x, 'instrument-name'), sound: txt(x, 'instrument-sound') ?? null, program: null, unpitched: null };
    for (const x of kids(sp, 'midi-instrument')) {
      const it = instruments[x.a.id];
      if (it && txt(x, 'midi-unpitched')) it.unpitched = +txt(x, 'midi-unpitched') - 1;
      if (it && txt(x, 'midi-program')) it.program = +txt(x, 'midi-program') - 1;
    }
    info[sp.a.id] = {
      name: title(sp, 'part-name'), instName: title(si, 'instrument-name') || null, instSound: txt(si, 'instrument-sound') ?? null,
      program: txt(mi, 'midi-program') != null ? +txt(mi, 'midi-program') - 1 : null, instruments,
    };
  }
  const meta = {
    title: txt(kid(root, 'work'), 'work-title') ?? txt(root, 'movement-title') ?? null,
    movement: txt(root, 'movement-title') ?? null,
    composer: kids(kid(root, 'identification'), 'creator').find((c) => c.a.type === 'composer')?.t.trim() ?? null,
  };
  const warnings = [], { lengths, stretch } = barLengths(kids(root, 'part'), tpq, (id) => info[id]?.name || id, warnings);
  const parts = kids(root, 'part').map((pel, i) => readPart(pel, info[pel.a.id] ?? { name: '' }, tpq, lengths, stretch[i]));
  return { tpq, parts, meta, warnings };
}

/**
 * How long each bar is, in ticks, for all the parts together: what their notes and rests fill. A part may leave its rests
 * out, or be a hair too long (a slip of the notation program), and would then play the rest of the piece out of step; a part
 * that is not as long as its bar is told of in `warnings`. One with a meter of its own, filled, is stretched to the bar:
 * two quarter notes against the six eighths of the others. Returns { lengths, stretch: [by part, then bar] }.
 */
function barLengths(parts, tpq, nameOf, warnings) {
  const bars = [], beats = (ticks) => +(ticks / tpq).toFixed(2);
  parts.forEach((pel, i) => {
    let divisions = 1, own = 4 * tpq;
    kids(pel, 'measure').forEach((mel, k) => {
      let cur = 0, high = 0, full = 0, sounds = false; // where its notes end, and its rests too
      for (const c of mel.c) {
        if (c.n === 'attributes') {
          if (txt(c, 'divisions')) divisions = +txt(c, 'divisions');
          const time = kid(c, 'time');
          if (time && txt(time, 'beats')) own = Math.round(barTicks(time, tpq));
          continue;
        }
        const dur = Math.round(((+txt(c, 'duration') || 0) * tpq) / divisions), rest = c.n === 'note' ? kid(c, 'rest') : null;
        if ((c.n === 'note' && !kid(c, 'chord') && !kid(c, 'grace')) || c.n === 'forward') cur += dur;
        else if (c.n === 'backup') cur -= dur;
        // a whole bar's rest is as long as the bar, whatever it says, and no rest makes a bar longer
        if (rest?.a.measure !== 'yes') high = Math.max(high, rest ? Math.min(cur, own) : cur);
        full = Math.max(full, cur);
        if (c.n === 'note' && !rest) sounds = true;
      }
      (bars[k] ??= { number: mel.a.number ?? k + 1, of: [] }).of.push({ i, own, high: sounds ? high : 0, full });
    });
  });
  const lengths = [], stretch = parts.map(() => []), meant = [];
  // As long as every part keeps its meter, the bars are as long as the longest meter that a part fills in any of them: six eighths
  // go on where only those who count two quarters play. A part that only rests all along may not have been told of a change
  for (let k = 0; k < bars.length;) {
    const meters = (bar) => bar.of.map((x) => `${x.i} ${x.own}`).join(), same = meters(bars[k]), from = k;
    while (k < bars.length && meters(bars[k]) === same) k++;
    const longest = (which) => Math.max(0, ...bars.slice(from, k).flatMap(({ of }) => of.filter(which).map((x) => x.own)));
    meant.push(...Array(k - from).fill(longest((x) => x.high && x.high === x.own) || longest((x) => x.high) || longest(() => true)));
  }
  bars.forEach(({ number, of }, k) => {
    const most = Math.max(...of.map((x) => x.high)), here = Math.max(0, ...of.filter((x) => x.high && x.high === x.own).map((x) => x.own));
    // but shorter where a part of that meter itself ends with those of the shorter, and longer where notes go on past it, into the
    // meter of a part that rests
    if (here && here < meant[k] && of.some((x) => x.own === meant[k] && x.high === here)) meant[k] = here;
    const longer = Math.min(...of.map((x) => x.own).filter((x) => x >= most));
    if (most > meant[k] && longer < Infinity) meant[k] = longer;
    const bar = meant[k], over = (most - bar) / tpq;
    // a bar some part fills is that long, unless another has a beat more. Where none does: all of them short (an upbeat), or
    // too long, by beats the meter does not tell of or by an odd fraction that is a slip
    const near = (unit) => Math.abs(over / unit - Math.round(over / unit)) * unit < 1e-6;
    const slip = over > 0 && (over < 1 && of.some((x) => x.high === bar) || !(over > 0.5 || near(0.0625) || near(1 / 12)));
    const whole = of.some((x) => x.high === x.own && most <= bar);
    const length = (lengths[k] = !most ? Math.min(bar, Math.max(...of.map((x) => x.full)) || bar) : slip || whole ? bar : most);
    for (const { i, own, high, full } of of) {
      if (high === own && own !== length && of.some((x) => x.own !== own)) stretch[i][k] = length / own;
      else if (high && (high > length + tpq / 32 || full < length - tpq / 32)) { // (an empty bar is a rest)
        warnings.push(`${String(nameOf(parts[i].a.id)).trim().replace(/\s+/g, ' ')}, bar ${number}: notes and rests for ${beats(high > length ? high : full)} quarter notes in a bar of ${beats(length)}, so ${high > length ? 'its end is cut' : 'it rests for what is left'}; make every part's bar as long as the others'`);
      }
    }
  });
  // a bar that no part fills, or all overfill alike, is played as it is: upbeats and bars that a repeat sign cuts in two are so.
  // Any other may be a slip
  const odd = bars.map((_, k) => k).filter((k) => k > 0 && k < bars.length - 1 && Math.abs(lengths[k] - meant[k]) > tpq / 16 && ![k - 1, k + 1].some((j) => lengths[j] !== meant[j] && lengths[j] + lengths[k] === meant[k]));
  if (odd.length) warnings.push(`${odd.slice(0, 4).map((k) => `bar ${bars[k].number} has ${beats(lengths[k])} quarter notes where its meter has ${beats(meant[k])}`).join(', ')}${odd.length > 4 ? ` and ${odd.length - 4} more` : ''}: played as written; if that is a slip, every part has it`);
  return { lengths, stretch };
}
/** How many beats a bar of a meter has as it is felt: 2 in 6/8 and in 2/2, 3 in 9/8, 1 in 3/8. */
const pulseOf = ([n, d]) => (n % 3 === 0 && d >= 8 ? n / 3 : d === 2 ? n : n === 6 && d === 4 ? 2 : (n * 4) / d);
const meterOf = (time) => [kids(time, 'beats').reduce((a, b) => a + b.t.split('+').reduce((x, y) => x + (+y || 0), 0), 0) || 4, +txt(time, 'beat-type') || 4];
const barTicks = (time, tpq) => { const [n, d] = meterOf(time); return (n * 4 * tpq) / d; };

function readPart(pel, inf, tpq, lengths, stretch) {
  const part = { id: pel.a.id, ...inf, measures: [], notes: [], dyns: [], words: [], wedges: [], metros: [], sounds: [], keys: [], pedal: [], pauses: [] };
  const clefs = []; // { off, staff, bass }
  let divisions = 1, mOff = 0, meter = [4, 4], lastWord = null;
  let trans = { dia: 0, chrom: 0 }, fifths = 0;
  let playing = null, told = false; // the instrument of the last note, and whether a <transpose> came after it
  const transOf = {}; // the transposition each instrument of the part had last, by its name
  let seq = 0;
  // slurs and hairpins under way, by their numbers; a hairpin written in words ("cresc. - - -") by that of its dashes
  const openSlurs = new Map(), openWedges = new Map(), openDashes = new Map(), slurs = [];
  const close = (spans, id, off) => {
    const key = spans.has(id) ? id : [...spans.keys()].pop(), w = spans.get(key);
    if (w && off > w.from) part.wedges.push({ cls: w.cls, from: w.from, to: off });
    if (w?.word) w.word.spanned = off > w.from;
    spans.delete(key);
  };
  for (const [barIdx, mel] of kids(pel, 'measure').entries()) {
    const num = String(mel.a.number ?? '');
    const mm = /^(\d+)(.*)$/.exec(num);
    const measure = { number: mm ? +mm[1] : 0, suffix: mm ? mm[2] : num, offset: mOff, length: 0, forward: false, backward: false, times: null, endings: [], jump: {} };
    let cur = 0;
    const ticks = (c, name) => Math.round(((+txt(c, name) || 0) * tpq * (stretch[barIdx] ?? 1)) / divisions);
    const voiceOrder = new Map();
    let lastVoice = '1';
    const chordBuf = [];
    const slurEvents = []; // the slur starts and stops of the chord being read, in file order
    const mNotes = [];
    const flushChord = () => {
      if (!chordBuf.length) return;
      const first = chordBuf[0];
      const el = {
        off: mOff + first.cur, dur: first.dur, grace: first.grace, rest: false, voice: first.voice, measureIdx: part.measures.length,
        pitches: [], names: [], unpitched: chordBuf.some((x) => x.unpitched), tie: null, arts: [], exprs: [], lyric: first.lyric,
        seq: seq++, trans: first.trans, staff: +first.staff || 1, bass: clefs.findLast((x) => x.staff === first.staff && x.off <= mOff + first.cur)?.bass ?? false,
      };
      // pitches sorted low to high; articulations and expressions merged, one of each kind
      const sorted = [...chordBuf].sort((a, b) => a.midi - b.midi);
      const seenA = new Set(), seenE = new Set();
      for (const x of sorted) {
        el.pitches.push(x.midi);
        el.names.push(x.name);
        for (const a of x.arts) if (!seenA.has(a)) { seenA.add(a); el.arts.push(a); }
        for (const e of x.exprs) if (!seenE.has(e.k)) { seenE.add(e.k); el.exprs.push(e); }
      }
      const signs = sorted.map((x) => x.exprs.filter((e) => ORNAMENTED.test(e.k)));
      if (signs.filter((x) => x.length).length > 1) el.signs = signs; // (an ornament on several of its notes)
      if (chordBuf.length === 1) el.tie = first.tie;
      else if (sorted.some((x) => x.tie)) el.ties = sorted.map((x) => x.tie); // note by note
      for (const x of chordBuf) if (!el.lyric && x.lyric) el.lyric = x.lyric;
      // cue notes, harmonics, arpeggio marks,
      // glissandi and slides, and which instrument of a percussion staff plays
      el.cue = chordBuf.every((x) => x.cue);
      el.arp = chordBuf.some((x) => x.arp);
      el.instrumentId = first.instrumentId;
      el.harmonic = chordBuf.find((x) => x.harmonic)?.harmonic ?? null;
      el.harmonicParts = el.harmonic ? sorted.map((x) => ({ midi: x.midi, kind: x.harmonic?.kind ?? 'base' })) : null;
      el.gliss = sorted.flatMap((x, at) => x.gliss.map((g) => ({ ...g, at })));
      chordBuf.length = 0;
      // a note may end one slur and start the next, in either order
      for (const ev of slurEvents) if (ev.type === 'stop' && openSlurs.has(ev.number)) {
        slurs.push([openSlurs.get(ev.number), el]);
        openSlurs.delete(ev.number);
      }
      for (const ev of slurEvents) if (ev.type === 'start') openSlurs.set(ev.number, el);
      slurEvents.length = 0;
      if (!voiceOrder.has(el.voice)) voiceOrder.set(el.voice, voiceOrder.size);
      mNotes.push(el);
    };
    for (const c of mel.c) {
      if (c.n !== 'note') flushChord();
      if (c.n === 'attributes') {
        if (txt(c, 'divisions')) divisions = +txt(c, 'divisions');
        const key = kid(c, 'key');
        if (key && txt(key, 'fifths') != null) {
          fifths = +txt(key, 'fifths');
          part.keys.push({ off: mOff + cur, fifths: fifths + (7 * trans.chrom - 12 * trans.dia) });
        }
        const time = kid(c, 'time');
        if (time && txt(time, 'beats')) meter = meterOf(time);
        for (const x of kids(c, 'clef')) clefs.push({ off: mOff + cur, staff: x.a.number ?? '1', bass: txt(x, 'sign') === 'F' });
        const tr = kid(c, 'transpose');
        if (tr) {
          const oc = +(txt(tr, 'octave-change') ?? 0), semis = +(txt(tr, 'chromatic') ?? 0), n = Math.abs(semis);
          // the steps are optional: left out, they are those of the usual interval of so many semitones
          const steps = +(txt(tr, 'diatonic') ?? Math.sign(semis) * ([0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6][n % 12] + 7 * Math.floor(n / 12)));
          trans = { dia: steps + 7 * oc, chrom: semis + 12 * oc };
          told = true;
          part.keys.push({ off: mOff + cur, fifths: fifths + (7 * trans.chrom - 12 * trans.dia) });
        }
      } else if (c.n === 'note') {
        const isChord = !!kid(c, 'chord');
        if (!isChord) flushChord();
        const grace = !!kid(c, 'grace');
        const dur = grace ? 0 : ticks(c, 'duration');
        const voice = txt(c, 'voice') ?? lastVoice;
        lastVoice = voice;
        const at = isChord && chordBuf.length ? chordBuf[0].cur : cur;
        const lyrEl = kids(c, 'lyric')[0];
        const lyric = lyrEl ? kids(lyrEl, 'text').map((t) => t.t).join('') || null : null;
        if (kid(c, 'rest')) {
          if (kids(c, 'notations').some((x) => kid(x, 'fermata'))) part.pauses.push({ off: mOff + cur, dur });
          cur += dur;
          continue;
        }
        const pitch = kid(c, 'pitch'), unp = kid(c, 'unpitched');
        // a player who changes instrument (a flute to the piccolo and back): some files say so on the notes alone, and
        // do not say that the old transposition is over
        const plays = part.instruments?.[kid(c, 'instrument')?.a.id]?.name;
        if (pitch && plays) {
          if (playing && plays !== playing && !told) {
            // ("Horn in F" to "Horn in C" too: a file leaves out a transposition of nothing). It goes on for another player
            // or a mute ("B♭ Clarinet 2"), and for an instrument that usually has it (a clarinetist's soprano saxophone)
            const [was, is] = [playing, plays].map((x) => mapPart(x, null, null, 0, false)[0]), [a, b] = [keyIn(playing), keyIn(plays)];
            const goesOn = anyStrings(plays) || (was === is ? !a || !b || a === b : b !== 'C' && (USUAL[is] ?? [0]).includes(trans.chrom));
            trans = transOf[plays] ?? (goesOn ? trans : { dia: 0, chrom: 0 });
            part.keys.push({ off: mOff + cur, fifths: fifths + (7 * trans.chrom - 12 * trans.dia) });
          }
          playing = plays;
          told = false;
          transOf[plays] = trans;
        }
        let midi = 0, name = '', neighbour = () => null;
        if (pitch) {
          const sp = { step: txt(pitch, 'step'), alter: Math.round(+(txt(pitch, 'alter') ?? 0)), octave: +txt(pitch, 'octave') };
          const s = transposeSpelled(sp, trans.dia, trans.chrom);
          midi = s.midi;
          name = pitchName(s.step, s.alter, s.octave);
          // the next letter up or down with an accidental of its own (over a trill or a turn), in semitones from the note
          neighbour = (way, alter) => {
            const at = STEPS.indexOf(sp.step) + way, step = STEPS[(at + 7) % 7];
            return (sp.octave + Math.floor(at / 7)) * 12 + STEP_PC[step] + alter - (sp.octave * 12 + STEP_PC[sp.step] + sp.alter);
          };
        } else if (unp) {
          const step = txt(unp, 'display-step') ?? 'E', oct = +(txt(unp, 'display-octave') ?? 4);
          midi = (oct + 1) * 12 + STEP_PC[step];
          name = `${step}${oct}`;
        }
        const ties = kids(c, 'tie').map((t) => t.a.type);
        const tie = ties.includes('start') && ties.includes('stop') ? 'continue' : ties.includes('stop') ? 'stop' : ties.includes('start') ? 'start' : null;
        const arts = [], exprs = [], gliss = [];
        let harmonic = null, arp = false;
        for (const nt of kids(c, 'notations')) {
          for (const tech of kids(nt, 'technical')) {
            const h = kid(tech, 'harmonic');
            if (h) harmonic = { artificial: !!kid(h, 'artificial'), kind: kid(h, 'touching-pitch') ? 'touching' : kid(h, 'base-pitch') ? 'base' : kid(h, 'sounding-pitch') ? 'sounding' : 'natural' };
          }
          if (kid(nt, 'arpeggiate')) arp = true;
          for (const g of [...kids(nt, 'glissando'), ...kids(nt, 'slide')]) gliss.push({ type: g.a.type, number: g.a.number ?? '1', kind: g.n });
          for (const a of kids(nt, 'articulations')) {
            for (const x of a.c) {
              const k = { staccato: 'Staccato', staccatissimo: 'Staccatissimo', spiccato: 'Spiccato', accent: 'Accent', 'strong-accent': 'StrongAccent', 'breath-mark': 'BreathMark', caesura: 'Caesura', tenuto: 'Tenuto', 'detached-legato': 'Tenuto' }[x.n];
              if (k) arts.push(k);
              // some files have their trills as signs of the music font
              const sign = x.n === 'other-articulation' && { ornamentTrill: 'Trill', ornamentShortTrill: 'InvertedMordent', ornamentMordent: 'Mordent' }[x.a.smufl];
              if (sign) exprs.push({ k: sign });
            }
          }
          for (const o of kids(nt, 'ornaments')) {
            // the accidentals written over (or under) an ornament are those of its other note
            const by = { above: null, below: null };
            for (const x of kids(o, 'accidental-mark')) {
              const alter = { sharp: 1, natural: 0, flat: -1, 'double-sharp': 2, 'flat-flat': -2, 'sharp-sharp': 2 }[x.t.trim()], under = x.a.placement === 'below';
              if (alter != null) by[under ? 'below' : 'above'] = neighbour(under ? -1 : 1, alter);
            }
            const signs = exprs.length;
            for (const x of o.c) {
              if (x.n === 'trill-mark') exprs.push({ k: 'Trill' });
              else if (x.n === 'wavy-line') {
                // a line goes on from its trill; one with no sign before it is a trill as well
                if (x.a.type === 'start' && !kid(o, 'trill-mark') && !kid(o, 'tremolo')) exprs.push({ k: 'Trill' });
                if (x.a.type !== 'continue') exprs.push({ k: x.a.type === 'start' ? 'LineStart' : 'LineStop' });
              } else if (x.n === 'tremolo' && ['start', 'stop'].includes(x.a.type)) exprs.push({ k: 'Alternate', type: x.a.type, marks: +(x.t.trim() || 3) });
              else if (['mordent', 'inverted-mordent', 'turn', 'inverted-turn', 'delayed-turn', 'delayed-inverted-turn'].includes(x.n)) exprs.push({ k: { mordent: 'Mordent', 'inverted-mordent': 'InvertedMordent', turn: 'Turn', 'inverted-turn': 'InvertedTurn', 'delayed-turn': 'DelayedTurn', 'delayed-inverted-turn': 'DelayedInvertedTurn' }[x.n] });
              else if (x.n === 'tremolo' && (x.a.type ?? 'single') === 'single') exprs.push({ k: 'Tremolo', marks: +(x.t.trim() || 3) });
            }
            for (const e of exprs.slice(signs)) if (by.above != null || by.below != null) Object.assign(e, { up: by.above, down: by.below });
          }
          for (const f of kids(nt, 'fermata')) if (f) exprs.push({ k: 'Fermata' });
          for (const s of kids(nt, 'slur')) if (['start', 'stop', 'continue'].includes(s.a.type)) slurEvents.push({ type: s.a.type, number: s.a.number ?? null });
        }
        chordBuf.push({ cur: at, dur, grace, voice, midi, name, unpitched: !!unp, tie, arts, exprs, lyric, cue: !!kid(c, 'cue'), instrumentId: kid(c, 'instrument')?.a.id ?? null, harmonic, arp, gliss, trans: trans.chrom, staff: txt(c, 'staff') ?? '1' });
        if (!isChord) cur += dur;
      } else if (c.n === 'backup') {
        cur -= ticks(c, 'duration');
      } else if (c.n === 'forward') {
        cur += ticks(c, 'duration');
      } else if (c.n === 'direction' || c.n === 'sound') {
        const dOff = ticks(c, 'offset');
        const off = mOff + cur + dOff;
        // the tempo the score plays at, in quarter notes per minute, whatever its printed mark says
        const snd = c.n === 'sound' ? c : kid(c, 'sound');
        if (snd && +snd.a.tempo > 0) part.sounds.push({ off, tempo: +snd.a.tempo });
        // jumps: da capo, dal segno, to coda and fine, as the score's playback takes them (playOrder)
        if (snd) {
          for (const k of ['segno', 'coda', 'dalsegno', 'tocoda']) if (snd.a[k] != null) measure.jump[k] = snd.a[k];
          if (snd.a.dacapo === 'yes') measure.jump.dacapo = true;
          if (snd.a.fine != null) measure.jump.fine = true;
        }
        for (const dt of kids(c, 'direction-type')) {
          for (const x of dt.c) {
            if (x.n === 'words' && x.t.trim()) {
              lastWord = { off, content: x.t };
              part.words.push(lastWord);
              Object.assign(measure.jump, jumpWords(x.t));
            } else if (x.n === 'segno') measure.jump.segno ??= '';
            else if (x.n === 'coda') measure.jump.coda ??= '';
            else if (x.n === 'dynamics') {
              for (const d of x.c) part.dyns.push({ off, value: d.n === 'other-dynamics' ? d.t : d.n });
            } else if (x.n === 'wedge') {
              const id = `${x.a.number ?? 1}|${txt(c, 'staff') ?? 1}`, cls = { crescendo: 'Crescendo', diminuendo: 'Diminuendo' }[x.a.type];
              if (cls) {
                if (openWedges.has(id)) close(openWedges, id, off); // the one before it was left open
                openWedges.set(id, { cls, from: off });
              } else if (x.a.type === 'stop') close(openWedges, id, off);
            } else if (x.n === 'dashes') {
              const id = `${x.a.number ?? 1}|${txt(c, 'staff') ?? 1}`, cls = lastWord?.off === off ? hairpinWord(lastWord.content) : null;
              if (x.a.type === 'start' && cls) openDashes.set(id, { cls, from: off, word: lastWord });
              else if (x.a.type === 'stop' && openDashes.has(id)) close(openDashes, id, off);
            } else if (x.n === 'pedal') {
              // sustain pedal marks: start presses, change lifts and presses again, stop lifts (sostenuto is ignored)
              const k = { start: 'P', change: 'P', resume: 'P', stop: 'U', discontinue: 'U' }[x.a.type];
              if (k && x.a.sostenuto !== 'yes') part.pedal.push({ off, type: k });
            } else if (x.n === 'metronome') {
              const units = { breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 };
              const bu = txt(x, 'beat-unit');
              let ref = units[bu] ?? 1;
              let add = ref / 2;
              for (let k = 0; k < kids(x, 'beat-unit-dot').length; k++, add /= 2) ref += add;
              const pm = parseFloat(txt(x, 'per-minute'));
              if (pm > 0) part.metros.push({ off, number: pm, referent: ref });
            }
          }
        }
      } else if (c.n === 'barline') {
        const rep = kid(c, 'repeat');
        if (rep?.a.direction === 'forward') measure.forward = true;
        if (rep?.a.direction === 'backward') {
          measure.backward = true;
          measure.times = rep.a.times ? +rep.a.times : null;
        }
        if (!rep && txt(c, 'bar-style') === 'light-heavy' && c.a.location !== 'left') measure.final = true;
        const end = kid(c, 'ending');
        if (end) measure.endings.push({ numbers: String(end.a.number ?? '1').split(/[,\s]+/).filter(Boolean).map(Number), type: end.a.type });
      }
    }
    flushChord();
    measure.length = lengths[barIdx];
    measure.meter = meter;
    const end = mOff + measure.length;
    for (const el of mNotes) if (el.off < end && el.off + el.dur > end) el.dur = end - el.off; // a hair too long
    // by time, grace notes first, then voice by voice, as read
    mNotes.sort((a, b) => a.off - b.off || (a.grace ? 0 : 1) - (b.grace ? 0 : 1) || voiceOrder.get(a.voice) - voiceOrder.get(b.voice) || a.seq - b.seq);
    part.notes.push(...mNotes);
    part.measures.push(measure);
    mOff += measure.length;
  }
  slurred(part.notes, slurs);
  return part;
}

// A slur joins every note after its first to the one before. Its first and last note say which voice it is in; the small
// notes before a note are its own affair.
function slurred(notes, slurs) {
  const voices = new Map();
  for (const n of notes) if (!n.grace) (voices.get(n.voice) ?? voices.set(n.voice, []).get(n.voice)).push(n);
  for (const [from, to] of slurs) {
    const line = voices.get(from.voice) ?? [];
    let lo = 0, hi = line.length; // the first note after the slur's first
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (line[mid].off <= from.off) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < line.length && line[i].off <= to.off; i++) line[i].slurred = true;
    if (to.off > from.off && !to.grace) to.slurred = true;
  }
}
/** Where a word over the staff says to go on from, or to: "D.C. al Fine", "Dal Segno", "To Coda", "Coda", "Fine". */
export function jumpWords(text) {
  const w = text.trim();
  if (/(^|[\s(])(d\.\s*c\.|d\.?c\.?(?=\s+al\b)|da\s+capo)/i.test(w)) return { dacapoWord: true };
  if (/(^|[\s(])(d\.\s*s\.|d\.?s\.?(?=\s+al\b)|dal\s+segno)/i.test(w)) return { dalsegnoWord: true };
  if (/^(to|da)\s+coda\b/i.test(w)) return { tocodaWord: true };
  if (/^coda\.?$/i.test(w)) return { codaWord: true };
  return /^fine\.?$/i.test(w) ? { fine: true } : {};
}
/** The hairpin a word stands for: "cresc.", "dim.", "poco a poco decresc." ... */
function hairpinWord(text) {
  const c = norm(text);
  return / (cresc|crescendo|cr) /.test(c) ? 'Crescendo' : / (dim|dimin|diminuendo|decresc|decrescendo|smorz|morendo|calando) /.test(c) ? 'Diminuendo' : null;
}

/**
 * The ending each bar is in, or nothing: { from, to, numbers, group: { numbers, to } }, a group being the endings of one
 * section. Brackets are often drawn carelessly, so they are read as a player reads them: one shorter than its ending lasts
 * to the repeat sign before the next one, one in two pieces is one, one left open ends where a new section begins; one with
 * no number that turns back is the first, and the next one the second; and a number nobody has (1, 3) is the next one's.
 */
function endingsOf(measures) {
  const endings = [], starts = (k) => measures[k]?.endings.find((e) => e.type === 'start'), n = measures.length;
  for (let k = 0; k < n; k++) {
    if (!starts(k)) continue;
    let to = k, turn = k, { numbers } = starts(k);
    while (to < n - 1 && !starts(to + 1) && !measures[to + 1].forward && !measures[to].endings.some((e) => e.type === 'stop' || e.type === 'discontinue')) to++;
    while (turn < n - 1 && !measures[turn].backward && !starts(turn + 1) && !measures[turn + 1].forward) turn++;
    if (measures[turn].backward && starts(turn + 1)?.numbers.some((x) => x > Math.max(...numbers))) to = Math.max(to, turn);
    const near = endings[k - 1], next = Math.max(0, ...(near?.group.numbers ?? [])) + 1, bare = !numbers.length;
    if (bare && (measures[to].backward || near?.bare)) numbers = [next];
    const again = near && !bare && `${near.numbers}` === `${numbers}`;
    const group = near && (again || !numbers.some((x) => near.group.numbers.includes(x))) ? near.group : { numbers: [], all: [] }, e = again ? near : { from: k, numbers, group, bare };
    if (!again) group.all.push(e);
    group.numbers.push(...numbers);
    e.to = group.to = to;
    for (; k <= to; k++) endings[k] = e;
    k = to;
  }
  for (const group of new Set(endings.flatMap((e) => (e ? [e.group] : [])))) {
    for (let x = Math.max(0, ...group.numbers) - 1; x > 0; x--) {
      if (!group.numbers.includes(x)) group.all.find((e) => e.numbers.includes(x + 1)).numbers = [x, ...group.all.find((e) => e.numbers.includes(x + 1)).numbers];
    }
  }
  return endings;
}

/**
 * The order a performance plays the written measures in: repeats, endings and jumps written out. A repeated section is
 * played as often as its sign says (twice), and on to the highest number over its endings; one with no sign at its start
 * begins where the one before it ended. One file may hold several movements, or verses that come back to one refrain: a
 * D.C. goes back to the start of its own movement, and what follows it is played when it has come to its Fine. Where no
 * Fine is written, that is the first final barline.
 */
export function playOrder(measures) {
  const order = [];
  let i = 0, start = 0, pass = 1, guard = 0, opened = -1, signed = false; // `signed`: `start` is at a sign that no repeat has come back to
  // jumps: 0 before a D.C. or D.S., 1 after it (repeats are not taken again, Fine ends the piece, To Coda jumps), 2 in
  // the coda; `from` is the bar the jump left, `fine` the bar it ends on, and `floor` where the music since the last
  // finished jump began
  let phase = 0, from = 0, fine = -1, floor = 0;
  const renumbered = measures.map((m, k) => k > 0 && !m.suffix && m.number <= 1 && m.number < measures[k - 1].number);
  const begins = measures.map((m, k) => k === 0 || renumbered[k] || !!measures[k - 1].final); // after a final barline too
  const has = (m, key, name) => m.jump?.[key] != null && (name === undefined || m.jump[key] === name);
  // the sign to go back to is the last one before, the coda the next one after
  const find = (key, name) => {
    for (const want of [name, undefined]) {
      const k = key === 'coda' ? measures.findIndex((m, x) => x > i && has(m, key, want)) : measures.findLastIndex((m, x) => x <= i && has(m, key, want));
      if (k >= 0) return k;
    }
    return -1;
  };
  const marked = (m) => m.jump?.fine || m.jump?.tocoda != null, back = (k) => {
    while (k > 0 && !begins[k]) k--;
    return k;
  };
  // a D.C.: to the start of the movement that has its Fine (or its sign to the coda). That may be the minuet before this
  // trio, and without those signs it is, unless this movement has bar numbers of its own
  const capo = () => {
    const sign = measures.findLastIndex((m, k) => k <= i && k >= floor && marked(m)), here = back(i);
    if (sign >= 0) return back(sign);
    return here > floor && !renumbered[here] ? Math.max(floor, back(here - 1)) : here;
  };
  const endings = endingsOf(measures);
  const goOn = (at) => {
    [phase, pass, i, start, floor, signed] = [0, 1, at, at, at, false];
  };
  while (i < measures.length && guard++ < 100000) {
    const m = measures[i];
    if (phase === 2 && begins[i] && order.at(-1) === i - 1) goOn(i); // the coda is over, and another movement begins
    // a repeat goes back to its sign, or to where its movement began (a thick bar line within a repeat begins none)
    if (!phase && begins[i] && order.at(-1) === i - 1 && (renumbered[i] || !signed)) [start, pass, signed] = [i, 1, false];
    if (m.forward && !phase) [start, signed] = [i, true];
    // an ending whose numbers do not include this pass is skipped; after a jump, every ending but the last of its group
    const end = endings[i];
    if (end?.from === i && (phase ? end.to < end.group.to : !end.numbers.includes(pass))) {
      i = end.to + 1;
      if (!phase && end.to >= end.group.to) [start, pass, signed] = [i, 1, false]; // the last of them: the repeat is over, bracket or not
      continue;
    }
    order.push(i);
    const jm = m.jump ?? {};
    if (phase === 1 && (jm.fine || i === fine)) {
      goOn(from + 1);
      continue;
    }
    if (phase === 1 && jm.tocoda != null) {
      const c = find('coda', jm.tocoda);
      if (c > i) {
        phase = 2;
        i = c;
        continue;
      }
    }
    if (phase === 1 && i === from) { // no Fine and no coda: played through, and on
      goOn(i + 1);
      continue;
    }
    if (!phase && (m.backward || end?.group.to === i)) {
      if (m.backward && pass < Math.max(m.times ?? 2, ...(end?.group.numbers ?? []))) {
        pass++;
        i = start;
        continue;
      }
      // a last ending may open the next repeat itself, and is its first bar each time round
      const opens = !m.backward && start >= end.from;
      if (!opens || opened !== start) pass = 1;
      if (opens) opened = start;
      else [start, signed] = [i + 1, false];
    }
    if (!phase && (jm.dacapo || jm.dalsegno != null)) {
      const to = jm.dacapo ? capo() : find('segno', jm.dalsegno);
      if (to >= 0 && to <= i) {
        const span = measures.slice(to, i), close = span.some(marked) ? -1 : span.findIndex((x) => x.final);
        [phase, pass, from, fine, i] = [1, 1, i, close < 0 ? -1 : to + close, to];
        continue;
      }
    }
    i++;
  }
  return order;
}

// ---------------------------------------------------------------------------------------------------------------
// The importer
// ---------------------------------------------------------------------------------------------------------------
function norm(s) {
  s = (s ?? '').normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ');
  return ` ${s.trim()} `;
}
function bestAlias(name, table) {
  const n = norm(name);
  let best = [null, null];
  for (const [key, aliases] of Object.entries(table)) {
    for (const a of aliases) {
      const na = norm(a);
      if (na.trim() && n.includes(na) && (best[1] === null || na.length > best[1].length)) best = [key, na];
    }
  }
  return best;
}

/** The key an instrument's name gives ("Horn in F", "B♭ Clarinet 2", "Trompete in Es"), as written, or null. */
function keyIn(name) {
  const s = name.normalize('NFKC').replace(/♭|-flat\b|\s+flat\b/gi, 'b').replace(/♯|-sharp\b|\s+sharp\b/gi, '#');
  return (/\b(?:in|en)\s+([A-H](?:[b#]|e?s|is)?)(?![A-Za-z])/.exec(s) ?? /(?:^|[\s(])([A-H][b#]?)\s+(?=[A-Za-z])/.exec(s))?.[1] ?? null;
}
/** Whether a name says how strings play, but not which: "Pizzicato Strings". */
const anyStrings = (name) => / (strings|pizz\w*|trem\w*|arco) /.test(norm(name)) && !/ (viol\w*|vla|vc|cell\w*|bass\w*|contra\w*|kontra\w*) /.test(norm(name));
// what an instrument usually sounds from its written notes, in semitones; any other: as written
const USUAL = { soprano_sax: [-2], alto_sax: [-9], tenor_sax: [-14, -2], baritone_sax: [-21, -9], clarinet: [-2, -3, 3], bass_clarinet: [-14, -2], english_horn: [-7], horn: [-7], cornet: [-2], trumpet: [-2], euphonium: [-14, -2], piccolo: [12], recorder: [12], basses: [-12], contrabassoon: [-12], celesta: [12], glockenspiel: [24], xylophone: [12] };

// General MIDI's instrument names (programs 0 to 79, without their numbers and qualifiers), and a few section words:
// an ABC voice named after one plays the preset its program does (abc.mjs). The newest games named voices "Acoustic
// Bass" and "Brass", and both played the piano.
const GM_NAMES = Object.fromEntries([...'acoustic grand piano|bright acoustic piano|electric grand piano|honky tonk piano|electric piano|electric piano|harpsichord|clavinet|celesta|glockenspiel|music box|vibraphone|marimba|xylophone|tubular bells|dulcimer|drawbar organ|percussive organ|rock organ|church organ|reed organ|accordion|harmonica|tango accordion|acoustic guitar|acoustic guitar|electric guitar|electric guitar|electric guitar|overdriven guitar|distortion guitar|guitar harmonics|acoustic bass|electric bass|electric bass|fretless bass|slap bass|slap bass|synth bass|synth bass|violin|viola|cello|contrabass|tremolo strings|pizzicato strings|orchestral harp|timpani|string ensemble|string ensemble|synth strings|synth strings|choir aahs|voice oohs|synth voice|orchestra hit|trumpet|trombone|tuba|muted trumpet|french horn|brass section|synth brass|synth brass|soprano sax|alto sax|tenor sax|baritone sax|oboe|english horn|bassoon|clarinet|piccolo|flute|recorder|pan flute|blown bottle|shakuhachi|whistle|ocarina'.split('|').entries()].map(([p, n]) => [n, p]).reverse().concat([['strings', 48], ['brass', 61], ['upright bass', 32]]));

/** The preset a General MIDI instrument name in `name` plays ('Acoustic Bass': electric_bass), or null. */
export function gmPreset(name) {
  const [n] = bestAlias(name, Object.fromEntries(Object.keys(GM_NAMES).map((k) => [k, [k]])));
  if (n == null) return null;
  // an acoustic (upright) bass is plucked: the double basses pizzicato, not the electric bass its program plays
  if (GM_NAMES[n] === 32) return 'basses_pizz';
  return Object.keys(INST).find((k) => INST[k].gm.includes(GM_NAMES[n])) ?? null;
}

/**
 * Choose a preset for a part from its names, MusicXML sound ID and General MIDI program: [preset, kit token, how].
 * `pitches`: how many different ones it has.
 */
export function mapPart(names, sound, program, unpitchedFrac, hasVoices, partName = null, sings = false, pitches = 1) {
  sound = (sound ?? '').toLowerCase();
  let bySound = null;
  for (const [key, p] of Object.entries(INST)) {
    for (const sd of p.sounds) if (sound.startsWith(sd) && (bySound === null || sd.length > bySound[1])) bySound = [key, sd.length, sd];
  }
  const kitSound = ['drum', 'metal', 'wood'].includes(sound.split('.')[0]) && (bySound === null || INST[bySound[0]].family !== 'percussion');
  if (unpitchedFrac > 0.5 || (kitSound && unpitchedFrac > 0)) {
    let [tok] = bestAlias(names, Object.fromEntries(Object.entries(PRESETS.percussion).map(([k, v]) => [k, v.aliases])));
    let how = 'name';
    if (!tok) {
      let best = null;
      for (const [k, v] of Object.entries(PRESETS.percussion)) for (const sd of v.sounds) if (sound.startsWith(sd) && (best === null || sd.length > best[1])) best = [k, sd.length];
      [tok, how] = best ? [best[0], 'sound'] : ['sd', 'default'];
    }
    return ['percussion', tok, `unpitched percussion, ${how}`];
  }
  let [byName, alias] = bestAlias(names, Object.fromEntries(Object.entries(INST).map(([k, p]) => [k, p.aliases])));
  // "Violins", "Horns", "Flutes": a plural matches its singular when nothing else did
  if (!byName) [byName, alias] = bestAlias(norm(names).replace(/([a-z]{3,})(?:es|s)\b/g, (w, st) => (/(ss|ch|sh|x)$/.test(st) ? st : w.endsWith('es') && !/[aeiou]s$/.test(st + 'e') ? st + 'e' : st)), Object.fromEntries(Object.entries(INST).map(([k, p]) => [k, p.aliases])));
  let key, how;
  if (bySound && byName && INST[byName].family === INST[bySound[0]].family && byName !== bySound[0]) [key, how] = [byName, `name '${alias.trim()}' (sound ${sound})`];
  else if (bySound) [key, how] = [bySound[0], `sound ${sound}`];
  else if (byName) [key, how] = [byName, `name '${alias.trim()}'`];
  else {
    // "Castanets", "Side drum": a drum by its full name, though its staff is written at a pitch. A staff of many pitches is
    // a tune (a game console's "Triangle" is its bass)
    const [drum] = pitches > 2 ? [null] : bestAlias(names, Object.fromEntries(Object.entries(PRESETS.percussion).map(([k, v]) => [k, v.aliases.filter((a) => a.length > 4)])));
    if (drum) return ['percussion', drum, 'percussion by name'];
    key = Object.keys(INST).find((k) => program != null && INST[k].gm.includes(program)) ?? null;
    how = key ? `GM program ${program}` : 'no match: piano';
    if (!key && norm(names).split(' ').every((w) => !w || /^basso?$/.test(w))) [key, how] = ['basses', "name 'bass'"]; // the bass line of an old score, or a double bass
    key ??= 'piano';
  }
  const bare = norm(names).trim();
  if (key === 'basses' && hasVoices && ['bass', 'basses', 'basso', 'bassi'].includes(bare)) key = 'bass_choir';
  if (key === 'alto_choir' && !hasVoices) key = 'violas';
  // a choir staff named by its voice alone sings that voice: "Bass." is not a soprano for its MIDI program (Choir
  // Aahs); and a staff with words of its own that is named so sings, not a viola ("Alto"), bass or piano
  const VOICE = { bass: 'bass_choir', basso: 'bass_choir', bassi: 'bass_choir', basse: 'bass_choir', alto: 'alto_choir', alti: 'alto_choir', contralto: 'alto_choir', tenor: 'tenor_choir', tenore: 'tenor_choir', tenori: 'tenor_choir', soprano: 'soprano_choir', soprani: 'soprano_choir' };
  const staff = norm(partName ?? names).trim().replace(/ (i{1,3}|iv|\d)$/, ''); // "Bass II" is a bass
  if (VOICE[staff] && (/_choir$/.test(key) || (sings && ['violas', 'basses', 'piano'].includes(key)))) key = VOICE[staff];
  // "Trombone 3 and Tuba" on a staff the file gives to a tuba
  if (/ (and|und|et|e) /.test(norm(partName)) && !bySound && names !== partName) {
    const [own] = bestAlias(names.slice(partName.length, names.length - partName.length), Object.fromEntries(Object.entries(INST).map(([k, p]) => [k, p.aliases])));
    if (own && own !== key && INST[own].family === INST[key].family && bestAlias(partName, { [own]: INST[own].aliases })[0]) [key, how] = [own, 'the second of two names'];
  }
  if (norm(names).includes(' solo ')) {
    key = { violins: 'violin_solo', violas: 'viola_solo', cellos: 'cello_solo', basses: 'contrabass_solo', soprano_choir: 'soprano_voice', alto_choir: 'alto_voice', tenor_choir: 'tenor_voice', bass_choir: 'bass_voice' }[key] ?? key;
  }
  return [key, null, how];
}

// One player where a score means one: a soloist has a body and a vibrato of their own, which a section blurs
const SOLOIST = { violins: 'violin_solo', violas: 'viola_solo', cellos: 'cello_solo', basses: 'contrabass_solo' };
const CHAMBER = /\b(string )?(trio|quartet|quintet|sextet|septet|octet|quartett|quintett|sextett|quatuor|quintette|quartetto|quintetto|sonata|sonate|partita|duo|duet)s?\b/i;
const MANY = /\b(violins|violini|violinen|violons|geigen|violas|viole|bratschen|altos|cellos|celli|violoncelli|violoncelles|celles|basses|contrabasses|contrabassi|bassi|kontrabässe|contrebasses|strings|streicher|cordes|archi)\b/i;
/**
 * Whether each string part of a score is one player: none is named in the plural ("Violins"), and either the title names
 * a chamber group and there are few others, or there is no more than one part for each kind of string beside keyboards,
 * plucked strings and single voices.
 */
function chamber(plan, title) {
  const bowed = plan.filter((pl) => SOLOIST[pl.key]), others = plan.filter((pl) => !SOLOIST[pl.key]);
  if (!bowed.length || bowed.some((pl) => MANY.test(`${pl.part.name} ${pl.part.instName}`)) || others.some((pl) => ['brass', 'percussion'].includes(pl.fam) || /_choir$/.test(pl.key))) return false;
  // (the trio of a "Menuetto and Trio" is not three players)
  if (!/orch|sinfon|symphon|concert/i.test(title ?? '') && CHAMBER.test((title ?? '').replace(/\b(men?uet\w*|minuet\w*|scherzo|march\w*|marsch|rag|waltz|walzer)\b[^\w]*(and|und|et|e|&|mit|with)?[^\w]*trio\b/gi, ''))) return others.length <= 4;
  return bowed.length <= 3 && new Set(bowed.map((pl) => pl.key)).size === bowed.length && others.every((pl) => pl.fam === 'keyboards' || /guitar|_voice$/.test(pl.key));
}

// where a family is written on two staves, what plays the lower one
const LOW = { violins: 'cellos', trumpet: 'trombone', cornet: 'trombone', flute: 'bassoon', clarinet: 'bass_clarinet', oboe: 'bassoon', soprano_choir: 'bass_choir' };
const spaced = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
// two players on one staff by its name: "Flutes 1.2", "Corni III e IV", "3y4 Trompas", "Corno 1o e 2o" (but "Horn III" is one)
const TWO_PLAYERS = (() => {
  const and = '\\s*([.,&+/-]|y|e|et|u|and|und)\\s*', nth = '(st|nd|rd|th|er|[ao.º°ª])?';
  return new RegExp(`(?<![\\w.])(1${nth}${and}2|3${nth}${and}4|i${and}ii|i\\s+ii|iii${and}iv|iii\\s+iv)(?!\\w*\\d)`, 'i');
})();
const TRANSPOSE = "write a number of semitones, or a list of { bars: '5-12', beat: 3, notes: 'F', by: 1, cut: true }";
/** What an option says of a part, by the part's name or its instrument's: `{ Timpani: -5 }`. */
function saidOf(part, said) {
  const by = (name) => name != null && Object.entries(said ?? {}).find(([k]) => spaced(k) === spaced(name))?.[1];
  return by(part.name) || by(part.instName) || undefined;
}

/**
 * A part whose player changes instrument, as one part for each: a flute part that takes up the piccolo, an oboe that
 * turns to the English horn. The file names the instrument of every note. A percussion staff is read note by note as it
 * is, and a part whose instruments all play one preset (a horn in F, then in E) stays whole.
 */
function byInstrument(p, opt) {
  const ids = Object.keys(p.instruments ?? {});
  const [whole] = p.preset || saidOf(p, opt.instruments) || !p.notes.some((n) => n.staff > 1) ? [] : mapPart([p.name, p.instName, p.name].filter(Boolean).join(' '), p.instSound, p.program, 0, false), deep = LOW[whole];
  if (deep && p.notes.some((n) => n.staff > 1 && n.pitches?.[0] < INST[whole].range[0] - 5)) {
    return [{ ...p, notes: p.notes.filter((n) => !(n.staff > 1)) }, { ...p, name: `${p.name} (low)`, preset: deep, notes: p.notes.filter((n) => n.staff > 1) }];
  }
  if (ids.length < 2 || p.preset || saidOf(p, opt.instruments) || p.notes.some((n) => n.unpitched)) return [p];
  // "Pizzicato Strings" on a cello staff are the cellos, not the violins that MIDI's string programs play
  const [main] = mapPart([p.name, p.instName, p.name].filter(Boolean).join(' '), p.instSound, p.program, 0, false), strings = { ...Object.fromEntries(Object.entries(SOLOIST).map(([k, v]) => [v, k])), violins: 'violins', violas: 'violas', cellos: 'cellos', basses: 'basses' }[main];
  const key = Object.fromEntries(ids.map((id) => {
    const { name, sound, program } = p.instruments[id];
    return [id, strings && anyStrings(name) ? [/ pizz/.test(norm(name)) ? `${strings}_pizz` : main, null, 'its own strings'] : mapPart(name, sound, program, 0, true)];
  })), first = ids[0];
  const known = ids.filter((id) => !/^no match/.test(key[id][2]) && key[id][0] !== 'percussion');
  if (known.length < ids.length || new Set(known.map((id) => key[id][0])).size < 2) return [p];
  const groups = new Map();
  for (const n of p.notes) {
    const id = key[n.instrumentId] ? n.instrumentId : first, k = key[id][0];
    if (!groups.has(k)) groups.set(k, { ...p, name: groups.size ? `${p.name} (${p.instruments[id].name})` : p.name, instName: p.instruments[id].name, instSound: null, program: null, preset: k, notes: [] });
    groups.get(k).notes.push(n);
  }
  return groups.size > 1 ? [...groups.values()] : [p];
}

/**
 * Cellos and double basses on one staff ("Violoncello e Basso", or "Bassi" where a score has no other low strings), as
 * scores had them until about 1800: both play it, the basses an octave lower. Adds the one the file does not have.
 */
function lowStrings(chosen, title) {
  const low = chosen.filter((c) => /^(cellos|basses)$/.test(c.key)), c = low[0], said = [], violins = chosen.filter((x) => x.key === 'violins');
  if (low.length !== 1 || !violins.length) return said;
  const name = norm(c.p.name), both = / (violoncell\w*|cell\w*|vc|vlc) .*\b(contrabass\w*|cb|kontrab\w*|contreb\w*) /.test(name) || /(violoncell|\bcell|\bvc|\bvlc)[^\s,;/&+]*\s*([,;/&+]|\b(e|ed|et|und|and|u)\b)\s*bass(?!oon)/i.test(String(c.p.name));
  if (!both && !/^ (bass[oi]|bass[oi] continuo|continuo|basso e \w+) $/.test(name)) return said;
  // the staff sounds as the basses do already: it says so, or it goes below a cello's lowest string
  const down = c.p.notes.some((n) => n.trans === -12 || n.pitches?.[0] < INST.cellos.range[0] - 2) && !both;
  // in a sonata the bass line is one cello's
  if (!both && (CHAMBER.test(title) || violins.length < 2 && !MANY.test(`${violins[0].p.name} ${violins[0].p.instName}`))) {
    if (!down) c.key = 'cellos';
    return said;
  }
  const other = { ...c.p, name: down ? 'Violoncello' : 'Contrabasso', instName: null, notes: c.p.notes.map((n) => (n.rest ? n : { ...n, pitches: [...n.pitches], names: [...n.names] })) };
  for (const n of other.notes) if (!n.rest) move(n, down ? 12 : -12);
  if (!down) c.key = 'cellos';
  chosen.splice(chosen.indexOf(c) + (down ? 0 : 1), 0, { p: other, names: other.name, key: down ? 'cellos' : 'basses', tok: null, how: 'the same staff' });
  said.push(`${String(c.p.name).trim().replace(/\s+/g, ' ')}: cellos and double basses, an octave apart`);
  return said;
}

const shifted = (name, octaves) => name.replace(/-?\d+$/, (o) => +o + octaves);
// A key moved by semitones, in fifths (six flats to five sharps), and the letters that a note in it moves by
const keyMoved = (fifths, by) => ((((fifths + 7 * by + 6) % 12) + 12) % 12) - 6;
const lettersMoved = (fifths, by) => 4 * fifths + (7 * (by - 7 * fifths)) / 12;
/** A note's name after a move: by `letters`, or else as the key has it, by an accidental on its own letter, or the nearest one. */
function respelt(name, by, midi, letters = null, fifths = 0) {
  const at = STEPS.indexOf(name?.[0] ?? '?');
  const spelt = (d, most) => {
    const step = STEPS[(((at + d) % 7) + 7) % 7], octave = Math.round((midi - STEP_PC[step]) / 12) - 1, alter = midi - ((octave + 1) * 12 + STEP_PC[step]);
    return Math.abs(alter) <= most ? pitchName(step, alter, octave) : null;
  };
  if (at < 0) return midiName(midi);
  if (letters != null) return spelt(letters, 2) ?? midiName(midi);
  const own = [...STEPS].findIndex((x) => (STEP_PC[x] + inKey(fifths, x) - midi) % 12 === 0);
  if (own >= 0) return spelt(own - at, 1);
  return (Math.abs(by) === 1 && spelt(0, 1)) || (spelt(lettersMoved(keyMoved(0, by), by), 1) ?? midiName(midi));
}
/** Moves a chord, or the one note of it that `only` names (a harmonic is one note, however it is written). */
const move = (el, semitones, only = null, letters = null, fifths = 0) => {
  const by = (i) => (only == null || only === i || el.harmonic ? semitones : 0);
  el.pitches = el.pitches.map((m, i) => m + by(i));
  el.names = el.names.map((n, i) => (by(i) % 12 ? respelt(n, by(i), el.pitches[i], letters, fifths) : shifted(n, by(i) / 12)));
  if (el.harmonicParts) el.harmonicParts = el.harmonicParts.map((x) => ({ ...x, midi: x.midi + semitones }));
};
/** The notes of a part as they are struck: each with those it is tied to, [{ el, i }, ...]. */
function struckNotes(part) {
  const tieOf = (el, i) => (el.ties ? el.ties[i] : el.tie), notes = part.notes.filter((el) => !el.rest && !el.unpitched), held = new Map(), chains = [];
  for (const el of [...notes].sort((a, b) => a.off - b.off)) el.pitches.forEach((m, i) => {
    if (el.harmonic && i) return; // (one note, however it is written)
    const tie = tieOf(el, i), key = (off) => `${off}|${m}`, here = held.get(key(el.off)) ?? [];
    const before = /^(stop|continue)$/.test(tie ?? '') && !el.grace ? here.find((c) => c.at(-1).el.voice === el.voice) ?? here[0] : null, chain = before ?? [];
    if (before) held.set(key(el.off), here.filter((c) => c !== before));
    else chains.push(chain);
    chain.push({ el, i });
    if (/^(start|continue)$/.test(tie ?? '') && !el.grace) (held.get(key(el.off + el.dur)) ?? held.set(key(el.off + el.dur), []).get(key(el.off + el.dur))).push(chain);
  });
  return chains;
}
// An alto flute or a bass oboe plays the preset of its smaller sibling, which does not have its low notes, and so does a
// viola da gamba. By the names of the part and of what plays this note, in the four languages of scores
const DEEPER = / (alt|alto|alta|altus|alt(flote|floten|klarinette|blockflote|oboe|trompete)\w*|contralto|tenor\w*|bass\w*|baryton|bariton\w*|heckel\w*|flautone|clarone|da caccia|d amore) /, VIOL = / (\w*gamb\w*|bass viols?|basse de viole|violone|pomposa|baryton|lyra) /;
function sibling(p, key, el) {
  const name = norm(`${p.name} ${p.instName ?? ''} ${p.instruments?.[el?.instrumentId]?.name ?? ''}`);
  if (INST[key].family === 'strings') return VIOL.test(name);
  if (/ (sopranino|(contra|kontra|contre)(bass?|alt)\w*) /.test(name)) return !/contra/.test(key);
  if (key === 'flute' && / (in g|in sol|en sol) /.test(name) || key === 'trumpet' && / (piccol\w*|kleine) /.test(name)) return true; // (and one higher)
  return DEEPER.test(name) && !/alto|tenor|bass|contra|^horn$|trombone|tuba|euphonium/.test(key);
}
// A MIDI "Strings" or "Brass" track is a whole choir of instruments on one preset, and may go as low and as high as they do
const ensemble = ({ p, how }) => (p.program >= 44 && p.program <= 55 || p.program >= 61 && p.program <= 63) && (/^GM program/.test(how) || / (strings?|streicher|archi|cordes|brass|winds?|ensemble|choir|section) /.test(norm(p.name)));
/**
 * Notes a score file has in the wrong octave, put where the instrument has them. Transposing parts are the usual place: a
 * horn's bass clef sounds an octave higher in an old score than in a new one, and a trumpet in F sounds a fourth above
 * its notes, not a fifth below. The proof is notes the instrument does not have, so parts of one kind in one
 * transposition are judged, and moved, together. Returns what was moved, in words.
 */
function rightOctaves(plan) {
  const groups = new Map(), said = [];
  plan = plan.filter((c) => INST[c.key].range && !ensemble(c));
  for (const { p, key } of plan) {
    const { family, range } = INST[key];
    if (!(family === 'woodwinds' || family === 'brass' || /^(timpani|glockenspiel)$/.test(key))) continue;
    for (const el of p.notes) {
      if (el.rest || el.unpitched || !el.pitches.length || sibling(p, key, el)) continue;
      const old = el.bass && /^(horn|bass_clarinet)$/.test(key), g = `${key} ${el.trans ?? ''} ${old}`;
      if (!groups.has(g)) groups.set(g, { key, old, trans: el.trans, range, els: [], names: new Set() });
      groups.get(g).els.push(el);
      groups.get(g).names.add(String(p.name).trim());
    }
  }
  for (const { key, old, trans, range: [lo, hi], els, names } of groups.values()) {
    const all = els.flatMap((el) => el.pitches), out = (d) => all.filter((m) => m + d < lo || m + d > hi).length / all.length;
    const under = lo - Math.min(...all), over = Math.max(...all) - hi, low = all.filter((m) => m < lo).length / all.length, high = all.filter((m) => m > hi).length / all.length;
    const mean = all.reduce((a, m) => a + m, 0) / all.length;
    let by = 0;
    if (old) by = under > 1 && low >= 0.1 ? 12 : 0; // a part in the new notation may have a pedal note, or a wrong one
    else if (key === 'horn' && trans > 0) by = -12; // no horn sounds above what is written
    else if (under >= 3 && low >= 0.08 && (low * all.length >= 4 || low >= 0.5) && !/trombone|tuba|euphonium|bagpipe/.test(key)) by = under > 12 && out(24) < out(12) ? 24 : 12;
    else if (over >= 3 && !/sax/.test(key) && high >= (key === 'horn' && trans === 0 && mean > 70 ? 0.02 : 0.15)) by = over > 12 && out(-24) < out(-12) ? -24 : -12;
    else if (key === 'timpani' && high >= 0.15) by = -12;
    if (!by || out(by) > 0.25 * out(0)) continue;
    for (const el of els) move(el, by);
    said.push(`${[...names].join(', ')}: ${old ? 'the notes in the bass clef' : 'the notes'} ${Math.abs(by) / 12} octave${Math.abs(by) > 12 ? 's' : ''} ${by > 0 ? 'up' : 'down'}, onto the instrument`);
  }
  // what is still far off is moved alone: a drum's note to where a drum has it, and a low passage no player can reach
  for (const { p, key } of plan) {
    const { family, range } = INST[key];
    if (!(['woodwinds', 'brass', 'strings'].includes(family) || key === 'timpani') || /trombone|tuba|euphonium|harp|guitar|bagpipe/.test(key)) continue;
    const els = p.notes.filter((el) => !el.rest && !el.unpitched && el.pitches.length && !el.harmonic && !sibling(p, key, el)), low = Math.min(...els.flatMap((el) => el.pitches));
    let n = 0;
    for (const el of els) {
      let by = 0;
      if (low <= range[0] - 5) while (el.pitches[0] + by < range[0]) by += 12;
      if (key === 'timpani') while (el.pitches.at(-1) + by > range[1]) by -= 12;
      if (by) {
        move(el, by);
        n++;
      }
    }
    if (n) said.push(`${String(p.name).trim()}: ${n} note${n > 1 ? 's' : ''} by octaves, onto the instrument`);
  }
  return said;
}

function tempoWord(text, words) {
  const t = norm(text).trim();
  let best = null;
  for (const [w, bpm] of Object.entries(words)) {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${esc}\\b`).test(t) && (best === null || w.length > best[0].length)) best = [w, bpm];
  }
  return best ? best[1] : null;
}

const keyAt = (part, off) => part.keys.reduce((f, k) => (k.off <= off ? k.fifths : f), 0);
/** What a key of so many fifths (sharps above 0, flats below) does to a letter: 1, 0 or -1. */
const inKey = (fifths, step) => (fifths > 0 ? +('FCGDAEB'.indexOf(step) < fifths) : -('BEADGCF'.indexOf(step) < -fifths));
/**
 * The note beside another in its key, for a trill, a turn or a mordent, in semitones: the next letter up (`way` 1) or down,
 * as the key has it. Over an altered note that can be too far (A flat to B natural): then it is a whole tone.
 */
function beside(part, el, midi, way) {
  const m = /^([A-G])([#b]*)(-?\d+)$/.exec(el.names?.[el.pitches.indexOf(midi)] ?? ''), fifths = keyAt(part, el.off);
  let d = 0;
  if (m) {
    const at = STEPS.indexOf(m[1]) + way, step = STEPS[(at + 7) % 7];
    d = (+m[3] + 1 + Math.floor(at / 7)) * 12 + STEP_PC[step] + inKey(fifths, step) - midi;
  } else { // a pitch with no spelling (a MIDI file's): the next note of the scale
    const scale = new Set([...STEPS].map((x) => (STEP_PC[x] + inKey(fifths, x) + 12) % 12));
    for (d = way; !scale.has((((midi + d) % 12) + 12) % 12) && Math.abs(d) < 2; d += way);
  }
  return midi + way * Math.max(1, Math.min(2, d * way));
}

// General MIDI percussion numbers to the orchestra's kit tokens (a staff's instrument with no recognisable name)
export const GM_PERC = { 35: 'bd', 36: 'bd', 41: 'bd', 43: 'bd', 37: 'wb', 38: 'sd', 40: 'sd', 39: 'sd', 45: 'sd', 47: 'sd', 48: 'sd', 50: 'sd', 49: 'cym', 52: 'cym', 57: 'cym', 51: 'scym', 55: 'scym', 59: 'scym', 53: 'tri', 80: 'tri', 81: 'tri', 54: 'tamb', 56: 'cowbell', 76: 'wb', 77: 'wb', 85: 'cast', 83: 'sleigh', 70: 'cast' };
function percToken(inst) {
  if (!inst) return null;
  const [tok] = bestAlias(inst.name, Object.fromEntries(Object.entries(PRESETS.percussion).map(([k, v]) => [k, v.aliases])));
  return tok ?? GM_PERC[inst.unpitched] ?? null;
}
// a shared wind or brass staff: "a 2" (both players), "1." or "2." (one of them)
function playerMarks(part) {
  const out = [];
  for (const w of part.words) {
    const c = w.content.trim().toLowerCase();
    if (/^(a\s*2|zu\s*2|a\s+due|a\s*2\.)$/.test(c)) out.push([w.off, 'a2']);
    else if (/^(1\.?|i\.?|1st|1\. solo|solo)$/.test(c)) out.push([w.off, '1']);
    else if (/^(2\.?|ii\.?|2nd)$/.test(c)) out.push([w.off, '2']);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/**
 * Two-note tremolos written out: two notes (or chords) in turn for the time of both, joined to each other unless they are
 * struck. `stroke(el, marks)`: how long each sounds.
 */
function alternating(notes, joined, stroke) {
  const open = new Map(), pairs = new Map(), second = new Set();
  for (const el of notes) {
    const sign = el.exprs?.find((e) => e.k === 'Alternate');
    if (!sign) continue;
    const a = open.get(el.voice);
    open.delete(el.voice);
    if (sign.type === 'start') open.set(el.voice, el);
    else if (a && a.off + a.dur === el.off) {
      pairs.set(a, [el, sign.marks]);
      second.add(el);
    }
  }
  if (!pairs.size) return notes;
  return notes.flatMap((a) => {
    if (second.has(a)) return [];
    if (!pairs.has(a)) return [a];
    const [b, marks] = pairs.get(a), all = a.dur + b.dur, each = Math.max(1, Math.min(stroke(a, marks), Math.floor(all / 2))), n = 2 * Math.max(1, Math.floor(all / each / 2));
    return Array.from({ length: n }, (_, k) => ({
      ...(k % 2 ? b : a), off: a.off + k * each, dur: k < n - 1 ? each : all - each * (n - 1), exprs: [], tie: null, ties: undefined, gliss: [],
      ...(k ? { arts: [], lyric: null, slurred: joined } : {}),
    }));
  });
}

const ORNAMENTED = /Mordent|Turn|Trill|Line/;
function collectPart(part, family, tok, tpq, opts = {}) {
  const holds = []; // fermatas and caesuras: { on, dur, f }: time held f times as long
  // technique changes from text: pizz./arco, mutes
  const tech = [];
  for (const w of part.words) {
    const c = norm(w.content);
    if (c.includes(' pizz')) tech.push([w.off, 'pizz', true]);
    if (c.includes(' arco ') || c.includes(' col arco')) tech.push([w.off, 'pizz', false]);
    if (/ (con sord|mit dampfer|avec sourdine|sord )/.test(c) && !c.includes('senza') && !c.includes('ohne')) tech.push([w.off, 'sord', true]);
    if (/ (senza sord|ohne dampfer|sans sourdine|via sord)/.test(c)) tech.push([w.off, 'sord', false]);
    // where the bow plays and with what (strings), flutter-tongue (winds and brass); ord. or nat. undoes them
    if (/ (sul pont|sul ponticello|sul ponte|am steg|au chevalet) /.test(c)) tech.push([w.off, 'contact', 'pont']);
    if (/ (sul tasto|flautando|am griffbrett|sur la touche) /.test(c)) tech.push([w.off, 'contact', 'tasto']);
    if (/ col legno /.test(c)) tech.push([w.off, 'legno', true]);
    if (/ (flz|flatt|flatterzunge|flutter tongue|flutter) /.test(c)) tech.push([w.off, 'flz', true]);
    if (/ (ord|ordinario|modo ordinario|nat|naturale|normale|norm|position normale) /.test(c) || c.includes(' arco')) {
      tech.push([w.off, 'contact', null], [w.off, 'legno', false], [w.off, 'flz', false]);
    }
  }
  tech.sort((a, b) => a[0] - b[0]);
  const techAt = (off) => {
    const st = { pizz: false, sord: false, contact: null, legno: false, flz: false };
    for (const [o, k, v] of tech) if (o <= off + tpq / 64) st[k] = v;
    return st;
  };
  const accents = new Set();
  const marks = [];
  for (const d of part.dyns) {
    const v = String(d.value).toLowerCase();
    if (ACCENT_DYN.has(v)) accents.add(d.off);
    const v2 = LEVEL_MAP[v] ?? v;
    if (LEVELS.includes(v2)) marks.push([d.off, v2]);
  }
  for (const w of part.words) {
    const c = norm(w.content), hairpin = w.spanned ? null : hairpinWord(w.content); // (one with dashes is among the wedges)
    if (hairpin) marks.push([w.off, hairpin === 'Crescendo' ? '<' : '>']);
    // a level given in words counts too: "sempre pp e senza sordino", "subito f"; and on a keyboard "p dolce", where
    // another instrument's "F" may be its key
    const said = / (ppp|pp|mp|mf|ff|fff) /.exec(c) ?? / (?:sempre|sub|subito|molto|piu|poco) (p|f) /.exec(c) ?? (opts.voices && /^ (p|f) /.exec(c));
    if (said) marks.push([w.off, said[1]]);
  }
  for (const { cls, from, to } of part.wedges) {
    marks.push([from, cls === 'Crescendo' ? '<' : '>']);
    // where it closes, for dynamics read within the bar (opts.inBar): ')<' or ')>'
    if (opts.inBar) marks.push([to, cls === 'Crescendo' ? ')<' : ')>']);
  }
  marks.sort((a, b) => a[0] - b[0]);

  const out = [];
  let pend = [];
  const pitched = tok === null;
  const sung = family === 'voices';
  let vowel = sung ? 'a' : null;
  // what goes on in each pitch, or on each drum: { rec, end, kind: 'plain', 'roll' or 'trill', over: its marks have ended }
  // a breath mark takes the end of its note (up to an eighth) for the breath; a caesura also stops the music there
  const breathOf = (el, dur) => {
    const stops = el.arts.includes('Caesura'), cut = stops || el.arts.includes('BreathMark') ? Math.min(Math.floor(dur / 4), tpq / 2) : 0;
    return [cut, stops && cut > 0];
  };
  const openTies = new Map(); // (a pitch may be held by two voices of the part at once)
  const tie = (string, held) => {
    held.rec.tiedOut = true; // (until the note it is tied to comes)
    (openTies.get(string) ?? openTies.set(string, []).get(string)).push(held);
  };
  const tieOf = (string, on, voice) => {
    const here = (openTies.get(string) ?? []).filter((t) => t.end >= on), at = here.filter((t) => t.end === on), held = at.find((t) => t.voice === voice) ?? at[0];
    openTies.set(string, here.filter((t) => t !== held));
    return held;
  };
  const openGliss = new Map();
  // the notes of a trill or a fast tremolo, as quick as players play them whatever the tempo: about twelve a second
  const quick = (off) => {
    const quarter = 60 / (opts.bpmAt?.(off) ?? 120);
    const by = [4, 6, 8, 12, 16].reduce((a, n) => (Math.abs(Math.log(n / quarter / 12)) < Math.abs(Math.log(a / quarter / 12)) ? n : a));
    return Math.max(1, Math.round(tpq / by));
  };
  // A chord is taken apart where its notes do not all do the same: some are tied over, slide or have an ornament. Notes that
  // still start and end together become a chord again in the lanes. The notes of a rolled chord count those of them that are
  // struck, from the bottom, to roll on from each other. An ornament is the top note's where one player has them all, and
  // everybody's where the notes of a chord are several players'. (An artificial harmonic is one sound, written as two.)
  const several = family === 'woodwinds' || family === 'brass' || family === 'percussion';
  const parted = (el) => el.pitches.length > 1 && !el.harmonic && (el.ties || (!el.unpitched && (el.exprs.some((e) => /Mordent|Turn|Trill/.test(e.k)) || el.gliss?.some((g) => g.type === 'start'))));
  const apart = (el) => {
    const roll = el.arp ? { struck: 0 } : null, n = el.pitches.length;
    return el.pitches.map((m, i) => ({
      ...el, pitches: [m], names: [el.names[i]], tie: el.ties?.[i] ?? null, ties: undefined, roll, place: [i, n], gliss: el.gliss?.filter((g) => g.at === i),
      exprs: el.signs ? [...el.exprs.filter((e) => !ORNAMENTED.test(e.k)), ...el.signs[i]] : several || i === n - 1 ? el.exprs : el.exprs.filter((e) => !ORNAMENTED.test(e.k)),
    }));
  };
  // (a harmonic tied on is that harmonic still, though only its first notes may say so)
  const last = new Map();
  for (const el of part.notes) {
    const was = last.get(el.voice);
    if (was?.harmonic && !el.harmonic && was.off + was.dur === el.off && el.ties?.every((x) => x === 'stop' || x === 'continue') && el.pitches.join() === was.pitches.join()) Object.assign(el, { harmonic: was.harmonic, harmonicParts: was.harmonicParts });
    if (!el.grace) last.set(el.voice, el);
  }
  const elements = alternating(part.notes, family === 'strings' || family === 'woodwinds' || family === 'brass', (el, marks) => (marks > 2 ? quick(el.off) : tpq / 2 ** marks))
    .flatMap((el) => (parted(el) ? apart(el) : [el.harmonic && el.ties ? { ...el, tie: el.ties[0], ties: undefined } : el]));
  for (const el of elements) {
    const on = el.off;
    if (sung && el.lyric) vowel = vowelOf(el.lyric, vowel);
    // the syllable itself, so the choir sings its consonants; melismas carry on with its vowel
    const sylText = sung && el.lyric ? el.lyric.toLowerCase().replace(/[^a-zäöüßéèêëàâáíîïóôúûœæç]/g, '') : '';
    const sungAs = sylText && sylText !== vowel && vowelOf(sylText) ? sylText : vowel;
    const has = (...kinds) => el.exprs.some((e) => kinds.includes(e.k));
    const string = pitched ? el.pitches[0] : `${el.token ?? el.instrumentId ?? ''}`; // what a tie holds: a pitch, or a drum
    let joined = false, trillOn = null;
    const tiedIn = !el.grace && (el.pitches.length === 1 || !!el.harmonic) && (el.tie === 'stop' || el.tie === 'continue');
    if (tiedIn) {
      const held = tieOf(string, on, el.voice);
      if (held) {
        // a note goes on as it was. A roll or a trill ends where its own marks or its line do; then the note under it is
        // held, and a drum gets a last stroke
        // (a slide that leaves from here needs this note for its run)
        const again = has('Trill', 'Tremolo'), goesOn = (held.kind === 'plain' ? !again : again || !held.over) && !el.gliss?.some((g) => g.type === 'start');
        if (goesOn && held.kind !== 'trill') {
          const [cut, stops] = el.tie === 'stop' ? breathOf(el, el.dur) : [0];
          held.rec.dur += el.dur - cut;
          (held.rec.into ??= []).push(on); // (where it may be come to from elsewhere)
          if (el.tie === 'stop') delete held.rec.tiedOut;
          if (has('Fermata')) holds.push({ on, dur: el.dur, f: 2 });
          if (stops) holds.push({ on: on + el.dur - cut, dur: cut, f: 3 });
          if (el.tie === 'continue') tie(string, { ...held, voice: el.voice, end: on + el.dur, over: held.over || has('LineStop') });
          continue;
        }
        if (goesOn) trillOn = held;
        joined = family !== 'percussion';
      }
    }
    if (el.grace) {
      if (pitched) pend.push(...el.pitches);
      // a grace note on a drum staff that names its kit hit (ABC, a MIDI drum channel): a flam
      else if (el.token) pend.push(el.token);
      continue;
    }
    // cue notes print another part's line for orientation; they are not played (small-print notes are)
    if (el.cue) continue;
    let dur = el.dur;
    if (dur <= 0) continue;
    let orn = null;
    const arts = new Set();
    for (const a of el.arts) {
      if (a === 'Staccato' || a === 'Staccatissimo' || a === 'Spiccato') arts.add('^');
      else if (a === 'Accent' || a === 'StrongAccent') arts.add('!');
      else if (a === 'Ghost') arts.add('?'); // ABC's !ghost!: a ghost note, played softly
    }
    if (accents.has(on)) arts.add('!');
    // in a slur; a note in it with a line of its own is set apart a little (portato)
    if (joined || (el.slurred && !el.arts.includes('Tenuto'))) arts.add('_');
    let reps = null, tremTech = null, trillBy = trillOn?.by ?? null, alone = {};
    if (trillOn) arts.add('t');
    for (const e of el.exprs) {
      if (e.k === 'Fermata') {
        // the note is held (twice as long, with everything sounding with it), not its whole bar slowed
        holds.push({ on, dur, f: 2 });
      } else if (/Mordent|Turn/.test(e.k)) [orn, alone] = [e.k, e];
      else if (e.k === 'Tremolo') {
        const marksN = e.marks || 3;
        if (marksN >= 3) arts.add('~');
        // opts.tremoloTechnique (the ABC reader): a measured tremolo on bowed strings, winds or brass is one note
        // with the technique (%trem16: bow strokes or tongued repeats in time, each with its bite), not repeated
        // notes, each a new attack that a solo string's 0.11 s onset barely lets speak
        else if (opts.tremoloTechnique && (family === 'woodwinds' || family === 'brass' || (family === 'strings' && !techAt(on).pizz))) tremTech = `trem${8 * 2 ** (marksN - 1)}`;
        else {
          const unit = tpq / 2 / 2 ** (marksN - 1);
          if (dur > unit) reps = unit;
        }
      } else if (e.k === 'Trill') {
        arts.add(family === 'percussion' ? '~' : 't');
        trillBy = e.by ?? e.up ?? trillBy; // semitones, where the source writes them; else up to the key's next note
      }
    }
    const t = techAt(on);
    const cls = family === 'strings' && t.pizz ? 'pizz' : t.sord && (family === 'strings' || family === 'brass') ? 'sord' : '';
    // playing techniques, written after the articulations: %pont %tasto %legno %spicc, %flz
    const techs = [];
    if (family === 'strings' && !t.pizz) {
      if (t.contact) techs.push(t.contact);
      if (t.legno) techs.push('legno');
      if (el.arts.includes('Spiccato')) techs.push('spicc');
    }
    if ((family === 'woodwinds' || family === 'brass') && t.flz) techs.push('flz');
    if (tremTech) techs.push(tremTech);
    const techS = techs.map((x) => '%' + x).join('');
    // a note may carry its own kit token: a MIDI drum channel, or a percussion staff naming each note's instrument
    if (!pitched && el.instrumentId && !el.token) el.token = percToken(part.instruments?.[el.instrumentId]);
    let pitches = pitched ? el.pitches : [0], names = pitched ? el.names : [el.token ?? tok];
    if (pitched) {
      if (el.arp && pitches.length > 1) arts.add('&');
      if (el.harmonic) {
        arts.add('*');
        // an artificial harmonic is a stopped note and a lighter touch above it: it sounds two octaves over the
        // stopped note for a touch a fourth above, an octave and a fifth for a fifth, two octaves and a third for a
        // major third
        const hp = el.harmonicParts;
        const base = hp?.find((x) => x.kind === 'base')?.midi ?? (pitches.length > 1 ? pitches[0] : null);
        const touch = hp?.find((x) => x.kind === 'touching')?.midi ?? (pitches.length > 1 ? pitches[pitches.length - 1] : null);
        if (base != null && touch != null && touch > base) {
          const up = { 3: 31, 4: 28, 5: 24, 7: 19, 12: 12 }[touch - base] ?? 24;
          pitches = [base + up];
          names = [midiName(base + up)];
        }
      }
      const [cut, stops] = breathOf(el, dur);
      dur -= cut;
      if (stops) holds.push({ on: on + dur, dur: cut, f: 3 });
    }
    const grace = pend;
    pend = [];
    const base = { pitches, names, cls, vowel: sungAs, ...(opts.voices ? { voice: el.voice } : {}), ...(el.place ? { place: el.place } : {}) };
    const artStr = (s) => [...s].sort().join('');
    // mordents and turns, written out at the start of the note (a turn over a short note fills it)
    if (orn && pitched && pitches.length === 1) {
      // Some editions mark the same ornament with a trill and a turn. The written-out
      // notes already carry the ornament. Never emit the importer's internal "t" mark.
      arts.delete('t');
      const main = pitches[0], up = alone.up != null ? main + alone.up : beside(part, el, main, 1), down = alone.down != null ? main + alone.down : beside(part, el, main, -1);
      const seq = { Mordent: [main, down, main], InvertedMordent: [main, up, main], Turn: [up, main, down, main], InvertedTurn: [down, main, up, main], DelayedTurn: [main, up, main, down, main], DelayedInvertedTurn: [main, down, main, up, main] }[orn];
      const each = Math.min(quick(on), Math.floor(dur / (seq.length + 1)));
      const lens = seq.map((_, k) => (k === 0 && orn.startsWith('Delayed') ? Math.floor(dur / 2) : each));
      lens[lens.length - 1] = dur - lens.slice(0, -1).reduce((a, b) => a + b, 0);
      let at = on;
      seq.forEach((m, k) => {
        out.push({ ...base, on: at, dur: lens[k], pitches: [m], names: [m === main ? names[0] : midiName(m)], arts: artStr(new Set([...arts].filter((x) => x !== '_'))) + (k ? '_' : '') + techS, grace: k === 0 ? grace : [] });
        at += lens[k];
      });
      if (el.tie === 'start' || el.tie === 'continue') tie(string, { rec: out.at(-1), end: on + dur, kind: 'plain', voice: el.voice });
      continue;
    }
    if (arts.has('t') && pitched && pitches.length === 1 && dur >= 2) {
      arts.delete('t');
      const up = trillBy ? pitches[0] + trillBy : beside(part, el, pitches[0], 1);
      const step = Math.min(quick(on), Math.floor(dur / 2));
      const n = 2 * Math.max(1, Math.floor(dur / step / 2)); // it ends on its own note
      for (let k = 0; k < n; k++) {
        const d = k < n - 1 ? step : dur - step * (n - 1);
        const mid = k % 2 ? pitches[0] : up;
        const nm = k % 2 ? names[0] : midiName(up);
        out.push({ ...base, on: on + step * k, dur: d, pitches: [mid], names: [nm], arts: artStr(new Set([...arts].filter((x) => x !== '_'))) + (k || trillOn ? '_' : '') + techS, grace: k === 0 ? grace : [] });
      }
      if (el.tie === 'start' || el.tie === 'continue') tie(string, { rec: out.at(-1), end: on + dur, kind: 'trill', by: trillBy, over: has('LineStop'), voice: el.voice });
      continue;
    }
    arts.delete('t');
    if (reps) {
      const n = Math.floor(dur / reps);
      for (let k = 0; k < n; k++) out.push({ ...base, on: on + reps * k, dur: reps, arts: artStr(k ? new Set([...arts].filter((x) => x !== '_')) : arts) + techS, grace: k === 0 ? grace : [] });
      continue;
    }
    const rec = { ...base, on, dur, arts: artStr(arts) + techS, grace, ...(tiedIn ? { tiedIn } : {}), ...(el.roll ? { roll: el.roll, rollAt: el.roll.struck++ } : {}) };
    out.push(rec);
    // (a roll by tremolo strokes lasts as long as the notes that have them, one by a trill's sign as long as its line)
    if (pitches.length === 1 && (el.tie === 'start' || el.tie === 'continue')) tie(string, { rec, end: on + dur, kind: arts.has('~') ? 'roll' : 'plain', over: has('Tremolo') || has('LineStop'), voice: el.voice });
    // glissandi and slides: from this note to the one that ends it, written out as a fast run (on a keyboard over the white
    // keys, on a harp over the notes of the key, as its pedals are set; otherwise chromatic), in the time of this note
    if (pitched) {
      for (const g of el.gliss ?? []) {
        if (g.type === 'start') openGliss.set(g.number, { rec, kind: g.kind });
        else if (g.type === 'stop' && openGliss.has(g.number)) {
          const { rec: from, kind } = openGliss.get(g.number);
          openGliss.delete(g.number);
          const a = from.pitches[0], b = pitches[g.at] ?? pitches[0];
          if (a === b) continue;
          const fifths = opts.preset === 'harp' ? keyAt(part, el.off) : 0, keys = new Set([...STEPS].map((x) => (STEP_PC[x] + inKey(fifths, x) + 12) % 12));
          const some = kind === 'glissando' && family === 'keyboards', steps = [];
          for (let m = a; m !== b; m += Math.sign(b - a)) if (!some || m === a || keys.has(((m % 12) + 12) % 12)) steps.push(m);
          const unit = Math.max(1, Math.floor(tpq / 16));
          const n = Math.max(1, Math.min(steps.length, Math.floor(from.dur / unit)));
          const pick = Array.from({ length: n }, (_, k) => steps[Math.floor((k * steps.length) / n)]);
          const idx = out.indexOf(from);
          const each = from.dur % n === 0 ? from.dur / n : Math.max(1, Math.floor(from.dur / n / unit)) * unit;
          const run = pick.map((m, k) => ({ ...from, on: from.on + each * k, dur: k < n - 1 ? each : from.dur - each * (n - 1), pitches: [m], names: [midiName(m)], arts: k ? from.arts.replace('_', '').replace(/(?=%|$)/, '_') : from.arts.replace('_', ''), grace: k === 0 ? from.grace : [] }));
          out.splice(idx, 1, ...run);
        }
      }
    }
  }
  // a shared wind or brass staff: two players on one line. Two-note chords split between them (the upper note to
  // the first); single notes go to both after "a 2", to one after "1." or "2."; a split staff with no marking plays
  // its single notes on the first
  if (opts.shared) {
    const marks2 = playerMarks(part);
    const modeAt = (t) => {
      let m = '1';
      for (const [o, v] of marks2) if (o <= t) m = v;
      return m;
    };
    const split = [];
    for (const r of out) {
      if (r.place?.[1] === 2) { // half of such a chord, taken apart for its ties
        split.push({ ...r, player: r.place[0] ? 1 : 2 });
        continue;
      }
      if (r.pitches.length === 2) {
        split.push({ ...r, pitches: [r.pitches[1]], names: [r.names[1]], player: 1 }, { ...r, pitches: [r.pitches[0]], names: [r.names[0]], player: 2 });
        continue;
      }
      const m = modeAt(r.on);
      if (m === 'a2') split.push({ ...r, player: 1 }, { ...r, player: 2 });
      else split.push({ ...r, player: m === '2' ? 2 : 1 });
    }
    return { notes: split, marks, holds };
  }
  return { notes: out, marks, holds };
}

/** Times (ticks) of the new bass notes: notes that start with nothing lower still sounding. */
function bassChanges(notes) {
  const ns = notes.filter((n) => n.pitches?.length).map((n) => ({ on: n.on, end: n.on + n.dur, lo: Math.min(...n.pitches) })).sort((a, b) => a.on - b.on);
  const out = [];
  let active = [];
  for (let i = 0; i < ns.length;) {
    const t = ns[i].on, from = i;
    let lo = Infinity;
    for (; i < ns.length && ns[i].on === t; i++) lo = Math.min(lo, ns[i].lo);
    active = active.filter((n) => n.end > t);
    if (!active.some((n) => n.lo < lo)) out.push(t);
    active.push(...ns.slice(from, i));
  }
  return out;
}

/**
 * A key can only be struck once at a time, and a string plucked. Two written voices often share it: a tune printed over the
 * first note of its own accompaniment. The longer note keeps the key, and the other voice goes on without it.
 */
const ONE_PLAYER = /^(piano|harpsichord|celesta|organ|harp|glockenspiel|xylophone|marimba|vibraphone|electric_piano|\w+_guitar)$/;
function oneStroke(notes) {
  const at = new Map();
  for (const nt of notes) for (const p of nt.pitches) {
    const k = `${nt.on}|${p}`, other = at.get(k);
    if (!other) at.set(k, nt);
    else if (other !== nt) {
      const [keep, drop] = nt.dur > other.dur ? [nt, other] : [other, nt], i = drop.pitches.indexOf(p);
      if (drop.pitches.length === 1 && drop.grace?.length && !keep.grace?.length) keep.grace = drop.grace; // (its small notes stay)
      drop.pitches = drop.pitches.filter((_, j) => j !== i);
      drop.names = drop.names.filter((_, j) => j !== i);
      at.set(k, keep);
    }
  }
  for (let i = notes.length - 1; i >= 0; i--) if (!notes[i].pitches.length) notes.splice(i, 1);
}

function mergeChords(notes) {
  const groups = [], open = new Map();
  for (const nt of notes) {
    const k = `${nt.on}|${nt.dur}|${nt.arts}|${nt.cls}|${nt.vowel}`;
    let g = open.get(k);
    // the notes of a roll stay one chord only while each follows the last: one held longer is struck between the others
    if (!g || (nt.roll && nt.rollAt !== g.next)) {
      groups.push((g = { ...nt, pitches: [], names: [], grace: [] }));
      open.set(k, g);
    }
    g.next = nt.rollAt + 1;
    nt.pitches.forEach((p, i) => {
      if (!g.pitches.includes(p)) {
        g.pitches.push(p);
        g.names.push(nt.names[i]);
      }
    });
    // a note's own grace notes are kept as written ({g a g}a); another chord note's add only what they lack
    if (!g.grace.length) g.grace.push(...nt.grace);
    else for (const x of nt.grace) if (!g.grace.includes(x)) g.grace.push(x);
  }
  for (const g of groups) {
    const order = g.pitches.map((_, i) => i).sort((a, b) => g.pitches[a] - g.pitches[b]);
    g.pitches = order.map((i) => g.pitches[i]);
    g.names = order.map((i) => g.names[i]);
    // its first note is its lowest: the notes below it in the roll are in other lanes, or this is the whole chord
    if (g.roll?.struck > 1 && (g.pitches.length > 1 || g.rollAt)) g.arts = [...'&'.repeat(1 + g.rollAt), ...g.arts].sort().join('');
  }
  return groups.sort((a, b) => a.on - b.on || b.dur - a.dur || b.pitches[b.pitches.length - 1] - a.pitches[a.pitches.length - 1]);
}

function lanes(groups) {
  const out = [];
  for (const g of groups) {
    const L = out.find((x) => x.end <= g.on);
    if (L) {
      L.items.push(g);
      L.end = g.on + g.dur;
    } else out.push({ end: g.on + g.dur, items: [g] });
  }
  return out.map((L) => L.items);
}

// Bars of tokens for one lane between tick offsets q0 and q1.
function sectionTokens(items, q0, q1, barLen, stepOf, carried) {
  const spb = stepOf(barLen);
  const nb = (q1 - q0) / barLen;
  const bars = Array.from({ length: nb }, () => []);
  const used = new Array(nb).fill(0);
  const emit = (start, length, tok, cont) => {
    let s = start, left = length, first = true;
    while (left > 0) {
      const b = Math.floor(s / spb);
      const n = Math.min(left, (b + 1) * spb - s);
      bars[b].push(first && !cont ? tok(n) : n > 1 ? `-:${n}` : '-');
      first = false;
      used[b] += n;
      s += n;
      left -= n;
    }
  };
  const rest = (start, length) => {
    let s = start, left = length;
    while (left > 0) {
      const b = Math.floor(s / spb);
      const n = Math.min(left, (b + 1) * spb - s);
      bars[b].push(n > 1 ? `.:${n}` : '.');
      used[b] += n;
      s += n;
      left -= n;
    }
  };
  let pos = 0;
  const total = nb * spb;
  for (const g of items) {
    const a = g.on, e = g.on + g.dur;
    if (e <= q0 || a >= q1) continue;
    let st = Math.max(0, stepOf(a - q0));
    const en = Math.min(total, stepOf(Math.min(e, q1) - q0));
    if (st < pos) st = pos;
    if (en <= st) continue;
    if (st > pos) rest(pos, st - pos);
    // A note just before a bar line can round onto the next downbeat. Only write
    // a hold if we actually emitted its attack in the preceding section.
    const cont = carried.has(g);
    if (e > q1) carried.add(g);
    const body = g.names.length === 1 ? g.names[0] : '[' + g.names.join(' ') + ']';
    const grace = g.grace.length && !cont ? '{' + g.grace.map((x) => (typeof x === 'number' ? midiName(x) : x)).join(' ') + '}' : '';
    const arts = g.arts + (g.vowel ? `@${g.vowel}` : '');
    emit(st, en - st, (n) => `${grace}${body}${n > 1 ? ':' + n : ''}${arts}`, cont);
    pos = en;
  }
  if (pos < total) rest(pos, total - pos);
  for (let b = 0; b < nb; b++) if (used[b] !== spb) throw new Error(`bar ${b}: ${used[b]} steps, expected ${spb}`);
  return bars;
}

/**
 * Import a MusicXML full score. `input` is the file's bytes (.mxl or .musicxml) or its text. Options: title, key,
 * source (recorded in the song), tempo (quarter notes per minute, overriding the score's), bars ('A-B', counted as
 * played), expression (rubato and agogic accents), pedal ('bass': pedal
 * a piano score without pedal marks with its bass), soundTempo (play at the score's own <sound tempo> marks),
 * instruments ({ 'part name': 'preset' }, for a part its name does not place), strings ('solo': one player to a string
 * part, 'section': many; otherwise the title and the parts decide), voices (keep the written voices of a
 * keyboard part on lanes of their own, strike a key two voices share once, hold tied chords, and read dynamics where
 * they are written, those in words included: "sempre pp"), log (a function for progress lines).
 * Returns { song, text, report }.
 */
export async function importMusicXML(input, opt = {}) {
  const log = opt.log ?? (() => {});
  const xmlText = await readMusicXMLText(input);
  const score = readScore(parseXML(xmlText));
  // a concert score plays with an orchestra's range of dynamics
  return buildSong(score, { concert: true, ...opt }, log);
}

/**
 * Lay a score model out as a song: what importMusicXML does after reading the file. The MIDI and ABC importers build
 * the same model (parts of measures and notes in integer ticks) and call this, so every importer makes the same
 * choices of preset, tempo, dynamics, lanes and sections.
 */
export function buildSong(score, opt = {}, log = () => {}) {
  const { tpq } = score, P = score.parts.flatMap((p) => byInstrument(p, opt));
  for (const [what, said] of Object.entries({ instruments: opt.instruments, transpose: opt.transpose })) for (const name of Object.keys(said ?? {})) {
    if (![...score.parts, ...P].some((p) => saidOf(p, { [name]: true }))) throw new Error(`${what}: no part is called "${name}"; the parts are ${P.map((p) => spaced(p.name)).join(', ')}`);
  }
  const fileName = opt.fileName ?? 'score.musicxml';
  const title = opt.title ?? score.meta.title ?? fileName;
  const composer = score.meta.composer ?? '';
  // measures as written, and the order a performance plays them in
  const orig = P.reduce((a, p) => (p.measures.length > a.length ? p.measures : a), P[0].measures); // (a part may stop early)
  const oOff = orig.map((m) => m.offset), oLen = orig.map((m) => m.length);
  const jumps = orig.map((m, k) => Object.assign({}, ...P.map((p) => p.measures[k]?.jump ?? {})));
  const sounded = jumps.some((j) => j.dacapo || j.dalsegno != null), told = (score.warnings ??= []);
  jumps.forEach((j, k) => {
    if (!sounded && j.dacapoWord) j.dacapo = true;
    if (!sounded && j.dalsegnoWord) j.dalsegno = '';
    if (!sounded && j.tocodaWord) j.tocoda ??= '';
    if (j.codaWord && !jumps.some((x) => x.coda != null)) j.coda = '';
    orig[k] = { ...orig[k], jump: j };
  });
  // two signs of the coda and no word which is which: the first is where the music leaves for it
  const codas = jumps.filter((j) => j.coda != null);
  if (codas.length > 1 && jumps.some((j) => j.dacapo || j.dalsegno != null) && !jumps.some((j) => j.tocoda != null)) {
    codas[0].tocoda = codas[0].coda;
    delete codas[0].coda;
  }
  const here = (key) => orig.find((m) => m.jump[key] != null)?.number, led = (from, to) => here(from) != null && !orig.some((m) => m.jump[to] != null);
  if (led('dalsegno', 'segno')) told.push(`bar ${here('dalsegno')}: a D.S., and no sign (segno) to go back to, so the music goes on`);
  if (led('tocoda', 'coda')) told.push(`bar ${here('tocoda')}: "To Coda", and no coda, so the music goes on`);
  const order = playOrder(orig);
  if (order.length !== orig.length) log(`  repeats written out: ${orig.length} -> ${order.length} bars`);
  let bars = [];
  const occ = new Map();
  let t = 0;
  for (const oi of order) {
    if (oLen[oi] > 0) {
      if (!occ.has(oi)) occ.set(oi, []);
      occ.get(oi).push(bars.length);
      bars.push([t, oLen[oi], oi]);
      t += oLen[oi];
    }
  }
  const played = bars; // the whole piece's
  let firstBar = 0, before = []; // the bars played before the chosen ones
  const span = (text) => {
    const [a, b = a] = String(text).split('-').map(Number);
    if (!(a >= 1 && b >= a)) throw new Error(`bars "${text}": write them as 5-12, counted from 1 as they are played`);
    return [a, b];
  };
  if (opt.tempo != null && !(Number(opt.tempo) > 0)) throw new Error(`tempo "${opt.tempo}": it has to be a number of quarter notes a minute`);
  if (opt.bars) {
    const [a, b] = span(opt.bars);
    firstBar = a - 1;
    for (const [oi, ks] of occ) occ.set(oi, ks.filter((k) => k >= a - 1 && k < b));
    before = bars.slice(0, a - 1);
    if (!bars.slice(a - 1, b).length) throw new Error(`bars ${opt.bars}: the piece has ${bars.length}, counted as they are played`);
    bars = bars.slice(a - 1, b);
  }
  if (!bars.length) throw new Error('no bars to play: the score has no notes, or every bar is in an ending that is never reached');
  const barOf = (off) => {
    let lo = 0, hi = oOff.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (oOff[mid] <= off) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const firstBarStart = new Map();
  bars.forEach(([b0], k) => firstBarStart.set(k + firstBar, b0));
  const unfold = (off) => {
    const mi = barOf(off);
    return (occ.get(mi) ?? []).map((k) => firstBarStart.get(k) + (off - oOff[mi]));
  };
  // the times a written offset is played before the chosen bars: a tempo, a dynamic or the pedal marked there still holds
  // where they start
  const earlier = (off) => {
    const mi = barOf(off);
    return before.filter(([, , oi]) => oi === mi).map(([t0]) => t0 + off - oOff[mi]);
  };
  // What ends at a bar line (a hairpin, the pedal) ends with the bar before it, also where a repeat goes back from there
  const ends = (off) => {
    const mi = barOf(off), at = new Set([...earlier(off), ...unfold(off)]);
    let last = mi - 1;
    while (last > 0 && !(oLen[last] > 0)) last--;
    if (off === oOff[mi] && last >= 0) for (const [t0, ln, oi] of [...before, ...bars]) if (oi === last) at.add(t0 + ln);
    return [...at];
  };
  /**
   * A note as it is played, each time its bar is: { on, dur }. Held over a bar line, it goes on into the bar written next. Where
   * another is played there (a repeat, a second ending, a jump) it ends with its bar, `goesOn`, for the note tied to it there.
   */
  const soundings = (nt) => {
    // what of it, from `on` on, sounds in each of the bars played that `which` picks
    const from = (on, which, more) => {
      const mi = barOf(on), last = nt.on + nt.dur;
      return (occ.get(mi) ?? []).filter(which).map((k) => {
        let m = mi, j = k, end = oOff[mi] + oLen[mi], goesOn = false;
        while (last > end) {
          let next = m + 1;
          while (next < orig.length && !(oLen[next] > 0)) next++;
          if (next >= orig.length) break;
          if (played[++j]?.[2] !== next) {
            goesOn = true;
            break;
          }
          end = oOff[next] + oLen[next];
          m = next;
        }
        // a tie written at the end of a repeat goes back to where that began
        goesOn ||= !!nt.tiedOut && last === end && played[j + 1]?.[2] !== m + 1;
        return { ...nt, ...more, on: firstBarStart.get(k) + (on - oOff[mi]), dur: (goesOn ? end : last) - on, ...(goesOn ? { goesOn } : {}) };
      });
    };
    // and a bar that it is held into may be come to from elsewhere (a repeat, a D.S.): what is left of it is struck there, or tied
    const before = (mi) => { do mi--; while (mi >= 0 && !(oLen[mi] > 0)); return mi; };
    const into = (nt.into ?? []).filter((on) => on === oOff[barOf(on)]);
    return [...from(nt.on, () => true), ...into.flatMap((on) => from(on, (k) => k > 0 && played[k - 1][2] !== before(barOf(on)), { tiedIn: true, grace: [], roll: undefined }))];
  };
  // a second ending that begins with a note tied to the bar before the first: one note, held
  const tiedOver = (notes) => {
    if (!notes.some((nt) => nt.goesOn)) return notes;
    const going = new Map(), key = (t, nt) => `${t}|${nt.pitches[0]}|${nt.names[0]}`; // (two voices may hold one pitch)
    for (const nt of notes.sort((a, b) => a.on - b.on)) if (nt.goesOn) (going.get(key(nt.on + nt.dur, nt)) ?? going.set(key(nt.on + nt.dur, nt), []).get(key(nt.on + nt.dur, nt))).push(nt);
    return notes.filter((nt) => {
      const here = nt.tiedIn ? going.get(key(nt.on, nt)) : null, was = here?.find((x) => x !== nt);
      if (!was) return true;
      here.splice(here.indexOf(was), 1);
      const next = nt.goesOn && going.get(key(nt.on + nt.dur, nt));
      if (next) next.splice(next.indexOf(nt), 1, was);
      was.dur += nt.dur;
      return false;
    });
  };
  // opts.voices: what is left, at the first chosen bar, of a note held over from the bars before it
  const heldOver = (nt) => {
    const mi = barOf(nt.on), cut = bars[0]?.[0];
    return before.filter(([, , oi]) => oi === mi).map(([t0]) => t0 + nt.on - oOff[mi] + nt.dur - cut).filter((left) => left > 0)
      .map((left) => ({ ...nt, on: cut, dur: left, arts: '', grace: [], roll: undefined }));
  };

  // tempo: metronome marks, tempo words, fermatas
  const words = PRESETS.tempoWords;
  let events = [];
  for (const p of P) for (const m of p.metros) events.push([m.off, 'set', m.number * m.referent]);
  for (const p of P) {
    for (const w of p.words) {
      const c = norm(w.content);
      if (/ (tempo i|tempo primo|tempo 1|1 tempo) /.test(c)) events.push([w.off, 'primo', 0]);
      else if (c.includes(' a tempo ')) events.push([w.off, 'atempo', 0]);
      else if (/ (rit|ritard|ritardando|rall|rallentando|allargando) /.test(c)) events.push([w.off, 'rit', 0]);
      else if (/ (accel|accelerando|stringendo|piu mosso|piu animato) /.test(c)) events.push([w.off, 'accel', 0]);
      else if (/ (recit|recitativo|recitative|recitatif|recitativ) /.test(c) && !c.includes(' in tempo ')) events.push([w.off, 'recit', 0]);
      else {
        const b = tempoWord(w.content, words);
        if (b && c.trim().split(/\s+/).length <= 4) events.push([w.off, 'word', b]);
      }
    }
  }
  // a tempo word gives the speed of the beat its meter counts: a half note in 2/2, an eighth in 3/8,
  // a dotted quarter in 6/8; the table's numbers are for a quarter-note beat
  {
    const beatOf = ([n, d]) => (d === 2 ? 2 : d === 8 && n % 3 === 0 && n > 3 ? 1.5 : d === 8 ? 0.5 : d === 16 ? (n % 3 === 0 && n > 3 ? 0.75 : 0.25) : 1);
    events = events.map((e) => (e[1] === 'word' ? [e[0], e[1], e[2] * beatOf(orig[barOf(e[0])].meter ?? [4, 4])] : e));
  }
  // a tempo word printed with a metronome mark is the same instruction
  const setAt = events.filter((e) => e[1] === 'set').map((e) => e[0]);
  events = events.filter(([o, k]) => !(k === 'word' && setAt.some((x) => Math.abs(o - x) <= tpq)));
  // soundTempo: the speed is the score's own playback tempo (<sound tempo>, quarter notes per minute), which a notation
  // program writes beside each mark, or alone for a hidden one. A transcriber tunes it by ear, so for a transcription
  // it is a truer guide than the words: 'Adagio' over an alla breve Ave verum, or a 'Tempo di valse' the table does not
  // know. It replaces the marks and words at its place, a ritardando's ramp included. Off by default: the editions
  // the songs in songs/ come from set their tempo by their marks.
  if (opt.soundTempo) {
    const near = (o, xs) => xs.some((x) => Math.abs(o - x) <= tpq);
    const sounds = [];
    for (const p of P) for (const x of p.sounds) if (!sounds.some((y) => Math.abs(y.off - x.off) <= tpq / 8)) sounds.push(x);
    const at = sounds.map((x) => x.off);
    events = events.filter(([o, k]) => !(['set', 'word', 'rit', 'accel', 'atempo', 'primo'].includes(k) && near(o, at)));
    for (const x of sounds) events.push([x.off, 'set', x.tempo]);
    // a score that marks no tempo at its start plays at MusicXML's default, a quarter note at 120, until its first mark
    if (!events.some((e) => e[1] === 'set' && e[0] <= tpq)) events.push([0, 'set', 120]);
  }
  const byTime = (evs) => evs.sort((x, y) => x[0] - y[0]); // stable, as Python's sort
  const past = byTime(events.flatMap(([o, k, v]) => earlier(o).map((t2) => [t2, k, v])));
  events = byTime(events.flatMap(([o, k, v]) => unfold(o).map((t2) => [t2, k, v])));
  // the tempo from bar to bar: marks and tempo words set it, a rit. or an accel. moves it from there
  const follow = (span, evs, from, { scale, primo }, each = () => {}) => {
    let { cur, ramp } = from, ev = 0;
    span.forEach(([b0, ln, oi], bi) => {
      while (ev < evs.length && evs[ev][0] < b0 + ln / 2) {
        const [o, kind, v] = evs[ev++];
        if (kind === 'set') [cur, ramp] = [o > 0 ? v * scale : from.cur, null];
        else if (kind === 'word') [cur, ramp] = [v * scale, null];
        else if (kind === 'primo') [cur, ramp] = [primo, null];
        else if (kind === 'atempo') [cur, ramp] = [ramp ? ramp[2] : cur, null];
        else if (kind === 'rit') ramp = [bi, -0.1, cur];
        else if (kind === 'accel') ramp = [bi, 0.07, cur];
        else if (kind === 'recit') [cur, ramp] = [Math.min(cur, 100), null];
      }
      each(bi, oi, ramp ? ramp[2] * (1 + ramp[1] * Math.min(3, bi - ramp[0] + 1)) : cur);
    });
    return { cur, ramp };
  };
  // An excerpt (opt.bars) starts at the tempo the whole piece has reached there, a rit. under way included (before 0.30.1
  // it forgot the marks before it and played at 120). Its Tempo I is the piece's opening, or its own first mark where it
  // starts with one, as a section of a longer movement does. opt.tempo is the tempo the piece, or the excerpt, starts at;
  // the marks after it keep their proportions
  const isMark = ([, k]) => k === 'set' || k === 'word';
  const first = [...past, ...events], opening = (first.find((e) => e[1] === 'set') ?? first.find(isMark))?.[2] ?? 120;
  const reached = follow(before, past, { cur: opening, ramp: null }, { scale: 1, primo: opening });
  if (reached.ramp) reached.ramp[0] -= before.length;
  const [start0, startLen] = bars[0], atStart = events.find((e) => isMark(e) && (!before.length || e[0] < start0 + startLen / 2))?.[2];
  let written = atStart ?? opt.tempo; // the score's own tempo where the piece, or the excerpt, starts
  if (before.length) follow(bars.slice(0, 1), events, reached, { scale: 1, primo: opening }, (bi, oi, tempo) => (written = tempo));
  const scale = opt.tempo ? opt.tempo / written : 1;
  if (opt.tempo) events = events.filter((e) => !(e[1] === 'set' && e[0] === 0));
  const base = +(before.length ? reached.cur * scale : opt.tempo || opening);
  const barBpm = [];
  follow(bars, events, { cur: base, ramp: reached.ramp && [reached.ramp[0], reached.ramp[1], reached.ramp[2] * scale] }, { scale, primo: before.length ? (atStart ?? opening) * scale : base }, (bi, oi, tempo) => {
    let bpm = tempo;
    // the expression model (an option): phrase-level rubato over four-bar phrases, the last bar broadening
    if (opt.expression) bpm *= bi === bars.length - 1 ? 0.88 : [1, 1.02, 1, 0.95][bi % 4];
    barBpm.push(round2(bpm));
  });
  log(`tempo: base ${base.toFixed(0)} quarter notes per minute`);
  // the speed a written place is played at, the first time it is
  const bpmAt = (off) => barBpm[(occ.get(barOf(off))?.[0] ?? firstBar) - firstBar] ?? base;

  // parts -> presets
  // a score with voices: a sound ID of a voice, a choir's MIDI program (Choir Aahs, Voice Oohs) or a part with words
  const hasVoices = P.some((p) => norm(String(p.instSound ?? '').replace(/\./g, ' ')).includes(' voice ')) ||
    P.some((p) => [52, 53].includes(p.program) || p.notes.some((n) => n.lyric));
  const inBarDyn = opt.dynamicsInBar ?? true;
  const holdsAll = []; // fermatas and caesuras: stretched time, laid out per section below
  const plan = [];
  const usedKeys = {};
  const chosen = P.map((p) => {
    const names = [p.name, p.instName, p.name].filter(Boolean).join(' ');
    const unp = p.notes.filter((n) => n.unpitched).length;
    // opt.instruments: a part's preset chosen by its name, for a part named after a character or a player
    const pick = saidOf(p, opt.instruments);
    const kitPick = pick?.startsWith('percussion:') ? pick.slice(11) : null;
    if (pick && !kitPick && !INST[pick]) throw new Error(`instruments: no preset ${pick} (for the part ${p.name})`);
    if (kitPick && !PRESETS.percussion[kitPick]) throw new Error(`instruments: no percussion sound ${kitPick} (for the part ${p.name})`);
    const [key, tok, how] = kitPick ? ['percussion', kitPick, 'chosen'] : pick ? [pick, null, 'chosen'] : p.preset && INST[p.preset] ? [p.preset, null, 'chosen'] : mapPart(names, p.instSound, p.program, unp / Math.max(1, p.notes.length), hasVoices, p.name, p.notes.some((n) => n.lyric), new Set(p.notes.flatMap((n) => n.pitches ?? [])).size);
    return { p, names, key, tok, how };
  });
  // opt.transpose: what a file has in the wrong place. { Timpani: -5 }: a whole part, its key wrong; or a list, for some of its
  // bars, counted as they are played, some of its beats and some of its notes: { Horn: [{ bars: '104-151', by: 3 }],
  // Timpani: [{ notes: 'F', by: 1 }], Oboe: [{ bars: '33', beat: '2 2.67', notes: 'C#6', by: 1 }] }
  const beatOf = (off) => { // as critic and the ears count them: two in 6/8
    const oi = barOf(off), m = orig[oi].meter, pulse = m && Math.abs((m[0] * 4 * tpq) / m[1] - oLen[oi]) < 1 ? pulseOf(m) : null;
    return 1 + ((off - oOff[oi]) * (pulse || oLen[oi] / tpq)) / oLen[oi];
  };
  const saidBy = new Map(chosen.map(({ p }) => [p, saidOf(p, opt.transpose)]));
  for (const [p, said] of saidBy) {
    if (said && !Array.isArray(said) && !Number.isInteger(said)) throw new Error(`transpose: "${spaced(p.name)}": ${TRANSPOSE}`);
    const by = (p.transpose || 0) + (Number.isInteger(said) ? said : 0); // (ABC says it of a voice)
    if (!by) continue;
    for (const el of p.notes) if (!el.rest && !el.unpitched) {
      const key = keyAt(p, el.off);
      move(el, by, null, lettersMoved(keyMoved(key, by) - key, by));
    }
    if (!p.keys.length) p.keys.push({ off: 0, fifths: 0 });
    for (const k of p.keys) k.fifths = keyMoved(k.fifths, by); // the key its trills go by
  }
  const moved = opt.octaves === false ? [] : [...lowStrings(chosen, [opt.title, score.meta.title, score.meta.movement].filter(Boolean).join(' ')), ...rightOctaves(chosen.filter((c) => c.key !== 'percussion'))];
  // (a passage or a note is named as it is heard, so after its octave is settled)
  for (const [p, list] of saidBy) for (const { bars: where, beat, notes, by, cut = false, ...rest } of Array.isArray(list) ? list : []) {
    if (!Number.isInteger(by) || Object.keys(rest).length) throw new Error(`transpose: "${spaced(p.name)}": ${TRANSPOSE}`);
    const there = where == null ? null : new Set(played.slice(span(where)[0] - 1, span(where)[1]).map(([, , oi]) => oi)), only = notes == null ? null : String(notes).trim().split(/[\s,]+/), beats = beat == null ? null : String(beat).trim().split(/[\s,]+/).map(Number);
    if (there && !there.size) throw new Error(`transpose: "${spaced(p.name)}": bars ${where}: the piece has ${played.length}, counted as they are played`);
    const meant = (m) => !only || only.some((n) => (/\d$/.test(n) ? noteToMidi(n) === m : (noteToMidi(`${n}4`) - m) % 12 === 0));
    const named = ({ el, i }) => (!there || there.has(barOf(el.off))) && (!beats || beats.some((b) => Math.abs(b - beatOf(el.off)) < 0.02)) && meant(el.pitches[i]);
    // a tied note is one note, named by where it is struck; with `cut`, one that it is tied to is, and is struck from now on (a slur
    // that somebody took for a tie)
    for (const whole of struckNotes(p)) {
      const at = cut ? whole.findIndex((x, k) => k && named(x)) : named(whole[0]) ? 0 : -1;
      if (at > 0) for (const [{ el, i }, way] of [[whole[at - 1], 'start'], [whole[at], 'stop']]) {
        const left = (el.ties ? el.ties[i] : el.tie) === 'continue' ? (way === 'start' ? 'stop' : 'start') : null;
        if (el.ties) el.ties[i] = left;
        else el.tie = left;
      }
      if (at >= 0) for (const x of whole.slice(at)) move(x.el, by, x.i, null, keyAt(p, x.el.off));
    }
  }
  for (const m of moved) log(`  ${m}`);
  for (const { p, names, key, tok, how } of chosen) {
    const fam = INST[key].family;
    const idx = (usedKeys[key] ?? 0) + 1;
    usedKeys[key] = idx;
    // a shared staff: two wind or brass players on one line, named so ("Flutes 1.2") or marked "a 2", "1." and "2."
    const shared = (fam === 'woodwinds' || fam === 'brass') && (TWO_PLAYERS.test(names) || playerMarks(p).length > 0);
    const c = collectPart(p, fam, tok, tpq, { shared, preset: key, inBar: !!inBarDyn, tremoloTechnique: !!opt.tremoloTechnique, voices: !!opt.voices && fam === 'keyboards', bpmAt });
    const seated = opt.voices && fam === 'keyboards';
    const notes = tiedOver(c.notes.flatMap((nt) => [...(seated ? heldOver(nt) : []), ...soundings(nt)]));
    if (ONE_PLAYER.test(key)) oneStroke(notes);
    for (const h of c.holds) for (const t2 of unfold(h.on)) holdsAll.push({ ...h, on: t2 });
    const marks = c.marks.flatMap(([o, v]) => (v[0] === ')' ? ends(o) : [...earlier(o), ...unfold(o)]).map((t2) => [t2, v])).sort((a, b) => a[0] - b[0]);
    plan.push({ part: p, key, tok, fam, idx, notes, marks, how });
    log(`  ${String(p.name).padEnd(28)} -> ${key}${tok ? ' ' + tok : ''} (${how}); ${notes.length} notes`);
  }

  // opt.strings: 'solo' or 'section', where the score's own title and parts do not settle it
  if (opt.strings === 'solo' || (opt.strings !== 'section' && chamber(plan, [opt.title, score.meta.title, score.meta.movement].filter(Boolean).join(' ')))) {
    const count = {};
    for (const pl of plan) {
      const solo = !saidOf(pl.part, opt.instruments) && !pl.part.preset && SOLOIST[pl.key];
      if (solo) {
        pl.key = solo;
        pl.how += ', one player';
      }
      pl.idx = count[pl.key] = (count[pl.key] ?? 0) + 1;
    }
    for (const k of Object.keys(usedKeys)) delete usedKeys[k];
    Object.assign(usedKeys, count);
    // they sit close together, high strings to the left and low ones to the right, with a piano behind them
    const ORDER = Object.values(SOLOIST), bowed = plan.filter((pl) => ORDER.includes(pl.key)).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key) || a.idx - b.idx);
    bowed.forEach((pl, i) => (pl.seat = bowed.length === 1 ? 0 : 0.42 * ((2 * i) / (bowed.length - 1) - 1)));
    for (const pl of plan) if (pl.fam === 'keyboards') pl.seat = 0.1;
  }

  // a pause over a rest holds the silence, where every part has one: as long again, and at most two beats more
  const rests = new Map(P.flatMap((p) => (p.pauses ?? []).map((r) => [`${r.off}|${r.dur}`, r])));
  for (const r of rests.values()) {
    const end = r.off + r.dur, near = P.flatMap((p) => p.notes.filter((el) => !el.rest && !el.cue && !el.grace && el.off < end && el.off + el.dur > r.off));
    const on = Math.max(r.off, ...near.map((el) => el.off + el.dur)), dur = end - on;
    if (dur > 0 && !near.some((el) => el.off >= r.off)) for (const t2 of unfold(on)) holdsAll.push({ on: t2, dur, f: 1 + Math.min(dur, 2 * tpq) / dur });
  }
  // holds the score names outside its notes (a MIDI file's fermatas, read from its tempo map)
  for (const h of score.holds ?? []) for (const t2 of unfold(h.on)) holdsAll.push({ on: t2, dur: h.dur, f: h.f });

  // agogic accents (the expression model): the melody's highest note in each four-bar phrase is held a little
  if (opt.expression) {
    const pitchedPlans = plan.filter((pl) => !pl.tok && pl.notes.length);
    const most = Math.max(0, ...pitchedPlans.map((pl) => pl.notes.length));
    const mean = (pl) => pl.notes.reduce((a, n) => a + n.pitches[n.pitches.length - 1], 0) / pl.notes.length;
    const melody = pitchedPlans.filter((pl) => pl.notes.length >= 0.2 * most).sort((x, y) => mean(y) - mean(x))[0];
    if (melody) {
      for (let p0 = 0; p0 < bars.length; p0 += 4) {
        const from = bars[p0][0], to = bars[Math.min(bars.length, p0 + 4) - 1][0] + bars[Math.min(bars.length, p0 + 4) - 1][1];
        const inPhrase = melody.notes.filter((n) => n.on >= from && n.on < to);
        if (!inPhrase.length) continue;
        const top = inPhrase.reduce((a, n) => (n.pitches[n.pitches.length - 1] > a.pitches[a.pitches.length - 1] ? n : a));
        holdsAll.push({ on: top.on, dur: Math.min(top.dur, tpq / 4), f: 1.12 });
      }
    }
  }

  // the sustain pedal: marked in the score (MusicXML pedal marks, MIDI controller 64), or else, with the option
  // pedal: 'bass', changed at each new bass note of the pianos, as a pianist pedals with the harmony
  let pedal = [];
  {
    const feet = [...(score.pedal ?? []), ...P.flatMap((p) => p.pedal ?? [])];
    const all = feet.flatMap((e) => (e.type === 'U' ? ends(e.off) : [...earlier(e.off), ...unfold(e.off)]).map((on) => ({ on, type: e.type, at: e.off })));
    pedal = all.filter((e) => e.on >= bars[0][0]);
    // a pedal down when the chosen bars start is pressed there
    const down = all.filter((e) => e.on < bars[0][0]).sort((x, y) => x.on - y.on).pop()?.type === 'P';
    if (down && !pedal.some((e) => e.on === bars[0][0])) pedal.push({ on: bars[0][0], type: 'P' });
    if (!pedal.length && opt.pedal === 'bass') pedal = bassChanges(plan.filter((pl) => pl.key === 'piano').flatMap((pl) => pl.notes)).map((on) => ({ on, type: 'P' }));
    pedal.sort((x, y) => x.on - y.on);
    // pressed and lifted at one time is a change of pedal (where a repeat goes back to, or where one pedal line ends and the next
    // begins); but a pedal that was up, and is pressed and lifted in one place, is up
    for (let k = 0, n, down = false; k < pedal.length; k = n) {
      for (n = k; pedal[n]?.on === pedal[k].on; ) n++;
      const here = pedal.slice(k, n);
      if (down || here.some((e) => e.at !== here[0].at)) pedal.splice(k, n - k, ...here.sort((x, y) => (x.type === 'P') - (y.type === 'P')));
      down = pedal[n - 1].type === 'P';
    }
    if (pedal.length) log(`pedal: ${pedal.length} marks${score.pedal?.length || P.some((p) => p.pedal?.length) ? '' : ', with the bass'}`);
  }

  // lanes per part and technique
  const laneItems = new Map(), laneInfo = new Map(), sharing = new Map(); // the lanes of one staff are its players'
  for (const pl of plan) {
    const abbr = ABBR[pl.key] ?? pl.key.slice(0, 4);
    const name0 = usedKeys[pl.key] > 1 ? `${abbr}${pl.idx}` : abbr;
    const by = new Map();
    for (const nt of pl.notes) {
      const k = nt.cls + (nt.player === 2 ? '|2' : nt.voice != null ? `||${nt.voice}` : '');
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(nt);
    }
    let first = null;
    for (const [k, notes] of by) {
      const [cls, player, voice] = k.split('|');
      lanes(mergeChords(notes)).forEach((items, li) => {
        // the second player of a shared staff has lanes of its own (_2)
        const nm = name0 + (cls ? '_' + cls : '') + (player ? '_2' : '') + (voice ? `_v${voice}` : '') + (li === 0 ? '' : li < 26 ? 'abcdefghijklmnopqrstuvwxyz'[li] : `z${li}`);
        laneItems.set(nm, items);
        laneInfo.set(nm, [pl, cls, player === '2']);
        first ??= nm;
        if (nm !== first) sharing.set(nm, first);
      });
    }
  }
  log(`${laneItems.size} lanes`);
  // chord symbols, unfolded like the notes
  const harmony = (score.harmony ?? []).flatMap((h) => unfold(h.off).map((on) => ({ on, sym: h.sym }))).sort((a, b) => a.on - b.on);

  // per-part dynamics per bar
  const dynCells = (marks) => {
    const cells = [];
    let curL = 'mf';
    for (const [b0, ln] of bars) {
      let hair = '';
      for (const [o, v] of marks) {
        if (o < b0 + ln / 2 && LEVELS.includes(v)) curL = v;
        if (b0 <= o && o < b0 + ln && (v === '<' || v === '>')) hair = v;
      }
      cells.push([curL, hair]);
    }
    return cells;
  };
  const partDyn = new Map(plan.map((pl) => [pl, dynCells(pl.marks)]));
  // each dynamic and hairpin where it is written (opt.dynamicsInBar: false has one a bar). A hairpin closed with no dynamic
  // where it ends arrives one level above (or below) the one it started from: mp < becomes mf.
  const dynEvents = (marks) => {
    const kind = (v) => (LEVELS.includes(v) ? 0 : v[0] === ')' ? 1 : v === '<' || v === '>' ? 2 : 3);
    const typed = marks.map(([o, v], i) => ({ o, v, i, k: kind(v) })).filter((m) => m.k < 3).sort((a, b) => a.o - b.o || a.k - b.k || a.i - b.i);
    const out = [];
    let cur = 'mf', open = null, levelAt = -1;
    for (const m of typed) {
      if (m.k === 0) {
        cur = m.v;
        open = null;
        levelAt = m.o;
        out.push({ o: m.o, lv: m.v, hair: '' });
      } else if (m.k === 1) {
        // a level within a beat of its end is what a hairpin leads to
        const then = typed[typed.indexOf(m) + 1];
        if (open && levelAt !== m.o && !(then?.k === 0 && then.o - m.o <= tpq)) {
          cur = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(open.from) + (open.dir === '<' ? 1 : -1)))];
          levelAt = m.o;
          out.push({ o: m.o, lv: cur, hair: '' });
        }
        open = null;
      } else {
        open = { dir: m.v, from: cur };
        out.push({ o: m.o, lv: null, hair: m.v });
      }
    }
    return out;
  };
  const partDynIn = inBarDyn ? new Map(plan.map((pl) => [pl, dynCourse(dynEvents(pl.marks))])) : null;
  // each event with the level it starts from, the one it arrives at and when, as the engine plays it (dynCurve in score.mjs)
  function dynCourse(evs) {
    const all = [...before, ...bars], steps = Object.values(DYN), barAt = (o) => all.findLast(([t0]) => t0 <= o) ?? all[0];
    let now = DYN.mf;
    evs.filter((e, i) => e.lv || evs[i - 1]?.hair !== e.hair).forEach((e, i, kept) => {
      const next = kept[i + 1], up = e.hair === '<';
      e.from = e.lv ? DYN[e.lv] : now;
      e.to = now = e.from;
      if (!e.hair) return;
      const [t0, ln] = barAt(e.o), goal = next?.lv ? DYN[next.lv] : null;
      e.until = next?.o ?? t0 + ln;
      const beyond = up ? steps.filter((x) => x > now + 0.01) : steps.filter((x) => x < now - 0.01).reverse();
      e.to = goal != null && (up ? goal > now : goal < now) ? goal : beyond[Math.min(e.until - e.o > 1.5 * ln ? 2 : 1, beyond.length) - 1] ?? now;
      now = e.to;
    });
    return evs;
  }
  // a section's dynamics line from those events, on its grid: '| mf:12 <:4 | f |'. Its first bar starts with the level in force.
  // A hairpin that goes on past the section's end says how far it gets in it, and the next section takes it up from there:
  // '| p<0.47 | - |', then '| 0.47<f | f |'
  const dynLineInBar = (evs, a, b, stepOf) => {
    const start = bars[a][0], end = bars[b - 1][0] + bars[b - 1][1], last = evs.findLast((e) => e.o < start && e.to != null);
    const reached = (e, t) => dynName(t < e.until ? e.from + ((e.to - e.from) * (t - e.o)) / (e.until - e.o) : e.to), goesOn = (e) => !!e.hair && e.until >= end;
    let lv = 'mf', open = '';
    if (last) lv = last.hair ? reached(last, start) : dynName(last.to);
    if (last?.hair && start < last.until) open = last.hair + reached(last, end);
    const cells = [];
    for (let k = a; k < b; k++) {
      const [b0, l] = bars[k];
      const n = stepOf(l);
      const inBar = evs.filter((e) => e.o >= b0 && e.o < b0 + l);
      const at = new Map();
      for (const e of inBar) {
        const st = Math.min(n - 1, Math.max(0, stepOf(e.o - b0)));
        const x = at.get(st) ?? { lv: null, hair: '' };
        if (e.lv) Object.assign(x, { lv: e.lv, hair: '' });
        if (e.hair) x.hair = e.hair + (goesOn(e) ? reached(e, end) : '');
        at.set(st, x);
      }
      if (k === a && !at.get(0)?.lv) at.set(0, { lv, hair: at.get(0)?.hair || open });
      const steps = [...at.keys()].sort((x, y) => x - y);
      if (!steps.length) {
        cells.push('-');
        continue;
      }
      const toks = steps[0] > 0 ? [`.:${steps[0]}`] : [];
      steps.forEach((st, j) => {
        const x = at.get(st), len = (steps[j + 1] ?? n) - st;
        const text = `${x.lv ?? ''}${x.hair}`;
        toks.push(steps.length === 1 && st === 0 ? text : `${text}:${len}`);
      });
      cells.push(toks.join(' '));
    }
    return '| ' + cells.join(' | ') + ' |';
  };

  // sections: runs of up to 4 bars with the same length, and a new one wherever a labelled part (ABC's P:) starts
  const partOf = (bi) => orig[bars[bi][2]]?.part ?? null;
  const partStarts = (bi) => !!orig[bars[bi][2]]?.partStart; // a part's first bar: A A is two parts, not one
  const labelled = bars.some((_, bi) => partOf(bi) != null);
  const beatsOf = (bi) => (orig[bars[bi][2]]?.meter ? pulseOf(orig[bars[bi][2]].meter) : null); // (6/8 and 3/4 last as long)
  const secs = [];
  for (let i = 0; i < bars.length;) {
    let j = i + 1;
    while (j < bars.length && j - i < 4 && bars[j][1] === bars[i][1] && beatsOf(j) === beatsOf(i) && partOf(j) === partOf(i) && !partStarts(j)) j++;
    secs.push([i, j]);
    i = j;
  }
  const sections = new Map(), form = [], seen = new Map();
  const carried = new WeakSet();
  const partSections = {}; // part label -> its sections, in order (the first time it plays)
  let chunk = 0, chunkPart = undefined;
  const denOf = (ticks) => tpq / gcd(ticks, tpq);
  secs.forEach(([a, b], si) => {
    const q0 = bars[a][0], ln = bars[a][1];
    const q1 = bars[b - 1][0] + bars[b - 1][1];
    let den = denOf(ln);
    for (const items of laneItems.values()) {
      for (const g of items) {
        if (g.on + g.dur > q0 && g.on < q1) for (const x of [Math.max(g.on, q0) - q0, Math.min(g.on + g.dur, q1) - q0]) den = lcm(den, denOf(x));
      }
    }
    for (const h of holdsAll) {
      if (h.on + h.dur > q0 && h.on < q1) for (const x of [Math.max(h.on, q0) - q0, Math.min(h.on + h.dur, q1) - q0]) den = lcm(den, denOf(x));
    }
    for (const e of pedal) if (e.on >= q0 && e.on < q1) den = lcm(den, denOf(e.on - q0));
    // A partial bar need not divide evenly at the cap of 48 steps per quarter. Round its
    // grid once, then map *every* mark onto those same whole steps, including ties over a bar.
    const grid = Math.max(1, roundHalfEven(ln * Math.min(den, 48), tpq));
    const stepOf = (ticks) => roundHalfEven(ticks * grid, ln);
    // times are in quarter notes; where the meter counts others (two dotted quarters in 6/8, halves in 2/2), `pulse` says so
    const sec = { bars: b - a, meter: [ln / tpq, 4], grid, parts: {}, dyn: {} }, m = orig[bars[a][2]].meter;
    const pulse = m && Math.abs((m[0] * 4 * tpq) / m[1] - ln) < 1 ? pulseOf(m) : null;
    if (pulse && pulse !== ln / tpq) sec.pulse = pulse;
    sec.tempo = '| ' + barBpm.slice(a, b).map(fmtG).join(' | ') + ' |';
    // held time (fermatas, caesuras, agogic accents): per bar, the union of the held steps, each with its factor
    const secHolds = holdsAll.filter((h) => h.on < q1 && h.on + h.dur > q0);
    if (secHolds.length) {
      const cells = bars.slice(a, b).map(([b0, l]) => {
        const steps = new Map();
        for (const h of secHolds) {
          const s0 = Math.max(0, stepOf(h.on - b0)), s1 = Math.min(grid, stepOf(h.on + h.dur - b0));
          for (let st = s0; st < s1; st++) steps.set(st, Math.max(steps.get(st) ?? 1, h.f));
        }
        const runs = [];
        for (const st of [...steps.keys()].sort((x, y) => x - y)) {
          const r = runs[runs.length - 1];
          if (r && r.s + r.n === st && r.f === steps.get(st)) r.n++;
          else runs.push({ s: st, n: 1, f: steps.get(st) });
        }
        return runs.length ? runs.map((r) => `${r.s}:${r.n}*${r.f}`).join(' ') : '-';
      });
      if (cells.some((c) => c !== '-')) sec.hold = '| ' + cells.join(' | ') + ' |';
    }
    // the pedal line: each mark on its step, lasting to the next (the last mark on a step wins: U then P is a change)
    const secPedal = pedal.filter((e) => e.on >= q0 && e.on < q1);
    if (secPedal.length) {
      sec.pedal = '| ' + bars.slice(a, b).map(([b0, l]) => {
        const n = grid;
        const at = new Map();
        for (const e of secPedal) if (e.on >= b0 && e.on < b0 + l) at.set(Math.min(n - 1, stepOf(e.on - b0)), e.type);
        const steps = [...at.keys()].sort((x, y) => x - y);
        const len = (k) => (k > 1 ? `:${k}` : '');
        if (!steps.length) return `.${len(n)}`;
        return [...(steps[0] > 0 ? [`.${len(steps[0])}`] : []), ...steps.map((st, k) => at.get(st) + len((steps[k + 1] ?? n) - st))].join(' ');
      }).join(' | ') + ' |';
    }
    // chord symbols (ABC, lead sheets): the chord sounding at each bar's start and any that change within it, each
    // with its length on the section's grid when the bar changes chord ('| G:4 D7:4 G:8 |'), so the critic checks
    // each note against the chord over it (before 0.15.0 they shared the bar evenly)
    if (harmony.some((h) => h.on < q1)) {
      const cells = bars.slice(a, b).map(([b0, l]) => {
        const n = grid;
        const inBar = harmony.filter((h) => h.on > b0 && h.on < b0 + l).map((h) => ({ sym: h.sym, st: Math.min(n - 1, stepOf(h.on - b0)) }));
        const before = harmony.filter((h) => h.on <= b0).pop()?.sym;
        // (before the first symbol there is no chord: '.')
        const all = [...(before || inBar[0]?.st !== 0 ? [{ sym: before ?? '.', st: 0 }] : []), ...inBar].filter((x, k, arr) => k === 0 || x.st > arr[k - 1].st);
        // chords that share the bar evenly are written as they always were ('| G D |')
        if (all.every((x, k) => x.st === Math.round((k * n) / all.length))) return all.map((x) => x.sym).join(' ');
        return all.map((x, k) => `${x.sym}:${(all[k + 1]?.st ?? n) - x.st}`).join(' ');
      });
      if (cells.some((c) => c !== '.')) sec.chords = '| ' + cells.join(' | ') + ' |';
    }
    for (const [nm, items] of laneItems) {
      const toks = sectionTokens(items, q0, q1, ln, stepOf, carried);
      if (toks.some((tk) => /[^.\s:\d|]/.test(tk.join(' '))) && toks.some((tk) => tk.some((x) => !x.startsWith('.')))) {
        sec.parts[nm] = '| ' + toks.map((tk) => tk.join(' ')).join(' | ') + ' |';
        if (partDynIn) {
          sec.dyn[nm] = dynLineInBar(partDynIn.get(laneInfo.get(nm)[0]), a, b, stepOf);
          continue;
        }
        const cells = partDyn.get(laneInfo.get(nm)[0]).slice(a, b);
        let prev = null;
        const outC = cells.map(([lv, hair], k) => {
          const s = k === 0 || lv !== prev || hair ? `${lv}${hair}` : '-';
          prev = lv;
          return s;
        });
        sec.dyn[nm] = '| ' + outC.join(' | ') + ' |';
      }
    }
    const key = canon(sec);
    let name;
    if (labelled) {
      // a labelled part's sections are named after it (B, B_2 ...), so cues can name them
      const lab = String(partOf(a) ?? 'start').replace(/[^A-Za-z0-9_]/g, '_');
      const startsPart = si === 0 || partOf(secs[si - 1][0]) !== partOf(a) || partStarts(a) || chunkPart !== lab;
      chunk = startsPart ? 0 : chunk + 1;
      chunkPart = lab;
      if (startsPart && partSections[lab] && partSections[lab].done !== true) partSections[lab].done = true;
      let base = chunk ? `${lab}_${chunk + 1}` : lab;
      if (seen.has(key) && seen.get(key).startsWith(lab)) name = seen.get(key);
      else {
        name = base;
        for (let k = 2; sections.has(name); k++) name = `${base}v${k}`;
        seen.set(key, name);
      }
      const ps = (partSections[lab] ??= Object.assign([], { done: false }));
      if (!ps.done) ps.push(name);
    } else if (si === secs.length - 1) name = 'end';
    else if (seen.has(key)) name = seen.get(key);
    else {
      name = `m${a + 1}`;
      seen.set(key, name);
    }
    if (!sections.has(name)) sections.set(name, sec);
    form.push(name);
  });

  // parts and instruments
  const instruments = {}, parts = {};
  for (const [nm, [pl, cls, second]] of laneInfo) {
    let key = pl.key;
    // a soloist plucks as one player of the section does, and more softly than all of it
    const section = Object.keys(SOLOIST).find((k) => SOLOIST[k] === key), alone = cls === 'pizz' && !!section;
    if (alone) key = section;
    if (cls === 'pizz' && INST[key + '_pizz']) key = key + '_pizz';
    if (cls === 'sord' && key === 'trumpet') key = 'muted_trumpet';
    const p = alone ? { ...INST[key], gain: INST[key].gain - 3, send: INST[pl.key].send, spec: { ...INST[key].spec, players: 1, detune: 0 } } : INST[key];
    let instKey = alone ? `${pl.key}_pizz` : key;
    instruments[instKey] = { ...p.spec, rangeName: key };
    // a chip pulse with its own duty cycle (ABC's %%duty) plays an instrument of its own: chip_pulse_duty0
    if (pl.part.duty != null && p.spec.type === 'chip' && p.spec.ch === 'pulse') {
      instKey = `${key}_duty${pl.part.duty}`;
      instruments[instKey] = { ...p.spec, duty: [pl.part.duty], rangeName: key };
    }
    const nSame = usedKeys[pl.key];
    let pan = pl.seat ?? p.pan;
    if (nSame > 1 && pl.seat == null) {
      if (p.family === 'strings') pan = p.pan + (pl.idx - 1) * 0.28 * (p.pan < 0 ? 1 : -1);
      else pan = p.pan + (pl.idx - (nSame + 1) / 2) * 0.12;
    }
    if (second) pan += p.pan < 0 ? 0.08 : -0.08; // the second player sits beside the first
    const fx = [...p.fx];
    if (cls === 'sord' && pl.fam === 'strings') fx.push(['eq', [['lp', 3200, 0.7], ['peak', 1500, 1.0, -3]]]);
    if (cls === 'sord' && key === 'horn') fx.push(['eq', [['hp', 400, 0.7], ['peak', 1800, 1.2, 5], ['lp', 4500, 0.7]]]);
    // a part's own level and pan, where its score sets them (ABC's %%gain and %%pan), over its preset's
    if (pl.part.pan != null) pan = pl.part.pan;
    // a thinner duty measures quieter (one phrase, raw: 12.5% -24.0 LUFS, 25% -22.3, 50% -21.5, 75% -22.3), so it is
    // brought to the preset's level: the duty changes the colour, not the balance
    const dutyDb = pl.part.duty != null && instKey !== key ? [2.5, 0.8, 0, 0.8][pl.part.duty] : 0;
    const gain = pl.part.gainDb || dutyDb ? +(p.gain + (pl.part.gainDb ?? 0) + dutyDb).toFixed(1) : p.gain;
    parts[nm] = { name: String(pl.part.name ?? '').trim().replace(/\s+/g, ' ') || undefined, inst: instKey, gain, pan: round2(Math.max(-0.9, Math.min(0.9, pan))), sends: { hall: p.send }, fx, ...(opt.rooms && p.family === 'chip' ? {} : { humanize: 0.006, velVar: 0.05 }), ...(pl.part.double ? { double: pl.part.double } : {}), ...(sharing.has(nm) && p.spec.players > 1 ? { divides: sharing.get(nm) } : {}) };
    // the part a lead sheet's chord symbols sit over (opt.melody, a part id): the critic checks it against them
    if (opt.melody && pl.part.id === opt.melody) parts[nm].role = 'melody';
  }

  const firstLen = bars[0][1] / tpq;
  // with opt.rooms (the ABC and MIDI importers), a song of band, synth or chip instruments plays in a room voiced for
  // them; an orchestra, or one with any orchestral instrument, keeps the concert hall and its stage
  const fams = plan.filter((pl) => pl.key !== 'percussion').map((pl) => pl.fam);
  // a piece for one instrument (a piano, an organ, a cello; a duet at one piano) is not stretched: the orchestra hides
  // what the stretch does to a pp, a solo piano does not (Clair de lune's opening sat at -37 LUFS)
  const ensemble = new Set(plan.filter((pl) => pl.key !== 'percussion').map((pl) => pl.key)).size > 1;
  const room = opt.rooms && fams.length && fams.every((f) => f in ROOMS) ? (fams.every((f) => f === 'chip') ? 'chip' : fams.includes('synth') && !fams.includes('band') ? 'synth' : 'band') : 'hall';
  const R = ROOMS[room] ?? { hall: PRESETS.hall, master: PRESETS.master, stage: PRESETS.stage, style: 'Orchestra' };
  // ABC's %%duck and %%delay: a part that ducks under every kick of the drum lanes, and a send to a delay timed in
  // note values (one bus per time), as songs/electronic.mjs pumps its pad and echoes its arpeggio
  const buses = { hall: R.hall };
  const drumLanes = Object.keys(parts).filter((nm) => parts[nm].inst === 'percussion');
  for (const [nm, [pl]] of laneInfo) {
    const part = parts[nm];
    if (!part) continue;
    if (pl.part.duck != null && drumLanes.length && !drumLanes.includes(nm)) part.fx = [...(part.fx ?? []), ['duck', { source: drumLanes, token: 'k', depth: pl.part.duck, release: 0.18 }]];
    if (pl.part.delay) {
      const bus = `delay_${pl.part.delay.time.replace('/', '_')}`;
      buses[bus] ??= { type: 'delay', time: pl.part.delay.time, feedback: 0.4, lowCut: 300, highCut: 3800 };
      part.sends = { ...part.sends, [bus]: pl.part.delay.send };
    }
  }
  const song = {
    title, style: `${R.style}: ` + (composer || 'imported score'),
    bpm: barBpm[0], meter: [firstLen, 4], grid: 16, key: opt.key ?? '', seed: 5, tail: room === 'hall' ? 4 : 2,
    source: opt.source ?? fileName,
    instruments, parts, buses, master: R.master, ...(R.stage ? { stage: R.stage } : {}),
    ...(opt.concert && room === 'hall' && ensemble ? { dynamics: CONCERT_DYNAMICS } : {}),
    sections: Object.fromEntries([...sections].map(([n, s]) => [n, { bars: s.bars, meter: s.meter, ...(s.pulse ? { pulse: s.pulse } : {}), grid: s.grid, tempo: s.tempo, ...(s.hold ? { hold: s.hold } : {}), ...(s.chords ? { chords: s.chords } : {}), ...(s.pedal ? { pedal: s.pedal } : {}), parts: s.parts, dyn: s.dyn }])),
    form,
  };
  const noteCount = [...laneItems.values()].reduce((a, v) => a + v.length, 0);
  const lines = [
    `// ${title}${composer ? ' - ' + composer : ''}.`,
    `// Imported by engine/musicxml.mjs from ${fileName}: ${bars.length} bars, ${P.length} parts, ${laneItems.size} lanes,`,
    `// ${noteCount} notes and chords; ${form.length} sections of up to 4 bars, ${sections.size} of them distinct.`,
    'export default {',
    `  title: ${pyjson(title)},`,
    `  style: ${pyjson(song.style)},`,
    `  bpm: ${fmtG(barBpm[0])}, meter: [${firstLen}, 4], grid: 16, key: ${pyjson(song.key)}, seed: 5, tail: ${song.tail},`,
    `  source: ${pyjson(song.source)},`,
    `  instruments: ${pyjson(instruments)},`,
    `  parts: ${pyjson(parts)},`,
    `  buses: ${pyjson(song.buses)},`,
    `  master: ${pyjson(song.master)},`,
    ...(song.stage ? [`  stage: ${pyjson(song.stage)},`] : []),
    ...(song.dynamics ? [`  dynamics: ${JSON.stringify(song.dynamics)},`] : []),
    '  sections: {',
  ];
  for (const [name, sec] of sections) {
    lines.push(`    ${name}: { bars: ${sec.bars}, meter: ${pyjson(sec.meter)},${sec.pulse ? ` pulse: ${sec.pulse},` : ''} grid: ${sec.grid}, tempo: '${sec.tempo}',${sec.hold ? ` hold: '${sec.hold}',` : ''}${sec.chords ? ` chords: '${sec.chords}',` : ''}`);
    if (sec.pedal) lines.push(`      pedal: '${sec.pedal}',`);
    lines.push('      parts: {');
    for (const [lane, text] of Object.entries(sec.parts)) lines.push(`        ${lane}: '${text}',`);
    lines.push('      },');
    lines.push('      dyn: { ' + Object.entries(sec.dyn).map(([lane, text]) => `${lane}: '${text}'`).join(', ') + ' },');
    lines.push('    },');
  }
  lines.push('  },', `  form: ${pyjson(form)},`, '};');
  const report = { bars: bars.length, parts: plan.map((pl) => ({ name: pl.part.name, preset: pl.key, token: pl.tok, notes: pl.notes.length, how: pl.how })), lanes: laneItems.size, sections: sections.size, base, holds: holdsAll.length, pedal: pedal.length, room, ...(score.warnings?.length ? { warnings: score.warnings } : {}), ...(moved.length ? { moved } : {}) };
  // for a songbook: each labelled part's sections, and the lanes each part (voice) became
  if (labelled) report.partSections = Object.fromEntries(Object.entries(partSections).map(([k, v]) => [k, [...v]]));
  report.partLanes = {};
  for (const [nm, [pl]] of laneInfo) (report.partLanes[pl.part.id] ??= []).push(nm);
  return { song, text: lines.join('\n') + '\n', report };
}
