// What games can pick. Every loop of library/loops.mjs, the two arrangements that loop, and every complete piece of the
// library and edition of it, but for the ones `replaced` by a better one. tools/game-list.mjs makes the list from this.
import { LOOPS } from '../library/loops.mjs';

// Taken off the list by the music owner, with the ID to play instead. Their exports stay in the studio.
export const replaced = {
  'moonlight-phrased': 'moonlight-grand',
  'beethoven-moonlight-i': 'moonlight-grand',
};

// Every scene a game is likely to have: its name, and what music has to leave alone there.
export const scenes = {
  menu: ['Title and menus', 'Leave room for clicks and previews. It will be heard more often than anything else.'],
  exploration: ['Exploration and world map', 'Leave stretches of ambience between plays.'],
  town: ['Town, shop, tavern', 'People talk here. Keep it under speech.'],
  puzzle: ['Puzzle and building', 'Try a whole solve with music off before you keep a steady pulse.'],
  stealth: ['Stealth, mystery, dark places', 'Footsteps and warnings come first.'],
  fight: ['Fight', 'Keep hits and warnings clear. Start calm and raise the intensity.'],
  boss: ['Boss and high stakes', 'Save it. It works because it is rare.'],
  racing: ['Race, chase, time attack', 'Keep revs, tyre slip and countdowns clear.'],
  results: ['Victory, results, ceremony', 'Match the outcome. Leave the announcement clear.'],
  sorrow: ['Loss, farewell, quiet endings', 'Come in after a silence, and let it finish.'],
};

// The arrangements that loop: ID, scenes, energy, what it sounds like, when to hold back
const made = [
  ['night-run', 'racing', 'high', 'Rising piano runs over a breakbeat, from Beethoven\'s Moonlight', 'Leave push down until a late surge.'],
  ['pit-lane', 'menu', 'medium', 'Relaxed piano and soft bass, from Bach\'s Prelude in C', 'Lower groove under spoken instructions.'],
];
export const loops = [...made.map(([id]) => id), ...LOOPS.map((l) => l.id)];

// Complete pieces with a use in mind. They play once, from the start.
export const choices = [
  ...made,
  ['beethoven-moonlight-iii', 'racing fight', 'high', 'Fast climbing piano and sharp accents', 'Try for qualifying. The piano demands attention.'],
  ['chopin-revolutionary-etude', 'racing fight', 'high', 'Forceful chords and cascading piano', 'Rival reveal or tense montage. The accents can cover a countdown.'],
  ['summer-bows', 'racing fight', 'high', 'Rapid, separately bowed strings', 'Storm chase or showdown. The theatrical sound may distract in a simulation.'],
  ['bach-minuet-in-g', 'menu puzzle', 'medium', 'Measured, lilting keyboard melody', 'Better for a calm selection screen than a high-stakes timer.'],
  ['satie-gymnopedie-1', 'menu results', 'low', 'Spacious piano chords', 'Reflective results. May drain energy after a win.'],
  ['beethoven-symphony-5-i', 'boss', 'high', 'A sudden orchestral motif with long holds', 'Better for a dramatic entrance than continuous combat.'],
  ['mozart-requiem-dies-irae', 'boss', 'high', 'Massed voices and urgent orchestral attacks', 'Heavy, ominous and likely to mask dialogue.'],
  ['bach-cello-suite-1', 'exploration', 'medium', 'Rolling solo cello figure', 'Try for steady movement. The exposed line is prominent.'],
  ['greensleeves', 'exploration', 'low', 'Light, ringing melody', 'Try for a town or pastoral scene. Avoid tense pursuit.'],
  ['moonlight-grand', 'exploration sorrow', 'low', 'Dark, measured piano triplets', 'A long reflective scene. It opens very softly, so effects can hide it. Leave the quiet ending intact.'],
  ['tchaikovsky-sugar-plum-fairy', 'puzzle', 'low', 'Spare, tiptoeing piano chords', 'Good for curiosity. Avoid competing with pitched clues.'],
  ['mozart-sonata-k545-i', 'puzzle', 'medium', 'Bright melody over moving piano figures', 'Active problem-solving. Try silence for reading.'],
  ['joplin-maple-leaf-rag', 'results menu', 'high', 'Syncopated ragtime piano', 'Playful score tally. Can clash with serious results.'],
  ['strauss-radetzky-march', 'results', 'high', 'Bold, clipped march chords', 'Try for a parade or victory lap. Too assertive under speech.'],
  ['elgar-nimrod', 'results sorrow', 'low', 'Soft chords and a gradual rise', 'Reflective ceremony. Give it time to develop.'],
  ['holst-jupiter', 'results', 'high', 'Bustling full orchestra that opens into a great hymn', 'Credits. Seven minutes, and it earns them.'],
  ['mussorgsky-great-gate', 'results', 'high', 'Bells, brass and the whole orchestra', 'An ending. Nothing can follow it.'],
  ['mussorgsky-baba-yaga', 'boss', 'high', 'Pounding brass and drums', 'It runs straight on into nothing: cut or fade at the end of the fight.'],
  ['tchaikovsky-romeo-and-juliet', 'boss sorrow', 'low', 'A slow, solemn start that breaks into sword fights and a love theme', 'Eighteen minutes: for credits or a story told in music.'],
  ['dvorak-new-world-iv', 'boss', 'high', 'Hammered chords, then horns and trumpets', 'A final battle with a full arc.'],
  ['borodin-steppes-of-central-asia', 'exploration', 'low', 'A single high note and a far-off tune', 'A long approach across a plain.'],
  ['mahler-adagietto', 'sorrow', 'low', 'Strings and harp, barely moving', 'Give it the whole scene.'],
  ['faure-pavane', 'sorrow menu', 'low', 'A cool flute over plucked strings', 'Elegant and distant.'],
  ['vivaldi-spring-i', 'menu town', 'medium', 'The best-known tune in baroque music', 'Hold music, to many ears.'],
  ['handel-zadok-the-priest', 'results', 'low', 'Strings that climb for a minute and a half before the choir bursts in', 'Time the entry of the choir to the moment.'],
  ['rossini-barber-of-seville-overture', 'town', 'medium', 'Comic opera hurrying to begin', 'Cartoon associations.'],
  ['rossini-william-tell-overture', '', 'low', 'Slow orchestral introduction', 'The famous gallop comes much later. For the gallop alone play the loop `gallop`.'],
  ['grieg-hall-of-the-mountain-king', '', 'low', 'Very sparse low opening', 'It builds gradually. For a game that decides when, use the loop `mountain-king-rising`.'],
];
