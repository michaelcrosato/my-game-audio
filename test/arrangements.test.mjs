// Public-domain editions can change the performance or borrow material
// for a new cue. The catalogue entries remain usable as separate scores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { arrange, critic, layersOf, renderCue, renderSong, ears, checkAudio } from '../engine/index.mjs';
import { cueAudio } from '../tools/ears.mjs';
import { editions, prepareScore } from '../tools/arrange.mjs';
import { readLibrary } from '../tools/library.mjs';

test('a game can take one score as JSON or a standalone module with source credits', async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'arrange-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const cmd = fileURLToPath(new URL('../tools/arrange.mjs', import.meta.url));
  const run = (...args) => execFileSync(process.execPath, [cmd, ...args], { cwd, encoding: 'utf8' });
  const list = run('--list');
  for (const id of ['night-run', 'pit-lane', 'beethoven-moonlight-iii', 'satie-gymnopedie-1']) assert.ok(list.includes(id));
  run('night-run', 'pit-lane');
  for (const [id, part] of [['night-run', 'push'], ['pit-lane', 'groove']]) {
    const base = join(cwd, 'out', 'arrangements', id);
    const song = JSON.parse(readFileSync(base + '.json', 'utf8'));
    const p = readLibrary().pieces.find((x) => x.id === editions.find((e) => e.id === id).from);
    assert.deepEqual((await import(pathToFileURL(base + '.mjs'))).default, song);
    assert.equal(song.credit.source.licence, 'CC0-1.0');
    assert.equal(song.credit.sha256, p.sha256);
    assert.equal(song.credit.source.url, p.source.url);
    assert.ok(song.source.includes(p.composer));
    assert.ok(layersOf(song)[part].length);
  }
  await assert.rejects(prepareScore('../bad'), /Unknown score/);
  await assert.rejects(prepareScore('night-run', { concert: true }), /no acoustic piano/);
});

test('the race figures are transposed from Beethoven and the garage harmony comes from Bach', async () => {
  const { song: race } = await prepareScore('night-run');
  const { song: bach } = await prepareScore('pit-lane');
  const { song: original } = await prepareScore('beethoven-moonlight-iii');
  const a = arrange(race).parts.rhythm.events.filter((e) => e.t < 8 * 4 * 60 / race.bpm - 0.02);
  const b = arrange({ ...original, form: ['m1', 'm5'] }).parts.pnob.events;
  assert.ok(a.length > 80);
  assert.deepEqual(a.map((e) => e.midi), b.map((e) => e.midi + 3));
  assert.match(bach.sections.Keys.parts.chords, /\[E4 G4 C5\]/);
  assert.equal(bach.credit.id, 'bach-prelude-and-fugue-c');
  assert.equal(bach.bpm * 2, race.bpm);
});

test('concert editions keep every written note, dynamic, pedal and repeat', async () => {
  // an edition with its written voices apart has another source and its own markings: test/grand.test.mjs
  for (const edition of editions.filter((e) => e.group === 'concert' && !e.voices)) {
    const { song, loop } = await prepareScore(edition.id);
    const { song: orig } = await prepareScore(edition.from);
    assert.equal(loop, false);
    assert.deepEqual(song.form, orig.form);
    for (const name of song.form) {
      const { tempo, ...bar } = song.sections[name];
      const { tempo: before, ...src } = orig.sections[name];
      assert.deepEqual(bar, src);
      if (edition.id === 'summer-bows') assert.equal(tempo, before);
    }
    assert.ok(arrange(song, { strict: true }).errors.length === 0);
    if (edition.id === 'moonlight-phrased') {
      assert.notEqual(song.sections.m1.tempo, orig.sections.m1.tempo);
      assert.equal(song.instruments.piano.tone, 'concert');
      assert.equal(orig.instruments.piano.tone, undefined);
      assert.ok(song.parts.pno1b.gain < song.parts.pno1.gain);
    }
  }
});

test('the concert piano is deterministic and leaves the original instrument alone', async () => {
  const id = 'mozart-rondo-alla-turca';
  const { song } = await prepareScore(id, { concert: true });
  const { song: original } = await prepareScore(id);
  const excerpt = (s) => renderSong({ ...s, form: s.form.slice(0, 1), tail: 0.5 });
  const take = excerpt(song);
  assert.deepEqual(take.L, excerpt(song).L);
  assert.notDeepEqual(take.L, excerpt(original).L);
  assert.ok(take.L.every(Number.isFinite));
});

for (const id of ['night-run', 'pit-lane']) {
  test(`${id} passes score and loop checks with the optional layer on and off`, async () => {
    const { song, loop } = await prepareScore(id);
    assert.equal(loop, true);
    const arr = arrange(song, { strict: true });
    assert.deepEqual(arr.errors, []);
    assert.deepEqual(critic(song, arr).warnings, []);
    const cue = renderCue(song);
    const base = { ...cue, head: { base: cue.head.base }, loop: { base: cue.loop.base } };
    for (const version of [cue, base]) {
      const { L, R } = cueAudio(version);
      const result = checkAudio(ears(L, R));
      assert.ok(result.pass, result.problems.join(', '));
    }
  });
}

test('short bows separate a quick run while preserving explicit articulations and long notes', async () => {
  const { presetSpec, build } = await import('../engine/index.mjs');
  const { panGains, SR } = await import('../engine/dsp.mjs');
  function play(shortBows, patch) {
    const out = { L: new Float32Array(SR), R: new Float32Array(SR) };
    const ctx = { levelAt: () => 0.65, pan: panGains };
    build({ ...presetSpec('violins'), shortBows, players: 1, timing: 0 }).render({
      t: 0, dur: 0.106, midi: 67, pan: 0, ci: 0, cn: 1, vel: 0.8, art: '', seed: 83, ...patch,
    }, out, ctx);
    return out.L;
  }
  const base = play(false), short = play(true);
  const power = (x, from, to) => x.subarray(Math.round(from * SR), Math.round(to * SR)).reduce((a, v) => a + v * v, 0);
  assert.ok(power(short, 0, 0.025) > power(base, 0, 0.025));
  assert.ok(power(short, 0.106, 0.2) < power(base, 0.106, 0.2));
  for (const patch of [{ dur: 0.45 }, { art: '^' }, { art: '_' }, { slurNext: true }, { tech: ['spicc'] }]) {
    assert.deepEqual(play(true, patch), play(false, patch));
  }
});
