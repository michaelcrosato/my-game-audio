// npm run ears -- FILE.wav [...]           measure WAV files (PCM or float, stereo or mono)
// npm run ears -- out/stems/<name>         a folder of stems (tools/render.mjs --stems): who carries which band, and
//                                          each part's loudness by section
// npm run ears -- songs/<name>.mjs [--cue NAME|all] [--workers N]
// npm run ears -- music.abc --strict         fail for import warnings and critic notes in addition to audio
// npm run ears -- piece.abc --once           a piece that plays once: rendered start to end, not looped
// npm run ears -- piece.abc --score          the score alone, in a moment: the import, its warnings, the critic's notes
// npm run ears -- piece.abc --notes [Horn] [--bars 9-16]   and every note each voice plays, bar by bar, at sounding pitch
// npm run ears -- quest.abc | piece.krn | piece.mid | score.mxl   a score file: imported as importScore does, then
//   checked as a song: the import's warnings, the arranger's errors and repairs, the critic's notes, then the cues
//   render a song's cues (all of them by default) as a game plays them, the head then the loop twice (both seams),
//   and each stinger once. A loop's level is measured where it comes round, beside its other bar lines, and with each
//   layer of its `intensity`. Prints numbers, flags and PASS or FAIL (engine/ears.mjs checkAudio), and writes
//   out/<name>.<cue>.ears.json. Exits 1 when anything fails. No Python needed; tools/ears.py stays as the deeper view.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { availableParallelism } from 'node:os';
import { ears, checkAudio, bandEnergy, EAR_BANDS } from '../engine/ears.mjs';
import { SR } from '../engine/dsp.mjs';
import { lufs } from '../engine/fx.mjs';
import { renderCue, renderCueParallel, renderOnce, cuesOf, layersOf } from '../engine/loop.mjs';
import { renderSong } from '../engine/render.mjs';
import { renderSongParallel } from '../engine/parallel.mjs';
import { arrange, critic, midiToName } from '../engine/score.mjs';
import { proofread, proofText } from './proof.mjs';
import { importScore } from '../engine/importers.mjs';
import { createPool } from './workers.mjs';
import { nearest } from './cli.mjs';

/** A WAV file's samples: { L, R, sr }. */
export function readWav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('expected a RIFF WAVE file');
  let fmt;
  for (let p = 12; p + 8 <= v.byteLength;) {
    const id = tag(p), size = v.getUint32(p + 4, true);
    p += 8;
    if (p + size > v.byteLength) throw new Error(`truncated WAV ${id} chunk`);
    if (id === 'fmt ') {
      if (size < 16) throw new Error('short WAV format chunk');
      let format = v.getUint16(p, true);
      // ffmpeg often writes WAVE_FORMAT_EXTENSIBLE. Its subtype says PCM or IEEE float.
      if (format === 0xfffe && size >= 40) format = v.getUint32(p + 24, true);
      const ch = v.getUint16(p + 2, true), sr = v.getUint32(p + 4, true);
      const block = v.getUint16(p + 12, true), bits = v.getUint16(p + 14, true);
      if (![1, 2].includes(ch) || !sr || block !== ch * bits / 8) throw new Error('expected mono or stereo WAV with a valid sample rate and block size');
      if (!(format === 1 && [8, 16, 24, 32].includes(bits)) && !(format === 3 && [32, 64].includes(bits))) {
        throw new Error(`unsupported WAV format ${format}, ${bits} bits (use PCM or floating point)`);
      }
      fmt = { format, sr, ch, block, bits };
    } else if (id === 'data') {
      if (!fmt || !size || size % fmt.block) throw new Error('missing WAV format, empty audio or incomplete frame');
      const { format, sr, ch, block, bits } = fmt;
      const sample = (i) => {
        if (format === 3) return bits === 32 ? v.getFloat32(i, true) : v.getFloat64(i, true);
        if (bits === 8) return (v.getUint8(i) - 128) / 128;
        if (bits === 16) return v.getInt16(i, true) / 32768;
        if (bits === 24) return ((v.getInt8(i + 2) << 16) | v.getUint16(i, true)) / 8388608;
        return v.getInt32(i, true) / 2147483648;
      };
      const n = size / block, L = new Float32Array(n), R = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        L[i] = sample(p + i * block);
        R[i] = ch === 1 ? L[i] : sample(p + i * block + block / 2);
      }
      return { L, R, sr };
    }
    p += size + (size & 1);
  }
  throw new Error('no WAV data chunk');
}

/** A cue as a game hears it first: the head, then the loop twice (so both kinds of seam are measured). */
export function cueAudio(c) {
  const sum = (stems) => {
    const parts = Object.values(stems);
    const n = parts[0].L.length, L = new Float32Array(n), R = new Float32Array(n);
    for (const s of parts) for (let i = 0; i < n; i++) (L[i] += s.L[i]), (R[i] += s.R[i]);
    return { L, R };
  };
  const head = sum(c.head), loop = sum(c.loop);
  const at = Math.round(c.headLoopAt * c.sr), Lb = loop.L.length, n = head.L.length + 2 * Lb;
  const L = new Float32Array(n), R = new Float32Array(n);
  L.set(head.L);
  R.set(head.R);
  // the loop starts headLoopAt seconds into the body: from there on, the loop plays (wrapping)
  const bodyAt = Math.round(c.intro * c.sr);
  for (let i = bodyAt + at; i < n; i++) {
    const k = (i - bodyAt) % Lb;
    L[i] = loop.L[k];
    R[i] = loop.R[k];
  }
  // the window ends mid-music: fade its last 50 ms so the cut is not heard (or measured) as a click
  const end = bodyAt + at + 2 * Lb, f = Math.round(0.05 * c.sr);
  for (let i = 0; i < f; i++) {
    const g = (f - 1 - i) / f;
    L[end - f + i] *= g;
    R[end - f + i] *= g;
  }
  return { L: L.subarray(0, end), R: R.subarray(0, end) };
}

/**
 * The loudness of each section of `form` as it plays in L/R from the start (an ABC tune's parts, P:A, P:B...), so a
 * chorus that lifts, or a verse that does not, shows: [{ name, start, end, lufs }], start and end in seconds. Sections
 * shorter than 0.4 s (one loudness block) are left out.
 */
export function sectionLoudness(song, L, R, form = song.form) {
  const arr = arrange({ ...song, form });
  const out = [];
  arr.starts.forEach((s, i) => {
    const t0 = arr.timeline[s.bar0]?.t0;
    const t1 = i + 1 < arr.starts.length ? arr.timeline[arr.starts[i + 1].bar0].t0 : arr.duration;
    const a = Math.round(t0 * SR), b = Math.min(L.length, Math.round(t1 * SR));
    if (t0 == null || b - a < 0.4 * SR) return;
    out.push({ name: s.name, start: +t0.toFixed(2), end: +t1.toFixed(2), lufs: +lufs(L.subarray(a, b), R.subarray(a, b)).toFixed(1) });
  });
  return out;
}
/** One line for the sections: "A 0:00 -17.1, B 0:16 -14.9 LUFS", or null for a piece of one section. */
export function sectionLine(secs, max = 12) {
  if (secs.length < 2) return null;
  const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const shown = secs.slice(0, max).map((s) => `${s.name} ${mmss(s.start)} ${s.lufs}`);
  return `sections: ${shown.join(', ')}${secs.length > max ? `, ... ${secs.length - max} more` : ''} LUFS`;
}

/**
 * Who carries what, from a folder of stems (node tools/render.mjs piece.abc --stems): each part's loudness (dry, as it
 * enters the mix), its share of each band of the whole, and, where the render saved the sections' times, its loudness
 * in each section, so a melody under its accompaniment shows. No Python needed.
 */
export function stemTable(dir, log = console.log) {
  const rows = readdirSync(dir).filter((f) => f.endsWith('.wav')).sort().map((f) => {
    const { L, R, sr } = readWav(readFileSync(join(dir, f)));
    return { name: f.slice(0, -4), L, R, sr, e: bandEnergy(L, R, { sr }), lufs: lufs(L, R, sr) };
  });
  if (!rows.length) throw new Error(`no stems in ${dir}`);
  if (rows.some((r) => r.sr !== rows[0].sr)) throw new Error('stems must have the same sample rate');
  const tot = Object.fromEntries(EAR_BANDS.map(([n]) => [n, rows.reduce((a, r) => a + r.e[n], 0) || 1e-20]));
  const lv = (x) => (Number.isFinite(x) && x > -70 ? x.toFixed(1) : '-');
  log(`${'part'.padEnd(14)}${'LUFS'.padStart(7)}${EAR_BANDS.map(([n]) => n.padStart(10)).join('')}   (share of each band of the mix)`);
  for (const r of rows) log(`${r.name.padEnd(14)}${lv(r.lufs).padStart(7)}${EAR_BANDS.map(([n]) => `${Math.round((100 * r.e[n]) / tot[n])}%`.padStart(10)).join('')}`);
  const secPath = join(dir, 'sections.json');
  if (!existsSync(secPath)) return;
  const secs = JSON.parse(readFileSync(secPath, 'utf8')).filter((s) => s.end - s.start >= 0.4);
  if (secs.length < 2) return;
  const shown = secs.slice(0, 12);
  log(`\nloudness by section, LUFS:\n${'part'.padEnd(14)}${shown.map((s) => s.name.slice(0, 9).padStart(10)).join('')}`);
  for (const r of rows) {
    log(`${r.name.padEnd(14)}${shown.map((s) => {
      const a = Math.round(s.start * r.sr), b = Math.min(r.L.length, Math.round(s.end * r.sr));
      return lv(b > a ? lufs(r.L.subarray(a, b), r.R.subarray(a, b), r.sr) : -Infinity).padStart(10);
    }).join('')}`);
  }
  if (secs.length > shown.length) log(`... and ${secs.length - shown.length} more sections`);
}

const SCORE = /\.(abc|krn|mid|midi|mxl|musicxml|xml)$/i;

/**
 * A song from the command line: a score file (.abc .krn .mid .mxl .musicxml .xml, imported as importScore does), a
 * song module's path, or the name of one in songs/. Returns { song, imported (null for a module), name }.
 */
export async function loadSong(arg) {
  const name = basename(arg).replace(/\.[^.]+$/, '');
  if (SCORE.test(arg)) {
    const imported = await importScore(readFileSync(arg), { fileName: basename(arg) });
    return { song: imported.song, imported, name };
  }
  const path = /\.mjs$|[\\/]/.test(arg) ? resolve(arg) : resolve('songs', `${arg}.mjs`);
  if (!existsSync(path)) {
    const songs = existsSync('songs') ? readdirSync('songs').filter((f) => f.endsWith('.mjs')).map((f) => f.slice(0, -4)) : [], near = nearest(name, songs);
    throw new Error(/\.mjs$|[\\/]/.test(arg) ? `no file ${arg}` : `no song "${arg}" in songs/${near ? `: did you mean ${near}?` : ''}`);
  }
  return { song: (await import(pathToFileURL(path).href)).default, imported: null, name };
}

/** Each voice and what it became, a drum voice named by its kit, once each: ['Flute -> flute', 'Drums -> band kit']. */
export function voicesOf(imported) {
  const kit = imported.song.instruments?.percussion;
  const kitName = !kit ? 'percussion' : kit.type === 'drums' ? 'band kit' : kit.type === 'chip' ? 'chip noise channel' : 'orchestral percussion';
  const out = [];
  for (const p of imported.report.parts) {
    const s = `${p.name} -> ${p.preset === 'percussion' ? kitName : p.preset}`;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/** Print what an import made of a score: its cues, each voice and the instrument it became, and its warnings. */
export function printImport(file, imported, log = console.log) {
  const cues = imported.report.cues ? Object.keys(imported.report.cues).join(', ') : 'main';
  const st = imported.report.stingers && Object.keys(imported.report.stingers).length ? `, stingers ${Object.keys(imported.report.stingers).join(', ')}` : '';
  log(`${basename(file)} (${imported.format}): cues ${cues}${st}`);
  // each voice and the instrument it became, tune by tune in a songbook
  const name = basename(file).replace(/\.[^.]+$/, '');
  // a drum voice says which kit it became (its preset is "percussion" whichever it is), and a voice whose drum chords
  // fill several lanes is listed once
  const kit = imported.song.instruments?.percussion;
  const kitName = !kit ? 'percussion' : kit.type === 'drums' ? 'band kit' : kit.type === 'chip' ? 'chip noise channel' : 'orchestral percussion';
  const byCue = new Map();
  for (const p of imported.report.parts) {
    const list = byCue.get(p.cue ?? name) ?? byCue.set(p.cue ?? name, []).get(p.cue ?? name);
    const s = `${p.name} -> ${p.preset === 'percussion' ? kitName : p.preset}`;
    if (!list.includes(s)) list.push(s);
  }
  for (const [cue, voices] of byCue) log(`     ${cue}: ${voices.join(', ')}`);
  printList('import warnings', imported.report.warnings ?? [], log);
  printList('put right on the way in (the file has them wrong for the instrument)', imported.report.moved ?? [], log);
}

/** Every note the voices play, a line for each bar: its beat, its sounding pitch or drum, and its length in quarter notes. */
export function printNotes(song, arr, { voice = null, bars = null } = {}, log = console.log) {
  const [from, to] = bars ? bars.split('-').map(Number) : [1, Infinity], wanted = voice?.toLowerCase();
  let shown = 0;
  for (const [p, { events }] of Object.entries(arr.parts)) {
    const name = song.parts[p].name ?? '';
    if (wanted && p.toLowerCase() !== wanted && !name.toLowerCase().includes(wanted)) continue;
    const by = new Map();
    for (const e of events) if (e.bar >= from && e.bar <= (to ?? from)) (by.get(e.bar) ?? by.set(e.bar, []).get(e.bar)).push(e);
    if (!by.size) continue;
    shown++;
    log(`${p}${name && name !== p ? ` (${name})` : ''}`);
    let last = null, same = 0;
    for (const [bar, es] of [...by].sort((a, b) => a[0] - b[0])) {
      const q = es[0].quarter, num = (x) => String(Math.round(x * 100) / 100), at = new Map();
      for (const e of es) {
        const beat = num(1 + (e.step / e.spb) * ((arr.timeline[bar - 1].stepDur * e.spb) / q));
        (at.get(beat) ?? at.set(beat, []).get(beat)).push(e);
      }
      const text = [...at].map(([beat, xs]) => `${beat} ${xs.length > 1 ? `[${xs.map((e) => e.drum ?? midiToName(e.midi)).join(' ')}]` : xs[0].drum ?? midiToName(xs[0].midi)}:${num(xs[0].dur / q)}${xs[0].art}${xs[0].syl ? `@${xs[0].syl}` : ''}`).join('  ');
      if (text === last?.text && bar === last.bar + 1 + same) {
        same++;
        continue;
      }
      if (same) log(`        (and ${same} more bar${same > 1 ? 's' : ''} of it)`);
      log(`  ${String(bar).padStart(4)}  ${text}`);
      [last, same] = [{ text, bar }, 0];
    }
    if (same) log(`        (and ${same} more bar${same > 1 ? 's' : ''} of it)`);
  }
  if (!shown) throw new Error(`no voice "${voice}" plays there (voices: ${Object.entries(song.parts).map(([p, x]) => (x.name ? `${p} (${x.name})` : p)).join(', ')})`);
}

/** A titled list, at most 40 lines of it. */
export function printList(title, items, log = console.log) {
  if (!items.length) return;
  log(`${title} (${items.length}):`);
  for (const x of items.slice(0, 40)) log(`     ${x}`);
  if (items.length > 40) log(`     ... and ${items.length - 40} more`);
}

const show = (name, m, verdict) => {
  const b = m.balance_pct;
  console.log(`${verdict.pass ? 'PASS' : 'FAIL'} ${name}: ${m.seconds} s, ${m.integrated_lufs} LUFS, true peak ${m.true_peak_dbtp} dBTP, ${m.clicks} clicks; key ~ ${m.key_est ?? 'unknown'}, tempo ~ ${m.tempo_bpm_est ?? 'unknown'}; balance sub ${b.sub} bass ${b.bass} low-mid ${b['low-mid']} mid ${b.mid} high-mid ${b['high-mid']} air ${b.air} %`);
  for (const p of verdict.problems) console.log(`     problem: ${p}`);
  for (const w of verdict.warnings) console.log(`     warning: ${w}`);
};

// Shared with takes: measure exactly what plays. A songbook containing only a stinger
// used to exit successfully without making a single measurement.
export async function* performances(song, { once = false, want = 'all', pool = null } = {}) {
  if (once) {
    const res = pool ? await renderSongParallel(song, { run: pool.run }) : renderSong(song);
    yield { cue: 'once', L: res.L, R: res.R, renderMs: res.stats.renderMs, form: song.form, normDb: res.stats.normDb };
    return;
  }
  const loops = cuesOf(song), stings = song.stingers ?? {};
  const names = [...Object.keys(loops), ...Object.keys(stings)];
  if (!names.length) throw new Error('no cues or stingers to check, use --once for a piece');
  if (want !== 'all' && !names.includes(want)) throw new Error(`no cue or stinger "${want}" (choose ${names.join(', ')})`);
  for (const cue of want === 'all' ? names : [want]) {
    if (/[/\\]/.test(cue)) throw new Error(`invalid cue name "${cue}"`);
    if (Object.hasOwn(loops, cue)) {
      if (Object.hasOwn(stings, cue)) throw new Error(`cue and stinger share the name "${cue}"`);
      const c = pool ? await renderCueParallel(song, { cue, run: pool.run }) : renderCue(song, { cue });
      yield { cue, ...cueAudio(c), renderMs: c.stats.renderMs, form: [...loops[cue].intro, ...loops[cue].body], loop: c };
    } else {
      const form = stings[cue], t = performance.now();
      const { L, R } = renderOnce(song, form);
      yield { cue, L, R, renderMs: performance.now() - t, form, stinger: true };
    }
  }
}

// The mean power (dB) of stretches of a sound, through a filter that hears about as an ear does
function levels(L, R, at) {
  const y = new Float64Array(L.length + 1);
  let a = 0, b = 0;
  for (let i = 0; i < L.length; i++) {
    // the lows count less: a one-pole high-pass at 100 Hz on each side
    a += 0.01414 * (L[i] - a);
    b += 0.01414 * (R[i] - b);
    y[i + 1] = y[i] + (L[i] - a) ** 2 + (R[i] - b) ** 2;
  }
  return at.map(([s, e]) => 10 * Math.log10((y[Math.min(L.length, e)] - y[s]) / Math.max(1, e - s) + 1e-12));
}
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0;
const r1 = (x) => Math.round(x * 10) / 10;

/** Measure one cue as a game hears it: its loop twice round, and the seam beside the loop's own bar lines. */
export function measureCue(r, target) {
  const names = Object.keys(r.loop), n = r.loop[names[0]].L.length, L = new Float32Array(2 * n), R = new Float32Array(2 * n);
  for (const s of Object.values(r.loop)) for (let i = 0; i < n; i++) {
    L[i] += s.L[i];
    R[i] += s.R[i];
  }
  L.copyWithin(n, 0, n);
  R.copyWithin(n, 0, n);
  // the loudest 0.4 s in the last 1.2 s before each bar line against the loudest in the first 1.2 s after it: a phrase
  // that ends on a rest does not step down
  const m = ears(L, R), w = Math.round(1.2 * SR), hop = Math.round(0.2 * SR), spans = [0, 1, 2, 3, 4].map((k) => k * hop);
  const jump = (t) => {
    const c = Math.round(t * SR), at = levels(L.subarray(Math.max(0, c - w), c + w), R.subarray(Math.max(0, c - w), c + w), [0, Math.min(c, w)].flatMap((side) => spans.map((s) => [side + s, side + s + 2 * hop])));
    return Math.abs(Math.max(...at.slice(5)) - Math.max(...at.slice(0, 5)));
  };
  const inside = r.bodyBars.slice(1).map((b) => b.t).filter((t) => t > 1.3 && t < r.body - 1.3).map(jump), seam = jump(r.body), usual = quantile(inside, 0.9);
  const problems = [];
  if (Math.abs(m.integrated_lufs - target) > 1) problems.push(`loudness ${m.integrated_lufs} LUFS, meant ${target}`);
  if (m.true_peak_dbtp > -1) problems.push(`true peak ${m.true_peak_dbtp} dBTP`);
  if (m.clicks) problems.push(`${m.clicks} clicks`);
  if (m.loudness_range_lu > 10) problems.push(`loud and soft ${m.loudness_range_lu} LU apart`);
  if (seam > Math.max(5, 1.25 * usual)) problems.push(`the level steps ${r1(seam)} dB at the seam, ${r1(usual)} at most bar lines`);
  return { seconds: r1(r.body), bars: r.bodyBars.length, lufs: m.integrated_lufs, range: m.loudness_range_lu, peak: m.true_peak_dbtp, seam: r1(seam), usual: r1(usual), problems, L, R };
}

/** How loud a loop is as its `intensity` rises: the layers that always play, then each one that joins. */
function strengths(song, c) {
  const joining = song.intensity.filter((l) => c.loop[l]), n = Object.values(c.loop)[0].L.length, L = new Float32Array(n), R = new Float32Array(n);
  const add = (l) => { for (let i = 0; i < n; i++) (L[i] += c.loop[l].L[i]), (R[i] += c.loop[l].R[i]); };
  const level = () => { const x = lufs(L, R); return x > -70 ? x.toFixed(1) : 'silence'; };
  Object.keys(layersOf(song)).filter((l) => !joining.includes(l)).forEach(add);
  return [level(), ...joining.map((l) => { add(l); return `+${l} ${level()}`; })];
}

async function checkFile(f, options) {
  if (existsSync(f) && statSync(f).isDirectory()) {
    stemTable(f);
    return 0;
  }
  if (/\.wav$/i.test(f)) {
    const { L, R, sr } = readWav(readFileSync(f));
    const m = ears(L, R, { sr });
    const v = checkAudio(m);
    show(basename(f), m, v);
    writeFileSync(f.replace(/\.wav$/i, '.ears.json'), JSON.stringify({ ...m, sr, verdict: v }, null, 1));
    return v.pass ? 0 : 1;
  }
  const { song, imported, name } = await loadSong(f);
  if (imported) printImport(f, imported);
  const arr = arrange(song);
  if (arr.errors.length) {
    printList('score errors (they stop it playing)', arr.errors);
    console.log(`FAIL ${name}: the score has errors`);
    return 1;
  }
  const notes = critic(song, arr).warnings;
  if (notes.length) printList('critic notes (repairs first)', notes);
  else console.log('critic notes: none');
  // (advice: a wrong note, or an ornament that one of them has alone)
  const parted = arr.errors.length ? [] : proofread(arr).map(proofText);
  if (parted.length) printList('two voices double each other but for one note', parted);
  if (notes.some((n) => n.startsWith('nothing plays'))) {
    console.log(`FAIL ${name}: nothing plays`);
    return 1;
  }
  const score = { importWarnings: imported?.report.warnings ?? [], criticNotes: notes };
  const issues = score.importWarnings.length + notes.length;
  if (options.notes != null) printNotes(song, arr, { voice: options.notes || null, bars: options.bars });
  if (options.notes != null || options.scoreOnly) return options.strict && issues ? 1 : 0;
  let failed = 0;
  const asked = song.loops || song.loop, loops = cuesOf(song);
  for await (const { cue, L, R, form, renderMs, stinger, loop } of performances(song, options)) {
    const m = ears(L, R);
    const v = checkAudio(m, { lufs: loops[cue]?.lufs ?? song.master?.lufs ?? -16 });
    if (loop) {
      // a loop that was asked for has to come round. A piece taken whole may end as pieces do: then it is not one
      const { seam, usual, range } = measureCue(loop, m.integrated_lufs), beat = (b) => b.dur / b.beats, [first, last] = [loop.bodyBars[0], loop.bodyBars.at(-1)];
      if (asked && range > 10) v.warnings.push(`loud and soft are ${range} LU apart: under a game, the soft passages go unheard`);
      if (asked && Math.abs(beat(last) / beat(first) - 1) > 0.03) v.warnings.push(`its last bar is ${beat(last) > beat(first) ? 'slower' : 'faster'} than its first (${Math.round(100 * Math.abs(beat(last) / beat(first) - 1))}%), so the tempo jumps each time it comes round`);
      if (seam > Math.max(5, 1.25 * usual)) (asked ? v.problems : v.warnings).push(`the level steps ${seam} dB where the loop comes round, ${usual} at most bar lines${asked ? '' : ' (a piece that ends is played once: --once)'}`);
      v.pass = !v.problems.length;
    }
    if (options.strict && issues) {
      v.pass = false;
      v.problems.push(`--strict: ${issues} import warning(s) or critic note(s) in the score`);
    }
    const label = options.once ? ', once' : ` ${stinger ? 'stinger ' : ''}${cue}`;
    show(`${name}${label} (rendered in ${(renderMs / 1000).toFixed(1)} s)`, m, v);
    const sections = sectionLoudness(song, L, R, form);
    if (sectionLine(sections)) console.log(`     ${sectionLine(sections)}`);
    if (loop && song.intensity?.length) console.log(`     intensity from 0 to 1: ${strengths(song, loop).join(', ')} LUFS`);
    writeFileSync(`out/${name}.${cue}.ears.json`, JSON.stringify({ ...m, score, sections, verdict: v }, null, 1));
    if (!v.pass) failed++;
  }
  return failed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), files = [];
  let nW = availableParallelism(), want, usage = false;
  const once = args.includes('--once'), strict = args.includes('--strict'), scoreOnly = args.includes('--score');
  let notes = null, bars = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--workers') nW = Number(args[++i]);
    else if (a === '--notes') { // a voice may follow, a file may too
      const next = args[i + 1];
      notes = next && !next.startsWith('--') && !SCORE.test(next) && !/\.mjs$/.test(next) && files.length ? args[++i] : '';
    } else if (a === '--bars') {
      bars = args[++i];
      if (!/^\d+(-\d+)?$/.test(bars ?? '')) usage = true;
    }
    else if (a === '--cue') {
      want = args[++i];
      if (!want || want.startsWith('--')) usage = true;
    } else if (!a.startsWith('--')) files.push(a);
    else if (!['--once', '--strict', '--score'].includes(a)) usage = true;
  }
  if (!files.length || usage || (once && want) || !Number.isSafeInteger(nW) || nW <= 0) {
    console.error('usage: npm run ears -- FILE.wav [...] | out/stems/<name> | songs/<name>.mjs | quest.abc | piece.krn | piece.mid | score.mxl [--cue NAME|all | --once] [--strict] [--score | --notes [VOICE] [--bars A-B]] [--workers N]');
    process.exit(args.includes('--help') ? 0 : 2);
  }
  mkdirSync('out', { recursive: true });
  const pool = files.some((f) => !/\.wav$/i.test(f) && !(existsSync(f) && statSync(f).isDirectory())) && nW > 1 && !scoreOnly && notes == null ? createPool(nW) : null;
  try {
    for (const f of files) {
      try {
        if (await checkFile(f, { once, strict, want, pool, scoreOnly, notes, bars })) process.exitCode = 1;
      } catch (err) {
        console.error(`FAIL ${basename(f)}: ${err.message}`);
        process.exitCode = 1;
      }
    }
  } finally {
    await pool?.close();
  }
}
