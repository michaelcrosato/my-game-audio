"""kern_verovio.py: the Humdrum route of `npm run compare` (compare/README.md), through Verovio (pip install verovio).

usage: python3 -I tools/kern_verovio.py kern SCORE.mxl OUT.krn    the MusicXML as Humdrum **kern
       python3 -I tools/kern_verovio.py midi IN.krn OUT.mid       Verovio's MIDI of the **kern

kern: Verovio's MusicXML-to-Humdrum converter (humlib's musicxml2hum), with the score's first tempo added as *MM
where the converter wrote none (it writes a quarter-note metronome mark, not the Fifth's "half = 108" in brackets),
so that every reader of the file plays it at the score's speed.

midi: Verovio's MIDI from the Humdrum, as the Verovio Humdrum Viewer plays it. Its tracks follow the staves, all on
the first channel; compare.mjs gives each the program of its part (tools/compare.mjs, oneChannelPerProgram).

Reads the score with Verovio and music21 only; nothing in the score is run."""
import base64
import sys
import zipfile


def musicxml_text(path):
    if zipfile.is_zipfile(path):
        z = zipfile.ZipFile(path)
        names = [n for n in z.namelist() if not n.startswith('META-INF') and n.endswith(('.xml', '.musicxml'))]
        return z.read(names[0]).decode('utf-8')
    with open(path, encoding='utf-8') as f:
        return f.read()


def first_tempo(path):
    """The score's first tempo in quarter notes a minute, as music21 reads it (the ABC and MML writers' tempo)."""
    from music21 import converter, tempo
    score = converter.parse(path)
    marks = [m for m in score.recurse().getElementsByClass(tempo.MetronomeMark) if m.getQuarterBPM()]
    first = [m for m in marks if m.getOffsetInHierarchy(score) == min(x.getOffsetInHierarchy(score) for x in marks)]
    if first:
        return first[-1].getQuarterBPM()  # two marks at one moment: the later one, as MusicXML players read them
    return None


def to_kern(src, out):
    import verovio
    verovio.enableLog(verovio.LOG_OFF)
    tk = verovio.toolkit()
    tk.setOptions({'inputFrom': 'musicxml-hum'})
    if not tk.loadData(musicxml_text(src)):
        sys.exit(f'{src}: Verovio could not read it')
    lines = tk.getHumdrumBuffer().rstrip('\n').split('\n')
    data = next(i for i, ln in enumerate(lines) if ln and not ln.startswith(('!', '*', '=')))
    added = ''
    if not any(ln.startswith('*MM') or '\t*MM' in ln for ln in lines[:data]):
        bpm = first_tempo(src)
        if bpm:
            kinds = lines[next(i for i, ln in enumerate(lines) if ln.startswith('**'))].split('\t')
            row = '\t'.join(f'*MM{round(bpm)}' if k == '**kern' else '*' for k in kinds)
            at = max(i for i, ln in enumerate(lines[:data]) if ln.startswith('*'))
            lines.insert(at + 1, row)
            added = f', *MM{round(bpm)} added'
    with open(out, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')
    spines = lines[next(i for i, ln in enumerate(lines) if ln.startswith('**'))].split('\t').count('**kern')
    print(f'{out}: {spines} **kern spines, {len(lines)} lines{added}')


def to_midi(src, out):
    import verovio
    verovio.enableLog(verovio.LOG_OFF)
    tk = verovio.toolkit()
    tk.setOptions({'inputFrom': 'humdrum'})
    with open(src, encoding='utf-8') as f:
        if not tk.loadData(f.read()):
            sys.exit(f'{src}: Verovio could not read it')
    with open(out, 'wb') as f:
        f.write(base64.b64decode(tk.renderToMIDI()))
    print(f'{out}: Verovio {tk.getVersion()}')


if __name__ == '__main__':
    if len(sys.argv) != 4 or sys.argv[1] not in ('kern', 'midi'):
        sys.exit(__doc__)
    (to_kern if sys.argv[1] == 'kern' else to_midi)(sys.argv[2], sys.argv[3])
