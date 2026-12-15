# Music and game audio audit

15 December 2026 · Engine 0.28.0 · Baseline [426253b](https://github.com/michaelcrosato/my-game-audio/commit/426253b8f28670611292314e163d6a9cb8d039a0)

**The main correctness problems were at the boundaries.** A valid score could lose notes during import.
A game could lose its first cue change while the player switched from a preview to a loop. An agent could
receive a successful exit code for a file that had never produced a single measured sample.

The fixes are in this repository. Games that embed older bundles keep their pinned behavior until they
adopt the new build. The [changelog](../CHANGELOG.md) lists compatibility and output changes.

**Verification.** Node 24 passed 599 of 603 tests with the Python checks enabled. Four comparisons skip
tracks with nonlinear effects that support only approximate streaming. The standard Node 22 run passed
590 tests and skipped those same four plus the nine optional Python checks. Neither run had failures.
The song health check and the headless Chromium suite passed.

## How sound gets to the player

| Stage | What happens | Where to look |
| --- | --- | --- |
| Write | An agent names instruments, writes bars and marks up cues, layers and stingers in ABC. A song can also be plain data. | [Working songbook](../songs/lantern_road.mjs), [guide](AI_GUIDE.md) |
| Import | ABC, MusicXML, MIDI and Humdrum readers produce one song model with instruments, parts, sections and playback order. | [Format detection](../engine/importers.mjs), [score layout](../engine/musicxml.mjs) |
| Arrange | The engine resolves the bar grid, timing, dynamics and articulation into timed events. The critic checks ranges, harmony, repetition and repairs. | [Score and critic](../engine/score.mjs) |
| Synthesize | Seeded oscillators, strings, resonators and noise produce notes. Presets specify ranges, calibrated levels, processing and spatial placement. | [Instruments](../engine/instruments.mjs), [piano](../engine/piano.mjs), [orchestra](../engine/orchestra.mjs) |
| Mix | Each part goes through its inserts and sends. The engine adds tracks in a fixed order, applies EQ and compression, targets loudness and limits peaks. | [Renderer](../engine/render.mjs), [effects](../engine/fx.mjs) |
| Play | Workers produce a quick preview and exact loop stems. Folding note tails and reverb into the loop preserves continuity. The player schedules changes on the audio clock and caches rendered cues. | [Loop construction](../engine/loop.mjs), [player](../engine/player.mjs) |
| Add game sounds | One-shots and ambient beds combine layers such as tones, filtered noise and resonances. Character dialogue uses syllables, formants and pitch contours. Separate music, effect and voice buses let the game set levels. | [Sound library](../engine/sounds.mjs), [models](../engine/sfx.mjs), [voices](../engine/voice.mjs) |
| Check | The ears measure the audio. The takes tool records revisions, their checks and optional model scores. | [Ears](../tools/ears.mjs), [takes](../takes/README.md) |

## What changed and how it was checked

### Score accuracy

The previous library test accepted a piece if the arranger could repair it. Ten of 100 pieces needed
208 repairs. The MusicXML importer could emit a fractional step count, a hold whose attack had rounded
away, or an internal trill marker alongside a written-out turn. The new layout snaps every event to
one integer grid per bar and only continues notes whose attacks were emitted.

All 100 pieces now arrange with strict validation. Across the full catalogue the number of note events
rose from 562,675 to 562,796, a net gain of **121**. The ten pieces needing repairs gained 96. In
Verdi's *Aida*, 24 sections began with an incorrect hold on the first violin. Replacing those holds
with attacks added 25 events across the playback order. Tests also check the actual Mozart chord and
Schubert ornament so deleting a troublesome note would still fail. The playback check sampled each piece's opening. Chopin's Nocturne Op. 9 No. 2
has a written rest until about 5.5 seconds. The preview now measures the notes that follow the rest.
The [catalogue](../library/README.md) retains its historical full-length measurements.

Other regressions cover ABC delay sends, layer names and drum-triggered ducking across tunes, Humdrum
pedal marks on either staff, and MIDI timing. A system-exclusive message once moved a note from tick 0
to tick 15,232. MIDI export now sends sustain on each piano channel and a snare flam on the snare.

### Playback and mixing

- A read-only song works. Editing tempo, instrumentation or mix invalidates stale audio. A cold start
  honors the intro setting and initial layer mix. The most recent cue request wins during preparation.
- One-shot playback works without a cue called `main`, stops after its tail and can replay. Failed starts
  settle their promises. Stop and disposal cancel outstanding work. Disposal releases sounds and voices
  while leaving a host-owned context open.
- A separate Chromium check used the actual [my-3D2dge adapter](https://github.com/michaelcrosato/my-3d2dge/blob/bd71401086b0856fea9c8f7ff58a5470b815/engine/modules/mga.js)
  with a small test song. Music, layer and cue requests in one frame, a stinger, an effect, speech,
  master mute, stopping and disposal worked on the game's shared 48 kHz context.
- The individual effect ceiling did not protect simultaneous pickups. Eight identical coin starts in a
  44.1 kHz offline context peaked at +2.97 dBFS, with 4,218 left-channel samples over full scale. The
  same test now peaks at −1.01 dBFS. One, two and four coins kept their levels. The bound covers repeated
  one-shots at the same start on the same bus. Multiple different effects, pans, live gain changes and
  external processing still warrant testing together in the host game.
- The studio disables unavailable comparison audio and incomplete blind tests, while keeping the
  measured rankings visible. The optional 37 comparison clips require the [comparison workflow](../compare/README.md).

### Audio measurements

| Check | Result |
| --- | --- |
| 17 song excerpts, first two sections with effects | Matching SHA-256 hashes of the 32-bit samples on Node 22.24.0, Node 24.22.3, Chromium 153, Firefox 155 and WebKit 26.6 on this Linux host |
| 232 effects at seed 1 and one line for all 12 voices | Same 244 hashes across those runtimes, for 261 references total |
| 232 effects × four seeds | 928 finite renders, no silent takes, no true peak above −1 dBTP at meter precision |
| 12 voices × six emotions | 72 finite renders of the same sentence, maximum true peak −6.37 dBTP |
| Eight repository game scores | All 39 loops and five stingers passed `--strict`. No detected clicks. Loudness −16.40 to −15.94 LUFS and highest true peak −1.74 dBTP |
| The Lantern Road, whole piece with ten stems | 101.86 s, −16.01 LUFS, −1.99 dBTP, no detected clicks or critic notes |
| Browser playback | Three loop seams matched the concatenated stems sample for sample. A second player reused the cached cue without rendering |

The reference hashes cover engine samples before the browser resamples them for the output device.
The meters now use the actual WAV sample rate and agree with the Python reference on four test tones
at both 44.1 and 48 kHz. A 1,500 Hz tone exposed a 0.45 LU discrepancy in the previous filter.
Measured with the same corrected meter, the 17 old and new music excerpts differ by at most 0.162 LU.
The standalone studio build served 97 preprocessed scores, each playable with strict validation, and
included three songs directly. The Chromium test also verified playback, MIDI export and host volume
changes in an embedded frame. See [the golden tests](../test/golden.test.mjs) and
[Chromium checks](../tools/page_test.mjs).

### What agents wrote in games

I examined the first 30 commits adding game HTML files in a local 52in1 checkout at `fb898231`,
excluding the four project pages named `my-game-*`. In the remaining 64 files, 62 referenced
`MyGameAudio`. Static source inspection found `importABCBook` calls in 60 and `prepare` and
`preload` calls in 58 each. These counts describe code present, not player activity.

I could read 49 distinct ABC songbooks as literal data. I excluded dynamically assembled scores
and did not execute the game pages. All **297 loops and 85 stingers** arranged without repairs and
passed the audio thresholds. Measured loudness ranged from −16.88 to −15.76 LUFS. The highest
true peak was −1.08 dBTP. There were no detected clicks.

The importer reported nine references to drum layers that were silent in a tune. The critic reported
three horn-range issues and a repeated cello bar. These are score issues that `--strict` calls out.
Balance checks flagged 91 loops and 35 stingers in 34 books. All 126 flags concerned the 250–500 Hz
band. The three strongest flags were solo celesta, electric piano and marimba. The celesta played
D4–A4, within the measured band. Check the intended register before changing a solo melody.
For crowded arrangements, the per-part stem report shows which instruments compete.

### Cost and remaining work

A one-bar flute check on a 32-thread machine used 116 MiB peak resident memory after workers began
starting on demand, down from 539 MiB in the original checkout. That is a single local measurement.
The classic browser bundle measured 112,621 bytes after gzip compression, 19 bytes below the former
hard limit. The [current policy](../benchmarks/README.md) warns at 200 KiB and compares both builds.

Single-thread excerpt timings below are medians of three alternating runs after warm-up on one
i9-13900K logical CPU, Node 22.24.0. They measure rendering, excluding playback and file I/O.

| Score | 0.27.1 | 0.28.0 |
| --- | ---: | ---: |
| Chiptune | 534 ms | 522 ms |
| Orchestral | 3,946 ms | 3,543 ms |
| The Lantern Road | 1,530 ms | 1,540 ms |
| Moonlight | 1,829 ms | 2,106 ms |

Prioritize profiling long piano passages and cold starts on phones. Pre-render a cue when its first bar
needs live layer control. The streamed preview is one mix until the separate stems arrive.
For listening work, compare solo strings, piano and sparse keyboard cues in context. The existing
[listener results](../compare/README.md) are too limited to equate model scores with preference.
No new listener ratings or model rankings were collected for this audit.

## Reproduce the repository checks

```sh
npm ci
npm test
npm run check
npm run ears -- --strict songs/set_chiptune.mjs songs/set_synthwave.mjs songs/set_orchestral.mjs songs/lantern_road.mjs songs/chiptune.mjs songs/electronic.mjs songs/orchestral.mjs songs/rock.mjs
node tools/render.mjs lantern_road --workers 4 --stems
node tools/ears.mjs out/lantern_road.wav out/stems/lantern_road
npx playwright install chromium
npm run page:test
```

The optional Python comparisons use `MGA_PYTHON=1` and the dependencies in [CI](../.github/workflows/ci.yml).
The external game sample was a one-time read-only check. This project's tests need no other checkout.
