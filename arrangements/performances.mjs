import { arrange } from '../engine/score.mjs';
import { DYN, dynName } from '../engine/dsp.mjs';

// Performance directions for library scores. The importer owns the notes,
// pedal and repeats. These editions change how the musicians play them.
const line = (cells) => '| ' + cells.join(' | ') + ' |';

// The room the piano editions were made in, and preferred in by the people who compared them: a reverberator with early
// reflections, whose walls answer sooner than the orchestra's hall does.
const ROOM = { type: 'reverb', rt60: 2.3, size: 1.4, predelay: 0.024, er: 0.45, hf: 0.5, lowCut: 110, highCut: 9000 };

export function concertPiano(song) {
  let found = false;
  for (const instrument of Object.values(song.instruments)) {
    if (instrument.type !== 'piano') continue;
    instrument.tone = 'concert';
    found = true;
  }
  if (!found) throw new Error('This score has no acoustic piano part');
  return song;
}

// Moonlight Sonata, I, Op. 27 No. 2. The CC0 MIDI import has a flat 45 BPM.
// This performance lingers at phrase ends. Each row follows a four-bar
// section, then the closing chord. Preserve the quieter written return.
const phrases = [
  [43.6, 44.9, 46, 42.7], [44, 45.2, 45.7, 43.2], [44.7, 44.8, 45.4, 42.7],
  [44, 45.2, 46, 43], [44, 45, 45.5, 44], [44.5, 45, 46, 43.3],
  [45.2, 46, 45.4, 43.6], [44, 45, 46.2, 45], [45.1, 46, 46.8, 45.8],
  [44.5, 45.5, 44.2, 41.8], [43.6, 44, 45.2, 43.2], [44.7, 45.3, 45.6, 43.1],
  [44.5, 45.8, 46.6, 45.4], [44.6, 45.2, 45.7, 43.2], [44.4, 45.3, 44.7, 43],
  [44.4, 45.1, 44.7, 43.7], [43.5, 43, 41.5, 38], [36],
];

export function moonlight(song) {
  concertPiano(song);
  song.title = 'Moonlight Sonata, I · Concert piano';
  // When the melody enters in bar 5 the triplets move to a second
  // lane. Keep them behind the melody without burying the left hand.
  song.parts.pno1b.gain -= 2.7;
  song.parts.pno2.gain -= 1.2;
  for (const [id, part] of Object.entries(song.parts)) {
    part.velVar = 0.075;
    part.sends.hall = id === 'pno2' ? -12 : -8;
  }
  song.buses.hall = { ...ROOM, lowCut: 170 };
  song.master.eq.push(['peak', 366, 0.72, -2.7]);
  for (const [i, name] of song.form.entries()) song.sections[name].tempo = line(phrases[i]);
  return song;
}

// Vivaldi's Summer, III, RV 315. This edition keeps the written tempo
// and separates quick changes of bow without shortening the held notes.
export function summer(song) {
  song.title = 'Summer, III · Short bows';
  for (const spec of Object.values(song.instruments)) {
    if (spec.kind === 'bow') Object.assign(spec, { shortBows: true, timing: 0.012 });
  }
  for (const p of Object.values(song.parts)) {
    p.velVar = 0.084;
    p.humanize = 0.0034;
  }
  return song;
}

// ---- A pianist ----------------------------------------------------------------------------------------------------
// The two editions above change a finished import. These need one that kept the written voices apart
// (importMusicXML with `voices: true`), because a pianist's first job is to play one of them louder than the rest.
const MARKS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];
// What each voice makes of a printed mark: a singing tune is struck about two marks harder than its accompaniment,
// and when it gets loud the accompaniment gives way instead.
const TOUCH = {
  tune: { ppp: 'p', pp: 'mp', p: 'mf', mp: 'mf', mf: 'f', f: 'ff', ff: 'fff', fff: 'fff' },
  bass: { ppp: 'pp', pp: 'p', p: 'mp', mp: 'mp', mf: 'mf', f: 'f', ff: 'ff', fff: 'fff' },
  inner: { ppp: 'ppp', pp: 'pp', p: 'p', mp: 'p', mf: 'mp', f: 'mf', ff: 'f', fff: 'ff' },
};
// A level between two marks (where a hairpin goes on from one section into the next) is as far between what they become
const between = (touch, x) => {
  const k = Math.max(0, Math.min(MARKS.length - 2, MARKS.findLastIndex((m) => DYN[m] <= x))), [a, b] = [MARKS[k], MARKS[k + 1]], [from, to] = [DYN[touch[a]], DYN[touch[b]]];
  return dynName(from + ((to - from) * (x - DYN[a])) / (DYN[b] - DYN[a]));
};
const LEAD = { tune: -0.014, bass: -0.012, inner: 0 }; // seconds: the tune and the bass are there first
const LEAN = [1.13, 1, 1.05, 1.02]; // each new bar is waited on, and the second beat makes up for it

/** The role of each piano lane: the tune sings highest, the bass lies lowest, the rest accompany. */
export function roles(song) {
  const lanes = Object.entries(arrange(song).parts)
    .filter(([p, { events }]) => events.length && song.instruments[song.parts[p].inst]?.type === 'piano')
    .map(([p, { events }]) => {
      const time = events.reduce((a, e) => a + e.dur, 0);
      return { p, time, pitch: events.reduce((a, e) => a + e.midi * e.dur, 0) / time };
    });
  const main = lanes.filter((l) => l.time > 0.1 * Math.max(...lanes.map((x) => x.time))).sort((a, b) => b.pitch - a.pitch);
  return Object.fromEntries(lanes.map((l) => [l.p, l === main[0] ? 'tune' : l === main.at(-1) ? 'bass' : 'inner']));
}

/**
 * Seat a pianist at a score imported with `voices: true`: the grand, in the middle of the stage, the tune over its
 * accompaniment and a little ahead of it, and bars that breathe. `lean` scales the breathing (0: strict time); a slow
 * piece breathes most, a dance hardly at all.
 */
export function pianist(song, { lean = Math.max(0.1, Math.min(1, (110 - song.bpm) / 60)), role = roles(song) } = {}) {
  if (Object.values(song.instruments).some((spec) => spec.type !== 'piano')) throw new Error('The pianist plays scores for piano alone');
  for (const spec of Object.values(song.instruments)) spec.tone = 'grand';
  for (const [p, r] of Object.entries(role)) {
    const part = song.parts[p];
    Object.assign(part, { pan: 0, shift: LEAD[r], humanize: 0.004, velVar: 0.06 });
    for (const sec of Object.values(song.sections)) {
      if (sec.dyn?.[p]) sec.dyn[p] = sec.dyn[p].replace(/\b(ppp|pp|p|mp|mf|fff|ff|f)\b|(?<!:)\b[01]\.\d+/g, (m) => TOUCH[r][m] ?? between(TOUCH[r], +m));
    }
  }
  // one instrument, not a seat in an orchestra: no stage, a hall whose near walls answer (what the recordings compared
  // with have most of), and a master that leaves the quiet alone
  delete song.stage;
  if (song.buses?.hall) {
    song.buses.hall = { ...ROOM, er: 0.9 };
    for (const p of Object.keys(role)) song.parts[p].sends = { ...song.parts[p].sends, hall: -3 };
  }
  song.master = { lufs: -18, eq: [['hp', 25, 0.7]] };
  if (lean) for (const sec of Object.values(song.sections)) breathe(sec, sec.bars, () => LEAN.slice(0, sec.meter?.[0] ?? 4).map((f) => 1 + (f - 1) * lean));
  return song;
}

// Stretch the beats of each bar by a `hold` line: `factors(bar)` gives one factor per beat, 1 or more. The bar's own
// tempo goes up by as much, so that it lasts as long as written, and a hold the score already has (a fermata) is
// lengthened to match.
function breathe(sec, bars, factors) {
  const beats = sec.meter?.[0] ?? 4, grid = sec.grid ?? 16, per = grid / beats;
  if (![2, 3, 4].includes(beats) || !Number.isInteger(per)) return;
  const cells = (text) => text.split('|').slice(1, -1).map((c) => c.trim());
  const old = sec.hold ? cells(sec.hold) : Array(bars).fill('-'), tempo = sec.tempo ? cells(sec.tempo) : null;
  const rows = Array.from({ length: bars }, (_, b) => factors(b)), quicker = rows.map((row) => row.reduce((a, f) => a + f, 0) / beats);
  sec.hold = line(rows.map((row, b) => [
    ...row.map((f, i) => (f > 1.0005 ? `${i * per}:${per}*${f.toFixed(3)}` : '')),
    old[b] === '-' ? '' : old[b].replace(/\*([\d.]+)/g, (_, f) => `*${(1 + (f - 1) * quicker[b]).toFixed(3)}`),
  ].filter(Boolean).join(' ') || '-'));
  if (tempo) sec.tempo = line(tempo.map((t, b) => (t === '-' ? t : (Number(t) * quicker[b]).toFixed(2))));
}

// Moonlight Sonata, I, as I would mark a student's copy. One row a bar: tempo; what the triplets, the tune and the bass
// do (engine marks; a row's marks share the bar evenly, '-' goes on as before). The hairpins are Beethoven's.
const COPY = `
 49.5 ppp<        -             pp           The triplets come from nowhere.
 50   pp          -             pp
 51   pp pp<      -             pp p
 49   p> pp       -             p> pp
 49.5 pp          mp            p            Room for the tune.
 50   pp          mp            p
 51.5 pp<         mp<           p<
 50.5 p>          mf            mp>          Up to the B: the first arrival.
 49.5 pp          mp> p         p
 49.5 ppp         p             pp           G natural. The light goes.
 50.5 ppp<        p<            pp<
 51   pp          mp            p
 51.5 pp< p>      mp            p
 50   pp          mp            p> pp
 50   pp          p mp          p
 51   pp< p>      mp< mf>       p< mp>       To the C, and away.
 50.5 pp          mp            p
 51.5 pp< p>      mf< mf>       p< mp>       The same again, a little more.
 52   pp          mp<           p
 52.5 pp<         mf>           p
 52   pp          mp> p         p
 49.5 ppp         p             pp           Down into F sharp minor.
 50.5 ppp pp<     p mp          p
 51.5 pp          mp<           p<
 52   p<          mf<           mp<          Crescendo.
 52   p<          mf<           mp<
 50.5 mp>         f mf>         mf>          E: the top of the line.
 49.5 p>          mp mf mp      mp> p        Piano, over the long G sharp.
 50   pp< p>      p< mp>        p
 50   pp< p>      mp< mf>       p
 49.5 pp< pp>     p< mp>        p
 49.5 pp<         -             p<           The arpeggios climb.
 51.5 p<          -             p<
 53.5 p<          -             mp<
 54   mp< mf      -             mf           The highest note of the piece.
 53   mp> p>      -             mp>
 50.5 p>          p             p
 49.5 pp          p< mp>        p            The tune goes under, into the tenor.
 49.5 pp          p>            p
 49   pp>         p             p>
 47   ppp         p             pp
 49   pp          mp            p            As at first.
 49.5 pp          mp            p
 51.5 pp<         mp<           p<
 51.5 p>          mf            mp>
 50.5 pp          mp            p
 51   pp<         mp            p
 52   p<          mf<           mp<
 51.5 mp          f             mf           D sharp, E.
 50   p> pp       mf> mp        mp> p        D natural, darker.
 50   pp          mp            p
 51   pp< p>      mp< mf>       p< mp>
 50.5 pp          mp            p
 51   pp< p>      mf< mf>       p< mp>
 50.5 pp          mp            p
 51   pp<         mp            p
 50.5 p           mp            p
 50   p<          mf<           mp<
 48   p> ppp      mp> p         mp> pp       Piano.
 48.5 ppp         p             p            Pianissimo: the tune's rhythm passes to the left thumb.
 49   ppp<        -             p
 50   pp< p       -             p<
 50.5 p> pp       -             p>
 50   pp< p       -             p<
 49.5 p> ppp      -             p>
 47   pp>         -             pp           Diminuendo to the end.
 42   ppp         -             pp
 36   ppp         p             pp
 64   ppp         pp            ppp          (The fermata doubles this bar: the chord lasts seven seconds.)`;

/** The first movement with a pianist at it. `song` is the MusicXML edition imported with `voices: true`. */
export function moonlightGrand(song) {
  song.title = 'Moonlight Sonata, I · Grand';
  song.tail = 2;
  const rows = COPY.trim().split('\n').map((row) => row.trim().split(/\s{2,}|(?<=^\d+(?:\.\d+)?) +/));
  const copy = { pno_v1: 1, pno_v2: 2, pno_v5: 3, pno_v6: 2 };
  // One transcription error: the second note of bar 48's last triplet is E, not F sharp (C sharp minor, as Mutopia's
  // edition and Schnabel's 1935 recording have it).
  const wrong = 'C#4:4 F#4:4 G#4:4 |', at = song.sections.m45.parts.pno_v1;
  if (!at.endsWith(wrong)) throw new Error('bar 48 is not as expected: check the source');
  song.sections.m45.parts.pno_v1 = at.slice(0, -wrong.length) + 'C#4:4 E4:4 G#4:4 |';
  let bar = 0;
  for (const name of song.form) {
    const sec = song.sections[name], mine = rows.slice(bar, bar + sec.bars);
    sec.tempo = line(mine.map((r) => r[0]));
    for (const p of Object.keys(sec.parts)) {
      // a line starts with the level in force, so a section's first bar cannot say "as before"
      let last = 'p';
      for (let b = 0; b <= bar; b++) if (rows[b][copy[p]] !== '-') last = rows[b][copy[p]];
      sec.dyn[p] = line(mine.map((r, i) => (r[copy[p]] === '-' ? (i ? '-' : last.match(/[pmf]+/g).at(-1)) : r[copy[p]])));
    }
    bar += sec.bars;
  }
  pianistAt(song);
  return song;
}
function pianistAt(song) {
  const role = { pno_v1: 'inner', pno_v2: 'tune', pno_v5: 'bass', pno_v6: 'inner' }, dyn = Object.values(song.sections).map((s) => ({ ...s.dyn }));
  pianist(song, { role, lean: 1 });
  Object.values(song.sections).forEach((s, i) => Object.assign(s.dyn, dyn[i])); // the copy already says what each hand does
  // a pianissimo that still carries: more key, not more hammer
  for (const [p, more] of Object.entries({ pno_v1: 3.2, pno_v2: 1.5, pno_v5: 1.5, pno_v6: 5 })) song.parts[p].gain += more;
  song.parts.pno_v6.shift = LEAD.bass; // the left thumb has the tune's rhythm in the coda
}
