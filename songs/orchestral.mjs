// "The Last Lantern": a short cinematic cue for strings, horns, trombones, choir, harp, timpani, glockenspiel and
// percussion, written straight in the engine's own format. An instrument is a preset by its name, which brings its
// range, level and sound; the room is one word, which brings the hall, the stage and the master. A part's own `gain` is
// beside the preset's, so 0 is an orchestra's natural balance.
import { arpLine } from '../engine/score.mjs';

const INTRO = '| Dm | Dm |';
const THEME = '| Dm | Bb | Gm | A |';
const THEME2 = '| Dm | Bb | Gm C | F A |';
const CLIMAX = '| Bb | C | Dm | A |';
const CODA = '| Dm | D |';

const harp = (chords, opts = {}) => arpLine(chords, { lo: 'D3', hi: 'D5', rate: 2, pattern: [0, 1, 2, 3, 4, 3, 2, 1], ...opts });

export default {
  title: 'The Last Lantern',
  style: 'Orchestral: strings, brass, choir, harp, timpani',
  bpm: 72, meter: [4, 4], grid: 16, key: 'D minor', seed: 1337, tail: 4.5,
  room: 'hall',
  instruments: {
    violins: 'violins', violas: 'violas', cellos: 'cellos', basses: 'basses',
    horns: { preset: 'horn', players: 3 }, trombones: { preset: 'trombone', players: 3 },
    choirOo: { preset: 'alto_choir', vowel: 'u' }, choirAh: { preset: 'alto_choir', vowel: 'a' },
    timpani: 'timpani', harp: 'harp', glock: 'glockenspiel', perc: 'percussion',
  },
  parts: {
    violinsI: { inst: 'violins', role: 'melody', pan: -0.55 },
    violinsII: { inst: 'violins', role: 'harmony', pan: -0.25, gain: -2 },
    violas: { inst: 'violas', role: 'harmony', pan: 0.2 },
    cellos: { inst: 'cellos', role: 'harmony', pan: 0.45 },
    basses: { inst: 'basses', role: 'bass', pan: 0.65, gain: -1 },
    horns: { inst: 'horns', role: 'melody', pan: -0.12, gain: 1 },
    trombones: { inst: 'trombones', role: 'harmony', pan: 0.25, gain: -3 },
    choirOo: { inst: 'choirOo', role: 'harmony' },
    choirAh: { inst: 'choirAh', role: 'harmony', gain: -2 },
    timpani: { inst: 'timpani', pan: 0.05 },
    harp: { inst: 'harp', role: 'harmony', pan: -0.4 },
    glock: { inst: 'glock', pan: 0.3, gain: -4 },
    drum: { inst: 'perc', pan: 0, gain: -2 },
    cym: { inst: 'perc', pan: 0.1, gain: -4 },
  },
  sections: {
    intro: {
      bars: 2, chords: INTRO,
      parts: {
        basses: '| D2:16 | -:16 |',
        cellos: '| D3:16 | -:16 |',
        violas: '| [F3 A3]:16~ | -:16 |',
        timpani: '| D2:16~ | -:8 .:4 A2:2! D2:2! |',
        harp: harp(INTRO),
        choirOo: '| .:16 | [D4 F4 A4]:16 |',
      },
      dyn: { basses: '| p< | mf |', cellos: '| p< | mf |', violas: '| pp< | mp |', timpani: '| pp< | f |', harp: '| mp |', choirOo: '| pp | pp |' },
    },
    theme: {
      bars: 4, chords: THEME,
      parts: {
        horns: '| A3:4 D4:4 F4:6 E4:2 | D4:6 C4:2 Bb3:4 F4:4 | G4:6 F4:2 D4:4 Bb3:2 C4:2 | C#4:8 E4:4 A3:4 |',
        violinsI: '| D5:16 | D5:16 | D5:16 | C#5:16 |',
        violinsII: '| A4:16 | Bb4:16 | Bb4:16 | A4:16 |',
        violas: '| F3:16 | F3:16 | G3:16 | A3:16 |',
        cellos: '| D3:16 | D3:16 | D3:8 Bb2:8 | C#3:8 E3:8 |',
        basses: '| D2:16 | Bb1:16 | G1:16 | A1:16 |',
        harp: harp(THEME),
        timpani: '| D2:16 | .:16 | G2:8 .:8 | A2:4 .:4 A2:2 A2:2 A2:4 |',
      },
      dyn: {
        horns: '| mf | mf | mf< | f |', violinsI: '| p | mp | mp< | mf |', violinsII: '| p | mp | mp< | mf |', violas: '| mp |',
        cellos: '| mp |', basses: '| mp |', harp: '| mp |', timpani: '| mp | mp | mp< | f |',
      },
    },
    theme2: {
      bars: 4, chords: THEME2,
      parts: {
        violinsI: '| A4:4 D5:4 F5:6 E5:2 | D5:6 C5:2 Bb4:4 F5:4 | G5:6 F5:2 E5:4 C5:4 | F5:4 A5:4 C#5:4 E5:4 |',
        violinsII: '| F4:8 A4:8 | Bb4:8 D5:8 | Bb4:8 G4:4 E4:4 | A4:8 A4:4 C#5:4 |',
        violas: '| D4:8 F4:8 | F4:16 | D4:8 E4:8 | C4:8 C#4:8 |',
        cellos: '| D3:8 A2:8 | Bb2:16 | G2:8 C3:8 | F2:8 A2:8 |',
        basses: '| D2:16 | Bb1:16 | G1:8 C2:8 | F1:8 A1:8 |',
        horns: '| F4:8 E4:8 | D4:16 | D4:8 E4:8 | F4:8 E4:8 |',
        harp: harp(THEME2),
        choirAh: '| .:16 | .:16 | [D4 G4 Bb4]:8 [E4 G4 C5]:8 | [F4 A4 C5]:8 [E4 A4 C#5]:8 |',
        glock: '| A6:4 .:12 | F6:4 .:12 | D6:4 .:12 | E6:4 .:4 C#6:4 .:4 |',
        timpani: '| D2:4 .:12 | F2:4 .:12 | G2:8 .:8 | A2:4 .:4 A2:2 A2:2 A2:2 A2:2 |',
        cym: '| .:16 | .:16 | .:16 | scym:16~ |',
      },
      dyn: {
        violinsI: '| mf | mf< | f | f< |', violinsII: '| mf | mf< | f | f< |', violas: '| mf | mf< | f | f< |', cellos: '| mf | mf< | f | f< |',
        basses: '| mf | mf< | f | f< |', horns: '| mf | mf | mf< | f |', harp: '| mf |', choirAh: '| p | p | p< | - |', glock: '| mp |', timpani: '| mf | mf | mf< | f |',
      },
    },
    climax: {
      bars: 4, chords: CLIMAX,
      parts: {
        violinsI: '| F5:8 D6:8 | E6:8 C6:4 G5:4 | A5:12 F5:4 | E5:16 |',
        violinsII: '| D5:8 F5:8 | G5:8 E5:8 | F5:12 D5:4 | C#5:16 |',
        violas: '| Bb4:8 Bb4:8 | C5:8 G4:8 | D4:8 A4:8 | A4:16 |',
        cellos: '| Bb2:8 F3:8 | C3:8 G3:8 | D3:8 A3:8 | A2:8 E3:8 |',
        basses: '| Bb1:16 | C2:16 | D2:16 | A1:16 |',
        horns: '| D4:4 F4:4 Bb4:8 | C5:4 G4:4 E4:8 | F4:4 A4:4 D5:8 | C#5:12 A4:4 |',
        trombones: '| [Bb2 F3]:16 | [C3 G3]:16 | [D3 A3]:16 | [A2 E3]:16 |',
        choirAh: '| [D4 F4 Bb4]:16 | [E4 G4 C5]:16 | [F4 A4 D5]:16 | [E4 A4 C#5]:16 |',
        harp: harp(CLIMAX, { lo: 'F3', hi: 'F5' }),
        glock: '| D6:4 F6:4 Bb6:8 | C7:4 G6:4 E6:8 | F6:4 A6:4 D7:8 | C#7:8 E7:8 |',
        timpani: '| F2:4 F2:2 F2:2 F2:4 F2:4 | G2:4 G2:2 G2:2 G2:4 G2:4 | D2:4 D2:2 D2:2 D2:4 A2:4 | A2:16~ |',
        drum: '| bd:16 | bd:8 bd:8 | bd:16 | .:16 |',
        cym: '| cym:16 | .:16 | cym:16 | .:16 |',
      },
      dyn: {
        violinsI: '| ff | ff | ff | f> |', violinsII: '| ff | ff | ff | f> |', violas: '| ff | ff | ff | f> |', cellos: '| ff | ff | ff | f> |',
        basses: '| ff | ff | ff | f> |', horns: '| ff | ff | ff | f> |', trombones: '| f | f | ff | f> |', choirAh: '| f | f | ff | f> |',
        harp: '| f |', glock: '| mf |', timpani: '| f | f | ff | f> |',
      },
    },
    coda: {
      bars: 2, chords: CODA, rit: [72, 54],
      parts: {
        violinsI: '| D5:16 | F#5:16 |',
        violinsII: '| A4:16 | A4:16 |',
        violas: '| F4:16 | D4:16 |',
        cellos: '| D3:16 | D3:16 |',
        basses: '| D2:16 | D2:16 |',
        horns: '| A3:8 D4:8 | F#4:16 |',
        choirOo: '| [D4 F4 A4]:16 | [D4 F#4 A4]:16 |',
        timpani: '| D2:16~ | -:8 .:8 |',
        harp: harp(CODA),
        glock: '| .:16 | F#6:4 A6:4 D7:8 |',
      },
      dyn: {
        violinsI: '| mf> | pp |', violinsII: '| mf> | pp |', violas: '| mf> | pp |', cellos: '| mf> | pp |', basses: '| mf> | pp |',
        horns: '| mp> | pp |', choirOo: '| p> | pp |', timpani: '| mp> | pp |', harp: '| mp> | p |', glock: '| p |',
      },
    },
  },
  form: ['intro', 'theme', 'theme2', 'climax', 'coda'],
  // two cues for a game: calm (the themes) and tense (the climax), with the battery as a layer
  loops: { main: { intro: ['intro'], body: ['theme', 'theme2'] }, climax: { body: ['climax'] } },
  layers: { battery: ['timpani', 'drum', 'cym'], choir: ['choirOo', 'choirAh'] },
  stingers: { coda: ['coda'] },
};
