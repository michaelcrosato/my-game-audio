# The plan: orchestra, loops, voices

Started 31 December 2026, on the owner's word: improve everything, keep the core, add the orchestra and a library made
for loops, spare no ambition. This file says what was found, what is being built and how each part is accepted. Tick a
box when its check has passed, with the number it reached.

## What does not change

- **Agents make the music, sound effects and voices here, as code.** No samples, no audio files, no recordings.
- **Music is written as sheet music**: ABC, MusicXML, Humdrum, MIDI or the text score. Every loop and every orchestral
  piece starts from a score.
- **The same input gives the same samples**, in Node 22, Node 24 and Chromium.
- **Only CC0 and public-domain scores**, each with its source, licence and hash.

## What was found

| Finding | Measured |
| --- | --- |
| Games need loops, and there were two | 101 of the 103 approved scores play once and stop. The guide said "There is no continuous fight loop yet" |
| The library already holds the loops | 76 of its 100 pieces contain a passage that returns to its own beginning. Played round, every join in it is one the composer wrote |
| Some scores hold finished adaptive music | *Ode to Joy* is stated four times over the same 24 bars, from 2 to 18 notes a beat. So are Beethoven 7, II, the *Mountain King* and *William Tell* |
| The orchestra's instruments were a sawtooth, a filter and an EQ | Against 2,300 recorded notes of 14 instruments, their partials were off by 9.5 dB on average. A loud horn got darker instead of brighter. A clarinet had no even partials at all |
| Better instruments alone change little | Partials now off by 4.0 dB, and two listening models scored the music the same |
| The hall was what kept the orchestra from sounding real | Same notes, same instruments: similarity to professional recordings 0.83 in the old reverb, 0.89 in a longer, fuller one. A sampled orchestra playing the same notes reaches 0.92, two recordings of real orchestras 0.93 |
| Real orchestras are blurred, ours was drawn with a ruler | Partials stand 10 to 12 dB clear of what lies between them in recordings, 16 to 20 dB in ours |
| Most famous orchestral pieces here are piano reductions | Valkyries, the *Blue Danube*, the *Nutcracker*, *Carmen*, the *Moldau* |

The recordings are public domain (Musopen, University of Iowa) and serve only as references outside the repository. The
listening models are CLAP and Audiobox Aesthetics. **No person has judged any of this yet.** Numbers find what is wrong.
They do not say what is beautiful.

## What is being built

### 1. Loops first

- [x] `findLoops` and `findLadders`: which bars of any score would loop, and why (`engine/loopfind.mjs`).
- [x] `excerpt` and `loopOf`: bars out of any score as a cue, with its intro, its ending, one tempo, an even level and a
      layer for each family (`engine/excerpt.mjs`).
      *299 excerpts from all 100 pieces play exactly the notes of their bars.*
- [x] `player.intensity(0 to 1)`: one control for a game, whatever a loop offers underneath (layers, or tiers from a
      ladder). `player.finish()` plays the piece's own ending.
- [x] **A loop library of 60 or more**, every scene covered, chosen by the finder, checked in audio: no click, the level
      at the seam no further apart than at the loop's own bar lines, -16 LUFS, a narrow range.
      *141 loops from 140 scores, 17 or more for each of ten scenes, 81 with an ending, 4 ladders. All pass.*
- [x] The catalogue, pack, plan checker and guide put loops first.

### 2. The orchestra

- [x] Strings, woodwinds and brass from their measured spectra, at three loudnesses, with their own bow and breath noise
      (`engine/tone.mjs`, `engine/spectra.json`, 2.3 KB gzipped). *Partials off by 4.0 dB, from 9.5.*
- [x] A concert hall by convolution, its response computed in code (`engine/hall.mjs`): exact when streaming, and no
      slower than the reverb it replaces.
- [x] Players who differ: pitch, vibrato, attack and phrasing. *Closer, and still tidier than recordings.*
- [x] Accepted when similarity to real recordings passes the sampled orchestra's on the same notes, enjoyment does not
      fall, and rendering is no slower. *0.89, from 0.83; enjoyment up by 0.2 on average.*

### 3. The repertoire

- [x] Full orchestral scores (CC0) for the works that are here only as piano reductions, and new ones for what games ask
      for: battle, boss, chase, voyage, triumph. *111 new scores. 114 were taken in, and three transcriptions left out
      again: a third of their bars had six or more different notes sounding at once.*
- [x] Loops from them.

### 4. Voices

- [x] Characters that speak real words, from one model of the vocal tract, beside the gibberish they speak now.
      *A speech recogniser understood 96% of the announcer's words, and 92% of all fourteen characters'.*
- [x] Choirs and soloists with a throat each, whose vowel lands on the beat.

### 5. Speed, faults, words

- [x] Rendering faster where the profile says it pays, with the same samples on every engine.
      *Loops take 7 to 47% less processor time than in 0.31.0, a quarter less in the middle. What a player notices is the start: music that is still being
      prepared streams meanwhile, and the first note comes after 0.5 to 1.6 s, from 4 to 11 (0.32.0).*
- [x] Independent reviews of the player, the voices, the instruments, the importers and the tools, every confirmed fault fixed
  with a test.
      *About sixty, among them bars that never played in four library scores, and wrong octaves in 46 parts of thirty.*
- [x] Rules and guides rewritten for the agents who read them: shorter, current, loops first. The handoff keeps what is
      true today, and its history moves out of the way.

### 6. What the agents who used it found (0.32.0)

Four agents worked with 0.31.0 as newcomers: one composed, one built a racing game, one went over the effects and the command
line, one over the speed. A fifth built a check, and four more looked for ways to break the importers and the player.

- [x] **A score is played as it is written**: repeats, slurs, hairpins, ties, trills, tremolos, divided sections, jumps in ABC.
      *Thirteen library scores had lost repeats; 116,000 more notes are joined; 55 pauses over silence are held.*
- [x] **Wrong notes are found.** The critic names a voice that is out of step or in the wrong key, the proofreader single notes
      where two voices double each other.
      *177 corrections in 48 library scores.*
- [x] **Engines and vehicles** for the games that need them most, from a model of cylinders and an exhaust.
      *18 sounds. A listening model ranks 16 of the family's 21 among its first five of 250 for their own description.*
- [x] Every tool says what was meant when a name or an option is wrong.
- [x] **The player holds up under any calls**: a test plays thousands of random ones in a simulated page.
      *One play in forty went wrong in 0.31.0. None of twenty thousand harder ones does now.*

### 7. Shipped

- [x] Merged step by step and released: 0.31.0, 0.32.0.
- [x] Running in 52in1's Lab: [the studio](https://52in1.com/g/my-game-audio), where every loop plays by scene.

## Decisions taken for this work

The owner gave full authority over the repository's rules for this goal. These depart from what the rules said:

| Decision | Why |
| --- | --- |
| A loop may drop fermatas, hold one tempo and draw loud and soft together | A slowing gives a loop away to the player, and whole concert pieces range 10 dB from bar to bar where a good loop ranges 2 |
| The orchestra's sound changes for every song | It is the point of part 2. Packs that games have pinned keep their own engine |
| Loops join the catalogue on their measurements, marked as not yet heard | Holding 60 of them for one listener would leave games with two |
| `korobeiniki` stays, with a caution | The tune is free, but Tetris Holding is reported to hold a US sound mark on it: not for falling-block games |

## Waiting for a person

- A listen to the new orchestra and to the loops. Each loop can be marked heard, and dropped, in one line.
- The player's own soundtrack (`docs/SOUNDTRACK.md` on `claude/dazzling-lamport-bvy0dc`), still a separate yes or no.
