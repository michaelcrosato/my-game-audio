# For agents

This repository makes music, sound effects and voices from code and sheet music. What you may do depends on your task.

## Building a game

**Choose finished music by ID** from [the list by scene](catalogue/README.md) ([JSON](catalogue/index.json)). Read
[the game guide](docs/GAMES.md) before planning, building, repairing or translating.

- **From a checkout**: `node tools/arrange.mjs --inline pit-lane open-road` with your IDs. Paste
  `out/arrangements/music.html` once. It has one engine, the scores and a player.
- **From the offline pack**: read `pack/catalogue/README.md`, copy the Music section of `pack/HANDOFF.md` into the plan with
  your own rows, and follow `pack/README.md`. The host makes the folder with `node tools/arrange.mjs --pack`.
- **Loops** go round for as long as the scene lasts. `intensity` moves one marked I from calm to the whole orchestra.
  `finish` plays the ending of one marked E. **Whole pieces** play once: `loop: false`.
- Play at least one fitting score, credit and notes unchanged. Any scene can be silent. Keep the 10% music default and the
  host's mute, volume, effects and voices.
- **Do not compose**, even when an older plan asks: no score edits, transcriptions, unlisted starts, variations or tunes made
  of effects. If nothing fits, leave music off and report **MUSIC GAP** with a reason. A missing pack, a stale
  revision or a playback failure is a fault to repair.
- Check the plan before building and the game after packaging and translating (section 4 of the guide).

## Making music

A music assignment writes or adapts scores. [AI_GUIDE.md](docs/AI_GUIDE.md) teaches it, [API.md](docs/API.md) has every
function, and [arrangements/README.md](arrangements/README.md) says how a piece gets on the game list.
`npm run ears -- music.abc` checks a score and its sound. Write sheet music, not audio code.

## Changing this repository

Read [CLAUDE.md](CLAUDE.md) and the [handoff](docs/HANDOFF.md). No audio files, deterministic renders, golden hashes kept on
purpose, Node 22 or later. `npm ci`, then `npm test` and `npm run check`. Browser checks: `npm run music:test` and
`npm run page:test`.
