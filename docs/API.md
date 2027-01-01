# my-game-audio API

Everything public is exported from `engine/index.mjs` (the package's main entry). Anything else is internal and may
change between versions. Times are in seconds, sample buffers are `Float32Array`s at `SR` (44,100 Hz), and every
function is deterministic: the same arguments give the same samples.

```js
import { renderSong, critic, VERSION } from 'my-game-audio'; // or './engine/index.mjs'
import song from './songs/chiptune.mjs';
const { L, R, stats, review } = renderSong(song);
```

`test/api.test.mjs` checks that every export is listed here and every heading below is exported.

Browsers get it all in one file: `dist/my-game-audio.js` (a script that sets `MyGameAudio`) or `dist/my-game-audio.mjs`. Games embed
`dist/my-game-audio.game.js`, a third smaller: the player, `SOUNDS`, `SOUND_CATEGORIES`, `soundNames`, `renderSfx`, `SFX_TYPES`, `speak`,
`syllables`, `voiceFor`, `VOICES`, `EMOTIONS`, `renderSong`, `SR` and `VERSION`. It reads no score files: `player.importScore` says so.

## A song

A song is a plain object, usually the default export of a `songs/<name>.mjs` file. The README has the score format in
one screen; the fields are:

| Field | Meaning |
| --- | --- |
| `title`, `style`, `key`, `source` | Text for people and tools. `source` records where imported notes came from and their licence |
| `bpm`, `meter`, `grid` | Tempo, `[beats, beatUnit]` (default `[4, 4]`) and steps per bar (default 16) |
| `seed` | Seeds every random choice (humanizing, noise, detuning); change it for a different take |
| `tail` | Seconds rendered after the last bar for tails to ring out (default 3) |
| `instruments` | Name to instrument: a preset's name (`'trumpet'`, `'synth_lead'`, `'electric_bass'`; the kits `'drum_kit'` and `'chip_noise'`), `{ preset: 'trumpet', ...settings }` to change some of a preset's settings, or a spec `{ type, ...settings }`. Types: `tone` (strings, brass, woodwinds), `chip va fm pluck choir modal drums piano organ ensemble perc`. Presets are calibrated: a part on a named preset plays at the preset's level and through its effects (its `gain` and `fx` in the preset table), as the importers' parts do, with the part's own `gain` and `fx` on top, so `gain: 0` is the preset's balanced level (since 0.26.0). A spec, `presetSpec(name)` included, plays as written. A `drums` spec with no `kit` plays the band kit. The types `strings`, `brass` and `wind` of before 0.31.0 play on today's presets at the level they were written for |
| `room` | `'band'`, `'synth'`, `'chip'` or `'hall'`: the reverb, sends and master the importers give a song of those instruments, wherever the song sets none of its own (a part's own `sends`, the song's own `buses` and `master` settings are kept) |
| `parts` | Name to `{ name, inst, pan, gain, role, sends, fx, mono, double, humanize, velVar, level, range, shift, depth, divides }`. `name` is the voice's name in the score, for reports; `divides: 'vn'` says that the part is played by the players of `vn`, a staff whose voices have parted: while both sound, the section divides between them; `gain` is dB (on a named preset, from the preset's calibrated level); `role` (`melody`, `harmony`, `bass`) tells the critic what to check; `sends` maps bus names to dB; `fx` is a list such as `[['eq', [...]], ['dynlp', 2200, 9000]]`; `depth` is how far into the stage the part sits, in metres (with `stage`; by default its section's usual place) |
| `dynamics` | How far apart the dynamic marks are (default 1: pp to ff is about 17 dB, more on instruments that reach further). Imported concert scores for an ensemble use 1.2, the range of recorded orchestras; a piece for one instrument (a piano, an organ, a cello) and game cues keep 1. `{ range: 0.6, about: 0.55 }` draws the marks together around a level instead: a loop under a game |
| `phrasing` | How much players shape a phrase the score leaves flat: a rise and fall over 4 and 8 bars, higher notes a little louder. 1 on a `stage` (the default there), 0 as marked. A phrase the marks already shape is left alone |
| `stage` | `{ seat: 'front' \| 'stalls' \| 'balcony' \| { d, h }, width, height, depth, length, early }`: places every stereo part on a concert stage, by its pan and depth, and the listener in a seat; each part gets its own direct level and early reflections (see `stageTaps`). Without it, parts are not placed |
| `buses` | Name to `{ type: 'hall', rt60, bass, hf, predelay, swell, lowCut, highCut, level }` (a concert hall by convolution, `level` in dB beside its sends), `{ type: 'reverb', rt60, size, predelay, er, hf, lowCut, highCut }` (a lighter one for a band's room) or `{ type: 'delay', time, feedback, lowCut, highCut }` (`time` in seconds or as a note value such as `'3/16'`) |
| `sections` | Name to `{ bars, chords, parts, dyn, pedal, meter, pulse, grid, tempo, bpm, rit, hold }`. `bpm` and `tempo` count the beats of `meter`; `pulse` is how many a bar has as it is felt, where that differs (2 for 6/8 written as `[3, 4]`), for the critic and the player's beats. Part lines are text or functions of the song that return text, or `'@Section.part+N'` to copy another line transposed by N semitones. `dyn` gives each part a marking a bar (`'\| p< \| - \| f \|'`) or several at their steps, written like notes (`'\| mf:12 <:4 \| f \|'`). A hairpin runs to the next marking; where that is not louder (for `<`) or softer (for `>`), or there is none, it moves one level, two over more than a bar and a half, and the next marking comes suddenly. `hold` stretches steps of a bar: `'\| - \| 12:4*2 \|'` (step:steps*factor, several per bar) |
| `form` | Section names in playing order; a section may appear more than once |
| `master` | `{ lufs: -16, ceiling: -2, eq, comp }`. `lufs: false` keeps the raw level (calibration). Game music keeps -16, so every game's music sits at the same level and the game sets its volume (`player.volume('music', v)`) |
| `intro`, `loop` | Section names: as game music the song plays `intro` once, then `loop` forever, seamlessly |
| `loops` | Several cues: `{ calm: { intro: ['in'], body: ['A', 'B'] }, fight: { body: ['C'], lufs: -14 } }`; a game changes cue on the next bar. `lufs` gives a cue a loudness of its own. Without `loops` or `loop`, the whole `form` loops |
| `layers` | `{ drums: ['kick', 'snare'], strings: ['violins'] }`: groups of parts rendered as separate stems, whose gains a game sets as it plays; parts in no layer are the layer `base` |
| `stingers` | `{ win: ['fanfare'] }`: sections played once over the music (`player.sting('win')`). One named `end` is the music's own ending, which `player.finish()` plays |
| `intensity` | Names of layers, in the order they join as `player.intensity()` goes from 0 to 1 |
| `tiers` | `[{ cue: 'main', from: 0 }, { cue: 'full', from: 0.6 }]`: the same music at different strengths, a cue each with bodies equally long; `player.intensity()` goes from one to the next in place |
| `phrase` | Bars in a phrase (default 4), for `at: 'phrase'` |
| `norm` | `{ engine: '0.32.0', of: normKey(song), main: -4.21 }`: the loudness gain (dB) of each cue, or `once` for the piece played once, measured by that engine (`renderCue(...).normDb`) on this very music (`normKey`). The game list's scores carry it, so that a stream starts at once and at its level. It is ignored when a note or a setting has changed since, or the engine's sound |

## Rendering

### `renderSong(song, { log, stems })`

Renders the whole song. Returns `{ L, R, sr, stats, review, arr, stems }`:
`stats` is `{ seconds, lufs, peakDb, renderMs, partMs, normDb }`; `normDb` is the loudness gain the master applied,
which `renderStream` needs. `review` is `critic(song)`. With `stems: true`, `stems` maps each part to its own
`{ L, R }` after its gain and pan, before the buses. Throws on score errors, listing all of them.

### `renderStream(song, { onChunk, normDb, first, window, log })`

Renders in windows (`first` seconds, default 3, then `window`, default 8) and calls `onChunk({ L, R, start, total,
sr })` with finished audio in order, so playback can begin after the first window. `normDb` is `stats.normDb` from
a `renderSong` of the same song; without it the mix plays at its raw level. Returns `{ seconds, renderMs, windows }`.
Linear effects stream exactly; reverb matches in loudness (within 0.2 LU) but not sample for sample.

### `renderPart(song, arr, part, N, { offset, range })`

One part of an arranged song, rendered through its instrument, insert effects and stage place: `[{ L, R, pan }]` (one
track, or two for a doubled part; `R` is null for a mono part), or null when the part has no notes in `range`.
`mixParts` adds parts in the song's order; a worker can render any of them (see `renderSongParallel`).

### `renderSongParallel(song, { run, ahead, stems })`

`renderSong` with its parts rendered by `run(job)`, a function returning a Promise of `partJob(job)` computed
anywhere (a Web Worker, a Node worker thread). Parts are added to the mix in order as they come back, so the samples
are the same as `renderSong`'s, bit for bit; `ahead` (default 8) bounds how many parts are in flight. In Node,
`tools/workers.mjs` has a pool: `node tools/render.mjs orchestral --workers 4`.

### `partJob(job)`

The worker's side of a parallel render: `{ song, key, pname, N, offset, range }` (a frozen song) to `renderPart`'s
tracks, keeping the last few arrangements by `key`.

### `partTransfer(tracks)`

The buffers of `partJob`'s result, to transfer back to the thread that asked (`postMessage(msg, partTransfer(t))`).

### `streamable(song)`

`true` when no part uses a compressor, ducking, drive or chorus, the effects that stream only approximately.

### `wav(L, R, sr)`

A 16-bit stereo PCM WAV file as a `Uint8Array`.

## Game music

A cue is the music a game loops: an optional intro, then a body that repeats with no gap and no click. The player
uses these functions; tools and tests can call them directly.

### `renderCue(song, { cue })`

Renders one cue as `{ head, loop, entry, layers, intro, body, headLoopAt, introBars, bodyBars, normDb, stats }`.
`head` and `loop` map each layer to `{ L, R }`. Play `head` from its start, then `loop` from `headLoopAt` seconds in,
repeating; `entry` is the head without the intro, for entering this cue from another at a bar line. The loop is the
body rendered once with its whole tail folded into its start, so its seam is as smooth as any other point; the master
runs over the head and loop together, and its gain curves apply to every layer, so the stems always sum to the mix.

### `renderCueParallel(song, { cue, run, ahead })`

`renderCue` with every window's parts rendered by `run` (as for `renderSongParallel`): the same samples. The player
uses it with `parallel: true`, sending each part to its worker pool.

### `renderOnce(song, form)`

The sections `form` (default the song's form) rendered once with their tail and mastered: `{ L, R, sr, seconds,
normDb }`. Stingers and jingles.

### `cuesOf(song)`

The song's cues: name to `{ intro, body }` (section names), from `loops`, or `intro` and `loop`, or the whole form.

### `layersOf(song)`

The song's layers: name to part names, with every part in no layer in `base`.

### `cueForm({ intro, body }, { entry, times })`

A cue laid out as it plays: its intro (not for an `entry` from another cue), then `times` (3) passes of its body, as a
song's `form`, with `passes`, the places in it where a pass begins. Phrases are counted from there, so a loop is shaped
alike each time round.

### `excerpt(song, { from, to, steady, prefix })`

Bars `from` to `to` of a song (1-based, as played, both included) as a song. It keeps what the bars before had set: the
tempo, each part's dynamic, a pedal already down, a note already held (with its tremolo). A crescendo that the last bar cuts
off gets as far as it had. `steady: true` plays them at one tempo with no holds, or at the tempo given; where the meter
changes, each keeps its own beside the others. Parts that rest throughout are left out.

### `loopOf(song, { bars, intro, ending, steady, range, layers })`

A loop made of a score's own bars: `bars: [9, 24]` repeat for ever, after `intro: [5, 8]` once; `ending: [120, 124]`
becomes the stinger `end`. It plays at one tempo (`steady: false` keeps the score's changes), and its loud and soft move
`range` (0.6) as far apart as marked, around its own middle. Each family of the orchestra becomes a layer
(`layers: false` for none, or give your own `{ layers, intensity }`). Not a note is changed. Any other field is set on
the song.

### `tiersOf(song, { tiers, ending, steady, range, lufs, step })`

A loop at several strengths, from a passage the composer states again and again, each time fuller (see `findLadders`):
`tiers: [[93, 116], [117, 140], ...]`, quietest first and equally long. Each becomes a cue that `player.intensity()`
reaches in turn, at the same place in the music and the same tempo. Each is `step` (1.5) LU louder than the one before, up
to `lufs` (-16).

### `familyLayers(song)`

`{ layers, intensity }` for a score: the family that carries the bars most fully is the base, and the others join it in
the order an orchestra builds up.

### `findLoops(song, { min, max, top })`

The passages of a score that would loop, best first: `{ bars, whole, seconds, score, join, ending, gap, range, density,
key, bpm, meter }`. `join: 'written'` means that the composer already goes from the last bar to the first somewhere in
the piece (a repeat, a return), so the seam is in the score; `'estimated'` means that the cut only looks right. `gap` is
the longest wait for a new note, `range` how far apart its loud and soft bars are and `jump` how far the level moves
across the seam (dB). Seconds from 12 to 150 by default.

### `judgeLoop(song, bars)`

Bars `[from, to]` judged the same way, whatever comes out.

### `findLadders(song, { share, top })`

Passages stated three times or more in a row that grow, such as the Ode to Joy or Ravel's kind of crescendo: `{ steps:
[[from, to], ...], bars, seconds, grow, levels, density }`. Each step is a tier of the same loop.

### `cueTiming(song, cue)`

A cue's timing without rendering it: `{ intro, body, introBars, bodyBars }` (seconds; each bar's start, length and
beats). The player uses it for bar and beat callbacks while audio is still rendering.

### `estimateNorm(song, { cue, form })`

A quick guess of the loudness gain (dB) of a cue, or of a `form` played once, for a stream that starts before the music
has been rendered. It renders the first three seconds that are about as loud as the loudest, with every note that sounds in
them, and reckons the rest from the notes: off by 0.8 dB on average over 108 loops, songs and pieces, and by 3.5 at most. A
player's stream mostly needs no such render: where the music opens about as loud as it goes on, it listens to its own first
window. A song that carries its gain (`norm`) needs no guess.

### `normKey(song)`

A short key of everything in a song that can be heard: what its `norm` was measured `of`. It changes with a note, an
instrument or the mix, and not with a title or a credit.

### `freeze(song)`

The song as plain data (part lines written as functions replaced by their text), ready to post to a worker or store.

### `cueKey(song, cue)`

The cache key of a cue's rendered audio: it changes with the song's content, the cue and the engine version.

## The player

### `createPlayer(options)`

A player for browsers. Options: `context` (an `AudioContext` or `OfflineAudioContext`; one at 44.1 kHz is made on
first use otherwise), `destination`, `buses` (`{ music, sfx, voice }`: a game engine's own `AudioNode`s to play
into), `workers` (render workers, default 2; 0 renders on the main thread), `parallel` (render a cue's parts across
all the workers and mix them on the page's thread, the same samples; default true with 3 or more workers; the
orchestral cue renders 1.5 times as fast on 4 workers as on one), `cache` (IndexedDB, default true: a database of
the page's own, `my-game-audio:` and the page's path, pruned only of its own old renders, so games that share a site
keep apart; a string names it, `cache: 'my-game'` is `my-game:my-game-audio`; `false` turns it off),
`stream` (start music that is not cached while it renders, default true; on a device that is too slow for an orchestra, its sections
have three players each until the exact loop takes over, and `'light'` begins so, as is best on a TV), `memory` (megabytes of decoded music to keep
ready; default 100 for each gigabyte the device says it has, at least 200, and 400 where it does not say: over that, what is
stored as well is let go, the longest unused first, and never the song that plays), `voiceDuck` (music level while a voice
speaks, default 0.6). Where a page's Content-Security-Policy forbids workers made from a blob, all is rendered on the page's own
thread, which a game feels; allow `worker-src blob:`. The music starts at 10% (`volume('music')` is 0.1, as every game's brief asks; 1 before
0.27.0), the master, effects and voices at full. Returns the player:

| Member | What it does |
| --- | --- |
| `music(song, { cue, fade, at, layers, intro, restart, loop })` | Plays a cue (default `'main'`): the intro, then the loop forever. `at` is `'now'`, `'beat'` or `'bar'` of the music playing; `fade` crossfades from it. What is not rendered yet, or is being prepared, streams at once and switches to the exact loop on a bar line when that is there. `loop: false` streams the song's form once instead (a long piece, an imported score). Resolves when scheduled. Asked for the song that already plays, or is about to, it plays on and takes only the `layers` and the `intensity`, so a game may call it at every frame. `music(null)` is silence; anything else that is no score is an error that says so |
| `importScore(bytes, opts)` | Reads MusicXML, MIDI, ABC or Humdrum in a worker and returns `{ song, text, report, format }`. Play it with `music(song, { loop: false })` |
| `intensity(x, { fade })` | How intense the music is: 0 to 1, or `'calm'`, `'tense'`, `'full'`. The score says what that means: its layers join one after another (`song.intensity`), or a fuller statement of the same music takes over from the next bar, in the same place (`song.tiers`). Louder comes within a second, quieter takes three. Call it as often as you like: only the last value counts, and one that comes while other music is on its way does not disturb that. `music(song, { intensity: 0.2 })` starts there; `intensity()` reads it. With no music it only remembers the number |
| `finish({ at })` | Ends the music as the score ends: from the next `'phrase'` (or `'bar'`, `'beat'`, `'now'`) the loop gives way to the song's own closing bars (its stinger `end`), or fades over two seconds when it has none. Resolves when it is scheduled, to `{ at, duration }`, in seconds of the audio clock (`bus('master').context.currentTime`): when it begins, and for how long it sounds. The ending is the music that plays from then on (`pos.cue` is `'end'`): `music(next)` or `stop()` cuts it short, or keeps it from starting. Asked twice, it is one ending |
| `cue(name, { at, fade, intro, keep })` | Changes to another cue of the same song on the next bar line (default), beat or phrase. `keep: true` goes on from the same bar of the new cue, and `pos` counts on. Called while other music is on its way, it is a cue of that (and `finish()` its ending) |
| `layer(name, gain, fade)` | Sets a layer's gain (0..1) with a fade; the setting is kept for the song's other cues. `layers()` lists them |
| `sting(nameOrSong, { at, duck, gain })` | Plays one of the song's `stingers` (or a song's form) once over the music, on `'now'`, `'beat'` or `'bar'`, ducking the music under it |
| `stop({ fade, at })` | Stops the music |
| `prepare(song, cue)` | Renders a cue into the caches without playing it (call it while a level loads). `ready(song, cue)` says whether it will start at once: it is in memory, or in the page's storage. Both take `{ intensity: 0.8 }` in place of a cue's name: the tier that `music(song, { intensity: 0.8 })` starts with |
| `release(song, cue)` | Lets go of a song's renders in memory (a list loop is 55 MB on average), or of one cue's: after the last level that has it. What plays goes on. Asked for again, it is fetched from storage, or rendered |
| `pos` | Where the music is: `{ playing, cue, time, bar, beat, beats, pass, inIntro }` |
| `onBeat(fn)`, `onBar(fn)` | Call `fn(pos)` on every beat or bar line as it is heard; return `{ cancel() }` |
| `bus(name)` | The `GainNode` of `'master'`, `'music'`, `'sfx'` or `'voice'`, to connect your own nodes |
| `volume(bus, v)`, `mute(bus, on)` | A bus's volume (0..1; music starts at 0.1, the rest at 1) and mute; `volume(bus)` reads it |
| `duck(on, { depth, fade })` | Holds the music down (a pause screen, a dialog) |
| `pause(on)` | Stands still, music, effects, voices and their clock, by suspending the audio context; `pause(false)` goes on from there. For a hidden tab or a game frozen altogether. A tap that calls `unlock()` meanwhile does not end it |
| `sfx(nameOrSpec, { volume, pan, pitch, loop, fade, at, bus })` | Plays a sound effect through the sfx bus: a name from `SOUNDS` or a spec. Each play takes the next of several seeded takes, rendered in a worker, so repeats vary; a sound's first play starts when its first take is ready (20 to 460 ms in Chromium), and its handle works meanwhile, so `preload` the sounds a level uses. Ambient beds loop. `at: 'beat'` puts it on the music's beat. Returns `{ stop(fade), set({ volume, pan, pitch }), duration, playing }` |
| `define(name, spec)`, `sounds()`, `preload(names)` | Adds a named sound; lists the names; renders sounds ahead of their first play, in a worker, and resolves when they are ready (await it before an `OfflineAudioContext` render) |
| `say(text, character, { emotion, words, said, seed, volume, pan, onSyllable })` | Speaks a line through the voice bus, in gibberish or in words (`speak`), ducking the music meanwhile; `onSyllable(s, i)` fires as each syllable or word sounds (reveal `text.slice(0, s.to)`). Resolves when it starts to `{ duration, syllables, done, stop() }` |
| `unlock()` | Lets the page sound, at a press of the player's: browsers start audio suspended. The player does it by itself at the first tap, key or controller button, for a context it made (Safari counts no controller's button) |
| `stats`, `dispose()` | Counters for renders, streams and cache hits. Disposal stops all audio, cancels queued work and releases workers and the cache connection. It closes only a context it created |

Rendered cues and endings are cached in memory and in IndexedDB (16-bit), keyed by `cueKey`, so each renders once per engine
version on a device. What a player waits for goes ahead of other renders, on a worker of its own if the pool is busy; the exact
loop of the music that plays comes next, and what is prepared for later last.

A stream holds the music's intro and three passes. If the exact loop takes longer than that, or the stream fails on its way (a
line in the console says so), the music goes on in its place as soon as the loop is there. A piece played once
(`loop: false`) is rendered 60 to 90 seconds before it is heard, however long it is.

Pass the song itself, including a read-only object. The player takes a fresh snapshot for each request.
After editing notes, the mix or tempo, call `music(song)` again. For an unchanged cue use
`restart: true` to replay it. Await `music()` before timing gameplay against the first beat. A superseded
start resolves to `null`. A failed initial render rejects. The last requested cue wins if two prepares race.
For a non-looping play, `pos.playing` returns to false after the tail.

When starting from silence with an uncached stream, the player measures how long the first chunk took.
If preparation took longer than the chunk plays, it allows that overrun as extra scheduling time for the
next chunk, up to half the first chunk (normally 490 ms). Cue changes, prepared loops and pieces that fit
in one chunk keep the usual timing. Use the player's audio clock to synchronize gameplay.

Set the starting mix with `layers` in `music()`, including `base` for unassigned parts. A streamed
preview is a single mix. Live layer fades take effect once the separate stems are ready, from the bar line where they take
over. Call
`await player.prepare(song, cue)` before starting if the first bar needs interactive layers.
Each part belongs to one layer. A duplicate assignment in a hand-written song is an error.

`preload()` rejects an unknown sound name with suggestions. For `sfx()`, pitch is a positive playback
rate and duration includes that rate. On an uncached sound the duration is zero until the buffer arrives.
The handle's `set({ volume, pan, pitch })` moves a sound that plays, without a click, as often as every frame: an engine's
loop follows its car with `set({ pitch: 0.6 + speed })`. A volume set while the sound fades in is where the fade goes.
`stop(fade)` has the last word: told again, or set at every frame, the sound goes as it was first told.
Repeated one-shots of the same sound launched together on a bus share a gain adjustment when their
combined peaks could exceed −1 dB. This applies at launch. The host controls the mix of different sounds,
loops, live volume changes and any processing after the player's output.

## Sound effects

An effect is data: `{ layers: [...], level, ceiling, vary, loop, tail, room, desc }`. Each layer is a small model with
its own `at` (delay, s), `gain` (dB) and `pan`:

| Type | What it makes | Main settings |
| --- | --- | --- |
| `tone` | sfxr-style blips, jumps, lasers, coins | `wave` (square saw sine triangle noise pulse), `freq` (Hz or `'C6'`), `slide` (octaves/s), `dslide`, `vib` `[Hz, semitones]`, `arp` `[[s, semitones], ...]`, `repeat`, `duty`, `dutySlide`, `a` `s` `punch` `d` `curve`, `lp` `{ f, sweep, res }`, `hp` `{ f, sweep }` |
| `noise` | hisses, swells, beds | `color` (white pink brown), `bp` / `lp` / `hp` `[from Hz, to Hz]`, `q`, `a` `s` `d` `curve` |
| `modal` | struck things: wood, metal, glass, stone, plastic, flesh | `material` or `modes` `[[ratio, amp, T60]]`, `freq`, `hardness`, `d` |
| `boom` | explosions | `size` (0..1) |
| `step` | footsteps | `surface` (grass gravel wood stone metal water snow dirt sand mud leaves tile carpet), `weight` |
| `whoosh` | swings, passes, dashes | `from`, `to` (Hz), `d`, `q` |
| `crackle` | fire, sparks, grinding | `density`, `bp`, `decay`, `d` |
| `drip` | drops, splashes, bubbles | `count`, `freq`, `spread`, `span`, `d` |
| `creak` | doors, hinges, timber | `rate` `[from, to]`, `res` `[Hz...]`, `q`, `d` |
| `scatter` | many small strikes: glass shards, debris, coins, chains, a bouncing shell or ball | `material` or `modes`, `freq` `[lo, hi]`, `count`, `span`, `bunch` (crowds the strikes to the start), `taper`, `hardness`, `d`; or `pattern: 'bounce'` with `gap` (s), `ratio`, `fall` |
| `engine` | cylinders firing into an exhaust: cars, motorcycles, lorries, boats, propeller planes | `rpm` (or `[[s, rpm], ...]` for one that changes), `cyl`, `strokes` (4 or 2), `firing` (when in a cycle each cylinder fires, 0 to 1: a V-twin is `[0, 0.43]`), `uneven` (how unlike each other they are: the growl), `rough` (how unlike itself from turn to turn), `pipe` (m), `echo`, `bright` (Hz the muffler lets through), `load` (the roar of the gas), `knock` (a diesel's clatter), `a` `s` `d` |

Any layer also takes:

| Setting | What it does |
| --- | --- |
| `trem: [Hz, depth, duty]` | An amplitude wobble from full level down to `1 - depth`; with a `duty` (0..1), a gate open for that share of each cycle (alarms, wings, insects). A list of them multiplies |
| `vowel`, `voice` | A formant filter (`'a'` `'e'` `'i'` `'o'` `'u'`; voice `'bass'` `'tenor'` `'alto'` `'soprano'`, default bass) that keeps the layer's level: growls, moans, howls, a choir's "aah" |
| `rep: [count, every, fall]` | Plays the layer `count` times, `every` seconds apart, each `fall` dB quieter: knocks, bursts of fire, chirps |
| `seq: [[at, semitones, length], ...]` | Plays the layer as notes: each starts `at` seconds in, transposed, its sustain `length` seconds where it has one (jingles, a tune on bells, which ring as long as they do) |

`level` is the target loudness (dB, near LUFS; default -18) and `ceiling` the peak limit (default -1 dBTP: the true
peak, between the samples too, as `ears` measures it).
`vary: { pitch, gain }` spreads each take. Pitch is a fraction and gain is a deviation from the target in dB.
For example, `gain: 2` allows a take up to 2 dB quieter or louder, subject to the peak ceiling.
`room: { mix, rt60, size, predelay, hf }` gives a one-shot a reverb tail
(default mix 0.3, rt60 1.2 s; the sound then lasts the tail longer). `loop: seconds` makes a seamless ambient bed of
that length. In it, a layer with an `at` is an event that plays once at that time (a bird's call, a clock's tick) and sounds
on into the loop's start. Of the others, `tone`, `noise`, `creak` and `engine` run all along, a tone tuned (by less than a cycle a
loop) to come round in phase, `crackle`, `drip` and `scatter` are spread over the loop, and a `modal`, `boom`, `step` or
`whoosh` starts it. `desc` says what the sound is, for people and captions. A material, surface, wave, colour or field that
does not exist is an error that lists those that do, in a layer and in the sound itself, and so is a setting that has to be a
number and is none (`gain: '-6 dB'`).

### `renderSfx(spec, { seed, pitch })`

Renders an effect: `{ L, R, seconds, peakDb, loudness }`. The same seed gives the same take.

### `sfxLoudness(L, R)`

The loudness of a short sound: K-weighted, over its loudest 400 ms, ungated (dB, close to LUFS).

### `SFX_TYPES`

The layer types above.

### `SOUNDS`

The library: 250 named sounds, each a spec with its `cat` (category) and `desc` (what it is, in a few words: show it
as a caption for players who cannot hear it). Copy one and change it to make your own. `npm run sfx` lists them;
`npm run sfx -- match` checks that each sounds like its description (`tools/sfx.mjs`).

### `SOUND_CATEGORIES`

The library's thirteen categories, in order: `interface`, `movement`, `combat`, `magic`, `pickups`, `doors`, `world`,
`creatures`, `machines`, `vehicles`, `sports`, `jingles`, `ambient` (the loops). A name the library does not have throws an error
that suggests the names a game may have meant (`'confirm'`: `ui_confirm`).

### `soundNames(category)`

The names of the library's sounds in a category, or all of them.

## Sheet music

### `importMusicXML(input, { title, key, source, tempo, bars, expression, pedal, soundTempo, instruments, strings, voices, transpose, octaves, dynamicsInBar, fileName, log })`

Reads a MusicXML full score (`.mxl` bytes, `.musicxml` bytes or text) and returns `{ song, text, report }`: the song
object, the same song as an ES module to save in `songs/`, and what was read (bars, each part's preset and note
count, lanes, sections, the base tempo). It matches every part to an orchestra preset by its MusicXML sound ID, its
name in English, Italian, German, French, Spanish or Portuguese, or its General MIDI program; writes transposing instruments at sounding
pitch; writes repeats and endings out; turns metronome marks, tempo words, Tempo I, a tempo, rit., accel., recitativo
and fermatas into a tempo line, and meter changes into sections; keeps each part's dynamics, hairpins and sforzandi,
slurs, staccatos, accents, ties, grace notes, trills, tremolos, pizzicato and arco, and mutes; and gives voices the
syllables of their lyrics.

Marks mean what a player takes them to mean. A slur joins every note after its first; dots or lines under it set its notes
gently apart. A hairpin runs from where it opens to where it closes, or to the level written within a beat after that;
"cresc. - - -" is one as well, and so is a level in words ("sempre pp"). Tied notes are held, in a chord each for itself,
and a drum's tie lets it ring. A section whose staff has two lines divides between them (`divides`). Trills have the key's
next note, or the accidental written over them, about twelve notes a second at any tempo, and go on over ties as far as
their line does; a two-note tremolo alternates. Every part's bar is as long as the others': one whose notes do not add up
rests or is cut there, with a warning in `report.warnings`, and one in a meter of its own is stretched to fit.
 `bars: 'A-B'` imports bars A to B counted as played, starting at the tempo and the dynamics the
whole piece has reached there. `tempo` is the tempo the piece or the excerpt starts at, in quarter notes a minute, in
place of the score's; the marks after it keep their proportions. From a shell:
`node tools/import.mjs SCORE.mxl songs/name.mjs`. It also reads several instruments on one percussion staff, harmonics (`*`), glissandi and slides (written out as runs), mordents
and turns, arpeggio marks (`&`), "a 2", "1." and "2." on a shared wind or brass staff (two players, `_2` lanes),
breath marks and caesuras, cue notes (not played) against small print (played), fermatas that hold their note (a
`hold` line) instead of slowing their whole bar, tempo words in the beat their meter counts, and sustain pedal marks
(a `pedal` line). `pedal: 'bass'` pedals a piano score that has no marks: the pedal changes at each new bass note (a
note that starts with nothing lower sounding). `expression: true` adds phrase-level rubato and agogic accents.
`voices: true` reads a keyboard part as a pianist does. Each written voice keeps a lane of its own (`pno_v1`, `pno_v2`,
...), so a tune can be played louder than its accompaniment. By default notes that start and end together become one
chord whichever hand they belong to. A key that two voices share is struck once, and with `bars`, a note held into the
first of them sounds from there. `dynamicsInBar: false` reads one dynamic a bar instead of each on its beat.
`soundTempo: true` plays the score at its own playback tempo, the `<sound tempo>` a notation program writes beside
each mark (or alone, for a hidden one), in place of its marks and words: right for a transcription its author tuned
by ear, where an `Adagio` over an alla breve bar or a tempo word the table does not know would mislead.
`instruments: { Ramfis: 'bass_voice' }` gives a part the preset named, by the part's name: for a part named after a
character or a player, which no name, sound ID or MIDI program places. `strings: 'solo'` or `'section'` says whether a
string part is one player or many, where the importer's own choice is wrong: it seats soloists when the title names a
quartet, a sonata and so on, or when the strings are no more than a trio beside a piano, a harp or a voice.

Score files get octaves and instruments wrong more often than notes. The importer repairs what the instrument itself
proves, and lists each repair in `report.moved` (an empty list is left out):

- A horn or bass clarinet in the bass clef goes up an octave when it is written the old way (as Beethoven, Brahms and
  Wagner did) and would lie under the instrument's lowest note.
- A wind or brass part a file puts an octave or two from where the instrument plays moves back, together with every part
  of its kind in the same transposition: a trumpet in F a fifth below its notes, a horn in C at its written pitch. A few
  notes out of range are left alone, so Bach's high trumpet stays high. Timpani notes fold into the drums' two octaves.
- An instrument whose name says that it lies lower keeps its low notes, on the preset of its smaller sibling: an alto
  flute (Altflöte, flute in G), a basset horn, an oboe da caccia, a bass trumpet. So does a MIDI track that is a whole
  string or brass section.
- A player who changes instrument in the part (flute to piccolo, oboe to English horn) becomes two parts. A
  transposition holds for a second player on the staff, for a mute, and for an instrument that usually has the same one.
- Cellos and double basses written on one staff ("Violoncello e Basso", "Bassi") both play it, an octave apart. In a
  sonata or a quartet it is one cello's.

`octaves: false` turns the first, second and last of these off.

`transpose` corrects what the file itself has wrong, by the part's name: `{ Timpani: -5 }` moves a whole part by semitones,
and a list moves some of its bars, beats or notes: `{ 'Corno in Mi': [{ bars: '104-151', by: 3 }], Timpani: [{ notes: 'F', by:
1 }], Oboe: [{ bars: '33', beat: 2, notes: 'C#6', by: 1 }] }`. Bars are counted as played, and a repeated bar is corrected
each time it comes round. `notes: 'F2 C'` is the low F and every C, and `beat: '1 2.5'` two beats. A tied note is one note, named by
where it is struck; `cut: true` names one that it is tied to, which is struck from then on (a slur taken for a tie). `critic` says which voice,
where, and by how much; `npm run ears -- FILE --score` also finds single notes that part from the voices that double them. A
name in `transpose` or `instruments` that no part has is an error that lists the parts.

### `readMusicXMLText(input)`

The MusicXML text of a file: unzips an `.mxl` archive (its container names the score), decodes bytes, or returns text.

### `playOrder(measures)`

The order a performance plays measures in, repeats (with `times`), first and second endings and jumps written out:
indexes into `measures`, each `{ number, suffix, forward, backward, times, endings, jump, final }`. A D.C. goes back to the
start of its own movement (the minuet before a trio), a D.S. to the last sign before it, and each ends at the Fine, or where
none is written at the first final barline. What follows the jump is played after that: another verse, a finale.

### `mapPart(names, sound, program, unpitchedShare, hasVoices)`

The preset for a part: `[preset, percussion token or null, how it was chosen]`.

### `importMidi(bytes, { title, key, grid, tempo, bars, pedal, dynamic, instruments, transpose, octaves, log })`

A Standard MIDI File to a song, laid out like a MusicXML import: one part per track and channel, presets by track
name or General MIDI program, the tempo and meter maps (a bar plays at its fastest tempo, and a slower run inside it
is a hold over those steps, so a fermata comes back from `exportMidi` as one), a dynamic marking where a bar's velocities move to another
level, drums (channel 10) on a General MIDI band kit, the sustain pedal (controller 64) as a `pedal` line, or with
`pedal: 'bass'` and no controller 64, a pedal that changes with the bass (as `importMusicXML`). Notes snap to `grid` steps per quarter note, by default the
coarsest grid every onset fits (a file written on a grid) or that a played file's onsets are within 0.035 of a
quarter of on average. `dynamic: 'pp'` makes the file's commonest level pp and moves the others with it, for a file
whose velocities follow a player's touch rather than the score's marks. `instruments`, `transpose` and `octaves` work as
in `importMusicXML`, by track name. Band, synth and chip instruments get their room (`report.room`, as `importABC`).
Returns `{ song, text, report }`.

### `exportMidi(song, { ppq })`

A song's notes as a Standard MIDI File (`Uint8Array`, format 1): a tempo track with every bar's tempo (and a
slower one for as long as a hold, a fermata, lasts, so the notes stay on their grid) and every section's meter, then a named track per part with its General MIDI program, drums on channel 10, the pedal line as
controller 64 on each piano channel. Velocities follow accents and dynamics. `importMidi(exportMidi(song))` gives back every note at its time (a test checks it on
Beethoven's Fifth).

### `parseMidi(bytes)`

Returns `{ format, ppq, tracks: [{ name, events }] }`. System-exclusive data is skipped without changing
the next event's time. Truncated tracks, overlong variable-length values and zero ticks per quarter
produce errors.

### `importABC(text, { instrument, presets, accompany, dynamicsInBar, title, key, tempo, index, log })`

An ABC tune (the first in the text, or number `index`) to a song: keys and modes, accidentals that last to the end
of the bar, lengths, broken rhythm, tuplets, chords, ties, slurs, grace notes, decorations (staccato, accent,
marcato, fermata, trill, mordents and turns with their accidentals, breaths, roll, tremolo `!/!` `!//!` `!trem!`, dynamics, hairpins), annotations
(`"^pizz."`, `"^arco"`, `"^sul pont."`, `"^flz."` as playing techniques), repeats with their endings (`|1-3`, `|::` three times),
D.C., D.S., Fine and the coda (marks or words), inline fields, a tune's own one-letter marks (`U:`) and lyrics.

Every voice plays the same bars. Their lengths are settled across the voices first: a short bar is a pickup, or
completes one, where every voice with notes in it writes it so, and any other is filled out with rest, with a warning.
A voice with fewer bars than the others in a part (`P:`) rests to its end and starts the next part with them; the
warning says so, unless it has no bars there at all. A field under a part's heading, or on a line of its own between
voices written line by line (`[V:1]`), is every voice's; under a `V:` line it is that voice's.

On a drum staff, `!ghost!` plays a hit softly and grace notes before a hit are a flam (`{D,,}D,,`) or a drag; a note
that takes an accidental from earlier in its bar (`F,,` after `^F,,`) plays as written that way, with a warning.
`!harmonic!` makes a note a natural harmonic (sounding as written) and a two-note chord an artificial one (the
stopped note and the touch above it). Glissandi as abcm2ps writes them, `!-(!` (or the wavy `!~(!`) before the note one leaves and `!-)!` before the note
it reaches, run in the time of the first note. After a voice, `%%gain` (dB), `%%pan` (-1 to 1) and `%%double` (two
panned takes, width 0 to 1, default 0.85) set its place in the mix, and `%%duty 0` to `3` a chip pulse's duty cycle
(12.5% to 75%, at the preset's level). `%%duck [depth]` ducks a voice under every kick of the drum lanes (a `duck`
effect with `source` naming them all), and `%%delay [3/16] [-9]` adds a send to a delay bus of that note value.

Dynamics and hairpins are read where they are written, within the bar (`dyn` lines such as `'| p:2 f:2 | mp<:3
mf:1 |'`); a hairpin closed with no dynamic arrives one level above or below the one it began at.
`dynamicsInBar: false` reads one dynamic a bar instead. Of a tied chord whose notes change, the tied ones are held. `&`
starts the bar again for a second line. `transpose=-2`, `octave=-1` and a clef with an 8 (`clef=treble-8`) on a `V:` or
`K:` line, and `%%MIDI transpose`, say where a voice sounds from where it is written.

A loop may have strengths: `%%layer brass Trumpet` and `%%intensity strings brass` (the layers that join, in that order) fill
in `layers` and `intensity`, `%%tiers A B C` makes the parts named a cue each (`tiersOf`), and `%%ending D` keeps part D for
`player.finish()`. `%%` lines nobody here reads are named in a warning, those of a page's layout apart.

Several voices: `V:` lines in the header (`V:2 name="Cello"`), then the music either under each `V:` line or line by
line with `[V:2]` at the start. Each voice's instrument comes from its name (`"Violins"`, `"Electric Bass"`, `"Synth
Pad"`, `"Pulse"`), General MIDI's name for one (`"Acoustic Bass"`, `"String Ensemble"`; `"Strings"` and `"Brass"`
too), its `%%MIDI program n` (General MIDI, from 0), or `presets: { voiceId: 'preset' }`. A named voice that matches
none plays the piano, with a warning in `report.warnings`. A voice named
Drums, with `clef=perc`, or on `%%MIDI channel 10` plays General MIDI drum notes (C,, kick, D,, snare, ^F,, closed
hat) on a band kit, or on the chip noise channel in a chip song. Parts: `P:A` in the body starts part A in every
voice; `P:Intro A2 B` in the header plays them in that order. The sections are named after the parts.

Bars that do not fill their meter are padded with rest, and bars that overfill it are cut at the bar line, each
with a warning in `report.warnings` (`"Flute, part B, bar 3: 5 beats in a 4/4 bar; cut at the bar line"`); the
first bar may be a pickup. Chord symbols become each section's `chords` line and, unless `accompany: false` or
`%%accompany off`, an accompaniment in the song's style: harp and pizzicato cellos for an orchestra, strummed guitar
and electric bass for a band, pad and synth bass for synths, a pulse arpeggio and the triangle for chips (the bass
sits out when the tune has one). A song of band, synth or chip instruments gets a room, a master and no stage to
suit it (`report.room`: `'hall'`, `'band'`, `'synth'` or `'chip'`). `instrument` names a one-voice tune's preset.

### `importABCBook(text, { title, ...importABC options })`

A songbook: every tune in the text (each from its `X:` line) becomes a cue of one song. In a tune, `%%cue battle`
names its cue (default: the title), `%%stinger victory` makes it a stinger instead, `%%intro A` names the parts
played once before the rest loops (a part named Intro is one), and `%%layer drums Timpani, Snare` makes a layer of
those voices. Lines before the first `X:` apply to every tune. Voices with the same instrument share a lane across
cues. Returns `{ song, text, report }`: `report.cues` (`{ name: { intro, body, bars, warnings } }`),
`report.stingers`, `report.layers`, `report.warnings`, `report.room`. `songs/lantern_road.mjs` is one, written out.
Each tune keeps its delay sends and its own kick lanes for ducking. `%%layer` also works on a single tune.
An unresolved voice in a layer produces a warning even when other names in the same line match.

### `partOrder(p)`

The part labels a `P:` header field plays, in order: `partOrder('A2B')` is `['A', 'A', 'B']`,
`partOrder('Intro (AB)2')` is `['Intro', 'A', 'B', 'A', 'B']`.

### `songText(song, head)`

A song as the text of a song module (`export default {...};`, short arrays on one line), after `head`.

### `importKern(text, { title, tempo, key, source, list, instrument, pedal, log })`

A Humdrum **kern score (`.krn`, the format of many digitized piano and chamber scores) to a song. It reads spine splits
and merges (several voices on a staff), ties, slurs, grace notes, trills, staccato and accent marks, a **dynam spine
(levels, sforzandi and hairpins), `*MM` tempo, `*k[...]` key, `*I"` instrument names, and the expansion
list (`*>[A,A,B]`, or `list` names another) that writes the repeats out. Each staff is a part. The piano
follows `*ped` and `*Xped` on either staff. When there are no marks the report says so, and setting
`pedal: 'bass'` adds changes with the bass. Returns `{ song, text, report }`. `report.expansion` is the section order played.

### `readKern(text, list)`

The notes of a **kern score before layout: `{ notes: { staff: [{ on, dur, midi, name, arts, grace, trill, slurred }] }, dyn,
barLen, pickup, bars, end, order, tempo, keys, names, pedal: [{ off, type }] }`, times in ticks of 20160 to the quarter note.

### `importScore(input, options)`

Any of the four: MusicXML, MIDI, ABC or Humdrum **kern, told apart by their first bytes. Returns `{ song, text, report, format }`.
ABC text with more than one tune, or a `%%cue` or `%%stinger` line, is read as a songbook (`importABCBook`).

### `scoreFormat(input)`

`'musicxml'`, `'midi'`, `'abc'` or `'kern'`.

## Voices

### `speak(text, character, { emotion, words, said, seed, level, pan })`

Says `text`: `{ L, R, seconds, syllables }`, where each syllable is `{ t, dur, text, from, to }` (when it sounds, its
letters in the text). `character` is a name from `VOICES` or a profile. Most characters speak gibberish, made from the
line's syllables. `words: true` has any of them say what is written, in English, from a model of the vocal tract: then
`syllables` has one entry for each word. `announcer` and `computer` always do, unless `words: false`.

A speech recogniser given 25 game lines without a hint understood 96% of the announcer's and the computer's words, 91 to 94%
of those of most others, and 86 to 90% of the child's, the fairy's, the critter's and the merchant's. An emotion costs little
(91 to 97% in three voices). A larger recogniser, given sixty other lines in four voices, understood 92%. Short lines with no
context ("Power up!") are the hardest, for people too: show the text as well.

`said: { Zhan: 'ZH AA1 N' }` says how a name is spoken, in ARPAbet, with 1 on the stressed vowel; "Zhan's" is known too. The
rules guess any word the list does not have, and guess names worst. `wordsOf` shows what they made of a line. Of the
5,000 commonest words in film dialogue 99.9% come out as a dictionary says them, and of the next 15,000 about 70%.

Gibberish follows any script: Cyrillic and Greek letter by letter, kana and hangul by their own vowels, a Chinese character
as one syllable, and an alphabet not known here (Arabic, Hebrew, Hindi, Thai) as one for every two letters. A line with no
Latin letters is gibberish in any voice, the announcer's too.

### `wordsOf(line, said)`

How a line is said in words: `[{ text, from, to, word, phones, small, end, stretch }]`. `phones` lists `[sound, stress]`
pairs. It reads what a game writes:

- Figures with what belongs to them: `3rd`, `50%`, `x2`, `100m`, `200 km/h`, `1:05.3`, `$5`, `#1`, `9/10`, `3-5 players`.
- `HP`, `NPCs`, `AI` and `U.S.A.` letter by letter, and one letter alone: "Press X", "Press A to jump", "Plan B".
- `Mr.`, `Dr.`, `vs.` and the like in full. A dash, a bracket or a new line is a pause.
- "Nooooo!" and "Goooal!" drawn out (`stretch`), and "live", "use", "close", "read" and "bow" by the words beside them.
- `{ZH AA1 N}` in the line as those sounds. A sound that does not exist is an error here, before anything renders.

### `syllables(text)`

How a line splits into syllables, in any script: `[{ text, from, to, vowel, onset, coda, word, end }]`, `end` being the
punctuation after the word (`. ? ! ,`).

### `voiceFor(name, base)`

A named character's own voice: the profile of `base` (a name in `VOICES`, default `'villager'`, or a profile), moved by
the name, so each name sounds like itself and the same every time. Pitch stays within 2.5 semitones of the base,
speed and size within 10% and 6%. `speak(text, voiceFor('Lena', 'heroine'))`, or `player.say(text, ...)`. A name
`speak` does not know throws an error that points here.

### `VOICES`

Character profiles: `villager hero heroine child elder merchant giant fairy critter robot monster ghost announcer
computer`. A profile
is `{ pitch (Hz), speed (syllables/s), size (formant scale), range (semitones), voice (soprano alto tenor bass),
breath, buzz, shake, growl, square, style ('simlish', 'animalese' or 'words') }`; pass your own object for a new character.

### `EMOTIONS`

`neutral happy sad angry scared surprised`: how each moves the pitch, the range, the speed and the loudness.

## Checking a score

### `arrange(song, { strict })`

Turns sections into timed note events without rendering. Returns `{ duration, timeline, parts, lines, errors,
repairs, triggers, starts, pedal, damperAt, spb, beats }`. `parts[name].events` holds `{ t, dur, midi | drum, vel,
art, where, ... }`; `timeline` holds each bar's start and end time; `starts` holds each section's name and first bar.

`errors` are what stop a song playing: a form naming a section that does not exist. Everything else that can be
repaired is, and listed in `repairs` with its section, part and bar and what was done:

- a bar that does not add up is padded with rest or cut at the bar line;
- an unreadable note plays as a rest, and the message says how to write one (`C4`, a chord `[C4 E4 G4]` or
  `C4+E4+G4`, a rest `.`); a gap written `_6` plays as a rest of six steps, keeping the bar in time; another
  unreadable token, an unknown technique or dynamic is left out;
- a part with too few bars repeats to fill its section (and stops where it ends), one with too many is cut;
- a tempo line that is short carries its last tempo on;
- a section's part or dynamics line for a part the song does not have is left out.

With `strict: true` each of these is an error instead, as before 0.10.0. Renders arrange leniently, so a score with
a miscounted bar still plays; the critic lists the repairs first.

### `critic(song, arr)`

The checks an agent runs before rendering. Returns `{ warnings, report }`. The warnings are, in order:

- what the arranger repaired (`repaired: A.lead bar 2: 20 steps, expected 16 (4 too many); cut at the bar line`);
- notes outside an instrument's range;
- melody, harmony and bass notes that miss the section's chords on the beat (a slash chord's bass note is in the
  chord; a bass is checked on the strong beats only, so it may pass or lead into the next chord between them);
- part lines whose bars are all identical (not a lane on a drum kit, percussion or the chip's noise channel: a
  groove repeats);
- a voice that seems to be in the wrong place or the wrong key, from the notes alone: it clashes with the other voices (and
  the chord symbols) where it is and would fit a bar or a beat away, or some semitones away (a transposing instrument whose
  file has its key wrong), or it clashes for bars on end. The warning names the voice, the bars as played, and what would
  fit better: `vn2: bars 9 to 16 fit the other voices better a bar earlier (31% of its notes clash, 4% there): did it enter
  a bar late?` The voice is right more often than the cause. A third too high mostly still fits the chord and is not found.

`report` gives each part's event count, range and chord-tone share.

### `discord(arr)`

How the parts of an arrangement (`arrange(song)`) sound against each other: `{ pairs, worst, parts }`. `pairs` is the mean
number of notes a semitone apart that sound at once. The library's 211 scores lie between 0 and 0.35 (Mussorgsky's *Catacombs*);
the transcriptions it turned away, with parts in the wrong key or out of step, had 0.8 to 1.8. `worst` is the twenty
seconds with the most, `{ t, pairs }` (up to 1.1 in the library, 3.7 and more in those). `parts` names the lanes in the
wrong key, as `critic` finds them: `{ lane, clash, by }`, the share of its notes that clash and how many semitones to move it.

### `TECHNIQUES`

The playing techniques a note may carry after its suffixes (`C5:4%pont`): `pont tasto spicc legno port trem8 trem16
trem32` for strings, `flz trem8 trem16 trem32` for winds and brass, `rip brassy` for brass. The README's score format
says what each sounds like.

### `parseLine(line, { spb, drum, where, lenient })`

Parses one part line. Returns `{ events, bars, steps, errors, repairs, lead }` and never throws: every bar of the
wrong length and every unreadable token is reported with its bar number. With `lenient`, those that can be repaired
are (as `arrange` does) and listed in `repairs` instead. `lead` counts steps held over from the section before.

### `parseChord(symbol)`

`'Am7'`, `'C/E'`, `'Bbmaj7'` to `{ sym, root, bass, intervals, tones }` (pitch classes), or `null`.

### `parseChords(line, spb, where)`

A chords line such as `'| Dm | Bb F |'` to `{ chords, bars, errors }`, two chords in a bar splitting it evenly.

### `noteToMidi(name)`

`'C4'` to 60, `'F#3'` to 54; `null` for anything else.

### `midiToName(midi)`

60 to `'C4'`, spelling the black keys C#, Eb, F#, Ab and Bb.

## Generators

Generators write part lines as text, so their output is checked like hand-written lines.

### `voiceLead(chords, { lo, hi, notes, spb })`

For each chord, `notes` chord tones between `lo` and `hi` that move as little as possible from the voicing before.

### `padLine(chords, { lo, hi, notes, art })`

One held, voice-led chord per chord symbol.

### `arpLine(chords, { lo, hi, pattern, rate, art })`

An arpeggio over the voice-led chord tones: `pattern` indexes into the voicing, `rate` is steps per note.

### `bassLine(chords, { rhythm, octave, art })`

A bass line from a rhythm per chord: `x` root, `o` octave up, `5` fifth, `3` third, `.` rest, `-` hold.

### `repeat(line, n)`

The bars of `line`, `n` times over.

### `transposeLine(line, semitones)`

Every note name in `line` moved by `semitones`.

## Instruments

### `build(spec)`

The instrument a spec describes: `{ range, render(event, out, ctx) }`. Mostly used by the renderer.

Three optional playing styles work on raw instrument specs and on presets with overrides.

- `{ preset: 'piano', tone: 'concert' }` varies the harmonic balance and decay by register
  with a repeatable response per key. It also changes hammer contact, width and chord voicing.
  Explicit settings such as `decay`, `detune` and `width` take precedence. Omit `tone` for the
  standard piano. Use `{ type: 'piano', tone: 'concert' }` for a raw spec.
- `{ preset: 'piano', tone: 'grand' }` is a piano heard by two microphones. Each partial has a level and
  a phase of its own at each ear, three stages of decay and a slow beat, and the soundboard answers the
  blow. All of it is fixed per key, with averages and spreads measured on 73 recorded notes of two grands.
  Left and right correlate at about 0.4 dry, as recorded pianos do (the other tones: 0.96). It costs about
  twice the concert tone's render time. `after` and `detune` scale its aftersound and beating, `hammer` the
  knock, `width` how far apart the ears are (0: in one place). `felt` and `bassBright` do not apply to it.
- `{ preset: 'violins', shortBows: true }` separates unmarked notes shorter than 350 ms.
  The lift increases as the notes get faster. Written articulations, slurs and longer notes
  keep their ordinary envelopes. This works for bowed instruments (`kind: 'bow'`).

Strings, brass and woodwinds are of type `tone`: `{ type: 'tone', spectrum, kind }`. `spectrum` names how loud the
instrument is at each frequency, played softly, moderately and loudly, as measured on recorded notes (`engine/spectra.json`:
violin, viola, cello, bass, flute, oboe, clarinet, bass_clarinet, bassoon, alto_sax, horn, trumpet, trombone, tuba);
`kind` is how it is played: `bow`, `brass`, `reed` or `air`. The rest have defaults: `players`, `detune` (cents), `timing`
(s between a section's entries), `spread`, `vib` [Hz, semitones, delay s], `attack`, `release`, `reach` (dB from pp to
ff), `drift`, `swell`, `scoop`, `gap` (how deep the level falls between joined notes: 1, or 0 for none), `shift` (2: a
piccolo from a flute), `muted`, `noise`.

All keep the score's notes and beat positions. The studio's Tune view lets you audition
each choice and reset it. See the [arrangements](../arrangements/README.md) for complete examples.

### `BUILDERS`

Instrument type to builder function.

### `RANGES`

Range name to `[lowest, highest]` MIDI note, sounding pitch; the critic checks parts against these.

### `presetSpec(name)`

The instrument spec of an orchestral preset (`'violins'`, `'horn'`, `'timpani'`, ...), ready for a song's
`instruments`.

### `PRESETS`

The preset table (`engine/orchestra-presets.json`): every preset's spec, range, seat, hall send, calibrated gain,
and the names, MusicXML sound IDs and MIDI programs it answers to.

## Measuring

### `stageTaps(song, part)`

Where a part sits and what the listener hears of it, with `song.stage` set: `{ direct, taps }`, the direct sound's
gain (relative to a player 4 m into the stage) and its early reflections `[delay in samples, gain, pan]` from image
sources in a shoebox hall (side walls, ceiling, the stage's back wall, the rear wall, and pairs of them). From the
front row the first reflection comes 38 ms after the violins' direct sound, from the stalls 27 ms, from the balcony
18 ms; trombones at the back are 2 dB quieter directly than violins at the front, with 4 dB more reflected sound for
their direct sound. null without a stage.

### `SEATS`

The named seats: `front`, `stalls` (the default) and `balcony`, each `{ d, h }`: metres from the stage and ear height.

### `ears(L, R, { sr })`

Measures stereo audio as `tools/ears.py` does, with no Python: `{ seconds, integrated_lufs, true_peak_dbtp,
sample_peak_dbfs, crest_db, loudness_range_lu, balance_pct, centroid_hz, stereo_corr, side_vs_mid_db, onsets_per_s,
tempo_bpm_est, key_est, key_conf, key_runner_up, clicks, flags }`. `balance_pct` splits the energy into sub (20-60
Hz), bass, low-mid (250-500), mid, high-mid (2-6 kHz) and air; `flags` name what may sound wrong (true peak over -1
dBTP, low mids over 30%, over 25% above 6 kHz, bass over 65%, stereo correlation under 0.1, crest under 8 dB,
clicks). A click is a jump of over 0.05 between samples that is a lone spike (near silence for 10 ms before it, little
sound for the 50 ms after, and nothing in the 10 ms after it jumping half as far) or a cliff (sound that stops dead);
a drum hit, a quiet hi-hat's noise, or a strike on an entry that swells in, is not one. On renders it agrees with `ears.py` within 0.2 LU, 0.4 dB of true peak and 1 point of balance, on the same
key and tempo (`test/ears.test.mjs`). `npm run ears -- songs/<name>.mjs` measures every cue of a song as a game first
hears it (the head, then the loop twice), and each stinger once. `npm run ears -- out/x.wav` uses
the file's sample rate. Pass `{ sr: 48000 }` for 48 kHz arrays. The default is 44,100.
When there is no usable pulse the tempo is `null`. Silence has no estimated key.

### `checkAudio(measurement, { lufs, tolerance })`

Pass or fail an `ears` measurement for a game: `{ pass, problems, warnings }`. It fails on any click, a true peak
over -1 dBTP, non-finite audio, or loudness more than `tolerance` (default 2) LU from `lufs` (default -16).
Other flags are warnings. Disabling normalization still checks the game target of -16 LUFS.

### `lufs(L, R, sr)`

Gated integrated loudness in LUFS, with `sr` in Hz (default 44,100). Below 400 ms the whole clip
serves as one measurement block. Silence reads -70.

## Utilities

### `SR`

The sample rate, 44,100.

### `rng(seed)`

A seeded random number generator (mulberry32) returning numbers in [0, 1).

### `hash(text)`

A 32-bit FNV-1a hash of a string, for deriving seeds.

### `mtof(midi)`

A MIDI note number to its frequency in hertz (A4 = 440).

### `db(decibels)`

Decibels to a linear gain.

### `VERSION`

The engine version. It is part of the cache key of rendered audio and of the golden hashes in `test/golden.json`.
