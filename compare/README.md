# my-game-audio next to the other renderers

An agent that has a piece of sheet music can turn it into sound in more than one way: a notation program
(MuseScore), a SoundFont player (FluidSynth, TiMidity++), a browser library (Tone.js, abcjs) or the Web Audio API by
hand. This folder feeds the same public-domain scores to all of them and to my-game-audio, cuts the same excerpt from
each render, matches the excerpts in loudness and measures them the same way. A page plays them side by side, or
blind.

```sh
npm run compare                                   # setup, inputs, render, measure, page: about 25 minutes on 4 cores
npm run compare -- setup                          # what is installed and what is missing; the browser libraries
npm run compare -- inputs                         # each piece's MIDI (MuseScore 3) and ABC (tools/mxl2abc.py)
npm run compare -- render [PIECE...] [--only ID,ID]   # out/compare/raw/PIECE.ID.wav
npm run compare -- measure [--no-score]           # the excerpts, the ears, Audiobox; results.json and the table below
npm run compare -- page                           # out/compare/index.html: listen side by side, or blind
```

## What we found

<!-- compare:finding -->
**On the Moonlight Sonata, my-game-audio places sixth of nine for enjoyment, at 7.13.** Four renderers that play a
recorded grand piano lead: Tone.js's Sampler on the Salamander piano 7.57, MuseScore 3 7.55, FluidSynth on the full
Salamander SoundFont 7.55, TiMidity++ on FreePats 7.44. my-game-audio is level with FluidR3_GM (7.21) and abcjs
(7.10), and far ahead of a piano made by hand in the browser (the Web Audio API 6.57, Tone.js's PolySynth 4.83). Its
production quality, 7.90, sits among the sampled pianos' (7.79 to 8.06).

**On the Fifth Symphony, it places third of eight, at 7.00,** behind Tone.js's Sampler on recorded orchestral samples
(7.49, though it has no oboe, viola or timpani of its own) and MuseScore 3 (7.17), and ahead of FluidSynth with
FluidR3_GM (6.90), abcjs (6.83), the two browser synths (6.61, 6.60) and TiMidity++ (6.42). Its production quality,
7.92, is the highest of the eight.

**The format it reads barely matters.** Read from MuseScore's MIDI file or from the ABC, my-game-audio scores within
0.12 of its MusicXML render (7.15 and 7.22 on the Moonlight, 7.12 and 7.09 on the Fifth). Both are a little above the
MusicXML, which reads more of the score's marks: worth a look.

**What each one costs.** my-game-audio carries no recorded sound (0 bytes, where the sampled renderers load 5.5 MB
(abcjs, for both pieces) to 1.27 GB), reads MusicXML, MIDI and ABC alike, and runs in Node and in browsers. It is not
the fastest: 16 times real time on the piano and 4.2 times on the orchestra, on four cores, where FluidSynth and
TiMidity++ run 51 to 123 times real time on one and MuseScore 3 16 to 21 times. On the orchestra Tone.js falls below
real time (0.3 times for the PolySynth, 0.7 for the Sampler), and so does the Web Audio API by hand (0.3).

**Read it as a ranking, not a verdict.** Audiobox Aesthetics is a learned model, and differences under about 0.1 are
noise to it (`npm run take` treats them so). Two gaps are larger than that: the four leading sampled pianos score
0.31 to 0.44 above my-game-audio's synthesized one, and recorded orchestral samples 0.49 above its orchestra. Listen
blind on the page before trusting either.
<!-- /compare:finding -->

## The pieces

- **Moonlight Sonata, I. Adagio sostenuto** (Beethoven, 1801), piano. A CC0 transcription from PDMX
  (`compare/scores/beethoven-moonlight-i.mxl`, the one `songs/beethoven_moonlight.mjs` was imported from). Its first
  tempo mark sounds at 450 before the printed quarter = 45; the importers here read 45.
- **Symphony No. 5, I. Allegro con brio** (Beethoven, 1808), orchestra in 18 parts: two each of flutes, oboes,
  clarinets, bassoons, horns and trumpets, timpani and five string parts. OpenScore's CC0 full score
  (`library/scores/beethoven-symphony-5-i.mxl`), the one the library plays.

`pieces.json` names each score's source, licence and SHA-256. Every render is cut to the same 90 seconds from its
first sound (above 1% of its peak), faded over the last 3 seconds, brought to -16 LUFS and limited at -1 dBTP, so
no renderer wins by being louder or by starting sooner.

## The renderers

Each renderer gets the score as the format it reads, so that every one plays the same notes:

- **The MusicXML itself**: my-game-audio and MuseScore 3.
- **A MIDI file**: MuseScore 3 exports it from the MusicXML (`mscore3 -o score.mid`), with its tempo, velocities
  (27 levels in the Moonlight, 47 in the Fifth), sustain pedal, and each part's volume and pan. Past 16 parts
  MuseScore puts the rest on a second MIDI port with the same channel numbers; `inputs` gives each General MIDI
  program its own channel instead, so the file plays alike in players that read ports and players that do not.
- **ABC**: `tools/mxl2abc.py` writes it from the MusicXML with music21, at sounding pitch, with the dynamics, the
  sustain pedal, articulations, ties, grace notes and tempo marks. It writes as many bars as the excerpt needs (24
  of the Moonlight, 220 of the Fifth), since abcjs renders a whole tune before it plays any of it.

my-game-audio plays all three formats; its MIDI and ABC rows show what the route costs. Checked once, on the
excerpts: the pitch classes each render sounds (a chroma of its first 30 seconds of the Moonlight, its first minute
of the Fifth, 60 Hz to 2 kHz) agree with my-game-audio's at a cosine of 0.96 to 1.00 (lowest for the PolySynth and
the Web Audio rows, whose plain waveforms carry other overtones), so every row plays the same notes in the same key.

| Renderer | Reads | Sound | What it needs |
| --- | --- | --- | --- |
| **my-game-audio** | MusicXML, ABC, MIDI | synthesis, no samples | this repository (Node 22) |
| MuseScore 3 (3.2.3) | MusicXML | MuseScore_General SoundFont (86 MB), its reverb | `apt install musescore3` |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | `apt install fluidsynth fluid-soundfont-gm` |
| FluidSynth + Salamander Grand Piano (piano only) | MIDI | a 1.27 GB piano SoundFont, 16 velocity layers | the SoundFont from freepats.zenvoid.org |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass from FluidR3_GM | `apt install timidity freepats` |
| Tone.js Sampler | MIDI | recorded samples by URL: Tone.js's Salamander piano, tonejs-instruments (no oboe, viola or timpani: a violin plays the viola, a clarinet the oboe, Tone.js's MembraneSynth the timpani) | a browser; `tone`, `@tonejs/midi` |
| Tone.js PolySynth | MIDI | `Tone.Synth` voices (triangle), as `@tonejs/midi`'s own example plays a file | a browser; `tone`, `@tonejs/midi` |
| Web Audio API by hand | MIDI | oscillators, filters and envelopes per instrument family, a convolution reverb | a browser |
| abcjs (6.7.3) | ABC | abcjs's per-note samples (FluidR3_GM, as MP3) | a browser; `abcjs` |

The browser renderers run in headless Chromium (Playwright) into an `OfflineAudioContext`, from
`tools/compare-web.mjs`; the samples they fetch are kept in `out/compare/cache/samples/`. The two by-hand rows
(PolySynth, Web Audio API) are what an agent writes in a few minutes when asked to play a MIDI file in a browser: a
floor, not a ceiling.

## The measures

- **The ears** (`engine/ears.mjs`): loudness, true peak, clicks, the key heard, band balance; `checkAudio`'s
  warnings.
- **Audiobox Aesthetics** (`tools/aesthetics.py`, Meta's model, 1 to 10) on each excerpt's first minute: enjoyment
  (CE), production quality (PQ), complexity (PC), usefulness (CU). It is a learned model, good at ranking renders of
  the same notes, not a verdict: listen, and try the page's blind mode.

<!-- compare:results -->
**Moonlight Sonata, I. Adagio sostenuto** (Ludwig van Beethoven, piano): the first 90 s of each render,
matched in loudness.

| Renderer | Reads | Sound | Enjoyment | Quality | Complexity | Usefulness | Speed | Clicks | Key heard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **my-game-audio** | MusicXML | synthesis, no samples | 7.13 | 7.90 | 2.62 | 7.61 | 16x | 0 | E major |
| my-game-audio, from the ABC | ABC | synthesis, no samples | 7.22 | 7.87 | 2.54 | 7.59 | 16x | 0 | E major |
| my-game-audio, from the MIDI | MIDI | synthesis, no samples | 7.15 | 7.85 | 2.58 | 7.58 | 16x | 0 | E major |
| MuseScore 3 | MusicXML | MuseScore_General SoundFont (86 MB) and its reverb | 7.55 | 7.79 | 2.81 | 7.82 | 16x | 0 | B major |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | 7.21 | 8.06 | 3.25 | 7.59 | 93x | 0 | E major |
| FluidSynth + Salamander Grand Piano | MIDI | Salamander Grand Piano V3 SoundFont (1.27 GB, 16 velocity layers) | 7.55 | 7.92 | 2.88 | 7.79 | 62x | 0 | E major |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass, which FreePats lacks, from FluidR3_GM | 7.44 | 7.89 | 2.82 | 7.73 | 123x | 0 | E major |
| Tone.js Sampler | MIDI | recorded samples fetched by URL: Salamander piano (Tone.js), tonejs-instruments | 7.57 | 7.92 | 3.01 | 7.79 | 4.4x | 0 | B minor |
| Tone.js PolySynth | MIDI | synthesis: Tone.Synth voices (triangle) | 4.83 | 6.81 | 2.82 | 6.42 | 2.4x | 0 | E major |
| Web Audio API by hand | MIDI | synthesis: oscillators, filters, envelopes | 6.57 | 7.29 | 3.14 | 7.23 | 3.5x | 0 | E major |
| abcjs | ABC | abcjs soundfont: recorded samples fetched per note | 7.10 | 8.02 | 3.12 | 7.63 | 51x | 0 | E major |

**Symphony No. 5 in C minor, I. Allegro con brio** (Ludwig van Beethoven, orchestra): the first 90 s of each render,
matched in loudness.

| Renderer | Reads | Sound | Enjoyment | Quality | Complexity | Usefulness | Speed | Clicks | Key heard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **my-game-audio** | MusicXML | synthesis, no samples | 7.00 | 7.92 | 4.63 | 7.83 | 4.2x | 0 | Eb major |
| my-game-audio, from the ABC | ABC | synthesis, no samples | 7.09 | 7.89 | 4.87 | 7.85 | 4.6x | 0 | Eb major |
| my-game-audio, from the MIDI | MIDI | synthesis, no samples | 7.12 | 7.86 | 4.89 | 7.88 | 4.2x | 0 | Eb major |
| MuseScore 3 | MusicXML | MuseScore_General SoundFont (86 MB) and its reverb | 7.17 | 7.76 | 5.06 | 7.70 | 21x | 0 | Bb major |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | 6.90 | 7.70 | 5.03 | 7.57 | 51x | 0 | Bb major |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass, which FreePats lacks, from FluidR3_GM | 6.42 | 7.62 | 4.55 | 7.53 | 60x | 0 | Eb major |
| Tone.js Sampler | MIDI | recorded samples fetched by URL: Salamander piano (Tone.js), tonejs-instruments | 7.49 | 7.69 | 5.41 | 7.73 | 0.7x | 0 | Eb major |
| Tone.js PolySynth | MIDI | synthesis: Tone.Synth voices (triangle) | 6.60 | 7.84 | 3.76 | 7.84 | 0.3x | 0 | Eb major |
| Web Audio API by hand | MIDI | synthesis: oscillators, filters, envelopes | 6.61 | 7.73 | 4.14 | 7.59 | 0.3x | 0 | Eb major |
| abcjs | ABC | abcjs soundfont: recorded samples fetched per note | 6.83 | 7.64 | 4.77 | 7.52 | 4.5x | 0 | Bb major |
<!-- /compare:results -->

## Not compared, and why

- **MuseScore 4 with Muse Sounds**, the best free notation playback: it comes as an AppImage with a separate sound
  library, and this machine runs no downloaded program. MuseScore 3 from Ubuntu stands in for MuseScore.
- **Commercial playback** (NotePerformer, Dorico, Sibelius, sample libraries): not free.
- **LilyPond, Humdrum, MML**: these are notations, not sound. LilyPond writes MIDI (`\midi`), Humdrum's tools write
  MIDI, and MML compilers write MIDI or chip music, so what they sound like is whichever row above plays that MIDI.
  my-game-audio reads Humdrum `**kern` itself.
- **A recording of people playing it**: the public-domain Musopen recordings are on Wikimedia Commons, which refused
  this machine (HTTP 429), and the Internet Archive's public-domain uploads of these movements are a school concert,
  another movement or of unknown origin. Put one at `ref/compare/PIECE.ogg` (git ignores `ref/`) and `measure` scores
  it as the last row, for reference; it is never committed or put on the page.

Nothing here is committed but the scores, the numbers and the tools: renders, samples, SoundFonts and recordings
stay in `out/` and `ref/` (CLAUDE.md, rule 1).
