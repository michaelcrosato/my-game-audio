// node tools/import.mjs SCORE.mxl songs/name.mjs [--bars 93-331] [--tempo 160] [--title "..."] [--key "D major"] [--source "..."] [--voices]
// MusicXML (.mxl or .musicxml) to a song file with engine/musicxml.mjs.
// Without an output path it prints the parts' presets and writes nothing. Scores are untrusted input: it only reads
// them.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { importMusicXML } from '../engine/musicxml.mjs';
import { commandLine, run, stop } from './cli.mjs';

const usage = 'usage: node tools/import.mjs SCORE.mxl [songs/name.mjs] [--bars A-B] [--tempo BPM] [--title T] [--key K] [--source S] [--voices]';
const { files: [src, out], opt } = commandLine(usage, { bars: /^\d+(-\d+)?$/, tempo: Number, title: String, key: String, source: String, voices: Boolean });
if (!src) stop('which score?', usage);
if (out && !/\.mjs$/.test(out)) stop(`${out}: a song is written as a module, NAME.mjs (tools/convert.mjs writes .mid)`, usage);
run(async () => {
  const t0 = performance.now();
  const r = await importMusicXML(readFileSync(src), { ...opt, fileName: basename(src), log: console.log });
  console.log(`read ${basename(src)} in ${((performance.now() - t0) / 1000).toFixed(1)} s: ${r.report.bars} bars, ${r.report.parts.length} parts, ${r.report.lanes} lanes, ${r.report.sections} distinct sections`);
  for (const w of r.report.warnings ?? []) console.log('  warning:', w);
  if (!out) return;
  writeFileSync(out, r.text);
  console.log(`wrote ${out} (${(r.text.length / 1024).toFixed(0)} KB)`);
});
