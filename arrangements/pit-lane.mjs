// Garage loop after the first 18 bars of Bach's Prelude in C, BWV 846.
// Source: the OpenGoldberg CC0 transcription in bach-prelude-and-fugue-c.
// Bar 18 leaves a G7 chord that resolves back into bar 1 on the repeat.
import { noteToMidi, midiToName } from '../engine/score.mjs';

const bars = (line) => line.split('|').map((bar) => bar.trim()).filter(Boolean);
const pitches = (bar) => bar.match(/[A-G][b#]?\d/g);
const staff = (bars) => '| ' + bars.join(' | ') + ' |';

// The sustained inner voice and the first two rising notes make the chords.
// Give the upper part more space on the way in and out of the loop.
function voicing([lo], [middle], [a, b, c], i) {
  const chord = `[${middle} ${a} ${b}]`;
  const pitch = noteToMidi(lo) % 12;
  const root = midiToName(pitch + (pitch >= 8 ? 24 : 36));
  const octave = midiToName(noteToMidi(root) + 12);
  const answer = midiToName(noteToMidi(a) % 12 + 36);
  const j = i % 4;
  return {
    chords: [
      `${chord}:6 .:4 ${chord}:3? .:3`, `${chord}:5 . ${chord}:3? .:7`,
      `${chord}:7 .:4 ${chord}:2 .:3`, `${chord}:9 .:7`,
    ][j],
    high: i >= 4 && i < 12 ? `.:2 ${a} ${b} ${c} ${a} ${b} ${c} .:8` : [
      `.:2 ${a}:2 ${b}:2 ${c}:4 .:2 ${b}:2 ${a}:2`, `.:2 ${a}:2 ${b}:2 ${c}:4 .:6`,
      `.:2 ${a}:2 ${b}:2 ${c}:4 . ${a} ${b}:2 ${c}:2`, `.:2 ${a}:2 ${b}:2 ${c}:8 .:2`,
    ][j],
    floor: [
      `${root}:6 .:2 ${root}:3 .:5`, `${root}:6 ${octave}:2 .:2 ${root}:3 .:3`,
      `${root}:7 . ${root}:2 .:2 ${answer}:2 .:2`, `${root}:6 .:2 ${root}:4 .:4`,
    ][j],
    room: `${chord}:14 .:2`,
    beat: [
      'k:3 . r:2 .:4 k:2 r:2 .:2', 'k:2 .:2 r:2 k:2 .:4 r:2 .:2',
      'k:2 .:2 r:2 .:2 k:2 . k? r:2 .:2', 'k:2 .:2 r:2 .:2 k:2 .:2 r:2 .:2',
    ][j],
    brush: [
      'h?:2 h:2 h?:2 h:2 h?:2 h:2 h?:2 h:2', 'h?:2 h:2 h?:2 h h? h?:2 h:2 h?:2 h:2',
      'h?:2 h:2 h?:2 h:2 h?:2 h:2 h h? h:2', 'h?:2 h:2 h?:2 h:2 h?:2 h:2 h?:2 .:2',
    ][j],
  };
}

export function pitLane(score) {
  const voices = ['pno', 'pnob', 'pnoc'].map((p) =>
    score.form.slice(0, 5).flatMap((k) => bars(score.sections[k].parts[p]).map(pitches)));
  const form = ['Keys', 'Workshop', 'Turntable', 'Vista', 'Return'], sections = {};
  for (const [section, name] of form.entries()) {
    const parts = {}, start = section * 4;
    for (let i = start; i < Math.min(start + 4, 18); i++) {
      const bar = voicing(voices[0][i], voices[1][i], voices[2][i], i);
      for (const [key, value] of Object.entries(bar)) (parts[key] ??= []).push(value);
    }
    sections[name] = { bars: parts.chords.length, parts: Object.fromEntries(Object.entries(parts).map(([p, v]) => [p, staff(v)])) };
  }
  return {
    title: 'Pit Lane', style: 'Lounge', key: 'C major', bpm: 83, meter: [4, 4], grid: 16, seed: 214, tail: 2.4,
    form, sections, layers: { groove: ['beat', 'brush'] },
    instruments: {
      // No pedal or undamped treble here. Four seconds covers the longest
      // written note and its damper without reserving a 25-second loop tail.
      piano: { type: 'piano', tone: 'concert', decay: 0.92, bright: 0.94, after: 0.11, damp: 0.26, maxLen: 4 },
      bass: {
        type: 'va', osc: 'tri', filter: { type: 'lp24', cutoff: 192, res: 0.09, env: 1.12, key: 0.16, a: 0.014, d: 0.234, s: 0.33 },
        amp: { a: 0.026, d: 0.59, s: 0.52, r: 0.17 },
      },
      pad: {
        type: 'va', osc: 'tri', unison: 3, spread: 0.77, detune: 6, amp: { a: 0.24, d: 1.3, s: 0.52, r: 0.54 },
        filter: { type: 'lp12', cutoff: 1250, res: 0.14, key: 0.44, env: 0.43 },
      },
      kit: {
        type: 'drums',
        kit: {
          k: { type: 'kick', f0: 59, f1: 102, pd: 0.029, d: 0.216, click: 0.045, drive: 1.13, gain: 0.68 },
          r: { type: 'snare', tone: [412, 780], td: 0.073, nd: 0.061, nf: [940, 5100], snap: 0.33, bodyMix: 0.85, noiseMix: 0.3, gain: 0.41 },
          h: { type: 'metal', d: 0.068, bp: 7520, hp: 5150, metal: 0.32, gain: 0.26, pan: 0.15 },
        },
      },
    },
    parts: {
      chords: {
        inst: 'piano', pan: -0.13, gain: -0.2, velVar: 0.075, humanize: 0.005, sends: { room: -12 },
        fx: [['eq', [['hp', 110, 0.7], ['peak', 400, 0.9, -2.2], ['lp', 5400, 0.7]]]],
      },
      high: { inst: 'piano', pan: 0.23, gain: 2.1, velVar: 0.095, humanize: 0.007, sends: { room: -9, echo: -16 }, fx: [['eq', [['lp', 4400, 0.7]]]] },
      floor: { inst: 'bass', mono: true, gain: -11.6, velVar: 0.068, humanize: 0.002, fx: [['eq', [['hp', 38, 0.77], ['lp', 521, 0.8]]]] },
      room: { inst: 'pad', pan: 0, gain: -16.2, sends: { room: -7 } },
      beat: { inst: 'kit', mono: true, gain: -7, humanize: 0.002, velVar: 0.08 },
      brush: { inst: 'kit', gain: -6, humanize: 0.006, velVar: 0.16, sends: { room: -17 } },
    },
    buses: {
      room: { type: 'reverb', rt60: 1.74, hf: 0.44, size: 0.8, lowCut: 205, highCut: 6600, predelay: 0.015, er: 0.29 },
      echo: { type: 'delay', time: '3/16', feedback: 0.23, lowCut: 430, highCut: 3690 },
    },
    master: {
      eq: [['hp', 31, 0.74], ['peak', 380, 0.72, -3.5]],
      comp: { threshold: -16, ratio: 1.6, attack: 0.023, release: 0.25 },
      lufs: -16,
      ceiling: -2.2,
    },
  };
}
