# Rewrite or improve? The Moonlight Sonata, both ways

22 December 2026 · Engine 0.29.0 · [Listen blind](https://claude.ai/artifact/6L6FUsbMJgpbv5sjVfLxiU) (private to the owner)

The owner's question: is a blind rewrite better, or improving what we have? Both were done for the same piece,
Beethoven's Op. 27 No. 2, first movement, by the same model in one session, and measured the same way.

**Verdict: improve. On this piece the two tie. The rewrite's use was to show what was wrong.**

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
node tools/arrange.mjs moonlight-grand                             # the improved edition (an audition, not in the catalogue)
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
- No person has compared the versions yet. The blind page is for that. The approved catalogue is unchanged.

## If the owner's ears prefer the rewrite

Move its string, hammer and soundboard model (`scratch/piano.mjs`) into the engine as one more optional tone. Everything
around it (importers, 64 presets, loops, streaming, the player, the checks) is worth keeping either way.
