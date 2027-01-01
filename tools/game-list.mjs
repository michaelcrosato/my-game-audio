// Rebuild the reviewable selection list. No score bytes in the player bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { arrange, cuesOf, layersOf, VERSION } from '../engine/index.mjs';
import { choices, loops, replaced, scenes } from '../catalogue/choices.mjs';
import { LOOPS } from '../library/loops.mjs';
import { prepareScore, editions } from './score-export.mjs';
import { readLibrary, sha256 } from './library.mjs';
import { measuredLoops } from './loops.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
export const engineText = () => read('dist/my-game-audio.game.js').replace(/<\/script/gi, '<\\/script').replaceAll('<!--', '\\x3C!--');
// Hash the UTF-8 JSON corresponding to the parsed data, with no formatting.
// Never sort keys. Part order changes the render. Escape < only for transport.
export const scoreJSON = (song) => JSON.stringify(song);
export const scoreHash = (song) => sha256(scoreJSON(song));
export const inlineJSON = (song) => scoreJSON(song).replaceAll('<', '\\u003c');
export const pending = 'untested';
const pin = (content) => sha256(JSON.stringify(content));

export function trustedList() {
  const list = JSON.parse(read('catalogue/index.json'));
  const { revision, ...content } = list;
  if (revision !== pin(content) || list.engine.sha256 !== sha256(engineText())) {
    throw Error('Stale game list or engine. Restore the pinned checkout or rebuild and review the list.');
  }
  return list;
}

/** Every ID of the game list: the loops, then the pieces and editions that nothing replaced. */
export const trustedIds = (works = [...readLibrary(resolve(root, 'library')).pieces, ...editions].map((p) => p.id)) => [...loops, ...works.filter((id) => !replaced[id] && !loops.includes(id))];

export function selection(list, id) {
  const track = list.tracks.find((t) => t.id === id);
  if (!track) throw Error(`Unknown score "${id}". Choose an ID from the pinned list.`);
  return track;
}

function opening(song, arrangement) {
  const voices = new Set();
  let starts = 0;
  for (const [name, { events }] of Object.entries(arrangement.parts)) {
    for (const event of events) {
      if (event.t >= 8) continue;
      starts++;
      voices.add(song.parts[name].inst);
    }
  }
  return { seconds: 8, starts, instruments: [...voices] };
}

/** What a game can turn: named layers, one intensity, and an ending the music has of its own. */
// How a game may steer it: `adds` is how much louder full intensity is than none (LU, as measured), `endingSeconds` how long the
// ending's bars last
const controlsOf = (song, id, measured) => ({
  layers: Object.keys(layersOf(song)), intensity: song.tiers?.length ? 'tiers' : song.intensity?.length ? 'layers' : null,
  ...(measured[id]?.adds != null ? { adds: measured[id].adds } : {}),
  ending: !!song.stingers?.end, ...(song.stingers?.end ? { endingSeconds: Math.round(arrange({ ...song, form: song.stingers.end }).duration) } : {}),
});

export async function generate(onScore) {
  const pieces = readLibrary(resolve(root, 'library')).pieces, works = [...pieces, ...editions].map((p) => p.id);
  const ids = trustedIds(works);
  if (new Set([...works, ...LOOPS.map((l) => l.id)]).size !== works.length + LOOPS.length || new Set(ids).size !== ids.length) throw Error('Duplicate score ID');
  for (const [old, now] of Object.entries(replaced)) if (!works.includes(old) || !ids.includes(now)) throw Error(`Check what replaced ${old}`);
  const suggestions = new Map();
  for (const [id, tags, energy, feel, caution] of [...choices, ...LOOPS.map((l) => [l.id, l.scenes, l.energy, l.feel, l.care])]) {
    const keys = tags.split(' ').filter(Boolean);
    if (!ids.includes(id) || suggestions.has(id) || keys.some((key) => !Object.hasOwn(scenes, key))) throw Error(`Check suggestion for ${id}`);
    suggestions.set(id, { scenes: keys, energy, feel, caution });
  }
  const tracks = [], { loops: measured } = measuredLoops();
  for (const id of ids) {
    if (!/^[a-z0-9-]+$/.test(id)) throw Error(`Check the ID ${id}`);
    const { song, loop } = await prepareScore(id), { credit } = song, piece = pieces.find((p) => p.id === credit.id);
    if ((credit.loop ?? credit.arrangement ?? credit.id) !== id || !credit.composer || !credit.source.url || !credit.source.corpus ||
        !(credit.module || credit.sha256) || credit.concert || loop !== loops.includes(id)) throw Error(`Check the credit of ${id}`);
    const a = arrange(song), cues = cuesOf(song), stingers = Object.keys(song.stingers ?? {});
    if (!cues.main || (Object.keys(cues).length > 1 && !song.tiers) || stingers.some((n) => n !== 'end')) throw Error(`${id} has controls the list cannot describe`);
    const body = loop ? arrange({ ...song, form: cues.main.body }).duration : a.duration;
    const track = {
      id, title: song.title, credit, mode: loop ? 'loop' : 'once', seconds: Number(body.toFixed(3)), entry: 'start',
      ...controlsOf(song, id, measured), scoring: piece?.scoring ?? null, opening: opening(song, a),
      suggestion: suggestions.get(id) ?? { scenes: [], energy: pending, feel: pending, caution: pending },
      preparation: loop ? 'prepare during loading and check ready, otherwise keep effects only' : 'stream once on gesture, never wait to start play',
      bytes: Buffer.byteLength(scoreJSON(song)), sha256: scoreHash(song),
    };
    tracks.push(track);
    onScore?.(track, song);
  }
  const content = {
    schema: 2, engine: { version: VERSION, sha256: sha256(engineText()) },
    scenes: Object.fromEntries(Object.entries(scenes).map(([key, [label, guidance]]) => [key, {
      label, guidance, shortlist: [...suggestions].filter(([, s]) => s.scenes.includes(key)).map(([id]) => id),
    }])),
    tracks,
  };
  return { revision: pin(content), ...content };
}

const duration = (seconds) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
const md = (s) => s.replaceAll('|', '\\|');
const code = (s) => '`' + s + '`';
const marks = (t) => [t.intensity && (t.adds == null ? 'I' : `I +${Math.max(0, Math.round(t.adds))}`), t.ending && `E ${t.endingSeconds} s`].filter(Boolean).join(', ');
export function chooser(list) {
  const looping = list.tracks.filter((t) => t.mode === 'loop'), whole = list.tracks.length - looping.length;
  const lines = [
    '# Choose finished game music',
    '',
    `**${looping.length} loops** go round for ever under a scene. **${whole} complete pieces** play once: [the list](WORKS.md).`,
    'Pick by ID, and leave the score and its credit as they are. A scene can also be silent.',
    'Nothing fits anywhere? Say **MUSIC GAP** and why. Never write, arrange, cut or retime music for a game.',
    '',
    '```js',
    "player.prepare(gameScores['open-road']);                       // while loading",
    "player.music(gameScores['open-road'], { intensity: 0.3 });     // a loop, from calm (0) to full (1)",
    "player.intensity(0.9);                                            // the fight heats up",
    "player.finish();                                                  // the piece's own ending, on the next phrase",
    "player.music(gameScores['holst-jupiter'], { loop: false });       // a complete piece, once",
    '```',
    '',
    '**I +4**: `intensity` brings in more of the orchestra (or a fuller statement of the tune), 4 LU louder at 1 than at 0. At +0 it',
    'adds an instrument you will hardly hear. Loops without it ignore the setting.',
    '**E 12 s**: `finish()` plays the piece\'s own last bars, which take 12 seconds. The others fade.',
    '`night-run` and `pit-lane` have a layer to fade instead: `player.layer(\'push\', 0.8)`, `player.layer(\'groove\', 0.3)`.',
    '',
    'Checkout → `node tools/arrange.mjs --inline open-road fireworks` writes `out/arrangements/music.html` to paste. Use your IDs.',
    'Offline pack → join `engine.html.txt`, one `scores/ID.html.txt` per choice, then `player.html.txt` inside the game.',
    '',
    'Hear them all, by scene, in the studio: <https://52in1.com/g/my-game-audio>, or `npm run page -- --serve` in a checkout.',
    'Every loop passed its measurements: loudness, clicks, the seam. No person has listened to the ones new in 0.31.0 yet, so',
    'play your choice to the person you work for.',
    '',
    `Revision ${code(list.revision)} · [JSON, full credits, controls and SHA-256](index.json)`,
    '',
  ];
  const seen = new Set();
  for (const { label, guidance, shortlist } of Object.values(list.scenes)) {
    const all = shortlist.map((id) => selection(list, id)), here = all.filter((t) => t.mode === 'loop' && !seen.has(t.id));
    const also = all.filter((t) => t.mode === 'loop' && seen.has(t.id)), works = all.filter((t) => t.mode === 'once');
    here.forEach((t) => seen.add(t.id));
    lines.push(`## ${label}`, '', guidance, '', '| Loop | Time | | Energy · what it sounds like | Before you use it |', '| --- | --- | --- | --- | --- |');
    for (const t of here) lines.push(`| ${code(t.id)} | ${duration(t.seconds)} | ${marks(t)} | ${t.suggestion.energy} · ${md(t.suggestion.feel)} | ${md(t.suggestion.caution)} |`);
    lines.push('');
    if (also.length) lines.push(`Also: ${also.map((t) => code(t.id)).join(', ')}.`, '');
    if (works.length) lines.push(`Complete pieces: ${works.map((t) => `${code(t.id)} (${duration(t.seconds)})`).join(', ')}.`, '');
  }
  return lines.join('\n').trimEnd() + '\n';
}
/** The complete pieces, by composer. */
export function worksList(list) {
  const works = list.tracks.filter((t) => t.mode === 'once').sort((a, b) => {
    const last = (t) => t.credit.composer.split(' ').at(-1);
    return last(a) < last(b) ? -1 : last(a) > last(b) ? 1 : a.id < b.id ? -1 : 1;
  });
  const lines = ['# Complete pieces', '', `${works.length} pieces from their scores, start to end. Each plays once: \`player.music(gameScores['ID'], { loop: false })\`.`,
    'For music that goes round under a scene, [pick a loop](README.md).', '', '| ID | Work | Composer | Played by | Time |', '| --- | --- | --- | --- | --- |'];
  for (const t of works) lines.push(`| ${code(t.id)} | [${md(t.credit.arrangement ? `${t.title} (${t.credit.title})` : t.title)}](${t.credit.source.musescore ?? t.credit.source.url}) | ${md(t.credit.composer)} | ${md(t.scoring ?? '')} | ${duration(t.seconds)} |`);
  return lines.join('\n') + '\n';
}

export const listFiles = (list) => ({
  'catalogue/index.json': JSON.stringify(list, null, 2) + '\n',
  'catalogue/README.md': chooser(list),
  'catalogue/WORKS.md': worksList(list),
});

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const list = await generate();
  for (const [file, text] of Object.entries(listFiles(list))) {
    if (process.argv.includes('--check')) {
      if (read(file) !== text) throw Error(`Stale ${file}. Run npm run catalogue and review the diff.`);
    } else writeFileSync(resolve(root, file), text);
  }
  console.log(`${list.tracks.length} scores (${list.tracks.filter((t) => t.mode === 'loop').length} loops) · ${list.revision}`);
}
