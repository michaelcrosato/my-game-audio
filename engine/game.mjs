// The build for games (dist/my-game-audio.game.js): the player and all that it plays with. It leaves out what reads and writes
// sheet music (tools/build.mjs puts no-importers.mjs in the place of importers.mjs) and the tools for composing, a third of the
// whole file: a game gets its scores as finished songs.
import './fill.mjs';
export { VERSION } from './version.mjs';
export { SR } from './dsp.mjs';
export { createPlayer, setWorkerSource } from './player.mjs';
export { startWorker } from './worker.mjs';
export { renderSong } from './render.mjs';
export { SOUNDS, SOUND_CATEGORIES, soundNames } from './sounds.mjs';
export { renderSfx, SFX_TYPES } from './sfx.mjs';
export { speak, syllables, voiceFor, VOICES, EMOTIONS } from './voice.mjs';
