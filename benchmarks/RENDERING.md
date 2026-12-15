# Rendering piano and orchestra on slower CPUs

15 December 2026 · [Fixed scores](scores.json) · [Original benchmark](README.md) · [Worker trials](streams.json)

Both builds use the same scores, 44.1 kHz stereo output, instruments, players, piano partials,
effects and mastering. The updated classic script is **113,940 bytes gzipped (111.27 KiB)**,
1,319 bytes more than the v0.28.0 reference. Both builds carry the same audio version. The
[worker results](streams.json) identify the scripts by SHA-256.

## Rendering on one thread

[All browser trials](rendering.json) · [Benchmark method](README.md#measurement-method)

We ran both scripts in fresh Chromium pages on the same desktop, alternating which went first
over five trials per profile. The times below are medians. A speed of 1× means a second of
audio takes one second to render. The 4× CPU slowdown applies to the page thread only.

| Score and CPU profile | v0.28.0 | Updated | Time saved | Updated speed | Slowest updated trial |
| --- | ---: | ---: | ---: | ---: | ---: |
| Orchestra, 21.50 s · native | 5.29 s | 1.86 s | 64.8% | 11.54× | 6.83× |
| Piano, 22.83 s · native | 1.35 s | 0.72 s | 46.7% | 31.77× | 16.87× |
| Orchestra, 21.50 s · 4× slowdown | 20.01 s | 7.90 s | 60.5% | 2.72× | 2.40× |
| Piano, 22.83 s · 4× slowdown | 6.63 s | 3.05 s | 54.1% | 7.50× | 7.27× |

On the slower profile, the orchestra's median rose from **1.07× to 2.72×** real time. The
reference fell below real time in one trial at 0.76×. The updated orchestra and piano were
faster in every matched trial on both profiles. These percentages compare the two medians.
Load varied on the shared desktop, so compare builds from this run together.

The native chiptune loop was ready in 2.61 seconds, down from 4.38 seconds. Some short timings
went up. Median script initialization rose from 10.6 to 13.6 ms, cached replay from 56.7 to
72.7 ms and the first coin preload from 46.6 to 64.2 ms. The native band render took 2.4%
longer in the median and 28.5% less time on the slower profile.

A [follow-up check](render-checks.json) repeated cached chiptune playback four times on each
of 12 fresh pages per build. Both builds took a median 0.4 ms to schedule and gave Web Audio
the same 50 ms lead on all 96 calls. Median elapsed time to playback was 62.4 ms for the
reference and 62.0 ms for the update. Script initialization and the first coin preload were
still slightly slower in that check, by 1.25 and 7.45 ms respectively.

## Playback with workers on two efficiency cores

The original orchestra rendered faster than real time overall, yet its second chunk arrived late
in all five plays. It skipped a median of **944 ms** to catch up to the audio clock. The updated
player scheduled every chunk on time in all ten plays across the two scores.

| Median from a cold start | v0.28.0 | Updated | Time saved |
| --- | ---: | ---: | ---: |
| Orchestra, first buffer ready | 7,933 ms | 1,885 ms | 76.2% |
| Orchestra, playback starts | 7,983 ms | 2,438 ms | 69.5% |
| Orchestra, all buffers ready | 13,287 ms | 5,122 ms | 61.5% |
| Piano, first buffer ready | 2,690 ms | 589 ms | 78.1% |
| Piano, playback starts | 2,738 ms | 649 ms | 76.3% |
| Piano, all buffers ready | 7,221 ms | 3,320 ms | 54.0% |

A cold start from silence now checks how long the first chunk took to prepare. If it took longer
than the chunk plays, the player adds the overrun to its usual 50 ms lead, capped at half the
first chunk. This allowed up to 490 ms extra for the orchestra. The piano started without
extra buffering. Prepared loops and transitions keep their usual timing. For a tightly timed first
beat, use `await player.prepare(song, cue)` during loading.

Run [the playback check](../tools/benchmark-stream.mjs) with `node tools/benchmark-stream.mjs --runs 5`.
It runs each score once per trial in a fresh Chromium page with caching off and the default workers.
It alternates the build order. The test uses `music(song, { loop: false })` to isolate the stream.
Start time ends when the audio clock reaches the scheduled start. The test records the offsets passed
to Web Audio for late chunks and checks for missing frames. It writes `out/benchmark/streams.json`.

These runs used Linux x64, Chromium 153.0.8010.12, Node 24.22.3 and a shared Core i9-13900K with
30.5 GiB RAM. We restricted the entire browser and its workers to two efficiency cores with
`taskset -c 21,22 node tools/benchmark-stream.mjs --runs 5`. Core numbers depend on the machine.
The page was muted. Speaker latency, thermal limits and the cost of drawing a game are outside
these measurements. Use the [offline device test](README.md#check-newer-and-six--to-seven-year-old-hardware)
on a real 2019–2020 phone or computer before drawing conclusions about that device.

## Long pieces and audio checks

We rendered the complete 372-second first movement of Moonlight in fresh Node 24.22.3
processes on the same host. The offline comparison alternated builds over three trials pinned
to one efficiency core. Median time fell from **26.16 to 19.23 seconds**. The streaming check
used one pair on another efficiency core, a two-second first window and six-second windows
thereafter. All 63 chunks matched the reference.

| Peak process memory for Moonlight | v0.28.0 | Updated | Reduction |
| --- | ---: | ---: | ---: |
| Whole piece, median | 612.6 MiB | 457.3 MiB | 25.3% |
| Streaming, one pair | 335.7 MiB | 203.3 MiB | 39.4% |

The [individual readings and hashes](render-checks.json) use Linux `process.resourceUsage().maxRSS`,
including Node, the arrangement and intermediate buffers. The streaming check hashed chunks
as they arrived and released them. Games that retain decoded audio need additional memory.

The two fixed stereo renders matched v0.28.0 byte for byte in Chromium 153, Firefox 155 and
WebKit 26.6. Node also matched all five complete scores tested, including Beethoven's Fifth,
the first movement of Moonlight Sonata, Mozart's Alla Turca, The Last Lantern and the orchestral
cue set. The five benchmark game cues matched across head, entry and loop buffers.

The JavaScript and Python meters found zero clicks in the full four-worker renders of The Last
Lantern and Moonlight. They measured −16.00 and −16.03 LUFS respectively and true peaks near
−2 dBTP. Both retained their low-mid energy advisories. The original golden hashes still cover
17 music excerpts, 232 effects and 12 voices.

## Where the savings came from

- The piano advances two partials in parallel, retaining the original order of addition, 256-frame
  decay checks and exact damper positions. Its temporary sample buffer occupies 2 KiB.
- The orchestra converts dynamics to gain once per control block. Bowed strings compute vibrato
  and bow pressure in blocks using the same phase increments. The EQ and vowel filters skip
  rests once their feedback is far below the smallest value a float track can store.
- Early reflections read the send directly. The stereo master keeps a short limiter history and
  measures loudness at block boundaries. Synchronous mixes reuse tracks and streams recycle
  samples after the last window that can need them.
- The loudness preview, cue head and entry only mix as far as the player needs. Every tail of
  the repeating body still folds into the loop. Sections whose players share a random sequence
  still synthesize their full notes.
