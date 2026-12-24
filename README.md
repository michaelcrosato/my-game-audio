# my-game-audio

**[Choose finished music by ID](catalogue/README.md)** · [JSON list](catalogue/index.json) · [Game handoff and verification](docs/GAMES.md)

[Download the v0.30.0 pack](https://github.com/michaelcrosato/my-game-audio/releases/download/v0.30.0/my-game-audio-0.30.0-pack.zip) · [Play the two offline demos](https://github.com/michaelcrosato/my-game-audio/releases/download/v0.29.0/my-game-audio-0.29.0-demos.zip) · [Playback checks](docs/AGENT_MUSIC_RESULTS.md)

For a racing game, try `pit-lane` in the garage and `night-run` on track. Keep revs clear.
Let the engine carry the race if the loop is late. These two scores loop. All the others stream once.

```sh
node tools/arrange.mjs --list                      # six shortlists, then every approved ID
node tools/arrange.mjs --inline pit-lane night-run # substitute the chosen IDs
```

Paste `out/arrangements/music.html` once inside the game. It includes one matching engine, the selected
scores with their credits and a player. In the next classic script, connect real game actions.

```js
function openGarage() {                         // call on a click or key
  gameAudio.unlock().catch(console.error);
  gameAudio.music(gameScores['pit-lane'], { layers: { groove: 0.35 } }).catch(console.error);
  gameAudio.prepare(gameScores['night-run']).catch(console.error);
}
function go() {
  const race = gameScores['night-run'];
  if (gameAudio.ready(race)) gameAudio.music(race, { layers: { push: 0 } }).catch(console.error);
  else gameAudio.stop();
}
```

**Offline builder?** The host runs `node tools/arrange.mjs --pack` and stages the printed `pack/`
folder next to the plan. Use `pack/catalogue/README.md` and `pack/README.md`. No Node, download or checkout
needed to build the game. Ship only chosen blocks. Use `--list --json` for the machine-readable list.

**Game agents select.** Play at least one suitable ID unchanged. Compare each scene with music off.
No composition, arrangement, score edits, arbitrary starts or extra music through effects. A scene can
be silent. Submit a whole-game **MUSIC GAP** with a reason for review. Repair technical failures.
Use [the game guide](docs/GAMES.md) for host controls, the 232 sound effects and character voices.

## Music studio and repository

The [music team](arrangements/README.md) reviews new compositions, public-domain derivatives and named
entries separately. [AI_GUIDE.md](docs/AI_GUIDE.md) teaches score authoring. The engine reads ABC, MusicXML,
Humdrum, MIDI and text scores. Its orchestra, band, piano and chip synth render deterministically without
samples or audio files. The classic browser build has no runtime dependencies.

[Version 0.28.0 audit](docs/AUDIT.md) · [Roadmap](docs/HANDOFF.md) · [Repository rules](CLAUDE.md) · [Studio takes](takes/README.md) · [Source library](library/README.md)

The studio (`npm run page -- --serve`, or the published page) does it all in a browser. It plays every song, cue,
layer and sound effect. It takes sheet music in each format the engine reads: a dropped file or pasted text, with
an example of each. It tunes a score after it is in: tempo, key, instruments, mute and solo, while it plays. It
also compares renderers version by version. A fresh checkout includes the results.
Listening tests need the separately generated clips described in [compare/README.md](compare/README.md).
Other projects read from it: games built on [my-3d2dge](https://github.com/michaelcrosato/my-3d2dge) load `dist/`
through an adapter kept in that repository.

## Browser performance

The classic script has a **soft 200 KiB gzip budget**. At that size the build warns and still succeeds.
GitHub Actions posts a warning and runs a comparison when the script crosses the threshold. Keep useful
features and review the measurements before making tradeoffs. The [benchmark guide](benchmarks/README.md)
includes the baseline, an offline test for older devices and instructions for comparing versions.
The [piano and orchestra results](benchmarks/RENDERING.md) cover render time, memory use and whether
each chunk reached the game in time to play.

## Layout

| Path | What it is |
| --- | --- |
| `engine/index.mjs` | The public API (documented in [docs/API.md](docs/API.md)); `engine/version.mjs` holds `VERSION` |
| `engine/math.mjs` | Shared oscillator, envelope and level math, with the same render hashes in Node and the browser |
| `engine/dsp.mjs` | Seeded RNG, band-limited oscillators, SVF and biquad filters, delay lines, envelopes |
| `engine/instruments.mjs` | Instruments as functions of note events: NES 2A03 channels, virtual analog, FM, extended Karplus-Strong, bowed-string sections, brass, choir, modal percussion, synthesized drum kits |
| `engine/fx.mjs` | FDN reverb, ping-pong delay, chorus, compressor, ducking, true-peak-aware limiter, oversampled drive, cabinet EQs, formant filter, BS.1770 loudness |
| `engine/score.mjs` | The text format: parser, bar validators, chord symbols, generators (voice leading, arpeggios, bass lines), arrangement, and the score critic |
| `engine/render.mjs` | Song -> parts -> buses -> master, loudness-normalized; a streaming renderer that plays while it renders; 16-bit WAV writer |
| `engine/loop.mjs` | Game music: cues (an intro and a seamless loop), layers as stems, stingers, cache keys |
| `engine/player.mjs`, `engine/worker.mjs` | The browser player (`createPlayer`) and its render worker |
| `dist/my-game-audio.js`, `.mjs` | The whole engine and player in one file (script and ES module), built by `npm run build` |
| `engine/piano.mjs` | The piano (see below) |
| `experiments/moonlight/` | A blind rewrite of the Moonlight Sonata against the improved engine: both versions, the measurements and the verdict |
| `engine/orchestra.mjs` | Woodwinds and saxophones, organ, player ensembles, orchestral percussion; loads the presets |
| `engine/orchestra-presets.json` | 64 instrument presets (53 for the orchestra, 11 band, synth and chip ones) and 12 percussion sounds: synthesis settings, ranges, seating, hall sends, measured gains, and the names, MusicXML sound IDs and MIDI programs they answer to |
| `songs/*.mjs` | The demo scores: four styles, two Beethoven symphony movements and the orchestra roll call (three piano pieces are generated locally, see below) |
| `tools/render.mjs` | `node tools/render.mjs <song> [--stems]`: renders `out/<song>.wav`, prints the critic's report; `<song>` is a name in `songs/`, a module's path, or a score file (`quartet.abc`, `.krn`, `.mid`, `.mxl`) |
| `tools/ears.py` | `python3 tools/ears.py out/<song>.wav`: loudness, true peak, band balance, key, tempo, clicks, a spectrogram PNG; `python3 tools/ears.py --stems out/stems/<song>` (after `node tools/render.mjs <song> --stems`) prints who carries which band, as `npm run ears -- out/stems/<song>` does without Python |
| `tools/aesthetics.py` | Meta Audiobox Aesthetics scores (needs torch + `audiobox_aesthetics`) |
| `tools/import_score.py`, `tools/kern.py` | Piano and small-ensemble importer (Humdrum, MusicXML, MIDI, ABC) through music21; `engine/kern.mjs` reads Humdrum in JavaScript |
| `tools/import_orchestra.py` | Full-score importer: MusicXML to an orchestral song file |
| `tools/mxl_parts.py` | Shows which preset every part of a set of scores would get |
| `tools/orchestra_calibrate.mjs` | Measures every preset playing the same phrase and writes the gains that balance them |
| `tools/stream_test.mjs`, `tools/bar_loudness.py` | Streamed against whole renders; loudness per bar |
| `tools/check.mjs` | `npm run check`: every song parses and arranges, and short renders are finite, in range and deterministic |
| `tools/takes.mjs`, `takes/` | `npm run take -- piece.abc`: keep a version of a piece as a take, checked and scored, five at most; `npm run takes`: every piece's takes, its best, listening and rescoring. `takes/` keeps every take of every piece agents composed, low scores too |
| `catalogue/`, `tools/arrange.mjs` | Approved game music, compact inline export and portable pack |
| `tools/check-music.mjs` | Host checks before a build and on packaged or translated HTML |
| `tools/release.mjs`, `.github/workflows/tag.yml` | A new version on `main` is tagged and published by GitHub with its offline pack ([how to release](docs/HANDOFF.md#releasing-a-version)) |
| `tools/library.mjs`, `library/` | `npm run library`: famous public-domain music as its sheet music (OpenScore, PDMX's CC0 scores, Mutopia), each score with its source and licence; `render` checks and scores every piece, `page` makes a page to listen to them |
| `engine/sfx.mjs`, `engine/sounds.mjs`, `tools/sfx.mjs` | Sound effects as data: ten layer models and 232 named sounds in twelve categories, each with a description; `npm run sfx` lists and renders them, and `match` asks a CLAP model whether each sounds like its description |
| `tools/page_test.mjs` | `npm run page:test`: the studio in headless Chromium (start time, loop seams, layers, cues, every Write example, Tune, the knockout, no console errors) |
| `test/*.test.mjs` | `npm test`: parser, arrangement, critic, golden render hashes (`test/golden.json`), streaming, loops, presets, dist, API docs |
| `docs/AI_GUIDE.md` | How an agent composes music as sheet music and checks it, and how a game plays it: start here |
| `docs/HANDOFF.md` | Status, measurements, known gaps and the roadmap |
| `docs/API.md`, `CHANGELOG.md` | The public functions; what changed in each version |
| `web/page.html`, `web/studio.js`, `web/compare.js`, `web/build.mjs` | The studio: Listen, Sounds, Write, Tune and Compare in one page, built on `dist/` by `npm run page` into `web/index.html` |

## Repository and music studio commands

```sh
npm ci                                                  # dev tools only (esbuild, parse5, Playwright); the engine has no dependencies
npm test                                                # the test suite, about 4.6 minutes on four cores
npm run check                                           # about 2 minutes: parse, arrange and short renders of every song
npm run ears -- quest.abc --strict                      # every cue and stinger, including import and critic checks
npm run take -- quest.abc                               # keep this version in takes/: checked, scored; five takes at most
npm run arrange -- --list                               # choose a score or a scene-specific arrangement
npm run arrange -- --concert debussy-clair-de-lune       # studio audition only
npm run catalogue -- --check                            # verify both game lists
npm run music:test                                      # controlled browser checks
npm run library                                         # the library of public-domain pieces; render, score, page
npm run compare                                         # the same scores on MuseScore, LilyPond, Verovio, MML, Tone.js...: compare/
node tools/render.mjs quest.abc                         # sheet music to out/quest.wav, start to end
npm run build                                           # dist/my-game-audio.js and .mjs
npm run benchmark                                       # compare the browser build with v0.28.0 in Chromium
npm run benchmark -- --device                           # make out/benchmark/device.html to test actual hardware
node tools/benchmark-stream.mjs --runs 5                # measure cold starts and skipped audio with workers
npm run page                                            # build, then web/index.html: the studio
npm run page -- --serve                                 # the same, served at http://localhost:8080 with the library and clips
npm run page -- --publish                               # the page to publish: out/studio/, the library read ahead, a file list
npm run page -- --site                                  # the page for another site: out/site/, nothing from elsewhere, no Compare
npm run page:test                                       # the studio in headless Chromium
node tools/render.mjs chiptune electronic orchestral rock
node tools/render.mjs rollcall beethoven5 ode           # the orchestra: about 2, 3 and 4 minutes on one core
pip install numpy scipy matplotlib pyloudnorm           # for the ears
python3 tools/ears.py out/orchestral.wav
```

## The score format in one screen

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
its lowest two), `*` harmonic (strings: nearly pure, airy), `@a` `@e` `@i`
`@o` `@u` the vowel a voice sings, or `@freu` a syllable: a choir with a voice type sings its consonants (an s or f
hisses just before the beat, so the vowel lands on it; t, k and p are short bursts; m, n, l and r hum or tap into
the vowel; a final consonant closes it). Playing techniques follow the suffixes, several in a row: strings `%pont`
(sul ponticello: glassy, the fundamental weak), `%tasto` (sul tasto: soft), `%spicc` (spiccato: short, bounced),
`%legno` (col legno: the stick's click), `%port` (portamento: a slide from the note before); `%trem8` `%trem16`
`%trem32` measured tremolo in time with the music (tongued repeats on winds and brass, double-tongued); `%flz`
flutter-tongue on winds and brass; `%rip` a rip up into a brass note; `%brassy` cuivre, which loud brass also gets
by itself at ff. A slurred note (`_`) glides from the one before through a finger or lip change; an unslurred note
that joins the one before changes bow. A bar that does not add up to the grid (16 steps in 4/4) is an error with its section, part and bar number. A
section may set its own `meter`, `grid` and a `tempo` line with one BPM per bar (`'| 160 | 160 | 80 | - |'`), which is
how imported scores carry meter changes and tempo marks, and a `hold` line that stretches steps of a bar
(`'| - | 12:4*2 |'`: steps 12 to 15 of bar 2 last twice as long), which is how they carry fermatas and caesuras.
A song's `stage: { seat: 'stalls' }` seats the listener in a hall (`front`, `stalls`, `balcony`) and each stereo part
on the stage by its pan and its section's depth (strings at the front, brass and percussion at the back; `depth` on
a part moves it): each part gets its own direct level and early reflections, and the reverb bus adds the late hall.

## Importing sheet music

```sh
git clone --depth 1 https://github.com/craigsapp/beethoven-piano-sonatas scores/beethoven-piano-sonatas
git clone --depth 1 https://github.com/craigsapp/joplin scores/joplin
git clone --depth 1 https://github.com/craigsapp/mozart-piano-sonatas scores/mozart-piano-sonatas
pip install music21                                # the importer uses it for note names, and for MusicXML, MIDI and ABC
python3 -I tools/import_score.py imports/moonlight.json
node tools/render.mjs moonlight
```

`tools/import_score.py` turns machine-readable sheet music into a song file in the text format above. Humdrum
**kern is read by `tools/kern.py`: repeats are written out from the expansion list, ties are merged, grace notes and
trills are kept. MusicXML, MIDI and ABC go through music21. Since 0.11.0 no Python is needed for any of these:
`engine/kern.mjs` reads **kern as `tools/kern.py` does (`node tools/convert.mjs piece.krn songs/piece.mjs`), in
Node or a browser, and the other three formats have JavaScript importers too. Since 0.11.1
`node tools/import_score.mjs imports/moonlight.json` follows a config as `tools/import_score.py` does, byte for byte. Each config in `imports/` names the source file, the
tempo, how each staff splits into parts (Moonlight's melody and triplets), the pedal rule and the sound.

New score features used by the imports: grace notes (`{G#4 A4}B4:2`), a `pedal` line per section (`P` press or
re-press, `U` lift; a press comes down 50 ms after its step, so keys let go with a change are damped), a dynamics line for every part at once (`dyn: { '*': '| pp | - |' }`), and notes held from one
section into the next (a line that starts with `-`).

Licences: the compositions are in the public domain. The encodings used here are Craig Stuart Sapp's Humdrum
editions; the Joplin and Mozart ones are CC BY-NC-SA 4.0, and the Beethoven repository states no licence. That is why
the three song files they produce (`moonlight`, `entertainer`, `alla_turca`) are not committed: generate them locally
with the commands above. For anything a game ships, use sources with an explicit public-domain or CC0 licence.

## The piano

`engine/piano.mjs` is additive synthesis of stiff strings: inharmonic partials, a felt-hammer spectrum that
brightens with velocity (`felt: [lo, hi, p]`, the cutoff `lo + hi * velocity^p` Hz, default `[500, 4400, 1.8]`;
`bassBright: 0.5` brightens bass notes struck hard, as recorded notes measure), a two-stage decay from coupled unison strings, hammer noise, voicing, rolled chords, grace
notes, and dampers that follow the pedal line. Its envelopes and spectra were calibrated with
`tools/piano_compare.py` and `tools/piano_note.mjs` against measurements of recorded grand-piano notes, which are
not included here. `tone: 'concert'` and `tone: 'grand'` are optional voicings of it. The grand is heard by two
microphones, each partial in a place of its own.

## The orchestra

`engine/orchestra-presets.json` defines every instrument a symphonic score asks for, each with its range, seat in
the stereo field, hall send and a gain measured by `tools/orchestra_calibrate.mjs` (every preset plays the same
phrase at mf, dry, and is set to its family's target loudness):

- Strings: violins, violas, cellos, basses as sections (several detuned players, divisi for chords), each also as a
  soloist and pizzicato.
- Woodwinds: piccolo, flute, recorder, oboe, English horn, clarinet, bass clarinet, bassoon, contrabassoon, and
  soprano, alto, tenor and baritone saxophones (`wind`: a source shaped like the instrument's bore, breath noise,
  attack chiff, vibrato, a brightness that follows the dynamics).
- Brass: horn, trumpet, cornet, muted trumpet, trombone, bass trombone, euphonium, tuba.
- Tuned percussion: timpani, glockenspiel, xylophone, marimba, vibraphone, tubular bells, celesta, crotales.
- Keyboards and harp: piano, harp, harpsichord, organ.
- Voices: soprano, alto, tenor and bass choirs and soloists. Each note is sung on the vowel of its syllable, with the
  first formant raised to the pitch on high notes and every vowel and pitch brought to an even level.
- Unpitched percussion as kit tokens: `bd` bass drum, `sd` snare, `cym` crash cymbals, `scym` suspended cymbal
  (`scym:8~` swells), `tri`, `tam` tam-tam, `tamb`, `wb` wood block, `cast`, `sleigh` bells, `cowbell`, `whip`.

`songs/rollcall.mjs` plays every one of them in turn and then all together.

## Importing a full score

```sh
node tools/import.mjs SCORE.mxl songs/name.mjs [--bars 93-331] [--tempo 160] [--title "..."] [--key "D major"] [--source "..."]
node tools/render.mjs name
```

`tools/import.mjs` (and `importMusicXML` in a browser: drop a score on the studio's Write view) writes the same song as the
original Python importer, `python3 -I tools/import_orchestra.py` (music21), in seconds instead of minutes. MIDI files
and ABC tunes import the same way, and any song exports to MIDI for a DAW:

```sh
node tools/convert.mjs tune.abc songs/tune.mjs --instrument flute
node tools/convert.mjs quest.abc songs/quest.mjs     # several tunes (or %%cue lines): a songbook, a cue per tune
node tools/convert.mjs piece.mid songs/piece.mjs
node tools/convert.mjs songs/chiptune.mjs out/chiptune.mid
```

Export the score from MuseScore, Sibelius, Finale or Dorico as MusicXML (`.mxl` or `.musicxml`). The importer:

- matches each part to a preset by its MusicXML sound ID, its name in English, Italian, German or French, or its
  General MIDI program (`python3 -I tools/mxl_parts.py *.mxl` shows the choices without importing);
- writes transposing instruments at sounding pitch, and repeats and endings out in the order they are played;
- turns metronome marks, tempo words (Allegro, Adagio, Tempo I, a tempo, rit., accel., recitativo) and fermatas
  into a tempo line, and meter changes into sections of their own;
- keeps each part's dynamics, hairpins and sforzandi, slurs, staccatos, accents, ties, grace notes and trills,
  measured tremolos as written-out notes and unmeasured ones as `~`, pizzicato and arco, and mutes;
- gives voices the vowels of their lyrics, and spreads doubled parts (two flutes, first and second violins) across
  the stage.

The two Beethoven pieces here came from these commands (the corpus is large, so fetch only the files you need):

```sh
git clone --filter=blob:none --no-checkout https://github.com/MarkGotham/Hauptstimme scores/hauptstimme
D="data/Beethoven,_Ludwig_van"
git -C scores/hauptstimme checkout HEAD -- "$D/Symphony_No.5,_Op.67/1/Beethoven_Op.67_1.mxl" "$D/Symphony_No.9,_Op.125/4/Beethoven_Op.125_4.mxl"
python3 -I tools/import_orchestra.py "scores/hauptstimme/$D/Symphony_No.5,_Op.67/1/Beethoven_Op.67_1.mxl" songs/beethoven5.mjs --title "Symphony No. 5, I" --key "C minor"
python3 -I tools/import_orchestra.py "scores/hauptstimme/$D/Symphony_No.9,_Op.125/4/Beethoven_Op.125_4.mxl" songs/ode.mjs --bars 93-331 --title "Symphony No. 9, IV: Ode to Joy" --key "D major"
```

`--bars` counts bars in the order they are played, from the first bar of the file. In this file of the Ninth's finale
the opening upbeat is bar 1, so the printed bars 92 to 330 are 93 to 331.

`songs/beethoven5.mjs` (all of the first movement, 18 parts) and `songs/ode.mjs` (bars 92 to 330 of the Ninth's
finale, 36 parts with soloists and choir) were made this way from the OpenScore Orchestra corpus, CC0 MusicXML of
nearly a hundred symphonic movements (github.com/MarkGotham/Hauptstimme). All 1,663 parts of its 96 full scores map to
a preset. The JavaScript importer now also reads sung syllables, shared percussion staves,
harmonics, glissandi and optional expressive timing. [The API](docs/API.md) describes the notation it accepts.

## Playing while rendering

`renderStream(song, { onChunk, normDb })` renders in windows (3 seconds, then 8) and hands finished audio to
`onChunk` in order, so playback can start after the first window: the first movement of Beethoven's Fifth starts
after about 1.3 seconds in Node and renders faster than real time on a laptop core. Windows overlap-add, which is
exact for linear effects; with reverb the result matches the whole-piece render in loudness and sound but not sample
for sample (the reverb's modulation restarts per window). The loudness gain comes from an offline render
(`stats.normDb`). The studio streams concert pieces and switches looping cues to full renders on a bar line.
