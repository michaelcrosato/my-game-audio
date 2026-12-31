// Prepare a score file for the library: check what its own rights text says, leave out what is not music, and prove that
// the music did not change.
//
//   node tools/intake.mjs SCORE.mxl OUT.mxl        prints what the file says about its rights and what was left out
//
// - The OpenScore Orchestra files print a red letter under the notes where a theme begins. Those are annotations under
//   CC BY-SA, while the scores are CC0 (CLAUDE.md, rule 4), so the letters go.
// - Page layout (positions, widths, beams, line breaks) is most of a full score's size and none of its sound.
// The importer must read the same song, to the letter, from the file before and after. If it does not, nothing is written.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { deflateRawSync, crc32 } from 'node:zlib';
import { importMusicXML, readMusicXMLText } from '../engine/musicxml.mjs';

/** Rights texts that let a score in: CC0 or a dedication to the public domain. Anything else needs a person. */
export const free = (text) => /cc0|cc[- ]zero|public domain|pdm|no copyright|creative commons zero/i.test(text);
const RED = /<lyric\b[^>]*color="#FF0000"[^>]*>[\s\S]*?<\/lyric>\s*/g;
// elements and attributes that say where things stand on the page
const LAYOUT = /<(print|defaults|credit|appearance|beam|system-layout|measure-layout|staff-layout|supports|midi-device|elision)\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/\1>)\s*/g;
const PLACE = / (?:default-[xy]|relative-[xy]|bezier-(?:x2?|y2?|offset2?)|width|font-(?:family|style|size|weight)|halign|valign|justify|color|line-(?:shape|type|length)|(?:dash|space)-length|enclosure|bracket|show-number|spread)="[^"]*"/g;

/** The score's text without annotations and layout: { xml, letters (removed), rights: [...] }. */
export function musicOnly(xml) {
  const letters = (xml.match(RED) ?? []).filter((l) => /<text[^>]*>\s*[a-z]['’]?\d?\s*<\/text>/.test(l)).length;
  if (letters !== (xml.match(RED) ?? []).length) throw new Error('some red lyrics are more than a letter: look at them first');
  const rights = [...xml.matchAll(/<rights[^>]*>([\s\S]*?)<\/rights>/g)].map((m) => m[1].trim());
  // `width` and `spread` mean something on a measure and a hairpin only for the page; <words font-style> none at all
  // with the letters out, the note about their licence no longer applies to anything here
  const text = xml.replace(/;\s*Annotations:\s*CC[- ]By[- ]SA/gi, '');
  return { xml: text.replace(RED, '').replace(LAYOUT, '').replace(PLACE, '').replace(/\r/g, '').replace(/>\s*\n\s*</g, '>\n<'), letters, rights };
}

/** A .mxl of one score: a zip with no dates in it, so the same score always gives the same bytes. */
export function pack(xml) {
  const files = [
    ['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>\n'],
    ['score.xml', xml],
  ];
  const out = [], index = [];
  let at = 0;
  for (const [name, text] of files) {
    const raw = Buffer.from(text), data = deflateRawSync(raw, { level: 9 }), id = Buffer.from(name), head = Buffer.alloc(30), entry = Buffer.alloc(46);
    const common = (b, o) => {
      b.writeUInt16LE(20, o); b.writeUInt16LE(0x800, o + 2); b.writeUInt16LE(8, o + 4); b.writeUInt16LE(0, o + 6); b.writeUInt16LE(0x21, o + 8);
      b.writeUInt32LE(crc32(raw), o + 10); b.writeUInt32LE(data.length, o + 14); b.writeUInt32LE(raw.length, o + 18); b.writeUInt16LE(id.length, o + 22);
    };
    head.writeUInt32LE(0x04034b50, 0);
    common(head, 4);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    common(entry, 6);
    entry.writeUInt32LE(at, 42);
    out.push(head, id, data);
    index.push(entry, id);
    at += 30 + id.length + data.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...out, dir, end]);
}

/**
 * A MusicXML score ready for the library: { bytes, letters, rights, song }. `options` are the ones it will be imported
 * with. Throws when the importer hears any difference.
 */
export async function intake(bytes, { fileName = 'score.mxl', ...options } = {}) {
  const { xml, letters, rights } = musicOnly(await readMusicXMLText(bytes));
  const out = pack(xml), opt = { fileName, ...options };
  const [a, b] = [await importMusicXML(bytes, opt), await importMusicXML(out, opt)];
  if (a.text !== b.text) {
    const i = [...a.text].findIndex((c, k) => c !== b.text[k]);
    throw new Error(`${fileName}: the music changed, at "${a.text.slice(Math.max(0, i - 60), i + 60)}" / "${b.text.slice(Math.max(0, i - 60), i + 60)}"`);
  }
  return { bytes: out, letters, rights, song: b.song, report: b.report };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [src, dst] = process.argv.slice(2);
  if (!src || !dst) throw new Error('usage: node tools/intake.mjs SCORE.mxl OUT.mxl');
  const old = readFileSync(src), r = await intake(old, { fileName: basename(src) });
  writeFileSync(dst, r.bytes);
  console.log(`${dst}: ${(r.bytes.length / 1024).toFixed(0)} KB, from ${(old.length / 1024).toFixed(0)}. ${r.letters} annotation letters left out. Rights: ${r.rights.join(' · ') || 'nothing written'}${r.rights.some((t) => !free(t)) ? '  CHECK THIS' : ''}`);
}
