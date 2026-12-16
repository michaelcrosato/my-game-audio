# Game music selection · v0.29.0 release checks

16 December 2026 UTC · [Game list](../catalogue/README.md) · [Handoff](GAMES.md)

**Two fresh planners produced two plans. Two different fresh builders shipped two offline test pages.**
Both passed the score and playback check before and after a local French UI translation.
Each builder received only its plan and a staged pack. No builder had the task, checkout instructions,
source scores, prior discussion or help from the planner. These are synthetic briefs and local prototypes.
We updated the release engine and revision in the prototypes, keeping the same scores, then tested the archived copies again.

## Try the result

Download the pack and listening demos from the [v0.29.0 release](https://github.com/michaelcrosato/my-game-audio/releases/tag/v0.29.0).
Unpack both beside each other. Open `proof/race/game.html`
or `proof/puzzle/game.html` directly. Use the in-game music toggle to compare. The demos need no server.

| Brief | Choice and interaction | First verified playback from handoff |
| --- | --- | ---: |
| Apex Relay, a night driving time trial | Enter garage for `pit-lane` with `groove` at 0.35. Wait for readiness and Drive for `night-run`. Last lap raises `push` from 0 to 0.85 without restarting. Finish fades to car and crew. Try Drive immediately for car only. | About 75 s |
| Glasshouse, a botanical path puzzle | Enter for `satie-gymnopedie-1` once. Rotate tiles to connect the gate and orchid. Ask the gardener stops music for a voiced hint. Return starts the piece once again. | About 3 min |

Times are wall-clock observations to each builder's first successful browser probe, including their own
implementation work. Both joined the supplied UTF-8 engine, chosen data blocks and player, then wired
real game actions, volume, mute and disposal. Neither wrote notes or had a person intervene. The puzzle
planner chose beyond the puzzle shortlist based on the spacious opening. Shortlists are suggestions.

An intentionally stale copy asking for a new arrangement was stopped before dispatch. Fake CLI runs,
the corrected fixture, translations, playback repeats and negative tests do not count as new designs.
The final export includes the full MIT notice in the engine fragment, after one builder included it
manually. I added it to the puzzle package and reduced only its repeated button effect. The scores
are byte-identical to the trusted fragments.

## Verification and listening

The host extracted both archives into a fresh directory and rechecked all 111 pack files. It parsed
the pages as data, then used fresh, offline, sandboxed Chromium 153.0.8010.12 contexts. The host
matched SHA-256 at the player request and active instance, checked mode, entry, layers, advancing
time and nonzero signal from the instance, post-volume music bus and master. Each page used one engine.

| Delivered page | First music request to scheduled start | Next start | Observed outcome |
| --- | ---: | ---: | --- |
| Race | 511 ms | 50 ms | Same race clock through the layer change, then off |
| Race, translated | 489 ms | 50 ms | Same |
| Puzzle | 310 ms | 316 ms | Music off for the hint, single pass on return |
| Puzzle, translated | 300 ms | 343 ms | Same |

These are individual runs at the default 10% level. Times exclude speaker latency.
The local translation fixtures changed UI strings and preserved audio blocks. No translation-quality
review was performed. Earlier probes of the same games in Firefox 155 and WebKit 26.6
also played both games with the local test server closed before input. Both completed the puzzle,
muted, resumed and changed the race layer on the original clock. WebKit's initial intercepted run
blocked the in-memory worker. Loading the same page from a temporary loopback origin avoided that
test harness problem. These extra checks were functional probes. The full digest trace ran in Chromium.

An audio-capable model reviewed short captures from the games' actual master output, including the garage, driving
with and without music, the final lap, tile turns and gardener speech. The base beat left engine
pitch changes, the tire hiss and impacts clear. The extra guitar was more prominent. The listening recommendation is to reserve
it for the last lap. The puzzle's repeated button clicks stood out over the piano. At 0.2 effect
volume the clicks stayed distinct and a music-off capture peaked at −15.1 dBFS, down from −1.1.
I heard no extraneous click around the head transition or the repeat in either rendered loop.
The review did not cover all 104 works, physical speakers, real vehicles or a human player study.

| Render | Integrated LUFS | True peak | Detected clicks |
| --- | ---: | ---: | ---: |
| Night Run, two passes | −16.02 | −1.70 dBTP | 0 |
| Pit Lane, two passes | −16.02 | −2.10 dBTP | 0 |
| Satie, complete | −16.26 | −2.00 dBTP | 0 |

Both game cues passed strict checks. Satie passed with a low-mid advisory at 41% of energy.
The builder observed one stream and silence at 183.5 seconds. A separate automatic test waited for
Auld Lang Syne to end naturally. A valid static page, credit or preload alone never counted as playback.

## Performance and payload

Linux x64, Core i9-13900K, Node 22.24.0 and Chromium 153 on a shared desktop. Timing and listening
measurements below used the release candidate before the version string changed. The classic engine
used 309,202 bytes raw and **114,305 bytes gzip** (111.63 KiB), 23 gzip bytes more than #50.
The 200 KiB warning remains advisory. No score, catalogue or checker is added to the browser engine.
Compact UTF-8 score data totals 6,090,286 bytes across 104 exports. The race embeds 16,301 bytes
and the puzzle 7,779 bytes of that total. Payload sizes exclude surrounding HTML and the engine.

- The existing comparison ran five trials per profile against the pinned v0.28.0 baseline. Its standard
  cue started in a median 313.3 ms cold, 56.2 ms cached and was ready after 2,260.1 ms. Decoded
  buffers were 29,070,720 bytes. Median p95 and longest frame gaps were 16.8 and 18.5 ms.
  With the page thread throttled 4×, orchestra rendered at 3.324× real time and piano at 8.821×.
  The speedups since v0.28.0 predate this selection work. All ten reference fingerprints matched.
- In the separate worker benchmark pinned to two efficiency cores, the current orchestra and piano
  each had zero skipped audio across three cold runs. Median starts were 2,210 and 624 ms.
  The reference orchestra skipped 688–758 ms on all three runs. Original benchmark files are unchanged.
- In three fresh two-core runs of the racing game, garage start took 1.09–1.34 s. Race preparation
  completed 15.20–15.63 s after the garage request. A ready start took 51 ms each time. A separate
  direct cold race control bypassing the game's readiness rule took 3.61–3.85 s. No positive catch-up
  offsets were observed in the sampled stream starts. Both loops together held 58,692,320 bytes in
  decoded buffers, excluding worker, cache and other browser memory.
- Garage and drive frame gaps were typically short (p95 17.2–17.6 ms), but the longest gap reached
  310–332 ms on cold saves. A separate prepared control showed a 315 ms long task during loading.
  With `cache: false` the longest gaps in three prepared trials were 57–79 ms. This trades away reuse
  after a reload. The default stays enabled. Driving immediately stayed car-only through the last lap
  even after preparation completed, with a nonzero effects meter.

The two-core runs used CPUs 21 and 22. Neither that restriction nor DevTools throttling reproduces
a six- or seven-year-old device. Check a physical device before promising a deadline on older hardware.

## Checks and limits

- Node 22.24.0 with Python import and ears checks enabled. `npm test` passed 623, skipped the four
  expected non-streamable comparisons and failed zero. The verification used a clean copy of the release sources.
- `npm run check`, `npm run golden`, `node tools/build.mjs --check` and
  `npm run catalogue -- --check` passed. A second independent export matched all 104 score
  fragments and the checked-in Markdown and JSON. `npm run page:test` passed 53 checks,
  including equality of all 17 song and 244 sound and voice hashes with Node. The standard
  four-song cue and stinger run passed all 35 checks.
- `npm run music:test` exercised both CLI and offline paths, real gestures, switches, layers,
  volume, mute, slow preparation, one-shot ending and nonzero effects with music off. Tests
  rejected edits with copied credits, missing assets, unplanned engines or scores, idle decoys,
  unauthorized stingers and layers, looping a full work, silent output and translated mutations.
  The host holds unexercised actions, suspected prose conflicts, musical jingles on the effects bus
  and whole-game gaps for review. Observing a finite route cannot exclude all possible music
  hidden in arbitrary game code. A reviewer still decides whether the choice fits.
- A local staged rehearsal with two stub CLIs blocked a stale plan before a builder call and
  delivered the corrected plan and pack without the original brief. Actual music selection and
  playback were verified separately in the two fresh builds.

## Release checksums

To verify either page with the [host checker](GAMES.md), extract both archives together.
Use `--pack pack` with the matching plan and pages under `proof/race/` or `proof/puzzle/`.

| Item | Bytes | SHA-256 |
| --- | ---: | --- |
| `my-game-audio-0.29.0-pack.zip` | 1,077,581 | `d96435c3ded78baff8c5cbf904beb225cf1d1657b70ca48391e61856b054514f` |
| `my-game-audio-0.29.0-demos.zip` | 524,693 | `b671239e12eb390ee13eeb269d7dff78450cc083f442ec5cddc7311528b85458` |

To repeat the standard profiles run `npm run benchmark -- --compare --runs 5` with the pinned
baseline available in Git history. On Linux with equivalent CPU topology the worker comparison used
`taskset -c 21,22 node tools/benchmark-stream.mjs --runs 3`.
