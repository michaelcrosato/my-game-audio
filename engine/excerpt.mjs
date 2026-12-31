// excerpt.mjs: some bars of a song, as a song of their own, and a loop made of them. The notes stay the composer's.
//
//   excerpt(song, { from: 9, to: 24 })                       // bars 9 to 24 as played (repeats written out), 1-based
//   loopOf(song, { bars: [9, 24], intro: [5, 8] })           // a cue: bars 5 to 8 once, then 9 to 24 for ever
//   findLoops(song)                                          // engine/loopfind.mjs: which bars would make one
//
// An excerpt knows what the bars before it had set: the tempo, each part's dynamic (in the middle of a hairpin too), a
// pedal already down and a note already held, which is struck again where the excerpt starts.
import { arrange, freeze, midiToName } from './score.mjs';
import { DYN } from './dsp.mjs';
import { PRESETS } from './orchestra.mjs';

const line = (cells) => `| ${cells.join(' | ')} |`;
const cellsOf = (text) => text.split('\n').map((l) => l.replace(/(^|\s)#.*$/, '')).join(' ')
  .split('|').map((c) => c.trim()).filter((c, i, a) => c.length || (i > 0 && i < a.length - 1));
const markAt = (level) => Object.entries(DYN).reduce((a, b) => (Math.abs(b[1] - level) < Math.abs(a[1] - level) ? b : a))[0];
const round = (x, n = 1000) => Math.round(x * n) / n;

/** The bars of an arrangement as played: [{ section, bar (in it), start (its entry in arr.starts) }]. */
export function playedBars(arr) {
  const out = [];
  arr.starts.forEach((start, i) => {
    const end = arr.starts[i + 1]?.bar0 ?? arr.timeline.length;
    for (let b = start.bar0; b < end; b++) out.push({ section: start.name, bar: b - start.bar0, start });
  });
  return out;
}
/** A bar's tempo in beats a minute, a hold left out. */
const bpmOf = (bar, beats) => round((60 * beats) / (bar.stepDur * bar.spb));

/**
 * Bars `from` to `to` of a song (1-based, as played, both included) as a song. `steady: true` plays them at one tempo
 * with no holds (the median of their bars' tempos), or at the tempo given. Parts that rest throughout are left out.
 */
export function excerpt(song, { from = 1, to, steady = false, prefix = '', loop = false } = {}, arr = arrange(song)) {
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  const bars = playedBars(arr);
  to ??= bars.length;
  if (![from, to].every(Number.isInteger) || from < 1 || to < from || to > bars.length) throw new Error(`excerpt: bars ${from} to ${to} of ${bars.length}`);
  const a = from - 1, first = arr.timeline[a], t0 = first.t0;
  const tempos = bars.slice(a, to).map((b, i) => bpmOf(arr.timeline[a + i], b.start.beats));
  const one = steady === true ? [...tempos].sort((x, y) => x - y)[tempos.length >> 1] : steady || null;

  const sections = {}, form = [];
  for (let i = a; i < to;) {
    const { section: name, bar: lo, start } = bars[i];
    let n = 0;
    while (i + n < to && bars[i + n].start === start) n++;
    const src = song.sections[name], entry = i === a;
    // the same bars of the same section come back: one section, played again. The first carries what came before it
    const key = `${prefix}${name}${lo || n < src.bars ? `_${lo + 1}_${lo + n}` : ''}${entry && a ? '_in' : ''}`;
    form.push(key);
    if (!sections[key]) {
      const take = (text) => {
        const c = cellsOf(text);
        return c.length ? Array.from({ length: n }, (_, k) => c[(lo + k) % c.length]) : null;
      };
      const sec = { bars: n, parts: {} };
      for (const k of ['grid', 'meter']) if (src[k] != null) sec[k] = src[k];
      if (one) sec.bpm = one;
      else {
        const mine = tempos.slice(i - a, i - a + n);
        if (new Set(mine).size === 1) sec.bpm = mine[0];
        else sec.tempo = line(mine);
        if (src.hold) {
          const h = take(src.hold);
          if (h.some((c) => c !== '-' && c !== '')) sec.hold = line(h.map((c) => c || '-'));
        }
      }
      if (src.chords) {
        const c = take(src.chords);
        if (c) sec.chords = line(c);
      }
      for (const p of Object.keys(src.parts ?? {})) {
        const text = arr.lines[`${name}.${p}`];
        const c = text != null && take(text);
        if (!c) continue;
        if (entry) c[0] = struckAgain(c[0], arr.parts[p].events, t0, song.instruments[song.parts[p]?.inst], loop ? first.spb / 2 : 0);
        sec.parts[p] = line(c);
      }
      if (src.pedal) {
        const c = take(src.pedal);
        if (c) {
          const down = entry && [...arr.pedal].reverse().find((e) => e.t < t0 - 1e-6)?.type === 'P';
          if (down) c[0] = pedalDown(c[0]);
          sec.pedal = line(c);
        }
      }
      const dyn = {};
      for (const [p, text] of Object.entries(src.dyn ?? {})) {
        for (const q of p === '*' ? Object.keys(sec.parts) : [p]) if (sec.parts[q]) dyn[q] = take(text) ?? Array(n).fill('-');
      }
      if (entry) {
        // what each part had been told before these bars
        for (const p of Object.keys(sec.parts)) {
          const said = arr.parts[p].dyn.some((d) => d[0] < t0 + 1e-6);
          if (!dyn[p] && !said) continue;
          dyn[p] ??= Array(n).fill('-');
          dyn[p][0] = levelled(dyn[p][0], arr.parts[p].levelRaw ?? arr.parts[p].levelAt, t0, first);
        }
      }
      if (Object.keys(dyn).length) sec.dyn = Object.fromEntries(Object.entries(dyn).map(([p, c]) => [p, line(c.map((x) => x || '-'))]));
      sections[key] = sec;
    }
    i += n;
  }

  const out = freeze({ ...song, sections, form });
  for (const k of ['loops', 'loop', 'intro', 'layers', 'stingers']) delete out[k];
  if (one) out.bpm = one;
  return pruned(out);
}

// A cell that starts by holding a note from the bar before: strike that note again, joined on, or rest if it had ended.
// Of a note with `least` steps or fewer to go only its end is left, which a loop would strike each time round: a rest.
function struckAgain(cell, events, t0, inst, least = 0) {
  const m = /^-(?::(\d+))?(?=\s|$)/.exec(cell);
  if (!m) return cell;
  let steps = 0, rest = cell;
  for (let h; (h = /^-(?::(\d+))?(?:\s+|$)/.exec(rest)); rest = rest.slice(h[0].length)) steps += Number(h[1] ?? 1);
  const drum = inst?.type === 'drums' || inst?.type === 'perc';
  const held = drum || steps <= least ? [] : events.filter((e) => e.t < t0 - 1e-3 && e.t + e.dur > t0 + 0.02);
  const names = [...new Set(held.map((e) => midiToName(e.midi)))];
  const token = !names.length ? `.:${steps}` : `${names.length > 1 ? `[${names.join(' ')}]` : names[0]}:${steps}`;
  return `${token} ${rest}`.trim();
}
function pedalDown(cell) {
  if (/^P/.test(cell) || /^U/.test(cell)) return cell;
  const m = /^(\.|-)(?::(\d+))?(?=\s|$)/.exec(cell);
  if (!m) return cell;
  const left = Number(m[2] ?? 1) - 1;
  return `P${left ? ` .:${left}` : ''}${cell.slice(m[0].length)}`;
}
// The first cell of a dynamics line, saying the level in force where the excerpt starts
function levelled(cell, levelAt, t0, bar) {
  if (/^(ppp|pp|p|mp|mf|f|ff|fff)/.test(cell)) return cell;
  const now = levelAt(t0), later = levelAt(t0 + (bar.t1 - bar.t0) * 0.5), mark = markAt(now);
  if (cell === '-' || cell === '') return Math.abs(later - now) > 0.03 ? `${mark}${later > now ? '<' : '>'}` : mark;
  if (/^[<>]/.test(cell)) return mark + cell;
  return cell.replace(/^\./, mark);
}
/** The song without the parts that never play, and without the instruments nobody is left to play. */
function pruned(song) {
  const arr = arrange(song);
  const playing = Object.keys(song.parts).filter((p) => arr.parts[p].events.length);
  if (!playing.length) throw new Error('excerpt: nobody plays in those bars');
  // a part that ducks under another needs that one's notes
  const parts = Object.fromEntries(playing.map((p) => [p, song.parts[p]]));
  const keep = (o) => Object.fromEntries(Object.entries(o).filter(([p]) => parts[p]));
  for (const sec of Object.values(song.sections)) {
    sec.parts = keep(sec.parts);
    if (sec.dyn) sec.dyn = keep(sec.dyn);
  }
  const used = new Set(Object.values(parts).map((p) => p.inst));
  return { ...song, parts, instruments: Object.fromEntries(Object.entries(song.instruments).filter(([k]) => used.has(k))) };
}

// ---------------------------------------------------------------------------------------------------------------
// A loop
// ---------------------------------------------------------------------------------------------------------------
const FAMILY = { strings: 'strings', keyboards: 'keys', woodwinds: 'winds', brass: 'brass', percussion: 'drums', voices: 'voices' };
const ORDER = ['strings', 'keys', 'voices', 'winds', 'brass', 'drums'];
const familyOf = (spec) => FAMILY[PRESETS.instruments[spec?.rangeName]?.family] ?? (spec?.type === 'drums' || spec?.type === 'perc' ? 'drums' : 'keys');

/**
 * The parts of a score as layers a game can bring in: the family that carries the bars most fully is the base, and the
 * others join it in the order an orchestra builds up. Returns { layers, intensity }: `intensity` names the layers in
 * the order they come in. A score for one family has no layers.
 */
export function familyLayers(song, arr = arrange(song)) {
  const byFamily = {}, busy = {};
  for (const [p, { events }] of Object.entries(arr.parts)) {
    if (!events.length) continue;
    const f = familyOf(song.instruments[song.parts[p].inst]);
    (byFamily[f] ??= []).push(p);
    // how much of the time the family sounds: a loop's base must not fall silent
    const beats = (busy[f] ??= new Set());
    for (const e of events) if (e.ci === 0) for (let b = Math.floor(e.t * 2); b <= Math.floor((e.t + e.dur - 0.01) * 2); b++) beats.add(b);
  }
  const names = Object.keys(byFamily);
  if (names.length < 2) return { layers: {}, intensity: [] };
  const cover = (f) => busy[f].size / Math.max(1, Math.ceil(arr.duration * 2));
  const base = [...names].filter((f) => f !== 'drums').sort((a, b) => cover(b) - cover(a) || ORDER.indexOf(a) - ORDER.indexOf(b))[0] ?? names[0];
  const intensity = ORDER.filter((f) => f !== base && byFamily[f]);
  return { layers: Object.fromEntries(intensity.map((f) => [f, byFamily[f]])), intensity };
}

/**
 * A cue that loops, from bars of a song (1-based, as played): `bars` [from, to] repeat for ever, after `intro` bars
 * played once; `ending` bars become the stinger 'end'. A game wants one tempo and an even level, so the loop is steady
 * (`steady: false` keeps the score's own tempo changes, a number sets one) and its loud and soft move `range` (0.6) as
 * far apart as marked, around its own middle. `layers: true` (the default) gives each family of the orchestra a layer.
 */
export function loopOf(song, { bars, intro = null, ending = null, steady = true, range = 0.6, layers = true, ...fields }) {
  const arr = arrange(song);
  const cut = (at, prefix, tempo, loop) => excerpt(song, { from: at[0], to: at[1], steady: tempo, prefix, loop }, arr);
  const body = cut(bars, '', steady, true), bpm = steady ? body.bpm : false;
  const parts = [body, intro && cut(intro, 'in_', bpm || steady), ending && cut(ending, 'end_', false)];
  const out = { ...body };
  out.sections = Object.assign({}, ...parts.filter(Boolean).map((s) => s.sections));
  // a part or an instrument only the intro or the ending uses still has to be there
  const names = Object.keys(song.parts).filter((p) => parts.some((s) => s?.parts[p]));
  out.parts = Object.fromEntries(names.map((p) => [p, parts.find((s) => s?.parts[p]).parts[p]]));
  const used = new Set(names.map((p) => song.parts[p].inst));
  out.instruments = Object.fromEntries(Object.entries(song.instruments).filter(([k]) => used.has(k)));
  out.form = [...(parts[1]?.form ?? []), ...body.form];
  out.loop = body.form;
  if (parts[1]) out.intro = parts[1].form;
  if (parts[2]) out.stingers = { end: parts[2].form };
  if (layers === true) {
    const L = familyLayers(body);
    if (L.intensity.length) Object.assign(out, L);
  } else if (layers) Object.assign(out, layers);
  if (range !== 1) {
    // the middle of what is played, weighed by the notes
    let sum = 0, n = 0;
    for (const { events } of Object.values(arrange({ ...body, dynamics: 1 }).parts)) for (const e of events) { sum += e.level; n++; }
    out.dynamics = { range, about: round(sum / n, 100) };
  }
  return { ...out, ...fields };
}
