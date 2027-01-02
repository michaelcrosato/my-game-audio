// dist/: the one-file builds are current, report their size, export the whole API, and render exactly what
// the engine renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as engine from '../engine/browser.mjs';
import { renderSong } from '../engine/render.mjs';
import { sha256, loadSong, excerpt } from './helpers.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

test('dist/ matches a fresh build and reports the advisory gzip budget (npm run build)', () => {
  const out = execFileSync('node', ['tools/build.mjs', '--check'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /my-game-audio\.js .* KiB gzipped \(soft budget 200 KiB/);
});

test('the ES module build exports the same API as the engine and renders the same samples', async () => {
  const dist = await import('../dist/my-game-audio.mjs');
  const want = Object.keys(engine).sort();
  assert.deepEqual(Object.keys(dist).filter((k) => k !== 'default').sort(), want);
  assert.equal(dist.VERSION, engine.VERSION);
  const song = excerpt(await loadSong('chiptune'));
  const a = dist.renderSong(song), b = renderSong(song);
  assert.equal(sha256(a.L, a.R), sha256(b.L, b.R));
});

test('the script build sets the global MyGameAudio', async () => {
  const { readFileSync } = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = vm.createContext({});
  vm.runInContext(readFileSync(root + 'dist/my-game-audio.js', 'utf8'), ctx);
  assert.equal(typeof ctx.MyGameAudio.createPlayer, 'function');
  assert.equal(ctx.MyGameAudio.VERSION, engine.VERSION);
});

test('the build for games plays the same samples, reads no score files and is a third smaller', async () => {
  const { readFileSync } = await import('node:fs');
  const vm = await import('node:vm');
  const text = readFileSync(root + 'dist/my-game-audio.game.js', 'utf8'), whole = readFileSync(root + 'dist/my-game-audio.js', 'utf8');
  assert.ok(text.length < 0.72 * whole.length, `${text.length} of ${whole.length}`);
  assert.doesNotMatch(text, /score-partwise/);
  const posted = [], ctx = vm.createContext({ self: { postMessage: (m) => posted.push(m) } });
  vm.runInContext(text, ctx);
  const game = ctx.MyGameAudio;
  assert.deepEqual(Object.keys(game).filter((k) => !(k in engine)), [], 'nothing that the whole engine does not have');
  assert.equal(game.VERSION, engine.VERSION);
  assert.equal(typeof game.createPlayer, 'function');
  const song = excerpt(await loadSong('chiptune')), a = game.renderSong(song), b = renderSong(song);
  assert.equal(sha256(a.L, a.R), sha256(b.L, b.R));
  // its worker says so when it is asked to read one
  game.startWorker(ctx.self);
  await ctx.self.onmessage({ data: { id: 1, type: 'import', bytes: 'X:1\nK:C\nC4|', opts: {} } });
  for (let i = 0; i < 50 && !posted.length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(posted[0]?.message ?? '', /made for games, plays finished songs; dist\/my-game-audio\.js reads score files too/);
});

// What came to browsers after Chromium 85, the one in Samsung's TVs of 2022: a page there has only what engine/fill.mjs brings
const NEWER = `
  const proto = (x) => Object.getPrototypeOf(x), typed = proto(Int8Array).prototype;
  for (const [on, names] of [
    [Array.prototype, 'at findLast findLastIndex toSorted toReversed toSpliced with'], [typed, 'at findLast findLastIndex toSorted toReversed with'],
    [String.prototype, 'at isWellFormed toWellFormed'], [Object, 'hasOwn groupBy'], [Map, 'groupBy'], [Promise, 'withResolvers try'], [Array, 'fromAsync'],
    [Set.prototype, 'union intersection difference symmetricDifference isSubsetOf isSupersetOf isDisjointFrom'],
    [proto(proto([].values())), 'map filter take drop flatMap reduce toArray forEach some every find'],
  ]) for (const name of names.split(' ')) delete on[name];
  delete globalThis.Iterator;`;
test('both builds play, speak and read scores in the browser of a TV from 2022', async () => {
  const { readFileSync } = await import('node:fs');
  const vm = await import('node:vm');
  const song = excerpt(await loadSong('chiptune')), want = renderSong(song);
  for (const file of ['my-game-audio.js', 'my-game-audio.game.js']) {
    const ctx = vm.createContext({ TextDecoder, TextEncoder });
    vm.runInContext(NEWER, ctx);
    assert.equal(vm.runInContext('typeof [].at + typeof Object.hasOwn + typeof [].values().map', ctx), 'undefinedundefinedundefined');
    vm.runInContext(readFileSync(`${root}dist/${file}`, 'utf8'), ctx);
    const A = ctx.MyGameAudio, got = A.renderSong(song);
    assert.equal(sha256(got.L, got.R), sha256(want.L, want.R));
    for (const name of ['coin', 'thunder', 'car_pass']) if (A.SOUNDS[name]) assert.ok(A.renderSfx(A.SOUNDS[name], { seed: 1 }).L.length > 0);
    assert.ok(A.speak('Well met, traveller! It is 12:30.', 'merchant').L.length > 0);
    if (!A.importScore) continue;
    for (const score of ['test/scores/features.musicxml', 'test/scores/kern_study.krn', 'library/scores/schumann-traumerei.mid']) {
      const read = await A.importScore(new Uint8Array(readFileSync(root + score)), { fileName: score });
      assert.deepEqual(Array.from(A.arrange(read.song).errors), [], score);
      assert.ok(A.critic(read.song).warnings);
    }
    assert.ok((await A.importScore('X:1\nT:A\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Flute"\n!p!c (e g) Tc |]')).song.parts);
  }
});
