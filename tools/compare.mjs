// tools/compare.mjs: my-game-audio next to the other ways an agent can turn sheet music into sound. The same score
// goes to every renderer, as the format each one reads (the MusicXML, a MIDI file MuseScore makes from it, or ABC,
// LilyPond, Humdrum **kern or MML written from it); every render is cut to the same excerpt, matched in loudness and
// measured the same way. compare/README.md has the results and what each renderer needs; compare/pieces.json the scores.
//
//   npm run compare                          everything below, in order
//   npm run compare -- setup                 what is installed and what is missing; installs the browser libraries
//   npm run compare -- inputs                each piece's MIDI (MuseScore 3, one channel per instrument), ABC,
//                                            LilyPond (musicxml2ly), Humdrum (Verovio) and MML (tools/mxl2mml.py)
//   npm run compare -- render [PIECE...] [--only ID,ID]   each renderer, to out/compare/raw/PIECE.ID.wav
//   npm run compare -- measure [--no-score]  the excerpts, loudness-matched, to out/compare/clips/; the ears and
//                                            Audiobox Aesthetics on each; the numbers to compare/results.json and
//                                            the table in compare/README.md
//   npm run compare -- page                  the excerpts as MP3s in out/compare/web/, then the studio page
//                                            (web/build.mjs), whose Compare view plays them side by side or blind
//                                            (compare/LISTENING.md); each engine version measured stays in
//                                            compare/history.json, and its my-game-audio clips keep their own names
//   npm run compare -- audits [--from FILE]  the listening rounds the page saved (exported with db_list), checked and
//                                            named by number, to compare/audits.json; with them, the section "What
//                                            listeners picked" in compare/README.md
//
// Nothing here is committed but the numbers: renders, samples, soundfonts and recordings stay in out/ and ref/
// (CLAUDE.md, rule 1). The other renderers' sounds are downloaded on first use: the browser libraries from npm,
// their samples from where each library fetches them; the soundfonts come from Ubuntu's packages.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';
import { basename, dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { importScore } from '../engine/importers.mjs';
import { readMusicXMLText } from '../engine/musicxml.mjs';
import { renderSongParallel } from '../engine/parallel.mjs';
import { wav } from '../engine/render.mjs';
import { ears, checkAudio } from '../engine/ears.mjs';
import { lufs, limit } from '../engine/fx.mjs';
import { SR } from '../engine/dsp.mjs';
import { VERSION } from '../engine/version.mjs';
import { createPool } from './workers.mjs';
import { readWav } from './ears.mjs';
import { audiobox } from './takes.mjs';
import { stop } from './cli.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const DIR = resolve(process.env.MGA_COMPARE_DIR ?? join(ROOT, 'compare'));
export const OUT = resolve(process.env.MGA_COMPARE_OUT ?? join(ROOT, 'out', 'compare'));
const CACHE = join(OUT, 'cache');
const REF = join(ROOT, 'ref', 'compare');
const LIBS = { tone: '15.1.22', '@tonejs/midi': '2.0.28', abcjs: '6.7.3', sakuramml: '0.2.3', picoaudio: '1.1.2', '@coderline/alphatab': '1.9.0' };
const SONIVOX = join(CACHE, 'web', 'node_modules', '@coderline', 'alphatab', 'dist', 'soundfont', 'sonivox.sf2');
const FLUIDR3 = '/usr/share/sounds/sf2/FluidR3_GM.sf2';
const FREEPATS = '/etc/timidity/freepats.cfg';
const SALAMANDER_URL = 'https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SF2-V3+20200602.tar.xz';
const SALAMANDER = join(CACHE, 'sf2', 'SalamanderGrandPiano-SF2-V3+20200602', 'SalamanderGrandPiano-V3+20200602.sf2');
const TONEJS_INSTRUMENTS = 'https://nbrosowsky.github.io/tonejs-instruments/Tonejs-Instruments.js';
const MARK = ['<!-- compare:results -->', '<!-- /compare:results -->'];
const FINDING = ['<!-- compare:finding -->', '<!-- /compare:finding -->'];

/** The renderers, in the order the results list them. `input` is the format each reads; `only` limits it to pieces for that scoring. */
export const RENDERERS = [
  { id: 'mga', name: 'my-game-audio', input: 'mxl', sound: 'synthesis, no samples', how: 'node tools/render.mjs score.mxl' },
  { id: 'mga-abc', name: 'my-game-audio, from the ABC', input: 'abc', sound: 'synthesis, no samples', how: 'node tools/render.mjs score.abc' },
  { id: 'mga-midi', name: 'my-game-audio, from the MIDI', input: 'mid', sound: 'synthesis, no samples', how: 'node tools/render.mjs score.mid' },
  { id: 'mga-kern', name: 'my-game-audio, from the Humdrum', input: 'krn', sound: 'synthesis, no samples', how: 'node tools/render.mjs score.krn' },
  { id: 'musescore', name: 'MuseScore 3', input: 'mxl', sound: 'MuseScore_General SoundFont (86 MB) and its reverb', how: 'mscore3 -o out.wav score.mxl' },
  { id: 'fluidsynth', name: 'FluidSynth + FluidR3_GM', input: 'mid', sound: 'FluidR3_GM SoundFont (148 MB), default reverb and chorus', how: 'fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.mid' },
  { id: 'salamander', name: 'FluidSynth + Salamander Grand Piano', input: 'mid', only: 'piano', sound: 'Salamander Grand Piano V3 SoundFont (1.27 GB, 16 velocity layers)', how: 'fluidsynth -ni -F out.wav SalamanderGrandPiano-V3.sf2 score.mid' },
  { id: 'timidity', name: 'TiMidity++ + FreePats', input: 'mid', sound: "FreePats patches; Ubuntu's config takes the viola and double bass, which FreePats lacks, from FluidR3_GM", how: 'timidity -c freepats.cfg -Ow -o out.wav score.mid' },
  { id: 'music21', name: 'music21 + FluidSynth', input: 'mxl', sound: "music21's MIDI on the FluidR3_GM SoundFont (148 MB)", how: "converter.parse(score).toSoundingPitch().write('midi') (tools/mxl2mid.py); fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.mid" },
  { id: 'lilypond', name: 'LilyPond + FluidSynth', input: 'ly', sound: "LilyPond's MIDI (its articulate script) on the FluidR3_GM SoundFont (148 MB)", how: 'lilypond score.ly; fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.midi' },
  { id: 'verovio', name: 'Verovio + FluidSynth', input: 'krn', sound: "Verovio's MIDI on the FluidR3_GM SoundFont (148 MB)", how: 'toolkit.loadData(kern), toolkit.renderToMIDI(); fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.mid' },
  { id: 'abc2midi', name: 'abc2midi + FluidSynth', input: 'abc', sound: "abc2midi's MIDI on the FluidR3_GM SoundFont (148 MB)", how: 'abc2midi score.abc -o score.mid -NFER; fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.mid' },
  { id: 'sakuramml', name: 'sakuramml + FluidSynth', input: 'mml', web: true, sound: "sakuramml's MIDI on the FluidR3_GM SoundFont (148 MB)", how: 'compile_to_midi(mml) (sakuramml, WebAssembly); fluidsynth -ni -F out.wav FluidR3_GM.sf2 score.mid' },
  { id: 'picoaudio', name: 'sakuramml + PicoAudio.js', input: 'mml', web: true, sound: "synthesis: PicoAudio.js's plain waveforms (square, triangle, sawtooth, sine) and noise, playing sakuramml's MIDI", how: 'compile_to_midi(mml); new PicoAudio({ audioContext }), createNote(note) for each note' },
  { id: 'alphatab', name: 'alphaTab', input: 'mxl', web: true, sound: "alphaTab's synthesizer on its Sonivox SoundFont (1.4 MB)", how: 'ScoreLoader.loadScoreFromBytes(score), MidiFileGenerator, AlphaSynth.exportAudio' },
  { id: 'tone-sampler', name: 'Tone.js Sampler', input: 'mid', web: true, sound: 'recorded samples fetched by URL: Salamander piano (Tone.js), tonejs-instruments', how: 'new Tone.Sampler({ urls, baseUrl }) per track, @tonejs/midi' },
  { id: 'tone-synth', name: 'Tone.js PolySynth', input: 'mid', web: true, sound: 'synthesis: Tone.Synth voices (triangle)', how: "new Tone.PolySynth(Tone.Synth) per track, as @tonejs/midi's README" },
  { id: 'webaudio', name: 'Web Audio API by hand', input: 'mid', web: true, sound: 'synthesis: oscillators, filters, envelopes', how: 'OscillatorNode, GainNode, BiquadFilterNode, ConvolverNode' },
  { id: 'abcjs', name: 'abcjs', input: 'abc', web: true, sound: 'abcjs soundfont: recorded samples fetched per note', how: 'ABCJS.synth.CreateSynth: init, prime' },
];
export const RECORDING = { id: 'recording', name: 'a recording (people playing it)', input: '-', sound: 'a performance, for reference' };
/** The formats, as the results name them. */
export const FORMAT = { mxl: 'MusicXML', mid: 'MIDI', abc: 'ABC', krn: 'Humdrum', ly: 'LilyPond', mml: 'MML', '-': '-' };

export const readPieces = () => JSON.parse(readFileSync(join(DIR, 'pieces.json'), 'utf8'));
const inputPath = (piece, ext) => join(OUT, 'inputs', `${piece.id}.${ext}`);
const rawPath = (piece, r) => join(OUT, 'raw', `${piece.id}.${r}.wav`);
const clipPath = (piece, r) => join(OUT, 'clips', `${piece.id}.${r}.wav`);
const forPiece = (piece) => RENDERERS.filter((r) => !r.only || piece.scoring.startsWith(r.only));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const has = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`]).status === 0;
const run = (cmd, args, opt = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
  if (r.error || r.status !== 0) throw new Error(`${cmd} ${args.join(' ')}: ${r.error?.message ?? r.stderr?.trim().split('\n').slice(-3).join(' | ') ?? `exit ${r.status}`}`);
  return r;
};

// --- setup -----------------------------------------------------------------------------------------------------
function setup() {
  const missing = [];
  for (const [cmd, pkg] of [['mscore3', 'musescore3'], ['fluidsynth', 'fluidsynth'], ['timidity', 'timidity freepats'], ['ffmpeg', 'ffmpeg'], ['lilypond', 'lilypond'], ['musicxml2ly', 'lilypond'], ['abc2midi', 'abcmidi']]) {
    if (!has(cmd)) missing.push(pkg);
  }
  if (!existsSync(FLUIDR3)) missing.push('fluid-soundfont-gm');
  if (!existsSync(FREEPATS)) missing.push('freepats');
  if (!existsSync('/usr/share/sounds/sf3/MuseScore_General.sf3')) missing.push('musescore-general-soundfont');
  if (missing.length) console.log(`missing: sudo apt-get install ${[...new Set(missing)].join(' ')}`);
  const py = spawnSync('python3', ['-I', '-c', 'import music21'], { encoding: 'utf8' });
  if (py.status !== 0) console.log('missing: pip install music21 (tools/mxl2abc.py, mxl2mml.py and mxl2mid.py write the ABC, the MML and music21\'s MIDI)');
  const vrv = spawnSync('python3', ['-I', '-c', 'import verovio'], { encoding: 'utf8' });
  if (vrv.status !== 0) console.log('missing: pip install verovio (tools/kern_verovio.py: the Humdrum and its MIDI)');
  const web = join(CACHE, 'web');
  if (!Object.keys(LIBS).every((p) => existsSync(join(web, 'node_modules', p, 'package.json')))) {
    mkdirSync(web, { recursive: true });
    if (!existsSync(join(web, 'package.json'))) writeFileSync(join(web, 'package.json'), '{ "private": true }\n');
    console.log(`installing ${Object.entries(LIBS).map(([p, v]) => `${p}@${v}`).join(' ')} into ${relative(ROOT, web)}`);
    // no install scripts: the libraries are run in the browser page only
    run('npm', ['install', '--no-audit', '--no-fund', '--ignore-scripts', ...Object.entries(LIBS).map(([p, v]) => `${p}@${v}`)], { cwd: web });
  }
  if (!existsSync(SALAMANDER)) {
    console.log(`the Salamander piano SoundFont (310 MB download, 1.27 GB unpacked) is missing; the salamander renderer is skipped until:\n  mkdir -p ${relative(ROOT, dirname(dirname(SALAMANDER)))} && curl -L ${SALAMANDER_URL} | tar -xJ -C ${relative(ROOT, dirname(dirname(SALAMANDER)))}`);
  }
  console.log(missing.length || py.status !== 0 || vrv.status !== 0 ? 'setup: see above' : 'setup: every renderer is installed');
}

// --- inputs: the MIDI file and the ABC each renderer that cannot read MusicXML gets --------------------------------
/**
 * One channel per General MIDI program, so that a General MIDI synthesizer plays each part with its own instrument.
 * MuseScore writes more than 16 parts over two MIDI ports, numbering channels per port, and renderers that read one
 * port play two instruments on one channel (the Fifth's second oboe would play the viola's program); LilyPond deals
 * its 16 channels out again from the first past 16 staves; Verovio writes every track on the first channel. Each
 * track keeps its own program (its first program change, or else its channel's); `programs`, one for each track with
 * notes in order, replaces them. Parts with the same program share a channel, and the port marks go. `shared` counts
 * the channels that carried more than one program.
 */
export function oneChannelPerProgram(bytes, { programs = null } = {}) {
  const b = bytes;
  let p = 0;
  const u32 = () => ((b[p++] << 24) | (b[p++] << 16) | (b[p++] << 8) | b[p++]) >>> 0;
  const u16 = () => (b[p++] << 8) | b[p++];
  const vlq = () => {
    let v = 0, c;
    do {
      c = b[p++];
      v = (v << 7) | (c & 0x7f);
    } while (c & 0x80);
    return v;
  };
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'MThd') throw new Error('not a MIDI file');
  p = 4;
  const hlen = u32(), format = u16(), ntr = u16(), div = u16();
  p = 8 + hlen;
  const tracks = [];
  for (let t = 0; t < ntr; t++) {
    const id = String.fromCharCode(...b.subarray(p, p + 4));
    p += 4;
    const len = u32(), end = p + len;
    if (id !== 'MTrk') {
      p = end;
      continue;
    }
    const evs = [];
    let status = 0, port = 0, pending = 0;
    while (p < end) {
      const delta = vlq() + pending;
      pending = 0;
      let s = b[p];
      if (s & 0x80) p++;
      else s = status;
      if (s === 0xff) {
        const type = b[p++], l = vlq(), data = b.slice(p, p + l);
        p += l;
        if (type === 0x21) {
          port = data[0];
          pending = delta;
          continue;
        }
        evs.push({ delta, raw: [0xff, type, ...vlqBytes(l), ...data] });
        if (type === 0x2f) break;
      } else if (s === 0xf0 || s === 0xf7) {
        const l = vlq();
        evs.push({ delta, raw: [s, ...vlqBytes(l), ...b.slice(p, p + l)] });
        p += l;
      } else {
        status = s;
        const hi = s & 0xf0, n = hi === 0xc0 || hi === 0xd0 ? 1 : 2;
        evs.push({ delta, ch: s & 0x0f, hi, port, data: [...b.slice(p, p + n)] });
        p += n;
      }
    }
    p = end;
    // a port mark names the port of its whole track: MuseScore writes it after the track's program change
    for (const e of evs) if (e.hi) e.port = port;
    tracks.push(evs);
  }
  const program = new Map();
  for (const evs of tracks) for (const e of evs) if (e.hi === 0xc0 && !program.has(e.port * 16 + e.ch)) program.set(e.port * 16 + e.ch, e.data[0]);
  const carried = new Map(); // channel -> the programs its tracks play
  let k = 0;
  for (const evs of tracks) {
    const first = evs.find((e) => e.hi);
    if (!first) continue;
    if (programs && evs.some((e) => e.hi === 0x90)) {
      evs.program = programs[k++] ?? 0;
      for (const e of evs) if (e.hi === 0xc0) e.data = [evs.program];
      if (!evs.some((e) => e.hi === 0xc0)) evs.unshift({ delta: 0, hi: 0xc0, ch: first.ch, port: first.port, data: [evs.program] });
    } else evs.program = evs.find((e) => e.hi === 0xc0)?.data[0];
    const key = first.port * 16 + first.ch;
    if (first.ch !== 9) carried.set(key, (carried.get(key) ?? new Set()).add(evs.program ?? program.get(key) ?? 0));
  }
  const chanOf = new Map();
  const free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
  let next = 0;
  const channel = (e, own) => {
    if (e.ch === 9) return 9;
    const prog = own ?? program.get(e.port * 16 + e.ch) ?? 0;
    if (!chanOf.has(prog)) chanOf.set(prog, free[next++ % free.length]);
    return chanOf.get(prog);
  };
  const out = [77, 84, 104, 100, 0, 0, 0, 6, 0, format, ntr >> 8, ntr & 255, div >> 8, div & 255];
  for (const evs of tracks) {
    const body = [];
    for (const e of evs) {
      body.push(...vlqBytes(e.delta));
      if (e.raw) body.push(...e.raw);
      else body.push(e.hi | channel(e, evs.program), ...e.data);
    }
    out.push(77, 84, 114, 107, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255, ...body);
  }
  const shared = [...carried.values()].filter((s) => s.size > 1).length;
  return { bytes: Uint8Array.from(out), channels: Object.fromEntries([...chanOf].map(([prog, ch]) => [prog, ch])), shared };
}
function vlqBytes(v) {
  const out = [v & 0x7f];
  while ((v >>= 7)) out.unshift((v & 0x7f) | 0x80);
  return out;
}

/** Each part of a MusicXML score, in score order: its General MIDI program (from 0) and how many staves it has. */
export function scoreParts(xml) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...xml.matchAll(/<score-part\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/score-part>/g)].map(([, id, body]) => {
    const part = new RegExp(`<part\\b[^>]*\\bid="${esc(id)}"[^>]*>([\\s\\S]*?)</part>`).exec(xml)?.[1] ?? '';
    const staves = Math.max(1, ...[...part.matchAll(/<staves>(\d+)<\/staves>/g)].map((m) => +m[1]));
    return { id, program: Math.max(0, +(/<midi-program>(\d+)<\/midi-program>/.exec(body)?.[1] ?? 1) - 1), staves };
  });
}
/** The program of each staff, in score order: a part's for each of its staves (Verovio's MIDI has a track per staff). */
export const staffPrograms = (xml) => scoreParts(xml).flatMap((p) => Array(p.staves).fill(p.program));

/** LilyPond's names of the General MIDI programs (index: program from 0), from its own scm/lily/midi.scm. */
function lilypondNames() {
  const base = '/usr/share/lilypond';
  for (const v of existsSync(base) ? readdirSync(base) : []) {
    const f = join(base, v, 'scm', 'lily', 'midi.scm');
    if (!existsSync(f)) continue;
    const names = [];
    for (const m of readFileSync(f, 'utf8').matchAll(/\("([^"]+)" \. ,\(- (\d+) 1\)\)/g)) names[+m[2] - 1] ??= m[1];
    return names;
  }
  return [];
}

/**
 * musicxml2ly (LilyPond 2.24) and the MIDI score it writes (-m), put right where they would play other music than the
 * score's. Its MIDI score holds the staves in braces, one after another, so the Fifth's 18 staves would play in turn:
 * they go side by side (<< >>). It writes the dashed line after a cresc. as a trill span, which LilyPond's articulate
 * script plays as a trill for as long as the line: the spans go (the score's trills are trill marks, which stay). And
 * it names a staff's MIDI instrument from the instrument's name, a piano where it does not know it (the Fifth's
 * horns): where it wrote a piano and the score names another program, the staff gets that program's name.
 * `programs` is each part's program, `names` LilyPond's name for each program.
 */
export function fixLilypond(ly, programs = [], names = []) {
  let t = ly.replace(/[ \t]*\\(start|stop)TrillSpan\b/g, '');
  const open = '\\unfoldRepeats \\articulate {';
  const a = t.indexOf(open);
  if (a >= 0) {
    const close = t.lastIndexOf('}', t.indexOf('\\midi', a));
    if (close > a) t = `${t.slice(0, a)}\\unfoldRepeats \\articulate <<${t.slice(a + open.length, close)}>>${t.slice(close + 1)}`;
  }
  // each \score sets every part's staff instrument once, in score order
  return t.split(/(?=\\score\s*\{)/).map((block) => {
    const sets = [...block.matchAll(/\\set Staff\.midiInstrument = "([^"]*)"/g)];
    if (sets.length !== programs.length) return block;
    let k = 0;
    return block.replace(/\\set Staff\.midiInstrument = "([^"]*)"/g, (m, name) => {
      const p = programs[k++], gm = names[p];
      return name === 'acoustic grand' && p !== 0 && gm ? `\\set Staff.midiInstrument = "${gm}"` : m;
    });
  }).join('');
}

async function inputs() {
  mkdirSync(join(OUT, 'inputs'), { recursive: true });
  const names = lilypondNames();
  for (const piece of readPieces().pieces) {
    const score = join(ROOT, piece.score), bytes = readFileSync(score);
    if (sha256(bytes) !== piece.sha256) throw new Error(`${piece.score}: not the file pieces.json names (sha256 differs)`);
    const ms = inputPath(piece, 'musescore.mid');
    run('mscore3', ['-o', ms, score], { env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' } });
    const { bytes: mid, channels } = oneChannelPerProgram(readFileSync(ms));
    writeFileSync(inputPath(piece, 'mid'), mid);
    run('python3', ['-I', join(ROOT, 'tools', 'mxl2abc.py'), score, inputPath(piece, 'abc'), '--bars', String(piece.abcBars)]);
    console.log(`${piece.id}: ${relative(ROOT, inputPath(piece, 'mid'))} (programs on channels ${JSON.stringify(channels)}), ${relative(ROOT, inputPath(piece, 'abc'))} (first ${piece.abcBars} bars)`);
    // music21's MIDI (tools/mxl2mid.py), a channel per program; the ABC abc2midi reads (tuplets, channels)
    run('python3', ['-I', join(ROOT, 'tools', 'mxl2mid.py'), score, inputPath(piece, 'music21.mid')]);
    writeFileSync(inputPath(piece, 'music21.mid'), oneChannelPerProgram(readFileSync(inputPath(piece, 'music21.mid'))).bytes);
    run('python3', ['-I', join(ROOT, 'tools', 'mxl2abc.py'), score, inputPath(piece, 'abc2midi.abc'), '--bars', String(piece.abcBars), '--abc2midi']);
    // LilyPond: musicxml2ly's score with a \midi block (the render step compiles it); Humdrum: Verovio's converter,
    // with the score's tempo; MML: tools/mxl2mml.py
    const ly = inputPath(piece, 'ly');
    run('musicxml2ly', ['-m', '-o', ly, score]);
    const parts = scoreParts(await readMusicXMLText(bytes));
    writeFileSync(ly, fixLilypond(readFileSync(ly, 'utf8'), parts.map((p) => p.program), names));
    const krn = run('python3', ['-I', join(ROOT, 'tools', 'kern_verovio.py'), 'kern', score, inputPath(piece, 'krn')]);
    const mml = run('python3', ['-I', join(ROOT, 'tools', 'mxl2mml.py'), score, inputPath(piece, 'mml')]);
    console.log(`${piece.id}: ${relative(ROOT, ly)}; ${krn.stdout.trim().replace(`${OUT}/`, '')}; ${mml.stdout.trim().replace(`${OUT}/`, '')}`);
  }
}

// --- render ------------------------------------------------------------------------------------------------------
async function renderMga(piece, r, out, pool) {
  const file = r.input === 'mxl' ? join(ROOT, piece.score) : inputPath(piece, r.input);
  const imported = await importScore(readFileSync(file), { fileName: basename(file) });
  const res = await renderSongParallel(imported.song, { run: pool.run });
  writeFileSync(out, wav(res.L, res.R));
  return { voices: [...new Set(imported.report.parts.map((p) => `${p.name} -> ${p.preset}`))], importWarnings: imported.report.warnings?.length ?? 0 };
}

function fluidsynth(sf, mid, out) {
  if (!existsSync(sf)) throw new Error(`${sf} is missing (npm run compare -- setup)`);
  run('fluidsynth', ['-ni', '-q', '-F', out, '-T', 'wav', '-O', 'float', '-r', String(SR), sf, mid]);
}

/** The renderers that run here, not in the browser; a toolchain's own MIDI is kept beside its render (raw/*.mid). */
async function renderNative(piece, r, out, web) {
  const mid = inputPath(piece, 'mid'), own = out.replace(/\.wav$/, '.mid');
  if (r.id === 'musescore') run('mscore3', ['-o', out, join(ROOT, piece.score)], { env: { ...process.env, QT_QPA_PLATFORM: 'offscreen' } });
  else if (r.id === 'fluidsynth' || r.id === 'salamander') fluidsynth(r.id === 'fluidsynth' ? FLUIDR3 : SALAMANDER, mid, out);
  else if (r.id === 'timidity') run('timidity', ['-c', FREEPATS, '-Ow', '-s', String(SR), '-A', '60', '-o', out, mid]);
  else if (r.id === 'music21') {
    writeFileSync(own, readFileSync(inputPath(piece, 'music21.mid')));
    fluidsynth(FLUIDR3, own, out);
  } else if (r.id === 'abc2midi') {
    // -NFER: abc2midi doubles a note under a fermata in each voice that carries the mark, and the Fifth's voices
    // carry it on notes of different lengths (one carries none), so they drift apart: by the excerpt's last bar the
    // first violins would be two quarters behind the rest and the second bassoon two ahead
    run('abc2midi', [inputPath(piece, 'abc2midi.abc'), '-o', own, '-NFER']);
    fluidsynth(FLUIDR3, own, out);
  } else if (r.id === 'lilypond') {
    // LilyPond's MIDI, no PDF; past 16 staves its channels repeat, and there each program gets a channel of its own
    const base = out.replace(/\.wav$/, '');
    run('lilypond', ['-dno-print-pages', '-s', '-o', base, inputPath(piece, 'ly')]);
    const lily = readFileSync(`${base}.midi`), fixed = oneChannelPerProgram(lily);
    writeFileSync(own, fixed.shared ? fixed.bytes : lily);
    fluidsynth(FLUIDR3, own, out);
    return { channelsShared: fixed.shared };
  } else if (r.id === 'verovio') {
    // Verovio's MIDI: every staff on the first channel, with no program unless the Humdrum names one; each staff
    // plays its part's program from the score, on a channel of its own
    run('python3', ['-I', join(ROOT, 'tools', 'kern_verovio.py'), 'midi', inputPath(piece, 'krn'), own]);
    const programs = staffPrograms(await readMusicXMLText(readFileSync(join(ROOT, piece.score))));
    writeFileSync(own, oneChannelPerProgram(readFileSync(own), { programs }).bytes);
    fluidsynth(FLUIDR3, own, out);
  } else if (r.id === 'sakuramml') {
    // sakuramml compiles in the browser (WebAssembly); the MML gives each program its own channel already
    writeFileSync(own, await web.compileMml(readFileSync(inputPath(piece, 'mml'), 'utf8')));
    fluidsynth(FLUIDR3, own, out);
  } else throw new Error(`no native renderer ${r.id}`);
  return {};
}

function contentType(f) {
  return { '.js': 'text/javascript', '.mjs': 'text/javascript', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.json': 'application/json', '.abc': 'text/plain', '.mml': 'text/plain', '.mid': 'audio/midi', '.wasm': 'application/wasm', '.html': 'text/html' }[f.match(/\.[a-z0-9]+$/i)?.[0].toLowerCase()] ?? 'application/octet-stream';
}
const inside = (base, f) => {
  const full = resolve(base, f);
  return full.startsWith(resolve(base) + '/') ? full : null;
};

/** tonejs-instruments' sample list per instrument ({ violin: { A3: 'A3.[mp3|ogg]', ... } }), read from its loader as text. */
function tonejsInstruments() {
  const file = join(CACHE, 'samples', 'tonejs-instruments.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const js = join(CACHE, 'samples', 'Tonejs-Instruments.js');
  mkdirSync(dirname(js), { recursive: true });
  if (!existsSync(js)) run('curl', ['-sS', '-f', '-L', '-o', js, TONEJS_INSTRUMENTS]);
  const src = readFileSync(js, 'utf8'), lists = {};
  for (const m of src.matchAll(/'([a-z-]+)':\s*\{([^{}]*)\}/g)) {
    const notes = [...m[2].matchAll(/'([A-G]#?\d)'\s*:\s*'([^']+)'/g)];
    if (notes.length) lists[m[1]] = Object.fromEntries(notes.map((n) => [n[1], n[2]]));
  }
  writeFileSync(file, JSON.stringify(lists, null, 1));
  return lists;
}

async function webSession() {
  // the repository's dev dependency, or a Playwright installed globally (require looks where import does not)
  const { chromium } = await import('playwright').catch(() => createRequire(import.meta.url)('playwright'));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage();
  const libs = join(CACHE, 'web', 'node_modules');
  const page0 = `<!doctype html><meta charset="utf-8"><title>compare</title>
<script src="/lib/tone/build/Tone.js"></script><script src="/lib/@tonejs/midi/build/Midi.js"></script>
<script src="/lib/abcjs/dist/abcjs-basic-min.js"></script><script src="/lib/picoaudio/dist/browser/PicoAudio.js"></script>
<script type="module" src="/tools/compare-web.mjs"></script>`;
  let fetched = 0;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'compare.local') {
      const path = decodeURIComponent(url.pathname);
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: page0 });
      const score = path.startsWith('/score/') ? readPieces().pieces.find((p) => p.id === path.slice(7)) : null;
      const file = score ? join(ROOT, score.score) : path.startsWith('/lib/') ? inside(libs, path.slice(5)) : path.startsWith('/tools/') ? inside(join(ROOT, 'tools'), path.slice(7)) : path.startsWith('/inputs/') ? inside(join(OUT, 'inputs'), path.slice(8)) : null;
      if (file && existsSync(file)) return route.fulfill({ body: readFileSync(file), contentType: contentType(file) });
      return route.fulfill({ status: 404, body: 'not found' });
    }
    // a library's samples: fetched once, then served from the cache
    const file = inside(join(CACHE, 'samples'), `${url.hostname}${decodeURIComponent(url.pathname)}`);
    if (!file) return route.fulfill({ status: 404, body: '' });
    if (!existsSync(file)) {
      mkdirSync(dirname(file), { recursive: true });
      const r = spawnSync('curl', ['-sS', '-f', '-L', '--retry', '3', '-o', file, url.href]);
      if (r.status !== 0) return route.fulfill({ status: 404, body: '', headers: { 'access-control-allow-origin': '*' } });
      fetched++;
    }
    return route.fulfill({ body: readFileSync(file), contentType: contentType(file), headers: { 'access-control-allow-origin': '*' } });
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`    browser ${m.type()}: ${m.text().slice(0, 200)}`);
  });
  await page.goto('http://compare.local/');
  await page.waitForFunction(() => window.compareReady === true);
  return {
    async render(piece, r, out, seconds) {
      fetched = 0; // the samples this render downloaded (the rest came from the cache)
      const job = { midi: `/inputs/${piece.id}.mid`, abc: `/inputs/${piece.id}.abc`, mml: `/inputs/${piece.id}.mml`, score: `/score/${piece.id}`, seconds, samples: r.id === 'tone-sampler' ? tonejsInstruments() : null };
      const res = await page.evaluate(([id, j]) => window.renderPiece(id, j), [r.id, job]);
      writeFileSync(out, Buffer.from(res.wav, 'base64'));
      if (res.midi) writeFileSync(out.replace(/\.wav$/, '.mid'), Buffer.from(res.midi, 'base64'));
      return { browserMs: res.ms, samplesFetched: fetched, ...(res.notes != null ? { notes: res.notes } : {}) };
    },
    /** MML to a MIDI file, by sakuramml in the page. */
    async compileMml(mml) {
      const res = await page.evaluate((text) => window.compileMml(text), mml);
      if (res.log.trim()) console.log(`    sakuramml: ${res.log.trim().slice(0, 300)}`);
      return Buffer.from(res.midi, 'base64');
    },
    close: () => browser.close(),
  };
}

async function render(ids, only) {
  const { pieces, excerpt } = readPieces();
  mkdirSync(join(OUT, 'raw'), { recursive: true });
  const pool = createPool(availableParallelism());
  let web = null;
  try {
    for (const piece of pieces.filter((p) => !ids.length || ids.includes(p.id))) {
      for (const r of forPiece(piece).filter((x) => !only || only.includes(x.id))) {
        const out = rawPath(piece, r.id), t0 = Date.now();
        process.stdout.write(`${piece.id} / ${r.name}: `);
        try {
          let info = {};
          if (r.id.startsWith('mga')) info = await renderMga(piece, r, out, pool);
          else if (r.web && r.id !== 'sakuramml') {
            web ??= await webSession();
            info = await web.render(piece, r, out, excerpt + 8);
          } else {
            if (r.web) web ??= await webSession();
            info = await renderNative(piece, r, out, web);
          }
          const secs = (Date.now() - t0) / 1000;
          writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify({ renderer: r.id, renderSeconds: secs, ...info }, null, 1));
          console.log(`${secs.toFixed(1)} s`);
        } catch (e) {
          console.log(`FAILED: ${e.message.slice(0, 400)}`);
        }
      }
    }
  } finally {
    await pool.close();
    await web?.close();
  }
}

// --- measure: the same excerpt of every render, at the same loudness --------------------------------------------
/** The first `seconds` of a render from its first sound, faded out over 3 s, at -16 LUFS under a -1 dBTP ceiling. */
export function excerpt(L, R, seconds, { fade = 3 } = {}) {
  let peak = 0;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const floor = peak * 0.01;
  let start = 0;
  while (start < L.length && Math.abs(L[start]) < floor && Math.abs(R[start]) < floor) start++;
  start = Math.max(0, start - Math.round(0.01 * SR));
  const n = Math.min(L.length - start, Math.round(seconds * SR));
  const a = L.slice(start, start + n), b = R.slice(start, start + n);
  const nf = Math.min(n, Math.round(fade * SR));
  for (let i = 0; i < nf; i++) {
    const g = 0.5 + 0.5 * Math.cos((Math.PI * (i + 1)) / nf);
    a[n - nf + i] *= g;
    b[n - nf + i] *= g;
  }
  // the limiter takes a little loudness from peaky renders: gain again until the excerpt sits at -16 LUFS
  let gainDb = 0;
  for (let k = 0; k < 4; k++) {
    const g = -16 - lufs(a, b);
    if (k > 0 && Math.abs(g) < 0.05) break;
    const gain = 10 ** (g / 20);
    for (let i = 0; i < n; i++) {
      a[i] *= gain;
      b[i] *= gain;
    }
    gainDb += g;
    limit(a, b, { ceiling: -1 });
  }
  return { L: a, R: b, lead: start / SR, gainDb };
}

/**
 * The pitch classes a clip sounds, C first, summing to 1: 16384-point spectra of its first `seconds` (a hop of 8192),
 * their energy from 60 Hz to 2 kHz within a third of a semitone of a pitch. Two renders of the same notes have chromas
 * close to a cosine of 1, whatever their instruments.
 */
export function chroma(L, R, { seconds = 60, sr = SR } = {}) {
  const N = 16384, hop = 8192, n = Math.min(L.length, Math.round(seconds * sr));
  const win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const power = new Float64Array(N / 2 + 1), re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= n; s += hop) {
    for (let i = 0; i < N; i++) {
      re[i] = 0.5 * (L[s + i] + R[s + i]) * win[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let i = 0; i <= N / 2; i++) power[i] += re[i] * re[i] + im[i] * im[i];
  }
  const c = new Array(12).fill(0);
  for (let i = 1; i <= N / 2; i++) {
    const f = (i * sr) / N;
    if (f < 60 || f > 2000) continue;
    const semis = 12 * Math.log2(f / 440);
    if (Math.abs(semis - Math.round(semis)) >= 1 / 3) continue;
    c[(((Math.round(semis) + 9) % 12) + 12) % 12] += Math.sqrt(power[i]);
  }
  const sum = c.reduce((a, v) => a + v, 0) || 1;
  return c.map((v) => v / sum);
}
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2;
        const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr;
        im[q] = im[p] - ti;
        re[p] += tr;
        im[p] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}
export const cosine = (a, b) => {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return ab / (Math.sqrt(aa * bb) || 1);
};

/** A WAV file at 44.1 kHz: read directly, or decoded by ffmpeg (other rates, Ogg, MP3). */
function readAudio(file) {
  const bytes = readFileSync(file);
  if (file.endsWith('.wav')) {
    const w = readWav(bytes);
    if (w.sr === SR) return w;
  }
  const tmp = join(OUT, 'clips', `.decode-${process.pid}.wav`);
  run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-ar', String(SR), '-ac', '2', '-c:a', 'pcm_f32le', tmp]);
  return readWav(readFileSync(tmp));
}

function measure({ score = true } = {}) {
  const { pieces, excerpt: seconds } = readPieces();
  mkdirSync(join(OUT, 'clips'), { recursive: true });
  const results = { date: new Date().toISOString().slice(0, 10), engine: VERSION, excerpt: seconds, pieces: {} };
  const wavs = [];
  for (const piece of pieces) {
    const rows = {}, chromas = {};
    const list = [...forPiece(piece), RECORDING];
    for (const r of list) {
      const raw = r === RECORDING ? [join(REF, `${piece.id}.ogg`), join(REF, `${piece.id}.wav`)].find(existsSync) : rawPath(piece, r.id);
      if (!raw || !existsSync(raw)) continue;
      const a = readAudio(raw);
      const c = excerpt(a.L, a.R, seconds);
      const out = clipPath(piece, r.id);
      writeFileSync(out, wav(c.L, c.R));
      const m = ears(c.L, c.R), v = checkAudio(m);
      const info = existsSync(raw.replace(/\.wav$/, '.json')) && raw.endsWith('.wav') ? JSON.parse(readFileSync(raw.replace(/\.wav$/, '.json'), 'utf8')) : {};
      rows[r.id] = {
        length: +(a.L.length / SR).toFixed(1), renderSeconds: info.renderSeconds != null ? +info.renderSeconds.toFixed(1) : null,
        lead: +c.lead.toFixed(2), gainDb: +c.gainDb.toFixed(1), lufs: m.integrated_lufs, truePeak: m.true_peak_dbtp, clicks: m.clicks,
        key: m.key_est, balance: m.balance_pct, warnings: v.warnings.map((w) => w.split(';')[0]),
      };
      wavs.push([piece.id, r.id, out]);
      chromas[r.id] = chroma(c.L, c.R);
      console.log(`${piece.id} / ${r.name}: ${rows[r.id].length} s rendered; excerpt at ${m.integrated_lufs} LUFS (gain ${rows[r.id].gainDb} dB), ${m.clicks} clicks, key ~ ${m.key_est}`);
    }
    // the same notes? each excerpt's pitch classes against my-game-audio's, from the MusicXML
    if (chromas.mga) for (const id of Object.keys(rows)) rows[id].sameNotes = +cosine(chromas[id], chromas.mga).toFixed(3);
    results.pieces[piece.id] = rows;
  }
  // six excerpts at a time: the model takes its whole batch at once, and 21 excerpts asked for 13.6 GB
  for (let i = 0; score && i < wavs.length; i += 6) {
    const batch = wavs.slice(i, i + 6), box = audiobox(batch.map((w) => w[2]));
    if (box.error) {
      console.log(`Audiobox Aesthetics: not scored (${box.error})`);
      break;
    }
    batch.forEach(([p, r], k) => (results.pieces[p][r].audiobox = box.scores[k]));
    console.log(`Audiobox Aesthetics: ${batch.map(([p, r], k) => `${p}.${r} ${box.scores[k].CE}`).join(', ')}`);
  }
  results.sounds = soundBytes();
  writeFileSync(join(DIR, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);
  writeTable(results);
  recordHistory(results, pieces);
}

const fmt = (x) => (x == null ? '-' : x.toFixed(2));
/** How many seconds of music a renderer makes per second, on this machine (my-game-audio on all its cores). */
export const speed = (x) => (x.renderSeconds ? x.length / x.renderSeconds : null);
const fmtSpeed = (v) => (v == null ? '-' : `${v.toFixed(v < 10 ? 1 : 0)}x`);
export function table(results, pieces = readPieces().pieces) {
  const out = [];
  for (const piece of pieces) {
    const rows = results.pieces[piece.id] ?? {};
    out.push(`**${piece.title}** (${piece.composer}, ${piece.scoring.split(':')[0]}): the first ${results.excerpt} s of each render,\nmatched in loudness.`, '');
    out.push('| Renderer | Reads | Sound | Enjoyment | Quality | Complexity | Usefulness | Speed | Same notes | Clicks | Key heard |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    const order = [...RENDERERS, RECORDING].filter((r) => rows[r.id]);
    for (const r of order) {
      const x = rows[r.id], b = x.audiobox ?? {};
      const name = r.id === 'mga' ? `**${r.name}**` : r.name;
      out.push(`| ${name} | ${FORMAT[r.input] ?? r.input} | ${r.sound} | ${fmt(b.CE)} | ${fmt(b.PQ)} | ${fmt(b.PC)} | ${fmt(b.CU)} | ${fmtSpeed(speed(x))} | ${fmt(x.sameNotes)} | ${x.clicks} | ${x.key} |`);
    }
    out.push('');
  }
  return out.join('\n');
}
function writeTable(results) {
  const file = join(DIR, 'README.md');
  if (!existsSync(file)) return;
  const text = readFileSync(file, 'utf8');
  const a = text.indexOf(MARK[0]), b = text.indexOf(MARK[1]);
  if (a < 0 || b < 0) return;
  writeFileSync(file, `${text.slice(0, a + MARK[0].length)}\n${table(results)}${text.slice(b)}`);
}

// --- page: listen side by side, or blind ----------------------------------------------------------------------
/** Bytes of recorded sound each sampled renderer loads: its SoundFont or patches, or the samples its library fetched. */
export function soundBytes() {
  const size = (f) => {
    try {
      const st = statSync(f);
      return st.isDirectory() ? readdirSync(f).reduce((n, x) => n + size(join(f, x)), 0) : st.size;
    } catch {
      return 0;
    }
  };
  const fetched = (...hosts) => hosts.reduce((n, h) => n + size(join(CACHE, 'samples', h)), 0);
  return {
    musescore: size('/usr/share/sounds/sf3/MuseScore_General.sf3'), fluidsynth: size(FLUIDR3), salamander: size(SALAMANDER),
    lilypond: size(FLUIDR3), verovio: size(FLUIDR3), sakuramml: size(FLUIDR3), music21: size(FLUIDR3), abc2midi: size(FLUIDR3),
    alphatab: size(SONIVOX),
    timidity: size('/usr/share/midi/freepats'), 'tone-sampler': fetched('tonejs.github.io', 'nbrosowsky.github.io'),
    abcjs: fetched('paulrosen.github.io'),
  };
}
/** compare/README.md's finding, as HTML paragraphs: its text escaped, then **bold** and `code`. */
function findingHtml() {
  const file = join(DIR, 'README.md'), text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const a = text.indexOf(FINDING[0]), b = text.indexOf(FINDING[1]);
  if (a < 0 || b < a) return [];
  const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  return text.slice(a + FINDING[0].length, b).trim().split(/\n\s*\n/).filter(Boolean)
    .map((p) => esc(p.replace(/\s*\n\s*/g, ' ')).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`(.+?)`/g, '<code>$1</code>'));
}
const megabytes = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e7 ? `${Math.round(b / 1e6)} MB` : `${(b / 1e6).toFixed(1)} MB`);

// --- history: my-game-audio at each engine version measured ---------------------------------------------------------
/** my-game-audio's own rows: the MusicXML route (`mga`), the others (`mga-abc`...), and earlier versions (`mga@0.27.1`). */
const ours = (id) => id.startsWith('mga');
/** A row's name: an earlier version's carries its engine version (`my-game-audio 0.27.1, from the ABC`). */
export function nameOf(id) {
  const [base, engine] = id.split('@'), r = RENDERERS.find((x) => x.id === base);
  if (!r) return id;
  return engine ? r.name.replace('my-game-audio', `my-game-audio ${engine}`) : r.name;
}
/** compare/history.json: one line for each engine version measured, oldest first. */
export function readHistory() {
  const file = join(DIR, 'history.json');
  const h = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  return { versions: Array.isArray(h?.versions) ? h.versions : [] };
}
// a row's MP3 beside the page: my-game-audio's under its engine version, so a new version's clips never replace an old one's
const clipFile = (pieceId, id, engine) => (ours(id) ? `web/${pieceId}.${id}.v${engine}.mp3` : `web/${pieceId}.${id}.mp3`);
const fileOf = (pieceId, id, results, entry) => entry?.pieces?.[pieceId]?.rows?.[id]?.file ?? clipFile(pieceId, id, results.engine);
/**
 * The results as one line of history: for each piece, how many renderers were scored (my-game-audio from the MusicXML
 * and the others), the best of the others, and each of my-game-audio's routes: enjoyment, quality, the place it takes
 * among the others, and its clip. A version measured again keeps its clips' names (`prev`).
 */
export function historyEntry(results, pieces, prev = null, file = clipFile) {
  const entry = { engine: results.engine, date: results.date, pieces: {} };
  for (const piece of pieces) {
    const rows = results.pieces[piece.id] ?? {};
    const others = Object.entries(rows).filter(([id, x]) => id !== 'recording' && !ours(id) && x.audiobox);
    const best = [...others].sort((a, b) => b[1].audiobox.CE - a[1].audiobox.CE)[0];
    const mine = Object.entries(rows).filter(([id]) => ours(id));
    if (!mine.length) continue;
    entry.pieces[piece.id] = {
      of: others.length + 1,
      best: best ? { id: best[0], CE: best[1].audiobox.CE } : null,
      rows: Object.fromEntries(mine.map(([id, x]) => [id, {
        CE: x.audiobox?.CE ?? null, PQ: x.audiobox?.PQ ?? null,
        place: x.audiobox ? 1 + others.filter(([, y]) => y.audiobox.CE > x.audiobox.CE).length : null,
        file: prev?.pieces?.[piece.id]?.rows?.[id]?.file ?? file(piece.id, id, results.engine),
      }])),
    };
  }
  return entry;
}
/** Records the results in compare/history.json: a new line for a new engine version, its own line again for the same one. */
export function recordHistory(results, pieces = readPieces().pieces, file = clipFile) {
  const { versions } = readHistory(), k = versions.findIndex((v) => v.engine === results.engine);
  const entry = historyEntry(results, pieces, versions[k] ?? null, file);
  if (k >= 0) versions[k] = entry;
  else versions.push(entry);
  const about = "my-game-audio at each engine version npm run compare measured: for each piece, its routes' Audiobox enjoyment (CE) and quality (PQ), the place each takes among the other renderers (of: how many, counting it), the best of the others, and each clip's file beside the studio page. Written by tools/compare.mjs measure.";
  writeFileSync(join(DIR, 'history.json'), `{\n  "about": ${JSON.stringify(about)},\n  "versions": [\n${versions.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]\n}\n`);
  return entry;
}

// --- page: the comparison in the studio (web/build.mjs) ---------------------------------------------------------------
const KEEP = 2; // my-game-audio's clips from this many earlier versions stay in the comparison, to hear the progress
/**
 * The comparison as the studio page shows it: the pieces, every row's numbers and clip (`web/PIECE.ID.mp3` beside the
 * page), my-game-audio's clips from the last two versions before this one, and the history. Reads committed files
 * only, so the page builds without the renders.
 */
export function pageData() {
  const { pieces } = readPieces();
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const { versions } = readHistory();
  const entry = versions.find((v) => v.engine === results.engine);
  const older = versions.filter((v) => v.engine !== results.engine).slice(-KEEP).reverse();
  const sampled = Object.entries(results.sounds ?? soundBytes()).filter(([, b]) => b > 0).sort((a, b) => a[1] - b[1]);
  const named = ([id, b]) => `${megabytes(b)} (${RENDERERS.find((r) => r.id === id).name})`;
  const numbers = (x) => ({ length: x.length, renderSeconds: x.renderSeconds, sameNotes: x.sameNotes, warnings: x.warnings, audiobox: x.audiobox ?? null });
  const data = pieces.map((piece) => {
    const rows = results.pieces[piece.id] ?? {};
    const items = forPiece(piece).filter((r) => rows[r.id]).map((r) => ({
      id: r.id, name: r.name, input: r.input, sound: r.sound, how: r.how, file: fileOf(piece.id, r.id, results, entry), ...numbers(rows[r.id]),
      ...(ours(r.id) ? { engine: results.engine, measured: results.date } : {}),
    }));
    for (const v of older) {
      const x = v.pieces?.[piece.id]?.rows?.mga, r = RENDERERS[0];
      if (x?.file) items.push({ id: `mga@${v.engine}`, name: nameOf(`mga@${v.engine}`), input: r.input, sound: r.sound, how: r.how, file: x.file, audiobox: x.CE != null ? { CE: x.CE, PQ: x.PQ } : null, engine: v.engine, measured: v.date });
    }
    const rec = rows.recording ? { audiobox: rows.recording.audiobox ?? null, ...piece.recording } : null;
    return { id: piece.id, title: piece.title, short: piece.short, composer: piece.composer, year: piece.year, scoring: piece.scoring, source: piece.source, items, recording: rec };
  });
  const brief = (v) => ({
    engine: v.engine, date: v.date,
    pieces: Object.fromEntries(Object.entries(v.pieces ?? {}).map(([id, p]) => [id, { of: p.of, best: p.best ? { ...p.best, name: nameOf(p.best.id) } : null, rows: { mga: p.rows?.mga ? { CE: p.rows.mga.CE, PQ: p.rows.mga.PQ, place: p.rows.mga.place } : null } }])),
  });
  return {
    excerpt: results.excerpt, engine: results.engine, date: results.date,
    sampleRange: sampled.length ? `${named(sampled[0])} to ${named(sampled[sampled.length - 1])}` : '',
    finding: findingHtml(), pieces: data, history: { versions: versions.map(brief) },
  };
}
/** The excerpts as MP3s beside the studio page (out/compare/web/), then the page (web/build.mjs). */
function page() {
  const { pieces } = readPieces();
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const entry = readHistory().versions.find((v) => v.engine === results.engine);
  let n = 0;
  for (const piece of pieces) {
    for (const r of forPiece(piece)) {
      const clip = clipPath(piece, r.id);
      if (!results.pieces[piece.id]?.[r.id] || !existsSync(clip)) continue;
      // an MP3 newer than its excerpt is the same encode
      const mp3 = join(OUT, fileOf(piece.id, r.id, results, entry));
      mkdirSync(dirname(mp3), { recursive: true });
      if (!existsSync(mp3) || statSync(mp3).mtimeMs < statSync(clip).mtimeMs) run('ffmpeg', ['-v', 'error', '-y', '-i', clip, '-c:a', 'libmp3lame', '-b:a', '160k', mp3]);
      n++;
    }
  }
  console.log(`${relative(ROOT, join(OUT, 'web'))}: ${n} clips as MP3`);
  run(process.execPath, [join(ROOT, 'web', 'build.mjs')], { stdio: 'inherit' });
}

// --- audits: what listeners picked, against the model --------------------------------------------------------------
const AUDITS = ['<!-- compare:audits -->', '<!-- /compare:audits -->'];
/** The words a listener can give a row on the page (compare/LISTENING.md): the first four are reasons to like it. */
export const WORDS = { real: 'Real', game: 'Game-like', clear: 'Clear', rich: 'Rich', harsh: 'Harsh', muddy: 'Muddy', thin: 'Thin', dry: 'Dry', echoey: 'Echoey', robotic: 'Robotic', unbalanced: 'Unbalanced', glitchy: 'Glitchy' };
const LISTENED_ON = ['headphones', 'earbuds', 'phone', 'laptop', 'speakers', 'car', 'other'];

/**
 * Listening rounds from the page's store (db_list's file: one document a line, the round under `data`), from its "Copy
 * my picks" (a round a line, or a JSON array) or from compare/audits.json, each text read on its own. Each round is
 * checked against the pieces and their renderers; unknown rows, marks and words are dropped, and a round that names
 * no piece is skipped. They come back in the order they were made, each listener's name replaced by a number in the
 * order they first listened, the day without the time and no notes: what is committed says nothing about who listened.
 * A round made on an earlier engine version heard that version: its `mga` rows become `mga@VERSION` once the results
 * are newer (`engine`, the results' version; `versions`, compare/history.json's). A knockout round (`from: 'knockout'`,
 * compare/LISTENING.md) keeps how many rounds it ran and how far each clip got (`depth`).
 */
export function readRounds(texts, pieces = readPieces().pieces, { engine = measuredEngine(), versions = readHistory().versions } = {}) {
  const entries = [];
  for (const text of [texts].flat()) {
    try {
      const all = JSON.parse(text);
      entries.push(...(Array.isArray(all) ? all : Array.isArray(all?.rounds) ? all.rounds : [all]));
    } catch {
      for (const line of text.split('\n').filter((l) => l.trim())) {
        try {
          entries.push(JSON.parse(line));
        } catch { /* not a round */ }
      }
    }
  }
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const byId = new Map();
  for (const e of entries) {
    const x = e?.data && typeof e.data === 'object' ? { ...e.data, id: e.id } : e;
    const piece = pieces.find((p) => p.id === x?.piece);
    if (!piece || !Array.isArray(x.marks) || typeof x.id !== 'string' || !/^[A-Za-z0-9_.~:@+-]{1,200}$/.test(x.id)) continue;
    const ids = new Set([...forPiece(piece).map((r) => r.id), ...olderIds(piece, engine, versions)]), seen = new Set();
    const made = str(x.engine, 20), from = ['paper', 'knockout'].includes(x.from) ? x.from : 'page', ko = from === 'knockout';
    const idOf = (id) => (typeof id === 'string' && ours(id) && !id.includes('@') && made && engine && made !== engine ? `${id}@${made}` : id);
    const count = (v) => (Number.isInteger(v) && v >= 0 ? Math.min(v, 99) : 0);
    const marks = x.marks.map((m) => ({ ...m, id: idOf(m?.id) })).filter((m) => ids.has(m.id) && !seen.has(m.id) && seen.add(m.id)).map((m) => {
      const mark = m.mark === 'better' || m.mark === 'good' ? m.mark : '';
      return {
        id: m.id, letter: /^[A-Z]$/.test(m.letter) ? m.letter : '', mark,
        rank: mark === 'better' && Number.isInteger(m.rank) && m.rank > 0 ? m.rank : 0,
        tags: Array.isArray(m.tags) ? [...new Set(m.tags.filter((w) => Object.hasOwn(WORDS, w)))] : [],
        ...(ko ? { depth: count(m.depth) } : {}),
      };
    });
    const at = str(x.at, 40);
    byId.set(x.id, {
      id: x.id, piece: piece.id, name: str(x.listener, 40).trim().toLowerCase(), on: LISTENED_ON.includes(x.on) ? x.on : '',
      at, from, engine: made, measured: str(x.measured, 10), marks, ...(ko ? { rounds: Math.max(1, count(x.rounds)) } : {}),
    });
  }
  const rounds = [...byId.values()].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const number = new Map();
  return rounds.map(({ id, piece, name, on, at, from, engine: made, measured, marks, rounds: n }) => {
    if (!number.has(name)) number.set(name, `listener ${number.size + 1}`);
    return { id, piece, listener: number.get(name), on, at: /^\d{4}-\d{2}-\d{2}/.test(at) ? at.slice(0, 10) : '', from, engine: made, measured, marks, ...(n ? { rounds: n } : {}) };
  });
}
// the engine version compare/results.json measured
const measuredEngine = () => {
  const file = join(DIR, 'results.json');
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).engine : VERSION;
};
// my-game-audio's rows from versions before ENGINE that history keeps for a piece: `mga@0.27.1`, `mga-abc@0.27.1`...
const olderIds = (piece, engine, versions) => versions.filter((v) => v.engine !== engine).flatMap((v) => Object.keys(v.pieces?.[piece.id]?.rows ?? {}).map((id) => `${id}@${v.engine}`));

// ranks with ties averaged, the highest value first
function avgRanks(values) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]), ranks = [];
  for (let k = 0; k < order.length;) {
    let j = k;
    while (j + 1 < order.length && order[j + 1][0] === order[k][0]) j++;
    for (let m = k; m <= j; m++) ranks[order[m][1]] = (k + j) / 2 + 1;
    k = j + 1;
  }
  return ranks;
}
/** Spearman's rank correlation, ties averaged; null below three pairs or when one side is all ties. */
export function spearman(a, b) {
  if (a.length < 3) return null;
  const ra = avgRanks(a), rb = avgRanks(b), mean = (a.length + 1) / 2;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (ra[i] - mean) * (rb[i] - mean);
    da += (ra[i] - mean) ** 2;
    db += (rb[i] - mean) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : null;
}
const pointsOf = (r, id) => {
  const m = r.marks.find((x) => x.id === id);
  return m ? (m.mark === 'better' ? 2 : m.mark === 'good' ? 1 : 0) : null;
};

/**
 * Each piece's rows as listeners marked them, beside the model's enjoyment score: points (Better 2, Good 1, not good
 * 0, the mean over the rounds that heard the row), the marks, the words, a place for each (1 plus the rows above it),
 * Spearman's rho between the two, and how a listener who heard a piece twice agrees with themselves.
 */
export function auditStats(rounds, results, pieces = readPieces().pieces, versions = readHistory().versions) {
  return pieces.map((piece) => {
    const rs = rounds.filter((r) => r.piece === piece.id), measured = results.pieces[piece.id] ?? {};
    // an earlier version of my-game-audio counts once a round heard it, at the enjoyment history recorded for it
    const heardIds = new Set(rs.flatMap((r) => r.marks.map((m) => m.id)));
    const older = Object.fromEntries(olderIds(piece, results.engine, versions).filter((id) => heardIds.has(id)).map((id) => {
      const [base, engine] = id.split('@');
      return [id, versions.find((v) => v.engine === engine).pieces[piece.id].rows[base].CE];
    }));
    const ids = [...forPiece(piece).map((r) => r.id).filter((id) => measured[id]), ...Object.keys(older)];
    const rows = ids.map((id) => {
      const s = { id, name: nameOf(id), heard: 0, better: 0, good: 0, none: 0, ranks: [], words: {}, CE: id in older ? older[id] : measured[id].audiobox?.CE ?? null };
      for (const r of rs) {
        const m = r.marks.find((x) => x.id === id);
        if (!m) continue;
        s.heard++;
        if (m.mark === 'better') {
          s.better++;
          s.ranks.push(m.rank);
        } else if (m.mark === 'good') s.good++;
        else s.none++;
        for (const w of m.tags) s.words[w] = (s.words[w] ?? 0) + 1;
      }
      s.points = s.heard ? (2 * s.better + s.good) / s.heard : null;
      s.rank = s.ranks.length ? s.ranks.reduce((x, y) => x + y, 0) / s.ranks.length : Infinity;
      return s;
    });
    const heard = rows.filter((s) => s.heard), scored = rows.filter((s) => s.CE != null);
    for (const s of rows) {
      s.model = s.CE == null ? null : 1 + scored.filter((x) => x.CE > s.CE).length;
      s.listeners = s.heard ? 1 + heard.filter((x) => x.points > s.points).length : null;
    }
    const both = heard.filter((s) => s.CE != null), half = scored.length / 2;
    for (const s of both) {
      s.liked = s.points >= 1;
      s.top = s.model <= half;
    }
    const repeat = [...new Set(rs.map((r) => r.listener))].map((who) => {
      const mine = rs.filter((r) => r.listener === who), first = mine[0], last = mine.at(-1);
      const same = ids.filter((id) => pointsOf(first, id) != null && pointsOf(last, id) != null);
      return { listener: who, rounds: mine.length, rho: mine.length > 1 ? spearman(same.map((id) => pointsOf(first, id)), same.map((id) => pointsOf(last, id))) : null };
    }).filter((x) => x.rounds > 1);
    return {
      piece, rounds: rs.length, listeners: new Set(rs.map((r) => r.listener)).size, rows, pairs: both.length,
      rho: spearman(both.map((s) => s.points), both.map((s) => s.CE)), agree: both.filter((s) => s.liked === s.top).length, repeat,
    };
  });
}

// a paragraph at the README's width, its later lines indented
const wrap = (text, indent = '', width = 117) => text.split(' ').reduce((lines, w) => {
  const last = lines.at(-1);
  if (last && (last + ' ' + w).length <= width) lines[lines.length - 1] = `${last} ${w}`;
  else lines.push(last == null ? w : `${indent}${w}`);
  return lines;
}, []).join('\n');
/** The section "What listeners picked" in compare/README.md, from the rounds and the measured results. */
export function auditTable(rounds, results, pieces = readPieces().pieces, versions = readHistory().versions) {
  if (!rounds.length) return 'No rounds yet: compare/LISTENING.md says how to make one on the page.';
  const n = (k, one) => `${k} ${k === 1 ? one : `${one}s`}`, rho = (x) => (x == null ? '-' : x.toFixed(2));
  const days = [...new Set(rounds.map((r) => r.at).filter(Boolean))].sort(), paper = rounds.filter((r) => r.from === 'paper').length;
  const knockouts = rounds.filter((r) => r.from === 'knockout').length;
  const how = [paper && `${paper} entered from paper`, knockouts && `${knockouts} ${knockouts === 1 ? 'a knockout' : 'knockouts'}`].filter(Boolean).join(', ');
  const out = [`${n(rounds.length, 'round')} by ${n(new Set(rounds.map((r) => r.listener)).size, 'listener')}${how ? ` (${how})` : ''}${days.length ? `, ${days[0]}${days.length > 1 ? ` to ${days.at(-1)}` : ''}` : ''}.
A round is one listener judging every row of one piece blind, as compare/LISTENING.md asks: Better (ranked), Good, or
no mark for not good; or, on the page, thumbs up or down in a knockout, where the last row standing and any row kept
two rounds or more count as Better, ranked by how far each got, a row kept one round as Good, and one out in the first
as not good. A row's points are Better 2, Good 1 and not good 0, the mean over the rounds that heard it; rows level on
points follow the listener's own ranking, then the model's. The model is Audiobox's enjoyment (CE). A place is one
plus the rows above it.`, ''];
  for (const s of auditStats(rounds, results, pieces, versions)) {
    if (!s.rounds) continue;
    const rows = s.rows.filter((x) => x.heard).sort((a, b) => b.points - a.points || b.better - a.better || a.rank - b.rank || (a.model ?? 99) - (b.model ?? 99));
    out.push(wrap(`**${s.piece.title}**: ${n(s.rounds, 'round')} by ${n(s.listeners, 'listener')}. Listeners' points against the model's enjoyment: Spearman's rho ${rho(s.rho)} over ${s.pairs} rows.`), '');
    out.push('| Renderer | Points | Marks | Words | Place, listeners | Place, model (CE) |', '| --- | --- | --- | --- | --- | --- |');
    for (const x of rows) {
      const marks = [[x.better, 'better'], [x.good, 'good'], [x.none, 'not good']].filter(([k]) => k).map(([k, w]) => `${k} ${w}`).join(', ');
      const words = Object.entries(x.words).sort((a, b) => b[1] - a[1]).map(([w, k]) => `${WORDS[w]}${k > 1 ? ` ×${k}` : ''}`).join(', ') || '-';
      const name = x.id === 'mga' ? `**${x.name}**` : x.name;
      out.push(`| ${name} | ${x.points.toFixed(2)} | ${marks}${x.ranks.length ? ` (${x.ranks.length > 1 ? 'ranks' : 'rank'} ${x.ranks.join(', ')})` : ''} | ${words} | ${x.listeners} | ${x.model ?? '-'} (${fmt(x.CE)}) |`);
    }
    out.push('');
    const notes = [];
    const missing = s.rows.filter((x) => !x.heard).map((x) => x.name);
    if (missing.length) notes.push(`Not in any round: ${missing.join('; ')}.`);
    const top = (list) => list.slice(0, 3).map((x) => x.name);
    const theirs = top(rows), model = top([...s.rows].filter((x) => x.CE != null).sort((a, b) => b.CE - a.CE));
    const shared = theirs.filter((x) => model.includes(x));
    notes.push(`Listeners' top three: ${theirs.join('; ')}. The model's: ${model.join('; ')}. In both: ${shared.length ? shared.join('; ') : 'none'}.`);
    notes.push(`Listeners and the model agree on ${s.agree} of ${s.pairs} rows: liked (a point or more) and in the model's top half, or not liked and in its bottom half.`);
    const odd = (liked) => rows.filter((x) => x.model != null && x.liked === liked && x.top !== liked).sort((a, b) => (liked ? b.model - a.model : a.model - b.model)).map((x) => `${x.name} (${x.model})`);
    if (odd(true).length) notes.push(`Listeners liked, the model places in its bottom half: ${odd(true).join('; ')}.`);
    if (odd(false).length) notes.push(`The model places in its top half, listeners did not like: ${odd(false).join('; ')}.`);
    const ours = rows.filter((x) => x.id.startsWith('mga')).map((x) => `${x.id === 'mga' ? 'from the MusicXML' : x.name.replace('my-game-audio, ', '')} ${x.points.toFixed(2)} points, place ${x.listeners} for listeners and ${x.model} for the model`);
    if (ours.length) notes.push(`my-game-audio: ${ours.join('; ')}.`);
    for (const r of s.repeat) notes.push(`${r.listener} heard it ${n(r.rounds, 'time').replace(/^2 times$/, 'twice')}: rho ${rho(r.rho)} between their first round and their last.`);
    out.push(...notes.map((x) => wrap(`- ${x}`, '  ')), '');
  }
  const thin = auditStats(rounds, results, pieces, versions).some((s) => s.rounds && s.rounds < 3);
  if (thin) out.push(wrap('With fewer than three rounds a piece this is an anecdote, not a measurement: one round moves a row by up to two points. Read the agreement once each piece has three rounds or more, from more than one listener.'), '');
  return out.join('\n').trimEnd();
}
function writeAudits(rounds, results) {
  const file = join(DIR, 'README.md');
  const text = readFileSync(file, 'utf8');
  const a = text.indexOf(AUDITS[0]), b = text.indexOf(AUDITS[1]);
  if (a < 0 || b < a) throw new Error(`compare/README.md has no ${AUDITS[0]} section`);
  writeFileSync(file, `${text.slice(0, a + AUDITS[0].length)}\n${auditTable(rounds, results)}\n${text.slice(b)}`);
}
/** compare/audits.json from FILE (the page's rounds, exported), or as it is; then the section in compare/README.md. */
function audits(from) {
  const file = join(DIR, 'audits.json');
  const rounds = from.length ? readRounds(from.map((f) => readFileSync(f, 'utf8'))) : existsSync(file) ? readRounds(readFileSync(file, 'utf8')) : [];
  if (from.length) {
    const about = 'Listening rounds from the comparison page (compare/LISTENING.md): each listener named by a number, the day without the time, no notes. Made by node tools/compare.mjs audits --from FILE.';
    writeFileSync(file, `{\n  "about": ${JSON.stringify(about)},\n  "rounds": [\n${rounds.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]\n}\n`);
  }
  writeAudits(rounds, JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8')));
  console.log(`${relative(ROOT, file)}: ${rounds.length} rounds; compare/README.md, What listeners picked`);
}

// --- main ----------------------------------------------------------------------------------------------------------
const args = process.argv.slice(2);
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const steps = ['setup', 'inputs', 'render', 'measure', 'page', 'audits'], cmd = steps.includes(args[0]) ? args.shift() : 'all';
  // it downloads and installs: a step nobody knows must not become all of them
  const odd = args.find((a, i) => (a.startsWith('--') ? !['--only', '--from', '--no-score'].includes(a) : cmd === 'all' && !['--only', '--from'].includes(args[i - 1]) && !readPieces().pieces.some((p) => p.id === a)));
  if (odd) stop(`no step or piece "${odd}"`, `usage: npm run compare [-- ${steps.join(' | ')}] [PIECE ...] [--only RENDERER,...] [--no-score] [--from FILE]   (no step: all of them, downloads included)`);
  if (cmd === 'audits') {
    const from = args.flatMap((a, i) => (args[i - 1] === '--from' ? [a] : []));
    audits(from);
    process.exit(0);
  }
  const oi = args.indexOf('--only');
  const only = oi >= 0 ? args.splice(oi, 2)[1].split(',') : null;
  const ids = args.filter((a) => !a.startsWith('--'));
  if (cmd === 'setup' || cmd === 'all') setup();
  if (cmd === 'inputs' || cmd === 'all') await inputs();
  if (cmd === 'render' || cmd === 'all') await render(ids, only);
  if (cmd === 'measure' || cmd === 'all') measure({ score: !args.includes('--no-score') });
  if (cmd === 'page' || cmd === 'all') page();
}
