# my-game-audio

Music, sound effects and voices that an agent writes as code. A score goes in as sheet music (ABC, MusicXML, Humdrum,
MIDI or a text format) and is performed by an orchestra, a band, a piano or a chip synth, all computed: no samples, no
audio files, no dependencies. The same score gives the same sound, sample for sample, in Node and in the browser.

| You want | Start here |
| --- | --- |
| **Finished music for a game** | [Choose by scene](catalogue/README.md): 143 loops, some with an ending of their own, and whole pieces. Then [the game guide](docs/GAMES.md) |
| **To write music** | [AI_GUIDE.md](docs/AI_GUIDE.md): sheet music in, music out, checked without ears |
| **Sound effects or voices** | [Effects](docs/GAMES.md#5-sound-effects) (250 of them) and [voices](docs/GAMES.md#6-voices), in gibberish or in words |
| **To change the engine** | [CLAUDE.md](CLAUDE.md), then [HANDOFF.md](docs/HANDOFF.md) and [API.md](docs/API.md) |

[Download the v0.32.1 pack](https://github.com/michaelcrosato/my-game-audio/releases/download/v0.32.1/my-game-audio-0.32.1-pack.zip) to build a game offline.

## In a game

```sh
node tools/arrange.mjs --list                          # by scene, then every ID
node tools/arrange.mjs --inline pit-lane open-road  # the IDs you chose
```

Paste `out/arrangements/music.html` once inside the game. It holds one engine, the chosen scores with their credits and a
player. The next classic script connects them to what happens.

```js
const race = gameScores['open-road'];
function openGarage() {                              // from a click, a key or a controller's button
  gameAudio.unlock().catch(console.error);
  gameAudio.music(gameScores['pit-lane'], { layers: { groove: 0.35 } }).catch(console.error);
  gameAudio.prepare(race).catch(console.error);
}
function go() {
  if (gameAudio.ready(race)) gameAudio.music(race, { intensity: 0.3 }).catch(console.error);
  gameAudio.say('Go!', 'announcer');
}
const lastLap = () => gameAudio.intensity(1);        // the whole orchestra, without a restart
const finish = () => gameAudio.finish();             // the piece plays its own ending
```

Game agents choose finished music by ID and leave it as it is. They do not compose, arrange or edit it. A scene can be
silent. A game that nothing fits reports a **MUSIC GAP** with a reason. [The guide](docs/GAMES.md) has the plan format,
the host's controls and the checks before a game ships.

## Writing music

```abc
X:1
T:Evening
M:3/4
L:1/8
Q:1/4=84
K:D
V:1 name="Flute"
!mp! A2 | d3 e f2 | e4 A2 | B3 c d2 | A4 :|
V:2 name="Cello" clef=bass
z2 | D,4 A,2 | C,4 E,2 | G,4 B,2 | A,4 :|
```

```sh
npm run ears -- evening.abc           # what the import made of it, every mistake with its bar, PASS or FAIL on the sound
node tools/render.mjs evening.abc     # out/evening.wav
npm run take -- evening.abc           # keep this version: checked, scored, five at most
npm run loops -- find evening.abc     # which of its bars would loop, and why
```

Each voice finds its instrument by its name. The critic says which notes are out of range, off the chords or in the wrong
key for the rest. [AI_GUIDE.md](docs/AI_GUIDE.md) teaches it, with templates that pass.

### The text format in one screen

```js
sections: {
  A: {
    bars: 4, chords: '| Dm | Bb | Gm | A |',            // the plan the critic checks notes against
    parts: {
      horns: '| A3:4 D4:4 F4:6 E4:2 | D4:6 C4:2 Bb3:4 F4:4 | G4:6 F4:2 D4:4 Bb3:2 C4:2 | C#4:8 E4:4 A3:4 |',
      harp: arpLine('| Dm | Bb | Gm | A |', { lo: 'D3', hi: 'D5', rate: 2 }),   // generators write text too
      drums: '| k . h . s . h . k . h k s . h . |',     // kit tokens; a 1-bar line repeats to fill the section
    },
    dyn: { horns: '| mf | mf | mf:8 <:8 | f |' },       // a marking a bar, or several at their steps; < > ramp
  },
}
```

Tokens: `C4` a note (1 step), `C4:4` held 4 steps, `[D3 F3 A3]:8` a chord, `.` rest, `-` hold, `|` bar line.
Suffixes: `!` accent, `?` ghost, `^` staccato / palm mute, `_` legato (slurred from the note before), `~` roll /
tremolo, `&` arpeggiated chord (rolled from the bottom; `&&` when the roll's lowest note is in another part, `&&&`
its lowest two), `*` harmonic, `@a` `@e` `@i` `@o` `@u` the vowel a voice sings, or `@freu` a syllable: its consonants come
before the beat and its vowel on it, and a final consonant closes it. Playing techniques follow, several in a row: strings
`%pont` (glassy, near the bridge), `%tasto` (soft, over the fingerboard), `%spicc` (bounced), `%legno` (the stick's click),
`%port` (a slide from the note before); `%trem8` `%trem16` `%trem32` measured tremolo; `%flz` flutter-tongue on winds and
brass; `%rip` a rip up into a brass note; `%brassy` a loud brass edge.
A bar that does not add up to the grid (16 steps in 4/4) is an error with its section, part and bar number. A section may
set its own `meter`, `grid`, a `tempo` line with one BPM per bar (`'| 160 | 160 | 80 | - |'`), a `hold` line that stretches
steps of a bar (`'| - | 12:4*2 |'`: steps 12 to 15 last twice as long, a fermata) and a `pedal` line (`P` press, `U` lift).
A song's `stage: { seat: 'stalls' }` seats the listener in a hall (`front`, `stalls`, `balcony`) and each part on the stage.

## Sheet music from elsewhere

```sh
node tools/import.mjs SCORE.mxl songs/name.mjs [--bars 93-331] [--tempo 160] [--title "..."] [--key "D major"] [--source "..."]
node tools/convert.mjs piece.mid songs/piece.mjs       # .abc, .krn, .mid or .mxl to a song
node tools/convert.mjs songs/chiptune.mjs out/chiptune.mid
```

MuseScore, Sibelius, Finale and Dorico export MusicXML. The importer matches each part to an instrument by its sound ID,
its name in English, Italian, German, French, Spanish or Portuguese, or its MIDI program. It writes transposing instruments at sounding pitch,
repeats and jumps out in the order they are played, and tempo marks and fermatas into the tempo. It keeps dynamics,
hairpins, articulations, ornaments, tremolos, pizzicato, mutes, pedal marks and sung syllables. Octaves and instruments
that a file gets wrong are repaired where the instrument proves it, and reported. [API.md](docs/API.md) lists all of it.

Ship only music whose composition **and** encoding are free: CC0 or the public domain. The [library](library/README.md) has
211 such scores, from folk songs to Beethoven's Ninth, each with its source and hash.

## The instruments

- **Orchestra** (`engine/tone.mjs`, `metal.mjs`, `orchestra-presets.json`): strings, woodwinds, saxophones and brass from the
  spectra of recorded instruments at three loudnesses, as sections or soloists; timpani, bells, mallets, cymbals; harp,
  organ, harpsichord. `songs/rollcall.mjs` plays each in turn.
- **Singers** (`engine/singer.mjs`): choirs and soloists, a throat for each, on the syllables of the lyrics.
- **Piano** (`engine/piano.mjs`): stiff strings, felt hammers, dampers and pedal, in three tones (`concert` and `grand` are
  the optional ones).
- **Band, synths and chips** (`engine/instruments.mjs`): plucked and picked strings, drum kits, analog and FM synths, the NES
  sound chip.
- **The hall** (`engine/hall.mjs`): a concert hall by convolution, its response computed.
- **Voices** (`engine/voice.mjs`, `speech.mjs`): fourteen characters, in gibberish or saying the words.

Every preset is balanced by measurement (`tools/orchestra_calibrate.mjs`). What was measured against which recordings, and
what listeners said, is in [HANDOFF.md](docs/HANDOFF.md).

## Commands

```sh
npm ci                                  # dev tools only (esbuild, parse5, Playwright)
npm test                                # the test suite, about 3 minutes on four cores
npm run check                           # a quick health check of every song
npm run build                           # dist/: the engine and player in one file, and a smaller one for games
npm run ears -- quest.abc --strict      # check a score and how it sounds
npm run loops                           # the loop library: list, find, render, measure
npm run library                         # the public-domain scores: check, render, score, page
npm run catalogue -- --check            # is the game list current
npm run sfx                             # the sound effects: list, render, match against their descriptions
npm run page -- --serve                 # the studio at localhost:8080: listen, write, tune, compare
npm run page:test                       # the studio in headless Chromium
npm run pad:test                        # the studio with a controller alone, and with a TV's remote alone
npm run music:test                      # game playback in headless Chromium
npm run compare                         # the same scores on MuseScore, LilyPond, Tone.js and others: compare/
npm run benchmark                       # browser costs against v0.28.0
node tools/render.mjs rollcall --stems  # any song or score to out/, with each part on its own
```

The whole engine is 204 KiB gzipped (its soft budget is 200). Games embed a build of 138 KiB, which reads no score files. The
[benchmark guide](benchmarks/README.md) covers older devices, and [RENDERING.md](benchmarks/RENDERING.md) render times. Scores render in workers and stream: music starts
after the first few seconds are ready, and a loop is kept in the browser's cache for the next visit.

## Layout

| Path | What it is |
| --- | --- |
| `engine/` | The engine. `index.mjs` is the public API, documented in [docs/API.md](docs/API.md) |
| `engine/score.mjs`, `render.mjs`, `loop.mjs` | The text format, its checks and critic; song to parts to buses to master; cues, loops, layers and stingers |
| `engine/excerpt.mjs`, `loopfind.mjs` | Loops cut from any score, and which bars would make one |
| `engine/musicxml.mjs`, `abc.mjs`, `midi.mjs`, `kern.mjs` | The importers |
| `engine/player.mjs`, `worker.mjs` | The browser player and its render workers |
| `engine/sfx.mjs`, `sounds.mjs` | Sound effects as data |
| `dist/` | The engine and player in one file, built by `npm run build`: `my-game-audio.js`, the same as a module (`.mjs`), and `my-game-audio.game.js` for games, without the importers |
| `catalogue/`, `library/`, `arrangements/` | The game list; its loops and scores; the in-house editions |
| `songs/`, `takes/` | Songs written here, and kept versions of pieces |
| `web/` | The studio: Listen, Sounds, Write, Tune and Compare in one page |
| `compare/`, `benchmarks/`, `experiments/` | Other renderers on the same scores; browser costs; listening experiments |
| `tools/`, `test/` | The commands above, and `npm test` |
| [docs/PLAN.md](docs/PLAN.md), [CHANGELOG.md](CHANGELOG.md) | What is being built, and what changed |

A new version merged to `main` is tagged and published by GitHub with its offline pack
([how](docs/HANDOFF.md#releasing-a-version)). MIT licence.
