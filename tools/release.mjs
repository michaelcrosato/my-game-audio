// What GitHub publishes for a version: the offline music pack in one archive, its checksum and the notes.
//   node tools/release.mjs             for this checkout, in out/release/: a look before a new version is merged
//   node tools/release.mjs TREE OUT    for another checkout. .github/workflows/tag.yml runs it on the version's tag
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = 'https://github.com/michaelcrosato/my-game-audio';
const root = fileURLToPath(new URL('../', import.meta.url));

export const packName = (version) => `my-game-audio-${version}-pack.zip`;
export const packLink = (version) => `${repo}/releases/download/v${version}/${packName(version)}`;

/**
 * The notes of a release: what its pack holds, then its part of the changelog. A release page keeps every line break
 * and has no files beside it, so each paragraph goes on one line and links to files get their full address.
 */
export function notes({ changelog, version, scores }) {
  const part = changelog.replaceAll('\r\n', '\n').split(/^## /m).find((s) => s.split(/\s/, 1)[0] === version);
  if (!part) throw Error(`CHANGELOG.md has no part for ${version}`);
  const lines = [];
  for (const line of part.split('\n').slice(1)) {
    const last = lines.at(-1);
    if (line.trim() && last?.trim() && !last.startsWith('#') && !/^\s*([-*] |#)/.test(line)) lines[lines.length - 1] += ` ${line.trim()}`;
    else lines.push(line);
  }
  return `The **pack** has the browser engine and ${scores} finished scores with their credits, and plays offline. Choose from the [music by scene](catalogue/README.md), then follow the [guide for games](docs/GAMES.md).

${lines.join('\n').trim()}

[All changes](CHANGELOG.md)
`.replace(/\]\((?!https?:)/g, `](${repo}/blob/v${version}/`);
}

function main(tree = root, out = join(root, 'out', 'release')) {
  const read = (file) => readFileSync(join(tree, file), 'utf8');
  const { version } = JSON.parse(read('package.json'));
  // the checkout's own tools build the pack: they hold every score to its digest
  const pack = resolve(tree, execFileSync(process.execPath, ['tools/arrange.mjs', '--pack'], { cwd: tree, encoding: 'utf8' }).trim());
  const zip = resolve(out, packName(version));
  mkdirSync(out, { recursive: true });
  rmSync(zip, { force: true }); // zip would add to one that is there
  execFileSync('zip', ['-qrXD9', zip, 'pack'], { cwd: dirname(pack) });
  writeFileSync(`${zip}.sha256`, `${createHash('sha256').update(readFileSync(zip)).digest('hex')}  ${packName(version)}\n`);
  writeFileSync(join(out, 'notes.md'), notes({ changelog: read('CHANGELOG.md'), version, scores: JSON.parse(read('catalogue/index.json')).tracks.length }));
  console.log(`${zip}\n${zip}.sha256\n${join(resolve(out), 'notes.md')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(...process.argv.slice(2));
