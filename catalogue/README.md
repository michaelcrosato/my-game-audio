# Choose finished game music

**Pick by ID.** Use a listed score and credit unchanged in at least one suitable scene. Other scenes can be off.
If nothing fits, report **MUSIC GAP** with a reason for review. Never write, arrange, slice or retime music for a game.

Only **night-run** (race, `push`) and **pit-lane** (garage, `groove`) loop. Prepare early. Keep effects only if late.
Every other ID streams once with `loop: false`. Switch songs with `music()`. Start at the beginning. No skips, alternate cues or stingers.

Offline pack → join `engine.html.txt`, one `scores/ID.html.txt` per choice, then `player.html.txt` inside the game.
Checkout → `node tools/arrange.mjs --inline pit-lane night-run` writes `out/arrangements/music.html`. Replace the IDs with your picks.

Revision `d8aa4e5e8c62a5e165985e08d96193f19b8cf308df82810b32f1cec5af27d21d` · [JSON, full credits, controls and SHA-256](index.json)

## Race

Keep revs and tire slip clear. Use engine only before readiness or when driving by ear.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `night-run` | loop · 0:23 · push | high · Rising runs over a breakbeat | Leave push down until a late surge. Engine only if late. |
| `beethoven-moonlight-iii` | once · 6:21 | high · Fast climbing piano and sharp accents | Try for qualifying. The piano demands attention. |
| `chopin-revolutionary-etude` | once · 2:07 | high · Forceful chords and cascading piano | Rival reveal or tense montage. The accents can cover a countdown. |
| `summer-bows` | once · 2:47 | high · Rapid, separately bowed strings | Storm chase or showdown. The theatrical sound may distract in a simulation. |

## Garage / menu

Leave space for clicks, previews and instructions.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `pit-lane` | loop · 0:52 · groove | medium · Relaxed piano and soft bass | Lower groove for spoken setup instructions. |
| `bach-minuet-in-g` | once · 2:00 | medium · Measured, lilting keyboard melody | Better for a calm selection screen than a high-stakes timer. |
| `satie-gymnopedie-1` | once · 2:56 | low · Spacious piano chords | Reflective results. May drain energy after a win. |
| `joplin-maple-leaf-rag` | once · 2:29 | high · Syncopated ragtime piano | Playful score tally. Can clash with serious results. |

## Fight

Use a one-shot for an entrance or set piece. There is no continuous fight loop yet.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `beethoven-moonlight-iii` | once · 6:21 | high · Fast climbing piano and sharp accents | Try for qualifying. The piano demands attention. |
| `chopin-revolutionary-etude` | once · 2:07 | high · Forceful chords and cascading piano | Rival reveal or tense montage. The accents can cover a countdown. |
| `summer-bows` | once · 2:47 | high · Rapid, separately bowed strings | Storm chase or showdown. The theatrical sound may distract in a simulation. |
| `beethoven-symphony-5-i` | once · 6:06 | high · A sudden orchestral motif with long holds | Better for a dramatic entrance than continuous combat. |
| `mozart-requiem-dies-irae` | once · 1:51 | high · Massed voices and urgent orchestral attacks | Heavy, ominous and likely to mask dialogue. |

## Exploration

Leave stretches of ambience between performances.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `bach-cello-suite-1` | once · 2:25 | medium · Rolling solo cello figure | Try for steady movement. The exposed line is prominent. |
| `greensleeves` | once · 3:30 | low · Light, ringing melody | Try for a town or pastoral scene. Avoid tense pursuit. |
| `moonlight-phrased` | once · 6:14 | low · Dark, measured piano triplets | A long reflective scene. Leave the quiet ending intact. |

## Puzzle

Try a whole solve with music off before keeping a persistent pulse.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `bach-minuet-in-g` | once · 2:00 | medium · Measured, lilting keyboard melody | Better for a calm selection screen than a high-stakes timer. |
| `tchaikovsky-sugar-plum-fairy` | once · 1:47 | low · Spare, tiptoeing piano chords | Good for curiosity. Avoid competing with pitched clues. |
| `mozart-sonata-k545-i` | once · 4:25 | medium · Bright melody over moving piano figures | Active problem-solving. Try silence for reading. |

## Results

Match the outcome. Leave announcements and short finish calls clear.

| ID | Mode · time · layer | Opening | When to use or hold back |
| --- | --- | --- | --- |
| `satie-gymnopedie-1` | once · 2:56 | low · Spacious piano chords | Reflective results. May drain energy after a win. |
| `moonlight-phrased` | once · 6:14 | low · Dark, measured piano triplets | A long reflective scene. Leave the quiet ending intact. |
| `joplin-maple-leaf-rag` | once · 2:29 | high · Syncopated ragtime piano | Playful score tally. Can clash with serious results. |
| `strauss-radetzky-march` | once · 2:18 | high · Bold, clipped march chords | Try for a parade or victory lap. Too assertive under speech. |
| `elgar-nimrod` | once · 2:37 | low · Soft chords and a gradual rise | Reflective ceremony. Give it time to develop. |

## All 104 approved scores

Times cover the written form before tails. Opening counts include chord tones and drums in the first eight seconds.
Energy, scene fit and cautions are suggestions. Untested means there is no recommendation or device measurement here.
Leave the base layer alone. Named layers take levels from 0 to 1. Test against the game with music on and off.

| ID | Work · composer | Mode · time · layer | Opening · starts in 8 s | Scenes · energy | Compact bytes |
| --- | --- | --- | --- | --- | ---: |
| `night-run` | [Night Run (Moonlight Sonata, III. Presto agitato)](https://musescore.com/user/29404695/scores/5221671) · Ludwig van Beethoven | loop · 0:23 · push | Rising runs over a breakbeat · 286 | racing · high | 9670 |
| `pit-lane` | [Pit Lane (The Well-Tempered Clavier: Prelude and Fugue in C major)](https://musescore.com/opengoldberg/scores/719631) · Johann Sebastian Bach | loop · 0:52 · groove | Relaxed piano and soft bass · 85 | menu · medium | 6631 |
| `o-sole-mio` | ['O sole mio](https://musescore.com/user/3099636/scores/1968771) · Eduardo di Capua | once · 2:13 | piano · 36 | untested | 13435 |
| `mendelssohn-wedding-march` | [A Midsummer Night's Dream: Wedding March](https://musescore.com/user/31201244/scores/6038688) · Felix Mendelssohn | once · 4:42 | piano · 64 | untested | 21194 |
| `verdi-aida-triumphal-march` | [Aida: Triumphal March](https://musescore.com/user/1680641/scores/6031714) · Giuseppe Verdi | once · 11:59 | trumpet · 54 | untested | 350472 |
| `amazing-grace` | [Amazing Grace](https://musescore.com/user/11652586/scores/4460386) · Traditional American | once · 2:46 | piano · 23 | untested | 10357 |
| `debussy-arabesque-1` | [Arabesque No. 1](https://musescore.com/user/24069/scores/5077352) · Claude Debussy | once · 3:49 | piano · 63 | untested | 17835 |
| `auld-lang-syne` | [Auld Lang Syne](https://musescore.com/nicolas/scores/4512) · Traditional Scottish | once · 0:32 | piano · 53 | untested | 3719 |
| `schubert-ave-maria` | [Ave Maria (Ellens dritter Gesang)](https://musescore.com/user/33131263/scores/5766926) · Franz Schubert | once · 4:37 | piano · 42 | untested | 13208 |
| `gounod-ave-maria` | [Ave Maria (after Bach)](https://musescore.com/user/27560846/scores/5290059) · Charles Gounod | once · 2:21 | piano · 38 | untested | 7976 |
| `chopin-ballade-1` | [Ballade No. 1 in G minor](https://musescore.com/user/3177366/scores/2182146) · Frédéric Chopin | once · 8:55 | piano · 36 | untested | 49620 |
| `bach-brandenburg-3-i` | [Brandenburg Concerto No. 3, I](https://github.com/MarkGotham/Hauptstimme) · Johann Sebastian Bach | once · 4:52 | violins, violas, cellos… · 413 | untested | 83188 |
| `pachelbel-canon` | [Canon in D](https://musescore.com/user/1836451/scores/1632191) · Johann Pachelbel | once · 5:42 | cellos, harpsichord · 44 | untested | 20782 |
| `bizet-carmen-overture` | [Carmen: Overture](https://musescore.com/user/171844/scores/5141531) · Georges Bizet | once · 2:21 | piano · 138 | untested | 15019 |
| `bach-cello-suite-1` | [Cello Suite No. 1: Prelude](https://musescore.com/user/37309/scores/1031651) · Johann Sebastian Bach | once · 2:25 | Rolling solo cello figure · 38 | exploration · medium | 5321 |
| `saint-saens-danse-macabre` | [Danse macabre](https://musescore.com/user/31647742/scores/5917154) · Camille Saint-Saëns | once · 7:17 | horn, harp, violins · 14 | untested | 187083 |
| `deck-the-halls` | [Deck the Halls](https://musescore.com/user/10235441/scores/5375837) · Traditional Welsh | once · 1:56 | flute, clarinet, soprano_sax… · 350 | untested | 48586 |
| `wagner-ride-of-the-valkyries` | [Die Walküre: Ride of the Valkyries](https://musescore.com/hmscomp/scores/944826) · Richard Wagner | once · 5:25 | piano · 92 | untested | 48472 |
| `mozart-eine-kleine-nachtmusik` | [Eine kleine Nachtmusik, I. Allegro](https://musescore.com/user/1817676/scores/2225101) · Wolfgang Amadeus Mozart | once · 6:24 | violins, violas, cellos · 79 | untested | 45231 |
| `elgar-nimrod` | [Enigma Variations: Nimrod](https://musescore.com/user/879881/scores/5062595) · Edward Elgar | once · 2:37 | Soft chords and a gradual rise · 41 | results · low | 8378 |
| `fucik-entry-of-the-gladiators` | [Entry of the Gladiators](https://musescore.com/user/34335505/scores/5733627) · Julius Fučík | once · 0:50 | piccolo, flute, clarinet… · 521 | untested | 38029 |
| `chopin-fantaisie-impromptu` | [Fantaisie-Impromptu](https://musescore.com/user/33306646/scores/6219891) · Frédéric Chopin | once · 4:52 | piano · 62 | untested | 27028 |
| `rimsky-korsakov-bumblebee` | [Flight of the Bumblebee](https://musescore.com/user/23708136/scores/4413561) · Nikolai Rimsky-Korsakov | once · 1:24 | piano · 93 | untested | 11629 |
| `beethoven-fur-elise` | [Für Elise](https://musescore.com/dominik_karadeniz/scores/3232771) · Ludwig van Beethoven | once · 2:19 | piano · 44 | untested | 10932 |
| `puccini-o-mio-babbino-caro` | [Gianni Schicchi: O mio babbino caro](https://musescore.com/user/20208436/scores/4416311) · Giacomo Puccini | once · 2:33 | piano · 30 | untested | 8563 |
| `satie-gnossienne-1` | [Gnossienne No. 1](https://musescore.com/user/22713506/scores/5179301) · Erik Satie | once · 2:32 | piano · 25 | untested | 5418 |
| `greensleeves` | [Greensleeves](https://musescore.com/user/20943631/scores/5880990) · Traditional English | once · 3:30 | Light, ringing melody · 36 | exploration · low | 37054 |
| `satie-gymnopedie-1` | [Gymnopédie No. 1](https://musescore.com/user/11183436/scores/5534546) · Erik Satie | once · 2:56 | Spacious piano chords · 16 | menu · results · low | 7779 |
| `brahms-hungarian-dance-5-piano` | [Hungarian Dance No. 5](https://musescore.com/user/163132/scores/4712421) · Johannes Brahms | once · 2:00 | piano · 105 | untested | 17476 |
| `bach-jesu-joy` | [Jesu, Joy of Man's Desiring](https://musescore.com/user/6653256/scores/5908885) · Johann Sebastian Bach | once · 6:39 | violins, violas, cellos · 55 | untested | 21523 |
| `jingle-bells` | [Jingle Bells](https://musescore.com/user/30861402/scores/5866840) · James Lord Pierpont | once · 1:55 | violins, cellos · 33 | untested | 9653 |
| `joy-to-the-world` | [Joy to the World](https://musescore.com/hmscomp/scores/145294) · Lowell Mason, after Handel | once · 3:21 | tubular_bells, horn, euphonium… · 113 | untested | 49203 |
| `schumann-traumerei` | [Kinderszenen: Träumerei](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=504) · Robert Schumann | once · 2:02 | piano · 17 | untested | 6213 |
| `korobeiniki` | [Korobeiniki](https://musescore.com/user/6310561/scores/1524406) · Traditional Russian | once · 1:03 | clarinet, organ · 80 | untested | 5061 |
| `ponchielli-dance-of-the-hours` | [La Gioconda: Dance of the Hours](https://musescore.com/user/15377981/scores/5903108) · Amilcare Ponchielli | once · 3:34 | flute, glockenspiel, violins… · 168 | untested | 55283 |
| `liszt-la-campanella` | [La campanella](https://musescore.com/user/33306646/scores/6225893) · Franz Liszt | once · 4:15 | piano · 69 | untested | 35453 |
| `delibes-flower-duet` | [Lakmé: Flower Duet](https://musescore.com/user/1680641/scores/5642661) · Léo Delibes | once · 4:45 | oboe, clarinet · 92 | untested | 56335 |
| `liszt-liebestraum-3` | [Liebestraum No. 3](https://musescore.com/mooing/scores/1578986) · Franz Liszt | once · 4:03 | piano · 44 | untested | 17768 |
| `danny-boy` | [Londonderry Air (Danny Boy)](https://musescore.com/user/24069/scores/118124) · Traditional Irish | once · 1:08 | piano · 40 | untested | 5059 |
| `joplin-maple-leaf-rag` | [Maple Leaf Rag](https://musescore.com/user/19465036/scores/5879968) · Scott Joplin | once · 2:29 | Syncopated ragtime piano · 132 | results · menu · high | 18628 |
| `handel-hallelujah` | [Messiah: Hallelujah](https://musescore.com/user/14945326/scores/5331752) · George Frideric Handel | once · 3:57 | soprano_choir, oboe, bassoon… · 212 | untested | 79710 |
| `bach-minuet-in-g` | [Minuet in G major](https://musescore.com/user/806406/scores/5643101) · Christian Petzold | once · 2:00 | Measured, lilting keyboard melody · 25 | menu · puzzle · medium | 4386 |
| `chopin-minute-waltz` | [Minute Waltz](https://musescore.com/user/18424101/scores/5305991) · Frédéric Chopin | once · 1:43 | piano · 114 | untested | 12944 |
| `moonlight-phrased` | [Moonlight Sonata, I · Concert piano (Moonlight Sonata, I. Adagio sostenuto)](https://zenodo.org/records/15571083) · Ludwig van Beethoven | once · 6:14 | Dark, measured piano triplets · 22 | exploration · results · low | 14812 |
| `beethoven-moonlight-i` | [Moonlight Sonata, I. Adagio sostenuto](https://zenodo.org/records/15571083) · Ludwig van Beethoven | once · 6:08 | piano · 23 | untested | 14519 |
| `beethoven-moonlight-iii` | [Moonlight Sonata, III. Presto agitato](https://musescore.com/user/29404695/scores/5221671) · Ludwig van Beethoven | once · 6:21 | Fast climbing piano and sharp accents · 156 | racing · fight · high | 39022 |
| `smetana-the-moldau` | [Má vlast: The Moldau](https://musescore.com/user/32746368/scores/5911315) · Bedřich Smetana | once · 4:42 | piano · 63 | untested | 15846 |
| `chopin-nocturne-op9-2` | [Nocturne in E-flat major, Op. 9 No. 2](https://musescore.com/user/16112556/scores/4338241) · Frédéric Chopin | once · 3:46 | flute, piano · 10 | untested | 12437 |
| `o-come-all-ye-faithful` | [O Come, All Ye Faithful (Adeste Fideles)](https://musescore.com/hmscomp/scores/3104756) · John Francis Wade | once · 1:27 | soprano_choir, tenor_choir, trumpet… · 197 | untested | 23739 |
| `o-holy-night` | [O Holy Night](https://musescore.com/user/12309856/scores/5904841) · Adolphe Adam | once · 4:06 | piano · 26 | untested | 10869 |
| `bach-air-on-the-g-string` | [Orchestral Suite No. 3: Air](https://musescore.com/user/6956301/scores/4013426) · Johann Sebastian Bach | once · 4:48 | violins, violas, cellos · 13 | untested | 8906 |
| `offenbach-can-can` | [Orpheus in the Underworld: Can-can](https://musescore.com/gabriel_j_young/scores/5262237) · Jacques Offenbach | once · 1:41 | piano · 42 | untested | 13333 |
| `grieg-hall-of-the-mountain-king` | [Peer Gynt: In the Hall of the Mountain King](https://musescore.com/user/1580161/scores/4836471) · Edvard Grieg | once · 2:38 | Very sparse low opening · 9 | low | 16091 |
| `mozart-piano-concerto-21-ii` | [Piano Concerto No. 21, II. Andante](https://musescore.com/user/23407441/scores/5173092) · Wolfgang Amadeus Mozart | once · 6:36 | violins, violas, cellos_pizz… · 82 | untested | 60786 |
| `mozart-sonata-k545-i` | [Piano Sonata No. 16 in C major, I. Allegro](https://musescore.com/nicolas/scores/539) · Wolfgang Amadeus Mozart | once · 4:25 | Bright melody over moving piano figures · 57 | puzzle · medium | 17169 |
| `chopin-funeral-march` | [Piano Sonata No. 2: Funeral March](https://musescore.com/user/24343231/scores/4527441) · Frédéric Chopin | once · 4:04 | piano · 83 | untested | 20310 |
| `chopin-heroic-polonaise` | [Polonaise in A-flat major "Heroic"](https://musescore.com/user/119691/scores/1800506) · Frédéric Chopin | once · 6:12 | piano · 110 | untested | 46603 |
| `elgar-pomp-and-circumstance` | [Pomp and Circumstance March No. 1](https://musescore.com/hmscomp/scores/151163) · Edward Elgar | once · 6:45 | piano · 113 | untested | 39241 |
| `rachmaninoff-prelude-c-sharp-minor` | [Prelude in C-sharp minor](https://musescore.com/user/33306646/scores/6177451) · Sergei Rachmaninoff | once · 3:08 | piano · 17 | untested | 15813 |
| `chopin-prelude-e-minor` | [Prelude in E minor, Op. 28 No. 4](https://musescore.com/user/33306646/scores/6261482) · Frédéric Chopin | once · 2:08 | piano · 41 | untested | 5836 |
| `strauss-radetzky-march` | [Radetzky March](https://musescore.com/user/47480/scores/153800) · Johann Strauss I | once · 2:18 | Bold, clipped march chords · 155 | results · high | 19006 |
| `mozart-requiem-dies-irae` | [Requiem: Dies irae](https://musescore.com/user/6725176/scores/2733156) · Wolfgang Amadeus Mozart | once · 1:51 | Massed voices and urgent orchestral attacks · 448 | fight · high | 58606 |
| `mozart-requiem-lacrimosa` | [Requiem: Lacrimosa](https://musescore.com/user/24069/scores/218111) · Wolfgang Amadeus Mozart | once · 3:09 | piano · 23 | untested | 12744 |
| `chopin-revolutionary-etude` | [Revolutionary Étude](https://musescore.com/user/33306646/scores/5807005) · Frédéric Chopin | once · 2:07 | Forceful chords and cascading piano · 126 | racing · fight · high | 15620 |
| `verdi-la-donna-e-mobile` | [Rigoletto: La donna è mobile](https://musescore.com/user/205762/scores/194358) · Giuseppe Verdi | once · 2:23 | violins, violas, basses · 55 | untested | 16072 |
| `mozart-rondo-alla-turca` | [Rondo alla Turca](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=108) · Wolfgang Amadeus Mozart | once · 2:02 | piano · 104 | untested | 13591 |
| `scarborough-fair` | [Scarborough Fair](https://musescore.com/user/19130036/scores/4816658) · Traditional English | once · 2:31 | piano · 51 | untested | 12083 |
| `handel-ombra-mai-fu` | [Serse: Ombra mai fù (Largo)](https://musescore.com/user/13172/scores/2002091) · George Frideric Handel | once · 2:25 | violins, violas, basses · 28 | untested | 10833 |
| `silent-night` | [Silent Night](https://musescore.com/ig_lukas_ondrus/scores/5863192) · Franz Xaver Gruber | once · 1:21 | piano · 48 | untested | 4599 |
| `boccherini-minuet` | [String Quintet in E major: Minuet](https://musescore.com/user/9019046/scores/5956699) · Luigi Boccherini | once · 4:00 | violins, violas, cellos · 71 | untested | 18423 |
| `schubert-standchen` | [Ständchen (Serenade), arranged by Liszt](https://musescore.com/user/22249306/scores/4907304) · Franz Schubert | once · 5:14 | piano · 38 | untested | 23809 |
| `debussy-clair-de-lune` | [Suite bergamasque: Clair de lune](https://musescore.com/mooing/scores/1419021) · Claude Debussy | once · 3:59 | piano · 34 | untested | 15521 |
| `summer-bows` | [Summer, III · Short bows (The Four Seasons: Summer, III. Presto)](https://musescore.com/bach2practice/scores/5573287) · Antonio Vivaldi | once · 2:47 | Rapid, separately bowed strings · 300 | racing · fight · high | 32328 |
| `tchaikovsky-swan-lake` | [Swan Lake: Theme](https://musescore.com/willdsc/scores/5964065) · Pyotr Ilyich Tchaikovsky | once · 1:17 | piano · 33 | untested | 4223 |
| `brahms-symphony-1-iv` | [Symphony No. 1 in C minor, IV](https://github.com/MarkGotham/Hauptstimme) · Johannes Brahms | once · 20:52 | flute, oboe, bassoon… · 70 | untested | 267886 |
| `beethoven-symphony-3-i` | [Symphony No. 3 "Eroica", I. Allegro con brio](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 14:02 | flute, oboe, clarinet… · 140 | untested | 539235 |
| `mozart-symphony-40-i` | [Symphony No. 40 in G minor, I. Molto allegro](https://musescore.com/user/6725176/scores/3291171) · Wolfgang Amadeus Mozart | once · 8:26 | violins, violas, cellos… · 176 | untested | 112709 |
| `beethoven-symphony-5-i` | [Symphony No. 5 in C minor, I. Allegro con brio](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 6:06 | A sudden orchestral motif with long holds · 88 | fight · high | 162073 |
| `beethoven-symphony-6-i` | [Symphony No. 6 "Pastoral", I. Allegro ma non troppo](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 9:54 | violins, violas, cellos · 53 | untested | 193370 |
| `beethoven-symphony-7-ii` | [Symphony No. 7 in A major, II. Allegretto](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 7:19 | oboe, clarinet, bassoon… · 44 | untested | 96288 |
| `schubert-unfinished-i` | [Symphony No. 8 "Unfinished", I. Allegro moderato](https://musescore.com/tsar_mandelstamdavid_is_a_retarded_cuck/scores/5126660) · Franz Schubert | once · 16:30 | cellos, basses · 8 | untested | 171956 |
| `dvorak-new-world-largo` | [Symphony No. 9 "From the New World", II. Largo](https://musescore.com/julian9284/scores/4285886) · Antonín Dvořák | once · 12:39 | clarinet, bassoon, horn… · 29 | untested | 52042 |
| `beethoven-symphony-9-ii` | [Symphony No. 9 in D minor, II. Molto vivace](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 12:40 | flute, oboe, clarinet… · 136 | untested | 452455 |
| `beethoven-symphony-9-iv` | [Symphony No. 9 in D minor, IV. Ode to Joy](https://github.com/MarkGotham/Hauptstimme) · Ludwig van Beethoven | once · 22:39 | flute, oboe, clarinet… · 514 | untested | 509184 |
| `strauss-blue-danube` | [The Blue Danube](https://musescore.com/hmscomp/scores/114435) · Johann Strauss II | once · 10:42 | piano · 103 | untested | 51090 |
| `saint-saens-the-swan` | [The Carnival of the Animals: The Swan](https://musescore.com/mooing/scores/1752116) · Camille Saint-Saëns | once · 2:55 | cellos, piano · 67 | untested | 10244 |
| `joplin-the-entertainer` | [The Entertainer](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=263) · Scott Joplin | once · 4:13 | piano · 64 | untested | 12485 |
| `the-first-noel` | [The First Noel](https://musescore.com/user/7074011/scores/4862281) · Traditional English | once · 1:51 | piano · 33 | untested | 6654 |
| `vivaldi-summer-iii` | [The Four Seasons: Summer, III. Presto](https://musescore.com/bach2practice/scores/5573287) · Antonio Vivaldi | once · 2:47 | violins, violas, cellos · 300 | untested | 32063 |
| `vivaldi-winter` | [The Four Seasons: Winter](https://musescore.com/user/1971441/scores/4586066) · Antonio Vivaldi | once · 10:56 | violins, violas, cellos… · 67 | untested | 87925 |
| `debussy-flaxen-hair` | [The Girl with the Flaxen Hair](https://musescore.com/user/339551/scores/5125937) · Claude Debussy | once · 2:05 | piano · 27 | untested | 7506 |
| `mozart-figaro-overture` | [The Marriage of Figaro: Overture](https://musescore.com/user/6105546/scores/2590306) · Wolfgang Amadeus Mozart | once · 5:53 | bassoon, violins, violas… · 306 | untested | 117834 |
| `tchaikovsky-sugar-plum-fairy` | [The Nutcracker: Dance of the Sugar Plum Fairy](https://musescore.com/user/25652811/scores/4667306) · Pyotr Ilyich Tchaikovsky | once · 1:47 | Spare, tiptoeing piano chords · 64 | puzzle · low | 11978 |
| `tchaikovsky-waltz-of-the-flowers` | [The Nutcracker: Waltz of the Flowers](https://musescore.com/user/24069/scores/1460071) · Pyotr Ilyich Tchaikovsky | once · 6:49 | piano · 129 | untested | 56374 |
| `dukas-sorcerers-apprentice` | [The Sorcerer's Apprentice](https://musescore.com/user/11187041/scores/5206979) · Paul Dukas | once · 13:25 | piccolo, flute, violins_pizz… · 38 | untested | 418349 |
| `sousa-stars-and-stripes` | [The Stars and Stripes Forever](https://musescore.com/pukalo/scores/1506861) · John Philip Sousa | once · 2:20 | piccolo, flute, oboe… · 898 | untested | 145860 |
| `bach-prelude-and-fugue-c` | [The Well-Tempered Clavier: Prelude and Fugue in C major](https://musescore.com/opengoldberg/scores/719631) · Johann Sebastian Bach | once · 2:49 | piano · 47 | untested | 9475 |
| `bach-toccata-and-fugue` | [Toccata and Fugue in D minor](https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1780) · Johann Sebastian Bach | once · 9:32 | organ · 45 | untested | 28249 |
| `puccini-nessun-dorma` | [Turandot: Nessun dorma](https://musescore.com/user/1680641/scores/6322749) · Giacomo Puccini | once · 3:14 | flute, oboe, clarinet… · 41 | untested | 39217 |
| `mozart-twinkle-variations` | [Twelve Variations on "Ah vous dirai-je, Maman"](https://musescore.com/user/31002713/scores/5848442) · Wolfgang Amadeus Mozart | once · 11:39 | piano · 32 | untested | 38989 |
| `we-wish-you-a-merry-christmas` | [We Wish You a Merry Christmas](https://musescore.com/user/17034876/scores/5306782) · Traditional English | once · 1:06 | piano · 44 | untested | 7752 |
| `drunken-sailor` | [What Shall We Do with the Drunken Sailor](https://musescore.com/user/33493543/scores/5951004) · Traditional sea shanty | once · 0:58 | tenor_choir, bass_choir · 76 | untested | 9962 |
| `when-the-saints` | [When the Saints Go Marching In](https://musescore.com/leonard_engelmann/scores/2142431) · Traditional American | once · 0:38 | piano · 49 | untested | 3303 |
| `rossini-william-tell-overture` | [William Tell: Overture](https://musescore.com/user/6105546/scores/2522981) · Gioachino Rossini | once · 10:11 | Slow orchestral introduction · 19 | low | 297685 |
