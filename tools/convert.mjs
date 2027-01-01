// node tools/convert.mjs IN OUT: between songs and score files, no Python.
//   node tools/convert.mjs songs/chiptune.mjs out/chiptune.mid      a song's notes for a DAW (Standard MIDI File)
//   node tools/convert.mjs tune.abc songs/tune.mjs [--instrument flute]
//   node tools/convert.mjs tune.abc out/tune.mid                     a score for a DAW, in one step
//   node tools/convert.mjs piece.mid songs/piece.mjs [--grid 4] [--pedal bass] [--dynamic pp]
//   node tools/convert.mjs score.mxl songs/score.mjs [--bars 1-40]  (as tools/import.mjs)
//   node tools/convert.mjs piece.krn songs/piece.mjs [--pedal bass] [--list norep]  (Humdrum **kern)
// Score files are untrusted input: they are only read.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { importScore } from '../engine/importers.mjs';
import { exportMidi } from '../engine/midi.mjs';
import { songText } from '../engine/abc.mjs';
import { freeze } from '../engine/score.mjs';
import { commandLine, run, stop } from './cli.mjs';

const usage = 'usage: node tools/convert.mjs IN OUT   (a song .mjs, .abc, .mid, .krn, .mxl or .musicxml to a song .mjs or to a .mid)';
const { files: [src, out], opt } = commandLine(usage, { instrument: String, grid: Number, pedal: /^bass$/, dynamic: /^(ppp|pp|p|mp|mf|f|ff|fff)$/, bars: /^\d+(-\d+)?$/, list: String, tempo: Number, title: String, key: String, source: String, voices: Boolean });
if (!src || !out) stop('which file, and to which?', usage);
const to = /\.(mjs|mid|midi)$/i.exec(out)?.[1].toLowerCase();
if (!to) stop(`${out}: a song goes to a module (.mjs) or a MIDI file (.mid); node tools/render.mjs writes .wav`, usage);
run(async () => {
  let song, text, said = '';
  if (src.endsWith('.mjs')) song = (await import(pathToFileURL(resolve(src)).href)).default;
  else {
    const r = await importScore(readFileSync(src), { ...opt, fileName: basename(src), log: console.log });
    ({ song, text } = r);
    said = `read ${basename(src)} (${r.format}): ${r.report.bars} bars, ${r.report.parts.length} parts${r.report.cues ? `, cues ${Object.keys(r.report.cues).join(' ')}` : ''}; `;
    for (const w of r.report.warnings ?? []) console.log('  warning:', w);
  }
  const bytes = to === 'mjs' ? text ?? songText(freeze(song)) : exportMidi(song);
  writeFileSync(out, bytes);
  console.log(`${said}wrote ${out}: ${bytes.length} bytes, ${Object.keys(song.parts).length} parts`);
});
