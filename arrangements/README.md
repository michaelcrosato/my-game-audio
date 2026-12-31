# Music-team editions and approval

**Game builders [choose an approved ID](../catalogue/README.md)** and follow
[the game guide](../docs/GAMES.md). Run `node tools/arrange.mjs --inline pit-lane open-road`
with the chosen IDs or use `pack/README.md`. Game agents keep the score and credit unchanged.
The rest of this page is for the music team.

## Add a loop from the library

A loop cut from a library score joins the game list on its measurements, marked there as not yet heard by a person.

1. Find the bars: `npm run loops -- find SCORE`. A `written` join is one the composer made. Judge the rest by the notes.
2. Add a row to `library/loops.mjs`: its bars, an ending if the piece has one near, the scenes it suits, how it feels, and
   what to beware of. Say what the game's writer needs to know, not what the piece is famous for.
3. `npm run loops -- render ID` until it passes, then `npm run catalogue`. Commit `library/loops.json` too.
4. When someone has listened to it in a game, write down what they heard, and change or drop the row.

## Approve a new composition, edition or arrangement

1. Work separately from the game task. Start with a [source score](../library/README.md) when
   suitable. Record the work, encoding, licence, source revision and every change. Use a new ID
   for each in-house edition, named entry or variant. Preserve earlier approved exports.
2. Register a reviewed source or performance in `tools/score-export.mjs` or the library.
   Studio overrides and arbitrary files under `songs/` never qualify on their own.
3. Render and listen to the opening, ending, each layer and any loop seams with effects at game volume.
   Record intended use, what to avoid, readiness and fallback. A named later entry must carry its
   own timing, pickups, tie and pedal state, ringing notes and tail through the ending.
4. Obtain the music owner's listening decision. Only then add the ID to the explicit allowlist in
   `catalogue/choices.mjs` and supply any scene recommendations. Run `npm run catalogue`,
   review both generated files and verify the pack and browser tests. A changed revision needs a
   new pinned handoff. Publication and Matrix activation are separate decisions.
5. To take an ID off the list, move it to `replaced` in the same file, with the ID to play instead.
   Keep its export for the studio. A test fails if a library piece or edition is in neither place.

## Choose for the scene

These are the in-house editions. [The game list](../catalogue/README.md) has every loop and piece, by scene.

| Scene to try | Score ID | What to listen for |
| --- | --- | --- |
| Garage, car selection, setup | `pit-lane` | Bach’s Prelude in C. A 52-second loop at 83 BPM. Lower the `groove` layer for a quieter menu. |
| Fast arcade racing | `night-run` | The rising figures from Beethoven’s Moonlight, III, in a 23-second loop at 166 BPM. Start with the base and fade in `push` for a short burst. |
| Driving by engine sound, spoken instructions | Music off | Check whether changes in revs, loss of grip and spoken calls are easier to hear. |
| Reflective scene or credits | `moonlight-grand` | Beethoven’s complete first movement, with the melody in front of the triplets and bars that breathe. It opens very softly. Play it once. |
| Storm or dramatic pursuit | `summer-bows` | Vivaldi’s Summer, III. The fast string notes have more separation. Play it once. |

These are audition choices. For each scene, name the action and the sounds the player relies on.
Compare a candidate at game volume with the same passage of gameplay with music off. For loops,
listen across both joins and through at least two repeats. Try a small speaker too. Listen for
anything that masks a warning, implies the wrong mood, or gets irritating on repeat. Keep the
quieter layer, another approved choice or silence if that works better. Leave a music volume control.

## Audition a studio export

From this checkout with Node 22 or later, find a piece and export it. This uses the scores already
here and needs no download, model, or API key.

```sh
node tools/arrange.mjs --list
node tools/arrange.mjs pit-lane night-run
node tools/arrange.mjs moonlight-grand summer-bows
node tools/arrange.mjs --concert debussy-clair-de-lune
node tools/ears.mjs out/arrangements/night-run.mjs out/arrangements/pit-lane.mjs --strict
node tools/ears.mjs out/arrangements/debussy-clair-de-lune-concert.mjs --once
```

`node tools/arrange.mjs --pianist chopin-prelude-e-minor` goes further than `--concert`. It reads the score's MusicXML
again with its written voices apart, plays the tune over its accompaniment, lets the bars breathe and uses the grand
tone. `moonlight-grand` adds hand markings to that. The owner's blind round put it ahead of the two first movements that
games could pick then, and it has replaced both on the list. See [the experiment](../experiments/moonlight/README.md).

Studio auditions can use `.mjs` or `.json` from `out/arrangements/`. The `--concert` flag
is a studio-only change. Do not send that override to a game. The original v0.28.0 tag
predates the editions. Use the [pinned handoff](../docs/GAMES.md) for game deliveries.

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
