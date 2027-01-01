// The trust root is the reviewed list in this checkout. Neither a plan nor a
// game gets to supply a replacement catalogue, engine or expected hash.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LICENCES, readLibrary, sha256 } from '../tools/library.mjs';
import { editions } from '../tools/score-export.mjs';
import { generate, inlineJSON, listFiles, selection, trustedList } from '../tools/game-list.mjs';
import { binding, engineBlock, heading, inline, scoreBlock, separator } from '../tools/music-pack.mjs';
import { check, checkHTML, checkPack, checkPlan, namesAsked } from '../tools/check-music.mjs';
import { routeBudget } from '../tools/music-playback.mjs';
import { cuesOf, layersOf } from '../engine/index.mjs';
import { replaced } from '../catalogue/choices.mjs';
import { LOOPS } from '../library/loops.mjs';

const list = trustedList();
const command = fileURLToPath(new URL('../tools/arrange.mjs', import.meta.url));
const music = binding(list);
const single = `${music}\n\n${heading}\n${separator}\n| Farewell | auld-lang-syne | #end | A reflective parting. |`;
const drive = `${music}\n\n${heading}\n${separator}
| Garage | pit-lane | #bay groove=0.2 prepare=night-run | Car setup. |
| Signal | off | #line fade=0 | Hear the start. |
| Race | night-run | key:Space ready push=0 | Room for revs. |
| Finish | night-run | wait:2 push=0.8 fade=0.65 | Lift on the last lap. |`;
const chase = `${music}\n\n${heading}\n${separator}
| Menu | canon | #menu intensity=0 prepare=open-road | Calm. |
| Chase | open-road | #run ready intensity=0.4 | Room for warnings. |
| Closer | open-road | #closer intensity=1 | The whole orchestra. |
| Away | off | #away finish | The piece ends itself. |`;
const gap = music + '\n\nMUSIC GAP: Spoken clues occupy the entire game.';
const temp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mga-plan-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('every approved export has current provenance, controls, bytes and digest, including a second independent pack build', async (t) => {
  const cwd = temp(t);
  const run = (...args) => execFileSync(process.execPath, [command, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' });
  const pack = join(cwd, run('--pack').trim());
  checkPack(pack);
  const contents = (file) => readFileSync(join(pack, file), 'utf8');
  const expected = await generate((row, song) => {
    const { id, credit } = row;
    assert.ok(LICENCES.includes(credit.source.licence));
    assert.equal(credit.loop ?? credit.arrangement ?? credit.id, id);
    assert.equal(row.sha256, sha256(JSON.stringify(song)));
    assert.equal(row.bytes, Buffer.byteLength(JSON.stringify(song)));
    assert.deepEqual(row.layers, Object.keys(layersOf(song)));
    assert.equal(row.intensity, song.tiers ? 'tiers' : song.intensity?.length ? 'layers' : null);
    assert.equal(row.ending, !!song.stingers?.end);
    assert.deepEqual(Object.keys(cuesOf(song)), song.tiers ? song.tiers.map((x) => x.cue) : ['main']);
    assert.equal(row.entry, 'start');
    assert.equal(contents(`scores/${id}.html.txt`), scoreBlock(row, song));
  });
  assert.deepEqual(list, expected);
  // every piece, edition and loop is on the list, but for the ones a better one replaced
  const source = [...readLibrary().pieces, ...editions, ...LOOPS].map((p) => p.id);
  assert.deepEqual(source.filter((id) => !list.tracks.some((t) => t.id === id)).sort(), Object.keys(replaced).sort());
  assert.ok(list.tracks.every((t) => source.includes(t.id)));
  const looping = list.tracks.filter((t) => t.mode === 'loop').map((t) => t.id);
  assert.deepEqual(looping, ['night-run', 'pit-lane', ...LOOPS.map((l) => l.id)]);
  for (const [scene, { shortlist }] of Object.entries(list.scenes)) assert.ok(shortlist.filter((id) => looping.includes(id)).length >= 8, `${scene}: loops to choose from`);
  for (const [file, bytes] of Object.entries(listFiles(list))) {
    assert.equal(bytes, readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
    assert.equal(contents(file), bytes);
    if (!file.endsWith('WORKS.md')) assert.equal(run('--list', ...(file.endsWith('json') ? ['--json'] : [])), bytes);
  }
  const handoff = contents('HANDOFF.md').slice(contents('HANDOFF.md').indexOf('## Music'));
  assert.deepEqual(checkPlan(handoff).ids, ['pit-lane', 'open-road']);
  const fragment = join(cwd, run('--inline', 'pit-lane', 'night-run').trim());
  const html = readFileSync(fragment, 'utf8');
  const files = ['engine.html.txt', 'scores/pit-lane.html.txt', 'scores/night-run.html.txt', 'player.html.txt'];
  assert.ok(html.startsWith(files.map(contents).join('')));
  checkHTML(html, checkPlan(drive));
  assert.equal(html, await inline(['pit-lane', 'night-run']));
  for (const args of [['--inline', 'night-run', '--concert'], ['--pack', '--concert'], ['--inline'], ['--json'],
    ['--inline', 'unapproved'], ['--inline', 'night-run', 'night-run'], ['--inline', '--seek', '2']]) {
    assert.throws(() => run(...args));
  }
  assert.equal(readFileSync(fragment, 'utf8'), html, 'a bad command must not replace the last valid export');
  const game = join(cwd, 'game.html'), translated = join(cwd, 'translated.html');
  const runCheck = (plan, ...flags) => {
    const file = join(cwd, 'PLAN.md');
    writeFileSync(file, plan);
    return execFileSync(process.execPath, [join(command, '..', 'check-music.mjs'), file, '--pack', pack, ...flags], { cwd, encoding: 'utf8', stdio: 'pipe' });
  };
  writeFileSync(game, '<title>Race</title>' + html);
  writeFileSync(translated, '<title>Course</title>' + html);
  const flags = ['--game', game, '--translated', translated];
  assert.equal(JSON.parse(runCheck(drive, ...flags)).status, 'static only');
  assert.throws(() => runCheck(gap), (err) => err.status === 2 && /MUSIC GAP/.test(err.stdout));
  writeFileSync(translated, html.replace('| . B2 E3 G3', '| . B2 F3 G3'));
  assert.throws(() => runCheck(drive, ...flags), (err) => err.status === 1 && /translated.*Changed score/.test(err.stderr));
  writeFileSync(join(pack, 'scores/night-run.html.txt'), 'bad');
  await assert.rejects(check({ source: gap, pack }), /Malformed JSON/, 'missing data beats a claimed gap');
  assert.throws(() => checkPack(join(cwd, 'missing')), /Stage the complete/);
});

test('the four-column plan gates dispatch and routes uncertainty to review', () => {
  assert.deepEqual(checkPlan(drive).rows[2].layers, { push: 0 });
  assert.deepEqual(checkPlan(chase).rows.map((r) => [r.id, r.intensity, r.finish]), [['canon', 0, undefined], ['open-road', 0.4, undefined], ['open-road', 1, undefined], [null, undefined, true]]);
  assert.deepEqual(checkPlan(single).review, []);
  assert.deepEqual(checkPlan(`Create a score counter and write the high score. Make a music toggle. Play the original score unchanged.\n${single}`).review, []);
  assert.match(checkPlan(gap).review[0], /MUSIC GAP/);
  assert.equal(checkPlan(`Compose a new theme.\n${drive}`).review.length, 1);
  assert.deepEqual(checkPlan(`Never write new themes.\n${drive}\n## Sound\nGenerate engine noise, voices and button effects.`).review, []);
  // a game's own business, and orders that would have a builder make or change music
  const prose = (s) => checkPlan(`${s}\n${drive}`).review.length;
  for (const s of ['Make sure the music stops when the game is paused.', 'Make sure effects are heard over the music.', 'Create a neon theme for the menus.', 'Generate a variation of each track layout so no two laps are alike.', 'Write the code in one HTML file with a dark theme.', 'Arrange the tiles in a 4x4 grid. The theme is pirates.', 'Create a settings screen with music and effects sliders.', 'Make a mute button for the music.', 'Generate engine sounds in code that leave room for the music.', 'Make the car feel heavy; the music stays calm.', 'Write a short story about a song thief.', 'Make the music quieter when the shop opens.', 'Fine-tune the steering.']) assert.equal(prose(s), 0, s);
  for (const s of ['Compose a boss theme in C minor.', 'Add a short melody when the player wins.', 'Play your own fanfare at the finish.', 'Use the Web Audio API for a chiptune background.', 'Put a victory jingle on the podium.', 'Speed up night-run by 20% on the last lap.', 'Generate looping background music.', 'Write a catchy chiptune.']) assert.equal(prose(s), 1, s);
  for (const source of [
    'No music', gap.replace(/GAP:.*/, 'GAP: missing pack'), gap.replace(/GAP:.*/, 'GAP:'), single + '\n' + single, single.replace(list.revision, 'main'),
    single.replace('pack/', '../other/'), single.replace('auld-lang-syne', 'off'), single.replace('auld-lang-syne', 'my-song'),
    single.replace('#end', '#end loop=true'), single.replace('#end', '#end intro=false'), single.replace('#end', 'wait:1'),
    single.replace('A reflective parting.', ''), single.replace('A reflective parting.', 'Compose an original arrangement.'),
    drive.replace('prepare=night-run', ''), drive.replace('push=0 ', 'push=5 '), drive.replace('groove=', 'drums='),
    chase.replace('intensity=1', 'intensity=2'), chase.replace('#closer intensity=1', '#closer finish'), drive.replace('push=0 ', 'intensity=0.5 '), single.replace('#end', '#end intensity=1'),
    drive.replace('push=0 ', 'base=0 '), drive.replace('push=0 ', 'push=0 push=1 '), drive + '\nCompose a custom tune.',
  ]) assert.throws(() => checkPlan(source), undefined, source.slice(-105));
});

test('parse inert HTML as data. Match one engine and exactly the planned scores in meaningful order', async () => {
  const plan = checkPlan(single);
  const html = await inline(plan.ids);
  const block = html.match(/<script type="application\/json".*?<\/script>/s)[0];
  const data = block.slice(block.indexOf('>') + 1, -9);
  const song = JSON.parse(data);
  const changed = (fn) => {
    const copy = structuredClone(song);
    fn(copy);
    return html.replace(data, () => inlineJSON(copy));
  };
  checkHTML(`<title>Adiós</title>${html}`, plan);
  checkHTML(html.replace(data, () => '\n' + JSON.stringify(song, null, 1).replace('Auld', '\\u0041uld') + '\n'), plan);
  assert.equal(inlineJSON({ text: '</script><script>alert(1)' }).indexOf('<'), -1);
  for (const bad of [
    changed((s) => { s.sections.m1.parts.pno = '| D4 |'; }),
    changed((s) => { s.credit.composer = 'Someone else'; }),
    changed((s) => { s.parts = Object.fromEntries(Object.entries(s.parts).reverse()); }),
    html + block, html + engineBlock(list), html.replace(list.revision, 'main'), html.replace('/*!', '/*?'),
    html + '<audio src="other.mp3"></audio>', html.replace('MIT License', 'No notice'),
    html.replace(block, () => '<!--' + block + '-->'), html.replace(block, () => '<template>' + block + '</template>'),
    html.replace('data-mode="once"', 'data-mode="loop"'), html.replace('application/json', 'text/javascript'),
    html + '<div id="mga-score-auld-lang-syne"></div>', html + '<script src="my-game-audio.js"></script>',
    html + `<script type="application/json">${data}</script>`, await inline([...plan.ids, 'night-run']),
  ]) assert.throws(() => checkHTML(bad, plan));
  // a sound or a speaker by a name nobody has; a game's own sounds are its own
  const script = (js) => `${html}<script>const p = MyGameAudio.createPlayer(), gameAudio = p;\n${js}</script>`;
  for (const js of ["gameAudio.sfx('coin'); gameAudio.say('Go!', 'announcer')", "p.define('clonk', {}); p.sfx('clonk')", 'p.sfx(name); p.say(text, who)']) checkHTML(script(js), plan);
  assert.throws(() => checkHTML(script("p.sfx('jumpp')"), plan), /No sound "jumpp"\. Near it: .*jump/);
  assert.throws(() => checkHTML(script("p.say('Ready!', 'anouncer').catch(console.error)"), plan), /No character "anouncer"\. They are .*announcer/);
  assert.throws(() => selection(list, '../songs/chiptune'), /Unknown score/);
});

test('the sounds and speakers a game asks its player for, and not those of its own helpers', () => {
  const asked = (js) => { const { sounds, speakers } = namesAsked(js); return [...sounds, ...speakers].join(' '); };
  const made = 'const gameAudio = MyGameAudio.createPlayer({});\n';
  assert.equal(asked(`${made}gameAudio.sfx('coin'); gameAudio?.sfx('jump', { at: 'beat' }); gameAudio.say('Halt!', "guard");`), 'coin jump guard');
  assert.equal(asked(`${made}function say(text, who) { gameAudio.say(text, CAST[who]); } say('Halt!', 'goblin 1'); const sfx = (n) => gameAudio.sfx(MINE[n]); sfx('jumpBig'); hud.sfx('blip');`), '');
  assert.equal(asked(`${made}const { sfx, say } = gameAudio; sfx('coin'); say(line, 'guard');`), 'coin guard', 'taken out of the player');
  assert.equal(asked("this.audio = await MyGameAudio.createPlayer(); this.audio.sfx('coin'); const a = this.audio; a.sfx('jump');"), 'coin jump');
  assert.equal(asked(`${made}// gameAudio.sfx('old')\n/* gameAudio.say('x', 'gone') */ const home = 'https://a.b/c'; gameAudio.sfx('coin');`), 'coin');
  assert.equal(asked(`${made}gameAudio.define('boing', {}); gameAudio.sfx('boing'); gameAudio.sfx(\`step_\${ground}\`);`), '');
  assert.equal(asked(`${made}for (const [name, s] of Object.entries(MINE)) gameAudio.define(name, s); gameAudio.sfx('boing');`), '', 'names made up as it goes');
});

test('the playback check has time for every wait a plan may ask for', () => {
  const row = (action, ready) => ({ action, ready });
  assert.equal(routeBudget([row('#start')]), 180000);
  assert.ok(routeBudget([row('#start'), ...Array(6).fill(row('wait:60'))]) > 6 * 60000 + 7 * 45000);
  assert.ok(routeBudget([row('#go', true)], 200000) > 2 * 200000, 'to be ready, then to be verified');
  assert.ok(routeBudget([{ action: '#end', finish: true }], 200000) > 2 * 200000, 'for an ending to come round and play out');
});
