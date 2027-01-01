import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUDGET_GZIP, SCRIPT, shouldBenchmark, sizes, warning } from '../tools/bundle-size.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('warn at 200 KiB, benchmark on crossing, avoid repeating above the threshold', () => {
  const n = 200 * 1024;
  assert.equal(BUDGET_GZIP, n);
  assert.equal(warning(n - 1), '');
  for (const bytes of [n, n + 1, 2 * n]) {
    assert.match(warning(bytes), /200 KiB soft budget.*npm run benchmark/);
    assert.equal(shouldBenchmark(bytes, n - 1), true);
    assert.equal(shouldBenchmark(bytes, null), true);
    assert.equal(shouldBenchmark(bytes, n), false);
  }
  assert.equal(shouldBenchmark(n - 1, n - 2), false);
  assert.equal(shouldBenchmark(n - 1, n + 1), false);
});

test('a real oversized bundle builds and checks successfully, but stale dist still fails', (t) => {
  // An isolated build with deterministic, poorly compressible data. No threshold override.
  mkdirSync(join(root, 'out'), { recursive: true });
  const dir = mkdtempSync(join(root, 'out', 'size-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'engine'));
  mkdirSync(join(dir, 'tools'));
  for (const file of ['tools/build.mjs', 'tools/bundle-size.mjs', 'engine/version.mjs']) {
    cpSync(join(root, file), join(dir, file));
  }
  const data = Array.from({ length: 7500 }, (_, i) => createHash('sha256').update(String(i)).digest('base64')).join('');
  writeFileSync(join(dir, 'engine/browser.mjs'), `export const data = "${data}";`);
  writeFileSync(join(dir, 'engine/game.mjs'), 'export const small = true;');
  const run = (...args) => spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8',
    env: { ...process.env, BASE_SHA: '', GITHUB_OUTPUT: join(dir, 'output'), GITHUB_STEP_SUMMARY: join(dir, 'summary') } });
  for (const args of [[], ['--check']]) {
    const r = run('tools/build.mjs', ...args);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /WARNING: .*my-game-audio\.js.*200 KiB/);
  }
  const script = join(dir, SCRIPT);
  assert.ok(sizes(readFileSync(script)).gzip > BUDGET_GZIP);
  const ci = run('tools/bundle-size.mjs');
  assert.equal(ci.status, 0, ci.stderr);
  assert.match(ci.stderr, /::warning file=dist\/my-game-audio\.js/);
  assert.match(readFileSync(join(dir, 'output'), 'utf8'), /benchmark=true/);
  assert.match(readFileSync(join(dir, 'summary'), 'utf8'), /Size advisory/);
  writeFileSync(script, 'stale');
  const stale = run('tools/build.mjs', '--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /out of date/);
});
