// What GitHub publishes for a version: the offline music pack in one archive, its checksum and the notes.
//   node tools/release.mjs             for this checkout, in out/release/: a look before a new version is merged
//   node tools/release.mjs TREE OUT    for another checkout. .github/workflows/tag.yml runs it on the version's tag
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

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

/** A ZIP archive of `files`, each [name, bytes]. It has no dates of its own, so the same files give the same archive. */
function zip(files) {
  const le = (...fields) => Buffer.concat(fields.map(([size, value]) => {
    const b = Buffer.alloc(size);
    b.writeUIntLE(value, 0, size);
    return b;
  }));
  const body = [], index = [];
  let at = 0;
  for (const [name, bytes] of files) {
    const path = Buffer.from(name), data = deflateRawSync(bytes, { level: 9 });
    // what both headers share: version 2.0, UTF-8 names, deflated, 1 January 1980, checksum, sizes, lengths
    const entry = le([2, 20], [2, 0x800], [2, 8], [2, 0], [2, 0x21], [4, crc32(bytes)], [4, data.length], [4, bytes.length], [2, path.length], [2, 0]);
    body.push(le([4, 0x04034b50]), entry, path, data);
    index.push(le([4, 0x02014b50], [2, 20]), entry, le([2, 0], [2, 0], [2, 0], [4, 0], [4, at]), path);
    at += 4 + entry.length + path.length + data.length;
  }
  const directory = Buffer.concat(index);
  return Buffer.concat([...body, directory, le([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, directory.length], [4, at], [2, 0])]);
}

function main(tree = root, out = join(root, 'out', 'release')) {
  const read = (file) => readFileSync(join(tree, file), 'utf8');
  const { version } = JSON.parse(read('package.json'));
  // the checkout's own tools build the pack: they hold every score to its digest
  const pack = resolve(tree, execFileSync(process.execPath, ['tools/arrange.mjs', '--pack'], { cwd: tree, encoding: 'utf8' }).trim());
  const files = readdirSync(pack, { recursive: true }).filter((f) => statSync(join(pack, f)).isFile()).map((f) => f.replaceAll('\\', '/')).sort();
  const archive = zip(files.map((f) => [`pack/${f}`, readFileSync(join(pack, f))]));
  mkdirSync(out, { recursive: true });
  for (const [name, content] of [
    [packName(version), archive],
    [`${packName(version)}.sha256`, `${createHash('sha256').update(archive).digest('hex')}  ${packName(version)}\n`],
    ['notes.md', notes({ changelog: read('CHANGELOG.md'), version, scores: JSON.parse(read('catalogue/index.json')).tracks.length })],
  ]) {
    writeFileSync(join(out, name), content);
    console.log(resolve(out, name));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main(...process.argv.slice(2));
