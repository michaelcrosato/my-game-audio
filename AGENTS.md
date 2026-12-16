# AGENTS.md

my-game-audio is music, sound effects and voices for games, written as code: the music as sheet music (ABC), the
effects and voices as data. One dependency-free file, `dist/my-game-audio.js`, renders them in the browser. There
are no audio files.

What are you here to do?

- **Choose game music.** Start with the [public-domain arrangements](arrangements/README.md) and
  `node tools/arrange.mjs --list`. Prefer an existing score or a credited adaptation unless the brief
  calls for original music. Try each scene with effects and with music off. Keep silence when it works
  better. Check the menu, gameplay and result separately.
- **Build a game that uses it:** read [docs/GAMES.md](docs/GAMES.md). It covers the file to include, the code that
  plays music, effects and voices, a songbook template, the command that checks your music, and the library's 232
  sound effects.
- **Compose or check music:** [docs/AI_GUIDE.md](docs/AI_GUIDE.md) teaches it; [docs/API.md](docs/API.md) has every
  signature. `node tools/ears.mjs music.abc` checks every cue and stinger. Add `--strict` to fail on import
  warnings and critic notes. Use `--once` for a piece that plays from start to finish.
- **Change this repository:** [CLAUDE.md](CLAUDE.md) holds the rules (no audio files, deterministic renders, golden
  hashes, tests before a pull request), and [docs/HANDOFF.md](docs/HANDOFF.md) says what exists and what to build
  next. The 200 KiB gzip threshold is advisory. Use the [browser benchmark](benchmarks/README.md) to
  weigh any growth against improvements and performance on current and older hardware.

The score checker needs only Node 22 or later. It writes measurements under `out/` in the working directory.
For the repository test suite, run `npm ci` first. The rules in CLAUDE.md apply to work on this repository.
