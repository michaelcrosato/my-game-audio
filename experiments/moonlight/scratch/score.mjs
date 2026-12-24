// Beethoven, Sonata quasi una fantasia, Op. 27 No. 2, first movement (1801), typed in by hand.
//
// One line a bar:   left hand  |  the triplets  |  the tune
//   left hand, tune   NOTE[+NOTE...]:LENGTH  with w h. h q e. e s for whole to sixteenth, r a rest,
//                     ~ a tie into the next bar, & a second voice
//   triplets          three notes a beat, beats separated by /, *n a beat played n times, r a rest
const BARS = `
C#2+C#3:w                        | G#3 C#4 E4 *4                                        |
B1+B2:w                          | G#3 C#4 E4 *4                                        |
A1+A2:h F#1+F#2:h                | A3 C#4 E4 *2 / A3 D4 F#4 *2                          |
G#1+G#2:h G#1+G#2:h              | G#3 B#3 F#4 / G#3 C#4 E4 / G#3 C#4 D#4 / F#3 B#3 D#4 |
C#2+G#2+C#3:w                    | E3 G#3 C#4 / G#3 C#4 E4 *3                           | r:h. G#4:e. G#4:s
B#1+G#2+B#2:w                    | G#3 D#4 F#4 *4                                       | G#4:h. G#4:e. G#4:s
C#2+C#3:h F#1+F#2:h              | G#3 C#4 E4 *2 / A3 C#4 F#4 *2                        | G#4:h A4:h
B1+B2:h B1+B2:h                  | G#3 B3 E4 *2 / A3 B3 D#4 *2                          | G#4:h F#4:q B4:q
E2+E3:w                          | G#3 B3 E4 *4                                         | E4:q
E2+E3:w                          | G3 B3 E4 *4                                          | r:h. G4:e. G4:s
D2+D3:w                          | G3 B3 F4 *4                                          | G4:h. G4:e. G4:s
C2+C3:q B1+B2:q A#1+A#2:h        | G3 C4 E4 / G3 B3 E4 / G3 C#4 E4 / F#3 C#4 E4         | G4:h. F#4:q
B1+B2:h E2:q G2:q                | F#3 B3 D4 *2 / G3 B3 C#4 / E3 B3 C#4                 | F#4:h G4:q E4:q
F#2:h F#1+F#2:h                  | F#3 B3 D4 *2 / F#3 A#3 C#4 *2                        | F#4:h F#4:h
B1+B2:w~                         | B3 D4 F#4 *2 / B3 D#4 F#4 *2                         | B3:q r:h B4:q
B1+B2:q E2+E3:q G2+G3:q E2+E3:q  | B3 E4 G4 *4                                          | C5:h. A#4:q
B1+B2:w~                         | B3 D#4 F#4 *4                                        | B4:h. B4:q
B1+B2:q E2+E3:q G2+G3:q E2+E3:q  | B3 E4 G4 *4                                          | C5:h. A#4:q
B1+B2:h G#1+G#2:h                | B3 D#4 F#4 *2 / B3 D4 E#4 *2                         | B4:h B4:h
E#1+E#2:h F#1+F#2:h              | B3 C#4 G#4 *2 / A3 C#4 F#4 *2                        | B4:h A4:h
B1+B2:h B#1+B#2:h                | G3 B3 D4 *2 / F#3 A3 D#4 *2                          | G4:h F#4:h
C#2:h C#2:h                      | C#3 F#3 A3 *2 / C#3 F#3 G#3 / C#3 E#3 G#3            | C#4:h C#4:q C#4:q
F#1+C#2+F#2:w                    | F#3 A3 C#4 / A3 C#4 F#4 / C#4 F#4 A4 *2              | F#3:q r:h C#5:e. C#5:s
E#2+C#3+E#3:w                    | C#4 G#4 B4 *4                                        | C#5:h. C#5:e. C#5:s
F#2+F#3:h D#2+D#3:q C#2+C#3:q    | C#4 F#4 A4 *2 / B#3 F#4 A4 / C#4 F#4 A4              | C#5:h B#4:q C#5:q
B#1+G#2+B#2:h. B#1+G#2+B#2:q     | D#4 F#4 G#4 *4                                       | D#5:h. D#5:q
C#2+G#2+C#3:h F#1+F#2:q F##1+F##2:q | E4 G#4 C#5 *2 / D#4 F#4 A4 / C#4 E4 A#4           | E5:h D#5:q C#5:q
G#1+G#2:w                        | B#4 B#3 D#4 / G#4 B#3 D#4 / A4 B#3 D#4 / F#4 B#3 D#4 | B#4:q G#4:q A4:q F#4:q
G#1+G#2:w                        | r B#3 D#4 / G#3 B#3 D#4 / A3 B#3 D#4 / F#3 B#3 D#4   | r:q G#3:q A3:q F#3:q
G#1+G#2:w                        | E3 E4 G#4 / C#5 E4 G#4 / E5 E4 G#4 / C#5 E4 G#4      | r:q C#5:q E5:q C#5:q
G#1+G#2:w                        | r E3 G#3 / C#4 E3 G#3 / E4 E3 G#3 / C#4 E3 G#3       | r:q C#4:q E4:q C#4:q
G#1+G#2:w                        | D#3 A3 F#3 / B#3 A3 D#4 / B#3 F#4 D#4 / A4 F#4 B#4   |
G#1+G#2:w                        | E3 C#4 G#3 / E4 C#4 G#4 / E4 C#5 G#4 / E5 C#5 G#4    |
G#1+G#2:w                        | C#4 F##4 E4 / A#4 F##4 C#5 / A#4 E5 C#5 / F##5 E5 A#5 |
G#1+G#2:w~                       | F#4 B#4 A4 / D#5 B#4 F#5 / D#5 A5 F#5 / B#5 A5 D#6   |
G#1+G#2:w~                       | B#5 F#5 A5 / D#5 F#5 B#4 / D#5 A4 B#4 / F#4 A4 D#4   |
G#1+G#2:w                        | F#4 B#3 D#4 / A3 B#3 F#3 / A3 D#3 F#3 / C#3 F#3 A3   | r:h A3:t D#3:tt C#3:q
G#1+G#2:w                        | B#2 F#3 G#3 / A3 G#3 F#3 / D#3 F#3 A3 / C#3 F#3 A3   | B#2:h D#3:q C#3:q
G#1+G#2:w                        | B#2 F#3 G#3 / A3 G#3 F#3 / D3 F#3 A3 / C#3 F#3 A3    | B#2:h D3:q C#3:q
G#1+G#2:h A1+A2:h                | B#2 F#3 G#3 / A3 G#3 F#3 / C#3 E3 C#4 *2             | B#2:h
F#1+F#2:h G#1+G#2:h              | D#3 A3 C#4 *2 / D#3 G#3 B#3 / D#3 F#3 B#3            |
C#2+G#2+C#3:w                    | E3 G#3 C#4 / G#3 C#4 E4 *3                           | r:h. G#4:e. G#4:s
B#1+G#2+B#2:w                    | G#3 D#4 F#4 *4                                       | G#4:h. G#4:e. G#4:s
C#2+C#3:h F#1+F#2:h              | G#3 C#4 E4 *2 / A3 C#4 F#4 *2                        | G#4:h A4:h
B1+B2:h B1+B2:h                  | G#3 B3 E4 *2 / A3 B3 D#4 *2                          | G#4:h F#4:q B4:q
E2+E3:w                          | G#3 B3 E4 / B3 E4 G#4 *3                             | E4:q r:h B4:e. B4:s
D#2+D#3:w                        | B3 F#4 A4 *4                                         | B4:h. B4:e. B4:s
E2+E3:h D#2+D#3:q C#2+C#3:q      | B3 E4 G#4 *2 / B#3 F#4 G#4 / C#4 E4 G#4              | B4:h B#4:q C#5:q
B#1+G#2+B#2:h C#2+G#2+C#3:h      | D#4 F#4 G#4 *2 / E4 G#4 C#5 *2                       | D#5:h E5:h
F#1+F#2:h G#1+G#2:h              | D4 F#4 A4 *2 / B#3 F#4 G#4 *2                        | D5:h B#4:h
C#2+C#3:w~                       | C#4 E4 G#4 *2 / C#4 E#4 G#4 *2                       | C#5:h. C#5:q
C#2+C#3:q F#2+F#3:q A2+A3:q F#2+F#3:q | C#4 F#4 A4 *4                                   | D5:h. B#4:q
C#2+C#3:w~                       | C#4 E#4 G#4 *4                                       | C#5:h. C#5:q
C#2+C#3:q F#2+F#3:q A2+A3:q F#2+F#3:q | C#4 F#4 A4 *4                                   | D5:h. B#4:q
C#2+C#3:h F#1+F#2:h              | C#4 E#4 G#4 *2 / C#4 F#4 A4 *2                       | C#5:h C#5:h
D#2+D#3:h. E2+E3:q               | B3 F#4 A4 *3 / B3 E4 G#4                             | B4:h. B4:q
C#2+C#3:q D#2+D#3:q B#1+B#2:q C#2+C#3:q | A3 E4 G#4 / A3 D#4 F#4 / G#3 D#4 F#4 / G#3 C#4 E4 | A4:q A4:q G#4:q G#4:q
A1+A2:h G#1+G#2:q F#1+F#2:q      | F#3 C#4 D#4 *2 / G#3 C#4 D#4 / A3 C#4 D#4            | F#4:h G#4:q A4:q
G#1+G#2:h G#1+G#2:h              | G#3 C#4 E4 *2 / F#3 B#3 D#4 *2                       | G#4:h G#4:h
C#2:w & G#2:h. G#2:e. G#2:s      | E3 G#3 C#4 / G#3 C#4 E4 *3                           | C#4:q
B#1:w & G#2:h. G#2:e. G#2:s      | G#3 D#4 F#4 *4                                       |
C#2:w & G#2:h. G#2:e. G#2:s      | G#3 E4 C#4 / G#4 E4 C#5 / G#4 E5 C#5 / G#5 E5 C#5    |
G#1:w & G#2:h. G#2:e. G#2:s      | B#4 D#5 A4 / B#4 F#4 A4 / D#4 F#4 A3 / r G#3 F#3     | r:h. B#3:q
C#2:w & G#2:h. G#2:e. G#2:s      | E3+C#4 E4 C#4 / G#4 E4 C#5 / G#4 E5 C#5 / G#5 E5 C#5 |
G#1:w & G#2:h. G#2:e. G#2:s      | B#4 D#5 A4 / B#4 F#4 A4 / D#4 F#4 A3 / r G#3 F#3     | r:h. B#3:q
C#2:w~ & G#2:h C#3:h             | E3+C#4 G#3 C#4 / E4 C#4 G#3 / r E3 G#3 / C#4 G#3 E3  |
C#2:w & G#2:h                    | r C#3 E3 / G#3 E3 C#3 / G#2 C#3 G#2 / E2 G#2 E2      |
C#2:h C#2+G#2+C#3:h              |                                                      | r:h E3+G#3+C#4:h
C#2+G#2+C#3:w                    |                                                      | E3+G#3+C#4:w`;

const BEATS = { w: 4, 'h.': 3, h: 2, q: 1, 'e.': 0.75, e: 0.5, s: 0.25, t: 1 / 3, tt: 2 / 3 };
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (name) => {
  const [, letter, sharps, octave] = /^([A-G])(#*)(\d)$/.exec(name);
  return 12 * (Number(octave) + 1) + STEP[letter] + sharps.length;
};

/** Every struck key: { bar, beat (0 to 4), beats, midi, voice: 'bass' | 'tri' | 'tune', slot }. */
export function readScore() {
  const notes = [];
  let tied = [];
  BARS.trim().split('\n').forEach((line, i) => {
    const bar = i + 1;
    const [left, triplets, tune] = line.split('|').map((s) => s.trim());
    const next = [];
    const sing = (text, voice) => {
      let beat = 0;
      for (const token of text.split(/\s+/).filter(Boolean)) {
        const [, names, length, tie] = /^(.+?):([^~]+)(~?)$/.exec(token);
        const beats = BEATS[length];
        if (names !== 'r') {
          for (const name of names.split('+')) {
            const key = midi(name);
            const held = beat === 0 && voice === 'bass' && tied.find((n) => n.midi === key);
            const note = held || { bar, beat, beats: 0, midi: key, voice };
            note.beats += beats;
            if (!held) notes.push(note);
            if (tie) next.push(note);
          }
        }
        beat += beats;
      }
    };
    left.split('&').forEach((voice) => sing(voice.trim(), 'bass'));
    sing(tune ?? '', 'tune');
    let beat = 0;
    for (const group of triplets.split('/').map((s) => s.trim()).filter(Boolean)) {
      const cells = group.split(/\s+/), times = cells.at(-1)[0] === '*' ? Number(cells.pop().slice(1)) : 1;
      for (let k = 0; k < times; k++, beat++) {
        cells.forEach((names, slot) => {
          if (names === 'r') return;
          for (const name of names.split('+')) {
            const key = midi(name);
            // the tune often sits on a triplet note: one key, struck once, for the tune
            if (slot === 0 && notes.some((n) => n.bar === bar && n.voice === 'tune' && n.midi === key && n.beat === beat)) continue;
            notes.push({ bar, beat: beat + slot / 3, beats: 1 / 3, midi: key, voice: 'tri', slot });
          }
        });
      }
    }
    tied = next;
  });
  return notes.sort((a, b) => a.bar - b.bar || a.beat - b.beat || a.midi - b.midi);
}
