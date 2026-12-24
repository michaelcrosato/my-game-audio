// Merging a new version publishes it (.github/workflows/tag.yml), so what it needs is checked before that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { notes, packLink } from '../tools/release.mjs';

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
