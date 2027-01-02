# Handoff: what is true today

Version 0.32.1. For whoever works here next: what exists, how good it measures, what is weak, and what waits for whom.
What was decided and measured on the way is in [HISTORY.md](HISTORY.md) (milestones M0 to M24) and the
[changelog](../CHANGELOG.md). The current plan is [PLAN.md](PLAN.md).

## The state of it

| Part | What there is | What says so |
| --- | --- | --- |
| Loops | 141, from 140 scores, for ten kinds of scene. 81 have an ending, 4 are ladders of tiers | `npm run loops`: each rendered, measured and passed on 0.32.0 |
| Library | 211 scores, CC0 or public domain. 48 of them have wrong notes corrected at import | `npm run library -- check`: all import, none has a part in the wrong key |
| Orchestra | Strings, winds and brass from measured spectra, a computed hall, singers with a throat each | below |
| Piano | Three tones. The owner preferred `moonlight-grand` in a blind round | [the experiment](../experiments/moonlight/README.md) |
| Effects | 250 sounds in thirteen categories, engines of cars and planes among them | `npm run sfx -- match`: a listening model ranks each against its description |
| Voices | Fourteen characters, in gibberish or saying the words | a speech recogniser, below |
| Importers | ABC, MusicXML, MIDI, Humdrum, all in JavaScript | tests, and 211 library scores |
| Player | Workers, streaming while it prepares, a cache, intensity, endings, pause | `npm run music:test`, `npm run page:test` |
| The studio | Listen, Sounds, Write, Tune and Compare in one page, by mouse, touch, controller or a TV's remote | `npm run page:test`, `npm run pad:test` |
| Checks | The critic (a voice out of step or in the wrong key, and more), the proofreader (single wrong notes), the ears | tests, and the mistakes they found in the library |

The engine is one file of 205 KiB gzipped with no dependencies. Games embed a smaller build of 139 KiB without the importers
(`engine/game.mjs`). The pronunciations of 1,945 English words are 13 KiB of both.

Independent reviews went over both versions, each with an agent that had not written the code. Three found about sixty faults
in 0.31.0. Four used 0.32.0 as newcomers would (a composer, a game builder, one for effects and tools, one for speed), a fifth
built the check for misplaced voices, and four more looked for ways to break the importers and the player, the last two in what
had been repaired for the first two: another twenty faults. What they found is fixed, each fault with a test.
`test/player-random.test.mjs` goes on looking: it plays random calls in a simulated page (`PLAYS=5000 FROM=1`).

## How good it sounds, as far as anyone knows

**No person has heard the orchestra, the singers, the spoken words, the loops or the engine sounds.** Machines have:

| Measure | 0.30.1 | 0.31.0 |
| --- | --- | --- |
| Partials of 14 instruments against 2,300 recorded notes (University of Iowa), mean error | 9.5 dB | 4.0 dB |
| Similarity of six orchestral pieces to professional recordings of others (CLAP; recordings reach 0.93 among themselves) | 0.83 | 0.89 |
| The same for eleven solo, chamber and choral pieces | 0.69 | 0.75 |
| Audiobox enjoyment of those eleven (its noise is about 0.1) | 6.8 | 7.1 |
| Four choral pieces: distance to the set of real recordings (lower is nearer) | 345 | 284 |
| Words understood by a speech recogniser (Whisper base, 25 game lines) | gibberish only | announcer 96%, the others 86 to 96% |
| The same by a larger one (Whisper small) on sixty other lines in four voices | gibberish only | 92% |

0.32.0 plays every mark of a score as it is written. The listening models hardly notice: on sixteen orchestral excerpts similarity
went from 0.873 to 0.883, and enjoyment from 6.96 to 7.00. A musician would. The library's 211 pieces score 7.04 for enjoyment and
7.78 for quality. The 99 of them that had been scored before, on 0.16.0 to 0.22.0, went from 7.03 to 7.12.

These numbers find what is wrong. They do not say what is beautiful. The recordings are public domain and stay outside the
repository (`ref/`), and so do the models.

## How fast it is

In headless Chromium on four shared 2.3 GHz processors, from the click to the first note, on a page with nothing else to do (the
middle of three):

| Loop | Prepared one second before, 0.31.0 | 0.32.0 | Nothing prepared, 0.31.0 | 0.32.0 |
| --- | --- | --- | --- | --- |
| `pit-lane` | 4.0 s | 0.5 s | 0.8 s | 0.5 s |
| `open-road` | 8.4 s | 1.6 s | 2.5 s | 1.9 s |
| `brandenburg-engine` | 10.7 s | 1.0 s | 2.2 s | 1.3 s |

On a second visit a loop is ready from the browser's storage in about 0.2 s. Nothing holds the page for more than 93 ms while a loop
arrives and is stored (four loops).

**On a slow device** an orchestra renders more slowly than it plays. A third of the loops (48) were timed on one core of that machine:
the heaviest make 2.5 seconds of music a second, the middle one 7, a piano 30. A TV's core is slower by five to seven times, by its
age (an estimate: none was measured). So where the first two seconds take longer than two and a half, the stream begins again with three
players to a section (`fewer()`), and the next ones begin so. With one core for the whole browser, from the press to the first note,
and how much of the next fourteen seconds was silent:

| Loop | 0.32.0 | 0.32.1, found out | 0.32.1, told (`stream: 'light'`) |
| --- | --- | --- | --- |
| `brandenburg-engine` | 4.3 s, 13% | 7.1 s, none | 3.6 s, none |
| `open-road` | 6.0 s, 12% | 8.5 s, 6% | 5.3 s, none |
| `jupiter-hymn` | not measured | 8.5 s, 1% | 4.8 s, none |
| `gallop` | not measured | 9.5 s, 1% | 6.6 s, 3% |
| `pit-lane`, `night-run` (piano, no sections) | 1.9 s and 2.6 s, none | | 1.8 s and 2.4 s, none |

## The studio from the sofa

A controller and a remote work the page through its own controls (`web/pad.js`, whose first lines say which button does what, and the
plain functions in `web/steer.mjs`). They move as on 52in1's own pages (its README: *With a controller*, *On a TV*), where the
studio is a tool in a frame. What to keep to when a view changes:

- Any `button`, `a`, `input`, `select`, `textarea` or `summary` that shows can be reached, with no work. `npm run pad:test` walks every view
  at three sizes and names a control that directions cannot reach or leave. A link to another site opens beside the studio
  (`target="_blank"`) and is passed by, as nothing on a controller would bring the studio back.
- `data-pad-start` marks where a view begins, `data-pad-group` a row that is entered as one stop, `data-pad-skip` a control that has
  another way (the small bar's Stop: Square, or the row's own button).
- A list (`.lib`, `.rows`) is entered on a row's first button, and a row of buttons (`.row`) counts as one stop from above and below.
  A press of Triangle finds the `.tune-it` in the focus's row or card.
- Where a press takes its own button away, say where the focus goes next (`toFirst()` in `web/compare.js`). Otherwise it goes to the play
  button of the same row, or to the nearest control, and a second press counts for nothing there for 0.6 s.
- What starts music from a press calls `wake()`, which ends a pause. What goes on later (a fetch, a change in Tune) calls
  `player.unlock()`, and a pause holds.
- PS, and Create held with Options, belong to the page around this one. So does a remote's Back, once there is nothing to close: it
  arrives as a step back in the history, where one step of the studio's own waits for it.
- TVs keep the browser they were sold with. The page and `dist/` have to run in Chromium 85: no `light-dark()`, `inset` or
  `structuredClone` without a way round. It was tried in builds of 85, 94, 108 and 120 from the Chromium project's archive.

## Weak spots

- **Orchestra**: a section still sounds too tidy next to a real one, whose partials stand 10 to 12 dB clear of what lies
  between them, against 16 to 20 here. The organ was judged better in the old reverb. Solo strings are the weakest of
  the strings.
- **Speech**: final consonants, very short calls with no context ("Power up!"), names, and the small high voices.
- **Loops**: chosen by measure and by reading the notes. The feel and the cautions in the list are the chooser's words.
- **Effects**: interface sounds rank lowest with the listening model, which knows little about menus. Of the vehicles it is least
  sure of `engine_rev` and the train.
- **Sheet music an agent writes (ABC)**: no tempo change inside a bar, guitar bends or slides, half-open hats, or second
  verse. One songbook plays in one room.
- **Checks**: a voice a third too high or low still fits most chords, and nothing finds it. The proofreader needs a voice that
  doubles another. About one in four of the places it is sure of is an ornament or an offset line.
- **The library's scores**: more single wrong notes are in there than the 177 corrected. What no doubling proved was left.

## Next

- [ ] **Speed.** A loop's opening is rendered twice, before the loop and as its tail: once would save 10 to 15%.
- [ ] The comparison with other renderers, last measured on 0.27.1.
- [ ] Notes in the studio's Tune view: it changes parts, tempo, key and mix, not single notes.
- [ ] The pianist's treatment (`voices: true`, a tune over its accompaniment) for the library's other piano pieces.
- [ ] Current results from a phone, a TV, and a computer or phone of 2019 or 2020 (`npm run benchmark -- --device`).

## Waiting for a person

- **A listen**: the loops ([the studio](https://52in1.com/g/my-game-audio) has all of them by scene), and in a game at game volume, the orchestra against 0.30.1, the announcer in a noisy moment, a car at
  idle and at speed. Say so in `library/loops.mjs` when a loop has been heard, and drop what does not hold up.
- **The sofa**: the studio with a real DualSense and on a real TV. Both were made up here (a controller's state, a remote's keys).
  Worth a look: that the first Cross starts the sound, that Back leaves only from the start, and whether an orchestra keeps up.
- **The player's own soundtrack**, asked for on 7 December 2026: the research and a plan are in `docs/SOUNDTRACK.md` on the
  branch `claude/dazzling-lamport-bvy0dc`. It needs a yes or a no, and a rewrite, since games choose finished music now.
- A second listener's blind round on the Moonlight. The page it links to has to be published again.

## Releasing a version

1. Raise the version in `engine/version.mjs`, `package.json` and `package-lock.json`. Give `CHANGELOG.md` a part for
   it. Point the pack links in `README.md`, `llms.txt` and `docs/GAMES.md` to it (a test checks these). Run
   `npm run build`, `npm run golden -- --write` if the sound changed, `npm run loops -- render --missing`,
   `npm run library -- render --missing --no-score` (an hour and a half on four cores), `npm run gains -- --fill` (the gains
   that the list's scores carry, for those the two renders did not measure: the game's own arrangements, and a loop that was
   changed since) and `npm run catalogue`.
2. `node tools/release.mjs` writes what will be published to `out/release/`: the offline pack, its checksum and the
   notes.
3. Merge it. `.github/workflows/tag.yml` tags the version, builds the pack from the tag and publishes both. If that
   fails, the next push to `main` tries again, or start "Tag and publish releases" by hand under Actions.

**Then the pages that carry a copy.**

- *52in1's Lab* takes `npm run page -- --site` (`out/site/`). Only on the owner's word, in that repository.
- *The private studio page* gets every release too, on the owner's standing word (1 January 2027). It is the owner's claude.ai
  artifact "my-game-audio studio". `npm run page -- --publish` writes it to `out/studio/` and lists every file with the path it is
  served at. Files an update does not name stay: the 37 comparison recordings are there and in no checkout. One call takes 256
  files. Send those the page does not have yet first, then `index.html` together with those that change, so that the page is never
  half old. Afterwards compare the checksums, and see that the saved listening rounds (its `audits` collection) are still there.
