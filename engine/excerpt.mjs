// excerpt.mjs: some bars of a song, as a song of their own, and a loop made of them. The notes stay the composer's.
//
//   excerpt(song, { from: 9, to: 24 })                       // bars 9 to 24 as played (repeats written out), 1-based
//   loopOf(song, { bars: [9, 24], intro: [5, 8] })           // a cue: bars 5 to 8 once, then 9 to 24 for ever
//   findLoops(song)                                          // engine/loopfind.mjs: which bars would make one
//
// An excerpt knows what the bars before it had set: the tempo, each part's dynamic (in the middle of a hairpin too), a
// pedal already down and a note already held, which is struck again where the excerpt starts.
import { arrange, freeze, midiToName } from './score.mjs';
import { DYN, dynName } from './dsp.mjs';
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
 * with no holds (the median of their bars' tempos), or at the tempo given; where the meter changes, each meter keeps its
 * own beside the others. Parts that rest throughout are left out.
 */
export function excerpt(song, { from = 1, to, steady = false, prefix = '', loop = false } = {}, arr = arrange(song)) {
  if (arr.errors.length) throw new Error('score errors:\n  ' + arr.errors.join('\n  '));
  const bars = playedBars(arr);
  to ??= bars.length;
  if (![from, to].every(Number.isInteger) || from < 1 || to < from || to > bars.length) throw new Error(`excerpt: bars ${from} to ${to} of ${bars.length}`);
  const a = from - 1, first = arr.timeline[a], t0 = first.t0;
  const tempos = bars.slice(a, to).map((b, i) => bpmOf(arr.timeline[a + i], b.start.beats));
  // one tempo: the median. A beat of 6/8 is not one of 2/4, so each kind of beat has its own (by its length in quarter
  // notes), and a tempo given is the commonest's
  const beatOf = ({ section, start }) => {
    const [n, d] = song.sections[section].meter ?? song.meter ?? [4, 4];
    return round((n * 4) / d / start.beats);
  };
  const beats = {};
  tempos.forEach((x, i) => (beats[beatOf(bars[a + i])] ??= []).push(x));
  const medians = Object.fromEntries(Object.entries(beats).map(([k, xs]) => [k, xs.sort((x, y) => x - y)[xs.length >> 1]]));
  const common = medians[Object.keys(beats).reduce((x, y) => (beats[y].length > beats[x].length ? y : x))];
  const one = steady === true ? common : steady || null;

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
      for (const k of ['grid', 'meter', 'pulse']) if (src[k] != null) sec[k] = src[k];
      if (one) sec.bpm = round((medians[beatOf(bars[i])] * one) / common);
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
      const down = entry && arr.pedal.findLast((e) => e.t < t0 - 1e-6)?.type === 'P';
      if (src.pedal || down) {
        const c = src.pedal ? take(src.pedal) : Array(n).fill(`.:${first.spb}`);
        if (c) {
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
          const said = arr.parts[p].dyn.some((d) => d.lv != null && d.t < t0 + 1e-6);
          if (!dyn[p] && !said) continue;
          dyn[p] ??= Array(n).fill('-');
          dyn[p][0] = levelled(dyn[p][0], arr.parts[p], t0);
        }
      }
      if (Object.keys(dyn).length) sec.dyn = Object.fromEntries(Object.entries(dyn).map(([p, c]) => [p, line(c.map((x) => x || '-'))]));
      sections[key] = sec;
    }
    i += n;
  }

  if (loop) toTheEnd(sections, form);
  arrived(sections, form, arr, arr.timeline[to - 1]);
  const out = freeze({ ...song, sections, form });
  for (const k of ['loops', 'loop', 'intro', 'layers', 'stingers', 'tiers', 'intensity', 'norm']) delete out[k];
  if (one) out.bpm = one;
  return pruned(out);
}

// A cell that starts by holding a note from the bar before: strike that note again, joined on, or rest if it had ended.
// Of a note with `least` steps or fewer to go only its end is left, which a loop would strike each time round: a rest. A
// tremolo, a technique and a sung vowel go on, and so does a drum roll; a drum that was struck has had its turn.
function struckAgain(cell, events, t0, inst, least = 0) {
  const m = /^-(?::(\d+))?(?=\s|$)/.exec(cell);
  if (!m) return cell;
  let steps = 0, rest = cell;
  for (let h; (h = /^-(?::(\d+))?(?:\s+|$)/.exec(rest)); rest = rest.slice(h[0].length)) steps += Number(h[1] ?? 1);
  const drum = inst?.type === 'drums' || inst?.type === 'perc';
  const held = steps <= least ? [] : events.filter((e) => e.t < t0 - 1e-3 && e.t + e.dur > t0 + 0.02 && (!drum || e.art.includes('~')));
  const names = [...new Set(held.map((e) => e.drum ?? midiToName(e.midi)))], as = held[0];
  const how = as ? `${[...as.art].filter((x) => '~*'.includes(x)).join('')}${(as.tech ?? []).map((x) => `%${x}`).join('')}${as.vowel ? `@${as.vowel}` : ''}` : '';
  const token = !names.length ? `.:${steps}` : `${names.length > 1 ? `[${names.join(' ')}]` : names[0]}:${steps}${how}`;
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
function levelled(cell, part, t0) {
  if (/^([01]\.\d|ppp|pp|p|mp|mf|f|ff|fff)/.test(cell)) return cell;
  const levelAt = part.levelRaw ?? part.levelAt, now = dynName(levelAt(t0));
  if (/^[<>]/.test(cell)) return now + cell;
  // a hairpin under way goes on from where it has got to, to where it was going
  const marks = part.dyn.filter((m) => m.lv != null || m.hair).sort((x, y) => x.t - y.t), under = marks.findLast((m) => m.t < t0 + 1e-6), until = marks.find((m) => m.t > t0 + 1e-6)?.t ?? under?.end;
  const mark = under?.hair && until > t0 + 1e-3 ? now + under.hair + dynName(levelAt(until - 2e-3)) : now;
  return cell === '-' || cell === '' ? mark : cell.replace(/^\./, mark);
}
const LEVELS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'];
/**
 * A much softer mark on the last bar of a passage gets the score ready for what comes next. A loop goes back to its own
 * start, and would sink for that bar each time round: there, the level before it holds.
 */
function toTheEnd(sections, form) {
  const end = sections[form.at(-1)];
  if (!end.dyn || form.indexOf(form.at(-1)) < form.length - 1) return;
  for (const [p, text] of Object.entries(end.dyn)) {
    const c = cellsOf(text), before = [...form.slice(0, -1).flatMap((k) => cellsOf(sections[k].dyn?.[p] ?? '')), ...c.slice(0, -1)];
    // after a diminuendo the soft mark is where the music was going
    const was = before.slice(-3).some((x) => x.includes('>')) ? null : before.filter((x) => x && x !== '-').at(-1)?.replace(/[01]\.\d+/g, (n) => markAt(+n)).match(/\b[mpf]+\b/g)?.at(-1);
    if (was && LEVELS.indexOf(c.at(-1)) >= 0 && LEVELS.indexOf(c.at(-1)) <= LEVELS.indexOf(was) - 2) end.dyn[p] = line([...c.slice(0, -1), c.length > 1 ? '-' : was]);
  }
}
/**
 * A crescendo or a diminuendo that the last bar cuts off has nothing to go to, and would stand still: there, the level it
 * had reached is written on the last step.
 */
function arrived(sections, form, arr, bar) {
  const key = form.at(-1), end = sections[key], dyn = { ...end.dyn };
  let changed = false;
  for (const p of Object.keys(end.parts)) {
    const c = dyn[p] ? cellsOf(dyn[p]) : [], at = c.findLastIndex((x) => x && x !== '-'), own = c[at];
    if (own) c[at] = own.replace(/([<>])[^<>\s:]+(?=(:\d+)?$)/, '$1'); // (it gets no further than these bars)
    const last = own ?? form.slice(0, -1).flatMap((k) => (sections[k].dyn?.[p] ? cellsOf(sections[k].dyn[p]) : [])).findLast((x) => x && x !== '-');
    if (!/[<>][^<>\s:]*(:\d+)?$/.test(last ?? '')) continue;
    const level = arr.parts[p].levelRaw ?? arr.parts[p].levelAt, mark = dynName(level(bar.t1 - 1e-3)), cells = c.length ? c : Array(end.bars).fill('-');
    const x = cells.at(-1), spb = bar.spb;
    if (spb < 2) continue;
    // the marks of the last bar with the last of them one step shorter
    const toks = x && x !== '-' ? x.split(/\s+/) : [`.:${spb}`], lens = toks.map((k) => +(/:(\d+)$/.exec(k)?.[1] ?? 0)), fixed = lens.reduce((m, k) => m + k, 0), free = lens.filter((k) => !k).length;
    const sized = toks.map((k, i) => [k.replace(/:\d+$/, ''), lens[i] || Math.floor((spb - fixed) / free)]);
    const sum = sized.reduce((m, [, k]) => m + k, 0);
    sized.at(-1)[1] += spb - 1 - sum;
    if (sized.at(-1)[1] < 1) continue;
    cells[cells.length - 1] = [...sized.map(([k, len]) => (k === '.' && x === '-' ? `.:${len}` : `${k}:${len}`)), `${mark}:1`].join(' ');
    dyn[p] = line(cells);
    changed = true;
  }
  if (!changed) return;
  if (form.indexOf(key) === form.length - 1) end.dyn = dyn;
  else { // the same bars come earlier too, and go on there
    sections[`${key}_last`] = { ...end, dyn };
    form[form.length - 1] = `${key}_last`;
  }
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
const familyOf = (spec) => FAMILY[PRESETS.instruments[typeof spec === 'string' ? spec : spec?.preset ?? spec?.rangeName]?.family] ?? (/^(drum_kit|chip_noise)$/.test(spec?.preset ?? spec) ? 'drums' : null) ?? (spec?.type === 'drums' || spec?.type === 'perc' ? 'drums' : 'keys');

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
  if (range !== 1) out.dynamics = { range, about: middleOf([body]) };
  return { ...out, ...fields };
}
/** The middle level of what songs play, weighed by the notes. */
function middleOf(songs) {
  let sum = 0, n = 0;
  for (const s of songs) for (const { events } of Object.values(arrange({ ...s, dynamics: 1 }).parts)) for (const e of events) { sum += e.level; n++; }
  return round(sum / n, 100);
}

/**
 * A loop at several strengths, from a passage a composer states again and again, each time fuller: `tiers` [[from, to],
 * ...], quietest first, equally long. Each is a cue ('main', 'tier2', ...) that player.intensity() reaches in turn, in
 * the same place of the music and at the same tempo (a number for `steady`, else the first tier's). Each is `step`
 * (1.5) LU louder than the one before, up to `lufs` (-16).
 */
export function tiersOf(song, { tiers, ending = null, steady = true, range = 0.6, lufs = -16, step = 1.5, ...fields }) {
  const arr = arrange(song), T = tiers.length;
  const first = excerpt(song, { from: tiers[0][0], to: tiers[0][1], steady, prefix: 't1_', loop: true }, arr), bpm = first.bpm;
  const each = [first, ...tiers.slice(1).map((at, i) => excerpt(song, { from: at[0], to: at[1], steady: bpm, prefix: `t${i + 2}_`, loop: true }, arr))];
  const lengths = each.map((s) => arrange(s).duration);
  if (Math.max(...lengths) - Math.min(...lengths) > 0.01) throw new Error(`tiers: they last ${lengths.map((x) => x.toFixed(2)).join(', ')} s, and must be equally long`);
  const end = ending && excerpt(song, { from: ending[0], to: ending[1], prefix: 'end_' }, arr), all = [...each, end].filter(Boolean);
  const names = Object.keys(song.parts).filter((p) => all.some((s) => s.parts[p])), used = new Set(names.map((p) => song.parts[p].inst));
  return {
    ...first, sections: Object.assign({}, ...all.map((s) => s.sections)),
    parts: Object.fromEntries(names.map((p) => [p, song.parts[p]])), instruments: Object.fromEntries(Object.entries(song.instruments).filter(([k]) => used.has(k))),
    form: each.flatMap((s) => s.form),
    loops: Object.fromEntries(each.map((s, i) => [i ? `tier${i + 1}` : 'main', { body: s.form, lufs: lufs - step * (T - 1 - i) }])),
    tiers: each.map((_, i) => ({ cue: i ? `tier${i + 1}` : 'main', from: round(i / T, 100) })),
    ...(end ? { stingers: { end: end.form } } : {}), ...(range !== 1 ? { dynamics: { range, about: middleOf(each) } } : {}), ...fields,
  };
}
