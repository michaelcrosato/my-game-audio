// tools/compare.mjs, the parts that need no other renderer: MuseScore's MIDI with more than 16 parts plays each
// instrument on its own channel once its port marks are gone; an excerpt starts at the first sound and sits at
// -16 LUFS under -1 dBTP; compare/pieces.json names committed CC0 scores by hash; compare/README.md shows the table
// compare/results.json makes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { parseMidi } from '../engine/midi.mjs';
import { lufs } from '../engine/fx.mjs';
import { SR } from '../engine/dsp.mjs';
import { oneChannelPerProgram, excerpt, table, readPieces, DIR, RENDERERS } from '../tools/compare.mjs';

const root = new URL('..', import.meta.url).pathname;
const track = (...events) => [0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, events.flat().length + 4, ...events.flat(), 0, 0xff, 0x2f, 0];
// a part as MuseScore writes it past 16 parts: its program change, then its port mark, then a note of 480 ticks
const part = (ch, program, port, note, portDelta = 0) =>
  track([0, 0xc0 | ch, program], [portDelta, 0xff, 0x21, 1, port], [0, 0x90 | ch, note, 100], [0x83, 0x60, 0x80 | ch, note, 0]);

test('a MIDI file past 16 parts: one channel per program, port marks gone, timing kept', () => {
  const bytes = Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, 4, 0x01, 0xe0,
    ...track([0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]),
    ...part(0, 40, 0, 60), // violin on port 0, channel 1
    ...part(0, 73, 1, 72, 10), // flute on port 1, channel 1: the same channel number, another instrument
    ...part(1, 40, 1, 67), // a second violin part on port 1
  ]);
  const { bytes: out, channels } = oneChannelPerProgram(bytes);
  assert.equal(Buffer.from(out).indexOf(Buffer.from([0xff, 0x21])), -1, 'no port marks left');
  assert.notEqual(channels[40], channels[73]);
  const { tracks } = parseMidi(out);
  const of = (t) => ({
    program: t.events.find((e) => e.type === 'program'),
    on: t.events.find((e) => e.type === 'on'),
    off: t.events.find((e) => e.type === 'off'),
  });
  const [violin, flute, violin2] = tracks.slice(1).map(of);
  assert.equal(violin.program.program, 40);
  assert.equal(flute.program.program, 73);
  assert.equal(violin.on.ch, channels[40]);
  assert.equal(flute.on.ch, channels[73]);
  assert.equal(violin2.on.ch, channels[40], 'parts with the same program share a channel');
  // the dropped port mark's delta moves to the next event: the flute still starts at tick 10
  assert.deepEqual([flute.on.tick, flute.off.tick], [10, 490]);
  assert.deepEqual([violin.on.tick, violin.off.tick], [0, 480]);
});

test('an excerpt starts at the first sound and sits at -16 LUFS under -1 dBTP', () => {
  const n = 8 * SR, L = new Float32Array(n), R = new Float32Array(n);
  for (let i = SR; i < n; i++) L[i] = R[i] = 0.05 * Math.sin((2 * Math.PI * 440 * i) / SR);
  const c = excerpt(L, R, 5);
  assert.equal(c.L.length, 5 * SR);
  assert.ok(Math.abs(c.lead - 0.99) < 0.002, `lead ${c.lead}`);
  assert.ok(Math.abs(lufs(c.L, c.R) + 16) < 0.3, `${lufs(c.L, c.R)} LUFS`);
  let peak = 0;
  for (let i = 0; i < c.L.length; i++) peak = Math.max(peak, Math.abs(c.L[i]), Math.abs(c.R[i]));
  assert.ok(peak <= 10 ** (-1 / 20) + 1e-6);
  assert.ok(Math.abs(c.L[c.L.length - 1]) < 1e-3, 'faded out');
});

test('compare/pieces.json: committed CC0 scores, as hashed; every renderer has an id, a format and a sound', () => {
  const { pieces, excerpt: seconds } = readPieces();
  assert.ok(seconds >= 60, 'Audiobox scores the first minute');
  for (const p of pieces) {
    const bytes = readFileSync(join(root, p.score));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), p.sha256, p.score);
    assert.equal(p.source.licence, 'CC0-1.0', p.id);
    assert.ok(p.source.url && (p.source.commit || p.source.path), `${p.id}: where the score came from`);
  }
  assert.equal(new Set(RENDERERS.map((r) => r.id)).size, RENDERERS.length);
  for (const r of RENDERERS) assert.ok(['mxl', 'mid', 'abc'].includes(r.input) && r.name && r.sound && r.how, r.id);
});

test('compare/README.md shows the table compare/results.json makes', { skip: !existsSync(join(DIR, 'results.json')) && 'no results yet' }, () => {
  const results = JSON.parse(readFileSync(join(DIR, 'results.json'), 'utf8'));
  const readme = readFileSync(join(DIR, 'README.md'), 'utf8');
  assert.ok(readme.includes(table(results)), 'run npm run compare -- measure, or fix the table by hand');
  for (const [piece, rows] of Object.entries(results.pieces)) assert.ok(rows.mga, `${piece}: my-game-audio was measured`);
});
