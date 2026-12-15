// Check report plumbing and fixed inputs. Observed speed, inventory and payload
// are information for maintainers, never pass/fail criteria for a new engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { devicePage, medians, report, REFERENCE } from '../tools/benchmark.mjs';

const read = (name) => readFileSync(new URL('../benchmarks/' + name, import.meta.url), 'utf8');
const baseline = JSON.parse(read('baseline.json'));

test('the historical baseline names the measured script and preserves the trial inputs and medians', () => {
  const { current } = baseline.results;
  assert.equal(baseline.referenceCommit, REFERENCE);
  assert.equal(baseline.commit, REFERENCE);
  assert.equal(current.version, '0.28.0');
  assert.equal(baseline.fixtureHash, createHash('sha256').update(read('scores.json')).digest('hex'));
  assert.equal(current.sha256, 'b22938506988907bd897eaefdd121409ae73db5bacb189d428e3c14118ce34c4');
  for (const key of ['native', 'slow']) {
    const p = current.profiles[key];
    assert.equal(p.samples.length, baseline.runs);
    assert.deepEqual(p.median, medians(p.samples));
  }
  assert.ok(!('cold' in current.profiles.slow.median), 'no fake slow-worker measurement');
  assert.deepEqual(medians([{ ms: 100 }, { ms: 5 }, { ms: 9 }, { ms: 1 }]), { ms: 7 });
  assert.throws(() => medians([{ ms: NaN }]), /Invalid/);
});

test('the comparison shows new capabilities, changed signals and slow trials even with a fast median', () => {
  const run = structuredClone(baseline);
  const cur = run.results.current;
  run.results.reference = structuredClone(cur);
  cur.gzip = 210000;
  cur.inventory.effects.push('test_chime');
  cur.audio.piano.fingerprint = 'different';
  cur.profiles.slow.samples[1].chipRate = 0.8;
  const md = report(run);
  assert.match(md, /Gzip bytes \| 112621 \| 210000/);
  assert.match(md, /Added effects .*test_chime/);
  assert.match(md, /changed for piano/);
  assert.match(md, /chip in 1\/5 trials/);
  assert.match(md, /Cached music start/);
  const local = report({ ...run, commit: null });
  assert.ok(local.includes(cur.sha256));
  assert.doesNotMatch(local, /compare\/v0\.28\.0/);
});

test('the offline device page can carry both scripts and scores with HTML-like text intact', () => {
  const builds = { current: '/* </script> */', reference: '/* <!-- */' };
  const html = devicePage({ builds, scores: { abc: 'T:<Song>' } });
  const data = JSON.parse(html.match(/id="inputs">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data.builds, builds);
  assert.equal(data.scores.abc, 'T:<Song>');
  assert.doesNotMatch(html, /<script[^>]+src=|\/\*RUNNER\*\/|\/\*INPUTS\*\//);
});
