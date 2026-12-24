// Rebuild the reviewable selection list. No score bytes in the player bundle.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { arrange, cuesOf, layersOf, VERSION } from '../engine/index.mjs';
import { choices, loops, once, replaced, scenes } from '../catalogue/choices.mjs';
import { prepareScore, editions } from './score-export.mjs';
import { readLibrary, sha256 } from './library.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
export const engineText = () => read('dist/my-game-audio.js').replace(/<\/script/gi, '<\\/script').replaceAll('<!--', '\\x3C!--');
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

export function selection(list, id) {
  const track = list.tracks.find((t) => t.id === id);
  if (!track) throw Error(`Unknown or unapproved score "${id}". Choose an ID from the pinned list.`);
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

export async function generate(onScore) {
  const pieces = readLibrary(resolve(root, 'library')).pieces;
  const ids = [...loops, ...once];
  const inventory = [...pieces, ...editions].map((p) => p.id);
  if (new Set(inventory).size !== inventory.length || new Set(ids).size !== ids.length) throw Error('Duplicate score ID');
  for (const [old, now] of Object.entries(replaced)) {
    if (!inventory.includes(old) || ids.includes(old) || !ids.includes(now)) throw Error(`Check what replaced ${old}`);
  }
  const suggestions = new Map();
  for (const [id, tags, energy, feel, caution] of choices) {
    const keys = tags.split(' ').filter(Boolean);
    if (!ids.includes(id) || suggestions.has(id) || keys.some((key) => !Object.hasOwn(scenes, key))) throw Error(`Check suggestion for ${id}`);
    suggestions.set(id, { scenes: keys, energy, feel, caution });
  }
  const tracks = [];
  for (const id of ids) {
    if (!/^[a-z0-9-]+$/.test(id) || !inventory.includes(id)) throw Error(`Missing approved source ${id}`);
    const { song, loop } = await prepareScore(id);
    const { credit } = song;
    if ((credit.arrangement ?? credit.id) !== id || !credit.composer || !credit.source.url || !credit.source.corpus ||
        !(credit.module || credit.sha256) || credit.concert || loop !== loops.includes(id)) throw Error(`Check approval or credit for ${id}`);
    const a = arrange(song);
    const cues = cuesOf(song);
    const layers = Object.keys(layersOf(song));
    const stingers = Object.keys(song.stingers ?? {});
    if (!cues.main || Object.keys(cues).length !== 1 || cues.main.intro.length || stingers.length || !layers.includes('base')) {
      throw Error(`${id} needs a review of its entry and playback controls before inclusion`);
    }
    const track = {
      id, title: song.title, credit,
      mode: loop ? 'loop' : 'once', seconds: Number(a.duration.toFixed(3)),
      entry: 'start', cues: Object.keys(cues), skipIntro: false, layers, stingers,
      opening: opening(song, a),
      suggestion: suggestions.get(id) ?? { scenes: [], energy: pending, feel: pending, caution: pending },
      preparation: loop ? 'prepare during loading and check ready, otherwise keep effects only' : 'stream once on gesture, never wait to start play',
      cost: loop ? 'desktop proxy tested, device cost unknown' : pending,
      bytes: Buffer.byteLength(scoreJSON(song)), sha256: scoreHash(song),
    };
    tracks.push(track);
    onScore?.(track, song);
  }
  const content = {
    schema: 1, engine: { version: VERSION, sha256: sha256(engineText()) },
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
const control = (t) => [t.mode, duration(t.seconds), ...t.layers.filter((n) => n !== 'base')].join(' · ');
export function chooser(list) {
  const lines = [
    '# Choose finished game music',
    '',
    '**Pick by ID.** Use a listed score and credit unchanged in at least one suitable scene. Other scenes can be off.',
    'If nothing fits, report **MUSIC GAP** with a reason for review. Never write, arrange, slice or retime music for a game.',
    '',
    'Only **night-run** (race, `push`) and **pit-lane** (garage, `groove`) loop. Prepare early. Keep effects only if late.',
    'Every other ID streams once with `loop: false`. Switch songs with `music()`. Start at the beginning. No skips, alternate cues or stingers.',
    '',
    'Offline pack → join `engine.html.txt`, one `scores/ID.html.txt` per choice, then `player.html.txt` inside the game.',
    'Checkout → `node tools/arrange.mjs --inline pit-lane night-run` writes `out/arrangements/music.html`. Replace the IDs with your picks.',
    '',
    `Revision ${code(list.revision)} · [JSON, full credits, controls and SHA-256](index.json)`,
    '',
  ];
  for (const { label, guidance, shortlist } of Object.values(list.scenes)) {
    lines.push(`## ${label}`, '', guidance, '', '| ID | Mode · time · layer | Opening | When to use or hold back |', '| --- | --- | --- | --- |');
    for (const id of shortlist) {
      const t = selection(list, id), s = t.suggestion;
      lines.push(`| ${code(id)} | ${control(t)} | ${s.energy} · ${s.feel} | ${s.caution} |`);
    }
    lines.push('');
  }
  lines.push(`## All ${list.tracks.length} approved scores`, '',
    'Times cover the written form before tails. Opening counts include chord tones and drums in the first eight seconds.',
    'Energy, scene fit and cautions are suggestions. Untested means there is no recommendation or device measurement here.',
    'Leave the base layer alone. Named layers take levels from 0 to 1. Test against the game with music on and off.',
    '',
    '| ID | Work · composer | Mode · time · layer | Opening · starts in 8 s | Scenes · energy | Compact bytes |',
    '| --- | --- | --- | --- | --- | ---: |');
  const sorted = [...list.tracks].sort((a, b) => a.mode !== b.mode ? (a.mode === 'loop' ? -1 : 1)
    : a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  for (const t of sorted) {
    const { credit: c, opening: o, suggestion: s } = t;
    const feel = s.feel !== pending ? s.feel : (o.instruments.slice(0, 3).join(', ') || 'rest') + (o.instruments.length > 3 ? '…' : '');
    const fit = [...s.scenes, s.energy].join(' · ');
    const title = t.title + (c.arrangement ? ` (${c.title})` : '');
    lines.push(`| ${code(t.id)} | [${md(title)}](${c.source.musescore ?? c.source.url}) · ${md(c.composer)} | ${control(t)} | ${feel} · ${o.starts} | ${fit} | ${t.bytes} |`);
  }
  return lines.join('\n') + '\n';
}

export const listFiles = (list) => ({
  'catalogue/index.json': JSON.stringify(list, null, 2) + '\n',
  'catalogue/README.md': chooser(list),
});

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const list = await generate();
  for (const [file, text] of Object.entries(listFiles(list))) {
    if (process.argv.includes('--check')) {
      if (read(file) !== text) throw Error(`Stale ${file}. Run npm run catalogue and review the diff.`);
    } else writeFileSync(resolve(root, file), text);
  }
  console.log(`${list.tracks.length} approved scores · ${list.revision}`);
}
