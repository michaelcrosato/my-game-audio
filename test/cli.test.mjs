// The tools at the command line: a slip ends with a sentence that says so and a nonzero exit, never with a guess, a stack or
// a file that is not what its name says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { nearest } from '../tools/cli.mjs';
import { importMidi, importScore, scoreFormat } from '../engine/index.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'cli-')), AIR = 'library/scores/bach-air-on-the-g-string.mxl';
const run = (...args) => {
  const r = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });
  assert.ok(!/^\s+at /m.test(r.stderr), r.stderr);
  return { status: r.status, said: r.stdout + r.stderr };
};
const ABC = 'X:1\nT:Air\nM:4/4\nL:1/4\nK:C\nV:1 name="Flute"\nc d e f | g4 |]\n';

test('options: a value that cannot be read, an option nobody knows, and the ones that are right', () => {
  for (const [args, says] of [[['--bars', 'twelve'], /--bars: can't read "twelve"/], [['--tempo', 'fast'], /--tempo takes a number above 0, not "fast"/], [['--bar', '5-12'], /no option --bar: did you mean --bars\?/]]) {
    const r = run('tools/import.mjs', AIR, join(dir, 'x.mjs'), ...args);
    assert.deepEqual([r.status, says.test(r.said)], [2, true], r.said);
  }
  assert.ok(!existsSync(join(dir, 'x.mjs')), 'nothing was written');
  assert.match(run('tools/import.mjs', AIR, '--bars=5-12').said, /8 bars, \d+ parts/);
});

test('names: a song, a loop, a sound or a step that is not there leads to the one that is', () => {
  for (const [args, says] of [[['tools/render.mjs', 'chiptun'], /no song "chiptun" in songs\/: did you mean chiptune\?/], [['tools/loops.mjs', 'measure', 'open-raod'], /no loop "open-raod" .*did you mean open-road\?/],
    [['tools/sfx.mjs', 'render', 'jumpp'], /no sound "jumpp" \(near it: jump/], [['tools/compare.mjs', 'nonsense'], /no step or piece "nonsense"/], [['web/build.mjs', '--serv'], /no option --serv/], [['tools/loops.mjs', 'rendr'], /no command "rendr"/]]) {
    const r = run(...args);
    assert.ok(r.status > 0 && says.test(r.said), `${args.join(' ')}: ${r.status} ${r.said}`);
  }
  assert.ok(!existsSync(join(root, '--serv')));
  assert.equal(nearest('opne-road', ['open-road', 'canon']), 'open-road');
  assert.equal(nearest('zzz', ['open-road', 'canon']), null);
});

test('convert writes what the file is called: a score to MIDI in one step, and no sound under a .wav', () => {
  const abc = join(dir, 'air.abc'), mid = join(dir, 'air.mid');
  writeFileSync(abc, ABC);
  assert.equal(run('tools/convert.mjs', abc, mid).status, 0);
  assert.equal(readFileSync(mid).toString('latin1', 0, 4), 'MThd');
  assert.equal(importMidi(new Uint8Array(readFileSync(mid))).report.bars, 2);
  const wav = run('tools/convert.mjs', abc, join(dir, 'air.wav'));
  assert.deepEqual([wav.status, /tools\/render\.mjs writes \.wav/.test(wav.said), existsSync(join(dir, 'air.wav'))], [2, true, false]);
});

test('a file that is no score, or not all of one, says what it is', async () => {
  const quiet = { log: () => {} }, says = (input, what) => assert.rejects(importScore(input, quiet), what);
  await says('', /the score is empty/);
  await says(new Uint8Array(0), /the score is empty/);
  await says(ABC.replace('K:C\n', ''), /looks like ABC, but it has no K: line/);
  await says('once upon a time', /not MusicXML, MIDI, ABC or Humdrum/);
  const xml = '<score-partwise><part-list><score-part id="P1"><part-name>Flute</part-name></score-part></part-list><part id="P1"><measure number="1"><note><pitch><step>C</step><octave>5</octave></pitch><duration>4</duration></note></measure></part></score-partwise>';
  assert.equal((await importScore(xml, quiet)).report.bars, 1);
  await says(xml.slice(0, 190), /the file ends inside its <score-partwise> .*a part of it is missing/);
  assert.equal(scoreFormat('once upon a time'), null);
  // UTF-16, as a Windows editor may save it
  const wide = new Uint8Array(2 + 2 * ABC.length);
  [wide[0], wide[1]] = [0xff, 0xfe];
  [...ABC].forEach((c, i) => (wide[2 + 2 * i] = c.charCodeAt(0)));
  assert.equal((await importScore(wide, quiet)).report.bars, 2);
});
