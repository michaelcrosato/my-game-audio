"""mxl2abc.py: a MusicXML score written out as ABC, so that renderers that read only ABC (abcjs) play the same
notes as the others in `npm run compare` (compare/README.md).

usage: python3 -I tools/mxl2abc.py SCORE.mxl OUT.abc [--bars N] [--abc2midi]
  --bars N     only the first N bars as played (after repeats are written out)
  --abc2midi   the ABC abc2midi reads: a power-of-two unit (it refuses L:1/48), triplets written as tuplets
               ((3:2:n), and a MIDI channel for each program (%%MIDI channel: it gives each voice a channel of its
               own and runs out past 16)

Each staff and each voice in it becomes an ABC voice with its General MIDI program (%%MIDI program). Notes are at
sounding pitch, their accidentals spelled against the key and the bar; durations are whole multiples of the
shortest unit the score needs (L:1/48 for triplet eighths and sixteenths), so tuplets need no ABC tuplet marks.
Kept: dynamics and the sustain pedal (a piano's apply to both hands; `!ped!` presses or changes, `!ped-up!` lifts:
my-game-audio plays them, abcjs does not), accents, staccatos, tenutos, fermatas, ties, grace notes, tempo marks,
meter and key changes; repeats are written out. Not kept: hairpins (abcjs plays none), slurs, trills and tremolos
(written as their main notes).

Reads the score with music21 only; nothing in the score is run."""
import math
import sys
from fractions import Fraction

from music21 import articulations, chord, converter, dynamics, expressions, key, meter, note, stream, tempo

LETTERS = 'CDEFGAB'
DYN = {'pppp': 'pppp', 'ppp': 'ppp', 'pp': 'pp', 'p': 'p', 'mp': 'mp', 'mf': 'mf', 'f': 'f', 'ff': 'ff',
       'fff': 'fff', 'ffff': 'ffff', 'sf': 'sfz', 'sfz': 'sfz', 'sffz': 'sfz', 'fz': 'sfz', 'rfz': 'sfz', 'rf': 'sfz',
       'sfp': 'sfz', 'fp': 'mf', 'pf': 'mf'}


def frac(x):
    return Fraction(x).limit_denominator(3840)


def key_alters(fifths):
    """The alteration each letter takes in a key signature of `fifths` sharps (negative: flats)."""
    alt = {c: 0 for c in LETTERS}
    for c in ('FCGDAEB' if fifths > 0 else 'BEADGCF')[:abs(fifths)]:
        alt[c] = 1 if fifths > 0 else -1
    return alt


def key_name(fifths):
    return {0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#', -1: 'F', -2: 'Bb', -3: 'Eb', -4: 'Ab',
            -5: 'Db', -6: 'Gb', -7: 'Cb'}[max(-7, min(7, fifths))]


def abc_pitch(p, state, base):
    """One pitch in ABC, with an accidental only where the key and the bar so far would sound another one."""
    step, octave, alter = p.step, p.octave, int(round(p.alter))
    cur = state.get((step, octave), base[step])
    acc = ''
    if alter != cur:
        acc = {-2: '__', -1: '_', 0: '=', 1: '^', 2: '^^'}[max(-2, min(2, alter))]
        state[(step, octave)] = alter
    name = step if octave <= 4 else step.lower()
    marks = ',' * (4 - octave) if octave < 4 else "'" * (octave - 5) if octave > 5 else ''
    return acc + name + marks


class Writer:
    def __init__(self, unit, tuplets=False):
        self.tuplets = tuplets
        if tuplets:  # the power-of-two part of the unit: the rest of it is written as tuplets
            unit = min(Fraction(1, unit.denominator & -unit.denominator), Fraction(1, 4))
        self.unit = unit  # whole notes per ABC length unit
        self.rounded = 0

    def units(self, ql):
        return frac(ql) / 4 / self.unit

    def length(self, ql):
        return self.fmt(self.units(ql))

    def fmt(self, n):
        if n.denominator != 1 and n.denominator & (n.denominator - 1) == 0 and self.tuplets:
            return ('' if n.numerator == 1 else str(n.numerator)) + ('/' if n.denominator == 2 else f'/{n.denominator}')
        if n.denominator != 1:
            self.rounded += 1
            n = Fraction(round(n))
        return '' if n == 1 else str(int(n))

    def bar(self, items):
        """A bar's items, (head, units, tail) or (text, None, ''): written out, triplets as (3:2:n tuplets."""
        out, i = [], 0
        while i < len(items):
            head, n, tail = items[i]
            if n is None or n.denominator == 1 or not self.tuplets:
                out.append(head if n is None else head + self.fmt(n) + tail)
                i += 1
                continue
            # triplet members, until their lengths add up to whole units
            j, total = i, Fraction(0)
            while j < len(items) and items[j][1] is not None and items[j][1].denominator != 1:
                total += items[j][1]
                j += 1
                if total.denominator == 1:
                    break
            group = items[i:j]
            nominal = [x[1] * Fraction(3, 2) for x in group]
            if total.denominator == 1 and all(v.denominator & (v.denominator - 1) == 0 for v in nominal):
                out.append(f'(3:2:{len(group)}' + ' '.join(h + self.fmt(v) + t for (h, _, t), v in zip(group, nominal)))
            else:
                out.extend(h + self.fmt(v) + t for h, v, t in group)
            i = j
        return ' '.join(out)


def score_unit(score):
    den = 1
    for n in score.recurse().notesAndRests:
        if n.duration.isGrace:
            continue
        den = math.lcm(den, (frac(n.duration.quarterLength) / 4).denominator)
        den = math.lcm(den, (frac(n.offset) / 4).denominator)
    den = math.lcm(den, 4)
    return Fraction(1, min(den, 384))


def voices_of(measures):
    """The voice ids a staff uses, in order; a bar without voices plays as the first."""
    ids = []
    for m in measures:
        for v in m.voices:
            if v.id not in ids:
                ids.append(v.id)
    if not ids:
        ids = ['1']
    return sorted(ids, key=lambda i: (0, int(i)) if str(i).isdigit() else (1, str(i)))


def items_of(m, vid, first):
    if m.voices:
        for v in m.voices:
            if v.id == vid:
                return v
        return None
    return m if first else None


def marks_in(m):
    """Dynamics and tempo marks in a bar: [(offset in quarters, kind, value)]."""
    out = []
    for el in m.recurse().getElementsByClass((dynamics.Dynamic, tempo.MetronomeMark)):
        try:
            off = frac(el.getOffsetInHierarchy(m))
        except Exception:
            off = frac(el.offset)
        if isinstance(el, dynamics.Dynamic):
            d = DYN.get(str(el.value))
            if d:
                out.append((off, 'dyn', d))
        else:
            bpm = el.getQuarterBPM()
            if bpm:
                out.append((off, 'tempo', bpm))
    return sorted(out, key=lambda x: x[0])


def pedal_marks(score):
    """The sustain pedal, read before repeats are written out: a press where a pedal line's first note starts, a lift
    where its last note ends (a lift and a press at one moment are a change).
    {(part id, bar number): [(offset in quarters, 'ped' or 'ped-up')]}"""
    out = {}
    pedal = getattr(expressions, 'PedalMark', None)
    if pedal is None:
        return out
    for sp in score.spannerBundle.getByClass(pedal):
        els = sp.getSpannedElements()
        if not els:
            continue
        for el, kind in ((els[0], 'ped'), (els[-1], 'ped-up')):
            m, part = el.getContextByClass(stream.Measure), el.getContextByClass(stream.Part)
            if m is None or part is None:
                continue
            off, number = frac(el.getOffsetInHierarchy(m)), m.number
            if kind == 'ped-up':
                off += frac(el.duration.quarterLength)
                bar = frac(m.highestTime) or frac(m.barDuration.quarterLength)
                if off >= bar:
                    off, number = off - bar, number + 1
            out.setdefault((str(part.id), number), []).append((off, kind))
    return out


def main():
    args = sys.argv[1:]
    bars = None
    for_abc2midi = '--abc2midi' in args
    if for_abc2midi:
        args.remove('--abc2midi')
    if '--bars' in args:
        i = args.index('--bars')
        bars = int(args[i + 1])
        del args[i:i + 2]
    if len(args) != 2:
        sys.exit(__doc__)
    src, out_path = args
    score = converter.parse(src)
    score = score.toSoundingPitch()
    pedals = pedal_marks(score)
    try:
        score = score.expandRepeats()
    except Exception as e:  # a score whose repeats music21 cannot follow plays them once
        print(f'repeats not written out: {e}', file=sys.stderr)
    w = Writer(score_unit(score), tuplets=for_abc2midi)
    parts = list(score.parts)
    staves = []
    for p in parts:
        ms = list(p.getElementsByClass(stream.Measure))
        if bars:
            ms = ms[:bars]
        staves.append((p, ms))
    # a piano's dynamics are written once, between or above its staves, and apply to both hands
    group_of = lambda p: str(p.id).split('-Staff')[0]
    group_pedal = {}
    for (pid, number), marks in pedals.items():
        group_pedal.setdefault((pid.split('-Staff')[0], number), []).extend(marks)
    group_marks = {}
    for p, ms in staves:
        g = group_marks.setdefault(group_of(p), {})
        for i, m in enumerate(ms):
            g.setdefault(i, []).extend(x for x in marks_in(m) if x[1] == 'dyn')
    tempo_marks = {}
    for p, ms in staves:  # tempo marks from wherever they are written, once per bar and offset
        for i, m in enumerate(ms):
            for x in marks_in(m):
                if x[1] == 'tempo':
                    tempo_marks.setdefault(i, {})[x[0]] = x[2]
    first_bpm = tempo_marks.get(0, {}).get(Fraction(0))
    if first_bpm is None:
        b = score.metronomeMarkBoundaries()
        first_bpm = b[0][2].getQuarterBPM() if b else 120
    ts0 = staves[0][1][0].timeSignature or meter.TimeSignature('4/4')
    ks0 = staves[0][1][0].keySignature or key.KeySignature(0)
    meta = score.metadata
    lines = ['X:1', f'T:{(meta.title if meta and meta.title else "Untitled")}']
    if meta and meta.composer:
        lines.append(f'C:{meta.composer}')
    lines += [f'L:1/{w.unit.denominator}', f'M:{ts0.ratioString}', f'Q:1/4={round(first_bpm)}',
              f'K:{key_name(ks0.sharps)}']
    vno, channels = 0, {}
    for si, (p, ms) in enumerate(staves):
        inst = p.getInstrument(returnDefault=True)
        prog = inst.midiProgram if inst.midiProgram is not None else 0
        pname = (p.partName or inst.instrumentName or f'Part {si + 1}').replace('"', "'")
        vids = voices_of(ms)
        for vi, vid in enumerate(vids):
            vno += 1
            label = pname if len(vids) == 1 else f'{pname} {vi + 1}'
            lines.append(f'V:{vno} name="{label}"')
            if for_abc2midi:  # one channel per program, from 1, past the drums' 10
                channels.setdefault(prog, [c for c in range(1, 17) if c != 10][min(len(channels), 14)])
                lines.append(f'%%MIDI channel {channels[prog]}')
            lines.append(f'%%MIDI program {prog}')
            body, fifths, pending = [], ks0.sharps, []
            for i, m in enumerate(ms):
                bar = []
                if m.keySignature is not None and i > 0 and m.keySignature.sharps != fifths:
                    fifths = m.keySignature.sharps
                    bar.append((f'[K:{key_name(fifths)}]', None, ''))
                if m.timeSignature is not None and i > 0:
                    bar.append((f'[M:{m.timeSignature.ratioString}]', None, ''))
                base, state = key_alters(fifths), {}
                marks = [x for x in group_marks.get(group_of(p), {}).get(i, [])]
                marks += [(o, 'ped', k) for o, k in group_pedal.get((group_of(p), m.number), [])]
                if si == 0 and vi == 0:
                    marks += [(o, 'tempo', b) for o, b in tempo_marks.get(i, {}).items() if not (i == 0 and o == 0)]
                marks.sort(key=lambda x: (x[0], x[2] != 'ped-up'))  # a lift before a press at one moment
                marks = pending + marks
                pending = []
                src_items = items_of(m, vid, vi == 0)
                length = frac(m.highestTime) if m.highestTime else frac(m.barDuration.quarterLength)
                if src_items is None:
                    bar.append(('x', w.units(length), ''))
                    body.append(w.bar(bar))
                    pending = [(Fraction(0), k, v) for _, k, v in marks]  # on the next bar's first note
                    continue
                pos, grace = Fraction(0), []
                for n in src_items.notesAndRests:
                    off = frac(n.getOffsetInHierarchy(m)) if n.activeSite is not m else frac(n.offset)
                    if n.duration.isGrace:
                        if isinstance(n, note.Note):
                            grace.append(abc_pitch(n.pitch, state, base))
                        continue
                    if off > pos:
                        bar.append(('x', w.units(off - pos), ''))
                        pos = off
                    if off < pos:  # overlapping notes in one voice: the later one waits
                        continue
                    deco = ''
                    while marks and marks[0][0] <= off:
                        _, kind, val = marks.pop(0)
                        deco += f'[Q:1/4={round(val)}]' if kind == 'tempo' else f'!{val}!'
                    ql = frac(n.duration.quarterLength)
                    if ql <= 0:
                        continue
                    arts = {type(a) for a in getattr(n, 'articulations', [])}
                    if articulations.Staccato in arts or articulations.Staccatissimo in arts:
                        deco += '.'
                    if articulations.Accent in arts or articulations.StrongAccent in arts:
                        deco += '!>!'
                    if articulations.Tenuto in arts:
                        deco += '!tenuto!'
                    if any(isinstance(e, expressions.Fermata) for e in getattr(n, 'expressions', [])):
                        deco += '!fermata!'
                    if grace:
                        deco = '{' + ''.join(grace) + '}' + deco
                        grace = []
                    dur = w.units(ql)
                    if isinstance(n, note.Rest):
                        bar.append((deco.replace('.', '') + 'z', dur, ''))
                    elif isinstance(n, chord.Chord):
                        ps = []
                        for cn in n.notes:
                            t = '-' if cn.tie is not None and cn.tie.type in ('start', 'continue') else ''
                            ps.append(abc_pitch(cn.pitch, state, base) + t)
                        if n.tie is not None and n.tie.type in ('start', 'continue') and not any(s.endswith('-') for s in ps):
                            ps = [s + '-' for s in ps]
                        bar.append((deco + '[' + ''.join(ps) + ']', dur, ''))
                    else:
                        t = '-' if n.tie is not None and n.tie.type in ('start', 'continue') else ''
                        bar.append((deco + abc_pitch(n.pitch, state, base), dur, t))
                    pos = off + ql
                if pos < length:
                    bar.append(('x', w.units(length - pos), ''))
                pending = [(Fraction(0), k, v) for _, k, v in marks]
                body.append(w.bar(bar))
            for k in range(0, len(body), 8):
                lines.append(' | '.join(body[k:k + 8]) + ' |')
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    rounded = f', {w.rounded} lengths rounded' if w.rounded else ''
    print(f'{out_path}: {vno} voices, {max(len(ms) for _, ms in staves)} bars, L:1/{w.unit.denominator}{rounded}')


if __name__ == '__main__':
    main()
