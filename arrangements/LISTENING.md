# Listening notes · 16 December 2026

Use the studio's **Listen** and **Tune** views to compare performances.
The [arrangement guide](README.md) covers the sources, exports and playback options.

## Which version to try

- **Night Run** uses the rising figures in the third movement of Moonlight. I preferred the
  base mix against simulated revs and tire noise. The doubled guitar makes the final lap more
  urgent but competes with the car when it stays up. Try the same lap with music off.
- **Pit Lane** takes the harmony of Bach's C major Prelude into the garage. The bass is smoother
  and the keyboard part leaves gaps for menu sounds. Removing the groove leaves piano, bass
  and pad. Neither cue was tested in a live driving session.
- **Moonlight, I** has a softer attack in the concert version. Try bars 5–8 for the separation
  between melody and triplets. The phrased edition keeps all the written dynamics, including
  the quiet return. The original and the alternate ending are both worth hearing.
- **Summer, III** opens with sixteenths about 107 ms long. Giving the bow time to lift made
  the repeated notes easier to distinguish. The sustained original has a smoother sound.
  The effect is optional and leaves explicit articulations and slurs alone.

## What we measured

The game checks cover the head and two passes of the loop at 44.1 kHz. The mixes matched
sample for sample between synchronous rendering and a four-worker pool. Both arrangements
passed strict score checks. The concert checks cover the whole movement.

| Render | Integrated LUFS | True peak (dBTP) | Clicks |
| --- | ---: | ---: | ---: |
| Night Run, base | −16.64 | −1.89 | 0 |
| Night Run, full | −16.02 | −1.70 | 0 |
| Pit Lane, base | −16.29 | −3.70 | 0 |
| Pit Lane, full | −16.02 | −2.10 | 0 |
| Moonlight, phrased | −16.03 | −2.00 | 0 |
| Summer, short bows | −16.00 | −2.67 | 0 |

Both concert performances and their originals triggered the low-mid balance advisory.
The share between 250 and 500 Hz rose from 43.3% to 46.4% for Moonlight and from
37.4% to 38.0% for Summer. Pit Lane with the drums off also crossed 30% at 30.4%.
We kept the warmth. Check on the target speakers and against the actual game sounds.

## Starting on a slower CPU

In three cold starts on two efficiency cores, Night Run skipped 268 ms of its second
chunk once. Pit Lane had no late chunks. Starting the garage first and preparing Night Run
in the background took 16.5–17.4 seconds from the garage request to a ready race loop.
Switching to the prepared race then took 44–56 ms with no skipped chunks across three
trials. The push layer was available from the first bar.

These were muted Chromium 153 sessions on a shared Linux Core i9-13900K, with the whole
browser pinned to CPUs 21 and 22 and the persistent cache disabled. We measured time to
the scheduled audio start and offsets used to catch up late buffers. Test an actual older
device with graphics and effects before relying on a particular latency.

## Comparing the pianos

We compared the sound of isolated keys with measurements from the
[University of Iowa piano recordings](https://theremin.music.uiowa.edu/MISpiano.html).
The concert model varies the partial balance, phase and decay with register and key.
It generates all sound in code. The recordings served only as references.

We also used the local Audiobox Aesthetics model with `tools/aesthetics.py`. Each pair
uses the same excerpt of the library score with just the piano tone changed, rendered
to the same loudness target. We took the first two sections with a 1.8 s tail, or three
sections for Moonlight III, and scored up to 48 seconds. These are model estimates out
of ten. Small differences may be noise. They do not establish a listener's preference.

| Score | Enjoyment, standard → concert | Production quality, standard → concert |
| --- | ---: | ---: |
| Beethoven, Moonlight I | 6.99 → 7.41 | 7.83 → 7.91 |
| Beethoven, Moonlight III | 6.80 → 7.18 | 8.01 → 7.99 |
| Chopin, Revolutionary Étude | 5.35 → 6.79 | 7.50 → 7.89 |
| Chopin, Nocturne Op. 9 No. 2 | 7.14 → 7.19 | 7.70 → 7.79 |
| Debussy, Clair de lune | 7.00 → 7.26 | 7.51 → 7.97 |
| Joplin, Maple Leaf Rag | 7.06 → 7.24 | 7.85 → 8.13 |
| Mozart, K. 545 I | 7.10 → 7.34 | 8.01 → 8.08 |
| Mozart, Rondo alla Turca | 7.31 → 7.41 | 8.15 → 8.26 |
| Satie, Gymnopédie No. 1 | 6.86 → 7.06 | 7.89 → 7.92 |

In a separate comparison of the full performances, the first minute of the **phrased**
Moonlight rose from 7.06 to 7.38 for enjoyment, and the last minute fell from 7.23
to 6.98. Its loudness range was 15.6 LU against 16.4 LU in the original. The first
minute of Summer moved from 6.68 to 6.60 for enjoyment and 7.76 to 7.85 for quality.
These mixed results are a reason to audition each treatment in its scene.
