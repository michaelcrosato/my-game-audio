// Stands in for importers.mjs in the build for games (engine/game.mjs, tools/build.mjs), which has no score files to read.
export const importScore = async () => {
  throw new Error('this build of the engine, made for games, plays finished songs; dist/my-game-audio.js reads score files too');
};
