# Choosing music for a game

Start with the [100 public-domain scores](../library/README.md). A game can take one piece,
change its performance, or build a new cue from a phrase. Keep the source with the score.
The [studio](../README.md) plays these four arrangements alongside the original pieces.

## Choose for the scene

| Scene to try | Score ID | What to listen for |
| --- | --- | --- |
| Garage, car selection, setup | `pit-lane` | Bach’s Prelude in C. A 52-second loop at 83 BPM. Lower the `groove` layer for a quieter menu. |
| Fast arcade racing | `night-run` | The rising figures from Beethoven’s Moonlight, III, in a 23-second loop at 166 BPM. Start with the base and fade in `push` for a short burst. |
| Driving by engine sound, spoken instructions | Music off | Check whether changes in revs, loss of grip and spoken calls are easier to hear. |
| Reflective scene or credits | `moonlight-phrased` | Beethoven’s complete first movement, with restrained timing changes and the triplets behind the melody. |
| Storm or dramatic pursuit | `summer-bows` | Vivaldi’s Summer, III. The fast string notes have more separation. Play it once. |

These are audition choices. For each scene, name the action and the sounds the player relies on.
Compare a candidate at game volume with the same passage of gameplay with music off. For loops,
listen across both joins and through at least two repeats. Try a small speaker too. Listen for
anything that masks a warning, implies the wrong mood, or gets irritating on repeat. Keep the
quieter layer, another passage or silence if that works better. Leave a music volume control.

## Take one score

From this checkout with Node 22 or later, find a piece and export it. This uses the scores already
here and needs no download, model, or API key.

```sh
node tools/arrange.mjs --list
node tools/arrange.mjs pit-lane night-run
node tools/arrange.mjs moonlight-phrased summer-bows
node tools/arrange.mjs --concert debussy-clair-de-lune
node tools/ears.mjs out/arrangements/night-run.mjs out/arrangements/pit-lane.mjs --strict
node tools/ears.mjs out/arrangements/debussy-clair-de-lune-concert.mjs --once
```

Use either the standalone `.mjs` module or its `.json` twin in `out/arrangements/`. For a single
HTML file paste the JSON as the song object. Only the chosen song and the matching engine build
need to go into the game. Pin a revision that contains the options you use. The original
v0.28.0 tag predates these arrangements and tone options.

```js
import { createPlayer } from './dist/my-game-audio.mjs';
import race from './out/arrangements/night-run.mjs';
import garage from './out/arrangements/pit-lane.mjs';

const player = createPlayer();
let racingWithMusic = false;
async function openGarage() {              // call from a click or tap
  await player.unlock();
  racingWithMusic = false;
  await player.music(garage, { layers: { groove: 0.35 } });
  void player.prepare(race).catch(console.warn);
}
async function startRace() {
  if (!player.ready(race)) return quiet(); // keep the engine and tires, start on time
  racingWithMusic = !!await player.music(race, { layers: { push: 0 }, fade: 0.35 });
}
function finalLap() {
  if (racingWithMusic) player.layer('push', 0.8, 0.65);
}
function quiet() {
  racingWithMusic = false;
  player.stop({ fade: 0.35 });
}
```

Call `openGarage()` as soon as audio is allowed. In this example an early launch gets an
engine-only race. Honor the player's music setting before calling `startRace()`. Wait for
preparation when the first bar needs independent layer controls. A stream initially plays
a single mix. For a full library performance use `await player.music(piece, { loop: false })`.
A concert ending will rarely lead back to the first note gracefully. Use the game arrangements
above or choose a musical return point and test it. See [game integration](../docs/GAMES.md).

## Make a variation

1. Pick a passage with a recognizable rhythm, harmony or contour. Keep the original file intact.
2. Retain the part that gives the passage its identity. Change the register, spacing, tempo,
   accompaniment or instrumentation to serve the scene. Audition a sparse mix first.
3. Keep `song.credit` with the result. It identifies the composer and work, the source encoding,
   its licence and the score file hash or local module. Record your new changes separately.
4. Check the exported score and hear the actual mix. Signal checks can catch clicks, peak and
   level problems. They cannot decide whether music belongs in the scene.

[Night Run](night-run.mjs) uses the right-hand figures in bars 1–13 of the third movement,
transposes them from C-sharp minor to E minor and builds a new rhythm section. Its second half
brings the upper figure down an octave. The optional guitar and strings double and answer the
figure. [Pit Lane](pit-lane.mjs) takes Bach’s first 18 bars, spreads their notes between a
piano, a soft pad and bass, and returns from the dominant to the first bar.

The [concert editions](performances.mjs) preserve notes, written dynamics, pedal and repeats.
In **Tune**, try **Concert** on a piano or **Short bows** on a string section. Reset returns
to the chosen score. The [performance notes](LISTENING.md) record where each choice helped
and where the result was mixed.

## Score sources

The three PDMX MusicXML transcriptions are CC0 entries from the [catalogue revision](https://github.com/michaelcrosato/my-game-audio/commit/856143151777d0bbbd43b51a62e05f85006b5e8e).
They are [Beethoven III by Chugun](https://musescore.com/user/29404695/scores/5221671),
[Bach by OpenGoldberg](https://musescore.com/opengoldberg/scores/719631) and
[Vivaldi by bach2practice](https://musescore.com/bach2practice/scores/5573287).
The [first movement](https://github.com/michaelcrosato/my-game-audio/blob/6bebacd2fbcad2f8d47812ed93895feac79e9f62/songs/beethoven_moonlight.mjs)
records its CC0 MIDI source and the imported pedal line. The catalogue records each
[dataset](https://zenodo.org/records/15571083) path. These arrangements synthesize every sound.
