"""mxl2mml.py: a MusicXML score written out as MML (Music Macro Language), in the dialect of the Sakura compiler
(sakuramml), so that `npm run compare` plays the score the way an MML toolchain does (compare/README.md).

usage: python3 -I tools/mxl2mml.py SCORE.mxl OUT.mml [--bars N]
  --bars N   only the first N bars as played (after repeats are written out)

Each staff and each voice in it becomes a track (TR=n) on its instrument's channel (CH=n: one channel per General MIDI
program, as compare.mjs gives MuseScore's MIDI), with its program (@n, counted from 1). Notes are at sounding pitch
(o5c is middle C); a chord is written in quotes ('c>c'); a length is a note value (4, 8., 12 for a triplet eighth),
several joined by ^ where one does not fit, and a step count (%n, 96 to a quarter) for what no value fits.
Kept: dynamics as velocity (v, 30 for ppp to 127 for fff, 15 apart), accents and sforzandos (one louder note),
staccatos (a gate of 50%), tenutos (a full gate), ties, the sustain pedal (y64, on a track of its own after the
group's first staff), tempo marks (track 0); repeats are written out. Every other note is held for MML's default
gate, 90% of its length. Not kept, as in the ABC (tools/mxl2abc.py): hairpins, slurs, fermatas and grace notes;
trills and tremolos play their main notes.

Reads the score with music21 only; nothing in the score is run."""
import importlib.util
import sys
from collections import Counter
from fractions import Fraction
from pathlib import Path

from music21 import articulations, converter, note, stream

# the ABC writer's readers: voices, dynamics and tempo marks, the pedal (loaded by path: -I keeps tools/ off sys.path)
_spec = importlib.util.spec_from_file_location('mxl2abc', Path(__file__).with_name('mxl2abc.py'))
abc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(abc)
frac = abc.frac

TB = 96  # ticks per quarter: sakuramml's default TimeBase
VELOCITY = {'pppp': 30, 'ppp': 30, 'pp': 45, 'p': 60, 'mp': 75, 'mf': 90, 'f': 105, 'ff': 120, 'fff': 127, 'ffff': 127}
NAMES = ['c', 'c+', 'd', 'd+', 'e', 'f', 'f+', 'g', 'g+', 'a', 'a+', 'b']

# one note value per length in ticks: plain values first, then dotted, then double-dotted
VALUE = {}
for n in (1, 2, 4, 8, 16, 32, 64, 3, 6, 12, 24, 48, 96):
    VALUE.setdefault(4 * TB // n, str(n))
for n in (1, 2, 4, 8, 16, 32, 64):
    VALUE.setdefault(4 * TB * 3 // (2 * n), f'{n}.')
for n in (2, 4, 8, 16):
    VALUE.setdefault(4 * TB * 7 // (4 * n), f'{n}..')


def length(ticks):
    """A length in MML: one note value, or several joined by ^ (the longest first), with what no value fits as a step
    count at the end (4^%40). sakuramml reads a step count at the end of a chain, or alone after a single note."""
    if ticks in VALUE:
        return VALUE[ticks]
    parts, left = [], ticks
    while left > 0 and len(parts) < 8:
        fit = [t for t in VALUE if t <= left]
        if not fit:
            break
        t = max(fit)
        parts.append(VALUE[t])
        left -= t
    if not parts:
        return f'%{ticks}'
    return '^'.join(parts) + (f'^%{left}' if left else '')


class Track:
    """One MML track: its notes and rests in order, with the octave, velocity and default length it has reached."""

    def __init__(self, default):
        self.out, self.octave, self.vel, self.default = [], None, None, default

    def pitch(self, midi):
        o, name = midi // 12, NAMES[midi % 12]
        if self.octave is None or abs(o - self.octave) > 1:
            pre = f'o{o}'
        else:
            pre = '>' if o == self.octave + 1 else '<' if o == self.octave - 1 else ''
        self.octave = o
        return pre + name

    def rest(self, ticks):
        while ticks > 4 * TB and ticks not in VALUE:  # a long rest: whole rests, then what is left
            self.out.append('r1')
            ticks -= 4 * TB
        if ticks > 0:
            lt = length(ticks)
            self.out.append('r' if lt == self.default else f'r{lt}')

    def note(self, pitches, ticks, vel, gate, accent):
        if vel != self.vel:
            self.out.append(f'v{vel}')
            self.vel = vel
        lt = length(ticks)
        body = self.pitch(pitches[0]) if len(pitches) == 1 else "'" + ''.join(self.pitch(p) for p in pitches) + "'"
        tail = '' if lt == self.default else lt
        if gate is not None or accent:
            tail += f',{gate if gate is not None else ""}' + (f',{min(127, vel + 20)}' if accent else '')
        self.out.append(body + tail)


def main():
    args = sys.argv[1:]
    bars = None
    if '--bars' in args:
        i = args.index('--bars')
        bars = int(args[i + 1])
        del args[i:i + 2]
    if len(args) != 2:
        sys.exit(__doc__)
    src, out_path = args
    score = converter.parse(src).toSoundingPitch()
    pedals = abc.pedal_marks(score)
    try:
        score = score.expandRepeats()
    except Exception as e:  # a score whose repeats music21 cannot follow plays them once
        print(f'repeats not written out: {e}', file=sys.stderr)
    staves = []
    for p in score.parts:
        ms = list(p.getElementsByClass(stream.Measure))
        staves.append((p, ms[:bars] if bars else ms))
    nbars = max(len(ms) for _, ms in staves)
    # where each bar starts, in quarters: the longest staff's bar sets it, so every track keeps the same time
    starts, at = [], Fraction(0)
    for i in range(nbars):
        starts.append(at)
        lens = [frac(ms[i].highestTime) or frac(ms[i].barDuration.quarterLength) for _, ms in staves if i < len(ms)]
        at += max(lens)
    group_of = lambda p: str(p.id).split('-Staff')[0]
    group_pedal = {}  # a piano's pedal marks, from whichever staff they are written on
    for (pid, number), marks in pedals.items():
        group_pedal.setdefault((pid.split('-Staff')[0], number), []).extend(marks)
    # dynamics apply to every staff of their part (a piano's to both hands); a sforzando accents the notes it is on
    levels, accents, tempos = {}, {}, {}
    for p, ms in staves:
        g = group_of(p)
        for i, m in enumerate(ms):
            for off, kind, val in abc.marks_in(m):
                t = starts[i] + off
                if kind == 'tempo':  # two marks at one moment: the later one, as MusicXML players read them
                    tempos[t] = val
                elif val == 'sfz':
                    accents.setdefault(g, set()).add(t)
                elif val in VELOCITY:
                    levels.setdefault(g, {})[t] = VELOCITY[val]
    if Fraction(0) not in tempos:
        b = score.metronomeMarkBoundaries()
        tempos[Fraction(0)] = b[0][2].getQuarterBPM() if b else 120
    meta = score.metadata
    title = meta.title if meta and meta.title else 'Untitled'
    lines = [f'// {title}' + (f': {meta.composer}' if meta and meta.composer else ''),
             '// written from MusicXML by tools/mxl2mml.py (npm run compare), for sakuramml', f'TimeBase={TB}', 'TR=0']
    conductor = Track('4')
    t0 = 0
    for t, bpm in sorted(tempos.items()):
        tick = round(t * TB)
        conductor.rest(tick - t0)
        t0 = tick
        conductor.out.append(f'Tempo={round(bpm)}')
    lines.append(' '.join(conductor.out))
    channels, tno, notes = {}, 0, 0
    free = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16]
    pedal_done = set()
    for si, (p, ms) in enumerate(staves):
        inst = p.getInstrument(returnDefault=True)
        prog = inst.midiProgram if inst.midiProgram is not None else 0
        ch = channels.setdefault(prog, free[len(channels) % len(free)])
        g = group_of(p)
        pname = (p.partName or inst.instrumentName or f'Part {si + 1}').replace('\n', ' ')
        lv = sorted(levels.get(g, {}).items())
        acc = accents.get(g, set())
        vids = abc.voices_of(ms)
        for vi, vid in enumerate(vids):
            events = []  # [start, end, pitches, tie onward, gate, accent], in quarters
            for i, m in enumerate(ms):
                items = abc.items_of(m, vid, vi == 0)
                if items is None:
                    continue
                for n in items.notesAndRests:
                    if n.duration.isGrace or isinstance(n, note.Rest):
                        continue
                    off = starts[i] + (frac(n.getOffsetInHierarchy(m)) if n.activeSite is not m else frac(n.offset))
                    ql = frac(n.duration.quarterLength)
                    if ql <= 0:
                        continue
                    ties = [x.tie for x in ([n] + list(getattr(n, 'notes', [])))]
                    tie = any(x is not None and x.type in ('start', 'continue') for x in ties)
                    arts = {type(a) for a in getattr(n, 'articulations', [])}
                    gate = 30 if articulations.Staccatissimo in arts else 50 if articulations.Staccato in arts \
                        else 100 if articulations.Tenuto in arts else None
                    accent = bool({articulations.Accent, articulations.StrongAccent} & arts) or off in acc
                    events.append([off, off + ql, sorted({x.midi for x in n.pitches}), tie, gate, accent])
            events.sort(key=lambda e: e[0])
            merged = []
            for e in events:  # a tie joins a note to the next one of the same pitches that starts as it ends
                last = merged[-1] if merged else None
                if last and last[3] and last[1] == e[0] and last[2] == e[2]:
                    last[1], last[3] = e[1], e[3]
                elif last and e[0] < last[1]:  # overlapping notes in one voice: the later one waits, as in the ABC
                    continue
                else:
                    merged.append(e)
            if not merged:
                continue
            ticks = [(round(e[0] * TB), round(e[1] * TB)) for e in merged]
            common = Counter(length(b - a) for a, b in ticks).most_common(1)[0][0]
            default = common if '^' not in common and '%' not in common else '4'
            tr = Track(default)
            tno += 1
            staff = str(p.id).split('-Staff')[1] if '-Staff' in str(p.id) else ''
            label = pname + (f', staff {staff}' if staff else '') + (f', voice {vi + 1}' if len(vids) > 1 else '')
            lines.append(f'// {label}')
            head = f'TR={tno} CH={ch} @{prog + 1} l{default}'
            pos = 0
            for e, (a, b) in zip(merged, ticks):
                vel = 90
                for t, v in lv:
                    if t <= e[0]:
                        vel = v
                tr.rest(a - pos)
                tr.note(e[2], b - a, vel, e[4], e[5])
                notes += len(e[2])
                pos = b
            body = ' '.join(tr.out)
            lines.append(head + ' ' + body)
        # the sustain pedal, on a track of its own on the part's channel: a lift before a press at one moment
        if g not in pedal_done:
            pedal_done.add(g)
            marks = [(round((starts[i] + off) * TB), kind != 'ped-up')
                     for i, m in enumerate(ms) for off, kind in group_pedal.get((g, m.number), [])]
            if marks:
                tno += 1
                lines.append(f'// {pname}: the sustain pedal')
                ped, pos, down = Track('4'), 0, False
                for tick, press in sorted(set(marks), key=lambda x: (x[0], x[1])):
                    ped.rest(tick - pos)
                    pos = tick
                    if press and down:
                        ped.out.append('y64,0')
                    ped.out.append('y64,127' if press else 'y64,0')
                    down = press
                lines.append(f'TR={tno} CH={ch} l4 ' + ' '.join(ped.out))
    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    print(f'{out_path}: {tno} tracks, {notes} notes, {nbars} bars, programs on channels {channels}')


if __name__ == '__main__':
    main()
