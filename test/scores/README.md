# Test scores

MusicXML and Humdrum scores written for the importer tests, CC0 1.0. They are part of this repository, so their commit is
the one that adds them. The large scores the tests read are the library's own ([library/](../../library/README.md)).

| File | What it holds | Written by |
| --- | --- | --- |
| `features.musicxml` | endings, voices, grace notes, triplets, ties, slurs, trills, tremolos, pizz., lyrics, an overfull bar | by hand |
| `notation/*.musicxml` | one notation each that music21 leaves out: percussion, harmonics, glissando, ornaments, a2, breath, cue, fermata, pedal | `tools/make_notation_scores.mjs` |
| `kern_study.krn` | Humdrum **kern: a pickup, a spine split and merge, a tie across the bar line with a trill, a grace note, staccato and accent marks, a dynamics spine, an expansion list (A A B) | by hand, for `test/kern.test.mjs` |
