# Handoff: what is true today

Version 0.31.0. For whoever works here next: what exists, how good it measures, what is weak, and what waits for whom.
What was decided and measured on the way is in [HISTORY.md](HISTORY.md) (milestones M0 to M22) and the
[changelog](../CHANGELOG.md). The current plan is [PLAN.md](PLAN.md).

## The state of it

| Part | What there is | What says so |
| --- | --- | --- |
| Loops | 141, from 140 scores, for ten kinds of scene. 81 have an ending, 4 are ladders of tiers | `npm run loops`: each rendered, measured and passed |
| Library | 211 scores, CC0 or public domain, 111 of them added in 0.31.0 | `npm run library -- check`: all import, none has a part in the wrong key |
| Orchestra | Strings, winds and brass from measured spectra, a computed hall, singers with a throat each | below |
| Piano | Three tones. The owner preferred `moonlight-grand` in a blind round | [the experiment](../experiments/moonlight/README.md) |
| Effects | 232 sounds in twelve categories | `npm run sfx -- match`: a listening model ranks each against its description |
| Voices | Fourteen characters, in gibberish or saying the words | a speech recogniser, below |
| Importers | ABC, MusicXML, MIDI, Humdrum, all in JavaScript | tests, and 211 library scores |
| Player | Workers, streaming, a cache, intensity, endings | `npm run music:test`, `npm run page:test` |

The engine is one file of 177 KiB gzipped with no dependencies. The pronunciations of 1,945 English words are 13 KiB of it.

Three independent reviews went over 0.31.0 before it was merged. They found about sixty faults, some of them older (a prelude
and fugue that never came to its fugue). All are fixed, each with a test.

## How good it sounds, as far as anyone knows

**No person has heard the orchestra, the singers, the spoken words or the loops of 0.31.0.** Machines have:

| Measure | 0.30.1 | 0.31.0 |
| --- | --- | --- |
| Partials of 14 instruments against 2,300 recorded notes (University of Iowa), mean error | 9.5 dB | 4.0 dB |
| Similarity of six orchestral pieces to professional recordings of others (CLAP; recordings reach 0.93 among themselves) | 0.83 | 0.89 |
| The same for eleven solo, chamber and choral pieces | 0.69 | 0.75 |
| Audiobox enjoyment of those eleven (its noise is about 0.1) | 6.8 | 7.1 |
| Four choral pieces: distance to the set of real recordings (lower is nearer) | 345 | 284 |
| Words understood by a speech recogniser (Whisper base, 25 game lines) | gibberish only | announcer 96%, the others 86 to 96% |
| The same by a larger one (Whisper small) on sixty other lines in four voices | gibberish only | 92% |

These find what is wrong. They do not say what is beautiful. The recordings are public domain and stay outside the
repository (`ref/`), and so do the models.

## Weak spots

- **Orchestra**: a section still sounds too tidy next to a real one, whose partials stand 10 to 12 dB clear of what lies
  between them, against 16 to 20 here. The organ was judged better in the old reverb. Solo strings are the weakest of
  the strings.
- **Speech**: final consonants, very short calls with no context ("Power up!"), names, and the small high voices.
- **Loops**: chosen by measure and by reading the notes. The feel and the cautions in the list are the chooser's words.
- **First play**: a cold orchestral cue streams within about a second, but its layers are separate only when the whole
  loop is rendered, 5 to 25 s later on a laptop. `prepare()` early.
- **Sheet music an agent writes (ABC)**: no tempo change inside a bar, guitar bends or slides, half-open hats, or second
  verse. One songbook plays in one room.
- **Importers**: tied chords are struck again by default (about 4,400 notes in 60 scores). `voices: true` holds them.

## Next

- [ ] **Speed.** Research with working prototypes says a loop can render 1.1 to 1.9 times as fast with the same sound, and
      start sooner: render each of its notes once, and send the loudness with the score instead of estimating it.
- [ ] The library measured on this version (hours of rendering): `npm run library -- render --missing`.
- [ ] The comparison with other renderers, last measured on 0.27.1.
- [ ] Notes in the studio's Tune view: it changes parts, tempo, key and mix, not single notes.
- [ ] Hold tied chords by default, and give the library's other piano pieces the pianist's treatment. Both change pieces
      games may already use.
- [ ] Current results from a phone, and from a computer or phone of 2019 or 2020 (`npm run benchmark -- --device`).

## Waiting for a person

- **A listen**: the loops in a game at game volume, the orchestra against 0.30.1, the announcer in a noisy moment. Say so in
  `library/loops.mjs` when one has been heard, and drop what does not hold up.
- **The player's own soundtrack**, asked for on 7 December 2026: the research and a plan are in `docs/SOUNDTRACK.md` on the
  branch `claude/dazzling-lamport-bvy0dc`. It needs a yes or a no, and a rewrite, since games choose finished music now.
- A second listener's blind round on the Moonlight. The page it links to has to be published again.
- `songs/beethoven_moonlight.mjs` has a wrong note in bar 48 and plays mf where the score says sempre pp. No game can pick
  it. Fix it or drop it.

## Releasing a version

1. Raise the version in `engine/version.mjs`, `package.json` and `package-lock.json`. Give `CHANGELOG.md` a part for
   it. Point the pack links in `README.md`, `llms.txt` and `docs/GAMES.md` to it (a test checks these). Run
   `npm run build`, `npm run golden -- --write` if the sound changed, `npm run loops -- render --missing` and
   `npm run catalogue`.
2. `node tools/release.mjs` writes what will be published to `out/release/`: the offline pack, its checksum and the
   notes.
3. Merge it. `.github/workflows/tag.yml` tags the version, builds the pack from the tag and publishes both. If that
   fails, the next push to `main` tries again, or start "Tag and publish releases" by hand under Actions.

**Then the pages that carry a copy.**

- *52in1's Lab* takes `npm run page -- --site` (`out/site/`). Only on the owner's word, in that repository.
- *The private studio page* takes `npm run page -- --publish` (`out/studio/`), which lists every file and the path it is
  served at. Files an update does not name stay. The 37 comparison recordings are not in a checkout, and without them
  the build turns off the Compare view: put a file, whatever is in it, under each one's name in `out/compare/web/`
  before building, and do not send those.
