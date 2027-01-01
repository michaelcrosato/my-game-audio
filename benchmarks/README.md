# Browser performance and download size

**200 KiB gzipped is a prompt to measure.** A larger script can ship. The comparison helps decide
whether players benefit from the added code and where slower devices need help.

The v0.28.0 reference script is **112,621 bytes gzipped (109.98 KiB)**. The
[piano and orchestra comparison](RENDERING.md) covers the updated build, including playback on two
efficiency cores and memory during long pieces. The measurement uses gzip level 9 on the exact bytes of
[the classic script](../dist/my-game-audio.js), including its worker. The build also prints the sizes of the ES
module and of `my-game-audio.game.js`, which is what a game embeds since 0.32.0: the same engine without the importers, a third
smaller. The studio, test page and scores are outside this download.

## What happens at 200 KiB

- At or above 204,800 compressed bytes, both `npm run build` and `node tools/build.mjs --check`
  print a warning. A mismatch between source and `dist/` still fails the freshness check.
- [CI](../.github/workflows/ci.yml) adds a GitHub Actions warning and size summary. It compares a
  pull request with its base and a push with its previous commit. Crossing from below runs a separate,
  non-blocking benchmark job. An unknown previous size also triggers the job when over budget.
  Later pushes that stay over the threshold keep the warning. A PR whose base is still below the
  threshold can run the comparison again.
- The job runs the new script and [v0.28.0](https://github.com/michaelcrosato/my-game-audio/tree/v0.28.0)
  on the same runner, alternating the order over five trials per profile. Its job summary and downloadable
  `browser-benchmark-<commit>` artifact contain a Markdown comparison and raw JSON. The benchmark
  has no speed or size pass mark. Keep the comparison with the release notes when reviewing the change.
- Compare added and removed presets, effects, voices, techniques and API exports with the extra bytes.
  Look at changed audio fingerprints and the changelog for changes to existing sounds. Listen to the
  changed sounds in a game. More features or a different fingerprint alone cannot establish quality.

## Baseline measured on 15 December 2026

[Raw results](baseline.json) · [Fixed scores](scores.json) · [Engine revision](https://github.com/michaelcrosato/my-game-audio/commit/16ae02d704370d28c0cefcc7c4a12d49e9e6dd70)

Five trials per profile in Chromium 153.0.8010.12 on Linux x64, Intel Core i9-13900K, 30.5 GiB RAM,
Node 24.22.3. This was a shared machine. Timing varied between runs, so use the paired result from the
same device for decisions about a new version. The saved baseline stays unchanged across future builds.

| Game playback with workers | Median | Observed range |
| --- | ---: | ---: |
| Initialize the downloaded script | 9.3 ms | 8.8–18.5 ms |
| Streamed music start, cold | 466.9 ms | 386.6–670 ms |
| Repeat from memory | 51.0 ms | 46.5–76.8 ms |
| Exact loop buffers ready from cold | 3.88 s | 3.27–5.39 s |
| Frame gap, 95th percentile while preparing | 16.9 ms | 16.8–19.0 ms |
| First coin effect prepared | 48.9 ms | 34.6–72.2 ms |

The decoded Ember Run cue occupies **27.72 MiB** of stereo float buffers. This counts unique head,
loop and entry buffers at 44.1 kHz. Browser, worker, temporary render and game memory are additional.
The script has 65 instrument preset entries including percussion, 232 effects, 10 sound models,
12 voices, six emotions, 11 playing techniques and 74 public API exports.

| Single-thread workload | Native median | 4× CPU slowdown median | Slowest throttled trial |
| --- | ---: | ---: | ---: |
| Chip, 39.90 s | 26.52× | 8.82× | 5.78× |
| Piano, 22.83 s | 17.48× | 5.72× | 3.53× |
| Orchestra, 21.50 s | 5.05× | 1.30× | 0.97× |
| Band, 17.50 s | 11.16× | 2.95× | 2.81× |
| Synth, 11.10 s | 16.21× | 4.46× | 3.99× |
| Import the ABC songbook | 16.3 ms | 51.2 ms | 94.8 ms |
| Synthesize four effects | 309 ms | 1,301 ms | 1,344 ms |
| Synthesize a line of dialogue | 25.1 ms | 95.8 ms | 354.8 ms |

At 1× a thread produces one second of audio per second. **The orchestra fell below real time in
one of five slower trials.** For a heavy cue, use `await player.prepare(song, cue)` during a loading
screen. Preload effects needed on the first frame. All five reference renders passed the audio
checks, with zero detected clicks. Loudness ranged from −16.11 to −16.00 LUFS and the highest
true peak was −1.95 dBTP.

## Run it again

```sh
npm ci
npx playwright install chromium
npm run build
npm run benchmark -- --runs 5
```

Open `out/benchmark/report.md` for the comparison or `out/benchmark/results.json` for every trial.
The default is three trials. If the script differs, the benchmark loads the original from Git and
verifies its SHA-256. A shallow checkout may need `git fetch origin tag v0.28.0`. Use `--compare` to
exercise the paired run even when both scripts are identical. The command measures `dist/` as built.
It writes only to the ignored `out/benchmark/` directory and never rewrites the baseline.

### Check newer and six- to seven-year-old hardware

`npm run benchmark -- --device` builds only `out/benchmark/device.html`. Copy that one file to
each device. The page carries both builds when they differ. Open it in an updated browser, choose
three or five trials and press **Run on this device**. Keep the tab visible and record device model,
browser, power state and thermal conditions with the downloaded JSON. There is no upload.

Test at least one current device and a representative 2019–2020 device, including a phone if the game
targets phones. Compare cold starts and frame gaps, check the slowest orchestral run, and try a busy
game scene with music and speech over repeated effects. Watch for audio gaps and memory pressure
during scene changes. The CPU slowdown above is a stress test on the desktop. It cannot establish
support for a specific older processor, thermal limit, memory capacity or audio driver.

## Measurement method

- The [runner](../tools/benchmark.mjs) opens a fresh page for each trial. The [browser workload](../tools/benchmark-browser.mjs)
  measures script initialization with the source already in memory. It excludes network transfer.
- The native profile uses the game player, muted, with the usual render workers. IndexedDB is disabled
  to isolate an uncached start and a replay from the player's in-memory cache. Start time ends when the
  audio context reaches the scheduled start, excluding speaker latency. Frame gaps use animation-frame
  callbacks on an otherwise empty page. These are separate from graphics costs in a game.
- Chromium's 4× CPU slowdown applies to the page thread. Both profiles run the same synchronous renders
  on that thread. Worker startup and playback timings are reported only for native hardware.
- The fixed inputs are frozen data from v0.28.0. Ember Run plays its full form. The excerpts are the
  first four bars of Moonlight, intro and theme of the orchestral demo, intro and verse of rock,
  and the electronic intro, each with a 1.5 s tail. The import test uses the Meadow example from
  [GAMES.md](../docs/GAMES.md). The effects are coin, step_grass, thunder and amb_rain with seed 1.
  The villager says the golden-test line with seed 1. The first native trial captures signal metrics
  outside timed intervals. The engine's own ears check music, and the fingerprints flag sample changes
  for review. The existing SHA-256 golden tests remain separate.
