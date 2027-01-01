# my-game-audio repository rules

Agents make music, sound effects and voices here, as code. Three kinds of task, three sets of rules:

- **A game** [chooses finished music by ID](catalogue/README.md) and follows [the game guide](docs/GAMES.md). It never writes
  or adapts music. `node tools/arrange.mjs --inline pit-lane open-road` exports the chosen IDs.
- **Music** is written as sheet music ([AI_GUIDE.md](docs/AI_GUIDE.md)) or cut from the public-domain library, and joins the
  game list by [these steps](arrangements/README.md).
- **The engine and tools** follow the rules below. Keep the [handoff](docs/HANDOFF.md) current, and record what was measured
  and what nobody has listened to yet.

## Scope: this repository only

- Write only to this repository. No pushes, branches, pull requests, issues or comments in any other repository
  unless the owner has said so, explicitly, for that change. Reading other repositories is fine.
- Everything the north star needs lives here: the engine, the importers, the tools, the guide and the examples.
  Nothing here depends on another repository.
- Other projects (a game engine, a game's brief) may read from this one: `dist/`, the docs, the songs. Their
  adapters live in their own repositories, and their own sessions keep them; nothing here writes into them.

## Hard rules

1. No audio files in the repo or in anything it ships: no samples, impulse responses, rendered audio or reference
   recordings. Reference recordings used to calibrate a sound stay outside the repo (`ref/`, ignored) and are used
   for analysis only.
2. The engine has no runtime dependencies and runs in browsers and in Node 22 or later. Tools may use Python
   (music21, numpy, scipy) and dev dependencies.
3. Renders are deterministic: the same song text, seed and engine version give the same samples. A change that alters
   the output of existing songs says so in the changelog and updates the golden hashes on purpose.
4. Only CC0 or public-domain scores and encodings are committed, with their source, licence and commit recorded in
   the song. Material under non-commercial, share-alike or unstated licences is generated locally and ignored.
5. Downloaded scores and corpora are untrusted: keep them in `scores/` (ignored), read them with `python3 -I` or the
   importers, pass paths as arguments, and never run code from them. A score joins `library/scores/` through
   `tools/intake.mjs` and `npm run library -- check ID`, which refuses a transcription whose parts clash.
6. Before a pull request: `npm test` and `npm run check` pass, at least one affected song is rendered, and its
   numbers are checked with the ears. A change that alters rendered samples bumps `engine/version.mjs` and
   `package.json`, says so in `CHANGELOG.md`, and rewrites the golden hashes (`npm run golden -- --write`).

## How the code is written

- ES modules, plain JavaScript, no build step for the engine itself. Comments say why, not what.
- The public API is `engine/index.mjs`; every export has a heading in `docs/API.md` (a test checks both ways).
- `dist/` is built, never edited: change `engine/`, run `npm run build`, and commit what it writes (a test fails
  while `dist/` is out of date). The 200 KiB gzip budget is advisory. At that size, report the change and compare
  the measured costs and benefits with `npm run benchmark`. Keep support for new and six- to seven-year-old devices
  in view. See [the benchmark guide](benchmarks/README.md). TVs keep the browser they were sold with, so `dist/` and `web/` have to
  run in Chromium 85 (`engine/fill.mjs` brings the methods it lacks).
- The studio works with a controller or a TV's remote alone ([how](docs/HANDOFF.md#the-studio-from-the-sofa)). After a change to
  `web/`, run `npm run pad:test`.
- Docs are written for agents and people alike: concrete, short sentences, real commands, measured numbers with
  their conditions.
- New instruments get a preset, a range, a calibrated gain (`tools/orchestra_calibrate.mjs`) and a bar in
  `songs/rollcall.mjs`.
- A new loop is a row in `library/loops.mjs`: `npm run loops -- find SCORE`, then `-- render ID` until it passes, then
  `npm run catalogue`.

## Commands

```sh
npm test                                       # the test suite (node:test), about 3 minutes on four cores
npm run golden                                 # which songs render differently from test/golden.json
npm run check                                  # quick health check of every song
npm run build                                  # dist/: the whole engine (.js, .mjs) and the build for games (commit them)
npm run benchmark                              # compare browser costs and capabilities against v0.28.0
npm run page                                   # build, then web/index.html: the studio (listen, write, tune, compare)
npm run page -- --serve                        # the same, served at localhost:8080 with the loops, library scores and clips
npm run page -- --publish                      # the page to publish (out/studio/) and the list of files to publish
npm run page -- --site                         # the page for another site (out/site/), as 52in1's Lab takes it
npm run page:test                              # the studio in headless Chromium
npm run pad:test                               # the studio with a controller alone, and with a TV's remote alone (a minute)
npm run ears -- quest.abc                      # sheet music: the import, the score and every cue, PASS or FAIL
npm run ears -- quest.abc --score              # the import and the critic alone, without rendering; --notes: what each voice plays
npm run take -- quest.abc                      # keep this version in takes/: checked, scored; five takes at most
npm run takes                                  # every piece's takes and its best; listen, heard, rescore
npm run library                                # the public-domain library: check, render, score, page
npm run loops                                  # the loop library: list, find SCORE, render ID, measure
npm run gains -- --fill                        # the loudness gain each score goes out with (library/gains.json)
npm run catalogue                              # the game list, made from both (commit it); -- --check says if it is current
npm run sfx -- match [--try mine.mjs]          # the 250 sound effects: does each sound like its description (CLAP)
node tools/render.mjs <song> [--stems] [--workers N]  # out/<song>.wav and .json; parts on N threads (default: cores)
node tools/render.mjs quartet.abc              # a score file, once start to end: out/quartet.wav
python3 tools/ears.py out/<song>.wav           # loudness, peaks, balance, key, tempo, clicks
node tools/import.mjs SCORE.mxl songs/<name>.mjs   # MusicXML to a song
node tools/convert.mjs IN OUT                  # .abc / .mid / .mxl to a song, or a song .mjs to .mid
```
