// Export a library score or an arrangement as plain song data for a game.
// All imports and arranging happen here. The game only needs the exported score.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { editions, prepareScore } from './score-export.mjs';
import { chooser, trustedList } from './game-list.mjs';
import { inline, writePack } from './music-pack.mjs';
export { editions, prepareScore };

const help = `Choose finished game music by ID. Keep each score and credit unchanged.
  node tools/arrange.mjs --list [--json]           browse the pinned catalogue
  node tools/arrange.mjs --inline ID ...           paste out/arrangements/music.html
  node tools/arrange.mjs --pack                    stage the portable pack/ folder
  node tools/arrange.mjs ID ...                    export ID.mjs and ID.json
Music studio only, for an audition:
  --concert ID ...                                 the concert piano, nothing else changed
  --pianist ID ...                                 a piano score with its written voices apart, a pianist's touch and
                                                   timing, and the grand piano (MusicXML sources)`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(['help', 'list', 'json', 'inline', 'pack', 'concert', 'pianist'].map((k) => [k, { type: 'boolean' }])),
  });
  if (values.help || (!Object.keys(values).length && !positionals.length)) {
    console.log(help);
    return;
  }
  if ([values.inline, values.pack, values.list, values.concert, values.pianist].filter(Boolean).length > 1 ||
      (values.json && !values.list) || ((values.list || values.pack) && positionals.length) ||
      ((values.concert || values.pianist) && !positionals.length)) throw Error(help);
  if (values.list) {
    const list = trustedList();
    process.stdout.write(values.json ? JSON.stringify(list, null, 2) + '\n' : chooser(list));
    return;
  }
  if (values.pack) {
    console.log(await writePack());
    return;
  }
  const out = join('out', 'arrangements');
  if (values.inline) {
    const fragment = await inline(positionals);
    mkdirSync(out, { recursive: true });
    const path = join(out, 'music.html');
    writeFileSync(path, fragment);
    console.log(path);
    return;
  }
  for (const id of positionals) {
    const { song, loop } = await prepareScore(id, values);
    const name = id + (values.concert ? '-concert' : values.pianist ? '-pianist' : '');
    mkdirSync(out, { recursive: true });
    const data = JSON.stringify(song, null, 2).replaceAll('<', '\\u003c');
    writeFileSync(join(out, name + '.json'), data + '\n');
    writeFileSync(join(out, name + '.mjs'), `export default ${data};\n`);
    console.log(`${name} · ${song.title} · ${loop ? 'loop' : 'play once'}\n  node tools/ears.mjs ${join(out, name + '.mjs')}${loop ? '' : ' --once'}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((err) => { console.error(err.message); process.exitCode = 1; });
}
