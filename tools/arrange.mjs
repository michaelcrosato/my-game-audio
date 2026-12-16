// Export a library score or an arrangement as plain song data for a game.
// All imports and arranging happen here. The game only needs the exported score.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { arrange, freeze } from '../engine/score.mjs';
import { LICENCES, loadPiece, readLibrary, sha256 } from './library.mjs';
import { nightRun } from '../arrangements/night-run.mjs';
import { pitLane } from '../arrangements/pit-lane.mjs';
import { concertPiano, moonlight, summer } from '../arrangements/performances.mjs';

const dir = fileURLToPath(new URL('../library/', import.meta.url));
export const editions = [
  {
    id: 'night-run', from: 'beethoven-moonlight-iii', play: nightRun, group: 'game',
    note: 'Race loop. Beethoven’s rising runs from bars 1–13 in E minor over a breakbeat. Bring up the push layer for the last lap.',
  },
  {
    id: 'pit-lane', from: 'bach-prelude-and-fugue-c', play: pitLane, group: 'game',
    note: 'Garage or setup menu. The first 18 bars of Bach’s Prelude in C over soft bass. Lower the groove layer to fade the drums.',
  },
  {
    id: 'moonlight-phrased', from: 'beethoven-moonlight-i', play: moonlight, group: 'concert',
    note: 'Quiet scene. The first movement on concert piano with a softer accompaniment and small tempo changes at phrase ends.',
  },
  {
    id: 'summer-bows', from: 'vivaldi-summer-iii', play: summer, group: 'concert',
    note: 'Storm or dramatic chase. Shorter bow strokes separate the fast repeated notes in Vivaldi’s Presto.',
  },
];

/** Return an independent score, its source credit and suggested playback mode. */
export async function prepareScore(id, { concert = false } = {}) {
  const edition = editions.find((e) => e.id === id);
  const piece = readLibrary(dir).pieces.find((p) => p.id === (edition?.from ?? id));
  if (!piece) throw new Error(`Unknown score "${id}". Run node tools/arrange.mjs --list for the available IDs.`);
  if (!LICENCES.includes(piece.source.licence)) throw new Error(`Check the source licence of ${piece.id}`);
  if (piece.file && sha256(readFileSync(join(dir, piece.file))) !== piece.sha256) throw new Error(`Source changed for ${piece.id}`);
  const { song: original } = await loadPiece(piece, dir);
  const score = freeze(original);
  const song = edition ? edition.play(score) : score;
  if (concert) concertPiano(song);
  if (!edition) song.title = piece.title;
  const source = piece.source;
  // Keep the composition and the specific score encoding identifiable after
  // copying just the exported data into another project.
  song.credit = {
    id: piece.id, composer: piece.composer, title: piece.title, year: piece.year,
    source, ...(piece.file ? { file: piece.file, sha256: piece.sha256 } : { module: `songs/${piece.song}.mjs` }),
    ...(edition ? { arrangement: edition.id } : {}), ...(concert ? { concert: true } : {}),
  };
  if (edition) {
    const credit = `${piece.composer}, ${piece.title} (${piece.year}). ${source.corpus}, ${source.licence}. ${source.musescore ?? source.url}`;
    song.source = [song.source || credit, edition.note].join(' ');
  }
  const { errors } = arrange(song, { strict: true });
  if (errors.length) throw new Error(`${id} has score errors\n${errors.join('\n')}`);
  return { song, loop: edition?.group === 'game' };
}

const help = `node tools/arrange.mjs [--list] [--concert] ID ...
Choose a public-domain score with --list. With --concert, use the alternate sound for acoustic piano.
Writes out/arrangements/ID.mjs for the player and tools, and ID.json for embedding in a game.`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { list: { type: 'boolean' }, help: { type: 'boolean' }, concert: { type: 'boolean' } },
  });
  if (values.help || values.list || !positionals.length) {
    console.log(help);
    for (const e of editions) console.log(`  ${e.id}  ${e.note}`);
    if (values.list) {
      for (const p of readLibrary(dir).pieces) console.log(`  ${p.id}  ${p.composer} · ${p.title} · ${p.scoring}`);
    }
    return;
  }
  const out = join('out', 'arrangements');
  for (const id of positionals) {
    const { song, loop } = await prepareScore(id, values);
    const name = id + (values.concert ? '-concert' : '');
    mkdirSync(out, { recursive: true });
    const data = JSON.stringify(song, null, 2).replaceAll('<', '\\u003c');
    writeFileSync(join(out, name + '.json'), data + '\n');
    writeFileSync(join(out, name + '.mjs'), `export default ${data};\n`);
    console.log(`${name} · ${song.title} · ${loop ? 'loop' : 'play once'}\n  node tools/ears.mjs ${join(out, name + '.mjs')}${loop ? '' : ' --once'}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exitCode = 1; });
}
