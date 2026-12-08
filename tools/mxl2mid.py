"""mxl2mid.py: a MusicXML score written as a MIDI file by music21, the way an agent would ask it to, for the music21
row of `npm run compare` (compare/README.md).

usage: python3 -I tools/mxl2mid.py SCORE.mxl OUT.mid

music21's one line, converter.parse(score).write('midi'), plays other music than the score's in two ways, and both are
put right here. It writes a transposing part at written pitch (the Fifth's clarinets a tone high, its horns a major
sixth high, its double basses an octave high), so the score goes to sounding pitch first. Where two tempo marks share a
moment it plays the first (the Moonlight's stray 450 before its printed quarter = 45), so only the later one is kept,
as the other readers here do. A third, the channels (it puts the Fifth's flutes, violins and cellos on one), compare.mjs
puts right as for the other MIDI files (oneChannelPerProgram). The rest is music21's: repeats written out, dynamics as
velocity, tempo changes; no pedal, no articulations.

Reads the score with music21 only; nothing in the score is run."""
import sys

from music21 import converter, tempo


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, out = sys.argv[1:]
    score = converter.parse(src).toSoundingPitch()
    dropped = 0
    for part in score.parts:
        at = {}
        for mark in part.recurse().getElementsByClass(tempo.MetronomeMark):
            at.setdefault(mark.getOffsetInHierarchy(part), []).append(mark)
        for marks in at.values():
            for mark in marks[:-1]:  # two marks at one moment: the later one, as MusicXML players read them
                mark.activeSite.remove(mark)
                dropped += 1
    score.write('midi', fp=out)
    print(f'{out}: {len(score.parts)} parts' + (f', {dropped} earlier tempo marks at the same moment dropped' if dropped else ''))


if __name__ == '__main__':
    main()
