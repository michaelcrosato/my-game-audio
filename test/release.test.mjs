// Merging a new version publishes it (.github/workflows/tag.yml), so what it needs is checked before that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzip } from '../engine/musicxml.mjs';
import { trustedList } from '../tools/game-list.mjs';
import { packPath } from '../tools/music-pack.mjs';
import { notes, packLink, packName } from '../tools/release.mjs';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
const { version } = JSON.parse(read('package.json'));

test('release notes: one version of the changelog, a paragraph to a line, with links that work on a release page', () => {
  const changelog = `# Changelog

## Unreleased

- Not yet.

## 1.2.0 (2026-01-02)

What it is
about.

### Fixed

- **One.** It goes on
  for [two
  lines](docs/A.md#b).
  - Under it.
- Two, with [a page](https://example.com/).

## 1.2.0-beta

- Before.
`;
  assert.equal(notes({ changelog, version: '1.2.0', scores: 3 }), `The **pack** has the browser engine and 3 finished scores with their credits, and plays offline. Choose from the [music by scene](https://github.com/michaelcrosato/my-game-audio/blob/v1.2.0/catalogue/README.md), then follow the [guide for games](https://github.com/michaelcrosato/my-game-audio/blob/v1.2.0/docs/GAMES.md).

What it is about.

### Fixed

- **One.** It goes on for [two lines](https://github.com/michaelcrosato/my-game-audio/blob/v1.2.0/docs/A.md#b).
  - Under it.
- Two, with [a page](https://example.com/).

[All changes](https://github.com/michaelcrosato/my-game-audio/blob/v1.2.0/CHANGELOG.md)
`);
  assert.throws(() => notes({ changelog, version: '1.3.0', scores: 3 }), /no part for 1\.3\.0/);
});

test('this version can be published: the changelog has its part, and the guides link to its pack', () => {
  assert.match(notes({ changelog: read('CHANGELOG.md'), version, scores: 1 }), /\n- /, `the changelog's part for ${version} is empty`);
  for (const file of ['README.md', 'llms.txt', 'docs/GAMES.md']) assert.ok(read(file).includes(packLink(version)), `${file} does not link to the ${version} pack`);
});

test('what is published: the whole pack in one archive, with its checksum and notes', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url)), out = mkdtempSync(join(tmpdir(), 'mga-release-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  execFileSync(process.execPath, ['tools/release.mjs', root, out], { cwd: root });
  const archive = readFileSync(join(out, packName(version))), files = await unzip(archive), list = trustedList();
  assert.equal(readFileSync(join(out, `${packName(version)}.sha256`), 'utf8'), `${createHash('sha256').update(archive).digest('hex')}  ${packName(version)}\n`);
  assert.match(readFileSync(join(out, 'notes.md'), 'utf8'), new RegExp(`${list.tracks.length} finished scores`));
  for (const { id } of list.tracks) assert.ok(files[`pack/scores/${id}.html.txt`], `${id} is not in the archive`);
  for (const [name, bytes] of Object.entries(files)) assert.ok(readFileSync(join(root, packPath(list), '..', name)).equals(bytes), `${name} differs in the archive`);
});

test('only main is tagged and published, also when the job is started by hand', () => {
  const job = /^jobs:\n([\s\S]*)$/m.exec(read('.github/workflows/tag.yml'))[1];
  assert.match(job, /^  tag:\n(?:    #.*\n)*    if: github\.ref == 'refs\/heads\/main'\n/m);
  assert.equal(job.match(/^  \w+:$/gm).length, 1, 'the one job has the condition');
});
