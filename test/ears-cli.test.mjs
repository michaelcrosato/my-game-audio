// npm run ears on a score file: an agent's whole check in one command. The import's warnings (a miscounted bar),
// each voice's instrument, then each cue rendered and measured, PASS or FAIL. And tools/render.mjs on a score file:
// the piece once, start to end, as a WAV to listen to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;

test('npm run ears -- tune.abc: the import, the score and the sound in one report', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-cli-'));
  const abc = join(dir, 'tune.abc');
  writeFileSync(abc, `X:1\nT:Short Air\n%%cue air\nM:3/4\nL:1/4\nQ:1/4=120\nK:D\nV:1 name="Flute"\nV:2 name="Cello"\n[V:1] "D"!mf! d f a | "G"g2 f | "A"e c A B | "D"d3 |]\n[V:2] D,3 | G,,3 | A,,3 | D,3 |]\n`);
  const r = spawnSync(process.execPath, ['tools/ears.mjs', abc, '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /tune\.abc \(abc\): cues air/);
  assert.match(r.stdout, /Flute -> flute, Cello -> cellos/);
  assert.match(r.stdout, /import warnings \(1\):\n\s+air: Flute, bar 3: 4 beats in a 3\/4 bar; cut at the bar line/);
  assert.match(r.stdout, /PASS tune air \(rendered in/);
});

test('node tools/render.mjs piece.abc: a score file rendered once, start to end, to out/<name>.wav', () => {
  const dir = mkdtempSync(join(tmpdir(), 'render-cli-'));
  const abc = join(dir, 'piece.abc');
  writeFileSync(abc, `X:1\nT:Two Bars\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Solo Violin"\nV:2 name="Piano"\n[V:1] !mp! e g c' b | !fermata!c'4 |]\n[V:2] !ped! [C,G,E]4 | !ped! [C,G,C]2 z !ped-up!z |]\n`);
  const r = spawnSync(process.execPath, ['tools/render.mjs', abc, '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /== piece: Two Bars/);
  assert.match(r.stdout, /Solo Violin -> violin_solo, Piano -> piano/);
  assert.match(r.stdout, /rendered [\d.]+s of audio/);
  assert.ok(existsSync(join(root, 'out', 'piece.wav')));
});

test('npm run ears -- piece.abc --once: a piece that ends is measured once, start to end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-once-'));
  const abc = join(dir, 'end.abc');
  writeFileSync(abc, `X:1\nT:An Ending\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Piano"\n!mf! c e g c' | !fermata![ceg]4 |]\n`);
  const r = spawnSync(process.execPath, ['tools/ears.mjs', abc, '--once', '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /critic notes: none/);
  const secs = +/PASS end, once \(rendered in [\d.]+ s\): ([\d.]+) s/.exec(r.stdout)[1];
  assert.ok(secs < 12, `${secs} s: two bars, the held fermata and the tail, not looped`);
});

test('npm run ears prints the loudness of each part of a tune, so a chorus that lifts shows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-sections-'));
  const abc = join(dir, 'lift.abc');
  writeFileSync(abc, `X:1\nT:Lift\nP:AB\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Violins"\nV:2 name="Cellos"\nP:A\n[V:1] !p! c d e f | g4 | e d c d | c4 |\n[V:2] !p! C,4 | G,,4 | C,4 | C,4 |\nP:B\n[V:1] !f! g a b c' | d'4 | c' b a b | c'4 |]\n[V:2] !f! C,4 | G,,4 | C,4 | C,4 |]\n`);
  const r = spawnSync(process.execPath, ['tools/ears.mjs', abc, '--once', '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const m = /sections: A 0:00 (-[\d.]+), B 0:08 (-[\d.]+) LUFS/.exec(r.stdout);
  assert.ok(m, r.stdout);
  assert.ok(+m[2] - +m[1] > 6, `the forte part is ${(+m[2] - +m[1]).toFixed(1)} LU above the piano one`);
});

test('npm run ears -- out/stems/<name>: who carries which band, and each part by section, with no Python', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-stems-'));
  const abc = join(dir, 'stemlift.abc');
  writeFileSync(abc, `X:1\nT:Lift\nP:AB\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Violins"\nV:2 name="Cellos"\nP:A\n[V:1] !p! c d e f | g4 |\n[V:2] !p! C,4 | G,,4 |\nP:B\n[V:1] !f! g a b c' | d'4 |]\n[V:2] !f! C,4 | G,,4 |]\n`);
  const r = spawnSync(process.execPath, ['tools/render.mjs', abc, '--stems', '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const t = spawnSync(process.execPath, ['tools/ears.mjs', join(root, 'out', 'stems', 'stemlift')], { cwd: root, encoding: 'utf8' });
  assert.equal(t.status, 0, t.stdout + t.stderr);
  const cello = /^vc\s+(-[\d.]+)\s+(\d+)%\s+(\d+)%/m.exec(t.stdout), violin = /^vn\s+(-[\d.]+)\s+(\d+)%\s+(\d+)%/m.exec(t.stdout);
  assert.ok(cello && violin, t.stdout);
  assert.ok(+cello[3] > 90, 'the cellos carry the bass band');
  const secs = /^vn\s+(-[\d.]+)\s+(-[\d.]+)\s*$/m.exec(t.stdout.split('loudness by section')[1] ?? '');
  assert.ok(secs && +secs[2] - +secs[1] > 6, 'the violins rise from p to f between the sections');
});

test('ears reads the WAV clock, handles uppercase file names, and leaves the recording alone', async () => {
  const { wav } = await import('../engine/render.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'ears-rate-'));
  const x = Float32Array.from({ length: 48000 }, (_, i) => 0.1585 * Math.sin(2 * Math.PI * 1000 * i / 48000));
  const f = join(dir, 'tone.WAV');
  writeFileSync(f, wav(x, x, 48000));
  const r = spawnSync(process.execPath, ['tools/ears.mjs', f], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const m = JSON.parse(readFileSync(join(dir, 'tone.ears.json')));
  assert.equal(m.sr, 48000);
  assert.equal(m.seconds, 1);
  assert.ok(Math.abs(m.integrated_lufs + 16) < 0.2);
  assert.ok(Math.abs(m.centroid_hz - 1000) < 2);
  assert.equal(readFileSync(f).subarray(0, 4).toString(), 'RIFF');
});

test('ears measures a stinger on its own, records score notes, and fails only on request for a repair', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-sting-'));
  const f = join(dir, 'win.abc');
  writeFileSync(f, 'X:1\nT:Win\n%%stinger win\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Flute"\nc e g c | c e g c d |]\n');
  const run = (...args) => spawnSync(process.execPath, [join(root, 'tools/ears.mjs'), f, '--workers', '1', ...args], { cwd: dir, encoding: 'utf8' });
  const normal = run();
  assert.equal(normal.status, 0, normal.stdout + normal.stderr);
  assert.match(normal.stdout, /PASS win stinger win/);
  const strict = run('--strict', '--cue', 'win');
  assert.equal(strict.status, 1, strict.stdout + strict.stderr);
  const report = JSON.parse(readFileSync(join(dir, 'out/win.win.ears.json')));
  assert.match(report.score.importWarnings.join(' '), /bar 2/);
  assert.equal(report.verdict.pass, false);
  assert.match(report.verdict.problems[0], /strict/);
  assert.equal(run('--cue', 'typo').status, 1);
  assert.equal(run('--workers', '0').status, 2);
});

test('npm run ears -- piece.abc --score and --notes: the score alone, and what each voice plays, without a render', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-score-')), abc = join(dir, 'two.abc');
  writeFileSync(abc, 'X:1\nT:Two\nM:4/4\nL:1/4\nQ:1/4=120\nK:F\nV:1 name="Flute"\nV:2 name="Clarinet" transpose=-2\n[V:1] c2 (d e) | f4 | f4 |]\n[V:2] G2 A B | c4 | .c z c2 |]\n');
  const run = (...args) => spawnSync(process.execPath, ['tools/ears.mjs', abc, ...args], { cwd: root, encoding: 'utf8' });
  const score = run('--score', '--strict');
  assert.equal(score.status, 0, score.stdout + score.stderr);
  assert.match(score.stdout, /critic notes: none\n$/, 'nothing was rendered');
  const all = run('--notes').stdout;
  assert.match(all, /fl \(Flute\)\n\s+1 {2}1 C5:2 {2}3 D5:1 {2}4 E5:1_\n\s+2 {2}1 F5:4\n\s+\(and 1 more bar of it\)/);
  const one = run('--notes', 'clarinet', '--bars', '3');
  assert.match(one.stdout, /cl \(Clarinet\)\n\s+3 {2}1 Bb4:1\^ {2}3 Bb4:2\n$/, 'its sounding pitch, a tone lower');
  assert.ok(!/Flute\)/.test(one.stdout.split('critic')[1]));
  assert.equal(run('--notes', 'tuba').status, 1);
  assert.equal(run('--bars', 'x').status, 2);
});

test('npm run ears hears a loop come round: each cue at its own level, a step at the seam, the strengths of its intensity', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ears-loop-')), file = join(dir, 'den.mjs');
  const bar = '| [C4 E4 G4]:4 [C4 E4 G4]:4 [C4 E4 G4]:4 [C4 E4 G4]:4 ', low = '| C3:8 C3:8 ';
  const song = {
    title: 'den', bpm: 120, meter: [4, 4], grid: 16, tail: 1, instruments: { a: 'synth_pluck', b: 'synth_bass' }, parts: { a: { inst: 'a' }, b: { inst: 'b' } },
    sections: { even: { bars: 4, parts: { a: bar.repeat(4) + '|', b: low.repeat(4) + '|' } }, steps: { bars: 4, parts: { a: bar.repeat(4) + '|' }, dyn: { a: '| ff | f | mf | pp |' } } },
    loops: { calm: { body: ['even'], lufs: -22 }, broken: { body: ['steps'] } }, layers: { low: ['b'] }, intensity: ['low'], form: ['even'],
  };
  writeFileSync(file, `export default ${JSON.stringify(song)};\n`);
  const r = spawnSync(process.execPath, ['tools/ears.mjs', file, '--workers', '1'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /PASS den calm .* -2[12][\d.]* LUFS/, 'its own level, not the song\'s');
  assert.match(r.stdout, /intensity from 0 to 1: -[\d.]+, \+low -[\d.]+ LUFS/);
  assert.match(r.stdout, /FAIL den broken [^]*problem: the level steps [\d.]+ dB where the loop comes round/);
});
