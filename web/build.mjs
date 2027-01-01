// node web/build.mjs (npm run page): writes web/index.html, the studio page. One file holds the engine
// (dist/my-game-audio.js), the data (the songs frozen to plain values, the lists of loops and of the library, the Write
// view's examples, the comparison) and the page's own scripts (web/studio.js, web/compare.js, then web/pad.js for a
// controller or a remote, with web/steer.mjs). It plays everything but
// three kinds of file it fetches from beside itself: the loops (library/loops/ID.json, cut from their scores by the build or
// the server), the library's scores (library/scores/...) and the comparison's clips (web/PIECE.ID.mp3, made by
// npm run compare -- page). The claude.ai viewer serves no .mxl or .mid, so the
// page built to publish carries each score read ahead of time by the same importer (library/songs/ID.json). A page
// built for another site carries the library the same way, and ships no rendered audio, so it has no comparison; it
// loads nothing from other sites (the fonts fall back to the system's) and offers its saves in a frame too.
//
//   node web/build.mjs [OUT.html]       build it (default web/index.html)
//   node web/build.mjs --serve [PORT]   build it, then serve it at http://localhost:PORT/ (default 8080), with
//                                       library/ and the clips in out/compare/web/ beside it
//   node web/build.mjs --publish        build the page to publish (out/studio/index.html), write the library read
//                                       ahead of time beside it (out/studio/library/songs/) and the loops
//                                       (out/studio/library/loops/), and list the files to publish with the path each
//                                       is served at (recordings that are not in the checkout stay on the page)
//   node web/build.mjs --site [DIR]     build the page for another site, in a folder of its own (default out/site/):
//                                       index.html, library/songs/ and library/loops/, nothing else; 52in1's Lab takes
//                                       it this way
//
// Build dist first: npm run build (npm run page does both).
import { readFileSync, writeFileSync, statSync, existsSync, readdirSync, createReadStream, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { freeze } from '../engine/loop.mjs';
import { importScore } from '../engine/importers.mjs';
import { pageData } from '../tools/compare.mjs';
import { editions, prepareScore } from '../tools/score-export.mjs';
import { readLibrary, loadPiece } from '../tools/library.mjs';
import { stop } from '../tools/cli.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// every song in songs/: game music loops and changes cue on a bar; the concert pieces play once
const SONGS = {
  chiptune: { group: 'game', note: 'NES 2A03: two pulses, a triangle and a noise channel. The noise channel is the drums layer; the tag is a stinger.' },
  electronic: { group: 'game', note: 'Supersaw pad, arpeggio through a ping-pong delay, octave bass; pad, bass and arp duck under the kick.' },
  orchestral: { group: 'game', note: 'Strings, horns, choir, harp and timpani. Two cues: the themes and the climax. The battery and the choir are layers.' },
  rock: { group: 'game', note: 'Double-tracked guitars through drive and a cabinet, a vibrato lead and a synthesized kit.' },
  lantern_road: { group: 'game', note: 'Written as sheet music: an ABC songbook of five tunes for chamber orchestra, imported as a cue each. The victory is a stinger.' },
  set_chiptune: { group: 'game', note: 'Ten cues a game needs (title, menu, exploration, town, dungeon, battle, boss, victory, defeat, ambience) for the NES.' },
  set_synthwave: { group: 'game', note: 'The same ten themes as synthwave: saw lead, supersaw pad, arpeggio, octave bass and a drum machine.' },
  set_orchestral: { group: 'game', note: 'The same ten themes for orchestra on a stage, with string techniques and a Latin choir over the boss.' },
  beethoven_moonlight: { group: 'concert', by: 'Beethoven', note: 'The first movement for piano, imported from a CC0 MIDI file: 69 bars in two hands.' },
  mozart_alla_turca: { group: 'concert', by: 'Mozart', note: 'Imported from the Mutopia Project MIDI file: 128 bars for piano.' },
  joplin_entertainer: { group: 'concert', by: 'Joplin', note: 'Imported from the Mutopia Project MIDI file: 152 bars of ragtime piano.' },
  rollcall: { group: 'concert', by: 'every preset', note: 'Every instrument preset plays the same phrase in turn, family by family, then all together: the balance test, 65 parts.' },
};

// and three of the library's full scores, so that a page with no files beside it has an orchestra to play
const SCORES = {
  'beethoven-symphony-5-i': 'The whole first movement from the OpenScore Orchestra MusicXML: 626 bars, 18 parts, about six minutes.',
  'brahms-symphony-3-iii': 'The third movement from the OpenScore Orchestra MusicXML: 166 bars, 15 parts.',
  'bach-brandenburg-3-i': 'The first movement from the OpenScore Orchestra MusicXML: three violins, three violas, three cellos and continuo.',
};

// The Write view's examples, one for each format. The Ode to Joy tune is the public-domain theme (Beethoven, 1824),
// written out here; Meadow is docs/AI_GUIDE.md's songbook; the kern study and the MusicXML are test/scores/'s (CC0);
// the Traumerei MIDI is the library's (Mutopia Project, public domain).
const ODE = `X:1
T:Ode to Joy
C:Ludwig van Beethoven, the theme of the finale of the Ninth Symphony (1824)
M:4/4
L:1/4
Q:1/4=104
K:D
V:1 name="Clarinet"
"D"F F G A | "A"A G F E | "D"D D E F | "A"F3/2 E/ E2 |
"D"F F G A | "A"A G F E | "D"D D E F | "A"E3/2 D/ "D"D2 |
"A"E E F D | "A"E F/G/ F D | "A"E F/G/ F E | "D"D E "A"A,2 |
"D"F F G A | "A"A G F E | "D"D D E F | "A"E3/2 D/ "D"D2 |]
`;
const LANTERN = `// Lantern Steps: a song written straight in the engine's own format, what every other format becomes.
// Instruments are presets; the room is one word. A part's line is bars of notes between |, 16 steps a bar:
// C5:4 is a C held four steps, . a rest, k s h a kick, a snare and a hat. Open it in Tune to see how it works.
export default {
  title: 'Lantern Steps', style: 'Chiptune', key: 'C major', bpm: 132, meter: [4, 4], grid: 16, seed: 1,
  room: 'chip',
  instruments: { lead: 'chip_pulse', bass: 'chip_triangle', noise: 'chip_noise' },
  parts: {
    lead: { inst: 'lead', role: 'melody' },
    bass: { inst: 'bass', role: 'bass' },
    drums: { inst: 'noise', gain: -3 },
  },
  sections: {
    A: {
      bars: 4, chords: '| C | Am | F | G |',
      parts: {
        lead: '| E5:2 G5:2 C6:4 B5:2 G5:2 E5:4 | A5:4 C6:2 A5:2 E5:8 | F5:2 A5:2 C6:4 A5:4 F5:4 | G5:4 B5:2 D6:2 G5:8 |',
        bass: '| C3:4 G2:4 C3:4 G2:4 | A2:4 E2:4 A2:4 E2:4 | F2:4 C3:4 F2:4 C3:4 | G2:4 D3:4 G2:4 B2:4 |',
        drums: '| k . h . s . h . k . h k s . h . |',
      },
      dyn: { lead: '| mf | - | f | mf |' },
    },
    B: {
      bars: 4, chords: '| F | G | Em | Am |',
      parts: {
        lead: '| A5:4 C6:4 F6:4 E6:4 | D6:4 B5:4 G5:8 | G5:2 B5:2 E6:4 D6:4 B5:4 | C6:12 . . . . |',
        bass: '| F2:4 C3:4 F2:4 C3:4 | G2:4 D3:4 G2:4 D3:4 | E2:4 B2:4 E2:4 B2:4 | A2:4 E3:4 A2:4 G2:4 |',
        drums: '| k . h . s . h . k . h k s . s s |',
      },
      dyn: { lead: '| f | - | mf | p |' },
    },
  },
  form: ['A', 'B'], loop: ['A', 'B'],
};
`;
function examples() {
  const guide = read('docs/AI_GUIDE.md'), meadow = /```abc\n(X:1\nT:Meadow\n[\s\S]*?)```/.exec(guide);
  if (!meadow) throw new Error('docs/AI_GUIDE.md has no Meadow songbook');
  return [
    { id: 'ode', label: 'ABC: Ode to Joy, a tune with chord symbols', file: 'ode-to-joy.abc', text: ODE },
    { id: 'meadow', label: 'ABC: Meadow, a game songbook (a cue, a layer, a stinger)', file: 'meadow.abc', text: meadow[1] },
    { id: 'kern', label: 'Humdrum **kern: a little study for piano', file: 'kern_study.krn', text: read('test/scores/kern_study.krn') },
    { id: 'musicxml', label: 'MusicXML: a test score (repeats, voices, grace notes, lyrics)', file: 'features.musicxml', text: read('test/scores/features.musicxml') },
    { id: 'midi', label: 'MIDI: Träumerei, Schumann (a file from the library)', file: 'schumann-traumerei.mid', b64: readFileSync(join(ROOT, 'library/scores/schumann-traumerei.mid')).toString('base64') },
    { id: 'song', label: 'Song: Lantern Steps, written as data', file: 'lantern-steps.mjs', text: LANTERN },
  ];
}

// the library's catalogue: what a row shows, and how to import its score
function library() {
  const pieces = JSON.parse(read('library/library.json')).pieces;
  const list = pieces.map((p) => ({
    id: p.id, title: p.title, composer: p.composer, year: p.year, scoring: p.scoring, group: p.group,
    ...(p.song ? { song: p.song } : { file: p.file }), ...(p.import ? { import: p.import } : {}), ...(p.adjust ? { adjust: p.adjust } : {}),
    source: [p.source?.corpus, p.source?.licence].filter(Boolean).join(', '),
    seconds: p.measured?.seconds ?? null, CE: p.measured?.audiobox?.CE ?? null,
  }));
  const bytes = pieces.filter((p) => p.file).reduce((n, p) => n + statSync(join(ROOT, 'library', p.file)).size, 0);
  return { list, bytes };
}

// the loops that games choose from, as the game list has them (catalogue/index.json), and the scenes they suit
function loops() {
  const { scenes, tracks } = JSON.parse(read('catalogue/index.json')), list = tracks.filter((t) => t.mode === 'loop'), ids = new Set(list.map((t) => t.id));
  return {
    loops: list.map(({ id, title, credit, seconds, scoring, layers, intensity, ending, suggestion: s }) => ({
      id, title, by: [credit.composer, credit.title].filter(Boolean).join(', '), seconds, scoring, energy: s.energy, feel: s.feel, care: s.caution ?? '', intensity: !!intensity, ending,
      layers: intensity ? [] : layers.filter((l) => l !== 'base'), ...(credit.loop ? {} : { song: credit.arrangement }), // (two are whole songs of the page)
    })),
    scenes: Object.fromEntries(Object.entries(scenes).map(([k, { label, guidance, shortlist }]) => [k, { label, guidance, loops: shortlist.filter((id) => ids.has(id)) }])),
  };
}

/** The page as one HTML string; written to OUT unless OUT is null. */
export async function build({ out = join(ROOT, 'web', 'index.html'), published = false, site = false } = {}) {
  const songs = {};
  for (const [name, info] of Object.entries(SONGS)) {
    songs[name] = { ...freeze((await import(pathToFileURL(join(ROOT, 'songs', `${name}.mjs`)).href)).default), ...info };
  }
  const pieces = readLibrary().pieces;
  for (const [id, note] of Object.entries(SCORES)) {
    const p = pieces.find((x) => x.id === id);
    songs[id] = { ...freeze((await loadPiece(p)).song), title: p.title, group: 'concert', by: p.composer, note };
  }
  // Build the arrangements from their credited scores once. They work offline
  // in the studio and don't add any music to the engine a game downloads.
  for (const { id, group, note } of editions) {
    const { song } = await prepareScore(id);
    songs[id] = { ...song, group, note, by: song.credit.composer };
  }
  const missing = readdirSync(join(ROOT, 'songs')).filter((f) => f.endsWith('.mjs') && !SONGS[f.slice(0, -4)]);
  if (missing.length) console.warn(`web/build.mjs: songs/ has songs the page leaves out: ${missing.join(', ')}`);
  const lib = library();
  for (const it of lib.list) if (it.song && !songs[it.song]) throw new Error(`library ${it.id}: no song ${it.song}`);
  const round = loops();
  for (const it of round.loops) if (it.song && !songs[it.song]) throw new Error(`loop ${it.id}: no song ${it.song}`);
  // published: the library's scores come read ahead of time (librarySongs), as the claude.ai viewer serves no score
  // files. site: the same, with no comparison, whose clips are rendered audio (other renderers' among them)
  const compare = site ? null : pageData();
  const clips = compare?.pieces.flatMap((p) => p.items) ?? [];
  for (const item of clips) {
    const file = statSync(join(ROOT, 'out', 'compare', item.file), { throwIfNoEntry: false });
    item.available = !!(file?.isFile() && file.size);
  }
  // a checkout has no recordings, but the published page does, and an update leaves them there
  if (published && !clips.some((item) => item.available)) for (const item of clips) item.available = true;
  const data = { songs, ...round, library: lib.list, libraryBytes: lib.bytes, libraryAhead: published || site, site, examples: examples(), compare };
  const plain = read('web/steer.mjs').replace(/^export /gm, ''); // (a module for its tests, and here a part of the page's one block)
  const dist = read('dist/my-game-audio.js'), app = `(() => {\n'use strict';\n${plain}\n${['studio', 'compare', 'pad'].map((f) => read(`web/${f}.js`)).join('\n')}\n})();\n`;
  // inlined code must not end its <script> early, nor open an HTML comment the parser would track (the MusicXML
  // reader's pattern holds one): in a string or a pattern, \x3C is the same <
  const js = (t) => t.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '\\x3C!--');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  const html = read('web/page.html')
    .replace(/<!--site-off[^>]*-->\n([\s\S]*?)<!--\/site-off-->\n/, (_, kept) => (site ? '' : kept))
    .replace('<script>/*DIST*/</script>', () => `<script>${js(dist)}</script>`)
    .replace('/*DATA*/', () => json)
    .replace('/*APP*/', () => js(app));
  if (out) writeFileSync(out, html);
  const kb = (n) => `${Math.round(n / 1024)} KB`;
  console.log(`${out ? out.replace(ROOT, '') : 'the page'}: ${kb(html.length)} (engine ${kb(dist.length)}, songs ${kb(JSON.stringify(songs).length)}, comparison ${kb(JSON.stringify(data.compare).length)}, page scripts ${kb(app.length)}); ${Object.keys(songs).length} songs, ${lib.list.length} library pieces, ${round.loops.length} loops, ${data.examples.length} examples, ${clips.filter((i) => i.available).length}/${clips.length} clips available`);
  return html;
}

const TYPES = { html: 'text/html; charset=utf-8', mp3: 'audio/mpeg', mxl: 'application/vnd.recordare.musicxml', musicxml: 'application/xml', mid: 'audio/midi', json: 'application/json' };
/**
 * Each library score read ahead of time, as the page would read it: DIR/ID.json, { song, report, format }. The
 * published page plays these, since the claude.ai viewer serves no score files. ONLY limits it to some ids.
 */
export async function librarySongs(dir = join(STUDIO, 'library', 'songs'), { only = null } = {}) {
  mkdirSync(dir, { recursive: true });
  const out = [];
  for (const it of library().list.filter((x) => x.file && (!only || only.includes(x.id)))) {
    const bytes = new Uint8Array(readFileSync(join(ROOT, 'library', it.file)));
    const { song, report, format } = await importScore(bytes, { fileName: it.file.split('/').pop(), ...(it.import ?? {}) });
    const file = join(dir, `${it.id}.json`);
    writeFileSync(file, JSON.stringify({ song, report, format }));
    out.push(file);
  }
  return out;
}
/** The loops cut from their scores, as the page fetches them: DIR/ID.json, a song each. ONLY limits it to some ids. */
export async function loopSongs(dir = join(STUDIO, 'library', 'loops'), { only = null } = {}) {
  mkdirSync(dir, { recursive: true });
  const out = [];
  for (const it of loops().loops.filter((x) => !x.song && (!only || only.includes(x.id)))) {
    const file = join(dir, `${it.id}.json`);
    writeFileSync(file, JSON.stringify((await prepareScore(it.id)).song));
    out.push(file);
  }
  return out;
}
const STUDIO = join(ROOT, 'out', 'studio');
const SITE = join(ROOT, 'out', 'site');

/**
 * Serve the page as published, to this machine only: the library's scores (or, given SONGS, its scores read ahead of
 * time), the loops (each cut from its score when it is asked for, or those in LOOPS) and the clips, with ranges. Resolves to the
 * server once it listens.
 */
export function serve(port, html, { songs = null, loops: cut = null } = {}) {
  const dirs = { ...(cut ? { '/library/loops/': resolve(cut) } : {}), ...(songs ? { '/library/songs/': resolve(songs) } : { '/library/': join(ROOT, 'library') }), '/web/': join(ROOT, 'out', 'compare', 'web') };
  const known = new Set(cut ? [] : loops().loops.filter((x) => !x.song).map((x) => `/library/loops/${x.id}.json`));
  const server = createServer((q, r) => {
    let path;
    try {
      path = decodeURIComponent(new URL(q.url, 'http://localhost').pathname);
    } catch {
      path = '';
    }
    if (path === '/' || path === '/index.html') {
      r.writeHead(200, { 'content-type': TYPES.html, 'cache-control': 'no-store' });
      return r.end(html);
    }
    if (known.has(path)) {
      return void prepareScore(path.slice(15, -5)).then(({ song }) => {
        r.writeHead(200, { 'content-type': TYPES.json });
        r.end(JSON.stringify(song));
      }, (e) => r.writeHead(500).end(e.message));
    }
    const base = Object.keys(dirs).find((b) => path.startsWith(b)), dir = base && dirs[base];
    const file = dir && resolve(dir, `.${path.slice(base.length - 1)}`);
    if (!file || !file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      r.writeHead(404);
      return r.end();
    }
    const size = statSync(file).size, type = TYPES[extname(file).slice(1)] ?? 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range ?? '');
    if (m && (m[1] || m[2])) {
      const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (start >= size || end < start) {
        r.writeHead(416, { 'content-range': `bytes */${size}` });
        return r.end();
      }
      r.writeHead(206, { 'content-type': type, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1, 'accept-ranges': 'bytes' });
      return createReadStream(file, { start, end }).pipe(r);
    }
    r.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes' });
    createReadStream(file).pipe(r);
  });
  return new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2), at = args.indexOf('--serve'), odd = args.find((a) => a.startsWith('--') && !['--serve', '--publish', '--site'].includes(a));
  if (odd) stop(`no option ${odd}`, 'usage: npm run page [-- OUT.html | --serve [PORT] | --publish | --site [DIR]]');
  if (at >= 0) {
    const port = Number(args[at + 1]) || 8080;
    await serve(port, await build());
    console.log(`serving the page at http://localhost:${port}/ (library scores from library/, clips from out/compare/web/); Ctrl-C stops it`);
  } else if (args.includes('--publish')) {
    const songs = await librarySongs(), round = await loopSongs();
    await build({ out: join(STUDIO, 'index.html'), published: true });
    const clips = join(ROOT, 'out', 'compare', 'web');
    const files = [['index.html', join(STUDIO, 'index.html')], ...songs.map((f) => [`library/songs/${f.split(sep).pop()}`, f]), ...round.map((f) => [`library/loops/${f.split(sep).pop()}`, f]),
      ...(existsSync(clips) ? readdirSync(clips).filter((n) => n.endsWith('.mp3')).map((n) => [`web/${n}`, join(clips, n)]) : [])];
    const mb = files.reduce((n, [, f]) => n + statSync(f).size, 0) / 1e6;
    console.log(`to publish, ${files.length} files, ${mb.toFixed(1)} MB (served at, from)${files.some(([at]) => at.startsWith('web/')) ? '' : '; the comparison\'s recordings are not here, and stay on the page as they are'}:`);
    for (const [at, f] of files) console.log(`${at}\t${f}`);
  } else if (args.includes('--site')) {
    const at = args.indexOf('--site'), dir = args[at + 1] && !args[at + 1].startsWith('--') ? resolve(args[at + 1]) : SITE;
    // what an earlier build wrote there goes first, so a piece gone from the library is gone from the folder too
    for (const f of [join(dir, 'index.html'), join(dir, 'library', 'songs'), join(dir, 'library', 'loops')]) rmSync(f, { recursive: true, force: true });
    const t = Date.now(), songs = await librarySongs(join(dir, 'library', 'songs')), round = await loopSongs(join(dir, 'library', 'loops'));
    await build({ out: join(dir, 'index.html'), site: true });
    const files = [join(dir, 'index.html'), ...songs, ...round], mb = files.reduce((n, f) => n + statSync(f).size, 0) / 1e6;
    console.log(`for another site, ${files.length} files, ${mb.toFixed(1)} MB, in ${dir} (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  } else await build({ out: args[0] ? resolve(args[0]) : undefined });
}
