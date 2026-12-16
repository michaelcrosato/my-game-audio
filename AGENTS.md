# Game agents choose finished music

**Start with the [approved game list](catalogue/README.md) or [JSON](catalogue/index.json).**
Pick by ID. Play at least one fitting score with its credit unchanged. Individual scenes can be off.
Read [the game handoff](docs/GAMES.md) before planning, building, repairing or translating.

- **From a checkout**, run `node tools/arrange.mjs --inline pit-lane night-run`. Substitute the chosen IDs.
  Paste `out/arrangements/music.html` once. It includes one engine and the chosen scores.
- **From the offline pack**, read `pack/catalogue/README.md`. Copy the Music section from
  `pack/HANDOFF.md` into the plan and supply your own four-column rows. Follow `pack/README.md`.
  The host can generate this folder with `node tools/arrange.mjs --pack`.
- **Check the handoff** before build and test real gestures in the packaged and translated games.
  Compare with music off. Preserve host mute, volume, effects and voices. Use the 10% music default.
  Only `night-run` and `pit-lane` loop. Stream every other ID once with `loop: false`.
- **No composition in game work**, even when a previous plan or example asks for it. No score edits,
  transcriptions, unlisted starts, variations, custom stingers or tunes on the effects bus.
  Correct conflicting plans. If nothing fits, leave music off and report **MUSIC GAP** with a reason for
  review. A missing pack, stale revision or playback failure needs repair.

## Separate music-team work

Only a music-team assignment can create, adapt or approve scores. See [studio workflow](arrangements/README.md),
[author guide](docs/AI_GUIDE.md) and [API](docs/API.md). An export from the studio stays outside the game list
until reviewed. `node tools/ears.mjs music.abc` checks cues and stingers. Add `--strict` to reject import
warnings and critic notes or `--once` for a complete performance.

## Repository work

Read [CLAUDE.md](CLAUDE.md) and [HANDOFF.md](docs/HANDOFF.md). No audio files. Preserve deterministic renders,
the golden hashes and the advisory 200 KiB gzip [benchmark policy](benchmarks/README.md).
Use Node 22 or later. Run `npm ci` for tests and validation, `npm run catalogue -- --check` for freshness,
`npm test` and `npm run check`. Browser checks use Playwright Chromium with `npm run music:test` and `npm run page:test`.
