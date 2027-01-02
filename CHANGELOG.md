# Changelog

All notable changes to my-game-audio. Versions follow [semantic versioning](https://semver.org): a change that
alters the rendered samples of existing songs bumps the version, says so here, and rewrites `test/golden.json`
(`npm run golden -- --write`).

## 0.32.1 (2027-01-01)

The studio works from the sofa, with a PS5's controller or a TV's remote alone, and a game's sound starts for whoever holds one.
No song, sound effect or voice sounds different. Nobody has tried it with a real DualSense or on a real TV yet: it was checked
with a made-up controller, a remote's keys, and the browsers that TVs of 2022 to 2025 have.

### The studio, with a controller or a remote

- **A controller** (a DualSense, or any pad the browser knows) does all that a mouse can, but for two things: opening a file, which
  needs the computer's own window, and following a link to another site, from where no button leads back. The D-pad or the left stick
  goes to the nearest control, Cross presses it, Circle closes, then goes to where the view begins, then to the view before. Square
  pauses, Triangle tunes the song in focus, L1 and R1 change the view, L2 and R2 turn a page, the right stick scrolls, Create
  searches. The buttons are drawn along the foot of the page, as PlayStation's shapes or Xbox's letters.
- **A TV's remote** does the same with its arrows, OK and Back, and with the keys for play, pause, stop, rewind, fast forward and
  channels where it has them (Samsung's, LG's and Fire TV's numbers for them).
- Cross or OK takes hold of a slider, and left and right move it. A list opens as one that a controller can work, and a field opens
  a keyboard on the screen, with the signs that ABC is written in, so a tune can be searched for or written from the sofa.
- From the start of every view, directions alone reach every control and come back from it: up to 596 of them, on the screens
  of a TV, a desktop and a phone.
- In 52in1 the studio keeps to its rules for a game's page: PS, and Create held with Options, open 52in1's bar and do
  nothing here, and a remote's Back leaves the studio only once there is nothing left to close or go back to.
- **Pause**, for everyone: a button beside Stop. And the button that plays a loop, a song or a piece stops it while it plays.

### On a TV, and on other slow devices

- **The studio and the engine run in the browsers of TVs from 2022 on** (Chromium 85). The studio did not start on those of 2022,
  and had lost its colours on all up to 2025.
- **An orchestra keeps up on a slow chip.** Where a stream's first two seconds take longer than two and a half to make, it begins
  again with three players to a section, which renders two to four times as fast, until the exact loop takes over with all of them.
  `createPlayer({ stream: 'light' })` begins so, as the studio does on a TV. With one processor core for the whole browser, *Open
  road* was silent for 12% of its first fourteen seconds and the *Brandenburg engine* for 13%. As on a TV, neither is now.
- In Tune, the level of each part has its slider again on a screen 701 to 1200 pixels wide. It had shrunk to a dot.

### Games

- **The sound wakes by itself** at the player's first tap, key or controller button. The guide's example called `unlock()`
  at a tap alone, and a game made after it stayed silent for a player with a controller or a remote. Calling it still does no harm.
  (Safari counts no controller's button: there it is the first tap or key.)
- `dist/` brings the few standard methods that a TV's browser lacks, and a test runs it without them.

## 0.32.0 (2027-01-01)

A score is played as it is written, music starts sooner, and a game has engines. Eight agents used and read the tools as
newcomers (one wrote music, one built a racing game, one went over the effects and the command line, one over the speed
work, and four looked for ways to break the importers and the player), and what they ran into is fixed here. Every song sounds a
little different or starts 10 ms sooner, and 105 of the 232 effects changed (the golden hashes say which). The characters' voices
play as before. No person has heard the changes yet.

### A score is played as it is written

- **Repeats.** The second pair of endings in a row was skipped, so thirteen of the library's 208 scores lost repeats:
  Für Elise (now 127 bars, was 113), The Blue Danube (562, was 448), Stars and Stripes (212, was 140), the Can-can, the
  Wedding March, the Waltz of the Flowers, Jingle Bells, movements of Beethoven's Third, Seventh and Ninth. Three endings in a
  row, endings for several times, and brackets drawn short, left open or without a number are read as a player reads them, and
  a repeat does not go back into the movement before. Four loops have new bar numbers and the same music.
- **Slurs** join every note after their first. Only their last note was joined: the library has 232,000 joined notes now,
  where it had 116,000. Dots and dashes under a slur set the notes apart.
- **Hairpins** begin and end where they are written, under one long note too. A crescendo to a sudden piano rises first, and
  one that nothing follows rises a level. (0.31.0 read dynamics within the bar, and made "p < | f" climb to mp and jump.)
  "cresc. - - -" is a hairpin, and one left open in a part no longer closes in the next.
- **Ties.** A tied chord is held, where it was struck again, and of a chord whose notes change, the tied ones are held and the
  others struck. A tie goes into the second ending as into the first, and back to where a repeat begins; what is held into a bar
  that a repeat comes back to is struck there. Rolls end where their
  marks end, and a tied cymbal rings on.
- **Trills** go to the next letter of the key, over their ties and as far as their line, with the accidental written over them,
  at about twelve notes a second whatever the tempo. Two-note tremolos alternate (1,243 of them in 22 scores were one chord).
  An ornament on a chord is its top note's, or each player's on a staff for two. It was left out.
- **A pause over a rest** holds the silence, where nobody plays: 55 of them in 33 library scores, as in *La donna è mobile* and
  before the bassoon in *The Sorcerer's Apprentice*.
- A harp glissando runs over the notes of its key, and one from a chord takes all its notes along. Small notes have the level of the note they lead to, and a run of thirty
  takes the time it needs.
- **Bars are settled across the parts**, so a part with its rests left out stays in step, and a bar that does not add up is
  named in a warning.
- **A section that divides shares its players** among its lines. Each line had the whole section.
- **The harp and plucked strings follow dynamics** (16 dB from pp to ff). They played everything alike.
- 6/8 is two beats and 2/2 two, for the critic, for `onBeat` and in MIDI files.
- A note keeps its own level to its end. One that ended where a louder mark began burst out in its last 15 ms, 5 to 17 dB louder.
- A syllable held over several notes closes on the last of them, and timpani are damped where their note ends and nothing follows.
- A pedal that nobody lifts comes up with the last bar, and one that is lifted at a repeat's bar line comes up each time round. The
  Wedding March rang on for twenty seconds.
- Bars before the first chord symbol have no chord, and neither have those under `N.C.`: the accompaniment played C major.
- A key that two voices of a keyboard, harp or guitar part share is struck once, by the longer of them. It was struck twice at
  once, and louder (1,500 times in 28 library scores).

### Wrong notes in the library's scores

Volunteers type these scores, and slips come with that. Two new checks (below) went through all 211, and what the rest of the
orchestra proves wrong is corrected at import: **177 corrections in 48 scores**. The files stay as they came. What was
doubtful was left alone, since Bach and Beethoven meant most of their clashes.

- Parts in the wrong key: the horns in the slow movement of Beethoven's Eighth (a fifth too high), the trumpets in the *Eroica*'s
  scherzo (a fourth too low), the second trumpet and the glockenspiel of the Tarantella.
- Passages: the horns of the *Barber of Seville* overture miss a change of crook for 48 bars. The bass clarinet in *Snowflakes*,
  timpani and a horn in *The Sorcerer's Apprentice*, the third horn of the *Eroica*'s funeral march, a flute in *William Tell*.
- Single notes, most of them an accidental that one voice lost: an oboe on D where nine instruments rise to D sharp (Brahms's
  Fourth), violins that miss a chromatic step of *The Blue Danube*, the timpani's F sharps in the *Unfinished*.
- `songs/beethoven_moonlight.mjs` follows its score: pp where it had mf, and E, not F sharp, in bar 48.

### ABC

- `!D.C.!`, `!D.S.!`, `!fine!`, `!segno!`, `!coda!` and `!dacoda!`, and the words for them (`"^D.C. al Fine"`), are played. They were
  passed over in silence. So are `|1-3`, `|1,3` and `|::` ... `::|` for three times, and a section with no `|:` begins at
  the last double bar line.
- **`!breath!c` is a breath after c**, as the ABC standard has it. It was one before it. Move the mark one note to the left in
  older tunes.
- `!trill^!`, `!trill=!`, `!trill_!` (and for the other ornaments), `!trill(!`, `!turnx!`, `!fp!` and the other accents, `&` for a second
  line in a bar, `X` rests, `U:` signs, `I:` and `+:` lines, and what a file header sets for all its tunes.
- `transpose=`, `octave=` and a clef with an 8 say where a voice sounds. `%%intensity`, `%%tiers` and `%%ending` give a loop its
  strengths and its ending.
- Marks on the second note of a tie (a pause, a breath, a trill, a slide), and an accidental that a tie carries over the bar line.
  `c>d` after a tie or a rest takes its dot from the right note. G sharp, D sharp and A sharp minor have their sharps.
- Meters such as `(3+2)/8` are read. An unreadable one hung every tool, and is now 4/4 with a warning. So is every mark,
  line and voice that is not read: music after a blank line (which is read on), a voice without any, a part that `P:` leaves out, a
  key nobody knows, a D.S. without its sign.

### In a game

- **Music starts sooner.** A loop that is being prepared streams meanwhile: in a game that prepared its title music at load,
  the first note came 10 to 14 seconds after the click, and now comes after one or two. A scene's music no longer queues
  behind renders for the scene before. On an idle page, prepared a second before the click, `pit-lane` starts after 0.5 s (was 4.0)
  and `open-road` after 1.6 (was 8.4); not prepared at all, after 0.5 (was 0.8) and 1.9 (was 2.5). Four shared 2.3 GHz processors.
- **A stream starts at its level.** The scores of the list carry their loudness gain (`norm`), tied to the very music it was
  measured on. Any other song's is guessed from its own opening, off by 0.8 dB on average and 3.5 at most, where the guess
  was out by up to 23.
- **Saving a loop no longer freezes the page** (93 ms at most in four loops, where three had 136 to 315), and endings are stored too.
- **Nothing jumps, and nothing falls silent.** A crossfade goes on when the exact loop arrives in the middle of it. A stream that
  fails, or runs out because the loop is not there after three passes, keeps its place, and the loop goes on from there: the music
  stopped for good, without a word. The stream is no longer 10 ms behind the loop that takes over from it, and as loud as it
  (within a decibel on 23 loops at five intensities, where it was up to four louder). In twenty thousand plays of random calls nothing
  clicks, hangs or changes its level, and what was asked for last is what plays (`test/player-random.test.mjs`).
- `music(song)` may be asked at every frame: each call began another render, and the music came after six seconds. `cue()` and
  `finish()` right after `music()` mean the music just asked for.
- **Memory has a bound** (`memory`, 400 MB where the device does not say what it has): over that, loops that are stored as well
  are let go, and `release(song)` lets go of one. `ready(song)` says yes to those too, as they come back in a moment. A long piece is
  rendered 60 to 90 seconds ahead; a symphony took half a gigabyte.
- Where a page forbids workers, its own thread renders, the music that plays before anything else. Nothing did, and there was no music.
- `finish()` has its ending ready, and the ending is over when its sound is: `open-road`'s was 22 seconds long, ten of them silent.
- `intensity()` may be asked at every frame: the last lap opens in 0.8 s, where each call began the fade again and it took 3.6.
- `pause()` stops music, effects, voices and their clock for a hidden tab. `sfx(...).set({ pitch, volume, pan })` moves a sound
  that plays, and `stop(fade)` has the last word over it. A misspelt score, bus or sound is an error that says so.
- The list says what a loop's controls do: **I +4** is 4 LU louder at full intensity, **E 12 s** an ending of 12 seconds.
- The check follows a game that moves its intensity at every frame, judges a wait by the scene it waits in, allows
  WebAssembly and data addresses, finds sounds and speakers that do not exist, and says what it saw when it gives up. It no
  longer holds a plan over "make sure the music stops".

### Effects

- **Engines.** 18 new sounds, 250 in all, in a family of their own: cars, a racing car, a motorcycle, a lorry, a boat, planes, a
  helicopter, a rocket, skids, a train, hooves, a crash. They come from a model of cylinders firing into an exhaust (`type:
  'engine'`). Of the 21 sounds in the family a listening model ranks 16 among the first five of 250 for their own description.
- **Loops go round without a swell.** Steady beds are joined in phase, tones tuned to come round, and a strike in a loop is whole
  wherever it falls. Before, a hum swelled by 3 dB at the seam and a tick near it was lost.
- `hardness` works on high strikes, thin pulses have no offset, `seq` plays a tune on bells, and sounds that were the same each time
  vary a little. A material, surface or field that does not exist is an error, and so is a number that is none.

### Faster

- **A game's copy of the engine is more than a fifth smaller**: 138 KiB gzipped, where it was 177. `dist/my-game-audio.game.js` has the player
  and everything it plays with, and leaves out the readers of score files, which a game never uses. The fragments of
  `tools/arrange.mjs` and the offline pack have it. The whole engine is 204 KiB, 4 over its soft budget.
- **Only what sounds is rendered**, each note exactly as long as it sounds. Fourteen loops take 7 to 47% less time than in 0.31.0,
  a quarter less in the middle, and a rest costs nothing.
- A bass drum, a triangle and a cymbal struck a hundred times are made four times and kept. Drum envelopes, the stage and the
  hall do the same sums in fewer steps.

### Checks and tools

- **The critic finds a voice that is out of step or in the wrong key**, from the notes alone, and names the voice, the bars and
  what would fit better. Of mistakes planted in library scores it names the right voice and bars for 77% of voices a bar late
  for sixteen bars, 91% of those late to the end, and 89% of parts in the wrong key. It is silent on 208 of the 211 scores as
  they are now, and on sevenths and ninths with their root in the bass alone. It does not hear a voice a third off: that mostly
  still fits the chord. All its notes name the voice, the bar and a songbook's cue now, and are written only when they are read.
- **A proofreader** (`tools/proof.mjs`, in `npm run ears` and `npm run library -- check ID`) finds single wrong notes by the voices
  that double each other: two that agree before and after and part for one note. Three of four places it is sure of were
  wrong notes in the library; the others were ornaments and offset lines.
- `transpose` can move some bars, beats or notes of a part: `{ Oboe: [{ bars: '33', beat: 2, notes: 'C#6', by: 1 }] }`. With `cut: true` a
  note that was tied by mistake is struck. A part's name that is none of the score's is an error.
- Spanish and Portuguese instrument names are understood ("3y4 Trompas", "Violonchelos"), and "Horn 3 & 4", "1st and 2nd Flute" or
  "1o e 2o" on one staff are two players. "Horn III" is one.
- **The studio plays the loops**: all 143, by the scene they suit, with their intensity and their own endings (`npm run page -- --serve`).
- `npm run ears -- FILE --score` checks without rendering, and `--notes VOICE --bars 9-12` prints what each voice plays. Ears judge a
  cue by its own loudness, its seam, its range and its strengths.
- `convert` writes what the file is called (a score to `.mid` in one step). Every tool refuses an option or a name that it
  does not know and says what was meant. A file that is no score, or half of one, says so, and UTF-16 is read.
- A number in a mix or an instrument that is none (`gain: '-6 dB'`) stops the song and is named. It silenced the page. A drum
  that the kit does not have is left out with a note, where it stopped the render.
- MIDI files say 2/2 and 12/8 where the music does, and 6/8 comes in from MIDI and Humdrum with two beats.

## 0.31.0 (2026-12-31)

An orchestra that is measured, not drawn; 141 loops cut from real scores; characters that say real words. Every song that
has strings, brass, winds or a choir sounds different, so the golden hashes of those songs changed. Piano, band, synth and
chiptune songs play as before. No person has judged the new sound or the loops yet. The numbers below come from
recordings and from listening models, and say what is closer to a recording, not what is beautiful.

### The orchestra

- **Strings, brass and woodwinds play from the measured spectra of real instruments** at three loudnesses
  (`engine/tone.mjs`, `engine/spectra.json`, 2.3 KB gzipped, no samples). They were a sawtooth through a filter. Against
  2,300 recorded notes of 14 instruments, their partials are now off by 4 dB, from 9.5. A loud horn gets brighter, where
  it got duller. A soloist's violin or cello has a wooden body whose resonances the vibrato sweeps over.
- **Notes are joined as players join them.** A new bow or tongue stroke leaves a short dip, a slur a shallow one, a
  section's players enter a little apart, and phrases rise and fall.
- **A concert hall, computed** (`engine/hall.mjs`): its answer to a hand clap is worked out in code, and the music is
  multiplied into it. It replaces the reverb for the orchestra and streams sample for sample.
- **Cymbals, tam-tams, triangles and bells** from measured bands (`engine/metal.mjs`), and a bagpipe.
- **Every singer has a throat of their own** (`engine/singer.mjs`): five resonances set by the vowel, louder
  is brighter, a consonant comes before the beat and its vowel on it. The old vowel arrived a tenth of a second late.
  German ö and ü are vowels, and the Latin "quam" and "qui" are sung on a and i. They were sung on u.
- Similarity to professional recordings of orchestras (CLAP) went from 0.83 to 0.89 on six pieces, and from 0.69 to 0.75
  on eleven solo, chamber and choral ones. Audiobox enjoyment of those eleven rose from 6.8 to 7.1. A solo cello suite
  went from 4.5 to 6.3.
- Songs saved with an older version play on the new instruments at the level they were written for (`engine/older.mjs`).
  The hand-made piano performances keep the room that listeners preferred them in.

### Loops

- **141 loops, for ten kinds of scene** ([the list](catalogue/README.md)): whole bars of a score at one tempo that lead back
  into themselves. 81 have an ending to play when the scene is over. Four are ladders: the same tune stated again and
  again, each time fuller, one tier for each strength. Before, two scores looped.
- `player.intensity(0 to 1)` turns a loop up or down whatever it offers: layers that come in, or tiers. A game may call it at
  every frame: a tier takes over at a bar line, in the same place, and the music clock goes on. `player.finish()` leaves the
  loop at the end of its phrase and plays its ending. `prepare(song, { intensity: 1 })` and `ready` take a strength too.
- `music(song)` for the song that already plays leaves it alone, whichever tier it has reached.
- `findLoops(song)`, `findLadders(song)` and `judgeLoop(song, bars)` say which bars of any score would loop, and why.
  `loopOf`, `tiersOf` and `excerpt` cut them. A loop's cue may have a loudness of its own.
- `npm run loops` lists, finds, renders and measures them. Each one passed: within 1 LU of its loudness, no click, a level
  step at the seam no greater than its own bar lines have, and a range that sits under a game.

### The library

- **211 scores, 111 of them new**, most of them for full orchestra (CC0): movements of Beethoven's symphonies 3 and 5 to 9,
  Brahms's 1 to 4, Dvořák's 8 and 9 and Mozart's Requiem, pieces from *The Planets*, *Pictures at an Exhibition*, *Swan
  Lake* and *The Nutcracker*, *Coriolan*, *Egmont*, the prelude to *Rheingold* and more. Each is kept with its source,
  licence and hash.
- `discord(arr)` finds parts in the wrong key or out of step. Three transcriptions failed it and were left out.
- `verdi-la-donna-e-mobile` has another source: the old file carried a copyright notice.

### Voices

- **`player.say(line, who, { words: true })` says the words**, in English, in any character's voice, from a model of the
  vocal tract (`engine/speech.mjs`, `engine/spelling.mjs`). `announcer` and `computer` always do. Gibberish stays the
  default for the others. A speech recogniser understood 96% of the announcer's words, and 86 to 96% of the others'. The
  vocal tract's settings were tuned against it, and it (90% from 87%) and a second one (92% from 90%) then understood
  sixty lines that had no part in that better.
- **It reads what a game writes**: "100m to go", "Lap 1:05.3", "3, 2, 1, go!", "Press X", "Nooooo!". 99.9% of the 5,000
  commonest words in film dialogue come out as a dictionary says them, compound names such as Stormcaller as their two words.
- `said: { Zhan: 'ZH AA1 N' }` says how a name is spoken. `wordsOf(line)` shows how a line will be.
- **Gibberish follows any script**: Cyrillic, Greek, kana, hangul, Chinese characters and others. They were silent.

### Importing scores

- Octaves the instrument proves wrong are put right, and listed in `report.moved`: horns and bass clarinets in the old
  bass clef notation, trumpets and horns transposed the wrong way, timpani in no drum's octave. It touched 45 parts of
  the library, among them the horns of nine Beethoven and Brahms movements.
- A flute part that turns to the piccolo, or an oboe to the English horn, becomes two parts.
- Cellos and double basses on one staff both play it. Mozart's Requiem had no double basses.
- `transpose: { Timpani: -5 }` moves a part whose file has it in the wrong key. The critic says which, and by how much.
- A `<transpose>` that gives semitones and no steps is read (its part was dropped), and basset horns are clarinets.
- **Bars are played by their place in the file, not by their number.** A file whose second movement counts from 1 again played
  the first one twice: the library's Prelude and Fugue in C never came to its fugue, and a third of Vivaldi's Winter was
  other bars of it. A bar split by a repeat sign came back as the pickup.
- A D.C. goes back to its own movement, a refrain comes back after each verse (La Marseillaise), and what follows is played.
- D.C. and D.S. jumps are always taken, and dynamics are read where they are written. A quartet or a sonata gets
  soloists, an orchestra sections (`strings: 'solo'` or `'section'` decides).

### Checks

- The listening check (`npm run ears`) takes half the time, with the same numbers. A recording that ends while it sounds,
  as a loop does, is no longer called a click.
- The studio's bowing and reverb controls work on the new instruments and hall. Its Speak panel can say words.

### Removed

- The Python importers (`tools/import_orchestra.py`, `import_score.py`, `kern.py`), the `compat` option that copied them,
  and `songs/beethoven5`, `ode`, `schubert5`, `brahms3` and `brandenburg3`, which the library has as scores.

## 0.30.1 (2026-12-26)

What a score says is what plays. Most of these faults gave no warning: a tune came out with its voices out of step, or an
excerpt at the wrong speed, and the checks passed. Committed songs play as before (no golden hash changed), and the 103
scores games can pick are the same.

### Sheet music written by agents (ABC)

- **The voices of a tune stay together.** They all play the same bars now, settled across the voices before any is read.
  - A tune may start with a pickup, and its last bar complete it: `|: G | c4 | c3 :|` is 16 beats, not 18.
  - A voice that sits a part out, has a bar too few in it, or is first written in a later part is with the others again
    at the next one. It used to play the rest of the tune early. A missing bar gets a warning.
  - A first voice that stops early no longer ends the tune for the rest.
  - A `K:`, `M:`, `L:` or `Q:` line under a part's heading is for every voice. It changed one voice's key, and a tempo
    there was lost.
  - The same music is the same song line by line, voice by voice, part by part or on one line.

  Of 100 songbooks that agents wrote for games (832 cues and stingers), 2 had a voice out of step with the others, and 4
  struck tied chords again (below). None had a warning about it.
- **The bass that chord symbols bring plays the right notes in band style.** It was a major third too high on every
  chord: E under C, C sharp under A minor. A slash chord's bass (`"G/B"`) is played too; it was dropped.
- **The accompaniment fills its bars in any meter.** In 3/4, among triplets and at a change of chord on an odd step a chip
  arpeggio had notes of one and a half steps, or a bar too long.
- **A mark left open is read as the mark it was meant to be** (`!mf c2 d2`), with a warning. It could take a whole bar of
  notes with it.
- A chord tied to itself is held (`[CEG]4-|[CEG]4`). It was struck again.
- A `|` in the words goes on from the bar of the last syllable, and marks before a whole-bar rest (`!ped-up! Z`) take
  effect where it starts.
- In a score with a choir, "Strings" and General MIDI's names find their instruments. A caller's `instrument` is played
  whatever the voice is called. `"CM"` is C (it stopped the import).
- `%%delay`, `%%gain` and the other voice settings work in the header of a tune with one voice, and say so where there is
  no telling whose they are. An inline `[V:2]` or `[P:B]` works anywhere in a line. A tune with nothing to play says so.

### Importing scores

- **An excerpt (`bars: 'A-B'`) is those bars of the whole piece.** It starts at the tempo it has there, a rit. under way
  included, and at the dynamics in force. It forgot everything marked before it: 42 of 48 excerpts of library scores
  played at another tempo, now none.
- **The `tempo` option holds** for a score that gives its tempo in words ("Allegro"). The word won before.
- Humdrum: a staff whose spine splits keeps its notes without `*staff` marks, a trill goes to the note its letter says, a
  repeated grace note is played, a last bar after a pickup is as long as its notes, and the notes may stand after another
  spine.
- `tools/import_score.*` keep bars of 3/8 their length. Holds that overlap add up in a MIDI file. A choir's Bass staff in
  `compat` mode is what the Python importer makes it.

### Playback and checks

- A plucked string with a long mute time rings on when it is streamed. A preset with a chorus plays on a `mono` or
  `double` part, where it stopped the render.
- A bar filled out with rest ends the note before it, and a held note ends with the section its line was repeated to fill.
- The critic checks a bass on each half of a bar of 6/8 or 12/8.
- The studio's Tune view calls the grand piano by its name. It said "Standard piano", also in the title of the song file
  it copies.
- The playback check (`tools/check-music.mjs --play`) has time for every wait a plan may ask for, and knows a jingle the
  page has named itself.

### Fixed since 0.30.0

Three faults its review found in the optional studio features:

- **The grand at `width: 0` is mono**, as the other piano tones are. Its two microphones still heard each partial in a
  phase of their own (a correlation of 0.41 on one note).
- **`voices: true` keeps a rolled chord when some of its notes are tied.** It played as a block chord. In the score
  format, `&&` is for a note or chord that joins a roll whose lowest note is in another part (`&&&`: its lowest two).
- **`voices: true` with `bars`** keeps a note or chord that is held into the first of them. It was left out.

### This repository

- A new version on `main` is published on GitHub by itself, with its offline pack. `node tools/release.mjs` shows
  beforehand what will be published ([how to release](docs/HANDOFF.md#releasing-a-version)). A job started by hand on
  another branch publishes nothing.
- A Claude Code cloud session installs what the checks need as it starts (`.claude/hooks/session-start.sh`).
- `npm run takes -- rescore` works in a fresh checkout. The studio's server (`npm run page -- --serve`) answers this
  machine only.

## 0.30.0 (2026-12-24)

- **`moonlight-grand` is the Moonlight's first movement for games.** It replaces `moonlight-phrased` and
  `beethoven-moonlight-i` on the [list](catalogue/README.md), by the owner's decision after the blind round. It keeps
  each written voice apart, corrects one note of the transcription in bar 48, and opens about 10 dB softer than they
  did. The list has 103 scores. The two older exports stay in the studio.
- **A blind rewrite against an improved engine**, on the Moonlight Sonata's first movement. They tie on this piece, in
  the measurements and in the owner's blind round, and the owner chose the improved engine. The rewrite showed that the
  performance was the weak part, not the piano. [Results, limits and how to run
  both](experiments/moonlight/README.md).
- `importMusicXML(..., { voices: true })` keeps a keyboard part's written voices on lanes of their own, strikes a key
  that two voices share once, holds tied chords (the default import strikes them again), and places dynamics where
  they are written, those in words included ("sempre pp").
- Optional `tone: 'grand'` for the piano: each partial has its own level and phase at each ear, three stages of decay
  and a slow beat, fixed per key and fitted to 73 recorded notes. Left and right correlate at about 0.4 dry (0.96 for
  the other tones). Also in the studio's Tune view.
- `node tools/arrange.mjs --pianist ID` auditions any library piano score that has its MusicXML with both, a tune
  played over its accompaniment and bars that breathe. On ten pieces Audiobox enjoyment rose 0.18 on average.
- No existing audio changed: the golden hashes and the other 102 approved scores are the same. The catalogue's revision
  moves with the list and the engine bundle.

## 0.29.0 (2026-12-16)

- Game agents can [choose by ID](catalogue/README.md) from 104 finished selections and embed only
  the selected scores with one engine. The [handoff](docs/GAMES.md) covers offline packs, pre-build
  checks and verifying actual playback after packaging and translation. No audio hashes changed.
- Added [public-domain arrangements](arrangements/README.md) for racing, the garage and two
  concert performances. `npm run arrange -- --list` shows the four editions and 100 source scores.
  Exports include source credits and work with the existing player and audio checks.
- Added optional concert piano and short bow strokes to instrument specs and the studio's Tune
  controls. Existing scores keep their original sound.
- Replaced the hard 110 KiB limit on the classic script with a 200 KiB gzip advisory. Builds report
  size and continue at or above the threshold. Stale generated files still fail verification.
- Added a [browser benchmark](benchmarks/README.md) and a portable device test. GitHub Actions
  compares the current build with the pinned v0.28.0 script when the download crosses the threshold.
  Benchmark timings are advisory.
- Sped up piano and orchestral rendering with paired piano partials, shared dynamics calculations,
  block vibrato and faster filtering during rests. The reference samples are unchanged.
- Reduced memory use for long pieces. The stereo master now works in place, stage reflections keep
  a short history and a stream can release audio after it leaves the mix window.
- Shortened the game's loudness preview and the work needed for cue intros. When preparing the
  first chunk takes longer than it plays, a cold start can buffer up to 490 ms extra to avoid
  a gap. See the [measurements and playback check](benchmarks/RENDERING.md).

## 0.28.0 (2026-12-15)

### Rendered audio

- **The reference samples change.** The engine uses the same math for oscillators, envelopes and gain
  across Node and browser builds. Its loudness filter now agrees with the Python meter across the
  high shelf. Measured with the corrected meter, the 17 reference music excerpts changed by at most
  0.162 LU. All 17 music hashes, 223 of 232 effects and all 12 voices changed. The reference set is
  in `test/golden.json`. The new engine version separates these renders from old player caches.
- **Effects and speech.** Seeded gain variation now moves the loudness target, so normalization preserves
  it. When the same one-shot starts several times on one bus at the same sample, a shared gain bounds
  the sum of the launch peaks. Caption offsets follow the actual letters in contractions and repeated
  letters. A suspended audio clock pauses the captions too.
- **Scores.** MusicXML snaps notes, holds, dynamics, chords and pedals to the same integer bar grid.
  It keeps attacks rounded onto a downbeat and handles a combined turn and trill. All 100 library pieces
  arrange without repairs. ABC songbooks keep each tune's timed echoes and duck under the right kick.
  Single tunes keep their layers. MIDI handles system-exclusive messages, validates timing and track
  lengths, exports sustain on every piano channel and keeps drum grace notes on the intended kit sounds.
  Humdrum follows `*ped` and `*Xped`.

### Fixed

- **Game playback.** A cold start honors `intro: false` and starting layer gains. Requests made during
  startup and the handover to an exact loop survive the transition. Beat timing follows fermatas.
  One-shot playback handles a book with no `main` cue and ends after its tail. A failed initial render
  rejects. Editing the score invalidates old renders, and a read-only song works without modification.
- **Mixer and cleanup.** Master mute and volume reach game-owned buses. Disposal stops effects, voices,
  music and pending work while keeping the host context open. Sound duration accounts for playback rate.
  A misspelled name in `preload()` now rejects with suggestions.
- **Checks.** The ears and takes check each stinger once alongside the loops. `--strict` on the ears
  fails for import warnings and critic notes. Reports include both lists. Non-finite audio fails,
  WAV measurements use the file's sample rate, and silence has no estimated key or tempo. Python
  writes sidecars safely for uppercase WAV names. CLI workers start on demand.
- **Studio.** Stop covers ambient loops and speech. Editing a score clears stale export actions. Muting
  every part keeps the mix silent. Missing comparison clips disable the affected playback and blind
  tests while preserving the results. See [the audit](docs/AUDIT.md) for measurements and limits.

### Added

- **The studio replaces the demo page.** `npm run page` builds it into `web/index.html`; `npm run page -- --serve`
  serves it at localhost:8080 with the library's scores and the comparison's clips beside it, as the published page
  has them. Listen plays every song, cue, layer, library piece, sound effect and voice. Write takes sheet music in
  each format the engine reads (ABC, MusicXML, MIDI, Humdrum, the song text format), dropped, opened or typed, with
  an example of each, and shows each part, the instrument it became, the import's warnings and the critic's notes.
  Tune changes a song while it plays (tempo, key, reverb, dynamics, seat, take, and each part's instrument, level,
  mute and solo), lists the changes, shows the result as a song file to read, edit and copy, and saves it as MIDI
  where the browser allows downloads. Compare is the comparison with the other renderers. The claude.ai viewer serves
  no `.mxl` or `.mid`, so `npm run page -- --publish` builds the page to publish with each library score read ahead of
  time by the same importer, and lists the files to publish.
- **The studio for another site.** `npm run page -- --site [DIR]` builds it into a folder of its own (default
  `out/site/`): `index.html` and the library read ahead of time, 98 files and 7.2 MB. It ships no rendered audio, so
  it has no Compare view; it loads nothing from other sites (the fonts fall back to the system's); it offers Save as
  MIDI inside a site's frame, which the claude.ai viewer's frame refuses; and where the host hands its pages the
  player's volumes, as 52in1 does in `window.AIHubSettings`, music and effects follow them. Every build of the page
  now has a description and an icon.
- **The comparison, version by version.** `compare/history.json` keeps each engine version measured: its date, and
  each route's enjoyment and place. `npm run compare -- page` names my-game-audio's clips by engine version, and the
  last two older versions' clips stay in the blind test, so it sets my-game-audio against its earlier self.
- **The blind test is a knockout.** A thumb up or down on every clip; the downs drop out and the ups come back
  shuffled under new letters until one is left, or the listener is done. How far each clip got becomes the marks a
  paper round gives (Better, ranked by how far; Good; neither), so `npm run compare -- audits` reads both alike, and
  a round made on an older engine keeps its my-game-audio rows under that version.

### Removed

- `tools/compare-page.html`: the comparison is the studio's Compare view.

## 0.27.1 (2026-11-25)

What the 13 games that came into 52in1 since showed. Committed songs render as before (no golden hash changed); a
song that writes a chord as `D3+A3` or a gap as `_6` sounds as written now.

### Fixed

- **A quiet chip hi-hat is not a click.** A lone spike now has to be lone: nothing in the 10 ms after it jumps half
  as far (both ears). The first samples of a chip noise hi-hat at a low level can be four times its level, and one
  game's cue failed on three of them; its noise keeps jumping after. The rule before counted one on the engine's
  own chip hi-hat between 0.37 and 0.6 of its full level.
- **The spellings games write:** `D3+A3:16` is the chord `[D3 A3]:16` (one game's pads played rests), `R` and `r`
  are rests on a line of notes (a drum line's `r` is still the ride), and a gap written `_6` plays as a rest of six
  steps, keeping the bar in time, with a message that says a rest is `.:6` and a hold `-:6` (left out, it moved
  every note after it). An unreadable note's message says how to write a note, a chord and a rest.

### Measured

- The 13 games (52in1 at `67b7f3c`, built 2026-11-20): 10 start their music on the title screen, 14 songs, 65 cues.
  On 0.27.0 63 passed; on 0.27.1 all 65, and the critic's lines on them went from 31 to 18, the rest the songs' own.
  The 31 songbooks of the 32 newest games still carry 7 critic notes, and their 136 cues all pass.

## 0.27.0 (2026-11-25)

The music starts at 10%. Renders are the same as 0.26.1.

### Changed

- **A new player's music bus starts at 0.1** (`player.volume('music')`), the level every game's brief asks for, so a
  game that forgets the call still plays its music under the effects and voices. The master, effects and voices
  start at full, as before. Games that call `player.volume('music', 0.1)` (108 calls in the 248 that embed the
  engine) sound the same; a page that wants the music at full sets `player.volume('music', 1)`, as the demo page
  now does, and its mixer starts from the player's levels.

## 0.26.1 (2026-11-25)

The checks stop flagging what music does on purpose. Renders are the same as 0.26.0.

### Changed

- **The critic leaves a drum groove alone** by its instrument, whatever the lane is called: a lane on a drum kit,
  percussion or the chip's noise channel may repeat one bar (the exemption went by the lane's name, and the games
  call theirs kit, beat, upper, rain).
- **A slash chord's bass note is in the chord** for every part (D over Am/D), not only for the bass.
- **A bass is held to the chord on the strong beats** (1 and 3 of four, the first of three): between them it may
  pass or lead into the next chord, as a bass line does (C over Dm on the fourth beat, walking to Bb).
- **The ears no longer warn on a dark sound** (under 0.5% of the energy above 6 kHz), in both ears; the balance
  still reports the air. Brightening the 16 game cues so flagged (+4 dB above 6 kHz, loudness matched) lowered their
  Audiobox enjoyment by 0.04, the library's 80 pieces so flagged score higher than its 20 others (7.05 against
  6.88), and 0.26.0 raised the games' enjoyment while doubling the flags: it marked strings, piano and brass, not
  faults.
- **The muddy warning's advice names what makes mud**: chords or a pad crowding the octave around middle C, to thin,
  open or raise (a melody there is fine). That octave is the band the warning measures, and in 20 of the games' 27
  muddy cues a lone melody carried it.
- **The bass-heavy advice** no longer says a quieter bass does little: on 0.26 the bass parts and kick 6 dB down
  cleared 12 of the games' 25 bass-heavy cues but took muddy from 18 to 32 and enjoyment down 0.07, where the
  bass lines an octave up cleared 5 and raised it 0.06. It leads with the octave.

### Measured

- The critic's notes on the 31 newest games' songs: 18 to 7, the 7 the songs' own (3 holds with nothing held, which
  the arranger repairs; 2 notes out of an instrument's range; a melody 58% on its chords; a lead playing one bar 8
  times).
- The 26 guide-written songs (111 cues): all pass, muddy 18, bass-heavy 25, no dull. The five ABC songbooks (25
  cues): all pass, no critic notes, muddy 11.

## 0.26.0 (2026-11-25)

A preset named in a song plays at its calibrated level, through its effects. Committed songs render as before (none
names a preset; no golden hash changed); songs written as data that name presets (`instruments: { bass:
'synth_bass' }`, `{ preset: 'trumpet', ... }`) sound different.

### Fixed

- **A part on a named preset gets the preset's gain and effects**, as the importers' parts always have, with its
  own `gain` and `fx` on top, so `gain: 0` is the preset's balanced level. `songOf` gave a named preset its spec
  alone: on the calibration phrase a piano sat 9 dB under its target, a synth bass 9 dB and a clarinet 13 dB over,
  and a distortion guitar played clean. Every preset now lands within 0.1 LU of its target. A spec, from
  `presetSpec(name)` or written out, plays as written, as before.

### Measured

- The games' 26 songs written the way the guide asks (111 cues, presets named and a room): muddy 35 to 18,
  bass-heavy 30 to 25, dull 27 to 64, all 111 passing. Audiobox over their first cues: enjoyment 6.02 to 6.29 (19 of
  25 up; Medal of Dock Duty 4.97 to 6.19, Left 4 Low Tide 4.91 to 5.77), quality 7.80 to 7.88. Part by part, 27 of
  the 30 bass-heavy cues had had one part carrying most of the low end, 20 of them the synth bass 9 dB too loud.
- Brightening the 16 cues flagged dull (+4 dB above 6 kHz, loudness matched) moved their enjoyment -0.04; the
  library's 80 pieces flagged dull score higher than its 20 others (7.05 against 6.88). Dull marks a dark sound.

## 0.25.0 (2026-11-25)

The band and synth rooms' masters dip the low mids, and a drum hit is not a click. Committed songs render as before
(no golden hash changed); ABC songbooks of band or synth voices and songs that name `room: 'band'` or `'synth'`
sound different.

### Changed

- **The band and synth masters dip 4 dB at 300 Hz** (Q 0.8), as the hall's master has dipped the low mids since
  0.7.0. On the games' 26 songs written the way the guide asks (111 cues), the muddy warnings went from 49 to 35 and
  the dull ones from 38 to 27, bass-heavy 29 to 30, with Audiobox flat (enjoyment 6.035 to 6.020 over their first
  cues, quality 7.80 to 7.80). Three tries: -2.5 dB at 320 Hz (muddy 38, dull 34), and with a 2 dB low shelf (40,
  31). GAMES.md's template songbook: 6.18 / 7.93 to 6.21 / 7.94.
- **A lone spike has to be short to count as a click**: little sound in the millisecond after the jump, in both
  ears. A rim's hits in a quiet count-in (a burst at 8 kHz, its neighbouring samples swinging past the threshold)
  failed a game's cue written the guide's way on six "clicks". Across 375 local renders only drum audio changed:
  that cue (6 to 0) and four isolated percussion stems (46 to 10).

## 0.24.1 (2026-11-25)

The checks say what to do. Renders are the same as 0.24.0.

### Changed

- **The critic's notes end with the fix**: notes out of an instrument's range (move them an octave, or choose an
  instrument whose range has them), a melody off its chords (put a chord's note on the beat, or change the chord),
  four bars the same (vary one, or repeat the section in the form), a hold with nothing held (start with a note or
  a rest). These four kinds are the 18 notes the 30 newest games' songs still carry.
- **The balance warnings end with the fix** too, in both ears (`engine/ears.mjs`, `tools/ears.py`): muddy (thin or
  raise the chords below middle C), dull (for a bright style, hats, a shaker or a brighter instrument), harsh, and
  bass-heavy (move the bass line up an octave).

### Measured

- The games' 26 score-format songs (111 cues), written the way the guide asks (named presets, a room), keep about
  as many balance warnings: muddy 49 to 49, dull 44 to 38, bass-heavy 27 to 29. Good music draws them too: the
  showcase cue sets 17 in 34 cues, the library 80 of 100 pieces dull. They follow the arrangement.
- On the 9 songs with bass-heavy cues: a quieter bass and kick did little (27 to 25 at -3 dB, 23 at -6 dB); the
  bass line an octave up cleared most (27 to 11), so the advice leads with it.

## 0.24.0 (2026-11-24)

ABC voices named the way games name them find their instruments, and a name that finds none says so. Songs and
other imports render exactly as before; an ABC voice named with General MIDI's name, "Strings" or "Brass" plays a
different instrument.

### Changed

- **General MIDI's instrument names in ABC voice names** ("Acoustic Bass", "String Ensemble", "Brass Section",
  "Accordion", "Music Box"), and "Strings" and "Brass", find the preset that program plays, where no preset's own
  name matched. "Acoustic Bass" and "Upright Bass" play the double basses pizzicato. Only named voices: a tune's
  title is not an instrument's name. MusicXML, MIDI and Humdrum imports are unchanged.
- **A named voice that matches no instrument plays the piano with a warning** saying how to name it. The games'
  songbooks showed it happening unseen: "Acoustic Bass" played the bass line on the piano in all six cues of one,
  "Brass" in another.
- **A layer naming a voice that plays nothing in a tune** says that (`Brass plays no notes in this tune`), not that
  there is no such voice.

### Measured

- The 32 newest games again, this time hooking the engine's own `music()` and ABC import: 30 handed over their
  music, 5 of them as ABC songbooks (the first capture found 15, none ABC). Through `tools/ears.mjs`: 133 of 135
  cues pass on 0.17.0, all 135 on 0.23.0; the critic's notes go from 28 to 18.
- Audiobox on every cue of the two songbooks this changes, against the piano: Mob Due's bass on the double basses
  pizzicato -0.09 on average (from -0.46 to +0.65); on the electric bass, the preset General MIDI's program plays,
  -0.61 (not kept). The hockey songbook's cues on the trumpet +0.01.

## 0.23.0 (2026-11-24)

The player's render cache is the page's own, so a game can leave it on. Rendered samples are the same as 0.22.0.

### Changed

- **One IndexedDB database per page** (`my-game-audio:` and the page's path; `cache: 'name'` names it
  `name:my-game-audio`), pruned only of its own old renders. All pages used one database, `my-game-audio`, and each
  pruned the renders of every other engine version, so on a site that serves many games (52in1 serves all of its
  games from one) games pinned to different versions deleted each other's music on every visit. 28 of the 31 newest
  games there turned the cache off (`cache: false`), 23 ran one render worker and 10 turned streaming off. Measured on
  three of their first cues in headless Chromium: with those options, 1.9 to 4.8 s from `music()` to sound on every
  visit; with the defaults, 0.8 to 1.5 s on a first visit and 0.07 to 0.29 s after. Renders cached by 0.22.0 and
  before stay in the old database, which pages pinned to those versions still use.
- **GAMES.md says to keep the defaults** (workers, streaming, the cache) and why, with these numbers, and its brief
  says so too. `npm run page:test` checks the cache's database is the page's own.
- **HANDOFF**: every item left in M9 to M12 is done, settled or deferred with its reason.

## 0.22.0 (2026-11-24)

Clearer choirs and sung voices, and a long piece's ending scored. Songs without voices render exactly as before (no
golden hash changed: the golden excerpts end before any choir sings); every choir and solo voice sounds different.

### Changed

- **The eight voice presets** (`soprano_choir` to `bass_choir`, `soprano_voice` to `bass_voice`): a brighter source
  (the saw's lowpass at 8 times the pitch, not 5), a dip of 3 dB at 350 Hz where close harmony piles up, and a lift
  at 3 kHz (+3 dB for a choir, +5 for a soloist), their gains calibrated again (within 0.4 dB). On six pieces with
  choirs or soloists, Audiobox enjoyment of the first minute rose by 0.13 on average (quality -0.01): the Drunken
  Sailor 5.75 to 6.27, La donna è mobile 5.39 to 5.64 (its quality 6.78 to 6.61), the evening hymn 6.72 to 6.75 with
  its low mids from 34.6% to 26.9% of the energy (its muddiness warning gone). `set_orchestral`'s boss cue 6.76 to
  6.80. The library's 15 pieces with choirs or soloists, rendered whole: all pass, enjoyment +0.06 on average, none
  lower by more than 0.02.
- **`songs/ode.mjs` is imported again**, so its soloists and choir carry the new voices (an import writes each
  preset's settings into the song), and the feature score's expected song is the Python importer's again
  (`test/scores/features.expected.mjs`); the two importers still write the same songs.

- **A piece's ending is scored.** `tools/aesthetics.py --ending` also scores each file's last minute, and `npm run
  take` uses it for a piece played once that lasts longer than a minute: it prints the last minute beside the first
  and keeps it with the take as `ending` (the gain still counts the first minute). The evening hymn: 6.75 on its first
  minute, 5.97 on its last, which holds its Amen.

### Tried, not kept

- For the voices, three other tries: the dip and lift alone (+0.08), the brighter source alone (+0.07, the solo
  tenor -0.10), and both with a gentler soloist (+0.11).
- For the solo strings: more bow noise (+0.01) and more of the room (+0.06), under the 0.1 a change must gain.

## 0.21.0 (2026-11-24)

Two fixes the library of public-domain music found. The songs here render exactly as before (no golden hash
changes); a MusicXML score for one instrument now imports with its marks' own range of dynamics.

### Changed

- **A piece for one instrument is not stretched.** The concert stretch of dynamics (`CONCERT_DYNAMICS`, 1.2) came
  from recorded orchestras; on a solo piano it sank a pp to the floor (Clair de lune failed the loudness check at
  -20.2 LUFS, and played with `adjust.dynamics` to pass). A MusicXML import whose parts all play one instrument (a
  piano, an organ, a cello; a duet at one piano) keeps 1. On eight solo pieces the loudness range went from 15.6 to
  23.4 LU to 9.6 to 13.3 LU (the orchestral recordings: 16.8 and 16.9), and Clair de lune passes without its
  adjustment; Audiobox enjoyment of the first minute moved by -0.06 on average. ABC, MIDI and Humdrum imports were
  never stretched.
- **The click detector hears an entry swelling in.** A jump out of near silence counts as a lone spike only when
  little sounds for the 50 ms after it, not only the first 10 ms. Aida's Triumphal March at 7:46, a triangle struck
  on the downbeat of a tutti that swells in over 20 ms, was the library's one FAIL; across 373 local renders it is the
  only count that changed (48 clicks to 47). `engine/ears.mjs` and `tools/ears.py` agree.

### Measured

The library again: the 47 MusicXML pieces for one instrument and Aida, rendered whole on 0.21.0. All 100 pieces pass
(99 on 0.16.0). The 47 moved by -0.01 in Audiobox enjoyment on average, 10 of them by 0.1 or more (3 up, 7 down): the
Hall of the Mountain King +0.92, Chopin's E minor prelude -0.35.

## 0.20.0 (2026-11-24)

Sound effects leave the page's thread alone and hold a true-peak ceiling. The songs and voices render exactly as
before; 14 sounds render slightly quieter on seed 1, and their golden hashes are rewritten.

### Changed

- **A sound's first take renders in a worker.** It rendered on the page's own thread, holding it for 16 to 344 ms
  once per sound in Chromium (`amb_space`, `thunder` and `ghost` the longest), which a game drawing with WebGPU feels
  as dropped frames; now 2 to 9 ms. A sound played before it is ready starts when its first take arrives (20 to 460
  ms later), and its handle works meanwhile. `preload(names)` returns a promise that resolves when the sounds are
  ready; await it before rendering an `OfflineAudioContext`. With `workers: 0` the first take renders at once, as
  before.
- **First takes and speech go first** in the worker's queue, ahead of other sounds' later takes (a first play waited
  up to 0.7 s behind them).
- **The ceiling holds the true peak** (-1 dBTP, as `ears` measures it). Sharp transients read up to -0.33 dBTP under
  the sample-peak ceiling (`bat_hit`, `sword_hit` -0.52, `machine_gun` -0.65). On seed 1 these render 0.03 to 0.48
  dB quieter: `ui_type`, `land_heavy`, `climb`, `sword_hit`, `punch`, `arrow_hit`, `shotgun`, `rifle`, `machine_gun`,
  `bullet_impact`, `button`, `door_slam`, `bat_hit` and `glove_catch`. `bullet_impact` and `bat_hit` have targets 1
  dB lower (-23 and -24 LUFS), so they stay within 1 dB of them.

## 0.19.0 (2026-11-24)

The easy path for sound effects and voices, from what the newest games made for themselves. The songs and the sounds
already here render exactly as before; the new sounds have new golden hashes.

### Added

- **Sports sounds** (a twelfth category, `sports`): `whistle`, `crowd_cheer`, `applause`, `ball_kick`, `bat_hit`,
  `racket_hit`, `glove_catch`, `post_hit`, `buzzer`, `goal_horn`, and the loop `amb_crowd`. The newest games in 52in1
  made these for themselves most often: a crowd in 7 games, a whistle in 6. 232 sounds now.
- **`voiceFor(name, base)`**: a named character's own voice, near the character it starts from and the same every
  time, for a cast (games made 27 profiles by hand).

### Changed

- **A sound name the library does not have** throws an error naming what a game may have meant (`no sound
  "confirm": did you mean ui_confirm?`), before any audio starts; it listed all the names. The names games gave
  their own sounds (`select`, `confirm`, `cancel`, `boom`, `oneup`) lead to the library's.
- **A voice name `speak` does not know** says to use `voiceFor` for a character of one's own.

### Measured

The CLAP check, each new sound's description ranked among the library's 232: `buzzer` 6, `applause` 8, `glove_catch`
10, `goal_horn` 14, `post_hit` 14, `whistle` 15, `bat_hit` 15, `racket_hit` 20, `amb_crowd` 20, `crowd_cheer` 46,
`ball_kick` 49. A net swish ranked 140 at best after four designs and was left out.

## 0.18.0 (2026-11-24)

Better defaults for the music games write by hand. The newest games in 52in1 write their songs in the score format
with raw synth specs and no room; these changes give them the calibrated presets and the rooms the ABC route already
gets, by name. The songs and sounds already here render exactly as before: no golden hash changes.

### Added

- **Instruments by preset name.** A song's `instruments` may name a preset in place of a spec (`horn: 'trumpet'`,
  `lead: 'synth_lead'`), or change some of a preset's settings (`{ preset: 'electric_bass', gain: 0.9 }`). The band
  kit and the chip's noise channel have names too: `'drum_kit'`, `'chip_noise'`.
- **`room`** (`'band'`, `'synth'`, `'chip'`, `'hall'`): the reverb, sends and master the importers give a song of
  those instruments, wherever the song sets none of its own.
- **`songOf(song)`** (`engine/orchestra.mjs`, not exported from the engine): the song as the renderers read it, with
  presets and room filled in; every render entry point, the critic and the MIDI export call it.

### Changed

- **Marks written before a note's length** (`D4!:3`, `A2^:2`) mean what they mean after it (`D4:3!`). They used to be
  unreadable: the note was left out and the bar padded with rest, which made one game's cues click.
- **A `drums` spec with no `kit`** plays the band kit; it stopped the render with "Cannot read properties of
  undefined".
- The rooms (`ROOMS`) and the kits (`GM_KIT`, `CHIP_KIT`) moved to `engine/orchestra.mjs`; `musicxml.mjs` and
  `midi.mjs` still export them.

### Measured

The 15 newest games in 52in1 that hand their songs over (0.17.0 engine): 55 of their 57 cues pass the ears; with
this version 57. Audiobox enjoyment of each game's first cue, median: 5.35 as written, 6.01 with the same notes on
presets, 6.13 on presets in a room (better in 10 of 15; the lowest went from 2.56 to 6.09).

## 0.17.0 (2026-11-24)

A library of common sound effects: 221 sounds in eleven categories, up from 58 in seven, each with a description of
what it is, and a check that each one sounds like its description. The effect models gain a tenth layer type and
five settings. The songs and the 58 earlier sounds render exactly as before: their golden hashes did not change.

### Added

- **163 sounds** (`engine/sounds.mjs`):
  - interface: 17 more (cursor, toggles, slider, tabs, countdown and go, warning, text blip, purchase, achievement);
  - movement: 16 more (five new footstep surfaces and dirt, a heavy landing, slide, climb, swim, dive, wings, a
    spring, a fall, a roll, cloth);
  - combat: 25 more (kick, club, slash, parry, critical hit, whip, pistol, shotgun, rifle, machine gun, reload, an
    empty click, a shell casing, a ricochet, a rocket, a blaster, a heartbeat);
  - magic: 13 more (lightning, poison, buff and debuff, curse, shield, summon, sparkles, a blessing, a fizzle);
  - pickups and doors: 10 each (coins, potion, drink, eat, a sword; button, switch, pressure plate, a sci-fi door,
    knocking, a lock, a trapdoor, spikes, a slam);
  - four new categories: the world (glass, wood and clay breaking, falling rocks, a chain, thunder, a church bell, a
    clock, a page, an earthquake: 21), creatures (a growl, a roar, a hiss, a slime, birds, an owl, a frog, a bee, a
    ghost, a wolf, a zombie: 14), machines and vehicles (computer, scanner, alarm, siren, power on and off, servo,
    horn, tires, a jet, warp, glitch, static, an elevator: 17) and jingles (level up, victory, game over,
    checkpoint, quest complete, a secret, hurry, high score, a lost life: 9);
  - ambient loops: 11 more (forest, night with crickets, ocean, storm, space, dungeon, underwater, swamp, lava, an
    electric hum, a waterfall).
- **`desc`** on every sound, old and new: what it is in a few words, for people and for captions (a player who
  cannot hear the sound can read it). **`SOUND_CATEGORIES`** lists the eleven categories.
- **`scatter`**, a tenth layer type: many small strikes of one material, spread over a span (glass, debris, coins,
  a chain) or bouncing, each gap and strike smaller than the last (a shell casing, a ball).
- **Settings for any layer:** `trem` (an amplitude wobble, or a gate with a duty), `vowel` (a formant filter that
  keeps the layer's level), `rep` (the layer played again, each time quieter if asked) and `seq` (the layer played
  as notes). **`room`** gives a one-shot a reverb tail (the FDN reverb of `fx.mjs`).
- **Footstep surfaces:** sand, mud, leaves, tile and carpet.
- **`npm run sfx`** (`tools/sfx.mjs`): every sound's category, length, loudness and description; `render` writes WAV
  files to `out/sfx/`; `match` asks a CLAP model (`tools/sfx_match.py`, `laion/larger_clap_general` at a fixed
  revision) how well each sound matches its description, ranked among the whole library's; `match --try FILE` does
  the same for sounds not yet in the library.

### Changed

- **In an ambient loop, a layer with an `at` is an event** that plays once at that time (a bird's call, a far
  rumble); a layer without one runs the whole loop, as before. No earlier sound had a tone or noise layer with an
  `at` in a loop, so none changes.
- **The bundle's size budget** is 110 KB gzipped (it was 100): `dist/my-game-audio.js` is 104.2 KB, from 93.7 at
  0.16.0; the new sounds and models are 7.7 KB of that, their descriptions 2.8 KB.
- `test/guide.test.mjs` checks that the guide lists every sound once (it checked a few names and the count).

### Measured

The library at 0.17.0, seed 1, by the CLAP check: 43 of the 221 sounds rank their own description first among the
221, 113 in the top five; median rank 5. Ambient loops rank best (median 2) and interface sounds worst (13): the
model knows little about menus. Eighteen new sounds were redesigned after the model heard them as something else (the
reload, the bell, the kick, a gulp, the zombie's groan); the 163 new ones now rank a median 5 (88 in the top five), the
58 earlier ones a median 7. Render times in Node: one-shots a median 16 ms, at most 182 ms; loops up to 268 ms.

## 0.16.0 (2026-11-23)

A library of famous public-domain music, fed to the engine as the sheet music it was written in: symphonies, piano
pieces, arias, marches, folk songs and carols, each imported, rendered and checked ahead of time, with a page to
listen to them all. The MusicXML importer now takes D.C., D.S., To Coda and Fine, and can play a transcription at its
own playback tempo. The songs render as before: no golden hash changes.

### Added

- **The library** (`library/`, `npm run library`). Each piece is a score file, unchanged from its source, with its
  source and licence in `library/library.json` (CLAUDE.md, rule 4):
  - OpenScore Orchestra full scores (CC0, the Hauptstimme corpus at commit `8f677853`);
  - PDMX scores under CC0 with no licence conflict, of works checked to be in the public domain by composer and
    date (PDMX's own check misses arrangements of copyrighted songs); each records its MuseScore page and
    transcriber;
  - the Mutopia Project's public-domain engravings, from their MIDI files.

  `npm run library -- check` imports and arranges each piece; `render` renders it start to end, checks it with the
  ears and keeps its numbers (no audio is committed); `score` adds Audiobox scores in one batch; `page` writes a page
  to listen to every rendered piece (`--audio m4a` encodes small files with ffmpeg). `test/library.test.mjs` checks
  each piece's record, file hash and licence, that every piece imports and arranges, and that the README's table is
  current.
- **`importMusicXML(..., { soundTempo: true })`**: play a score at its own playback tempo, the `<sound tempo>` a
  notation program writes beside each mark, in place of its printed marks and words. For transcriptions tuned by
  ear: an "Adagio" over an alla breve Ave verum read a half-note beat and played at twice the speed, and words the
  table does not know ("Tempo di valse", "Larghissimo") fell back to 120. A score with no tempo mark at its start
  plays at MusicXML's default (a quarter at 120) until its first mark, not at the first mark it finds.
- **`importMusicXML(..., { instruments: { 'part name': 'preset' } })`**: a part's preset chosen by its name, for a
  part named after a character (Aida's high priest Ramfis played on a tuba) or in a language the preset names do
  not cover; `'percussion:bd'` chooses a percussion sound.
- **`measureSong`** (`tools/takes.mjs`): the measuring half of `measureTake`, for a song module or an import.

### Changed

- **MusicXML jumps.** A default-mode import plays D.C. (da capo), D.S. (dal segno), To Coda and Fine as a performance
  does: from a score's `<sound>` jump marks, or else from the words "D.C.", "D.S." and "Fine". After the jump,
  repeats are not taken again and only the last ending plays. Beethoven's Ninth, II, now plays its scherzo again
  and the coda (12:40, was 9:22); a minuet returns after its trio. Compat mode keeps music21's order.

### Measured

The library at 0.16.0: 100 pieces, 494 minutes of music, rendered whole. 99 pass the ears' checks; Aida's Triumphal
March fails one, a click flagged at 7:46 where the whole orchestra enters after a near-silent bar (a jump of 0.052
against the detector's 0.05: not a fault in the render). Audiobox on each first minute: enjoyment median 7.08 (4.53
to 7.79), quality median 7.85; piano and organ 7.25, voices 7.07, orchestra 7.00, folk and carols 6.99, chamber 6.63.

### Fixed

- **Choir staves in transcriptions.** A choral score whose parts carry no voice sound ID (most MuseScore exports in
  PDMX) played its "Alto" on violas (the French name for the viola) and its "Bass" on the soprano choir (the MIDI
  program for Choir Aahs). A staff now counts as a voice when it maps to a choir or has words of its own, and then
  sings the voice it is named for: the Mozart Requiem's Dies irae and Lacrimosa, Handel's Hallelujah, Joy to the
  World. A staff without words keeps its instrument (the "Bassi." under Ombra mai fu are cellos and basses).

## 0.15.0 (2026-11-18)

Takes: every version of a piece an agent writes is kept, with a limit on how many there are. A trial in four styles
made the first takes and found what got in the way, which this version fixes. Renders differ in three places:

- grace notes now sound on every instrument, not only the piano (`ode` and `schubert5`, from 185 s and 61 s; their
  golden excerpts and first minutes have none);
- the solo string presets drift a little in pitch (`rollcall`);
- `lantern_road`'s dungeon flute plays the pp written on its held note (title, town and battle render as before).

No golden hash changes: each covers a song's first two sections, and none of these passages is in them.

ABC scores read differently where they use dynamics within a bar, slurs, measured tremolo, `w:` words or chord
symbols within a bar (below).

### Added

- **Takes** (`npm run take -- piece.abc`, `npm run takes`, `takes/`). A take is checked as `npm run ears` checks it,
  scored by Audiobox Aesthetics where that is installed (the first minute of each cue), and kept: the score in
  `takes/<piece>/`, its numbers in `takes.json`, its audio in `out/takes/` (never committed).
  - **The limit:** five takes a piece. A revision counts as a gain when it is clean (no import warnings, no critic
    notes, PASS) and either it is the first clean take or it adds 0.1 or more to the best take's enjoyment; two
    revisions in a row without a gain stop the piece, and the tool refuses a take after a stop.
  - **The best take** is the first, replaced by each later one that gains on it.
  - `npm run takes -- listen NAME [--blind]` renders every take to compare (in a random order, lettered, with
    `--blind`); `heard NAME BETTER WORSE` records which sounded better and whether the scores agree; `rescore`
    measures the takes again on a new engine.
- **A trial**, kept in `takes/`. Four fresh agents composed from `docs/AI_GUIDE.md` alone, in the styles that score
  lowest, within the limit. Enjoyment / quality, first take to best:
  - a choir hymn (`hymn`): 6.62 / 7.05 to 6.72 / 6.78 (take 3);
  - a solo string quartet (`quartet`): 5.69 / 7.50 to 6.08 / 7.65 (take 2 of 4);
  - a chiptune overworld cue (`chip-overworld`): 5.96 / 7.99, stopped after 3 takes;
  - a synthwave chase cue (`synth-chase`): 6.45 / 8.09, stopped after 3 takes.
- **The ears give each part of a piece its own loudness** (`sections: A 0:00 -22.8, B 0:08 -13.4 LUFS`), and
  `npm run ears -- out/stems/<name>` prints who carries which band and each part's loudness by section, with no
  Python (`tools/render.mjs --stems` now saves the section times).
- **The score format:** a dynamics bar can hold several markings at their steps, written like notes
  (`'| mf:12 <:4 | f |'`); a chord symbol can take its steps (`'| G:4 D7:4 G:8 |'`); a drum line can have grace
  notes (`{s}s` a flam, `{s s}s` a drag).
- **ABC:**
  - dynamics and hairpins where they are written within the bar; a hairpin closed with no dynamic arrives one level
    above or below the one it began at;
  - glissandi (`!-(!` before the note one leaves, `!-)!` before the one it reaches, or the wavy `!~(!` `!~)!`);
  - harmonics (`!harmonic!`: natural on a note, artificial on a two-note chord);
  - drums: `!ghost!`, flams (`{D,,}D,,`) and drags; a warning when a drum note takes an accidental from earlier in
    its bar (`F,,` after `^F,,` is the hi-hat, not the low tom);
  - after a voice: `%%double` (double-tracked), `%%duty 0` to `3` (a chip pulse's duty cycle, at the preset's
    level), `%%duck` (dips under the kick) and `%%delay 3/16 -9` (a send to a delay of that note value).
- The strings option `drift` (cents): a player's pitch wanders slowly.
- `tools/aesthetics.py`: `--seconds`, `--json`, and a local checkpoint (`MGA_AUDIOBOX_CKPT`) where Hugging Face is
  not reachable.

### Changed

- **Grace notes sound on every instrument.** Every importer kept them and the guide taught them, but only the piano
  played them. Each instrument plays them as short notes just before their note (55 ms each, in whole samples),
  joined to each other; a drum kit as flams and drags (softer hits 30 ms apart).
- **The solo string presets drift by +/-4 cents.** Three changes were tried, each scored on the guide's piece for
  four solo strings, the quartet trial's four takes and `rollcall` (first minute, enjoyment / quality):
  - kept: the drift. The guide's piece went from 5.58 / 7.68 to 5.73 / 7.71; the quartet takes from 5.75, 6.06,
    5.95, 5.87 to 5.74, 6.11, 6.00, 5.92, quality up on all four; `rollcall` stayed at 6.34 / 7.89.
  - not kept: with it, a quicker bow start (0.07 s): every piece 0.01 to 0.06 lower than the drift alone.
  - not kept: a drift of 7 cents: the guide's piece 5.85, but the quartet takes 0.04 to 0.11 under 4 cents.
- **ABC slurs join every note under them**, as a player phrases them; before, only the last (music21's reading,
  which MusicXML imports keep). **A measured tremolo** (`!/!`, `!//!`) on strings, winds or brass is one note with
  the tremolo technique, its strokes in time, not repeated notes.
- **ABC words are sung by the music line above them**, aligned as ABC 2.1 aligns them (`-`, `_` holds, `*` skips,
  `~`, `|`); left-over syllables are reported. Before, a `w:` line was sung by the voice's next line: a line late.
  A `w:` line after a bare `V:` line is sung by the next music line, as before.
- **ABC chord symbols keep their place in the bar**, so the critic checks each note against the chord over it.
- **The import report names a drum voice's kit** (band kit, chip noise channel, orchestral percussion), once a
  voice.
- `docs/AI_GUIDE.md`: the take limit; a Words section (alignment, how the voices read letters, a breath's length,
  a choir's low mids); drum chords and two drum voices; the chip's ensemble score in context; tempo heard at two
  thirds; an accompaniment two dynamics under the melody; the dull warning on solo strings.

### Fixed

- The critic checked a preset's range only when something had loaded the presets before it: `ode` had 11 critic
  notes when `engine/score.mjs` was imported alone, 12 after a render.
- A note's own grace notes keep a repeated pitch (`{gag}a` lost its second g).

## 0.14.0 (2026-11-17)

The sound changes the agent trial found, on the owner's word. Each was measured before and after, and kept only
where no committed song got worse. `brandenburg3` renders differently (its golden hash is rewritten); every other
committed song renders as before. Scores using the presets below sound different.

### Changed

- **The solo strings' vibrato is 60% as deep** (violin 0.24 to 0.144 semitones; viola, cello and double bass alike).
  The solo quartet scores 5.64 / 7.67 on Audiobox, up from 4.96 / 7.55.
- **The band kit's quiet pieces are raised to where a mix puts them.** Four quarter hits at mf, in LUFS:
  - closed hi-hat -38 to -30;
  - open hi-hat -33 to -28;
  - cross-stick -33 to -27;
  - ride -28 to -25;
  - tambourine -35 to -29.

  Kick and snare stay at -20.
- **Electric guitars keep their level up the neck.** The new `keyTrack` option of the pluck model gives dB per
  octave above middle C:
  - distortion guitar 4: from C3 to C5 it now holds -21.6 to -21.2 LUFS, where it fell from -20.2 to -25.6;
  - electric guitar 3;
  - acoustic guitar 2.

  The trial's band tune scores 6.99 / 7.86, up from 6.89 / 7.79.
- **The glockenspiel is 4 dB louder** (calibration target -25 to -21 LUFS).
- **The harpsichord plays as a continuo**, quieter (target -24 to -28 LUFS) and darker (a high shelf of -8 dB at
  5.5 kHz). This applies to the preset and to `brandenburg3`'s harpsichord.
  - Against the recorded performance, the first minute was 14.3 dB too bright above 5 kHz and is now 6.6.
  - The spectrum's RMS difference from 80 Hz to 8 kHz went from 4.8 to 3.7 dB.
  - Audiobox: enjoyment 7.31 to 7.40, quality 7.85 to 7.85.
  - Of four settings tried, this is the one that is better on every measure. A shelf of -12 dB at 4.5 kHz was closer
    to the recording (4.4 dB) but scored quality 7.80.
- Gains recalibrated for all of the presets above (`tools/orchestra_calibrate.mjs`).

### Not changed

- Dynamics for the harp were tried three ways and not kept. Each lowered `lantern_road`, whose harp accompaniment
  is marked soft (town cue 6.61 / 8.01 before):
  - full range, recalibrated: town 6.52 / 7.92;
  - full range at its old gain: town 6.44;
  - half the range: town 6.54 to 6.57.

  The title fell from 7.20 to 7.17 or 7.18 in every case.

## 0.13.0 (2026-11-17)

Fixes from a trial: three fresh agents each composed from `docs/AI_GUIDE.md` alone, a piano waltz, an orchestral
theme and a band tune, and reported what got in their way. Every committed song renders as before (`npm run golden`:
all the same). Scores on band, synth or chip instruments with dynamics marked sound different, as the marks now
apply.

### Fixed

- **Dynamics reach the band, synth and chip instruments.**
  - The guitars, the electric bass, the electric piano, the synths, the chip channels and the General MIDI drum kits
    ignored every dynamic. The trial's band tune rendered the same at pp and at ff.
  - These presets (`dyn: true`) now take the level at each note's start, on the orchestra's scale: pp to ff spans
    13 to 17 dB.
  - Their gains are recalibrated, so they sound as before at mf, and music with no marks is unchanged.
  - Instruments written as raw specs (the demo songs' own) are unchanged. The harp, which has the same gap, waits
    with the other changes to the sound.
- **The critic checks an ABC melody against its chord symbols.**
  - The voice under the chord symbols is the melody (`role`). Before, a score whose chords were all wrong passed
    with no notes.
  - Songbook lanes are shared whatever their role.
- **An ABC hairpin ends on the note its closing mark is written before**, as every ABC mark belongs to the note after
  it. One closed before a bar line was dropped.
- **A chord on an ABC drum staff is hits at once.** `[C,,^F,,]` kept only the kick. Each extra hit goes to a lane of
  its own, and a layer takes all of a voice's lanes.
- **A single ABC tune's Intro part (or `%%intro`) plays once and the rest loops**, as in a songbook. Before, the
  whole form looped, Intro included.
- **The README's stems command** names the right order: `python3 tools/ears.py --stems out/stems/<song>`.

### Added

- ABC import warnings where something was dropped in silence:
  - a mark the reader does not know, with the right spelling for rit., cresc., dim. and the like;
  - a hairpin over one note;
  - a chord symbol it cannot read;
  - a chord symbol over a voice other than the first.
- ABC marks:
  - `!arpeggio!` (a rolled chord);
  - `!breath!` and `!caesura!` (a pause after the note before);
  - `!invertedfermata!`;
  - tenuto, bowings, fingerings and navigation marks are accepted without a warning.
- ABC orchestral percussion. In a score with orchestral instruments, a voice named Percussion plays the orchestra's
  kit from General MIDI notes: bass drum, snare, cymbals, suspended cymbal, tam-tam, triangle, tambourine. One named
  for an instrument ("Cymbals") plays only it. A voice named Drums is the band kit anywhere.
- ABC mix directives after a voice: `%%gain +3` (dB) and `%%pan -0.5`, or abc2midi's `%%MIDI control 7` (volume)
  and `%%MIDI control 10` (pan).
- `npm run ears -- piece.abc --once`: a piece that ends, rendered and measured start to end.
- `tools/render.mjs`:
  - prints a usage message;
  - prints each part's statistics under "parts" and the critic's notes apart, or "critic notes: none".
- `npm run ears` says "critic notes: none" too.
- `test/dynamics.test.mjs`.

### Changed

- `docs/AI_GUIDE.md`:
  - **How the importer reads a score:**
    - marks go before their note;
    - dynamics are read once a bar, and a hairpin should end on a dynamic;
    - the tempo words, and the inline `[Q:]` field;
    - how slurs are read;
    - the pedal in either piano staff;
    - grace notes;
    - concert pitch;
    - palm mute;
    - the chord symbols read.
  - **Drums, percussion and the mix:** drum chords, orchestral percussion, the mix directives.
  - **Checking:**
    - `importABC(text).text`;
    - why the ears measure longer than a piece, and `--once`;
    - stems for who carries what;
    - the key heard a fifth up under guitars;
    - what brightens an orchestra.
  - **Its own piece** ends each hairpin on a dynamic.
  - **The ensemble table** is measured again.
- The preset table's ranges are sounding pitch (the guide called them written pitch).

## 0.12.2 (2026-11-17)

The north star, kept in this repository: an agent composes music as sheet music and gets good music from it.
Rendered output of every committed song is unchanged (`npm run golden`: all the same).

### Added

- `node tools/render.mjs quartet.abc`: a score file (`.abc`, `.krn`, `.mid`, `.mxl`, `.musicxml`) or a song
  module's path, rendered once, start to end, to `out/<name>.wav`. The voices and import warnings print first, as
  in `npm run ears`, which now shares that code (`loadSong`, `printImport` in `tools/ears.mjs`).
- ABC: the piano's sustain pedal, as abcm2ps writes it: `!ped!` presses (again, a change), `!ped-up!` lifts.

### Changed

- ABC voice names:
  - two or more of Soprano, Alto, Tenor, Bass (or Baritone) are a choir, with words or without; alone, "Alto" was a
    viola and "Bass" a piano;
  - "Solo Soprano" is one singer;
  - a voice named "Choir" (or "Chorus", "Voices") sings the part its register is;
  - a bare "Bass" is the bass of the music around it: bass guitar, synth bass, the chip's triangle, or the string
    basses.
- `CLAUDE.md`: the north star, and the scope: work stays in this repository; other repositories are read, never
  written, without the owner's explicit word. `docs/GOAL.md` holds both; the first `/goal` is in git history.
- `docs/AI_GUIDE.md` starts from composing:
  - a piece for strings in ABC, tested;
  - solo players, choirs, the pedal and `%%accompany off` for full scores;
  - then the songbook of cues for a game;
  - "Make it sound good": mark the dynamics, the ensembles that sound best (measured), ranges, voicing, melody and
    phrasing.
- README and HANDOFF (M8) re-centred on the north star.

## 0.12.1 (2026-11-16)

The handoff to other agents. Rendered output is unchanged.

### Added

- `npm run ears` takes a score file (`.abc`, `.krn`, `.mid`, `.mxl`, `.musicxml`). One command now covers an agent's
  whole check:
  - each voice and the instrument it became, tune by tune;
  - the import's warnings (a miscounted bar, with its voice, part and bar);
  - the arranger's errors and the critic's notes;
  - every cue as a game hears it, PASS or FAIL.
  On a song module it now also prints the score's errors and critic notes before the cues.
  `test/ears-cli.test.mjs` runs it on a tune with a mistake.

### Changed

- `docs/AI_GUIDE.md`:
  - the loop and the sheet-music "Check it" use the one command;
  - the preset table lists the band, synth and chip presets with their ranges;
  - the orchestral presets are noted as measured against recordings.
- HANDOFF: the string sections checked against a recorded string section (they match within 4 dB from 80 Hz to
  8 kHz); the harpsichord continuo is too bright and loud in an ensemble, recorded and left as it is.

## 0.12.0 (2026-11-16)

The orchestra compared family by family with recorded instruments, and corrected. Rendered output changes for the
eight songs that use the corrected presets (`beethoven5`, `ode`, `brahms3`, `schubert5`, `brandenburg3`,
`lantern_road`, `set_orchestral`, `rollcall`); `test/golden.json` is rewritten.

### Changed

- Fifteen presets get a correction EQ, fitted to recordings of the instrument playing the same notes at mf (the
  University of Iowa's anechoic recordings, kept outside the repository, analysis only), and their gains are
  recalibrated. Measured by third-octave long-term spectrum:
  - violin (and the violin section): 10 to 12 dB too much above 6 kHz, now within 4 dB;
  - cello (and the section): too much below 250 Hz, 5 to 8 dB too little at 0.8 to 2.5 kHz, now within about
    3 dB in its range;
  - horn: too bright above 1.2 kHz (up to 17 dB at 4 kHz);
  - trumpet: too much above 4 kHz (up to 21 dB) and at 200 to 600 Hz;
  - viola (and the section), flute, bassoon, trombone: the difference from the recording fell from 9.2, 5.0, 8.6
    and 5.6 dB (RMS over the bands above each run's lowest note) to 3.5, 3.0, 5.1 and 2.6 dB.
  - clarinet: fitted against its run at written pitch (the recording's labels are a B-flat clarinet's written
    notes): 9.0 dB to 6.9;
  - tuba: its source was 10 to 54 dB too dark above 500 Hz, because the brass filter's cutoff is a multiple of the
    note's fundamental and a tuba's is low. Its brightness range goes from [1.2, 8] to [3, 30] times the
    fundamental, with an EQ fitted after it: 25.3 dB to 5.0.
  - oboe: 13.8 dB too bright above 2 kHz (up to 25 dB): a deeper correction, 13.8 dB to 6.5;
  - double bass (and the section): its level-following low-pass kept it far too dark; without it, and with a fitted
    EQ, 12.8 dB to 3.3.
- Audiobox, the first minute rendered alone (enjoyment / quality): `beethoven5` 6.79 / 7.89 before, 6.97 / 7.91
  after; `ode` 6.32 / 7.59 before, 6.69 / 7.57 after; the `set_orchestral` title cue 7.22 / 7.96 before,
  7.28 / 8.00 after.
- The five imported symphonies carry the corrected presets' effects and gains, as a re-import writes them; the
  Python importer's recorded digests and `test/scores/features.expected.mjs` are regenerated with the new presets.

## 0.11.1 (2026-11-16)

No Python is needed for any import any more. Rendered output is unchanged.

### Added

- `tools/import_score.mjs`: the JavaScript port of `tools/import_score.py` for Humdrum sources. A config
  (`imports/*.json`) splits each staff into parts by note length (Moonlight's melody and triplets), pedals with the
  bass, and writes the song file; `node tools/import_score.mjs imports/moonlight.json` writes the file the Python tool
  writes, byte for byte (`test/import-score.test.mjs`, on `test/scores/kern_study.json`; CI's importers job runs it
  against the Python tool).

## 0.11.0 (2026-11-16)

The rest of the review's list: the orchestra compared with recordings, the cue's master off the page's thread, and
Humdrum in JavaScript. Rendered output changes for the five imported symphonies (`beethoven5`, `ode`, `brahms3`,
`schubert5`, `brandenburg3`), which gain `dynamics: 1.2`; `test/golden.json` is rewritten.

### Added

- `song.dynamics`: how far apart the dynamic marks are (1: pp to ff is about 17 dB). Two public-domain recordings of
  Beethoven's Fifth, I, measured outside the repository (analysis only), span 16.8 and 16.9 LU of loudness range; the
  imported movement spanned 12.9. The MusicXML importer's default mode now gives a concert score `dynamics: 1.2`
  (`CONCERT_DYNAMICS`), and the movement spans 15.8. Game cues keep 1. Audiobox, first minute: `beethoven5` 6.82 /
  7.91 (was 6.85 / 7.86), `ode` 6.40 / 7.88 (was 6.35 / 7.82).
- `importKern` and `readKern` (`engine/kern.mjs`): Humdrum **kern in JavaScript, in Node or a browser, reading as
  `tools/kern.py` does (spine splits and merges, ties, grace notes, trills, marks, a dynamics spine, tempo, key,
  expansion lists). `importScore` and `tools/convert.mjs` read `.krn`. `test/kern.test.mjs` compares the two readers
  note for note on an original study (`test/scores/kern_study.krn`); CI's importers job runs it with Python.
- The piano's felt curve is a spec option (`felt: [lo, hi, p]`, default as before). Measured against recorded piano
  notes at pp, mf and ff (the University of Iowa's, analysis only), the piano's soft end matches a real piano's
  (darker at pp, 23 to 25 dB below ff), so the default stays: Audiobox's lower score for Moonlight at pp is its
  preference for a brighter piano, and the song stays at mf. `bassBright` (default 0) brightens bass notes struck
  hard; 0.5 matches the recorded C2 and C3 at ff.
- `test/parallel-cue.test.mjs`: a cue rendered on worker threads equals one rendered on this thread, sample for
  sample.

### Changed

- A cue rendered in parallel masters (EQ, compressor, limiter) in the pool too (`partJob` takes `{ master }`;
  `masterCueJob`), and sums its parts and bus outputs in slices of about 3 s with turns of the event loop between.
  The longest stretch the calling thread is busy while a cue renders on three Node workers: 0.12 s
  (`lantern_road` battle) and 0.07 s (`set_orchestral` title), from 0.18 s in 0.10.0 and 2.3 s and 1.5 s before it.
  The samples are the same.

## 0.10.0 (2026-11-16)

A score with mistakes still plays, the reverbs leave the page's thread, and fixes from the review of the first
build. Rendered output changes: every song with a bus (the reverb's output is now added to the mix after it is
computed, so the parallel and one-thread renders can share it: sums differ in their last bit), and `ode` and
`beethoven5` are re-imported. `test/golden.json` is rewritten.

### Changed

- `arrange(song)` repairs what it can and lists it in `arr.repairs`, so a score with a miscounted bar still renders:
  a bar that does not add up is padded with rest or cut at the bar line, an unreadable note plays as a rest, an
  unknown technique or dynamic is left out, a part with too few bars repeats to fill its section, a short tempo
  line carries its last tempo on, a part the song does not have is left out. Each repair names its section, part
  and bar. `arrange(song, { strict: true })` makes them errors, as before; `parseLine` takes `lenient`. The critic
  lists the repairs first, so a song with any still shows notes.
- The ears name keys with Bellman-Budge profiles in place of Krumhansl-Kessler's (both `engine/ears.mjs` and
  `tools/ears.py`): all 31 tonal cues of the three cue sets and `lantern_road` in their written keys, where 27 were.
- `ode` and `beethoven5` are re-imported by the JavaScript importer in its default mode: the choir sings
  Schiller's words, and the Fifth's fermatas hold their notes instead of slowing their bars.

### Added

- `importMidi` and `tools/convert.mjs` take `dynamic`: the level a file's commonest dynamic becomes, the others moving
  with it, for files whose velocities follow a player's touch rather than the score. `beethoven_moonlight` stays at
  mf for now: at pp, the level its score asks for, Audiobox rates its first minute 7.02 / 7.32 against 7.06 / 7.81
  (the piano's soft hammer is the weaker sound).
- Bus effects run in the worker pool: `partJob` takes a bus job, and `mixPartsParallel` sends each bus there and
  lets the event loop turn between parts. While a cue renders on three workers in Node, the longest stretch the
  calling thread is busy fell from 2.3 s to 0.18 s (`lantern_road` battle) and from 1.5 s to 0.18 s
  (`set_orchestral` title).

### Fixed

- `exportMidi` placed the notes after a fermata off their beat: a bar with held steps now has the slower tempo for
  as long as they last, and every note lands on its grid. `importMidi` reads it back: each bar plays at its fastest
  tempo, and a slower run inside it is a hold over those steps that takes exactly as long (a tempo change inside a
  bar had applied from the bar it fell in, roughly).

## 0.9.0 (2026-11-16)

Sheet music as the way in: an agent writes a game's music as an ABC score, one voice per instrument, and gets a
song of cues. Rendered output changes: the roll call plays the eleven new band, synth and chip presets; a cue's
loop is limited with the start of the next pass in view (a loop that ended on a transient could peak above -1
dBTP); a plucked string that is not left to ring is given 1 s after its end, not 8, so cues of guitars and basses
render faster (their heads are shorter). The golden hashes of existing songs are unchanged (their excerpts do not
reach the roll call's new bars, and cues are not hashed); `lantern_road` joins `test/golden.json`.

### Added

- `importABCBook`: a file of ABC tunes is one song, each tune a cue. `%%cue`, `%%stinger`, `%%intro` and `%%layer`
  lines name cues, stingers, intros and layers; a part named Intro plays once before the loop; voices with the same
  instrument share a lane across cues; lines before the first `X:` apply to every tune. `importScore` and
  `tools/convert.mjs` read such a file as a songbook. `songs/lantern_road.mjs` is an original five-cue score written
  this way (title with an intro, town waltz, dungeon, battle, victory stinger), with no critic notes, and its cues
  pass the ears.
- ABC voices written line by line (`[V:2] ...`), the usual layout of a score. Each voice's instrument comes from its
  name (`"Violins"`, `"Electric Bass"`, `"Synth Pad"`, `"Pulse"`), its `%%MIDI program`, or `presets`. A voice named
  Drums, with `clef=perc` or on `%%MIDI channel 10` plays General MIDI drum notes, unaffected by the key signature.
- ABC parts: `P:A` in the body marks a part in every voice; `P:Intro A2 B` in the header plays them in that order
  (`partOrder`). Sections are cut at part boundaries and named after the parts (`report.partSections`).
- ABC decorations and annotations: `!/!` `!//!` `!///!` and `!trem!` tremolo, `!marcato!`, `!mordent!` and
  `!pralltriller!`, `!turn!`, and the technique words `"^pizz."`, `"^arco"`, `"^sul pont."`, `"^sul tasto"`,
  `"^col legno"`, `"^con sord."`, `"^flz."`.
- Lenient bars: an ABC bar that does not fill its meter is padded with rest, and one that overfills it is cut at the
  bar line, each with a warning naming the voice, part and bar (`report.warnings`); the first bar may be a pickup.
- Eleven presets for band, synth and chip music, calibrated like the orchestra's and played in the roll call:
  `acoustic_guitar`, `electric_guitar`, `distortion_guitar`, `electric_bass`, `electric_piano`, `synth_lead`,
  `synth_pluck`, `synth_pad`, `synth_bass`, `chip_pulse`, `chip_triangle`. The importers find them by name, MusicXML
  sound and General MIDI program (a MIDI file's bass on program 33 is an electric bass now, not a piano).
- Rooms: an ABC or MIDI import whose instruments are all band, synth or chip gets a short reverb, a master voiced
  for the style and no concert stage (`report.room`); drums in a chip song play on the noise channel (`CHIP_KIT`).
  Chord symbols become an accompaniment in the song's style, and its bass sits out when the tune has one.
- `songText(song)`: a song as compact module text. `docs/AI_GUIDE.md` starts with "Write it as sheet music (ABC)":
  a tested template songbook and what to write.
- `tools/orchestra_calibrate.mjs --only name,name` calibrates new presets without touching the others; a `clean`
  guitar cabinet.

### Fixed

- A cue's loop could peak above the limiter's ceiling in its last few milliseconds: the limiter looks ahead, and the
  mastering buffer ended there. It now holds the start of the next pass.
- An ABC part played twice in a row (`P:A2`) was one part in the layout; each now starts its own section.

## 0.8.0 (2026-11-16)

The agent workflow (milestone M5). Rendered output of existing songs is unchanged.

### Added

- `engine/ears.mjs`: `ears(L, R)` measures loudness, true peak, band balance, stereo, onsets, tempo, key and clicks
  as `tools/ears.py` does, with no Python; `checkAudio` passes or fails a measurement for a game. `npm run ears`
  measures WAV files, or renders every cue of a song as a game hears it (the head, then the loop twice).
- `docs/AI_GUIDE.md`: how an agent writes and checks game audio with the library, with a tested example song.
- Cue sets: `songs/themes/cues.mjs` holds ten original themes (title, menu, exploration, town, dungeon, battle, boss,
  victory, defeat, ambience). `set_chiptune`, `set_synthwave` and `set_orchestral` arrange each of them as a
  loopable cue. CI's new `cues` job runs the ears on all thirty.

## 0.7.0 (2026-11-16)

Sound quality (milestone M4). Rendered output changes: strings, brass, winds and choirs play their new transitions,
the orchestral presets gain a master EQ and a stage, and the limiter measures true peaks better. `test/golden.json`
is rewritten.

### Added

- Playing techniques after a note's suffixes (`C5:4%pont`, `TECHNIQUES`). Strings: `%pont` sul ponticello,
  `%tasto` sul tasto, `%spicc` spiccato, `%legno` col legno, `%port` portamento, and `%trem8` `%trem16` `%trem32`
  measured tremolo in time with the music. Winds and brass: `%flz` flutter-tongue, and `%tremN` tongued repeats
  (double-tongued). Brass: `%rip` and `%brassy` (cuivre). A harmonic (`*`) on strings now sounds nearly pure. The
  MusicXML importer reads "sul pont.", "sul tasto", "col legno", "flz." and "ord." words and spiccato marks into
  techniques.
- Sung syllables (`C5:4@freu`). A choir with a voice type sings each syllable's consonants: fricatives before the
  beat, plosive bursts, voiced consonants into the vowel, and a final consonant closing it. The MusicXML importer
  writes the lyrics' syllables. The rollcall's voices sing "hear the voices sing in tune".
- A concert stage (`song.stage`, `stageTaps`, `SEATS`): each stereo part gets its own direct level and early
  reflections from its place on the stage (pan and depth) and the listener's seat (front, stalls, balcony). Imported
  orchestral songs sit in the stalls.
- Parallel rendering: `renderPart`, `renderSongParallel`, `renderCueParallel`, `partJob`, `partTransfer`. Parts render
  in workers and mix in order, so the samples are the same as on one thread. `node tools/render.mjs --workers N`
  defaults to one worker per core. The player's `parallel` option is on with 3 or more workers. The orchestral cue
  renders 2.2 to 2.3 times as fast on four workers.

### Changed

- Strings: a slurred note glides from the one before through a finger change, and the note it is slurred from hands
  over quickly; an unslurred note that joins the one before changes bow. Brass: slurred notes move by the lips, and ff
  turns brassy by itself.
- The orchestral master EQ dips the low mids (-2.5 dB at 320 Hz) and lifts the top (+3.5 dB above 6 kHz). On the
  Fifth's first minute the low mids fall from 36% to 29% of the energy.
- The limiter estimates true peaks with a 16-tap windowed sinc instead of Catmull-Rom points. Bright mixes no longer
  overshoot their ceiling between samples (the rollcall: -0.4 dBTP before, -1.7 after).

## 0.6.0 (2026-11-16)

Notation and repertoire (milestone M3, third part). Rendered output of existing songs is unchanged; a pedal line now
damps keys let go with a change (no committed song had one).

### Added

- Score format: `&` after a chord rolls it (35 ms a note from the bottom, all ending together); `*` marks a harmonic
  (parsed; its sound comes with M4's articulations); a section's `hold` line stretches steps of a bar
  (`'| - | 12:4*2 |'`: steps 12 to 15 of bar 2 last twice as long, and everything after them comes later).
- The MusicXML importer reads what music21 leaves out, each with a test score in `test/scores/notation/`: several
  instruments on one percussion staff, natural and artificial harmonics, glissandi and slides (written out as runs),
  mordents and turns, arpeggio marks, "a 2", "1." and "2." on shared wind and brass staves (second players get `_2`
  lanes), breath marks and caesuras, cue notes against small print, fermatas that hold only their note (a `hold` line),
  tempo words in the beat their meter counts (a half note in 2/2, a dotted quarter in 6/8), and sustain pedal marks.
  `compat: true` gives the Python importer's output, no more; `expression: true` adds phrase rubato and agogic accents.
- MIDI: the sustain pedal (controller 64) is read into pedal lines and written from them; `pedal: 'bass'` (and
  `--pedal bass` on `tools/convert.mjs` and `tools/import.mjs`) pedals a piano score without marks at each new bass
  note.
- Songs from CC0 and public-domain editions, each with its source and licence: `brandenburg3` (Bach),
  `schubert5`, `brahms3` (OpenScore Orchestra, CC0), `joplin_entertainer`, `mozart_alla_turca` (Mutopia, public
  domain) and `beethoven_moonlight` (PDMX, CC0).

### Changed

- A pedal press comes down 50 ms after its step (legato pedalling): a key let go with a change is damped instead of
  ringing into the next harmony.
- A fermata in an ABC tune or a MusicXML score holds its note instead of halving its bar's tempo (compat mode keeps
  the old way).

## 0.5.0 (2026-11-16)

MIDI and ABC (milestone M3, second part). Rendered output of existing songs is unchanged.

### Added

- `engine/midi.mjs`: `importMidi` (tracks and channels to parts, tempo and meter maps, velocities to dynamics,
  notes snapped to a detected grid, drums on a General MIDI band kit), `exportMidi` (a format 1 file with a tempo
  track and a named track per part with its General MIDI program) and `parseMidi`.
- `engine/abc.mjs`: `importABC`: keys and modes, accidentals, lengths, broken rhythm, tuplets, chords, ties, slurs,
  grace notes, decorations, repeats with endings, inline fields, voices, lyrics, and chord symbols as chords lines
  with a harp and bass accompaniment.
- `engine/importers.mjs`: `importScore` and `scoreFormat` for any of MusicXML, MIDI and ABC; the player's
  `importScore` and the demo page take all three. The page saves any song as a MIDI file.
- `buildSong` (the MusicXML importer's layout) is shared, takes chord symbols, and lets a note carry its own kit
  token.
- `node tools/convert.mjs IN OUT`: a song to MIDI, or a score file to a song.

### Fixed

- The critic placed a section's chords on the song's grid even when the section had its own (an imported section
  of 24 or 48 steps a bar): its chord-tone warnings there were wrong.

## 0.4.0 (2026-11-16)

Sheet music in the browser (milestone M3, first part). Rendered output of existing songs is unchanged.

### Added

- `engine/musicxml.mjs`: a MusicXML importer in JavaScript (`importMusicXML`, `readMusicXMLText`, `playOrder`,
  `mapPart`), with its own XML parser and zip reader, that writes the songs `tools/import_orchestra.py` writes,
  without Python or music21: 0.6 s for Beethoven's Fifth (I) and 2 s for the Ninth's finale, against 31 s and 137 s.
- `node tools/import.mjs SCORE.mxl songs/name.mjs`: the importer from a shell.
- The player: `importScore()` imports a score in a worker; `music(song, { loop: false })` streams a song once.
- The demo page plays a MusicXML file dropped on it or chosen, streamed, and offers its song file.
- Tests: `test/musicxml.test.mjs` (the two Beethoven scores and a feature score against the Python importer's
  songs), `test/musicxml-python.test.mjs` (both importers side by side, where music21 is installed; CI's new
  `importers` job installs it); the page test drops a score. The test scores are in `test/scores/` with their
  source, licence (CC0) and commit.
- `tools/compare_import.mjs`: compares two songs, note names by pitch.

## 0.3.0 (2026-11-16)

Sound effects and voices (milestone M2). Rendered output of existing songs is unchanged.

### Added

- Sound effects as data (`engine/sfx.mjs`, `renderSfx`): layers of nine models (`tone` in the spirit of sfxr,
  `noise`, `modal` impacts on six materials, `boom`, `step` on eight surfaces, `whoosh`, `crackle`, `drip`, `creak`),
  each with a delay, gain and pan; seeded takes with `vary` ranges; loudness targets under a peak ceiling;
  seamless ambient loops (an equal-power crossfade of the steady layers into the start). `sfxLoudness` measures
  short sounds.
- A library of 58 named sounds (`engine/sounds.mjs`, `SOUNDS`, `soundNames`) in seven categories: interface,
  movement (footsteps on seven surfaces), combat, magic, pickups, doors and ambient beds.
- Voices (`engine/voice.mjs`, `speak`, `syllables`): Animalese/Simlish-style gibberish from dialogue text, a
  formant-voiced blip per syllable with consonant bursts and hisses, pitch contours from punctuation (questions
  rise, statements fall) and six `EMOTIONS`, twelve character profiles in `VOICES` (or your own), and syllable
  timing for typewriter text.
- The player: `sfx()` through the sfx bus (several seeded takes per sound, loops, panning, sounds on the music's
  beat), `define()`, `sounds()`, `preload()`; `say()` through the voice bus, ducking the music while a character
  speaks and calling back on each syllable. Effects and speech render in a worker of their own.
- The demo page has a sound board of every library sound and a talking dialog box. The page test checks effects
  and voices come out of their buses exactly, muting, the music ducking under speech, and the dialog text.
- Golden hashes for every library sound and one line from every voice (`test/golden.json`, `sounds`).

### Fixed

- Bus volume and mute set before the audio context runs (suspended, or offline) now apply at once instead of
  gliding in after the first sounds.

## 0.2.0 (2026-11-16)

The game runtime (milestone M1). Rendered output of existing songs is unchanged (the golden hashes still hold).

### Added

- Seamless loops (`engine/loop.mjs`): songs mark `intro` and `loop`, or several named cues in `loops`; `layers`
  group parts into stems; `stingers` name sections to play once over the music. `renderCue` renders a cue as a head
  and a loop whose tail is folded into its start, with one master chain shared by every layer stem; `renderOnce`,
  `cuesOf`, `layersOf`, `cueTiming`, `estimateNorm`, `freeze`, `cueKey`.
- The player (`engine/player.mjs`, `createPlayer`): music with intros and seamless loops, crossfades and cue changes
  on the next bar or beat, layer gains, stingers, `pos`, `onBeat` and `onBar`, music, sfx and voice buses with
  volume, mute and ducking; renders in Workers, streams a cue's first play through `renderStream`, and caches cues
  in memory and IndexedDB keyed by the song, the cue and the engine version.
- `dist/my-game-audio.js` (global `MyGameAudio`) and `dist/my-game-audio.mjs`: one dependency-free file each, built
  by `npm run build`, 37 KB gzipped against a 100 KB budget.
- The demo page (`npm run page`) runs on `dist/`: songs with cues, layer sliders, stingers, a mixer and a beat
  display. `npm run page:test` checks it in headless Chromium, and CI runs it.
- The four style songs have loops, layers and stingers; the orchestral one has two cues.
- `mixParts` and `master` in `engine/render.mjs` (the parts of `renderSong`), a `range` option to render the notes
  of a time window, and `compressGain` and `limitGain` in `engine/fx.mjs` (the gain curves of the compressor and
  limiter, to share across stems).
- Tests: `test/loop*.test.mjs` (the fold against continuous renders, seam clicks, layers, timing, cue keys),
  `test/dist.test.mjs`.

### Changed

- The old listening page (`web/entry.mjs`, the `MyGameAudioDemo` bundle) is replaced by the player's demo page.
- Playwright is a pinned dev dependency (1.63.0) for the browser test.

## 0.1.0 (2026-11-16)

The seed prototype, versioned, licensed and under test. Rendered output is unchanged from the seed; the golden
hashes in `test/golden.json` are recorded at this version.

### Added

- `LICENSE`: MIT, matching my-3d2dge.
- `npm test` (node:test): the score parser's errors, chord symbols, generators and the critic; arrangement timing
  with per-section meter, grid and tempo lines, ritardandos, held notes, references, dynamics and the pedal; golden
  SHA-256 hashes of every song's first two sections; streamed against whole renders (dry difference below -40 dB,
  loudness within 0.2 LU with effects); every orchestra preset at its calibrated loudness within 2 LU and audible
  at both ends of its range; the public API against `docs/API.md`.
- GitHub Actions runs `npm test` and `npm run check` on every push and pull request.
- `engine/index.mjs`, the public entry point, and `engine/version.mjs` (`VERSION`); `docs/API.md` documents every
  export.
- `npm run golden` (`tools/golden.mjs`) shows and records golden hashes, refusing to overwrite changed hashes
  without a version bump.
- `tools/calibration.mjs`: the orchestra's loudness targets and measurement, shared by
  `tools/orchestra_calibrate.mjs` and the preset tests.

### Changed

- The demo bundle's global is `MyGameAudioDemo` (was `MusicCode`, the prototype's name); `esbuild` is a pinned dev
  dependency instead of an unpinned `npx` download.
