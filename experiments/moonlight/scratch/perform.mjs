// The pianist: turns the written notes into hammer speeds, times and pedal. "Si deve suonare tutto questo pezzo
// delicatissimamente e senza sordino": all of it very quietly, with the dampers up.
import { readScore } from './score.mjs';
import { random, gaussian } from './piano.mjs';

// My markings, bar.beat by bar.beat: tempo in percent, then how far above a bare pianissimo (dB) the triplets, the
// tune and the bass are. Everything between two marks moves smoothly from one to the next. Hairpins are Beethoven's.
const MARKS = `
 1.1   97  -1.4  0.0 -0.8   the triplets come from nowhere
 3.1  100  -0.2  0.0  0.4
 3.3  100   0.8  0.0  1.0   D major leans in
 4.3   96  -0.4  0.0 -0.2
 5.1   97  -0.3  0.0  0.6   make room for the tune
 5.4   98  -0.3  0.0  0.0
 7.1  101   0.2  0.8  0.4
 8.1  101   0.6  1.4  0.6   up to B, first arrival
 8.4   98   0.3  1.8  0.4
 9.2   97  -0.6 -0.4  0.0
10.1   98  -1.0 -1.2 -0.3   G natural: the light goes
11.4   99  -0.4 -0.6  0.2
13.1  101   0.4  0.6  0.8
14.3   97  -0.2  0.2  0.2
15.1   98   0.0  0.0  0.6
15.4   98   0.4  1.4  0.5
16.1  100   1.0  2.6  1.0   hairpin to the C, and away
16.4   98   0.2  0.6  0.8
17.1   99  -0.2  0.6  0.2
17.4   99   0.3  1.2  0.4
18.1  100   1.2  2.9  1.2   the same again, a little more
18.4   99   0.4  0.9  0.8
19.1  102   0.4  1.2  0.6
20.1  103   0.6  1.4  0.8
21.1  102   0.2  0.8  0.6
22.1   97  -0.6 -0.2  0.0   down into F sharp minor
23.1   97  -0.2 -0.4  0.6
23.3  100   0.6  0.6  0.8
24.1  101   0.9  1.6  1.0
25.1  102   1.5  2.4  1.6   crescendo
26.1  102   2.5  3.6  2.5
27.1  100   3.2  4.6  3.2   E, the top of the line
27.4   95   1.8  2.6  2.2
28.1   95   1.0  1.8  1.4   piano, over the long G sharp
28.3   98   1.2  2.4  0.8
29.1   97   0.0  0.4  0.6
29.3   98   0.5  1.0  0.4
30.1   97   0.4  1.4  0.8
30.3   98   1.0  2.2  0.6
31.1   97  -0.2  0.6  0.6
31.4   96  -0.2  0.2  0.4
32.1   95   0.2  0.0  0.6   the arpeggios climb, poco crescendo
33.1  101   1.2  0.0  1.0
34.1  105   2.5  0.0  1.6
35.1  107   3.8  0.0  2.2
35.4  104   4.8  0.0  2.4   the highest note of the piece
36.2  104   3.4  0.0  1.6
37.1   99   1.4  0.8  1.2
38.1   97   0.2  1.4  1.0   the tune goes under, into the tenor
39.1   97  -0.2  1.0  0.8
40.1   96  -0.6  0.4  0.6
41.1   95  -1.0  0.0  0.2
41.4   88  -1.6  0.0  0.0
42.1   96  -0.8  0.0  0.4   as at first, pianissimo
42.4   97  -0.6 -0.2  0.0
44.1  101   0.1  0.7  0.4
45.1  101   0.6  1.4  0.6
46.1   99   0.0  0.0  0.4
46.4  100   0.4  1.0  0.5
48.1  102   1.2  2.2  1.2
49.1  101   2.4  3.6  2.2   D sharp, E
49.3  100   2.6  4.0  2.4
50.1   98   1.4  2.8  1.6   D natural, darker
50.4   97   0.6  1.6  0.8
51.1   98   0.2  1.0  0.6
52.1  100   1.2  2.7  1.2
52.4   98   0.3  0.8  0.8
53.1   99   0.0  0.8  0.4
54.1  100   1.4  3.0  1.3
54.4   98   0.4  1.0  0.8
55.1   99   0.2  1.0  0.6
56.1  100   0.6  1.2  0.8
57.1   99   0.4  1.2  0.8
58.1   98   0.8  1.6  1.2
58.4   95   1.6  2.6  1.4
59.1   94   0.4  1.2  1.0   piano
59.4   91  -0.8  0.4  0.2
60.1   95  -1.2 -0.6  1.6   pianissimo: the tune's rhythm passes to the left hand
61.1   96  -1.0  0.0  1.6
62.1   98  -0.4  0.0  1.8
62.4  101   1.8  0.0  1.8
63.2   99   0.6  0.0  1.6
64.1   97  -0.2  0.0  1.6
64.4  101   2.0  0.0  1.7
65.2   98   0.4  0.0  1.4
65.4   94  -0.8  0.0  1.2
66.1   92  -1.2  0.0  0.6   diminuendo to the end
67.1   86  -2.2  0.0  0.0
67.4   76  -3.0  0.0 -1.0
68.1   70  -3.0 -3.4 -1.4
69.1   74  -3.0 -4.6 -2.4`;
// a breath before these beats, in seconds
const BREATHS = { '5.4': 0.05, '10.4': 0.06, '15.4': 0.04, '23.4': 0.04, '27.1': 0.05, '28.1': 0.07, '35.4': 0.05, '38.1': 0.05, '42.1': 0.14, '46.4': 0.04, '49.3': 0.04, '51.4': 0.04, '60.1': 0.1, '66.1': 0.05, '68.3': 0.22, '69.1': 0.35 };

export const TOUCH = { bpm: 51, tri: 0.55, tune: 1.35, bass: 0.8, tenor: 0.95 }; // hammer speeds of a bare pianissimo, m/s
const REACH = [0, 0, 1.75, 1.2, 1.5]; // how far the marks open out: the accompaniment swells more than the tune, which is already there
const LEAN = [0.075, -0.05, 0.005, -0.03]; // each new bass is waited on, the second beat makes up for it

export function perform() {
  const score = readScore(), r = random(27), marks = MARKS.trim().split('\n').map((line) => {
    const [place, ...x] = line.trim().split(/\s+/), [bar, beat] = place.split('.').map(Number);
    return [(bar - 1) * 4 + beat - 1, ...x.slice(0, 4).map(Number)];
  });
  const dB = (x) => 10 ** (x / 20);
  const at = (beat, column) => {
    let i = 0;
    while (i < marks.length - 2 && beat >= marks[i + 1][0]) i++;
    const [a, b] = [marks[i], marks[i + 1]], x = Math.min(1, Math.max(0, (beat - a[0]) / (b[0] - a[0])));
    return a[column] + (b[column] - a[column]) * (3 * x * x - 2 * x * x * x);
  };
  const strength = (beat, column) => REACH[column] * at(beat, column);

  // time: the beats, each with its lean, its breath and a hand's small drift
  const beats = [0.6];
  let drift = 0;
  for (let i = 0; i < 69 * 4 + 4; i++) {
    drift = 0.8 * drift + 0.008 * gaussian(r);
    const next = `${Math.floor((i + 1) / 4) + 1}.${((i + 1) % 4) + 1}`;
    beats.push(beats[i] + ((60 / TOUCH.bpm) * 100 * (1 + LEAN[i % 4] + drift)) / at(i + 0.5, 1) + (BREATHS[next] ?? 0));
  }
  const when = (bar, beat) => {
    const x = (bar - 1) * 4 + beat, i = Math.min(beats.length - 2, Math.floor(x + 1e-9)), f = x - i;
    return beats[i] + (beats[i + 1] - beats[i]) * (f + 0.018 * Math.sin(Math.PI * f)); // the first note of three lasts a hair longer
  };

  const highest = new Map();
  for (const n of score) if (n.voice === 'bass') highest.set(`${n.bar}:${n.beat}`, Math.max(n.midi, highest.get(`${n.bar}:${n.beat}`) ?? 0));
  const notes = score.map((n) => {
    const beat = (n.bar - 1) * 4 + n.beat, coda = n.bar >= 60 && n.bar <= 65, t = when(n.bar, n.beat), end = when(n.bar, n.beat + n.beats);
    let speed, early = 0, hold = 0.03;
    if (n.voice === 'tri') {
      // even, but alive: the first of three has a little weight, and the hand opens towards the top
      speed = TOUCH.tri * dB(strength(beat, 2) + [0.9, -0.5, -0.2][n.slot] + (n.beat === 0 ? 0.5 : 0) + 0.07 * (n.midi - 62));
    } else if (n.voice === 'tune') {
      const short = n.beats < 0.5, tenor = n.midi < 54;
      speed = (tenor ? TOUCH.tenor : TOUCH.tune) * dB(strength(beat, 3) + (short ? -2.4 : 0) + (n.beats >= 2 ? 0.5 : 0));
      early = 0.014; // a singing finger gets there first
      hold = 0.06;
    } else {
      const top = highest.get(`${n.bar}:${n.beat}`) > n.midi || n.beats === 4 ? 0 : -1.4;
      const tenor = coda && n.midi === 44; // the left thumb has the tune now
      speed = TOUCH.bass * dB(strength(beat, 4) + (tenor ? 1.8 + (n.beats < 0.5 ? -2.2 : 0) : coda ? -1 : top));
      early = tenor ? 0.006 : 0.016;
    }
    return { key: n.midi, voice: n.voice, bar: n.bar, beat: n.beat, at: t - early + 0.0035 * gaussian(r), off: end + hold, speed: speed * dB(0.35 * gaussian(r)) };
  });

  // the pedal: up as a new harmony sounds, down again before the fingers let go. The fingers keep the bass.
  const changes = [], sounding = (bar, beat) => [...new Set(score.filter((n) => n.bar === bar && n.voice !== 'tune' && n.beat < beat + 1 && n.beat + n.beats > beat + 1e-6).map((n) => n.midi % 12))].sort().join();
  let last = '';
  for (let bar = 1; bar <= 69; bar++) {
    for (let beat = 0; beat < 4; beat++) {
      const now = sounding(bar, beat);
      const over = bar >= 29 && bar <= 37 && beat > 0; // the long arpeggios ring in one pedal a bar
      if (now && now !== last && !over) changes.push(when(bar, beat));
      if (now) last = now;
    }
  }
  const close = when(70, 0) + 0.6; // the last chord is let go before it has quite gone
  const pedal = changes.map((t, i) => [i ? t + 0.2 : 0.2, i + 1 < changes.length ? changes[i + 1] + 0.055 : close]);
  for (const n of notes) if (n.bar === 69) n.off = close;
  return { notes, pedal, beats, when, seconds: close };
}
