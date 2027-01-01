// The host stages pack/ next to PLAN.md. Only the selected fragments ship.
// No browser dependency, fetch or build tool required on the receiving side.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { engineText, inlineJSON, listFiles, scoreHash, selection, trustedList } from './game-list.mjs';
import { prepareScore } from './score-export.mjs';
import { VERSION } from '../engine/version.mjs';

export const rule = 'Choose only finished music from this pinned My Game Audio list. Play at least one fitting ID. Other scenes may be off. Keep each score and credit intact. Never compose, transcribe, rearrange, edit, retime, re-orchestrate or add music, including stingers or melodies via effects. Use only listed starts, modes, layers, intensity and finish. Switch, fade or stop freely. Generate effects and character voices in code. Start music at 10%, respect host levels and mute, and verify after a gesture. If nothing fits, report MUSIC GAP with a reason and leave music off for review. A missing asset or failed render is an integration error.';

export const heading = '| Scene | ID or off | Trigger and authored controls | Why |';
export const separator = '| --- | --- | --- | --- |';
export const binding = (list) => `## Music

Music revision: ${list.revision}
Music list: pack/catalogue/README.md
Music export: In pack/ join engine.html.txt once, scores/ID.html.txt per chosen ID and player.html.txt in order inside the HTML. Follow pack/README.md.

${rule}`;

const template = (list) => `# Planner handoff

Copy from the Music heading through the table divider verbatim. Supply your own rows.
Keep exactly four cells per row. Use plain IDs and one short reason per scene.
For all-off review replace the table with a line starting with "MUSIC GAP: " and a reason.
Other design text goes under a separate level-two heading. Do not put this explanation into the plan.

${binding(list)}

${heading}
${separator}
| Garage | pit-lane | #garage groove=0.35 prepare=open-road | Relaxed keys leave room for setup sounds. |
| Grid | off | #grid fade=0.3 | Hear the starting signal. |
| Race | open-road | #drive ready intensity=0.3 | A calm pulse under the car if ready, otherwise engine only. |
| Last lap | open-road | #surge intensity=1 | The whole orchestra, without restarting. |
| Finish | off | #finish finish | The piece ends itself as the car crosses the line. |

## Row syntax

Use an actual clickable #element-id, key:Space (a keyboard code) or wait:2 (seconds after the previous action) in play order. Start with a gesture.
Optional tokens are fade=seconds, intensity=0.3 (loops marked I +4 in the list; 0.2..1 where the game moves it), a listed layer=0..1, prepare=ID for a future loop, or ready to skip that loop if late.
On a row that turns the music off, finish plays the piece's own ending (loops marked E 12 s, others fade).
Only use ready after an earlier prepare. Repeating a playing ID means keep playing and change its intensity or layer. A missed start stays off.
Mode follows the ID. A complete work streams once. Use off to fade or stop. List every chosen ID where it plays.
Silence for a scene needs a reason too. No placeholders. Test each scene with music off.
`;

const guide = `# Offline game music

Choose from [the list](catalogue/README.md). Planners use [HANDOFF.md](HANDOFF.md).
A builder needs only the approved plan and this folder. Keep this folder out of the shipped game.

1. Paste engine.html.txt once near the end of body. Keep the licence and revision.
2. Append scores/ID.html.txt for each distinct planned ID. Copy verbatim as UTF-8.
3. Append player.html.txt once. It defines gameAudio and gameScores for the following classic scripts.
4. Wire real game actions. No downloads, note editing, fetches, modules, second player or audio files.

Example for a menu and race, after inserting the selected blocks. Use the actual plan IDs.
On input, call unlock immediately, let the game advance, and handle render errors separately.
Keep effects running when music is off. Never resume a missed start in the middle of a scene.

\`\`\`js
const p = gameAudio, garage = gameScores['pit-lane'], race = gameScores['open-road'];
function enterGarage() {                          // from a tap or key
  p.unlock().catch(console.error);
  p.music(garage, {layers:{groove:0.35}}).catch(console.error);
  p.prepare(race).catch(console.error);           // never await in the game loop
}
function startRace() {
  if (p.ready(race)) p.music(race, {intensity:0.3, fade:0.2}).catch(console.error);
  else p.stop({fade:0.2});                       // car only
}
function lastLap() {
  if (p.cur?.song === race) p.intensity(1);
}
function finish() { p.finish({at:'bar'}).catch(console.error); }
document.addEventListener('visibilitychange', () => p.pause(document.hidden));
\`\`\`

**Loops** go round for ever. One marked I +4 in the list follows \`intensity\` from 0 (calm) to 1 (the whole orchestra, 4 LU louder).
One marked E 12 s has the piece's own ending, which \`finish()\` plays from the next phrase (or bar). The others fade out.
**Complete pieces** stream once: \`gameAudio.music(gameScores['satie-gymnopedie-1'], {loop:false}).catch(console.error)\`
with the chosen ID on a gesture after \`gameAudio.unlock()\`. Do not call prepare on them.
Use \`music()\` for a different score. Keep the base layer fixed. Set the intensity or layers on entry, since a player's
previous settings persist. On a cold start a change can take effect only when the individual stems become available.

Music starts at 0.1. Use \`gameAudio.volume('music', level)\` for the host setting and \`gameAudio.mute('music', on)\`
for the music toggle. \`gameAudio.mute('master', on)\` covers the whole game. Test off, back on and leaving a scene during loading.
Use \`gameAudio.sfx('coin')\` for feedback, \`gameAudio.say('Well done!', 'villager')\` for dialogue in gibberish and
\`gameAudio.say('Final lap!', 'announcer')\` for a short call in real words, or route your code effects to
\`gameAudio.bus('sfx')\`. Never build a tune with effects. Use \`gameAudio.dispose()\` on final teardown.
Keep repeated clicks quiet, for instance \`gameAudio.sfx('button', { volume: 0.2 })\`. Musical jingles require review.
\`gameAudio.pause()\` stops music, effects, voices and their clock, and \`pause(false)\` goes on from there. \`duck(true)\` holds
only the music down. Leave the engine and score blocks unchanged.
Open the finished HTML directly while offline. Compare a full scene with effects and with music off. Preserve every block during translation.
`;

export const licence = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
export const engineBlock = (list) => `<!--\n${licence}-->\n<script id="mga-engine" data-mga-revision="${list.revision}">${engineText()}</script>\n`;
export const playerBlock = `<script>
const gameAudio = MyGameAudio.createPlayer();
const gameScores = Object.fromEntries(Array.from(document.querySelectorAll('script[id^="mga-score-"]'),
  node => [node.id.slice(10), JSON.parse(node.textContent)]));
</script>
`;
export function scoreBlock(track, song, engine = trustedList().engine.version) {
  if (scoreHash(song) !== track.sha256) {
    throw Error(`Stale export for ${track.id}. ${engine === VERSION ? 'Its score, or how it is made, has changed since the list was: run npm run catalogue' : `This checkout is between versions: its list was made with engine ${engine}, and its engine is ${VERSION}. Use a release (git checkout v${engine}, or its offline pack)`}.`);
  }
  return `<script type="application/json" id="mga-score-${track.id}" data-mode="${track.mode}">${inlineJSON(song)}</script>\n`;
}

export function commonFiles(list) {
  return { ...listFiles(list), 'README.md': guide, 'HANDOFF.md': template(list),
    LICENSE: licence,
    'engine.html.txt': engineBlock(list), 'player.html.txt': playerBlock };
}

export async function inline(ids, list = trustedList()) {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('Choose at least one ID, each exactly once.');
  const tracks = ids.map((id) => selection(list, id));
  const blocks = [engineBlock(list)];
  for (const t of tracks) blocks.push(scoreBlock(t, (await prepareScore(t.id)).song));
  const first = tracks[0];
  // A comment so pasting cannot start a song before the game receives a gesture.
  blocks.push(playerBlock, `<!-- Inside a user gesture, in your next classic script:
gameAudio.unlock().catch(console.error);
gameAudio.music(gameScores['${first.id}'], {loop:${first.mode === 'loop'}}).catch(console.error);
${tracks.map((t) => t.id + ' · ' + t.mode + ' · ' + t.preparation).join('\n')}
Use gameAudio.stop() on exit, gameAudio.mute('music', true) for music off and gameAudio.dispose() at teardown.
-->\n`);
  return blocks.join('');
}

export const packPath = (list) => join('out', 'game-music', list.revision, 'pack');
export async function writePack(list = trustedList()) {
  const target = packPath(list);
  mkdirSync(dirname(target), { recursive: true });
  const stage = mkdtempSync(join(dirname(target), '.stage-'));
  try {
    for (const [name, content] of Object.entries(commonFiles(list))) {
      mkdirSync(dirname(join(stage, name)), { recursive: true });
      writeFileSync(join(stage, name), content);
    }
    mkdirSync(join(stage, 'scores'));
    for (const [i, track] of list.tracks.entries()) {
      if (i && i % 50 === 0) console.error(`${i} of ${list.tracks.length} scores ...`);
      const { song } = await prepareScore(track.id);
      writeFileSync(join(stage, 'scores', track.id + '.html.txt'), scoreBlock(track, song));
    }
    // Refresh generated files only. Never recursively remove an existing output.
    if (existsSync(target)) {
      for (const file of [...Object.keys(commonFiles(list)), ...list.tracks.map((t) => `scores/${t.id}.html.txt`)]) {
        mkdirSync(dirname(join(target, file)), { recursive: true });
        renameSync(join(stage, file), join(target, file));
      }
    } else renameSync(stage, target);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return target;
}

// The same paragraph travels in the brief and in the builder's only input.
export const audioPrompt = (list) => `${rule} Revision ${list.revision}. Read pack/catalogue/README.md. Use pack/HANDOFF.md for the required four-column Music section, including the rule, revision, list and export instructions. Copy only planned blocks following pack/README.md. A one-shot builder must write and check that section before building too. Preserve it and all music blocks through repair and translation.`;
