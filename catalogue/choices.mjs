// The music team's explicit game list. New works and new takes stay in the
// studio until a reviewer adds their IDs here and checks the generated diff.
// Mode is part of approval. A score with a default main cue need not loop.
export const loops = ['night-run', 'pit-lane'];
export const once = [
  'moonlight-grand', 'summer-bows',
  'beethoven-symphony-5-i', 'beethoven-symphony-9-iv', 'beethoven-symphony-7-ii',
  'beethoven-symphony-6-i', 'beethoven-symphony-3-i', 'beethoven-symphony-9-ii',
  'brahms-symphony-1-iv', 'bach-brandenburg-3-i', 'mozart-eine-kleine-nachtmusik',
  'mozart-symphony-40-i', 'mozart-figaro-overture', 'mozart-requiem-dies-irae',
  'mozart-requiem-lacrimosa', 'mozart-piano-concerto-21-ii', 'vivaldi-winter',
  'vivaldi-summer-iii', 'pachelbel-canon', 'bach-air-on-the-g-string',
  'bach-jesu-joy', 'handel-hallelujah', 'handel-ombra-mai-fu',
  'rossini-william-tell-overture', 'saint-saens-danse-macabre', 'saint-saens-the-swan',
  'dukas-sorcerers-apprentice', 'sousa-stars-and-stripes', 'fucik-entry-of-the-gladiators',
  'ponchielli-dance-of-the-hours', 'verdi-aida-triumphal-march', 'verdi-la-donna-e-mobile',
  'puccini-nessun-dorma', 'delibes-flower-duet', 'boccherini-minuet',
  'strauss-radetzky-march', 'schubert-unfinished-i', 'dvorak-new-world-largo',
  'gounod-ave-maria', 'schubert-ave-maria', 'joy-to-the-world',
  'o-come-all-ye-faithful', 'deck-the-halls', 'jingle-bells',
  'brahms-hungarian-dance-5-piano', 'bach-cello-suite-1', 'beethoven-fur-elise',
  'beethoven-moonlight-iii', 'mozart-rondo-alla-turca',
  'mozart-sonata-k545-i', 'mozart-twinkle-variations', 'bach-prelude-and-fugue-c',
  'bach-toccata-and-fugue', 'bach-minuet-in-g', 'chopin-nocturne-op9-2',
  'chopin-minute-waltz', 'chopin-fantaisie-impromptu', 'chopin-prelude-e-minor',
  'chopin-heroic-polonaise', 'chopin-ballade-1', 'chopin-revolutionary-etude',
  'chopin-funeral-march', 'debussy-clair-de-lune', 'debussy-arabesque-1',
  'debussy-flaxen-hair', 'satie-gymnopedie-1', 'satie-gnossienne-1',
  'joplin-the-entertainer', 'joplin-maple-leaf-rag', 'schumann-traumerei',
  'liszt-liebestraum-3', 'liszt-la-campanella', 'rachmaninoff-prelude-c-sharp-minor',
  'grieg-hall-of-the-mountain-king', 'tchaikovsky-sugar-plum-fairy', 'tchaikovsky-waltz-of-the-flowers',
  'tchaikovsky-swan-lake', 'offenbach-can-can', 'wagner-ride-of-the-valkyries',
  'mendelssohn-wedding-march', 'elgar-pomp-and-circumstance', 'elgar-nimrod',
  'strauss-blue-danube', 'bizet-carmen-overture', 'rimsky-korsakov-bumblebee',
  'schubert-standchen', 'puccini-o-mio-babbino-caro', 'smetana-the-moldau',
  'greensleeves', 'amazing-grace', 'scarborough-fair',
  'danny-boy', 'auld-lang-syne', 'when-the-saints',
  'silent-night', 'we-wish-you-a-merry-christmas', 'o-holy-night',
  'the-first-noel', 'o-sole-mio', 'drunken-sailor',
  'korobeiniki',
];

// Taken off the list by the music owner, with the ID to play instead. Their
// exports stay in the studio. Every library piece and edition is on the list
// or here, so none goes missing unnoticed.
export const replaced = {
  'moonlight-phrased': 'moonlight-grand',
  'beethoven-moonlight-i': 'moonlight-grand',
};

// Editorial suggestions refer to the opening of the supplied export.
// A track can suit several scenes. New suggestions never approve new music.
export const scenes = {
  racing: ['Race', 'Keep revs and tire slip clear. Use engine only before readiness or when driving by ear.'],
  menu: ['Garage / menu', 'Leave space for clicks, previews and instructions.'],
  fight: ['Fight', 'Use a one-shot for an entrance or set piece. There is no continuous fight loop yet.'],
  exploration: ['Exploration', 'Leave stretches of ambience between performances.'],
  puzzle: ['Puzzle', 'Try a whole solve with music off before keeping a persistent pulse.'],
  results: ['Results', 'Match the outcome. Leave announcements and short finish calls clear.'],
};

// ID, scene tags, opening energy, character, use with care.
export const choices = [
  ['night-run', 'racing', 'high', 'Rising runs over a breakbeat', 'Leave push down until a late surge. Engine only if late.'],
  ['beethoven-moonlight-iii', 'racing fight', 'high', 'Fast climbing piano and sharp accents', 'Try for qualifying. The piano demands attention.'],
  ['chopin-revolutionary-etude', 'racing fight', 'high', 'Forceful chords and cascading piano', 'Rival reveal or tense montage. The accents can cover a countdown.'],
  ['summer-bows', 'racing fight', 'high', 'Rapid, separately bowed strings', 'Storm chase or showdown. The theatrical sound may distract in a simulation.'],
  ['pit-lane', 'menu', 'medium', 'Relaxed piano and soft bass', 'Lower groove for spoken setup instructions.'],
  ['bach-minuet-in-g', 'menu puzzle', 'medium', 'Measured, lilting keyboard melody', 'Better for a calm selection screen than a high-stakes timer.'],
  ['satie-gymnopedie-1', 'menu results', 'low', 'Spacious piano chords', 'Reflective results. May drain energy after a win.'],
  ['beethoven-symphony-5-i', 'fight', 'high', 'A sudden orchestral motif with long holds', 'Better for a dramatic entrance than continuous combat.'],
  ['mozart-requiem-dies-irae', 'fight', 'high', 'Massed voices and urgent orchestral attacks', 'Heavy, ominous and likely to mask dialogue.'],
  ['bach-cello-suite-1', 'exploration', 'medium', 'Rolling solo cello figure', 'Try for steady movement. The exposed line is prominent.'],
  ['greensleeves', 'exploration', 'low', 'Light, ringing melody', 'Try for a town or pastoral scene. Avoid tense pursuit.'],
  ['moonlight-grand', 'exploration results', 'low', 'Dark, measured piano triplets', 'A long reflective scene. It opens very softly, so effects can hide it. Leave the quiet ending intact.'],
  ['tchaikovsky-sugar-plum-fairy', 'puzzle', 'low', 'Spare, tiptoeing piano chords', 'Good for curiosity. Avoid competing with pitched clues.'],
  ['mozart-sonata-k545-i', 'puzzle', 'medium', 'Bright melody over moving piano figures', 'Active problem-solving. Try silence for reading.'],
  ['joplin-maple-leaf-rag', 'results menu', 'high', 'Syncopated ragtime piano', 'Playful score tally. Can clash with serious results.'],
  ['strauss-radetzky-march', 'results', 'high', 'Bold, clipped march chords', 'Try for a parade or victory lap. Too assertive under speech.'],
  ['elgar-nimrod', 'results', 'low', 'Soft chords and a gradual rise', 'Reflective ceremony. Give it time to develop.'],
  ['rossini-william-tell-overture', '', 'low', 'Slow orchestral introduction', 'The famous gallop arrives much later. No approved jump to it.'],
  ['grieg-hall-of-the-mountain-king', '', 'low', 'Very sparse low opening', 'Builds gradually. Unsuitable for immediate impact.'],
];
