# Rewrite or improve? The Moonlight Sonata, both ways

22 December 2026 · Engine 0.29.0 · [The blind page](https://claude.ai/artifact/Hai19zgrNxSztNdYQE8YnX) (private to the owner)

The owner's question: is a blind rewrite better, or improving what we have? Both were done for the same piece,
Beethoven's Op. 27 No. 2, first movement, by the same model in one session, and measured the same way.

**Verdict: improve. On this piece the two tie, in the measurements and to the owner's ears, and the owner chose the
improved engine. The rewrite's use was to show what was wrong.**

## The two versions

| | Rewrite, [`scratch/`](scratch) | Improved engine, `moonlight-grand` |
| --- | --- | --- |
| Code | 1,040 lines of modules and a 135-line page, nothing from `engine/` (a test checks) | 395 lines added to the engine, importer, arrangements and tools |
| Notes | typed in by hand, checked against two editions | the CC0 MusicXML, imported with `voices: true` |
| Piano | felt hammer and string collision solved step by step, coupled unison strings, a soundboard of 751 modes heard by two microphones | the additive piano with `tone: 'grand'`: per-key draws with the averages and spreads of recorded notes |
| Hall | convolution with a synthesised response | the engine's reverb, stronger early reflections |
| Plays | this piece | any piano score with its voices in MusicXML |

```sh
node experiments/moonlight/scratch/render.mjs out/rewrite.wav      # 338 s of music in about 30 s on four cores
python3 -m http.server -d experiments/moonlight/scratch 8080       # then localhost:8080: synthesised live in the browser
node tools/arrange.mjs moonlight-grand                             # the improved edition, on the games' list since 24 December 2026
node tools/render.mjs out/arrangements/moonlight-grand.mjs
node tools/arrange.mjs --pianist chopin-prelude-e-minor            # the same treatment for another library score
```

## What was measured

| | Shipped | Concert edition | Improved | Rewrite | Real recordings |
| --- | ---: | ---: | ---: | ---: | ---: |
| Audiobox enjoyment, first minute, as `tools/aesthetics.py` scores it | 7.06 | 7.38 | 7.68 | 7.61 | |
| Audiobox enjoyment, five windows over the piece, each ear alone | 7.20 | 7.34 | 7.44 | 7.43 | |
| Audiobox quality, the same windows | 7.84 | 7.92 | 7.68 | 7.86 | |
| CLAP: similarity to the nearest real passages | 0.911 | 0.910 | 0.943 | 0.949 | 0.942 to 0.975 |
| CLAP: distance to the real set (MMD, lower is closer) | 54.9 | 48.9 | 31.3 | 29.2 | 13.7 to 25.3 |
| Correlation of left and right, first 90 s | 0.91 | 0.88 | 0.31 | 0.48 | 0.28 to 0.50 |
| Loudness range, 10th to 95th percentile, first 90 s (dB) | 3.9 | 4.9 | 15.6 | 10.9 | 10 to 21 |

Audiobox differences under 0.1 are noise. The real recordings are CC0 or public-domain solo piano (Kimiko Ishizaka's
Open Goldberg Variations, Paul Pitman's Schubert). They were used for analysis only and are not here.

## The owner's blind round (23 December 2026)

Three passages, each in all four versions. The letters were shuffled again for every passage, the clips matched at
-22 LUFS, and a switch carried on from about the same place in the music. One mark for the best, then notes in words.

| Passage | Marked best | Order, from the notes |
| --- | --- | --- |
| Opening, bars 1 to 10 | Rewrite | Rewrite and improved equal, then concert, then shipped |
| Return of the tune, bars 42 to 50 | Rewrite | Rewrite and improved equal, then the other two |
| Ending, bars 60 to 69 | Rewrite | Probably the rewrite, or the improved; shipped probably last |

- **Both new versions came ahead of both versions that games could pick then, in every passage.** Audiobox put the
  four in the same order on the first minute, with the same tie at the top.
- **Between the two new ones it is a lean, not a win.** The rewrite took all three marks, but the notes call the two
  equal twice. If they were equal, one of them would still take all three marks one time in four. The rule written
  before the round was "clearly first", so the rewrite's piano stays out of the engine. The owner agreed.
- **The shipped version changes between passages.** The owner matched the improved engine's opening to its return, and
  could not match the shipped one's to any clip. That fits what it plays: mf at the opening and pp at the return, 12 dB
  apart before the clips were matched (-13.8 and -26.0 LUFS), and a piano's tone changes with the force of the blow.
- **Limits.** One listener, one round, one piece, 43 to 61 seconds a clip, MP3 at 192 kbit/s, speakers or headphones not
  noted. Matching the clips also hid how loud each version is: the new one opens about 10 dB softer than the two older
  ones (-23.5 LUFS in the first four bars, against -12.7 and -14.0). A second listener's round is planned.
- **What followed.** The owner approved `moonlight-grand` for games and had the two older versions taken off the list
  (24 December 2026). They stay in the studio.

## What it showed

1. **The performance was the problem, not the piano.** One performance in one hall, bars 5 to 15, on five pianos:
   standard 7.54, concert 7.64, grand 7.65, the rewrite's 7.63, recorded Salamander notes 7.56. All within 0.11.
2. **What was wrong with the shipped version.** It came from the MIDI file, so the score's "sempre pp" and every
   hairpin were lost. Bars 1 to 27 play at mf, and the same music at bar 42 returns about 14 dB softer. The tune
   shares a lane with its triplets. 24 keys are struck twice at once. The second note of bar 48's last triplet is F sharp. It should be E:
   the harmony is C sharp minor, Mutopia's edition has E, and in Schnabel's 1935 recording 330 Hz rises there while
   370 Hz dies away.
3. **The fixes are general.** `voices: true` and the pianist rules, with no work per piece, on the openings of ten other
   library pieces: enjoyment up in nine (mean 7.07 to 7.25), nearer to real recordings in all ten (0.879 to 0.928).
4. **The importer strikes tied chords again.** By default a chord tied over a bar line is hammered a second time. It
   affects about 4,400 notes in 60 of the library's 95 MusicXML scores. `voices: true` holds them. The default is
   unchanged, because fixing it alters approved music: that is the owner's decision.
5. **Physics gives realism almost for free.** The rewrite's knock and left-right spread matched recorded notes before
   any tuning. Its decays needed less friction in the strings, and its attack was too crisp (2 to 3 ms where recorded
   overtones take 6 to 12) until the soundboard was given its physical build-up time.

## Judges need checking too

- `tools/aesthetics.py` folds stereo to mono, so it cannot hear width and marks real stereo down.
- CLAP was first deciding on the noise floor: a room tone 60 dB down moved the rewrite from 0.68 to 0.86. The numbers
  above put the same floor (45 dB down) under every clip and every reference.
- `laion/larger_clap_music` returned collapsed embeddings here (a sine and white noise 95% alike). The numbers use
  `laion/clap-htsat-unfused`.
- One person has compared the versions, once (above).

## What becomes of the rewrite

It stays here as a reference: the owner asked to keep it. If more listeners put it clearly first, its string, hammer
and soundboard model (`scratch/piano.mjs`) can become one more optional tone. Everything around it (importers, 64
presets, loops, streaming, the player, the checks) is worth keeping either way.
