// A race loop from the opening of Beethoven's Moonlight Sonata, III (1801).
// The library ID beethoven-moonlight-iii pins the CC0 PDMX transcription and its
// SHA-256. Materialize the notes from that score, so a game ships just the cue.
import { midiToName, noteToMidi } from '../engine/score.mjs';

const bars = (line) => line.split('|').map((bar) => bar.trim()).filter(Boolean);
const line = (bars) => '| ' + bars.join(' | ') + ' |';
const rest = '.:16';
const transpose = (bar, steps) => bar.replace(/[A-G][b#]{0,2}\d/g, (note) => midiToName(noteToMidi(note) + steps));
// A character is a sixteenth. The dash and x are softer hits on hats and snare.
const groove = (bar) => [...bar].map((x) => x === '-' ? 'h?' : x === 'x' ? 's?' : x).join(' ');

// A two-bar answer to each rising run. The bass walks down to the dominant
// and stays there through the last fill, which resolves on the loop downbeat.
const bass = ['E2', 'E2', 'Eb2', 'Eb2', 'D2', 'D2', 'C2', 'C2', 'B1', 'B1', 'B1', 'B1', 'B1', 'B1', 'B1', 'B1'];
const accents = { 1: '[E4 G4 B4]', 3: '[Eb4 F#4 B4]', 5: '[E4 G#4 B4]', 6: '[E4 A4 C5]', 7: '[E4 G4 Bb4]' };
const air = [
  '| B4:12_ G4:4_ | E4:16_ | F#4:12 D#4:4_ | B3:16_ |',
  '| B4:12 G#4:4_ | E4:16_ | A4:6_ B4:2 C5:8 | B4:12_ A#4:4_ |',
  '| B4:16 | F#4:8 B4:8_ | D#5:16 | E5:8 D#5:8_ |',
  '| F#5:8 E5:4 D#5:4_ | C5:8 B4:8_ | [B4 F#5]:16 | [B4 D#5]:6! .:10 |',
];
const kick = ['k.....k...k.....', 'k......k..k..k..', 'k..k......k.....', 'k.....k...k...k.'];
const snare = ['....s.......s...', '....s....x..s...', '....s.......s..x', '....s..x....s..s'];
const hats = ['c.-.h.-.h.-.o.-.', 'h.-.h.-.h.-.o.-.', 'h.-.o.-.h.-.o.-.', 'h.-.h.--h.-.o.--'];
const fills = {
  7: { kick: kick[0], snare: '....s..x..s.ssxs' },
  14: { kick: 'k...k...k...k...', hats: 'h.h.h.h.h.h.h.h.', snare: '....s...x.x.s.s.' },
  15: { kick: 'k.....k.........', hats: 'c...............', snare: '....s...xsss....' },
};

export function nightRun(score) {
  const { m1, m5, m9, m13 } = score.sections;
  // Transpose the opening to E minor, bring the upper figure down an
  // octave for bars 9–15 and leave the last bar to the drums and cadence.
  const high = bars(m9.parts.pnoc), answer = bars(m9.parts.pnob);
  const runs = [
    ...bars(m1.parts.pnob), ...bars(m5.parts.pnob),
    ...high, ...high.slice(0, 2), bars(m13.parts.pnob)[0], rest,
  ];
  const form = ['Launch', 'Climb', 'Redline', 'Turn'], sections = {};
  for (const [section, name] of form.entries()) {
    const start = section * 4;
    const phrase = (fn) => line([0, 1, 2, 3].map((bar) => fn(start + bar, bar)));
    const rhythm = phrase((i) => transpose(runs[i], i < 8 ? 3 : -9));
    const parts = {
      rhythm,
      bottom: phrase((i) => {
        if (i === 15) return 'B1:6! .:10';
        const pattern = i % 2 ? 'X:3 . X:2 . X:3 X:2 . X:2 .' : 'X:3 . X:2 X:3 . X:2 . X:2 .';
        return pattern.replaceAll('X', bass[i]);
      }),
      kick: phrase((i, j) => groove(fills[i]?.kick ?? kick[i < 8 ? j : (j + 2) % 4])),
      hats: phrase((i, j) => groove(fills[i]?.hats ?? hats[[0, 6, 8].includes(i) ? 0 : j || 1])),
      snare: phrase((i, j) => groove(fills[i]?.snare ?? snare[j])),
      air: air[section], guitar: rhythm,
    };
    if (section < 2) parts.sting = phrase((i) => accents[i] ? `.:12 ${accents[i]}:2! ${accents[i]}:2^` : rest);
    if (section === 3) parts.sting = '| .:16 | .:16 | .:16 | [B3 Eb4 B4]:5! .:11 |';
    if (section >= 2) parts.line = phrase((i, j) => i < 14 ? transpose(answer[j], 3) : rest);
    sections[name] = { bars: 4, parts, dyn: { air: '| mp< | mf | mf< | f |' } };
  }
  return {
    title: 'Night Run', style: 'Breakbeat', key: 'E minor', bpm: 166, grid: 16, meter: [4, 4], seed: 43, tail: 2,
    form, sections, layers: { push: ['guitar', 'air'] },
    instruments: {
      rhythm: {
        type: 'va', osc: 'saw', unison: 3, detune: 7, spread: 0.38,
        filter: { type: 'lp24', cutoff: 585, res: 0.22, env: 2.3, key: 0.45, a: 0.002, d: 0.119, s: 0.15 },
        amp: { a: 0.003, d: 0.15, s: 0.55, r: 0.085 },
      },
      sting: {
        type: 'va', osc: 'saw', unison: 5, detune: 15, spread: 0.69,
        filter: { type: 'lp24', cutoff: 2500, res: 0.18, env: 1.2, key: 0.22, a: 0.004, d: 0.23, s: 0.19 },
        amp: { a: 0.008, d: 0.24, s: 0.48, r: 0.32 },
      },
      lead: {
        type: 'va', osc: 'saw', unison: 3, detune: 9, spread: 0.48,
        filter: { type: 'lp24', cutoff: 710, res: 0.21, env: 1.55, key: 0.4, a: 0.008, d: 0.23, s: 0.27 },
        amp: { a: 0.009, d: 0.2, s: 0.64, r: 0.17 },
      },
      bottom: {
        type: 'va', osc: 'saw', unison: 3, detune: 8, sub: 0.18,
        filter: { type: 'lp24', cutoff: 415, res: 0.24, env: 1.64, key: 0.34, a: 0.005, d: 0.22, s: 0.45 },
        amp: { a: 0.004, d: 0.33, s: 0.9, r: 0.07 },
      },
      kit: {
        type: 'drums',
        kit: {
          k: { type: 'kick', f0: 61, f1: 198, pd: 0.017, d: 0.186, click: 0.72, drive: 2.8, gain: 1.1, thump: 0.39 },
          s: {
            type: 'snare', tone: [181, 324], td: 0.09, nd: 0.139, nf: [900, 7650], snap: 0.6, gate: [0.55, 0.2, 0.03], len: 0.42,
            gain: 0.95, bodyMix: 0.95, noiseMix: 0.7,
          },
          h: { type: 'metal', d: 0.069, bp: 9400, hp: 5400, metal: 0.33, gain: 0.32, pan: 0.25 },
          o: { type: 'metal', d: 0.246, bp: 9500, hp: 5600, metal: 0.47, gain: 0.26, pan: 0.25 },
          c: { type: 'metal', d: 2.4, bp: 6500, hp: 3500, q: 0.6, metal: 0.45, scale: 1.4, gain: 0.42, pan: -0.2 },
        },
      },
      strings: {
        type: 'tone', spectrum: 'violin', kind: 'bow', players: 4, spread: 0.34, attack: 0.067, detune: 4.4, vib: [5.5, 0.09, 0.27],
        release: 0.23, timing: 0.011, reach: 24, rangeName: 'violins',
      },
      guitar: { type: 'pluck', bright: 0.7, pick: 0.13, decay: 6, damp: 0.18, muteT: 0.08, vib: [5.6, 0.28, 0.22], rangeName: 'guitar' },
    },
    parts: {
      rhythm: {
        inst: 'rhythm', gain: -6.25, fx: [['eq', [['hp', 154, 0.7]]], ['duck', { source: 'kick', token: 'k', depth: 0.27, release: 0.1 }]],
        sends: { room: -16, echo: -16 }, pan: -0.18,
      },
      sting: { inst: 'sting', gain: -10.3, fx: [['eq', [['hp', 175, 0.7], ['peak', 2300, 0.68, -2]]]], sends: { room: -9, echo: -12 } },
      line: { inst: 'lead', gain: -10.7, sends: { room: -13, echo: -17 } },
      bottom: {
        inst: 'bottom', gain: 0.15, mono: true,
        fx: [
          ['drive', { gain: 7.5, pre: [['hp', 39, 0.68]], level: -9 }],
          ['eq', [['lp', 2200, 0.72], ['peak', 121, 0.87, -3.1], ['peak', 480, 0.66, 1.3]]],
          ['duck', { source: 'kick', token: 'k', depth: 0.66, release: 0.122 }],
        ],
      },
      kick: { inst: 'kit', mono: true, gain: -3.8 },
      snare: { inst: 'kit', gain: -5.5, sends: { room: -12 }, fx: [['eq', [['peak', 4000, 1, -3], ['ls', 335, 0.72, 3]]]] },
      hats: { inst: 'kit', gain: -2.1, sends: { room: -19 }, humanize: 0.0019 },
      air: {
        inst: 'strings', gain: -15.7, pan: 0.18, sends: { room: -7 },
        fx: [['eq', [['hp', 150, 0.75], ['peak', 410, 0.9, -4], ['lp', 4200, 0.67]]]],
      },
      guitar: {
        inst: 'guitar', mono: true, gain: -6, pan: 0.19, sends: { echo: -18, room: -13 },
        fx: [['drive', { gain: 36, bias: 0.12, pre: [['hp', 200, 0.7], ['peak', 900, 0.8, 5], ['lp', 7000, 0.7]], level: -20 }], ['cab', 'lead']],
      },
    },
    buses: {
      room: { type: 'reverb', rt60: 1.18, size: 0.78, predelay: 0.015, hf: 0.5, er: 0.48, lowCut: 250, highCut: 8200 },
      echo: { type: 'delay', time: '3/16', feedback: 0.23, lowCut: 520, highCut: 5100 },
    },
    master: {
      eq: [['hp', 31, 0.71], ['peak', 320, 0.87, -1.7], ['hs', 7500, 0.8, 1.1], ['ls', 128, 0.75, -2.1]],
      comp: { threshold: -16, ratio: 2.8, attack: 0.018, release: 0.12 },
      lufs: -16,
      ceiling: -2.1,
    },
  };
}
