# Music, effects and voices for a game

**[Choose by scene](../catalogue/README.md)** · [Machine-readable list](../catalogue/index.json) · [Player API](API.md)

The list has finished music: **loops** for scenes that last as long as the player takes, and whole pieces that play once.
Pick by ID. Play at least one fitting score, unchanged, with its credit. Other scenes may be off.
Game planners and builders never compose, transcribe, rearrange, retime, change instruments, cut passages or add music
through effects. Correct any older plan that says to do so.
Only a separate [music-team assignment](../arrangements/README.md) can create a new selection.

## 1. Pick and copy

With a checkout, use Node 22 or newer. This export needs no package installation.

```sh
node tools/arrange.mjs --list                          # by scene, then every ID; add --json for a program
node tools/arrange.mjs --inline pit-lane open-road  # the IDs you chose
```

Paste `out/arrangements/music.html` (`out/` is made in the folder you run this from) **once** near the end of the body. Use a classic script after it. The fragment
supplies `MyGameAudio`, `gameAudio` and `gameScores`. No extra engine, imports or network requests.

**Only a plan and pack?** Follow `pack/README.md`. Read `pack/catalogue/README.md` or
`pack/catalogue/index.json`. Paste `pack/engine.html.txt` once, then `pack/scores/ID.html.txt`
for each chosen ID and `pack/player.html.txt` once. A shell can join them too.

```sh
cat pack/engine.html.txt pack/scores/pit-lane.html.txt pack/scores/open-road.html.txt pack/player.html.txt > music.html
```

Use UTF-8 and keep the licence notice. Ship only these fragments inside the game, not the pack itself.
The player has no built-in list and cannot fetch a score by ID.

## 2. Plan the scenes

Use the [v0.32.1 offline pack](https://github.com/michaelcrosato/my-game-audio/releases/download/v0.32.1/my-game-audio-0.32.1-pack.zip)
or run `node tools/arrange.mjs --pack` once from the trusted checkout. Stage the extracted or
generated `pack/` directory next to the plan. Use the same pinned revision for every stage. Never substitute
the current branch, a separately downloaded engine or a version tag with different contents.

Use `pack/HANDOFF.md`. Copy its Music heading, rule, revision, locations, table heading and divider
verbatim. Replace the rows with the game's actual actions in play order. For example,

| Scene | ID or off | Trigger and authored controls | Why |
| --- | --- | --- | --- |
| Garage | pit-lane | #garage groove=0.35 prepare=open-road | Relaxed keys leave room for setup sounds. |
| Starting grid | off | #grid fade=0.3 | Hear the signal. |
| Race | open-road | #go ready intensity=0.2..1 | A calm pulse under the car if ready, fuller as it gains speed. |
| Results | off | #finish finish | The piece ends itself as the car crosses the line. |

Each trigger begins with a real `#button-id` or `key:Space` style keyboard code. After a gesture,
`wait:2` can follow an automatic transition. Use seconds for waits and fades, levels from 0 to 1.

| Token | What it does |
| --- | --- |
| `intensity=0.3` | A loop marked **I +4** in the list follows one number from calm to the whole orchestra, 4 LU louder. Repeat the ID with another number to move it. `intensity=0.2..1` is a number the game moves all the time, between those two |
| `groove=0.35` | The level of one layer the list names, for the loops that have named layers |
| `finish` | On the row that turns the music off: a loop marked **E 12 s** plays its own ending, 12 seconds long, from the next phrase (at most four bars away) or the next bar. Others fade there |
| `prepare=ID` | Renders a future loop in the background. `ready` on its row skips it if it is late |
| `fade=0.3` | Seconds to fade in, over or out |

Do not add controls that the list lacks. A plan is one way through the game. Where it can end in two (a race won, a race
lost), play both in it: finish, results, again, finish, results.

**Fit is a listening decision.** Start with the opening, the action and the sounds that carry information. The list says
how each loop feels and what to beware of. Try a complete scene with and without music at game volume. A pulse might
work during an arcade sprint and mask tire slip in a simulation. You can use music just in the garage.
The loops were chosen and checked by measurement. No person has judged them yet: say what you hear.

If nothing fits anywhere, keep the pinned section and replace its table with `MUSIC GAP:` and a
specific reason. Leave music off for review. Missing assets, stale plans and playback failures need repair.

## 3. Connect the player

```js
const player = gameAudio;
const garage = gameScores['pit-lane'], race = gameScores['open-road'];
function enterGarage() {                           // from a click, a key or a controller's button
  player.unlock().catch(console.error);
  player.music(garage, { layers: { groove: 0.35 } }).catch(console.error);
  player.prepare(race).catch(console.error);        // background work
}
function grid() { player.stop({ fade: 0.3 }); }
function drive() {
  if (player.ready(race)) player.music(race, { intensity: 0.2 }).catch(console.error);
  else player.stop();                              // keep driving with effects only
}
function speed(x) {                                // 0.2 to 1, as often as you like
  if (player.cur?.song === race) player.intensity(x);
}
async function lastLap() {
  const line = await player.say('Final lap!', 'announcer');   // the music ducks under a voice,
  await line.done;                                            // so it rises after the words
  speed(1);
}
function finish() { player.finish({ at: 'bar' }).catch(console.error); }   // its own ending, or a fade
document.addEventListener('visibilitychange', () => player.pause(document.hidden));
```

**Loops** go round until you change or stop them. Give the intensity or the layers on every entry, because the player
remembers them. A loop that streams cold plays all its layers together until they are separate. Prefer preparing the
next loop during loading. Where a scene starts loud, prepare and ask for that strength: `prepare(boss, { intensity: 1 })`,
`ready(boss, { intensity: 1 })`. Never block gameplay on the render. A loop that is late for its moment does not burst in on
the next corner: start it where the scene turns anyway, at the next lap, wave or room.
If scenes can change before scheduling finishes, check the active scene before applying pending actions.

`finish()` waits for the next phrase, which sounds best. `finish({ at: 'bar' })` comes sooner, for a finish line: it answers
with `{ at, duration }`, seconds on the audio clock, and `player.music(results)` after that leaves the ending whole.

**Pause.** `player.duck(true)` holds the music down under a pause menu. `player.pause()` stops music, effects, voices and their
clock where they are, and `player.pause(false)` goes on from there: for a hidden tab, and for a game frozen altogether.

**How loud things are.** Music at its default 10% plays at about -36 LUFS. Voices are at -20, most effects between -16 and -26.
A sound that comes often needs `volume: 0.2` to 0.5.

**The sound starts at the player's first press**, as browsers keep a page silent until then. The player listens for it itself: a tap,
a key, a TV remote's OK or a controller's button, whatever the game does with it. `unlock()` asks for the sound at once. Call it where
the game starts, and never only from `pointerdown`: whoever plays on a TV has a controller or a remote, and nothing else. (Safari counts
no controller's button. A game can say "press a key" while `player.ctx?.state` is `'suspended'`.)

**On a slow device**, a TV or an old phone, an orchestra that was not prepared begins with fewer players, until its loop is ready with
all of them. `prepare()` the loops of the next scene while the last one plays. Piano and small ensembles are ready soonest.

**Whole pieces** play once and stream.

```js
function enterGarden() {
  gameAudio.unlock().catch(console.error);
  gameAudio.music(gameScores['satie-gymnopedie-1'], { loop: false }).catch(console.error);
}
```

`music()` switches songs. Leave silence after a complete work ends. `stop()` cancels a pending
start too. Do not use `cue()` to change songs. Keep workers, streaming and the cache as they are: renders and their storing run off
the page's thread. Keep the pinned engine and score blocks unchanged.

```js
function hostMusic(level, muted) {
  gameAudio.volume('music', level);                // default 0.1 until the host changes it
  gameAudio.mute('music', muted);                  // keep effects and speech
}
function hostMute(on) { gameAudio.mute('master', on); }
function closeGame() { gameAudio.dispose(); }     // final teardown only
```

Route sounds of your own code to `gameAudio.bus('sfx')` so master mute reaches them.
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
  `#id`, `key:` and `wait:` are all it does to the page, so the game has to get from one row to the next by itself. What
  happens during a `wait:` is judged by the row before it. A slow machine may need `--timeout 120` (seconds a scene).
- Exit 1 means fix the integration. Exit 2 means hold for review, including gaps, conflicting prose and
  paths the probe could not exercise. A recording, title, successful preload or static match alone cannot pass.
  The probe covers observed player calls. It cannot rule out every melody in arbitrary code or judge taste.

## 5. Sound effects

The library has 250 named sounds in thirteen categories, each tested and loudness-matched, each with seeded takes so
repeats vary. Prefer the existing nonmusical effects. The nine jingle presets require a music review.
[AI_GUIDE.md](AI_GUIDE.md) lists them all ("Sound effects"), and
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
| engine, motor | `engine_idle`, `engine_car`, `engine_race`, `engine_motorbike`, `engine_truck`, `engine_boat`, `engine_plane`, `engine_electric`, `thruster` and five more loops |
| start the car, rev | `engine_start`, `engine_rev` |
| skid, drift, brakes | `tires_skid` (a loop), `tire_screech` |
| crash | `car_crash` |
| ambience | `amb_rain`, `amb_wind`, `amb_forest`, `amb_night`, `amb_cave` and thirteen more loops |

```js
player.preload(['jump', 'coin', 'hurt']);                   // render ahead in a worker, while a level loads
player.sfx('step_grass', { pan: -0.3, volume: 0.8 });
const rain = player.sfx('amb_rain', { loop: true, fade: 2 }); // later: rain.stop(2)
const car = player.sfx('engine_car', { loop: true });        // an engine follows the speed: one call a frame
car.set({ pitch: 0.5 + 1.5 * speed, volume: 0.4 + 0.4 * throttle });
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

`player.say(text, character, { emotion })` speaks a line. The music ducks while a character speaks, and
`onSyllable(s, i)` fires as each syllable or word sounds, to reveal the text in time.

- **Gibberish** (Animalese or Simlish style) is what most characters speak: a blip per syllable, on the character's pitch
  and timbre. It suits long dialogue, works in any language and script, and leaves the story to the text.
- **Words**, in English: `player.say('Final lap!', 'announcer')`. `announcer` and `computer` always say what is written, and
  any character does with `{ words: true }`. Use it for a few short calls the player must catch without reading: a
  countdown ("3, 2, 1, go!"), a distance ("100m to go"), a warning, a result. Show the text too. Say how a name is spoken
  with `said: { Zhan: 'ZH AA1 N' }`.
- Characters: `villager`, `hero`, `heroine`, `child`, `elder`, `merchant`, `giant`, `fairy`, `critter`, `robot`,
  `monster`, `ghost`, `announcer`, `computer`.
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
