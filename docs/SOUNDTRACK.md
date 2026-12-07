# The player's own soundtrack: research, decision and plan

Proposed 2026-12-07. **Nothing here is built.** The owner asked for a system like the Xbox 360's custom soundtracks:
a player picks their own music for a game's scenarios (title, exploring, battle, boss and so on), in a Basic and an
Advanced setting. Every game built on the player supports it with no extra work. The owner called it "a crutch",
for use while agents learn to write good music, and possibly the project's defining system. This file holds:

- the research;
- a comparison with what exists;
- the decision it asks of the owner;
- a design, and a plan in phases.

`docs/HANDOFF.md` (M15) holds the plan's boxes.

How it was researched (2026-12-07): six strands, then a seventh agent that argued against adopting it, as hard as
it honestly could:

- a measured spike in headless Chromium;
- a working prototype in this engine;
- the web platform;
- consoles;
- games and mods;
- law, players and strategy.

Unless a line says otherwise:

- Measurements ran on a 4-core container, in Chromium 158 (Playwright 1.63's headless shell, a fake audio device)
  and Node 22.
- The audio was rendered by this engine. Commercial recordings were not tested.
- Allow ±20% on timings.

The prototype stayed in the session's scratch space and is not committed. Web sources are listed at the end.

## The answer

**As a replacement for the game's music: no. As an addition: yes, built as a choice of source for each scenario.
The player's own files are the last source to arrive.**

1. **It does not raise what most players hear.**
   - It is opt-in, so players who never open a settings panel keep the game's music. Game music written the
     guide's way scores about 6.1 to 6.2 for enjoyment on Audiobox (M13, M14); the public-domain library's median is
     7.06.
   - The cheap version exists already. A game can let players turn its music down or off (`volume`, `mute`;
     `docs/GAMES.md` asks for both in a settings menu).
   - 296 of the 320 game files in 52in1 that embed the engine read the hub's settings, which include a music
     volume. Counted at `ef3fad3`: at least 158 multiply their music by it.
   - On phones, Web Audio leaves the player's music app playing. This is documented but not checked on a device:
     iOS gives Web Audio the mixing 'ambient' session, and Android gives it no audio focus.
2. **Files lose what makes game music fit the game.**
   - A file has no intro, no loop point, no layers and no bar lines.
   - Of the 248 games counted in M12, 199 use layers and 224 play stingers, each written in its song's key.
   - Bar-synced changes cannot be had from arbitrary files. Bar lines found automatically were right for 12 of 42
     clean synthetic pieces.
   - What works for files is a crossfade when the scene changes.
3. **Demand is for music while playing, not for music that follows the scene.**
   - 56% of web gamers listen to music while playing (Poki, 2026).
   - PlayStation 4 players streamed more than 190 million hours of Spotify in its first nine months there, mostly
     in shooters and sports games.
   - No survey or telemetry measures demand for player music matched to the scene. The precedents are PC games and
     mods: Morrowind's and Oblivion's music folders, Gran Turismo 6's three playlists, and Skyrim mods.
4. **It brings risks the rest of the engine does not have:**
   - a Microsoft patent on music replacement in a gaming system, in force until about 2028-04-17 (Law, below);
   - Safari deletes stored files after 7 days without a visit;
   - iPhone pages cannot reach the Music app's library;
   - streamers who play their own tracks face DMCA claims;
   - offline renders and the golden hashes cannot check a playback path built on media elements.
5. **What is worth building is the system: a shared vocabulary of scenarios, and a choice of source for each.**
   - The scenario table and the seam cost 1,236 B gzipped in the core (measured), inside the budget.
   - Agents gain from it: a songbook says what each cue is for.
   - A site can follow a game's scenes.
   - Every later source plugs into it.
6. **The crutch that helps now is music rendered from sheet music.** Let a player switch a game to:
   - one of this repository's checked soundtracks: the chiptune, orchestral and synthwave sets, 1.7 to 2.3 KB
     gzipped each, ten cues each, every cue passing the ears;
   - library pieces mapped to scenarios;
   - "my music app": the game's music muted, its effects and voices kept.

   This needs no files and no storage, stays deterministic, is safe to stream, and stays inside the north star.
7. **The player's own files come third, as an optional add-on, after three gates:**
   - checks on iPhones and Android phones;
   - a freedom-to-operate opinion on the patent, or its expiry;
   - signs that players use the second step.

**Decisions for the owner:**

- Approve the order below, or choose another.
- Packaging. Either keep the core to the scenario table and a seam (1,236 B, leaving 777 B of the 110 KB budget)
  and put the runtime in an add-on, or raise the budget to about 114 KB so that games on 0.28 and later play the
  player's music with no second script. With everything in the core, the prototype measured +3,025 B, which is
  1,012 B over the budget.
- Where 52in1's settings live: a hub page that sends them to each game (recommended, below), or a database on the
  games' origin that the games read.
- A patent opinion now, or the files module after 2028-04-17.

## What exists today

- **In this engine:**
  - Each game's agent writes a songbook of cues.
  - `music(song, { cue })` plays a cue's intro, then its loop. `cue(name)` changes cue on the next bar,
    `layer()` fades stems, and `sting()` plays a stinger in the song's key over the music.
  - The buses are master, music, sfx and voice, each with volume and mute. Music starts at 10%.
- **On 52in1:** the hub sends its master, music and effects volumes to every game through a companion script it
  injects. The companion applies the master itself; each game applies the music volume.
- **On consoles today:** music apps play over games, and the game's own music slider is the player's control.

## What the research found

### Consoles and platforms

- **The Xbox 360 (2005):**
  - Games tagged their background music. When the player started music from the Guide, the system muted only that
    stream and crossfaded to the player's; effects and voices kept playing (Microsoft's patent).
  - Non-interactive video could take the music back.
  - Certification made it universal. The rule, TCR #024, is known only from secondhand copies.
  - It knew nothing of the game's situation.
  - Composers called it "clunky and artless" (Harlin, 2008). They accepted it in racing games, where the soundtrack
    is "a jukebox" (Jacques, 2011).
- **The original Xbox (2001)** remembered a soundtrack per game (patent US 6,981,918).
- **The PlayStation 3 (firmware 2.40, 2008)** left custom soundtracks to each game, as an opt-in. No count of the
  games that took it up was found.
- **Later platforms moved music into the system:**
  - the PlayStation 4's USB player (2014) and Spotify (2015);
  - the Xbox One's background music (August 2016), "one of the most-requested fan features";
  - the Xbox Series and the PlayStation 5.

  On all of them, music apps play over games, and the game's own music is left to its slider. Steam's player lost
  local files in 2023 (community reports). Switch never offered any of it.
- **The 360's tag survives as a hint and a category.**
  - On iOS, `secondaryAudioShouldBeSilencedHint` tells a game to mute its soundtrack while the player's music
    plays, keeping its effects. Apple's guidelines tell games not to stop music from another app if they don't
    need to.
  - On Windows, game music in the GameMedia category mutes when a music app plays.
- **No platform ever knew more than which game was running.**

### Games, mods and middleware

- **Slots the player fills:**
  - Morrowind: Explore and Battle folders, plus three fixed files.
  - Oblivion: Explore, Public, Dungeon, Battle and Special folders.
  - Terraria: resource packs replace any of 104 music IDs.
  - Minecraft: weighted sound events.
  - Doom and Quake: one track per map.
  - Gran Turismo 6: Race, Menu and Slideshow playlists.
  - Crypt of the NecroDancer: one song per level, with manual beats when detection fails.
- **A radio inside the game:** GTA's Self Radio, The Sims' stations, and Euro Truck Simulator 2's player and radio.
  In 2026 ETS2 added a curated Game Radio, with a stream-safe station and a streamer mode.
- **What went wrong, and how it was fixed:**
  - Battle music for trivial fights (Skyrim's threat ratio, modded both ways): a minimum stay.
  - The area music restarting after every fight (Oblivion): resume where it stopped. Wwise has "Last Exit
    Position", Mount & Blade: Warband marks the tracks that may continue, and Minecraft does not cut the music on a
    biome change.
  - Mismatched loudness (Terraria needed a patch; GT6 and Sims players report it): measure each file and match it.
  - Gaps in MP3 loops (Terraria, Doom): crossfade instead of looping.
  - Setup friction (fixed file names, conversions, scans): pick files inside the game.
  - A service that shut down (Forza Horizon 3's OneDrive music, 2019): local files only.
- **Middleware names the switching rules:**
  - Wwise: leave now, on the next beat or on the next bar; enter at the last exit position; a stinger ignores a
    repeat within a set time.
  - FMOD: jumps quantised to the beat; shuffle without repeats.

  Good switching comes from these rules, tuned by ear.

### Players

- 56% of web gamers listen to music while playing (2,000 people in the US and UK who play web games weekly; Atomik
  Research for Poki, May 2026). The most common session runs 11 to 20 minutes across two or three games.
- PlayStation Music (Spotify) had nearly 11 million downloads and more than 190 million hours by January 2016. Its
  top games were Call of Duty: Advanced Warfare, Destiny, FIFA 15 and NBA 2K15.
- Nothing measures how many players would set music per scenario. The idea that few players change any setting
  rests on old, non-game data.

### The browser (late 2026)

| | Chrome, Edge | Firefox | Safari (macOS) | Safari (iOS) | Chrome (Android) |
| --- | --- | --- | --- | --- | --- |
| Pick files (`<input type=file multiple>`) | yes | yes | yes | yes, from the Files app | yes |
| Pick a folder (`webkitdirectory`) | yes | yes | yes | 18.4 on | 132 on |
| Keep access without a copy (File System Access; top-level pages only) | 86 on | no | no | no | 132 on |
| MP3, FLAC, WAV | yes | yes | yes | yes | yes |
| AAC (.m4a) | yes | with the system's decoders | yes | yes | yes |
| Ogg Vorbis, Opus | yes | yes | 18.4 on | 18.4 on | yes |
| ALAC | no | no | yes | yes | no |
| Stored copies kept | until evicted | until evicted | deleted after 7 days without a visit | the same; home-screen apps exempt | until evicted |

What the spike and the prototype measured:

- **Stream the files; do not decode them.** Take a 6.2-minute track through an `<audio>` element and a
  `MediaElementAudioSourceNode` into the music bus:
  - it sounded 3 to 36 ms after starting;
  - memory rose by 66 to 93 MB at most;
  - the page's thread was held for at most 11 ms.

  Decoding the same track with `decodeAudioData`:

  - took 0.49 to 2.19 s, depending on the format;
  - peaked at 311 to 491 MB more;
  - held the page's thread for 79 to 132 ms.

  WebKit's bug tracker reports iOS killing a tab near 1.5 GB.
- **The engine's buses already carry a file.** A file on `player.bus('music')` followed volume (0.500 at 0.5),
  `duck()` (0.350), `mute` (0) and `say()` (0.647) with no engine change.
- **Loops.** `<audio loop>` left 6.4 to 21.6 ms of silence at every seam in Chromium, WAV and FLAC included. A
  decoded WAV looped seamlessly.
- **Crossfades.** Use equal-power curves, not linear ones. Over 2 s, a linear crossfade dipped to -21.3 LUFS
  (momentary) where equal-power held -18.4. Hard cuts left discontinuities of +44 to +60 dB, and `ears()` misses
  those in the middle of a sound.
- **Loudness.** The engine's `lufs` measures a minute of audio in 48 to 75 ms. It assumes 44.1 kHz and reads audio
  decoded at 48 kHz 0.11 LU off. ReplayGain and R128 tags are free when a file has them.
- **Tempo.**
  - `ears` found the tempo, within 4%, for 21 of 42 pieces.
  - Automatic bar lines were right for 12 of 42.
  - So files get no bar-synced changes. A tempo the player taps in belongs in Advanced only.
- **Storage.**
  - Files stored in IndexedDB came back after a reload in Chromium 158 and Firefox 155.
  - Safari deletes all storage a script can write, OPFS included, after 7 days of Safari use without a visit.
  - `persist()` was refused in a fresh profile.
  - Storage in a frame from another site is partitioned by the top-level site.
  - File pickers throw `SecurityError` in a cross-origin frame (measured).
- **Phones.**
  - An iPhone page reaches the Files app, not the Music library. This is inferred from forum and WebKit reports.
  - `accept="audio/*"` misbehaves on iOS (WebKit bug 242110).
  - Two media-element sources click in Safari 26 (WebKit bug 301824).
  - On Android, a media element of 5 s or more takes the audio focus and shows a media notification.
- **Streaming services are out.**
  - Spotify's policy says "Do not create a game", and forbids syncing with visual media and mixing.
  - Apple's MusicKit terms forbid synchronising its content with other content.
  - YouTube forbids separating the audio and background players.
  - Their audio cannot reach the page's Web Audio graph anyway.

### This engine: the prototype

- **The seam: 21 lines added and 2 removed in `engine/player.mjs` (0.27.2).**
  - `music()` (line 482) and `cue()` (608) ask the soundtrack before any render.
  - `layer()` (634) and `sting()` (655) check whether a file plays.
  - `stopInstance` (409) gains an `onStop` hook.
  - `dispose` and `unlock` gain one line each.
  - `volume`, `mute`, `duck`, `say` and `stop` are unchanged.
- **The game's clock keeps running.** A file instance carries the game cue's timing (`cueTiming`), so `pos`,
  `onBar`, `onBeat` and `at: 'bar'` keep the game's tempo. Under a file, beats came 375 to 425 ms apart at
  150 BPM (400 ms).
- **Size, gzipped.**
  - With the runtime in the core: +3,025 B, 1,012 B over the budget of 112,640 B.
  - With only the seam in the core: +254 B, and the runtime in a 7,834 B add-on.
  - The panel and the analysis: 5,529 B.
  - Measured again for this file: the scenario table in the core costs +977 B, and the table with the seam +1,236 B.
- **Checks.**
  - The prototype's own checks: 12 of 12 in headless Chromium.
  - The page test: 28 of 28.
  - `npm test`: 542 passing, 10 skipped. The one failure was the missing `docs/API.md` headings for its new exports.
  - The golden hashes were unchanged.
- **Scenarios from cue names** (52in1 at `ef3fad3`).
  - Names alone place 389 of 1,107 cue uses (35.1%).
  - The rest are mostly places in each game's own world: `main` 49, `dock` 15, `yard` 10.
  - Guessing calm or intense from tempo and note density was right 78.1% of the time on songbooks it was not
    fitted to, against 71.9% for always guessing calm.
  - A tag in the songbook is the exact fix.
- **Reach.** 320 game files in 52in1 embed the engine: 238 at 0.14.0, 15 at 0.16.0 and 67 at 0.27.1. None gets
  anything new without embedding a newer build, which also changes how its music sounds.

### Law (not legal advice)

- **Private playback of the player's own files** carries little exposure for the game or the engine:
  - The performance rights cover performing in public.
  - Decoding buffers are temporary copies.
  - A general-purpose player is liable only if it promotes infringement.

  So do not market it for ripped streams, and build no stream capture. Copying a file into browser storage makes a
  lasting copy, so copy only when the player asks. Private-copy rules vary across the EU, and the UK was not checked.
- **DRM-protected files** must fail with a message. Never circumvent the protection (17 USC 1201).
- **US 7,663,045 B2, "Music replacement in a gaming system"** (Microsoft):
  - Filed 2005-09-20 and granted 2010-02-16.
  - Google Patents lists it as active, with an adjusted expiration of 2028-04-17, and calls that status "an
    assumption and is not a legal conclusion".
  - Claims 1, 10 and 16 speak of a "gaming system", claim 24 of a console.
  - Claim 10's method determines that a user asked to replace the background music with an alternate stream, mutes
    the music and plays the alternate.

  That reads close to any mode in which the engine mutes a game's music and plays the player's files. Two modes sit
  further from it: "my music app", where only the game's music is muted, and soundtracks the engine renders from its
  own sheet music, which games have offered since the Game Boy's Tetris let players choose between its music types.
  An opinion is the owner's call.
- **Streamers.** Of the DMCA notices Twitch received from May 2020, more than 99% were for music playing in the
  background of a stream. A files mode needs a streamer switch and a line saying what is playing. The engine's own
  music is safe to stream by construction. YouTube's Content ID accepts no public-domain works as references. Even
  so, automated matching has claimed them by mistake: in 2018 Sony claimed a pianist's own Bach performance on
  Facebook.

## The options compared

| Option | What most players hear | Fit to the scene | Player's setup | Cost here | Risk | The north star |
| --- | --- | --- | --- | --- | --- | --- |
| A. Today: the game's music, which players can turn down or mute | the game's music | full: intros, loops, bar changes, layers, stingers | none | none | none | it is the north star |
| B. One playlist replaces all music (the Xbox 360) | the game's music | none: layers do nothing and stingers clash | pick files | runtime and panel, about 8 KB | patent, Safari storage, iOS, streamers | outside it |
| C. The player's files per scenario, Basic and Advanced | the game's music | partial: crossfades on scene changes; no layers or bar sync; stingers ducked | pick files per mood or scenario | as B, plus the Advanced extras | as B, plus wrong-mood picks (names place 35% of cues) | outside it |
| D. Soundtracks rendered from sheet music: this repository's sets, library pieces | the game's music, unless the player chooses | full, though a style can clash with the game | one switch | 1.2 KB core, plus packs (1.7 to 2.3 KB per set; about 31 KB for eight library pieces) | low | inside it |
| E. A source per scenario: the player's choice, otherwise the game's music (D's soundtracks, "my music app", then C's files) | the game's music | per source | none unless chosen | D now, C's add-on later | D's now, C's later | inside it, files aside |

The strategy strand scored the options as alternatives, on nine criteria from 1 to 5: A 40 of 45, D 34, E 30,
C 26, B 24. Read as additions to A, D and E are the ones worth building, and E is the long-term shape.

## The design

A sketch for review. Names may change; the rules are the point.

### Scenarios

| Scenario | Mood | A cue named, for example |
| --- | --- | --- |
| `title` | calm | title, start, intro, logo |
| `menu` | calm | menu, pause, shop, results |
| `exploration` | calm | explore, overworld, level, field |
| `town` | calm | town, village, hub, harbor |
| `dungeon` | calm | dungeon, cave, crypt, ruins |
| `ambience` | calm | ambience, rest, night |
| `credits` | calm | credits, ending, outro |
| `battle` | intense | battle, fight, combat, chase |
| `boss` | intense | boss, final, showdown |
| `victory` | jingle | victory, win, clear, fanfare |
| `defeat` | jingle | defeat, gameover, death |

A cue's scenario comes from the first of these that says:

1. the game's map, `createPlayer({ soundtrack: { map: { dock: 'town' } } })`;
2. the player's mapping for this game;
3. the song's tag;
4. the words of the cue's name;
5. for a song's only cue (`main`), its title.

A cue none of these places counts as calm, the mood games play most: 69 of the 96 songbook cues in 52in1 whose names
say their mood are calm. In Advanced, a setting can keep the game's music for such cues instead.

The tag is `%%scenario battle` under a `%%cue` or a `%%stinger`. A data song writes `scenarios: { fight: 'battle' }`.

- `%%scenario none` keeps the game's music for that cue always. Use it for a cue synced to a scene or critical to
  a rhythm.
- Tags must stay out of the cue key, so that tagging a song re-renders nothing. Today `cueKey` hashes the whole
  frozen song (`engine/loop.mjs:89`).
- The ABC reader already keeps unknown `%%` lines without a warning (`engine/abc.mjs:121`). A tag written today is
  harmless.

### Sources, Basic and Advanced

A source is where a scenario's music comes from:

- `game`: the game's own cue. This is the default.
- `off` ("my music app"):
  - the game's song instances are muted, while its clock keeps running;
  - stingers, effects and voices keep playing;
  - on iOS the session stays 'ambient', so the player's music app keeps playing.
- A soundtrack: a song this engine renders (this repository's sets, or library pieces in a pack), using the cue
  that matches the scenario. Intros, loops, bar-synced changes and its own layers work as in any song.
- `files`: the player's own files (phase 3).

**Basic** is one choice for the whole game, or the whole site:

- Game music
- Chiptune
- Orchestral
- Synthwave
- Classics
- My music app
- My files, as two lists, Calm and Intense, with jingles left to the game

**Advanced** adds to Basic and replaces nothing:

- a source for each scenario, with its list order, resume and crossfade;
- this game's cues mapped to scenarios (from the cues the page has played);
- the stinger policy and its depth;
- for files:
  - the game's layers mapped to a low-pass or a volume, or ignored;
  - the clock: the game's, or a tempo the player taps in, with ×2 and ÷2;
  - per track: a start offset, a gain and a tempo;
- the linger time;
- the streamer switch;
- export and import of the settings, without audio.

### Playback rules

1. **Any failure plays the game's music, never silence.** Failures include:
   - no settings, or settings that cannot be read;
   - a file missing or evicted;
   - a decode error;
   - a refused `play()`.
2. **The clock is the game's.** Whatever plays, `pos`, `onBar`, `onBeat` and `at: 'bar'` keep the game cue's tempo.
   Three opt-outs, for rhythm games and scenes synced to the music:
   - `createPlayer({ soundtrack: false })`;
   - `music(song, { soundtrack: false })`;
   - `%%scenario none`.
3. **Changes.**
   - Between a game cue and a soundtrack song: on the next bar line, as a cue change is today.
   - To or from a file: an equal-power crossfade, 1.5 s by default, starting on the game's next bar line.
4. **Resume and stay.**
   - Each list resumes where it stopped.
   - Calm music returns only after `linger` seconds without an intense cue, so short fights do not flip the lists.
   - Set the defaults by ear, after measuring how long games stay on each cue.
5. **Stingers stay the game's.** A stinger is written in its own song's key, which another source need not share.
   So over a soundtrack song or a file it ducks the music deeper (0.15 against 0.4), or is left out, by a setting.
6. **Loudness.** Measure each file once when it is added (BS.1770, or its ReplayGain or R128 tags) and trim it to
   -16 LUFS, like rendered music. Give the player's own music its own volume. At the 10% default, a -16 LUFS track
   plays at about -36 LUFS, likely too quiet for music a player chose. Set the default by ear.
7. **What is playing is shown, and one control returns to the game's music.** The streamer switch turns off every
   files source.

### Where it lives

- **The core** (`dist/my-game-audio.js`) holds:
  - the scenario table and `%%scenario`;
  - a scene event;
  - the seam that lets a source claim a cue;
  - settings handed to the player.

  The scenario table with the prototype's seam measured 1,236 B gzipped in one build, which leaves 777 B of the
  budget. The scene event and the tag's reading come on top, estimated at a few hundred bytes. The word list can
  shrink.
- **An add-on** (`dist/my-game-audio-soundtrack.js`, with its own budget) holds:
  - the sources: soundtracks, "my music app" and files;
  - the panel, Basic and Advanced;
  - the analysis.

  Packs (the sets, and the library pieces mapped to scenarios) are optional files beside it.
- **Settings.**
  - A standalone game reads one record per origin, `my-game-audio-soundtrack` in IndexedDB. Games only read it,
    opening it in a way that cannot create or upgrade it; only the panel writes it. This avoids the damage between
    games that made the render cache per page in 0.23.0.
  - On 52in1, the hub's settings page is the natural home, as the 360's Guide was. It keeps the record (and later
    the files) in 52in1.com's own storage, and sends them to each game frame with the settings it already sends. A
    Blob passes through `postMessage`.
  - This avoids three problems: partitioned storage, file pickers refused in frames, and a second library on the
    games' origin.
  - This repository supplies two things for it. The first is one documented global through which a host hands
    settings to every player on a page. The second is a mark on the engine's own media elements. 52in1's companion
    (`lib/hub/companion.js`) scales every media element that plays by its master volume, and puts the same master
    in front of every audio context's speakers. A file the engine plays through a media element also passes
    through its audio context, so without the mark it would get the master twice.
  - The hub page and the companion's changes are 52in1's, in its own repository.

### API sketch

Core:

```js
SCENARIOS                       // { title: { mood: 'calm', words: [...] }, ... }: 11 scenarios
scenarioOf(cue, song?, map?)    // 'battle' | ... | null
createPlayer({ soundtrack })    // false: never; or { map: { cueName: scenario }, settings }
player.music(song, { cue, soundtrack: false })   // this call keeps the game's music
player.onScene(fn)              // fn({ song, cue, scenario, mood, source, at }) on every music change; cancellable
player.soundtrack               // { settings, set(settings), playing, sourceOf(scenario) }; null with soundtrack: false
```

Add-on:

```js
openSoundtrack(player, { parent })   // the panel, Basic and Advanced; keeps key presses from the game while open
editSoundtrack({ db })               // the headless editor, and the only writer of the record
```

The settings record (files are stored beside it, keyed by a hash of their content; the record holds no audio):

```json
{
  "schema": 1,
  "enabled": true,
  "basic": "files",
  "volume": 0.3,
  "streamer": false,
  "lists": { "calm": ["t9c2f1a0b3d4e5f60"], "intense": ["t04be77d1a2c3f9e8"] },
  "scenarios": {
    "battle": { "source": "set:orchestral" },
    "boss": { "source": "files", "tracks": ["t04be77d1a2c3f9e8"], "order": "list", "fade": 0.5 },
    "victory": { "source": "game" }
  },
  "unknown": "calm",
  "stingers": "game",
  "stingDuck": 0.15,
  "linger": 6,
  "games": { "/games/harbor/": { "enabled": true, "map": { "dock": "town" } } },
  "tracks": {
    "t9c2f1a0b3d4e5f60": { "name": "harbour.mp3", "type": "audio/mpeg", "seconds": 214.3, "lufs": -11.8, "gainDb": 0, "start": 0 }
  }
}
```

A track's name never leaves the device.

## The plan

Each phase ends with checks, in the style of `docs/HANDOFF.md`. M15 there holds the boxes.

1. **Scenarios** (0.28.0; core; no rendered sample changes):
   - `engine/scenarios.mjs` with `SCENARIOS` and `scenarioOf`.
   - `%%scenario` in the ABC reader, and `scenarios` in data songs, both kept out of the cue key.
   - `player.onScene`.
   - `npm run ears` prints each cue's scenario.
   - Headings in `docs/API.md`.
   - `docs/AI_GUIDE.md` and the songbook template and brief in `docs/GAMES.md` ask for tags.
   - The songbooks and sets in `songs/` tagged.

   Done when:

   - every `%%cue` in `songs/` has a scenario (a test);
   - a tagged song's cue keys equal the untagged song's;
   - the golden hashes and the budget hold;
   - the page test sees one `onScene` per music change, with the right scenario.
2. **Sources without files** (0.29.0; the seam in the core, the runtime in the add-on):
   - `game`, `off`, and soundtracks from packs: the three sets, and eight library pieces mapped to scenarios,
     checked in place with the ears and Audiobox;
   - Basic and Advanced without files;
   - a Soundtrack control on the demo page.

   Done when, in the page test:

   - a battle cue set to `set:orchestral` plays the set's battle loop from the next bar line;
   - `off` silences the song instances while stingers and effects play and `onBar` keeps time;
   - a source that fails plays the game's cue;
   - a change saved in the panel applies without a reload;
   - no console warnings appear, and both budgets hold.

   On an iPhone, `off` leaves the Music app playing.
3. **The player's files** (the add-on). It starts after three gates:
   - checks on devices: iOS Safari 18.4, 26 and 27, and Android Chrome;
   - a patent opinion, or 2028-04-17;
   - signs, by whatever measure 52in1 keeps, that players use phase 2.

   What it builds:

   - Basic's Calm and Intense lists, then Advanced's lists per scenario;
   - media elements, equal-power crossfades, loudness matched when a file is added, resume and linger;
   - Media Session handlers;
   - an error for each file that is protected or unsupported;
   - `persist()`, with a warning about Safari's 7 days;
   - the streamer switch, and the now-playing line.

   Done when the prototype's checks pass again:

   - a calm cue plays the calm file within 2 s, with master RMS within 1 dB of the game music's level;
   - `onBeat` stays within 60 ms of the game's tempo;
   - `cue('battle')` crossfades and releases the calm file;
   - a victory cue plays the game's jingle;
   - the calm file resumes where it stopped;
   - stingers duck to 0.15 and voices to 0.60;
   - `stop()` pauses the file;
   - the device checks pass.
4. **Adoption**, by other repositories' own sessions:
   - 52in1: the hub page, the companion forwarding settings, skipping the engine's media elements in its master
     volume, and re-embedding the engine game by game;
   - my-3d2dge: a menu entry.

**Research still to do before phase 3:**

- device checks:
  - does `play()` work after `src` changes, and after the page returns from the background;
  - the iOS audio session when a media element feeds Web Audio;
  - clicks in crossfades;
  - lock-screen controls;
- how long 52in1's games stay on each cue;
- how many players have DRM-free files on the device they play on;
- commercial recordings: decoding memory on phones, and how often tags are present;
- private-copy rules in the UK and the EU.

## Risks

- **Wrong music for the scene.** Names place 35% of cue uses, so until games tag their cues, some intense moments
  get calm music.
- **The crutch can hide the music that needs work.** Players who switch away stop hearing the game's music, and
  nothing tells the agents.
- **Scope.** Good switching takes tuning by ear (Wwise and the Skyrim mods show how much), and that is time not
  spent on the north star. The phases keep the files, the costliest part, last.
- **Maintenance.** Media elements, codecs, storage eviction and per-browser gesture rules are a new kind of code for
  this engine, and offline renders cannot cover them. They need tests in real time, on audio generated at test time.
  No audio file is ever committed.
- **Reach.** Only games that embed 0.28 or later get any of it.

## Sources

Consoles and platforms:

- [US 7,663,045 B2, Music replacement in a gaming system](https://patents.google.com/patent/US7663045B2/en)
- [US 6,981,918 B2, the original Xbox's soundtracks](https://patents.google.com/patent/US6981918B2/en)
- [CDM, 2005: Xbox 360 lets users kill all game soundtracks](https://cdm.link/xbox-360-lets-users-kill-all-game-soundtracks-composers-be-damned/)
- [Jesse Harlin, Beyond the Button Press, 2008](https://www.audiogang.org/beyond-the-button-press-jesse-harlin-february-2008/)
- [Richard Jacques on custom soundtracks, 2011](https://spong.com/article/24399)
- [XNA: overriding background music](https://learn.microsoft.com/en-us/previous-versions/windows/xna/dd940204(v=xnagamestudio.41))
- [PlayStation 3 firmware 2.40 FAQ](https://blog.playstation.com/2008/06/30/firmware-v240-faq/)
- [PlayStation Music, 2015 in review](https://blog.playstation.com/2016/01/08/the-year-in-playstation-music-featuring-spotify/)
- [Xbox One background music](https://news.xbox.com/en-us/2016/08/30/getting-started-background-music-xbox-one/)
- [Spotify on Xbox](https://support.spotify.com/us/article/spotify-on-xbox/)
- [Steam Music](https://steamcommunity.com/groups/steammusic/announcements/detail/197348634580485495), and
  [its local files gone in 2023 (forum)](https://steamcommunity.com/discussions/forum/0/3821910251184162396)
- [Apple: secondaryAudioShouldBeSilencedHint](https://developer.apple.com/documentation/avfaudio/avaudiosession/secondaryaudioshouldbesilencedhint)
  and [the guidelines on playing audio](https://developer.apple.com/design/human-interface-guidelines/playing-audio)
- [Windows: AUDIO_STREAM_CATEGORY](https://learn.microsoft.com/en-us/windows/win32/api/audiosessiontypes/ne-audiosessiontypes-audio_stream_category)

Games, mods and middleware:

- [OpenMW: Morrowind's music folders](https://openmw-improved-docs.readthedocs.io/en/latest/reference/modding/music.html)
- [UESP: Oblivion's music](https://en.uesp.net/wiki/Oblivion:Music), and
  [Enhanced Music and Control](https://oblivion.nexusmods.com/mods/19772)
- [Gran Turismo 6: sound options](https://www.gran-turismo.com/au/gt6/manual/option/sound.html)
- [Terraria resource packs](https://terraria.wiki.gg/wiki/Resource_Pack)
- [Minecraft: environment attributes](https://minecraft.wiki/w/Environment_attribute)
- [Mount & Blade: Warband music flags](https://raw.githubusercontent.com/vornne/pw_module_system/master/header_music.py)
- [Skyrim: combat music fix](https://www.nexusmods.com/skyrim/mods/20926)
- [Crypt of the NecroDancer: custom beats](https://www.gog.com/forum/crypt_of_the_necrodancer/how_to_insert_custom_beats_in_a_custom_song)
- [GTA V: Self Radio](https://support.rockstargames.com/articles/5L6IP5RzI8kQXyXCddPO2Z)
- [Euro Truck Simulator 2, update 1.60: Game Radio](https://blog.scssoft.com/2026/06/euro-truck-simulator-2-160-update.html)
- [Forza Horizon 3's music and Groove's end](https://www.windowscentral.com/groove-music-killing-onedrive-track-streaming-march-31)
- [Wwise: transitions](https://www.audiokinetic.com/en/library/2026.1.5_9357/?source=Help&id=transitions_tab_music_objects)
  and [stingers](https://www.audiokinetic.com/en/library/2026.1.5_9357/?source=Help&id=using_stingers)
- [FMOD Studio: instruments](https://fmod.com/docs/studio/instrument-reference.html)

Players:

- [Poki, The State of Web Gaming 2026](https://poki.com/blog/state-of-web-gaming-report-2026)
- [Deloitte, music and gaming, 2022](https://www.deloitte.com/us/en/insights/industry/technology/music-gaming-video-games.html)

The browser:

- [WebKit: storage capped at 7 days](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/),
  [OPFS included (bug 276998)](https://bugs.webkit.org/show_bug.cgi?id=276998),
  [storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)
- [Chrome: storage partitioning](https://privacysandbox.google.com/cookies/storage-partitioning)
- [Chrome: persistent permissions for File System Access](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api);
  the positions of [WebKit](https://github.com/WebKit/standards-positions/issues/28) and
  [Mozilla](https://github.com/mozilla/standards-positions/issues/154)
- [Safari 18.4: folders on iOS, Ogg](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/)
- WebKit bugs: [242110, accept="audio/*" on iOS](https://bugs.webkit.org/show_bug.cgi?id=242110);
  [301824, two media-element sources click](https://bugs.webkit.org/show_bug.cgi?id=301824);
  [227636, decoding memory on iOS](https://bugs.webkit.org/show_bug.cgi?id=227636);
  [237322, Web Audio's ambient session on iOS](https://bugs.webkit.org/show_bug.cgi?id=237322)
- [Chrome: media session and audio focus on Android](https://developer.chrome.com/blog/media-session),
  [autoplay](https://developer.chrome.com/blog/autoplay)
- [MDN: audio codecs](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Audio_codecs),
  [storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [Web Audio API](https://webaudio.github.io/web-audio-api/)
- [ReplayGain 2.0](https://wiki.hydrogenaudio.org/index.php?title=ReplayGain_2.0_specification),
  [Opus R128 gain (RFC 7845)](https://www.rfc-editor.org/rfc/rfc7845#section-5.2.1)

Streaming services:

- [Spotify Developer Policy](https://developer.spotify.com/policy),
  [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk)
- [Apple Developer Program License Agreement (MusicKit, 3.3.6)](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)
- [YouTube API Services Developer Policies](https://developers.google.com/youtube/terms/developer-policies)

Law:

- [17 USC 106](https://www.law.cornell.edu/uscode/text/17/106), [101](https://www.law.cornell.edu/uscode/text/17/101),
  [1201](https://www.law.cornell.edu/uscode/text/17/1201);
  [Directive 2001/29/EC](https://eur-lex.europa.eu/eli/dir/2001/29/oj/eng)
- [Twitch, 2020: music-related copyright claims](https://blog.twitch.tv/en/2020/11/11/music-related-copyright-claims-and-twitch/)
- [YouTube: what Content ID accepts](https://support.google.com/youtube/answer/2605065)
- [EFF, 2018: Sony and Bach](https://www.eff.org/deeplinks/2018/09/sony-finally-admits-it-doesnt-own-bach-and-it-only-took-public-pressure)
