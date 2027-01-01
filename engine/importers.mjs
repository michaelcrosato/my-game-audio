// importers.mjs: any score file to a song. MusicXML (.mxl, .musicxml), MIDI (.mid), ABC (.abc) or Humdrum **kern
// (.krn), told apart by their first bytes, all laid out the same way (engine/musicxml.mjs buildSong).
import { importMusicXML } from './musicxml.mjs';
import { importMidi } from './midi.mjs';
import { importABC, importABCBook } from './abc.mjs';
import { importKern } from './kern.mjs';

/** A text file's text, in UTF-8 or (with its byte-order mark) UTF-16; text as it is. */
function textOf(input) {
  if (typeof input === 'string') return input.replace(/^\uFEFF/, '');
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  return new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
}

/** The format of a score file: 'midi', 'abc', 'kern' or 'musicxml', or null for anything else. */
export function scoreFormat(input) {
  if (typeof input !== 'string') {
    const b = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (b[0] === 0x4d && b[1] === 0x54 && b[2] === 0x68 && b[3] === 0x64) return 'midi'; // MThd
    if (b[0] === 0x50 && b[1] === 0x4b) return 'musicxml'; // a zip: .mxl
  }
  const text = textOf(input).trimStart();
  if (text.startsWith('<')) return 'musicxml';
  if (/^(?:\*\*[^\t\n]*\t)*\*\*kern\b/m.test(text)) return 'kern'; // the notes may stand after another spine (**text)
  if (/^(X|T|%abc)/m.test(text) && /^K:/m.test(text)) return 'abc';
  return null;
}

/**
 * Import a score of any of the four formats: { song, text, report, format }. Options as for importMusicXML,
 * importMidi, importABC and importKern.
 */
export async function importScore(input, opt = {}) {
  const format = scoreFormat(input);
  let r;
  if (!format) {
    const text = textOf(input);
    if (!text.trim()) throw new Error('the score is empty');
    if (/^(X|T|M|L|V):/m.test(text)) throw new Error('this looks like ABC, but it has no K: line: the key (K:C) ends the header, and the music comes after it');
    throw new Error('not a score this reads: it is not MusicXML, MIDI, ABC or Humdrum **kern');
  }
  if (format === 'midi') r = importMidi(input, opt);
  else if (format === 'kern') r = importKern(textOf(input), opt);
  else if (format === 'abc') {
    const text = textOf(input);
    // several tunes, or cue directives: a songbook of cues
    const book = (text.match(/^X:/gm) ?? []).length > 1 || /^%%\s*(cue|stinger)\b/m.test(text);
    r = book && opt.index == null ? importABCBook(text, opt) : importABC(text, opt);
  }
  else r = await importMusicXML(input, opt);
  return { ...r, format };
}
