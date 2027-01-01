// Export a library score or an arrangement as plain song data for a game.
// All imports and arranging happen here. The game only needs the exported score.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { arrange, freeze } from '../engine/score.mjs';
import { importMusicXML } from '../engine/musicxml.mjs';
import { LICENCES, loadPiece, readLibrary, sha256 } from './library.mjs';
import { gainsOf } from './gains.mjs';
import { loopOf, tiersOf } from '../engine/excerpt.mjs';
import { LOOPS } from '../library/loops.mjs';
import { nightRun } from '../arrangements/night-run.mjs';
import { pitLane } from '../arrangements/pit-lane.mjs';
import { concertPiano, moonlight, moonlightGrand, pianist, summer } from '../arrangements/performances.mjs';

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
  {
    // From the MusicXML in compare/pieces.json. The library has this transcription's MIDI file, which lost the voices.
    id: 'moonlight-grand', from: 'moonlight', voices: true, play: moonlightGrand, group: 'concert',
    note: 'Quiet scene. The first movement with its written voices kept apart, a pianist’s touch and timing, and the grand tone. It opens very softly.',
  },
];

// A piano score as a pianist needs it: each written voice on a lane of its own, dynamics where they are written.
async function withVoices(piece, file) {
  if (!/\.(mxl|musicxml|xml)$/.test(file)) throw new Error(`${piece.id} has no MusicXML score, so its voices cannot be told apart`);
  const bytes = readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)));
  if (sha256(bytes) !== piece.sha256) throw new Error(`Source changed for ${piece.id}`);
  const { song } = await importMusicXML(bytes, { fileName: file, title: piece.title, ...piece.import, voices: true });
  return freeze({ ...song, ...piece.adjust });
}

// A loop's own fields, which say how it is made; the rest of its entry describes it
const MADE = ['bars', 'tiers', 'intro', 'ending', 'steady', 'range', 'layers', 'step'];
/** The score of one of library/loops.mjs's entries, made from its piece's. */
export function loopSong(entry, score) {
  const how = Object.fromEntries(MADE.filter((k) => entry[k] !== undefined).map((k) => [k, entry[k]]));
  return freeze({ ...(entry.tiers ? tiersOf : loopOf)(score, how), title: entry.title });
}

// The score's own loudness gains, where this engine has measured them, so that a game's stream starts at the right level
const levelled = (song, id) => {
  const norm = gainsOf(id, song);
  return norm ? Object.assign(song, { norm }) : song;
};

/** Return an independent score, its source credit and suggested playback mode. */
export async function prepareScore(id, { concert = false, pianist: seat = false } = {}) {
  const loop = LOOPS.find((l) => l.id === id);
  if (loop) {
    if (concert || seat) throw new Error('--concert and --pianist take a library score, not a loop');
    const { song } = await prepareScore(loop.from);
    const made = loopSong(loop, song);
    made.credit = { ...song.credit, loop: id, ...(loop.tiers ? { tiers: loop.tiers } : { bars: loop.bars }) };
    const { errors } = arrange(made, { strict: true });
    if (errors.length) throw new Error(`${id} has score errors\n${errors.join('\n')}`);
    return { song: levelled(made, id), loop: true };
  }
  const edition = editions.find((e) => e.id === id);
  const from = edition?.voices ? JSON.parse(readFileSync(new URL('../compare/pieces.json', import.meta.url), 'utf8')) : readLibrary(dir);
  const piece = from.pieces.find((p) => p.id === (edition?.from ?? id));
  if (!piece) throw new Error(`Unknown score "${id}". Run node tools/arrange.mjs --list for the available IDs.`);
  if (!LICENCES.includes(piece.source.licence)) throw new Error(`Check the source licence of ${piece.id}`);
  if (piece.file && sha256(readFileSync(join(dir, piece.file))) !== piece.sha256) throw new Error(`Source changed for ${piece.id}`);
  if (seat && edition) throw new Error('--pianist takes a library score, not an edition');
  const score = edition?.voices || seat ? await withVoices(piece, piece.score ?? `library/${piece.file}`) : freeze((await loadPiece(piece, dir)).song);
  const song = edition ? edition.play(score) : seat ? pianist(score) : score;
  if (concert) concertPiano(song);
  if (!edition) song.title = piece.title;
  const source = piece.source;
  // Keep the composition and the specific score encoding identifiable after
  // copying just the exported data into another project.
  song.credit = {
    id: piece.id, composer: piece.composer, title: piece.title, year: piece.year,
    source, ...(piece.file || piece.score ? { file: piece.file ?? piece.score, sha256: piece.sha256 } : { module: `songs/${piece.song}.mjs` }),
    ...(edition ? { arrangement: edition.id } : {}), ...(concert ? { concert: true } : {}), ...(seat ? { pianist: true } : {}),
  };
  if (edition) {
    const credit = `${piece.composer}, ${piece.title} (${piece.year}). ${source.corpus}, ${source.licence}. ${source.musescore ?? source.url}`;
    song.source = [song.source || credit, edition.note].join(' ');
  }
  const { errors } = arrange(song, { strict: true });
  if (errors.length) throw new Error(`${id} has score errors\n${errors.join('\n')}`);
  return { song: concert || seat ? song : levelled(song, id), loop: edition?.group === 'game' };
}
