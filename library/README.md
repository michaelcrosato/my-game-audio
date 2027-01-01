# Library: famous public-domain music, played from its sheet music

**For games use the [approved list](../catalogue/README.md) and [offline handoff](../docs/GAMES.md).**
This page documents source scores for the music team.

Well-known music that is free to use, fed to the engine as the sheet music it was written in: symphonies, piano
pieces, arias, marches, folk songs and carols. Nothing here is composed for the repository. The work is done ahead of
time: each score is chosen, imported, rendered and checked once, so a game or a person can play any of them now.

```sh
npm run library                          # every piece and its numbers; rewrites the table below
npm run library -- check [ID...]         # import and arrange: each piece's length, voices, warnings and critic notes
npm run library -- render [ID...]        # render to out/library/ID.once.wav, check it, keep its numbers in library.json
npm run library -- score                 # Audiobox scores for the rendered pieces that have none, in one batch
npm run library -- page                  # out/library/index.html: a page to listen to every rendered piece
npm run library -- page --audio m4a      # the same with small AAC files (needs ffmpeg), in out/library/web/
```

A whole render takes hours: there are more than fifteen hours of music. `render --missing` renders only what has no measurement on this engine version; `--no-score` skips Audiobox,
and `score` adds it later, six pieces at a time.

## What is kept

- **`library.json`**: each piece's title, composer, year, who plays it, its group on the page (orchestra, piano and
  organ, voices, chamber, folk and carols), its score file and that file's SHA-256, where the score came from and
  under which licence, how it is imported (`import`), and what the engine made of it (`measured`: length,
  loudness, PASS or FAIL, the import's warnings and the critic's notes, the Audiobox scores of the first minute).
- **`loops.mjs`**: the loops cut from these scores and in-house editions, with the scenes they suit, and **`loops.json`**, what
  was measured of each (`npm run loops`).
- **`scores/`**: the score files (`.mxl` MusicXML, `.mid` MIDI). `tools/intake.mjs` takes page layout out of the large ones and
  proves that not a note changed: `source.sha256` is the original's hash. Three pieces play the
  songs already in `songs/` (`beethoven_moonlight`, `mozart_alla_turca`, `joplin_entertainer`).
- **No audio** (CLAUDE.md, rule 1). Renders go to `out/library/`, which git ignores.

## Where the scores come from

Every score here is CC0 or in the public domain (CLAUDE.md, rule 4), and so is every composition: each named composer
died more than 70 years ago, the traditional tunes are older still, and each work was published before 1930.

- **OpenScore Orchestra** (CC0): the full scores of symphonic movements that OpenScore's volunteers transcribed from
  public-domain editions, as the Hauptstimme corpus keeps them (github.com/MarkGotham/Hauptstimme, commit
  `8f677853`; `source.path` names the file). **OpenScore Quartets** are its string quartets, CC0 too.
- **PDMX** (CC0 entries only): the Public Domain MusicXML dataset (zenodo.org/records/15571083), scores that MuseScore
  users published as public domain. Only scores under CC0 with no licence conflict flagged are used, and only of works
  in the public domain: PDMX's own conflict check misses arrangements of copyrighted songs, so each work here was
  checked by its composer and date. `source` records the MuseScore page, the transcriber and the file's path in PDMX.
  Many are arrangements, often for piano; "Played by" says so.
- **The Mutopia Project** (public domain): engravings of public-domain editions, played from the MIDI file each piece
  comes with. `source` records the piece's page, its Mutopia version and the edition it was engraved from.

## How each one is imported

- OpenScore and Mutopia scores import as any score does (`npm run ears -- file`).
- PDMX scores import with `soundTempo`: they play at the tempo the transcriber set for MuseScore's own playback (the
  `<sound tempo>` beside each mark), not at the tempo its printed word suggests. A transcription's words can mislead:
  "Adagio" over an alla breve Ave verum, or a "Tempo di valse" the word table does not know.
- Every MusicXML import takes its D.C., D.S., To Coda and Fine jumps (since 0.16.0): a minuet returns after its trio.
- Octaves a file has wrong are put right by what the instrument can play, and `npm run library -- check ID` lists them. It
  also fails a score whose parts clash: a transcription with parts in the wrong key or out of step.
- **Wrong notes are corrected at import** (`import.transpose`), and the files stay as they came: 177 corrections in 48 scores. A
  transcription slips in three ways: a part in the wrong key, a change of crook or clef missed for a passage, an accidental lost
  in one voice. `npm run library -- check ID` lists what the critic and the proofreader (`tools/proof.mjs`) find in a score. A
  note is moved only where the score itself proves it: the voices that double it before and after have the other note, the
  chord has it too, and nobody else has the wrong one. Leave what is doubtful: most clashes are meant.
- A Mutopia MIDI file plays its repeats once: LilyPond writes repeats out only when asked. Für Elise and the first
  Gymnopédie come from complete PDMX scores for that reason; Träumerei plays its repeats once.
- A part named after a character, or in a language the preset names do not cover, gets its instrument from
  `import.instruments` (Aida's high priest Ramfis is a bass, not a tuba; Lakmé and Mallika sing their duet;
  "Violonchelos" are cellos).
- A piece for one instrument (a piano, an organ, a cello; a duet at one piano) plays its score's range of dynamics
  unstretched since 0.21.0: the concert stretch, made to match recorded orchestras, pushed Clair de lune's pianissimo
  to the floor. A piece's `adjust` (song fields set after the import) is for cases like it. The Dance of the
  Hours has one: stretched, its one loud ending left the rest 2.5 LU under its loudness.

## The pieces

"Checks" is the ears' verdict on the whole piece (PASS or FAIL); "Enjoyment / quality" is Audiobox Aesthetics on its
first minute, from 1 to 10 (its noise is about 0.1, and it likes slow, dark or solo pieces least). Every piece was rendered from
start to end, checked and scored on 0.32.0. `library.json` says which version each was measured on, and the list that
`npm run library` prints marks what an older one did.

<!-- library:index -->
| # | Piece | Composer | Year | Played by | Length | Checks | Enjoyment / quality | Source |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Symphony No. 5 in C minor, I. Allegro con brio | Ludwig van Beethoven | 1808 | orchestra | 6:10 | PASS | 7.25 / 8.01 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 2 | Symphony No. 9 in D minor, IV. Ode to Joy | Ludwig van Beethoven | 1824 | orchestra and choir | 22:45 | PASS | 6.83 / 7.84 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 3 | Symphony No. 7 in A major, II. Allegretto | Ludwig van Beethoven | 1812 | orchestra | 7:23 | PASS | 7.09 / 7.76 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 4 | Symphony No. 6 "Pastoral", I. Allegro ma non troppo | Ludwig van Beethoven | 1808 | orchestra | 9:58 | PASS | 7.18 / 7.93 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 5 | Symphony No. 3 "Eroica", I. Allegro con brio | Ludwig van Beethoven | 1804 | orchestra | 14:06 | PASS | 7.20 / 8.02 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 6 | Symphony No. 9 in D minor, II. Molto vivace | Ludwig van Beethoven | 1824 | orchestra | 14:04 | PASS | 7.29 / 8.04 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 7 | Symphony No. 1 in C minor, IV | Johannes Brahms | 1876 | orchestra | 20:56 | PASS | 7.14 / 8.07 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 8 | Brandenburg Concerto No. 3, I | Johann Sebastian Bach | 1721 | orchestra | 4:56 | PASS | 7.27 / 7.68 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 9 | Eine kleine Nachtmusik, I. Allegro | Wolfgang Amadeus Mozart | 1787 | string quartet | 6:28 | PASS | 6.81 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 10 | Symphony No. 40 in G minor, I. Molto allegro | Wolfgang Amadeus Mozart | 1788 | orchestra | 8:30 | PASS | 7.13 / 7.94 | [PDMX](https://zenodo.org/records/15571083) |
| 11 | The Marriage of Figaro: Overture | Wolfgang Amadeus Mozart | 1786 | orchestra | 5:57 | PASS | 7.09 / 7.79 | [PDMX](https://zenodo.org/records/15571083) |
| 12 | Requiem: Dies irae | Wolfgang Amadeus Mozart | 1791 | orchestra and choir | 1:55 | PASS | 7.14 / 7.59 | [PDMX](https://zenodo.org/records/15571083) |
| 13 | Requiem: Lacrimosa | Wolfgang Amadeus Mozart | 1791 | choir and piano | 3:13 | PASS | 7.25 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 14 | Piano Concerto No. 21, II. Andante | Wolfgang Amadeus Mozart | 1785 | piano and orchestra | 6:40 | PASS | 7.20 / 7.77 | [PDMX](https://zenodo.org/records/15571083) |
| 15 | The Four Seasons: Winter | Antonio Vivaldi | 1725 | violins and strings | 9:18 | PASS | 6.27 / 7.60 | [PDMX](https://zenodo.org/records/15571083) |
| 16 | The Four Seasons: Summer, III. Presto | Antonio Vivaldi | 1725 | strings | 2:52 | PASS | 6.82 / 7.73 | [PDMX](https://zenodo.org/records/15571083) |
| 17 | Canon in D | Johann Pachelbel | c. 1690 | strings and harpsichord | 5:46 | PASS | 6.71 / 7.69 | [PDMX](https://zenodo.org/records/15571083) |
| 18 | Orchestral Suite No. 3: Air | Johann Sebastian Bach | c. 1730 | string quartet | 4:52 | PASS | 6.85 / 7.69 | [PDMX](https://zenodo.org/records/15571083) |
| 19 | Jesu, Joy of Man's Desiring | Johann Sebastian Bach | 1723 | string quartet | 6:43 | PASS | 7.16 / 7.74 | [PDMX](https://zenodo.org/records/15571083) |
| 20 | Messiah: Hallelujah | George Frideric Handel | 1741 | orchestra and choir | 4:01 | PASS | 7.73 / 8.03 | [PDMX](https://zenodo.org/records/15571083) |
| 21 | Serse: Ombra mai fù (Largo) | George Frideric Handel | 1738 | voice and strings | 2:29 | PASS | 6.91 / 7.62 | [PDMX](https://zenodo.org/records/15571083) |
| 22 | William Tell: Overture | Gioachino Rossini | 1829 | orchestra | 10:15 | PASS | 6.78 / 7.88 | [PDMX](https://zenodo.org/records/15571083) |
| 23 | Danse macabre | Camille Saint-Saëns | 1874 | orchestra | 7:21 | PASS | 7.01 / 8.23 | [PDMX](https://zenodo.org/records/15571083) |
| 24 | The Carnival of the Animals: The Swan | Camille Saint-Saëns | 1886 | cello and two pianos | 2:59 | PASS | 7.25 / 7.56 | [PDMX](https://zenodo.org/records/15571083) |
| 25 | The Sorcerer's Apprentice | Paul Dukas | 1897 | orchestra | 13:31 | PASS | 7.10 / 8.06 | [PDMX](https://zenodo.org/records/15571083) |
| 26 | The Stars and Stripes Forever | John Philip Sousa | 1896 | band | 3:36 | PASS | 7.47 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 27 | Entry of the Gladiators | Julius Fučík | 1897 | band | 0:54 | PASS | 6.39 / 6.97 | [PDMX](https://zenodo.org/records/15571083) |
| 28 | La Gioconda: Dance of the Hours | Amilcare Ponchielli | 1876 | orchestra | 3:38 | PASS | 7.07 / 7.89 | [PDMX](https://zenodo.org/records/15571083) |
| 29 | Aida: Triumphal March | Giuseppe Verdi | 1871 | orchestra and choir | 12:05 | PASS | 6.72 / 7.53 | [PDMX](https://zenodo.org/records/15571083) |
| 30 | Rigoletto: La donna è mobile | Giuseppe Verdi | 1851 | tenor and orchestra | 2:08 | PASS | 7.08 / 7.86 | [PDMX](https://zenodo.org/records/15571083) |
| 31 | Turandot: Nessun dorma | Giacomo Puccini | 1926 | orchestra | 3:18 | PASS | 6.99 / 7.86 | [PDMX](https://zenodo.org/records/15571083) |
| 32 | Lakmé: Flower Duet | Léo Delibes | 1883 | orchestra | 4:51 | PASS | 6.88 / 7.20 | [PDMX](https://zenodo.org/records/15571083) |
| 33 | String Quintet in E major: Minuet | Luigi Boccherini | 1771 | string quintet | 4:04 | PASS | 6.94 / 7.76 | [PDMX](https://zenodo.org/records/15571083) |
| 34 | Radetzky March | Johann Strauss I | 1848 | winds and piano | 1:50 | PASS | 7.30 / 7.76 | [PDMX](https://zenodo.org/records/15571083) |
| 35 | Symphony No. 8 "Unfinished", I. Allegro moderato | Franz Schubert | 1822 | orchestra | 16:34 | PASS | 6.77 / 8.05 | [PDMX](https://zenodo.org/records/15571083) |
| 36 | Symphony No. 9 "From the New World", II. Largo | Antonín Dvořák | 1893 | orchestra | 12:43 | PASS | 6.45 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 37 | Ave Maria (after Bach) | Charles Gounod | 1853 | violin and piano | 2:25 | PASS | 6.76 / 7.63 | [PDMX](https://zenodo.org/records/15571083) |
| 38 | Ave Maria (Ellens dritter Gesang) | Franz Schubert | 1825 | clarinet and piano | 4:41 | PASS | 7.28 / 7.45 | [PDMX](https://zenodo.org/records/15571083) |
| 39 | Joy to the World | Lowell Mason, after Handel | 1839 | choir and orchestra | 3:25 | PASS | 6.91 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 40 | O Come, All Ye Faithful (Adeste Fideles) | John Francis Wade | c. 1743 | choir and orchestra | 1:31 | PASS | 7.26 / 7.77 | [PDMX](https://zenodo.org/records/15571083) |
| 41 | Deck the Halls | Traditional Welsh | 18th century | band | 2:00 | PASS | 6.96 / 7.53 | [PDMX](https://zenodo.org/records/15571083) |
| 42 | Jingle Bells | James Lord Pierpont | 1857 | string quartet and piano | 2:20 | PASS | 7.28 / 7.84 | [PDMX](https://zenodo.org/records/15571083) |
| 43 | Hungarian Dance No. 5 | Johannes Brahms | 1869 | piano four hands | 2:04 | PASS | 7.42 / 7.72 | [PDMX](https://zenodo.org/records/15571083) |
| 44 | Cello Suite No. 1: Prelude | Johann Sebastian Bach | c. 1720 | cello | 2:29 | PASS | 6.19 / 7.19 | [PDMX](https://zenodo.org/records/15571083) |
| 45 | Für Elise | Ludwig van Beethoven | 1810 | piano | 2:40 | PASS | 7.35 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 46 | Moonlight Sonata, I. Adagio sostenuto | Ludwig van Beethoven | 1801 | piano | 6:12 | PASS | 7.13 / 7.49 | [PDMX](https://zenodo.org/records/15571083) |
| 47 | Moonlight Sonata, III. Presto agitato | Ludwig van Beethoven | 1801 | piano | 6:25 | PASS | 6.76 / 7.58 | [PDMX](https://zenodo.org/records/15571083) |
| 48 | Rondo alla Turca | Wolfgang Amadeus Mozart | 1783 | piano | 2:06 | PASS | 7.53 / 8.19 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108) |
| 49 | Piano Sonata No. 16 in C major, I. Allegro | Wolfgang Amadeus Mozart | 1788 | piano | 4:30 | PASS | 7.27 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 50 | Twelve Variations on "Ah vous dirai-je, Maman" | Wolfgang Amadeus Mozart | 1781 | piano | 11:43 | PASS | 7.19 / 8.15 | [PDMX](https://zenodo.org/records/15571083) |
| 51 | The Well-Tempered Clavier: Prelude and Fugue in C major | Johann Sebastian Bach | 1722 | piano | 2:53 | PASS | 7.41 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 52 | Toccata and Fugue in D minor | Johann Sebastian Bach | c. 1704 | organ | 9:36 | PASS | 6.82 / 7.96 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1780) |
| 53 | Minuet in G major | Christian Petzold | 1725 | piano | 2:04 | PASS | 7.22 / 8.01 | [PDMX](https://zenodo.org/records/15571083) |
| 54 | Nocturne in E-flat major, Op. 9 No. 2 | Frédéric Chopin | 1832 | piano | 3:50 | PASS | 7.35 / 7.76 | [PDMX](https://zenodo.org/records/15571083) |
| 55 | Minute Waltz | Frédéric Chopin | 1847 | piano | 1:47 | PASS | 7.45 / 7.67 | [PDMX](https://zenodo.org/records/15571083) |
| 56 | Fantaisie-Impromptu | Frédéric Chopin | 1834 | piano | 4:56 | PASS | 6.84 / 7.45 | [PDMX](https://zenodo.org/records/15571083) |
| 57 | Prelude in E minor, Op. 28 No. 4 | Frédéric Chopin | 1839 | piano | 2:14 | PASS | 7.06 / 7.33 | [PDMX](https://zenodo.org/records/15571083) |
| 58 | Polonaise in A-flat major "Heroic" | Frédéric Chopin | 1842 | piano | 6:16 | PASS | 7.26 / 7.51 | [PDMX](https://zenodo.org/records/15571083) |
| 59 | Ballade No. 1 in G minor | Frédéric Chopin | 1835 | piano | 8:58 | PASS | 7.44 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 60 | Revolutionary Étude | Frédéric Chopin | 1831 | piano | 2:11 | PASS | 6.25 / 7.18 | [PDMX](https://zenodo.org/records/15571083) |
| 61 | Piano Sonata No. 2: Funeral March | Frédéric Chopin | 1837 | piano | 4:08 | PASS | 7.53 / 7.79 | [PDMX](https://zenodo.org/records/15571083) |
| 62 | Suite bergamasque: Clair de lune | Claude Debussy | 1905 | piano | 4:03 | PASS | 7.36 / 7.88 | [PDMX](https://zenodo.org/records/15571083) |
| 63 | Arabesque No. 1 | Claude Debussy | 1891 | piano | 3:53 | PASS | 7.45 / 7.58 | [PDMX](https://zenodo.org/records/15571083) |
| 64 | The Girl with the Flaxen Hair | Claude Debussy | 1910 | piano | 2:09 | PASS | 7.49 / 7.80 | [PDMX](https://zenodo.org/records/15571083) |
| 65 | Gymnopédie No. 1 | Erik Satie | 1888 | piano | 3:00 | PASS | 7.04 / 7.88 | [PDMX](https://zenodo.org/records/15571083) |
| 66 | Gnossienne No. 1 | Erik Satie | 1890 | piano | 2:36 | PASS | 6.86 / 7.50 | [PDMX](https://zenodo.org/records/15571083) |
| 67 | The Entertainer | Scott Joplin | 1902 | piano | 4:17 | PASS | 7.67 / 8.20 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=263) |
| 68 | Maple Leaf Rag | Scott Joplin | 1899 | piano | 2:33 | PASS | 7.43 / 7.69 | [PDMX](https://zenodo.org/records/15571083) |
| 69 | Kinderszenen: Träumerei | Robert Schumann | 1838 | piano | 2:06 | PASS | 7.17 / 7.78 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=504) |
| 70 | Liebestraum No. 3 | Franz Liszt | 1850 | piano | 4:07 | PASS | 7.50 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 71 | La campanella | Franz Liszt | 1851 | piano | 4:19 | PASS | 7.05 / 8.09 | [PDMX](https://zenodo.org/records/15571083) |
| 72 | Prelude in C-sharp minor | Sergei Rachmaninoff | 1892 | piano | 3:12 | PASS | 7.34 / 7.98 | [PDMX](https://zenodo.org/records/15571083) |
| 73 | Peer Gynt: In the Hall of the Mountain King | Edvard Grieg | 1875 | piano | 2:42 | PASS | 6.09 / 7.72 | [PDMX](https://zenodo.org/records/15571083) |
| 74 | The Nutcracker: Dance of the Sugar Plum Fairy | Pyotr Ilyich Tchaikovsky | 1892 | piano | 1:51 | PASS | 7.57 / 8.03 | [PDMX](https://zenodo.org/records/15571083) |
| 75 | The Nutcracker: Waltz of the Flowers | Pyotr Ilyich Tchaikovsky | 1892 | piano | 7:48 | PASS | 6.94 / 7.33 | [PDMX](https://zenodo.org/records/15571083) |
| 76 | Swan Lake: Theme | Pyotr Ilyich Tchaikovsky | 1876 | piano | 1:21 | PASS | 7.35 / 8.15 | [PDMX](https://zenodo.org/records/15571083) |
| 77 | Orpheus in the Underworld: Can-can | Jacques Offenbach | 1858 | piano | 2:15 | PASS | 7.39 / 8.18 | [PDMX](https://zenodo.org/records/15571083) |
| 78 | Die Walküre: Ride of the Valkyries | Richard Wagner | 1856 | piano | 5:29 | PASS | 6.23 / 6.99 | [PDMX](https://zenodo.org/records/15571083) |
| 79 | A Midsummer Night's Dream: Wedding March | Felix Mendelssohn | 1842 | piano | 4:59 | PASS | 7.47 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 80 | Pomp and Circumstance March No. 1 | Edward Elgar | 1901 | piano and choir | 6:49 | PASS | 7.34 / 7.78 | [PDMX](https://zenodo.org/records/15571083) |
| 81 | Enigma Variations: Nimrod | Edward Elgar | 1899 | piano | 2:42 | PASS | 7.52 / 7.84 | [PDMX](https://zenodo.org/records/15571083) |
| 82 | The Blue Danube | Johann Strauss II | 1866 | piano | 13:15 | PASS | 7.12 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 83 | Carmen: Overture | Georges Bizet | 1875 | piano | 2:26 | PASS | 7.47 / 8.05 | [PDMX](https://zenodo.org/records/15571083) |
| 84 | Flight of the Bumblebee | Nikolai Rimsky-Korsakov | 1900 | piano | 1:29 | PASS | 6.25 / 7.35 | [PDMX](https://zenodo.org/records/15571083) |
| 85 | Ständchen (Serenade), arranged by Liszt | Franz Schubert | 1828 | piano | 5:18 | PASS | 7.59 / 7.66 | [PDMX](https://zenodo.org/records/15571083) |
| 86 | Gianni Schicchi: O mio babbino caro | Giacomo Puccini | 1918 | piano | 2:37 | PASS | 7.39 / 7.60 | [PDMX](https://zenodo.org/records/15571083) |
| 87 | Má vlast: The Moldau | Bedřich Smetana | 1874 | piano | 4:46 | PASS | 7.52 / 7.92 | [PDMX](https://zenodo.org/records/15571083) |
| 88 | Greensleeves | Traditional English | 16th century | piano duet | 3:34 | PASS | 7.24 / 8.13 | [PDMX](https://zenodo.org/records/15571083) |
| 89 | Amazing Grace | Traditional American | 1835 | piano | 2:50 | PASS | 7.47 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 90 | Scarborough Fair | Traditional English | medieval | piano | 2:35 | PASS | 7.46 / 7.94 | [PDMX](https://zenodo.org/records/15571083) |
| 91 | Londonderry Air (Danny Boy) | Traditional Irish | 1855 | piano | 1:12 | PASS | 7.47 / 7.61 | [PDMX](https://zenodo.org/records/15571083) |
| 92 | Auld Lang Syne | Traditional Scottish | 1788 | piano | 0:36 | PASS | 7.06 / 7.73 | [PDMX](https://zenodo.org/records/15571083) |
| 93 | When the Saints Go Marching In | Traditional American | c. 1900 | piano | 0:44 | PASS | 7.07 / 7.79 | [PDMX](https://zenodo.org/records/15571083) |
| 94 | Silent Night | Franz Xaver Gruber | 1818 | piano | 1:25 | PASS | 7.44 / 7.84 | [PDMX](https://zenodo.org/records/15571083) |
| 95 | We Wish You a Merry Christmas | Traditional English | 16th century | piano | 1:10 | PASS | 7.45 / 8.07 | [PDMX](https://zenodo.org/records/15571083) |
| 96 | O Holy Night | Adolphe Adam | 1847 | piano | 4:10 | PASS | 7.40 / 7.90 | [PDMX](https://zenodo.org/records/15571083) |
| 97 | The First Noel | Traditional English | 1823 | violin and piano | 1:55 | PASS | 7.40 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 98 | 'O sole mio | Eduardo di Capua | 1898 | piano and voices | 2:17 | PASS | 7.12 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 99 | What Shall We Do with the Drunken Sailor | Traditional sea shanty | 19th century | piano | 1:02 | PASS | 5.99 / 6.78 | [PDMX](https://zenodo.org/records/15571083) |
| 100 | Korobeiniki | Traditional Russian | 1861 | accordion and clarinet | 1:07 | PASS | 7.11 / 7.94 | [PDMX](https://zenodo.org/records/15571083) |
| 101 | String Quartet No. 12 "American", I. Allegro ma non troppo | Antonín Dvořák | 1893 | string quartet | 10:56 | PASS | 7.17 / 8.00 | [OpenScore Quartets](https://github.com/OpenScore/StringQuartets) |
| 102 | String Quartet No. 14 "Death and the Maiden", I. Allegro | Franz Schubert | 1824 | string quartet | 15:12 | PASS | 6.24 / 7.83 | [OpenScore Quartets](https://github.com/OpenScore/StringQuartets) |
| 103 | String Quartet No. 14 "Death and the Maiden", IV. Presto | Franz Schubert | 1824 | string quartet | 8:40 | PASS | 6.95 / 7.99 | [OpenScore Quartets](https://github.com/OpenScore/StringQuartets) |
| 104 | String Quartet No. 2, III. Notturno | Alexander Borodin | 1881 | string quartet | 8:35 | PASS | 6.83 / 7.23 | [OpenScore Quartets](https://github.com/OpenScore/StringQuartets) |
| 105 | String Quartet Op. 76 No. 3 "Emperor", II. Poco adagio | Joseph Haydn | 1797 | string quartet | 6:33 | PASS | 6.49 / 7.52 | [OpenScore Quartets](https://github.com/OpenScore/StringQuartets) |
| 106 | Symphony No. 41 "Jupiter", I. Allegro vivace | Wolfgang Amadeus Mozart | 1788 | orchestra | 11:42 | PASS | 7.13 / 7.90 | [PDMX](https://zenodo.org/records/15571083) |
| 107 | Capriccio espagnol: Alborada | Nikolai Rimsky-Korsakov | 1887 | orchestra | 1:15 | PASS | 6.90 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 108 | Capriccio espagnol: Fandango asturiano | Nikolai Rimsky-Korsakov | 1887 | orchestra | 3:28 | PASS | 7.26 / 7.95 | [PDMX](https://zenodo.org/records/15571083) |
| 109 | Concerto for Two Violins in D minor, I. Vivace | Johann Sebastian Bach | c. 1730 | two violins and strings | 3:35 | PASS | 7.11 / 7.70 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=3) |
| 110 | Harpsichord Concerto in D minor, I. Allegro | Johann Sebastian Bach | c. 1738 | harpsichord and strings | 6:25 | PASS | 6.79 / 7.72 | [PDMX](https://zenodo.org/records/15571083) |
| 111 | The Planets, Op. 32: IV. Jupiter, the Bringer of Jollity | Gustav Holst | 1916 | orchestra | 7:20 | PASS | 7.21 / 7.73 | [PDMX](https://zenodo.org/records/15571083) |
| 112 | The Planets, Op. 32: III. Mercury, the Winged Messenger | Gustav Holst | 1916 | orchestra | 3:45 | PASS | 6.98 / 7.83 | [PDMX](https://zenodo.org/records/15571083) |
| 113 | Pictures at an Exhibition (orch. Ravel): Promenade (opening) | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 1:14 | PASS | 7.18 / 7.87 | [PDMX](https://zenodo.org/records/15571083) |
| 114 | Pictures at an Exhibition (orch. Ravel): The Old Castle | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 5:29 | PASS | 5.88 / 7.46 | [PDMX](https://zenodo.org/records/15571083) |
| 115 | Pictures at an Exhibition (orch. Ravel): Bydlo (the ox-cart) | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 1:46 | PASS | 6.64 / 7.48 | [PDMX](https://zenodo.org/records/15571083) |
| 116 | Pictures at an Exhibition (orch. Ravel): Ballet of the Unhatched Chicks | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 1:15 | PASS | 6.86 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 117 | Pictures at an Exhibition (orch. Ravel): Catacombs | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 1:32 | PASS | 5.52 / 7.68 | [PDMX](https://zenodo.org/records/15571083) |
| 118 | Pictures at an Exhibition (orch. Ravel): The Hut on Hen's Legs (Baba Yaga) | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 3:37 | PASS | 7.33 / 7.83 | [PDMX](https://zenodo.org/records/15571083) |
| 119 | Pictures at an Exhibition (orch. Ravel): The Great Gate of Kiev | Modest Mussorgsky | 1874, orch. 1922 | orchestra | 5:58 | PASS | 7.00 / 7.80 | [PDMX](https://zenodo.org/records/15571083) |
| 120 | The Nutcracker, Op. 71a: March | Pyotr Ilyich Tchaikovsky | 1892 | orchestra | 2:47 | PASS | 6.61 / 7.62 | [PDMX](https://zenodo.org/records/15571083) |
| 121 | The Nutcracker, Op. 71a: Dance of the Sugar Plum Fairy | Pyotr Ilyich Tchaikovsky | 1892 | orchestra | 2:21 | PASS | 7.11 / 8.01 | [PDMX](https://zenodo.org/records/15571083) |
| 122 | The Nutcracker, Op. 71a: Dance of the Reed Pipes | Pyotr Ilyich Tchaikovsky | 1892 | orchestra | 2:38 | PASS | 7.41 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 123 | Swan Lake, Op. 20: Dance of the Little Swans | Pyotr Ilyich Tchaikovsky | 1876 | orchestra | 1:36 | PASS | 7.65 / 7.97 | [PDMX](https://zenodo.org/records/15571083) |
| 124 | Swan Lake, Op. 20: Scene (the swan theme), for concert band | Pyotr Ilyich Tchaikovsky | 1876 | wind band | 3:05 | PASS | 7.51 / 8.23 | [PDMX](https://zenodo.org/records/15571083) |
| 125 | The Nutcracker, Op. 71: Waltz of the Snowflakes | Pyotr Ilyich Tchaikovsky | 1892 | orchestra | 6:30 | PASS | 6.91 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 126 | Symphony No. 4, IV. Allegro con fuoco | Pyotr Ilyich Tchaikovsky | 1878 | orchestra | 7:51 | PASS | 6.89 / 7.63 | [PDMX](https://zenodo.org/records/15571083) |
| 127 | Romeo and Juliet, Fantasy Overture | Pyotr Ilyich Tchaikovsky | 1880 | orchestra | 18:29 | PASS | 6.34 / 7.66 | [PDMX](https://zenodo.org/records/15571083) |
| 128 | The Nutcracker, Op. 71: Children's Galop and Entrance of the Parents | Pyotr Ilyich Tchaikovsky | 1892 | orchestra | 2:15 | PASS | 7.26 / 7.78 | [PDMX](https://zenodo.org/records/15571083) |
| 129 | Symphony No. 9 "From the New World", III. Molto vivace | Antonín Dvořák | 1893 | orchestra | 7:11 | PASS | 7.41 / 8.06 | [PDMX](https://zenodo.org/records/15571083) |
| 130 | Symphony No. 9 "From the New World", IV. Allegro con fuoco | Antonín Dvořák | 1893 | orchestra | 11:47 | PASS | 7.35 / 7.83 | [PDMX](https://zenodo.org/records/15571083) |
| 131 | Symphony No. 8, I. Allegro con brio | Antonín Dvořák | 1889 | orchestra | 9:17 | PASS | 7.01 / 7.87 | [PDMX](https://zenodo.org/records/15571083) |
| 132 | Symphony No. 3 "Eroica", Op. 55: II. Marcia funebre. Adagio assai | Ludwig van Beethoven | 1804 | orchestra | 12:27 | PASS | 7.01 / 7.93 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 133 | Symphony No. 3 "Eroica", Op. 55: III. Scherzo. Allegro vivace – Trio | Ludwig van Beethoven | 1804 | orchestra | 5:38 | PASS | 6.94 / 7.93 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 134 | Symphony No. 3 "Eroica", Op. 55: IV. Finale. Allegro molto | Ludwig van Beethoven | 1804 | orchestra | 8:57 | PASS | 7.29 / 8.11 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 135 | Symphony No. 5, Op. 67: II. Andante con moto | Ludwig van Beethoven | 1808 | orchestra | 8:04 | PASS | 7.33 / 8.01 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 136 | Symphony No. 5, Op. 67: III. Scherzo. Allegro - Trio | Ludwig van Beethoven | 1808 | orchestra | 4:14 | PASS | 7.29 / 7.98 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 137 | Symphony No. 5, Op. 67: IV. Allegro | Ludwig van Beethoven | 1808 | orchestra | 11:55 | PASS | 7.02 / 7.55 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 138 | Symphony No. 6 "Pastoral", Op. 68: III. Lustiges Zusammensein der Landleute. Allegro | Ludwig van Beethoven | 1808 | orchestra | 5:09 | PASS | 7.23 / 8.06 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 139 | Symphony No. 6 "Pastoral", Op. 68: IV. Gewitter. Sturm. Allegro | Ludwig van Beethoven | 1808 | orchestra | 3:57 | PASS | 6.80 / 7.80 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 140 | Symphony No. 6 "Pastoral", Op. 68: V. Hirtengesang. Frohe und dankbare Gefühle nach dem Sturm. Allegretto | Ludwig van Beethoven | 1808 | orchestra | 8:53 | PASS | 7.08 / 7.88 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 141 | Symphony No. 7, Op. 92: I. Poco sostenuto - Vivace | Ludwig van Beethoven | 1812 | orchestra | 13:21 | PASS | 7.15 / 7.96 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 142 | Symphony No. 7, Op. 92: III. Presto | Ludwig van Beethoven | 1812 | orchestra | 7:55 | PASS | 7.28 / 8.00 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 143 | Symphony No. 7, Op. 92: IV. Allegro con brio | Ludwig van Beethoven | 1812 | orchestra | 8:59 | PASS | 7.30 / 7.74 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 144 | Symphony No. 8, Op. 93: II. Allegretto scherzando | Ludwig van Beethoven | 1812 | orchestra | 3:45 | PASS | 7.56 / 8.07 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 145 | Symphony No. 9, Op. 125: I. Allegro ma non troppo, un poco maestoso | Ludwig van Beethoven | 1824 | orchestra | 12:31 | PASS | 6.82 / 7.94 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 146 | Egmont: Overture | Ludwig van Beethoven | 1810 | orchestra | 8:04 | PASS | 7.15 / 7.88 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=547) |
| 147 | Coriolan Overture | Ludwig van Beethoven | 1807 | orchestra | 8:26 | PASS | 7.29 / 8.07 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=57) |
| 148 | Symphony No. 1, Op. 68: I. Un poco sostenuto - Allegro | Johannes Brahms | 1876 | orchestra | 15:26 | PASS | 6.96 / 7.84 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 149 | Symphony No. 3 in F major, III. Poco allegretto | Johannes Brahms | 1883 | orchestra | 5:55 | PASS | 7.34 / 7.70 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 150 | Symphony No. 4, Op. 98: I. Allegro non troppo | Johannes Brahms | 1885 | orchestra | 12:18 | PASS | 7.17 / 7.88 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 151 | Symphony No. 4, Op. 98: III. Allegro giocoso | Johannes Brahms | 1885 | orchestra | 5:55 | PASS | 7.30 / 7.96 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 152 | Symphony No. 4, Op. 98: IV. Allegro energico e passionato | Johannes Brahms | 1885 | orchestra | 9:40 | PASS | 7.09 / 7.72 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 153 | Symphony No. 2, Op. 73: IV. Allegro con spirito | Johannes Brahms | 1877 | orchestra | 8:47 | PASS | 6.96 / 7.83 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 154 | In the Steppes of Central Asia | Alexander Borodin | 1880 | orchestra | 7:04 | PASS | 5.52 / 7.60 | [PDMX](https://zenodo.org/records/15571083) |
| 155 | Symphony No. 104 "London": I. Adagio - Allegro | Joseph Haydn | 1795 | orchestra | 7:00 | PASS | 6.88 / 7.90 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 156 | Symphony No. 25 in G minor, I. Allegro con brio | Wolfgang Amadeus Mozart | 1773 | orchestra | 10:58 | PASS | 7.22 / 7.74 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1380) |
| 157 | Symphony No. 40, III. Menuetto: Allegretto | Wolfgang Amadeus Mozart | 1788 | orchestra | 5:06 | PASS | 7.40 / 7.93 | [PDMX](https://zenodo.org/records/15571083) |
| 158 | Symphony No. 40, IV. Finale: Allegro assai | Wolfgang Amadeus Mozart | 1788 | orchestra | 9:07 | PASS | 7.36 / 7.91 | [PDMX](https://zenodo.org/records/15571083) |
| 159 | The Magic Flute: Overture | Wolfgang Amadeus Mozart | 1791 | orchestra | 5:24 | PASS | 6.44 / 7.80 | [PDMX](https://zenodo.org/records/15571083) |
| 160 | The Magic Flute: The Queen of the Night's aria | Wolfgang Amadeus Mozart | 1791 | soprano and orchestra | 3:22 | PASS | 7.28 / 7.87 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=266) |
| 161 | Don Giovanni: the Commendatore scene | Wolfgang Amadeus Mozart | 1787 | three basses and orchestra | 7:37 | PASS | 6.34 / 7.41 | [PDMX](https://zenodo.org/records/15571083) |
| 162 | Requiem, K. 626: Confutatis | Wolfgang Amadeus Mozart | 1791 | choir and orchestra | 2:40 | PASS | 6.94 / 7.42 | [PDMX](https://zenodo.org/records/15571083) |
| 163 | Requiem, K. 626: Lacrimosa, with orchestra | Wolfgang Amadeus Mozart | 1791 | choir and orchestra | 3:40 | PASS | 7.26 / 7.90 | [PDMX](https://zenodo.org/records/15571083) |
| 164 | Requiem, K. 626: Rex tremendae | Wolfgang Amadeus Mozart | 1791 | choir and orchestra | 2:35 | PASS | 7.41 / 7.80 | [PDMX](https://zenodo.org/records/15571083) |
| 165 | German Dance, K. 605 No. 3 "Sleigh Ride" | Wolfgang Amadeus Mozart | 1791 | orchestra | 4:01 | PASS | 7.03 / 7.86 | [PDMX](https://zenodo.org/records/15571083) |
| 166 | The Magic Flute: March of the Priests | Wolfgang Amadeus Mozart | 1791 | orchestra | 1:47 | PASS | 7.16 / 7.77 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=260) |
| 167 | The Barber of Seville: Overture | Gioachino Rossini | 1816 | orchestra | 7:37 | PASS | 7.14 / 8.12 | [PDMX](https://zenodo.org/records/15571083) |
| 168 | La gazza ladra: Overture (shortened) | Gioachino Rossini | 1817 | wind band | 6:53 | PASS | 6.66 / 7.65 | [PDMX](https://zenodo.org/records/15571083) |
| 169 | Carmen: Prélude (with the Toreador theme) | Georges Bizet | 1875 | orchestra | 2:03 | PASS | 7.47 / 7.77 | [PDMX](https://zenodo.org/records/15571083) |
| 170 | Carmen: Habanera, with chorus and orchestra | Georges Bizet | 1875 | mezzo-soprano, choir and orchestra | 3:29 | PASS | 7.09 / 7.87 | [PDMX](https://zenodo.org/records/15571083) |
| 171 | Das Rheingold: Prelude | Richard Wagner | 1854 | orchestra | 4:42 | PASS | 4.14 / 6.95 | [PDMX](https://zenodo.org/records/15571083) |
| 172 | Tannhäuser: Overture, opening (52 bars) | Richard Wagner | 1845 | orchestra | 3:11 | PASS | 7.05 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 173 | The Blue Danube (An der schönen blauen Donau), Op. 314 | Johann Strauss II | 1867 | orchestra | 9:09 | PASS | 6.55 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 174 | Künstlerleben (Artist's Life), Op. 316 | Johann Strauss II | 1867 | orchestra | 12:10 | PASS | 7.21 / 7.83 | [PDMX](https://zenodo.org/records/15571083) |
| 175 | Sylvia: Pizzicato | Léo Delibes | 1876 | orchestra | 1:48 | PASS | 7.01 / 8.12 | [PDMX](https://zenodo.org/records/15571083) |
| 176 | Orpheus in the Underworld: Can-can, for five instruments | Jacques Offenbach | 1858 | five instruments | 1:17 | PASS | 7.33 / 7.88 | [PDMX](https://zenodo.org/records/15571083) |
| 177 | The Pirates of Penzance: the Pirate King's song | Arthur Sullivan | 1879 | baritone, choir and orchestra | 2:22 | PASS | 7.43 / 7.88 | [PDMX](https://zenodo.org/records/15571083) |
| 178 | The Pirates of Penzance: the Major-General's song | Arthur Sullivan | 1879 | baritone, choir and orchestra | 3:25 | PASS | 7.14 / 7.61 | [PDMX](https://zenodo.org/records/15571083) |
| 179 | Messa da Requiem: Sanctus | Giuseppe Verdi | 1874 | choir and orchestra | 2:39 | PASS | 6.99 / 7.59 | [PDMX](https://zenodo.org/records/15571083) |
| 180 | Peer Gynt: Anitra's Dance | Edvard Grieg | 1875 | strings and triangle | 1:49 | PASS | 7.44 / 7.94 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=281) |
| 181 | Peer Gynt: Åse's Death | Edvard Grieg | 1875 | strings | 3:40 | PASS | 7.09 / 7.79 | [Mutopia Project](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=247) |
| 182 | Entry March of the Boyars | Johan Halvorsen | 1893 | wind band | 4:27 | PASS | 6.38 / 7.39 | [PDMX](https://zenodo.org/records/15571083) |
| 183 | Csárdás | Vittorio Monti | 1904 | violin and orchestra | 3:40 | PASS | 7.39 / 8.00 | [PDMX](https://zenodo.org/records/15571083) |
| 184 | Pavane, Op. 50 | Gabriel Fauré | 1887 | orchestra | 5:22 | PASS | 7.05 / 8.06 | [PDMX](https://zenodo.org/records/15571083) |
| 185 | Pavane pour une infante défunte | Maurice Ravel | 1910 | orchestra | 6:58 | PASS | 5.75 / 7.49 | [PDMX](https://zenodo.org/records/15571083) |
| 186 | The Carnival of the Animals: Aquarium (original scoring) | Camille Saint-Saëns | 1886 | flute, celesta, two pianos and strings | 2:10 | PASS | 6.73 / 7.81 | [PDMX](https://zenodo.org/records/15571083) |
| 187 | Symphony No. 5, IV. Adagietto | Gustav Mahler | 1902 | strings and harp | 7:50 | PASS | 7.41 / 8.09 | [PDMX](https://zenodo.org/records/15571083) |
| 188 | The Banks of Green Willow | George Butterworth | 1913 | orchestra | 5:22 | PASS | 7.15 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 189 | Tarantella | Italian traditional | traditional | wind band | 1:34 | PASS | 6.59 / 7.34 | [PDMX](https://zenodo.org/records/15571083) |
| 190 | Scotland the Brave | Scottish traditional | 1911 | orchestra | 3:38 | PASS | 7.24 / 7.91 | [PDMX](https://zenodo.org/records/15571083) |
| 191 | La Marseillaise | Claude Joseph Rouget de Lisle | 1792, arr. 1830 | wind band | 5:57 | PASS | 7.38 / 7.85 | [PDMX](https://zenodo.org/records/15571083) |
| 192 | We Three Kings | John Henry Hopkins Jr. | 1857 | orchestra | 4:15 | PASS | 6.65 / 7.59 | [PDMX](https://zenodo.org/records/15571083) |
| 193 | Brandenburg Concerto No. 2 | Johann Sebastian Bach | 1721 | orchestra | 8:33 | PASS | 6.68 / 7.47 | [PDMX](https://zenodo.org/records/15571083) |
| 194 | Brandenburg Concerto No. 3, BWV 1048: III. Allegro | Johann Sebastian Bach | 1721 | strings and harpsichord | 4:30 | PASS | 7.10 / 7.74 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 195 | Brandenburg Concerto No. 4, BWV 1049: I. Allegro | Johann Sebastian Bach | 1721 | orchestra | 6:39 | PASS | 7.23 / 7.96 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 196 | Brandenburg Concerto No. 4, BWV 1049: III. Presto | Johann Sebastian Bach | 1721 | orchestra | 4:20 | PASS | 7.23 / 7.79 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 197 | Mass in B minor: Gloria in excelsis | Johann Sebastian Bach | 1749 | choir and orchestra | 4:51 | PASS | 7.33 / 7.72 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
| 198 | The Four Seasons: Spring, I. Allegro | Antonio Vivaldi | 1725 | violin and strings | 3:14 | PASS | 6.71 / 7.80 | [PDMX](https://zenodo.org/records/15571083) |
| 199 | The Four Seasons: Spring, III. Danza pastorale | Antonio Vivaldi | 1725 | violin and strings | 4:19 | PASS | 6.82 / 7.54 | [PDMX](https://zenodo.org/records/15571083) |
| 200 | The Four Seasons: Summer, I. Allegro non molto | Antonio Vivaldi | 1725 | violin and strings | 5:33 | PASS | 7.45 / 8.05 | [PDMX](https://zenodo.org/records/15571083) |
| 201 | The Four Seasons: Autumn, I. Allegro | Antonio Vivaldi | 1725 | violin and strings | 5:00 | PASS | 6.80 / 7.68 | [PDMX](https://zenodo.org/records/15571083) |
| 202 | The Four Seasons: Autumn, III. The hunt | Antonio Vivaldi | 1725 | violin and strings | 3:22 | PASS | 7.02 / 7.69 | [PDMX](https://zenodo.org/records/15571083) |
| 203 | Concerto for Four Violins in B minor, RV 580 | Antonio Vivaldi | 1711 | four violins and strings | 9:53 | PASS | 7.46 / 7.99 | [PDMX](https://zenodo.org/records/15571083) |
| 204 | Zadok the Priest, HWV 258 | George Frideric Handel | 1727 | choir and orchestra | 5:09 | PASS | 6.45 / 7.92 | [PDMX](https://zenodo.org/records/15571083) |
| 205 | Music for the Royal Fireworks: La Réjouissance | George Frideric Handel | 1749 | orchestra | 1:47 | PASS | 6.84 / 7.60 | [PDMX](https://zenodo.org/records/15571083) |
| 206 | Judas Maccabaeus: See, the conqu'ring hero comes | George Frideric Handel | 1747 | choir and orchestra | 2:59 | PASS | 7.22 / 7.67 | [PDMX](https://zenodo.org/records/15571083) |
| 207 | Dido and Aeneas: Echo Dance of the Furies | Henry Purcell | 1689 | strings and harpsichord | 1:11 | PASS | 6.93 / 7.51 | [PDMX](https://zenodo.org/records/15571083) |
| 208 | Dido and Aeneas: The Witches' Dance | Henry Purcell | 1689 | strings and harpsichord | 1:53 | PASS | 7.08 / 7.67 | [PDMX](https://zenodo.org/records/15571083) |
| 209 | Dido and Aeneas: Dido's Lament | Henry Purcell | 1689 | soprano and strings | 4:04 | PASS | 6.02 / 7.39 | [PDMX](https://zenodo.org/records/15571083) |
| 210 | Dido and Aeneas: The Sailors' Dance | Henry Purcell | 1689 | strings and harpsichord | 0:55 | PASS | 7.05 / 7.72 | [PDMX](https://zenodo.org/records/15571083) |
| 211 | Symphony No. 5, D. 485: I. Allegro | Franz Schubert | 1816 | orchestra | 7:35 | PASS | 7.01 / 7.91 | [OpenScore Orchestra](https://github.com/MarkGotham/Hauptstimme) |
<!-- /library:index -->
