# Use finished music in a game

**[Choose by scene](../catalogue/README.md)** · [Machine-readable list](../catalogue/index.json) · [Player API](API.md)

Pick at least one fitting ID. Keep the score and credit unchanged. Other scenes may be off.
Game planners and builders never compose, transcribe, rearrange, retime, change instruments,
cut passages or add music through effects or stingers. Correct any older plan that says to do so.
Only a separate [music-team assignment](../arrangements/README.md) can create a new selection.

## 1. Pick and copy

With a checkout, use Node 22 or newer. This export needs no package installation.

```sh
node tools/arrange.mjs --list
node tools/arrange.mjs --list --json
node tools/arrange.mjs --inline pit-lane night-run
```

Replace the IDs in the last command. Paste `out/arrangements/music.html` **once** near the end
of the body. Use a classic script after it. The fragment supplies `MyGameAudio`, `gameAudio`
and `gameScores`. No extra engine, imports or network requests.

**Only a plan and pack?** Follow `pack/README.md`. Read `pack/catalogue/README.md` or
`pack/catalogue/index.json`. Paste `pack/engine.html.txt` once, then `pack/scores/ID.html.txt`
for each chosen ID and `pack/player.html.txt` once. A shell can join them too.

```sh
cat pack/engine.html.txt pack/scores/pit-lane.html.txt pack/scores/night-run.html.txt pack/player.html.txt > music.html
```

Use UTF-8 and keep the licence notice. Ship only these fragments inside the game.
Do not copy the pack into the delivery. The player has no built-in list and cannot fetch a score by ID.

## 2. Plan the scene

Use the [v0.30.1 offline pack](https://github.com/michaelcrosato/my-game-audio/releases/download/v0.30.1/my-game-audio-0.30.1-pack.zip)
or run `node tools/arrange.mjs --pack` once from the trusted checkout. Stage the extracted or
generated `pack/` directory next to the plan. Use the same pinned revision for every stage. Never substitute
the current branch, a separately downloaded engine or a version tag with different contents.

Use `pack/HANDOFF.md`. Copy its Music heading, rule, revision, locations, table heading and divider
verbatim. Replace the rows with the game's actual actions in play order. For example,

| Scene | ID or off | Trigger and authored controls | Why |
| --- | --- | --- | --- |
| Garage | pit-lane | #garage groove=0.35 prepare=night-run | Give the crew room to speak. |
| Starting grid | off | #grid fade=0.3 | Hear the signal. |
| Race | night-run | #go ready push=0 | Drive to the beat if ready. Otherwise keep the car alone. |
| Last lap | night-run | #last push=0.8 fade=0.65 | Bring in the guitar without a restart. |
| Results | off | #finish | Let the finish call through. |

Each trigger begins with a real `#button-id` or `key:Space` style keyboard code. After a gesture,
`wait:2` can follow an automatic transition. Use seconds for waits and fades, levels from 0 to 1.
`prepare=ID` starts work on a future loop. `ready` skips a late start. Repeating the ID continues
the same playback if present. Leave the base layer fixed. Do not add controls that the list lacks.

**Fit is a listening decision.** Start with the opening, the action and the sounds that carry information.
Try a complete scene with and without music at game volume. For example, Rossini's overture starts slowly.
Its famous gallop is not a selectable entry. A pulse might work during an arcade sprint and mask tire slip
in a simulation. You can use music just in the garage.

If nothing fits anywhere, keep the pinned section and replace its table with `MUSIC GAP:` and a
specific reason. Leave music off for review. Missing assets, stale plans and playback failures need repair.

## 3. Connect the player

```js
const player = gameAudio;
const garage = gameScores['pit-lane'], race = gameScores['night-run'];
function enterGarage() {                           // user gesture
  player.unlock().catch(console.error);
  player.music(garage, { layers: { groove: 0.35 } }).catch(console.error);
  player.prepare(race).catch(console.error);        // background work
}
function grid() { player.stop({ fade: 0.3 }); }
function drive() {
  if (player.ready(race)) player.music(race, { layers: { push: 0 } }).catch(console.error);
  else player.stop();                              // keep driving with effects only
}
function finalLap() {
  if (player.cur?.song === race) player.layer('push', 0.8, 0.65);
}
function finish() { player.stop(); }
```

Only those two scores loop. Specify starting gains on every entry because the player remembers
them. Cold streams mix layers together until separate stems are available. Prefer preparing the
next loop during loading. Never block gameplay on the render or launch it after a missed trigger.
If scenes can change before scheduling finishes, check the active scene before applying pending actions.

For a complete work, substitute the chosen ID, unlock on input and stream once.

```js
function enterGarden() {
  gameAudio.unlock().catch(console.error);
  gameAudio.music(gameScores['satie-gymnopedie-1'], { loop: false }).catch(console.error);
}
```

`music()` switches songs. Leave silence after a complete work ends. `stop()` cancels a pending
start too. No current selection offers a later entry, alternate cue, intro skip or stinger.
Do not use `cue()` to change songs. Keep workers and streaming enabled. Use the default cache first.
If a device stalls when saving a large loop, test `createPlayer({ cache: false })` in the player setup.
It keeps the current session's decoded cues but renders again on reload. Compare [the measured tradeoff](AGENT_MUSIC_RESULTS.md)
on target hardware. Keep the pinned engine and score blocks unchanged.

```js
function hostMusic(level, muted) {
  gameAudio.volume('music', level);                // default 0.1 until the host changes it
  gameAudio.mute('music', muted);                  // keep effects and speech
}
function hostMute(on) { gameAudio.mute('master', on); }
function closeGame() { gameAudio.dispose(); }     // final teardown only
```

Route custom engine or environmental sounds to `gameAudio.bus('sfx')` so master mute reaches them.
Stop ambient loops when their scene ends. A player leaves a host-owned audio context open on disposal.

## 4. Check before dispatch and after packaging

The trusted host runs `npm ci` and installs Playwright Chromium with `npx playwright install chromium`.
Use an isolated worker with Chromium sandbox support for executing games. If the host only permits
the sandbox for the installed Chrome package, set `MGA_BROWSER_CHANNEL=chrome`. Playwright uses a
fresh temporary profile and keeps the sandbox enabled. In the audio checkout,
set `WORK` to the staged game's directory. Use the same commands for a one-shot task and a repair.

```sh
node tools/check-music.mjs "$WORK/PLAN.md" --pack "$WORK/pack"
node tools/check-music.mjs "$WORK/PLAN.md" --pack "$WORK/pack" --game "$WORK/game.html" --play
node tools/check-music.mjs "$WORK/PLAN.md" --pack "$WORK/pack" --game "$WORK/game.html" --translated "$WORK/translated.html" --play
```

- Before dispatch, require `plan checked`. A single agent writes the same short plan first.
- With HTML but without `--play` the result is `static only`. The host parses inert data, checks the
  selected IDs and credits and compares with the trusted export. Whitespace and equivalent JSON escapes are
  harmless. Keep key and array order, including part order. Preserve all music blocks through translation.
- Require `played` on the actual delivered pages. A fresh, offline browser follows real gestures.
  It checks the requested and active scores, mode, clock, layer levels and nonzero music output.
  A missing trigger needs another reproducible route. Test mute and a deliberately late launch separately.
- Exit 1 means fix the integration. Exit 2 means hold for review, including gaps, conflicting prose and
  paths the probe could not exercise. A recording, title, successful preload or static match alone cannot pass.
  The probe covers observed player calls. It cannot rule out every melody in arbitrary code or judge taste.

## 5. Sound effects

The library has 232 named sounds in twelve categories, each tested and loudness-matched, each with seeded takes so
repeats vary. Prefer the existing nonmusical effects. The nine jingle presets require a music review. [AI_GUIDE.md](AI_GUIDE.md) lists them all ("Sound effects"), and
`MyGameAudio.SOUNDS[name].desc` says what each one is, in words a game can show as a caption.

| You might call it | Library sounds |
| --- | --- |
| select, cursor | `ui_move`, `ui_hover` |
| confirm, accept | `ui_confirm`, `ui_success` |
| cancel, back | `ui_back` |
| error, denied | `ui_error` |
| pause | `ui_pause` |
| click, button | `ui_click`, `button` |
| dialog text blip | `ui_text` |
| countdown, go | `ui_countdown`, `ui_go` |
| warning, low health | `ui_warning`, `heartbeat`, `alarm` |
| jump | `jump`, `double_jump` |
| land, stomp | `land`, `land_heavy` |
| footsteps | `step_grass`, `step_stone`, `step_wood`, `step_sand`, `step_snow` and eight more surfaces |
| coin, money | `coin`, `coins`, `ui_purchase` |
| power-up | `power_up`, `upgrade`, `star` |
| 1-up, extra life | `extra_life` |
| hit, bump | `hit`, `punch`, `thud` |
| hurt | `hurt` |
| death | `player_die`, `enemy_die` |
| boom, explosion | `explosion`, `explosion_small`, `explosion_distant` |
| shoot | `laser`, `blaster`, `pistol` |
| swing, whoosh | `sword_swing`, `swing_heavy`, `dash`, `throw` |
| secret found | `ui_notify` |
| win, level clear | `applause`, `crowd_cheer` |
| lose | `buzzer` |
| checkpoint, save | `ui_save` |
| door | `door_open`, `door_close`, `door_slam`, `door_locked` |
| whistle (referee) | `whistle` |
| crowd, cheer, applause | `crowd_cheer`, `applause`, `amb_crowd` |
| ball hits | `ball_kick`, `bat_hit`, `racket_hit`, `glove_catch`, `post_hit`, `ball_bounce` |
| buzzer, goal horn | `buzzer`, `goal_horn` |
| ambience | `amb_rain`, `amb_wind`, `amb_forest`, `amb_night`, `amb_cave` and thirteen more loops |

```js
player.preload(['jump', 'coin', 'hurt']);                   // render ahead in a worker, while a level loads
player.sfx('step_grass', { pan: -0.3, volume: 0.8 });
const rain = player.sfx('amb_rain', { loop: true, fade: 2 }); // later: rain.stop(2)
const zap = { ...MyGameAudio.SOUNDS.laser, level: -18 };     // a sound of your own: copy the nearest, change it
player.define('zap', zap);
player.sfx('zap');
```

When the same one-shot effect starts several times on the same sample and bus, the player limits
their combined launch peaks. Eight simultaneous coins measured +2.97 dBFS before 0.28.0 and
−1.01 dBFS after. Leave headroom when combining different effects and test the busiest scene
through the game's final mixer.

Sounds render in a worker. Played without `preload`, a sound starts when its first take is ready, 20 to 460 ms
later (the long loops take longest), and its handle works meanwhile; preloaded, it plays at once.

For a new effect, start with the closest sound in [the API](API.md). Effects must serve gameplay feedback.
Do not use musical jingles as a way to add a score or stinger.
For frequent feedback, start quietly. The tile puzzle used `player.sfx('button', { volume: 0.2 })`
so each turn stayed clear without overpowering the piano.

## 6. Voices

`player.say(text, character, { emotion })` speaks the line in Animalese or Simlish-style gibberish: a blip per
syllable, on the character's pitch and timbre. The music ducks while a character speaks, and
`onSyllable(s, i)` fires as each syllable sounds, to reveal the text in time.

- Characters: `villager`, `hero`, `heroine`, `child`, `elder`, `merchant`, `giant`, `fairy`, `critter`, `robot`,
  `monster`, `ghost`.
- Emotions: `neutral`, `happy`, `sad`, `angry`, `scared`, `surprised`. A question rises at its end.
- A cast of your own: `MyGameAudio.voiceFor('Lena', 'heroine')` gives a named character a voice of their own, near
  the character it starts from and the same every time: `player.say(line, MyGameAudio.voiceFor('Lena', 'heroine'))`.
  A profile works too: `{ ...MyGameAudio.VOICES.heroine, pitch: 260 }`.

## 7. A brief to give an agent

Generate the exact brief from the trusted checkout. Run `node tools/stage-music.mjs --variant`
and copy its `text` alongside the staged `pack/`. It includes the revision and paths. The setup
field is for hosts with a staging command. Omit that field from a manual handoff.

Ask the planner to check the opening, avoid masking cues and give a specific reason for each choice.
Pass the checked plan and pack to a fresh builder. Require a positive playback run and a separate
listening comparison before accepting the game. Keep review cases out of the automatic success count.
