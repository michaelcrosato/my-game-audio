# my-game-audio next to the other renderers

An agent that has a piece of sheet music can turn it into sound in more than one way: a notation program (MuseScore),
a toolchain that ends in a MIDI file (music21's MIDI writer, or the score written as LilyPond, Humdrum, ABC or MML
and compiled by LilyPond, Verovio, abc2midi or sakuramml), a SoundFont player (FluidSynth, TiMidity++), a browser
library (Tone.js, abcjs, alphaTab, PicoAudio.js) or the Web Audio API by hand. This folder feeds the same
public-domain scores to all of them and to my-game-audio, cuts the same excerpt from each render, matches the
excerpts in loudness and measures them the same way. The studio page's Compare view (`web/`, `npm run page`) plays
them side by side, or blind, and shows my-game-audio version by version: each engine version measured stays in
`compare/history.json` with its numbers and its clips' names.

```sh
npm run compare                                   # setup, inputs, render, measure, page: about 40 minutes on 4 cores
npm run compare -- setup                          # what is installed and what is missing; the browser libraries
npm run compare -- inputs                         # each piece as MIDI, ABC, LilyPond, Humdrum and MML: about 2 minutes
npm run compare -- render [PIECE...] [--only ID,ID]   # out/compare/raw/PIECE.ID.wav
npm run compare -- measure [--no-score]           # the excerpts, the ears, Audiobox; results.json and the table below
npm run compare -- page                           # the clips as MP3s, then the studio page: its Compare view
npm run compare -- audits [--from FILE]           # listening rounds from the page: compare/audits.json, the section below
```

A fresh checkout contains the scores and rankings. The studio enables each clip it finds under
`out/compare/web/` and enables a piece's blind test once all its clips are available.
`npm run compare -- page` encodes existing measured excerpts. To create the excerpts first, follow the
setup, inputs, render and measure steps above. The table records the version that was measured.

## What we found

<!-- compare:finding -->
**On the Moonlight Sonata, my-game-audio places eighth of sixteen for enjoyment, at 7.13, within 0.08 of the three
above it.** Four renderers that play a recorded grand piano lead: Tone.js's Sampler on the Salamander piano 7.57,
MuseScore 3 7.55, FluidSynth on the full Salamander SoundFont 7.55, TiMidity++ on FreePats 7.44. Then comes
FluidR3_GM's piano, whichever toolchain wrote its MIDI (MuseScore's 7.21, sakuramml's 7.21, LilyPond's 7.19,
abc2midi's 7.08, music21's 7.03, Verovio's 7.02), level with my-game-audio and abcjs (7.10). Behind: a piano made by
hand in the browser (the Web Audio API, 6.57) and alphaTab on its 1.4 MB SoundFont (6.32); far behind,
PicoAudio.js's plain waveforms (4.95) and Tone.js's PolySynth (4.83). my-game-audio's production quality, 7.90, sits
among the sampled pianos' (7.79 to 8.06; alphaTab's 7.52).

**On the Fifth Symphony, it places fourth of fifteen, at 7.00,** behind Tone.js's Sampler on recorded orchestral
samples (7.49, though it has no oboe, viola or timpani of its own), LilyPond's MIDI on FluidR3_GM (7.29) and MuseScore
3 (7.17), and ahead of Verovio's MIDI (6.95), FluidSynth on MuseScore's MIDI and on abc2midi's (6.90 each), abcjs
(6.83), music21's MIDI (6.72), sakuramml's (6.62), the two browser synths (6.61, 6.60), alphaTab (6.53), TiMidity++
(6.42) and PicoAudio.js (5.20, with the only clicks of any row: 7). Its production quality, 7.92, is the highest of
the eighteen rows.

**The notation matters less than what plays it.** music21, LilyPond, Humdrum, ABC and MML each end as a MIDI file.
Played by FluidSynth on the same FluidR3_GM SoundFont, the MIDI files of MuseScore, music21, LilyPond, Verovio,
abc2midi and sakuramml score within 0.19 of each other on the piano (7.02 to 7.21); the two that drop the sustain
pedal, Verovio's and music21's, score lowest (7.02, 7.03). On the orchestra they spread from 6.62 to 7.29, because
each toolchain writes its own balance: LilyPond's default instrument equalizer gives the violins velocities up to 127
and the woodwinds at most 60 to 70% of that; Verovio plays every note at velocity 90; MuseScore sets each part's
volume, pan and reverb. Which of these makes LilyPond's 0.39 over MuseScore's MIDI is not measured. Played instead by
PicoAudio.js, on a plain waveform per instrument family, the same MML scores 4.95 and 5.20.

**The format my-game-audio reads barely matters, unless the converter drops marks.** From MuseScore's MIDI, the ABC
or Verovio's Humdrum, my-game-audio scores within 0.12 of its MusicXML render on the Fifth (7.12, 7.09, 7.02), and
from the MIDI or the ABC on the Moonlight (7.15, 7.22). From the Humdrum the Moonlight scores 6.74: Verovio's
converter writes no pedal marks, so the arpeggios play dry. With the kern importer's `pedal: 'bass'` (the pedal
changed at each new bass note) the same Humdrum scores 7.18 (measured once; not a row).

**What each one costs.** my-game-audio carries no recorded sound (0 bytes, where the sampled renderers load 1.4 MB
(alphaTab's SoundFont) to 1.27 GB), reads MusicXML, MIDI, ABC and Humdrum alike, and runs in Node and in browsers. It
is not the fastest: 16 times real time on the piano and 4.2 times on the orchestra, on four cores. FluidSynth and
TiMidity++ run 51 to 123 times real time on one core, music21's MIDI on FluidSynth 46 to 128 (music21 itself takes
1.4 s to write the Moonlight's MIDI and 34 s the Fifth's, in `inputs`), Verovio then FluidSynth 26 to 106, abc2midi
then FluidSynth 54 to 94, sakuramml then FluidSynth 51 to 79, alphaTab 43 in the browser, MuseScore 3 16 to 21 and
LilyPond 7.4 to 23 (most of it LilyPond compiling the score). On the orchestra Tone.js falls below real time (0.3
times for the PolySynth, 0.7 for the Sampler), and so do the Web Audio API by hand and PicoAudio.js (0.3).

**Read it as a ranking, not a verdict.** Audiobox Aesthetics is a learned model, and differences under about 0.1 are
noise to it (`npm run take` treats them so). Three gaps above my-game-audio are larger than that: the four leading
sampled pianos score 0.31 to 0.44 above my-game-audio's synthesized one, and on the orchestra recorded samples score
0.49 above it and LilyPond's MIDI on FluidR3_GM 0.29. Listen blind on the page before trusting any of them.
<!-- /compare:finding -->

## What listeners picked

The page's blind test is a listening test: a listener gives every clip a thumb up or down, the downs drop out and
the ups come back shuffled under new letters until one is left, with words for why, as `compare/LISTENING.md` asks;
the test is saved with the page. How far each clip got makes the same marks as a round on paper (Good, Better ranked,
or neither). The rounds come out with the artifact tools' `db_list` (collection `audits`, as a file) and go in with
`npm run compare -- audits --from FILE`, which writes `compare/audits.json` and this section.

<!-- compare:audits -->
2 rounds by 1 listener (2 entered from paper), 2026-12-08.
A round is one listener judging every row of one piece blind, as compare/LISTENING.md asks: Better (ranked), Good, or
no mark for not good; or, on the page, thumbs up or down in a knockout, where the last row standing and any row kept
two rounds or more count as Better, ranked by how far each got, a row kept one round as Good, and one out in the first
as not good. A row's points are Better 2, Good 1 and not good 0, the mean over the rounds that heard it; rows level on
points follow the listener's own ranking, then the model's. The model is Audiobox's enjoyment (CE). A place is one
plus the rows above it.

**Moonlight Sonata, I. Adagio sostenuto**: 1 round by 1 listener. Listeners' points against the model's enjoyment:
Spearman's rho 0.13 over 19 rows.

| Renderer | Points | Marks | Words | Place, listeners | Place, model (CE) |
| --- | --- | --- | --- | --- | --- |
| TiMidity++ + FreePats | 2.00 | 1 better (rank 1) | - | 1 | 4 (7.44) |
| MuseScore 3 | 1.00 | 1 good | - | 2 | 2 (7.55) |
| LilyPond + FluidSynth | 1.00 | 1 good | - | 2 | 8 (7.19) |
| my-game-audio, from the MIDI | 1.00 | 1 good | - | 2 | 9 (7.15) |
| **my-game-audio** | 1.00 | 1 good | - | 2 | 10 (7.13) |
| my-game-audio, from the Humdrum | 1.00 | 1 good | - | 2 | 15 (6.74) |
| alphaTab | 1.00 | 1 good | - | 2 | 17 (6.32) |
| Tone.js Sampler | 0.00 | 1 not good | - | 8 | 1 (7.57) |
| FluidSynth + Salamander Grand Piano | 0.00 | 1 not good | - | 8 | 2 (7.55) |
| my-game-audio, from the ABC | 0.00 | 1 not good | - | 8 | 5 (7.22) |
| FluidSynth + FluidR3_GM | 0.00 | 1 not good | - | 8 | 6 (7.21) |
| sakuramml + FluidSynth | 0.00 | 1 not good | - | 8 | 6 (7.21) |
| abcjs | 0.00 | 1 not good | - | 8 | 11 (7.10) |
| abc2midi + FluidSynth | 0.00 | 1 not good | - | 8 | 12 (7.08) |
| music21 + FluidSynth | 0.00 | 1 not good | - | 8 | 13 (7.03) |
| Verovio + FluidSynth | 0.00 | 1 not good | - | 8 | 14 (7.02) |
| Web Audio API by hand | 0.00 | 1 not good | - | 8 | 16 (6.57) |
| sakuramml + PicoAudio.js | 0.00 | 1 not good | - | 8 | 18 (4.95) |
| Tone.js PolySynth | 0.00 | 1 not good | - | 8 | 19 (4.83) |

- Listeners' top three: TiMidity++ + FreePats; MuseScore 3; LilyPond + FluidSynth. The model's: Tone.js Sampler;
  MuseScore 3; FluidSynth + Salamander Grand Piano. In both: MuseScore 3.
- Listeners and the model agree on 11 of 19 rows: liked (a point or more) and in the model's top half, or not liked
  and in its bottom half.
- Listeners liked, the model places in its bottom half: alphaTab (17); my-game-audio, from the Humdrum (15);
  my-game-audio (10).
- The model places in its top half, listeners did not like: Tone.js Sampler (1); FluidSynth + Salamander Grand Piano
  (2); my-game-audio, from the ABC (5); FluidSynth + FluidR3_GM (6); sakuramml + FluidSynth (6).
- my-game-audio: from the MIDI 1.00 points, place 2 for listeners and 9 for the model; from the MusicXML 1.00 points,
  place 2 for listeners and 10 for the model; from the Humdrum 1.00 points, place 2 for listeners and 15 for the
  model; from the ABC 0.00 points, place 8 for listeners and 5 for the model.

**Symphony No. 5 in C minor, I. Allegro con brio**: 1 round by 1 listener. Listeners' points against the model's
enjoyment: Spearman's rho 0.07 over 18 rows.

| Renderer | Points | Marks | Words | Place, listeners | Place, model (CE) |
| --- | --- | --- | --- | --- | --- |
| Tone.js Sampler | 2.00 | 1 better (rank 1) | - | 1 | 1 (7.49) |
| Tone.js PolySynth | 2.00 | 1 better (rank 2) | Game-like | 1 | 15 (6.60) |
| abc2midi + FluidSynth | 2.00 | 1 better (rank 3) | - | 1 | 9 (6.90) |
| Web Audio API by hand | 2.00 | 1 better (rank 4) | - | 1 | 14 (6.61) |
| my-game-audio, from the MIDI | 1.00 | 1 good | - | 5 | 4 (7.12) |
| **my-game-audio** | 1.00 | 1 good | - | 5 | 7 (7.00) |
| Verovio + FluidSynth | 1.00 | 1 good | - | 5 | 8 (6.95) |
| FluidSynth + FluidR3_GM | 1.00 | 1 good | - | 5 | 9 (6.90) |
| music21 + FluidSynth | 1.00 | 1 good | - | 5 | 12 (6.72) |
| LilyPond + FluidSynth | 0.00 | 1 not good | - | 10 | 2 (7.29) |
| MuseScore 3 | 0.00 | 1 not good | - | 10 | 3 (7.17) |
| my-game-audio, from the ABC | 0.00 | 1 not good | - | 10 | 5 (7.09) |
| my-game-audio, from the Humdrum | 0.00 | 1 not good | - | 10 | 6 (7.02) |
| abcjs | 0.00 | 1 not good | - | 10 | 11 (6.83) |
| sakuramml + FluidSynth | 0.00 | 1 not good | - | 10 | 13 (6.62) |
| alphaTab | 0.00 | 1 not good | - | 10 | 16 (6.53) |
| TiMidity++ + FreePats | 0.00 | 1 not good | - | 10 | 17 (6.42) |
| sakuramml + PicoAudio.js | 0.00 | 1 not good | - | 10 | 18 (5.20) |

- Listeners' top three: Tone.js Sampler; Tone.js PolySynth; abc2midi + FluidSynth. The model's: Tone.js Sampler;
  LilyPond + FluidSynth; MuseScore 3. In both: Tone.js Sampler.
- Listeners and the model agree on 11 of 18 rows: liked (a point or more) and in the model's top half, or not liked
  and in its bottom half.
- Listeners liked, the model places in its bottom half: Tone.js PolySynth (15); Web Audio API by hand (14); music21 +
  FluidSynth (12).
- The model places in its top half, listeners did not like: LilyPond + FluidSynth (2); MuseScore 3 (3);
  my-game-audio, from the ABC (5); my-game-audio, from the Humdrum (6).
- my-game-audio: from the MIDI 1.00 points, place 5 for listeners and 4 for the model; from the MusicXML 1.00 points,
  place 5 for listeners and 7 for the model; from the ABC 0.00 points, place 10 for listeners and 5 for the model;
  from the Humdrum 0.00 points, place 10 for listeners and 6 for the model.

With fewer than three rounds a piece this is an anecdote, not a measurement: one round moves a row by up to two
points. Read the agreement once each piece has three rounds or more, from more than one listener.
<!-- /compare:audits -->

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

- **The MusicXML itself**: my-game-audio, MuseScore 3 and alphaTab.
- **A MIDI file**: MuseScore 3 exports it from the MusicXML (`mscore3 -o score.mid`), with its tempo, velocities
  (27 levels in the Moonlight, 47 in the Fifth), sustain pedal, and each part's volume and pan. Past 16 parts
  MuseScore puts the rest on a second MIDI port with the same channel numbers; `inputs` gives each General MIDI
  program its own channel instead, so the file plays alike in players that read ports and players that do not.
- **A MIDI file from music21**: `tools/mxl2mid.py` asks music21 10.5.2 for it the way an agent would,
  `converter.parse(score).write('midi')`, and FluidSynth plays it on FluidR3_GM. That one line plays other music than
  the score's in three ways, each put right: it writes transposing parts at written pitch (the Fifth's clarinets a
  tone high, its horns a major sixth high, its double basses an octave high), so the score goes to sounding pitch
  first; where two tempo marks share a moment it plays the first (the Moonlight's stray 450, ten times its printed
  45), so only the later one is kept; and it puts parts with different programs on one channel (the Fifth's flutes,
  violins and cellos), so `inputs` gives each program a channel of its own, as for MuseScore's MIDI. The rest is
  music21's: repeats written out, dynamics as velocity, no sustain pedal and no articulations.
- **ABC**: `tools/mxl2abc.py` writes it from the MusicXML with music21, at sounding pitch, with the dynamics, the
  sustain pedal, articulations, ties, grace notes and tempo marks. It writes as many bars as the excerpt needs (24
  of the Moonlight, 220 of the Fifth), since abcjs renders a whole tune before it plays any of it.
- **ABC for abc2midi**: abc2midi 4.88 (Ubuntu's `abcmidi`, 2024-02-22) compiles the same bars to a MIDI file, which
  FluidSynth plays on FluidR3_GM. It reads stricter ABC than abcjs, so `mxl2abc.py --abc2midi` writes three things
  differently. abc2midi refuses a unit note length that is not a power of two (the plain ABC's `L:1/48` for the
  Moonlight's triplets: it falls back to its default and plays every bar six times too long) and lengths such as 4/3,
  so the Moonlight is written in sixteenths with its triplets as tuplets (`(3:2:3`). Past 16 voices it stops
  with "Channel limit exceeded" and drops the rest (the Fifth's cellos and basses), so each program gets a channel of
  its own (`%%MIDI channel`). And it plays every note under a fermata twice as long, which puts the parts out of step
  (over the Fifth's 220 bars the first violins end two quarters behind the rest and the second bassoon two ahead),
  so it runs with `-NFER`, which ignores fermatas. It plays the dynamics (velocities 35 to 120 on the Fifth) and the
  sustain pedal, and where the ABC has no dynamics, as in the Moonlight's first 24 bars, it accents the beats itself
  (velocity 105 on the first note of a bar, 95 on its third beat, 80 on the rest).
- **LilyPond**: `musicxml2ly -m` (LilyPond 2.24.3) writes it from the MusicXML, with a MIDI score that writes the
  repeats out and plays the articulations (LilyPond's `articulate.ly`); `lilypond` compiles that to a MIDI file,
  which FluidSynth plays on FluidR3_GM. Three things musicxml2ly writes would play other music than the score's, and
  `inputs` puts them right (`fixLilypond`): its MIDI score lists the staves one after another, so the Fifth's 18
  staves would play in turn (they go side by side); it writes the dashed line after a cresc. as a trill span, which
  the articulate script plays as a trill as long as the line (the spans go; the score's trill marks stay); and it
  names the horns' MIDI instrument "acoustic grand" (they get LilyPond's name for the score's program). LilyPond gives
  each staff a channel and, past 16 staves, deals the channels out again: on the Fifth 3 channels carried two
  programs, and there each program gets a channel of its own, as for MuseScore's MIDI. It sends the pedal to the
  staff that carries the mark: on the Moonlight the left hand's channel, so the right hand plays without it.
- **Humdrum**: Verovio 6.4.1 (`tools/kern_verovio.py`, Python) converts the MusicXML to `**kern` and plays that to a
  MIDI file, which FluidSynth plays on FluidR3_GM. Its converter writes no tempo where the score marks a half note
  (the Fifth's half = 108), so `kern_verovio.py` adds the score's (`*MM216`); it writes no pedal marks. Its MIDI puts
  every staff on the first channel with no program (it reads only Humdrum's instrument codes, which the converted
  score lacks) and plays every note at velocity 90: each staff gets its part's program from the score, on a channel
  of its own. my-game-audio reads the same `**kern` file.
- **MML**: `tools/mxl2mml.py` writes Music Macro Language from the MusicXML with music21, in the dialect of the
  Sakura compiler: a track per staff and voice, each General MIDI program on a channel of its own, the dynamics as
  velocity, accents, staccatos and tenutos, ties, the sustain pedal and tempo marks; as in the ABC, no hairpins, slurs,
  fermatas or grace notes, and trills and tremolos (the timpani's rolls) play their main notes. sakuramml 0.2.3 (the
  compiler as WebAssembly, run in the browser page) compiles it to a MIDI file, which FluidSynth plays on FluidR3_GM
  (`sakuramml`) and PicoAudio.js 1.1.2, a browser MIDI player, plays on its own synthesis (`picoaudio`): a square,
  triangle, sawtooth or sine wave per instrument family, and noise for drums. PicoAudio.js plays in real time only;
  `tools/compare-web.mjs` hands it every note in an `OfflineAudioContext`.
- **alphaTab**: alphaTab 1.9.0, a browser library that engraves and plays notation and guitar tablature, reads the
  `.mxl` itself, writes its own MIDI and plays it on its synthesizer with the Sonivox SoundFont it ships (1.4 MB for
  all 128 General MIDI instruments; Apache 2.0), the smallest sound set here. `tools/compare-web.mjs` drives its
  low-level API in the page (`ScoreLoader`, `MidiFileGenerator`, `AlphaSynth.exportAudio`). It plays the Fifth's
  exposition repeat. Its MIDI has no sustain pedal and three or four velocities (31, 47, 95 and, on the Fifth, 111:
  pp, p, f and ff), so the Moonlight's arpeggios play dry and no crescendo grows.

my-game-audio plays four of these formats: MusicXML, MIDI, ABC and Humdrum. Its MIDI, ABC and Humdrum rows show what
each route costs. Every row plays the same notes in the same key: the pitch classes each excerpt sounds in its first
minute (a chroma, 60 Hz to 2 kHz) agree with my-game-audio's from the MusicXML at a cosine of 0.98 to 1.00 (the
table's Same notes column). The Key heard column is the ears' guess from the excerpt alone: they hear the Moonlight
(C sharp minor) as E major and the Fifth (C minor) as E flat major, the relative majors, and on five rows a
neighbouring key (B major, B minor, B flat major) whose pitch classes still agree at 0.98 or more.

| Renderer | Reads | Sound | What it needs |
| --- | --- | --- | --- |
| **my-game-audio** | MusicXML, ABC, MIDI, Humdrum | synthesis, no samples | this repository (Node 22) |
| MuseScore 3 (3.2.3) | MusicXML | MuseScore_General SoundFont (86 MB), its reverb | `apt install musescore3` |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | `apt install fluidsynth fluid-soundfont-gm` |
| FluidSynth + Salamander Grand Piano (piano only) | MIDI | a 1.27 GB piano SoundFont, 16 velocity layers | the SoundFont from freepats.zenvoid.org |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass from FluidR3_GM | `apt install timidity freepats` |
| music21 (10.5.2) + FluidSynth | MusicXML | its MIDI on FluidR3_GM (148 MB) | `pip install music21`, FluidSynth |
| LilyPond (2.24.3) + FluidSynth | LilyPond | its MIDI (the articulate script) on FluidR3_GM (148 MB) | `apt install lilypond`, FluidSynth |
| Verovio (6.4.1) + FluidSynth | Humdrum | its MIDI on FluidR3_GM (148 MB) | `pip install verovio`, FluidSynth |
| abc2midi (4.88) + FluidSynth | ABC | its MIDI on FluidR3_GM (148 MB) | `apt install abcmidi`, FluidSynth |
| sakuramml (0.2.3) + FluidSynth | MML | its MIDI on FluidR3_GM (148 MB) | a browser; `sakuramml`; FluidSynth |
| sakuramml + PicoAudio.js (1.1.2) | MML | synthesis: a plain waveform per instrument family, noise drums | a browser; `sakuramml`, `picoaudio` |
| alphaTab (1.9.0) | MusicXML | its synthesizer on the Sonivox SoundFont (1.4 MB) | a browser; `@coderline/alphatab` |
| Tone.js Sampler | MIDI | recorded samples by URL: Tone.js's Salamander piano, tonejs-instruments (no oboe, viola or timpani: a violin plays the viola, a clarinet the oboe, Tone.js's MembraneSynth the timpani) | a browser; `tone`, `@tonejs/midi` |
| Tone.js PolySynth | MIDI | `Tone.Synth` voices (triangle), as `@tonejs/midi`'s own example plays a file | a browser; `tone`, `@tonejs/midi` |
| Web Audio API by hand | MIDI | oscillators, filters and envelopes per instrument family, a convolution reverb | a browser |
| abcjs (6.7.3) | ABC | abcjs's per-note samples (FluidR3_GM, as MP3) | a browser; `abcjs` |

The browser renderers run in headless Chromium (Playwright) into an `OfflineAudioContext` (alphaTab into its own
exporter), from `tools/compare-web.mjs`, and the sakuramml compiler runs there too; the samples they fetch are kept in
`out/compare/cache/samples/`. The two by-hand rows (PolySynth, Web Audio API) are what an agent writes in a few
minutes when asked to play a MIDI file in a browser: a floor, not a ceiling.

## The measures

- **The ears** (`engine/ears.mjs`): loudness, true peak, clicks, the key heard, band balance; `checkAudio`'s
  warnings.
- **Audiobox Aesthetics** (`tools/aesthetics.py`, Meta's model, 1 to 10) on each excerpt's first minute: enjoyment
  (CE), production quality (PQ), complexity (PC), usefulness (CU). It is a learned model, good at ranking renders of
  the same notes, not a verdict: listen, and try the page's blind mode.

<!-- compare:results -->
**Moonlight Sonata, I. Adagio sostenuto** (Ludwig van Beethoven, piano): the first 90 s of each render,
matched in loudness.

| Renderer | Reads | Sound | Enjoyment | Quality | Complexity | Usefulness | Speed | Same notes | Clicks | Key heard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **my-game-audio** | MusicXML | synthesis, no samples | 7.13 | 7.90 | 2.62 | 7.61 | 16x | 1.00 | 0 | E major |
| my-game-audio, from the ABC | ABC | synthesis, no samples | 7.22 | 7.87 | 2.54 | 7.59 | 16x | 0.99 | 0 | E major |
| my-game-audio, from the MIDI | MIDI | synthesis, no samples | 7.15 | 7.85 | 2.58 | 7.58 | 16x | 1.00 | 0 | E major |
| my-game-audio, from the Humdrum | Humdrum | synthesis, no samples | 6.74 | 7.82 | 2.33 | 7.54 | 14x | 1.00 | 0 | E major |
| MuseScore 3 | MusicXML | MuseScore_General SoundFont (86 MB) and its reverb | 7.55 | 7.79 | 2.81 | 7.82 | 16x | 0.99 | 0 | B major |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | 7.21 | 8.06 | 3.25 | 7.59 | 93x | 0.98 | 0 | E major |
| FluidSynth + Salamander Grand Piano | MIDI | Salamander Grand Piano V3 SoundFont (1.27 GB, 16 velocity layers) | 7.55 | 7.92 | 2.88 | 7.79 | 62x | 0.98 | 0 | E major |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass, which FreePats lacks, from FluidR3_GM | 7.44 | 7.89 | 2.82 | 7.73 | 123x | 0.99 | 0 | E major |
| music21 + FluidSynth | MusicXML | music21's MIDI on the FluidR3_GM SoundFont (148 MB) | 7.03 | 8.03 | 3.04 | 7.63 | 128x | 0.99 | 0 | E major |
| LilyPond + FluidSynth | LilyPond | LilyPond's MIDI (its articulate script) on the FluidR3_GM SoundFont (148 MB) | 7.19 | 8.02 | 3.02 | 7.73 | 23x | 0.99 | 0 | E major |
| Verovio + FluidSynth | Humdrum | Verovio's MIDI on the FluidR3_GM SoundFont (148 MB) | 7.02 | 8.02 | 3.02 | 7.64 | 106x | 0.99 | 0 | E major |
| abc2midi + FluidSynth | ABC | abc2midi's MIDI on the FluidR3_GM SoundFont (148 MB) | 7.08 | 8.02 | 3.27 | 7.51 | 94x | 0.99 | 0 | E major |
| sakuramml + FluidSynth | MML | sakuramml's MIDI on the FluidR3_GM SoundFont (148 MB) | 7.21 | 8.06 | 3.28 | 7.61 | 79x | 0.98 | 0 | E major |
| sakuramml + PicoAudio.js | MML | synthesis: PicoAudio.js's plain waveforms (square, triangle, sawtooth, sine) and noise, playing sakuramml's MIDI | 4.95 | 6.95 | 3.50 | 6.73 | 3.8x | 1.00 | 0 | E major |
| alphaTab | MusicXML | alphaTab's synthesizer on its Sonivox SoundFont (1.4 MB) | 6.32 | 7.52 | 2.96 | 7.29 | 43x | 0.98 | 0 | E major |
| Tone.js Sampler | MIDI | recorded samples fetched by URL: Salamander piano (Tone.js), tonejs-instruments | 7.57 | 7.92 | 3.01 | 7.79 | 4.4x | 0.98 | 0 | B minor |
| Tone.js PolySynth | MIDI | synthesis: Tone.Synth voices (triangle) | 4.83 | 6.81 | 2.82 | 6.42 | 2.4x | 0.99 | 0 | E major |
| Web Audio API by hand | MIDI | synthesis: oscillators, filters, envelopes | 6.57 | 7.29 | 3.14 | 7.23 | 3.5x | 0.98 | 0 | E major |
| abcjs | ABC | abcjs soundfont: recorded samples fetched per note | 7.10 | 8.02 | 3.12 | 7.63 | 51x | 0.99 | 0 | E major |

**Symphony No. 5 in C minor, I. Allegro con brio** (Ludwig van Beethoven, orchestra): the first 90 s of each render,
matched in loudness.

| Renderer | Reads | Sound | Enjoyment | Quality | Complexity | Usefulness | Speed | Same notes | Clicks | Key heard |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **my-game-audio** | MusicXML | synthesis, no samples | 7.00 | 7.92 | 4.63 | 7.83 | 4.2x | 1.00 | 0 | Eb major |
| my-game-audio, from the ABC | ABC | synthesis, no samples | 7.09 | 7.89 | 4.87 | 7.85 | 4.6x | 1.00 | 0 | Eb major |
| my-game-audio, from the MIDI | MIDI | synthesis, no samples | 7.12 | 7.86 | 4.89 | 7.88 | 4.2x | 1.00 | 0 | Eb major |
| my-game-audio, from the Humdrum | Humdrum | synthesis, no samples | 7.02 | 7.82 | 4.69 | 7.81 | 4.1x | 1.00 | 0 | Eb major |
| MuseScore 3 | MusicXML | MuseScore_General SoundFont (86 MB) and its reverb | 7.17 | 7.76 | 5.06 | 7.70 | 21x | 0.99 | 0 | Bb major |
| FluidSynth + FluidR3_GM | MIDI | FluidR3_GM SoundFont (148 MB), default reverb and chorus | 6.90 | 7.70 | 5.03 | 7.57 | 51x | 0.98 | 0 | Bb major |
| TiMidity++ + FreePats | MIDI | FreePats patches; Ubuntu's config takes the viola and double bass, which FreePats lacks, from FluidR3_GM | 6.42 | 7.62 | 4.55 | 7.53 | 60x | 0.99 | 0 | Eb major |
| music21 + FluidSynth | MusicXML | music21's MIDI on the FluidR3_GM SoundFont (148 MB) | 6.72 | 7.63 | 4.89 | 7.48 | 46x | 0.98 | 0 | Eb major |
| LilyPond + FluidSynth | LilyPond | LilyPond's MIDI (its articulate script) on the FluidR3_GM SoundFont (148 MB) | 7.29 | 7.77 | 5.43 | 7.67 | 7.4x | 0.99 | 0 | Eb major |
| Verovio + FluidSynth | Humdrum | Verovio's MIDI on the FluidR3_GM SoundFont (148 MB) | 6.95 | 7.52 | 4.95 | 7.43 | 26x | 0.98 | 0 | Eb major |
| abc2midi + FluidSynth | ABC | abc2midi's MIDI on the FluidR3_GM SoundFont (148 MB) | 6.90 | 7.72 | 4.97 | 7.64 | 54x | 0.98 | 0 | Eb major |
| sakuramml + FluidSynth | MML | sakuramml's MIDI on the FluidR3_GM SoundFont (148 MB) | 6.62 | 7.57 | 4.94 | 7.46 | 51x | 0.98 | 0 | Eb major |
| sakuramml + PicoAudio.js | MML | synthesis: PicoAudio.js's plain waveforms (square, triangle, sawtooth, sine) and noise, playing sakuramml's MIDI | 5.20 | 7.26 | 3.61 | 7.02 | 0.3x | 0.99 | 7 | Eb major |
| alphaTab | MusicXML | alphaTab's synthesizer on its Sonivox SoundFont (1.4 MB) | 6.53 | 7.61 | 4.71 | 7.44 | 43x | 0.99 | 0 | Eb major |
| Tone.js Sampler | MIDI | recorded samples fetched by URL: Salamander piano (Tone.js), tonejs-instruments | 7.49 | 7.69 | 5.41 | 7.73 | 0.7x | 0.99 | 0 | Eb major |
| Tone.js PolySynth | MIDI | synthesis: Tone.Synth voices (triangle) | 6.60 | 7.84 | 3.76 | 7.84 | 0.3x | 0.99 | 0 | Eb major |
| Web Audio API by hand | MIDI | synthesis: oscillators, filters, envelopes | 6.61 | 7.73 | 4.14 | 7.59 | 0.3x | 0.99 | 0 | Eb major |
| abcjs | ABC | abcjs soundfont: recorded samples fetched per note | 6.83 | 7.64 | 4.77 | 7.52 | 4.5x | 0.98 | 0 | Bb major |
<!-- /compare:results -->

## Not compared, and why

- **MuseScore 4 with Muse Sounds**, the best free notation playback: it comes as an AppImage with a separate sound
  library, and this machine runs no downloaded program. MuseScore 3 from Ubuntu stands in for MuseScore.
- **Commercial playback** (NotePerformer, Dorico, Sibelius, sample libraries): not free.
- **Humdrum Extras' `hum2mid`** (C++, built from source; this machine runs no downloaded program) and **other MML
  dialects** (each tied to its compiler, and often to one sound chip): not run. The six MIDI writers above
  (MuseScore, music21, LilyPond, Verovio, abc2midi, sakuramml) score within 0.19 of each other on the piano on one
  SoundFont, and 0.67 apart on the orchestra, where each writes its own balance.
- **Other browser players** (Magenta's html-midi-player, MIDI.js, WebAudioFont, and SoundFont synthesizers such as
  SpessaSynth or js-synthesizer, FluidSynth compiled to WebAssembly): not run. Each plays MIDI on recorded samples, as
  the Tone.js Sampler, abcjs and alphaTab rows do, or on a SoundFont, as FluidSynth does.
- **A recording of people playing it**: the public-domain Musopen recordings are on Wikimedia Commons, which refused
  this machine (HTTP 429), and the Internet Archive's public-domain uploads of these movements are a school concert,
  another movement or of unknown origin. Put one at `ref/compare/PIECE.ogg` (git ignores `ref/`) and `measure` scores
  it as the last row, for reference; it is never committed or put on the page.

Nothing here is committed but the scores, the numbers and the tools: renders, samples, SoundFonts and recordings
stay in `out/` and `ref/` (CLAUDE.md, rule 1).
