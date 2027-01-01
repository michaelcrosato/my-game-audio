// Proofreading: single wrong notes, found by the players who double each other.
//
// Instruments share lines: a flute plays with the violins, a bassoon with the cellos, in unison or octaves. Where two of
// them agree for some notes, part for one and agree again, somebody lost an accidental or read a note a line off. Who it
// was the rest of the music says: a player alone with a note that nobody else has, where several have the other one.
//
// `npm run ears -- FILE --score` prints what this finds in a score; `npm run library -- proof ID` in the library's.

const pc = (m) => ((m % 12) + 12) % 12;
const LETTERS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const named = (m) => `${LETTERS[pc(m)]}${Math.floor(m / 12) - 1}`;
// the lanes of one written part: vn1, its second line vn1b, vn1_pizz, hn1_2 (the second player on a staff)
const partOf = (lane) => lane.replace(/_(pizz|sord|2)(?=_|[a-z]?$)/g, '').replace(/(?<=\d|^[a-z]{2,3})[b-e]$/, '');

/**
 * The notes of an arrangement (`arrange(song)`) that differ from what the players who double them have, the surest first:
 * { lane, bar, place, beat, note, by, others: ['vn1 F#5'], sure }. `by` is the way, in semitones, to the others' note. `sure` says that the
 * player is alone: nobody else has its note, and two other parts or more have the one it should be. Otherwise the two lines
 * part, and which of them is right is a question.
 */
export function proofread(arr, { around = 3, steps = 1 } = {}) {
  const lanes = Object.entries(arr.parts).map(([lane, { events }]) => {
    const at = new Map(); // (of a chord its top note: the line)
    for (const e of events) if (typeof e.midi === 'number') {
      const t = onset(arr, e);
      if (!(at.get(t)?.midi > e.midi)) at.set(t, e);
    }
    return { lane, part: partOf(lane), at, on: [...at].sort((a, b) => a[0] - b[0]) };
  }).filter((l) => l.on.length > 2 * around);
  // every part's notes, by their time: who else has a note, or its neighbour
  const sounding = [];
  for (const [lane, { events }] of Object.entries(arr.parts)) for (const e of events) if (typeof e.midi === 'number') {
    const from = onset(arr, e), to = from + Math.max(1, Math.round((e.dur / arr.timeline[e.bar - 1].stepDur / e.spb) * BAR * 0.9));
    sounding.push({ part: partOf(lane), pc: pc(e.midi), from, to });
  }
  sounding.sort((a, b) => a.from - b.from);
  const has = (t, c, but) => {
    const who = new Set();
    for (const s of sounding) {
      if (s.from > t) break;
      if (s.to > t && s.pc === c && s.part !== but) who.add(s.part);
    }
    return who.size;
  };
  const places = new Map(); // `${lane}|${t}`: { lane, e, t, same: [lanes that double it and agree here], other: [...] }
  const seen = (l, t, e) => places.get(`${l.lane}|${t}`) ?? places.set(`${l.lane}|${t}`, { lane: l.lane, part: l.part, e, t, same: 0, other: [] }).get(`${l.lane}|${t}`);
  const pairs = [];
  for (let i = 0; i < lanes.length; i++) for (let j = i + 1; j < lanes.length; j++) {
    const a = lanes[i], b = lanes[j];
    if (a.part === b.part) continue;
    const both = a.on.filter(([t]) => b.at.has(t)).map(([t, x]) => [t, x, b.at.get(t)]), same = both.map(([, x, y]) => pc(x.midi) === pc(y.midi));
    // (how many notes agree up to each, and from each on)
    const run = new Int32Array(both.length + 1), back = new Int32Array(both.length + 2);
    for (let k = 0; k < both.length; k++) run[k + 1] = same[k] ? run[k] + 1 : 0;
    for (let k = both.length - 1; k >= 0; k--) back[k] = same[k] ? back[k + 1] + 1 : 0;
    both.forEach(([t, x, y], k) => {
      if (same[k] || run[k] < around || back[k + 1] < around) return;
      const d = pc(y.midi - x.midi), by = d > 6 ? d - 12 : d, near = both.slice(k - around, k + 1 + around).filter((_, n) => n !== around);
      if (Math.abs(by) > steps || new Set(near.map(([, e]) => pc(e.midi))).size < 3) return; // (two that repeat one note double nothing)
      seen(a, t, x).other.push({ lane: b.lane, part: b.part, midi: y.midi, by });
      seen(b, t, y).other.push({ lane: a.lane, part: a.part, midi: x.midi, by: -by });
    });
    pairs.push({ a, b, both, same, run, back });
  }
  if (!places.size) return [];
  // who doubles it round here and has the same note as it
  for (const { a, b, both, same, run, back } of pairs) both.forEach(([t], k) => {
    if (!same[k] || run[k + 1] + back[k] - 1 < 2 * around) return;
    for (const l of [a, b]) {
      const place = places.get(`${l.lane}|${t}`);
      if (place) place.same++;
    }
  });
  const found = [], lines = Object.fromEntries(lanes.map((l) => [l.lane, l.on]));
  for (const p of places.values()) {
    const by = p.other[0].by, line = lines[p.lane], k = line.findIndex(([t]) => t === p.t);
    if (p.same || p.other.some((o) => o.by !== by)) continue;
    // its own line has the others' note just before or after: a trill, a turn, or the same line a step out of phase
    if ([k - 1, k + 1].some((n) => line[n]?.[1].midi === p.e.midi + by)) continue;
    const mine = has(p.t, pc(p.e.midi), p.part), theirs = has(p.t, pc(p.e.midi + by), p.part);
    if (mine > theirs) continue;
    const { bar, step, spb, beats } = p.e;
    found.push({ lane: p.lane, bar, place: arr.starts.length < 2 ? `bar ${bar}` : `bar ${bar} (${p.e.where})`, beat: 1 + Math.round((step / spb) * beats * 1000) / 1000, note: named(p.e.midi), midi: p.e.midi, by, others: p.other.map((o) => `${o.lane} ${named(o.midi)}`), dur: p.e.dur, mine, theirs, sure: !mine && theirs > 1 });
  }
  // of two that part, the one who is alone; where neither is, both lines are the question, once
  const out = [], asked = new Set();
  for (const f of found.sort((x, y) => y.sure - x.sure || y.theirs - y.mine - (x.theirs - x.mine) || x.bar - y.bar || x.beat - y.beat)) {
    const key = `${f.bar}|${f.beat}`, them = f.others.map((o) => o.split(' ')[0]);
    if (them.some((l) => asked.has(`${key}|${l}`))) continue;
    asked.add(`${key}|${f.lane}`);
    out.push(f);
  }
  return out;
}

const BAR = 960; // a bar in ticks, whatever its meter: lines are compared by where they are written, not by when they are played
const onset = (arr, e) => (e.bar - 1) * BAR + Math.round((e.step / e.spb) * BAR);

/** What a finding says, in one line. */
export function proofText({ lane, place, beat, note, by, others, sure }) {
  const them = `${others.slice(0, 3).join(', ')}${others.length > 3 ? ` and ${others.length - 3} more` : ''}`, doubling = others.length > 1 ? 'who double it before and after' : 'which doubles it before and after';
  return `${lane}: ${place}, beat ${Math.round(beat * 100) / 100}: ${note}${sure ? ', alone against' : ' against'} ${them}, ${doubling}: ${sure ? `${Math.abs(by)} semitone${Math.abs(by) > 1 ? 's' : ''} ${by > 0 ? 'higher' : 'lower'}?` : 'which is right?'}`;
}
