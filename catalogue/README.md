# Choose finished game music

**143 loops** go round for ever under a scene. **212 complete pieces** play once: [the list](WORKS.md).
Pick by ID, and leave the score and its credit as they are. A scene can also be silent.
Nothing fits anywhere? Say **MUSIC GAP** and why. Never write, arrange, cut or retime music for a game.

```js
player.prepare(gameScores['open-road']);                       // while loading
player.music(gameScores['open-road'], { intensity: 0.3 });     // a loop, from calm (0) to full (1)
player.intensity(0.9);                                            // the fight heats up
player.finish();                                                  // the piece's own ending, on the next phrase
player.music(gameScores['holst-jupiter'], { loop: false });       // a complete piece, once
```

**I +4**: `intensity` brings in more of the orchestra (or a fuller statement of the tune), 4 LU louder at 1 than at 0. At +0 it
adds an instrument you will hardly hear. Loops without it ignore the setting.
**E 12 s**: `finish()` plays the piece's own last bars, which take 12 seconds. The others fade.
`night-run` and `pit-lane` have a layer to fade instead: `player.layer('push', 0.8)`, `player.layer('groove', 0.3)`.

Checkout → `node tools/arrange.mjs --inline open-road fireworks` writes `out/arrangements/music.html` to paste. Use your IDs.
Offline pack → join `engine.html.txt`, one `scores/ID.html.txt` per choice, then `player.html.txt` inside the game.

Hear them all, by scene, in the studio: <https://52in1.com/g/my-game-audio>, or `npm run page -- --serve` in a checkout.
Every loop passed its measurements: loudness, clicks, the seam. No person has listened to the ones new in 0.31.0 yet, so
play your choice to the person you work for.

Revision `e3667f374eafb3edfd1ed20b1e95fc86a651c8b0faf7cc25cc1df8ca69327e5d` · [JSON, full credits, controls and SHA-256](index.json)

## Title and menus

Leave room for clicks and previews. It will be heard more often than anything else.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `pit-lane` | 0:52 |  | medium · Relaxed piano and soft bass, from Bach's Prelude in C | Lower groove under spoken instructions. |
| `spring-streams` | 1:27 | E 14 s | medium · Murmuring strings, a passing storm and birdsong | The mood shifts halfway through, as in the poem it paints. |
| `brandenburg-engine` | 1:17 | I +0, E 18 s | medium · Strings passing one busy figure around | Good for building and planning. |
| `brandenburg-morning` | 0:52 | I +1 | medium · Two recorders dancing over strings | Cheerful and courtly. |
| `temple` | 0:59 | I +8 | low · Soft strings, basset horns and trombones at a walk | Leaves plenty of room. |
| `after-the-storm` | 0:32 | I +3, E 17 s | low · A shepherd's song of thanks | Tender. Good after danger. |
| `autumn-waltz` | 0:51 | I +1, E 16 s | low · A yearning cello tune, then the violins | Bittersweet. |
| `jupiter-hymn` | 0:41 | I +5 | medium · The great hymn from Jupiter, low strings and horns | In Britain it is also a patriotic hymn. |
| `star-crossed` | 0:41 | I +9 | low · Muted strings rocking under a love theme | Romance. |
| `danube-waltz` | 0:22 | I +4 | medium · A Viennese ballroom at full swing | Space docking, thanks to one film. |
| `artists-waltz` | 0:27 | I +5 | medium · A graceful Viennese waltz | Ballrooms and palaces. |
| `pavane` | 1:12 | I +1, E 15 s | low · A cool flute over plucked strings | Elegant and distant. |
| `string-nocturne` | 1:12 | E 15 s | low · A cello's love song for quartet | Intimate. |
| `prelude-in-c` | 1:05 |  | low · Even, rolling piano chords | The safest background here. |
| `jesu-joy` | 1:36 |  | low · A flowing string melody around a hymn | Weddings and churches. |
| `flower-waltz` | 0:58 | E 8 s | medium · A sweeping waltz | A piano version. |
| `gymnopedie` | 1:39 |  | low · Slow, weightless piano | It will calm any scene, wanted or not. |
| `canon` | 1:36 | I +1 | low · Three violins weaving over a slow bass | Weddings. |
| `reverie` | 0:40 | E 16 s | low · A long singing piano tune | Romantic. |
| `air` | 1:36 |  | low · Slow strings over a walking bass | Calm and stately. |
| `swan` | 1:36 | I +2 | low · A cello gliding over rippling pianos | Water, or grace. |
| `holy-night` | 1:20 | E 16 s | low · A warm, rolling carol | Christmas only. |
| `night-piano` | 1:36 | I +1 | low · A dreamy, ornamented piano song | Romantic and old-fashioned. |

Complete pieces: `bach-minuet-in-g` (2:00), `satie-gymnopedie-1` (2:56), `joplin-maple-leaf-rag` (2:29), `faure-pavane` (5:18), `vivaldi-spring-i` (3:10).

## Exploration and world map

Leave stretches of ambience between plays.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `ode-rising` | 0:36 | I +5, E 5 s | rises · The Ode to Joy: low strings alone, then violas, then violins, then the whole orchestra | Everyone knows this tune. Save the full step for a real success. |
| `rhine-rising` | 0:48 | I +5, E 15 s | rises · One chord of E flat, from a hum of horns to a flood | There is no tune. Good under water, at dawn, or over a wide view. |
| `autumn-hunt` | 0:35 |  | high · Galloping strings like hunting horns | Bright and formal. |
| `two-violins` | 2:12 | E 14 s | medium · Two solo violins chasing each other | Two minutes long, so it wears slowly. |
| `coriolan` | 1:30 | I +2, E 13 s | medium · A warm tune hemmed in by restless strings | Its anger comes and goes. |
| `restless` | 1:00 | I +4 | medium · Sweeping strings over uneasy winds | Serious. |
| `campfire` | 1:00 | I +3 | low · A homesick melody over soft strings | It needs quiet around it. |
| `caravan` | 1:10 | I +4, E 9 s | low · Two folk songs crossing an empty plain over plucked strings | Spacious. Suits deserts and long journeys. |
| `snowflakes` | 1:36 | I +7 | medium · A swirling waltz of flutes and strings | Snow, frost and magic. |
| `anitra` | 1:39 | I +0 | medium · Silky strings, plucked bass and a triangle | Desert nights and charming thieves. |
| `aquarium` | 0:39 | I +6 | low · Glassy flute and celesta over rippling pianos | Under water, or under a spell. |
| `green-willow` | 0:29 | I +6 | medium · English folk song in a full, moving orchestra | Fields and rivers. |
| `desert-kings` | 0:34 | I +5 | medium · A Christmas carol told as a caravan | Christmas to many ears. |
| `moldau` | 1:30 | E 18 s | medium · A broad river tune over running water | A piano version. |
| `cello-road` | 1:50 | E 14 s | low · One cello rolling through chords | Solitary. Good for walking. |
| `greensleeves-dance` | 0:39 | E 6 s | medium · The old tune as a lively dance | Castles, and ice-cream vans. |
| `scarborough` | 1:02 | E 10 s | low · A wistful old ballad on piano | Gentle. |

Also: `spring-streams`, `swan`.

Complete pieces: `bach-cello-suite-1` (2:25), `greensleeves` (3:30), `moonlight-grand` (5:34), `borodin-steppes-of-central-asia` (7:00).

## Town, shop, tavern

People talk here. Keep it under speech.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `boyars` | 0:22 | I +6, E 9 s | high · A procession for band at full strength | Pompous in a friendly way. |
| `harvest-dance` | 0:57 | E 16 s | medium · A sturdy village dance for strings | The solo violin steps forward now and then. |
| `brandenburg-festival` | 1:18 | I +2 | high · A high trumpet, a recorder, an oboe and a violin in turn | The trumpet is piercing at high volume. |
| `sailors` | 0:36 | I +0, E 12 s | medium · A quick stamping dance for strings | Phrases end in full stops, so the seam is a dancer's breath. |
| `figaro-caper` | 0:29 | I +4, E 5 s | high · Scurrying strings and quick bursts of brass | Comic scheming, not danger. |
| `sleigh-ride` | 0:30 | I +3 | medium · Sleigh bells and a cheerful country dance | Winter only. |
| `london-bustle` | 0:25 | I +3, E 7 s | high · Bright, busy classical orchestra | Good-humoured. |
| `village-dance` | 0:33 | I +3, E 8 s | high · Stamping country band | Rowdy. |
| `toy-march` | 0:44 | I +3 | medium · Trim little trumpets and skipping strings | Christmas to many ears. |
| `sugar-plum` | 0:35 | I +7, E 6 s | low · Celesta and plucked strings on tiptoe | Magic and mischief. Keep clear of pitched clues. |
| `reed-pipes` | 0:32 | I +3 | low · Three flutes over plucked strings | Dainty. |
| `barber-dash` | 0:27 | I +4, E 9 s | high · A comic overture running for the door | Cartoon associations. |
| `magpie-march` | 0:38 | I +6, E 12 s | high · A swaggering band march | A wind band version. |
| `habanera` | 1:40 | I +3, E 15 s | medium · A sly singer over a swaying bass | Sung in French. Instantly known. |
| `csardas` | 0:36 | I +0, E 8 s | high · A violin showing off over an oom-pah orchestra | The quick half of the famous showpiece. |
| `alborada` | 0:27 | I +6, E 10 s | high · Spanish festival with clarinet solos and castanets | Loud and soft by turns. |
| `fandango` | 0:25 | I +5, E 7 s | high · Castanets, tambourine and whirling strings | A dance that could turn into a duel. |
| `southern-dance` | 1:14 | I +11, E 7 s | high · A spinning southern dance for band | A tavern on its feet. |
| `highland-march` | 0:48 | I +4, E 16 s | high · Bagpipe, brass and drums | It names a real country. |
| `sunny-symphony` | 0:26 | I +3, E 10 s | medium · A small orchestra in high spirits | Short. |
| `entertainer` | 1:20 | E 13 s | medium · Easy-going ragtime piano | Arcades, saloons and con men. |
| `maple-leaf` | 0:38 | E 7 s | high · Quick, syncopated ragtime | Busy under text. |
| `turkish-march` | 1:01 | E 8 s | high · Crisp, skipping piano | Known from ringtones. |
| `minuet` | 0:30 |  | low · A neat little keyboard dance | Every beginner has played it. |
| `sea-shanty` | 0:38 | E 10 s | high · A shanty with a stamp in it | Ships and taverns. |
| `palace-minuet` | 0:36 | E 12 s | low · Polite strings in powdered wigs | Comic politeness. |
| `holly-carol` | 0:55 | I +6, E 15 s | medium · A brisk carol | Christmas only. |
| `merry-christmas` | 0:27 | E 10 s | medium · A cheerful carol | Christmas only. |
| `saints` | 0:29 |  | high · A street band marching in | Sport and Mardi Gras. |

Also: `brandenburg-morning`, `danube-waltz`, `artists-waltz`, `jesu-joy`, `flower-waltz`, `canon`, `greensleeves-dance`, `scarborough`.

Complete pieces: `vivaldi-spring-i` (3:10), `rossini-barber-of-seville-overture` (7:33).

## Puzzle and building

Try a whole solve with music off before you keep a steady pulse.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `d-minor-drive` | 1:04 | I +3, E 16 s | high · A harpsichord that never stops over dark strings | The harpsichord is bright. Keep it under speech. |
| `brandenburg-whirl` | 1:40 | I +0 | high · Non-stop running strings | Light on its feet rather than dangerous. |
| `clockwork` | 0:44 | I +5, E 16 s | medium · Ticking winds and tripping strings | Dry wit. It mimics a ticking clock, so avoid it beside a real timer. |
| `mercury` | 0:24 | I +6 | medium · Flickering winds, celesta and strings | Light and quick. It has soft patches. |
| `unhatched-chicks` | 0:54 | I +6, E 11 s | medium · Pecking, chirping winds | Cute. Quieter than most. |
| `little-swans` | 0:58 | I +1, E 16 s | medium · A bassoon ticking under two oboes in step | Comic sneaking. |
| `pizzicato` | 0:42 | I +1, E 9 s | low · Plucked strings and a flute, on tiptoe | The stock sound of comic sneaking. |
| `fur-elise` | 0:55 | E 10 s | low · The famous tune and its first episode | Known from ringtones and lorries reversing. |
| `brooms` | 0:23 | I +5 | high · Bassoons and brass, spells out of hand | A cartoon mouse, thanks to one film. |
| `piano-builder` | 1:27 |  | medium · Neat scales and arpeggios | Every beginner has played it. |
| `twinkle` | 0:40 | E 12 s | medium · The nursery tune in running notes | For the youngest players. |

Also: `two-violins`, `brandenburg-engine`, `toy-march`, `sugar-plum`, `reed-pipes`, `aquarium`, `entertainer`, `maple-leaf`, `turkish-march`, `prelude-in-c`, `minuet`, `cello-road`.

Complete pieces: `bach-minuet-in-g` (2:00), `tchaikovsky-sugar-plum-fairy` (1:47), `mozart-sonata-k545-i` (4:26).

## Stealth, mystery, dark places

Footsteps and warnings come first.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `allegretto-rising` | 0:38 | I +5 | rises · A slow solemn march that grows from the low strings to the full orchestra | Grave. Wrong for anything light. |
| `mountain-king-rising` | 0:42 | I +3 | rises · Tiptoeing piano that turns into a stampede | Very well known and a little comic. It is a piano version. |
| `winter-ice` | 0:56 | I +1, E 13 s | medium · Shivering strings piling up note on note | Tense without a tune. |
| `furies` | 0:32 | I +0, E 10 s | medium · Jagged little string phrases, each with its echo | Small forces. Fits caves and imps better than armies. |
| `stern-minuet` | 0:52 | I +5, E 8 s | medium · A hard-edged dance with crossing rhythms | Too stiff for a chase. |
| `ghost-steps` | 0:23 | I +9, E 5 s | low · Plucked strings creeping in the dark | Very quiet. Bring effects down with it. |
| `iron-ground` | 0:53 | I +2, E 13 s | medium · Variations over eight bars that never change | Weighty and slow-burning. |
| `old-castle` | 0:36 | I +4, E 13 s | low · A lonely saxophone over a drone | Melancholy and still. |
| `danse-macabre` | 0:47 | I +4, E 7 s | high · A skeleton waltz for violin and orchestra | Halloween. |
| `castle-fugue` | 1:20 | E 16 s | high · A church organ in full motion | Vampires, whether you want them or not. |
| `gnossienne` | 0:56 | E 17 s | low · A bare, exotic piano line over still chords | Sparse, so it stays out of the way. |
| `moonlight` | 1:18 |  | low · Dark piano triplets and a few slow notes | Quiet. Effects can hide it. |

Also: `temple`, `little-swans`, `habanera`, `pizzicato`, `anitra`.

## Fight

Keep hits and warnings clear. Start calm and raise the intensity.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `summer-storm` | 1:57 | E 10 s | high · Racing string scales and hammered chords | Busy from end to end. It can cover quiet cues. |
| `g-minor-finale` | 0:28 | I +3, E 9 s | high · Agitated strings answering in a fugue | Tense, not heavy. |
| `little-g-minor` | 1:28 | I +2, E 13 s | high · Syncopated strings and stark horns | Urgent for a minute and a half without a rest. |
| `hero-finale` | 0:32 | I +3 | high · A driving fugue for full orchestra | Confident rather than desperate. |
| `thunderstorm` | 0:24 | I +4 | high · Rolling basses, lightning in the violins, timpani | Thunder effects would double it. |
| `seventh-dance` | 0:37 | I +4 | high · Relentless off-beat hammering | Exhausting past a few minutes. |
| `new-world-march` | 0:38 | I +4, E 15 s | high · Horns and trumpets call over hammered chords | A famous call. It announces a hero or a monster. |
| `toreador` | 0:28 | I +4, E 15 s | high · Cymbals and brass outside the bullring | A crowd before the fight more than the fight itself. |
| `death-ride` | 0:58 | E 5 s | high · A string quartet at a dead gallop | Four players, so it is lean and leaves room. |
| `valkyries` | 0:53 |  | high · The war cry of the Valkyries | Attack helicopters, thanks to one film. A piano version. |
| `revolutionary` | 1:00 | E 13 s | high · A torrent of left-hand piano under defiant chords | One piano, but it fills the room. |
| `bumblebee` | 0:35 |  | high · A swarm of semitones | It never lets go. Keep it short. |

Also: `d-minor-drive`, `furies`, `stern-minuet`, `restless`, `fandango`, `danse-macabre`.

Complete pieces: `beethoven-moonlight-iii` (6:21), `chopin-revolutionary-etude` (2:07), `summer-bows` (2:48).

## Boss and high stakes

Save it. It works because it is rare.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `dies-irae` | 1:44 | I +5 | high · A shouting choir over driving strings and drums | Heavy, and it will mask speech. Sacred words in Latin. |
| `confutatis` | 0:44 | I +5 | high · Hammering men's voices against a pleading choir of women | It drops to a whisper halfway. Sacred words in Latin. |
| `king-of-dread` | 0:53 | I +9 | high · Dotted strings and a choir crying out | Slow and massive. Sacred words in Latin. |
| `stone-guest` | 0:38 | I +8, E 18 s | high · A statue comes to supper: deep voices over trombones and rushing scales | Sung in Italian. It masks speech. |
| `queen-of-the-night` | 1:12 | I +7 | high · A furious soprano with leaping high notes | Sung in German. A character more than a background. |
| `fate-drive` | 0:31 | I +3 | high · Pounding strings and the four-note knock | The best-known four notes there are. |
| `ninth-void` | 0:55 | I +5, E 12 s | high · Vast, turbulent D minor for full orchestra | It dwarfs small stakes. |
| `titan` | 0:40 | I +4 | high · Broad, churning full orchestra | Thick texture. Leave effects their own space. |
| `ox-cart` | 0:32 | I +3, E 13 s | medium · A tuba trudging over heavy low chords | Something huge, tired and sad. |
| `baba-yaga` | 0:45 | I +4 | high · A witch's hut on the run: brutal brass and drums | Brutal, and it will mask speech. |
| `festival-charge` | 0:38 | I +6, E 17 s | high · Cymbals, brass and strings at full tilt | The loudest kind of joy. |
| `alpine-storm` | 0:40 | I +7, E 6 s | high · Sweeping scales and thunder | Weather effects would double it. |

Also: `allegretto-rising`, `thunderstorm`, `coriolan`, `iron-ground`, `new-world-march`, `castle-fugue`, `revolutionary`.

Complete pieces: `beethoven-symphony-5-i` (6:06), `mozart-requiem-dies-irae` (1:51), `mussorgsky-baba-yaga` (3:33), `tchaikovsky-romeo-and-juliet` (18:25), `dvorak-new-world-iv` (11:43).

## Race, chase, time attack

Keep revs, tyre slip and countdowns clear.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `night-run` | 0:23 |  | high · Rising piano runs over a breakbeat, from Beethoven's Moonlight | Leave push down until a late surge. |
| `brandenburg-chase` | 0:46 | I +1 | high · A quick fugue with a violin flying over it | Clever rather than fierce. |
| `hero-scherzo` | 0:33 | I +1 | medium · Whispering strings that burst out in full cry | The bursts come without warning. |
| `seventh-vivace` | 0:46 | I +2, E 9 s | high · One leaping rhythm driven through the orchestra | Joyful speed. |
| `open-road` | 0:40 | I +4, E 10 s | high · A sunlit orchestral dash | Happy energy. |
| `new-world-scherzo` | 0:36 | I +4 | medium · Leaping rhythms passed from winds to strings | Loud and soft trade places. |
| `can-can` | 0:32 | I +0, E 6 s | high · High kicks for five players | Pure comedy. |
| `gallop` | 0:35 | I +7, E 6 s | high · The cavalry charge itself | Comic to most ears by now. |
| `gladiators` | 0:31 | I +3 | high · Circus band at a gallop | Clowns, whatever its title says. |

Also: `mountain-king-rising`, `summer-storm`, `autumn-hunt`, `brandenburg-whirl`, `figaro-caper`, `hero-finale`, `seventh-dance`, `mercury`, `festival-charge`, `barber-dash`, `csardas`, `southern-dance`, `death-ride`, `valkyries`, `alpine-storm`, `sea-shanty`, `bumblebee`.

Complete pieces: `beethoven-moonlight-iii` (6:21), `chopin-revolutionary-etude` (2:07), `summer-bows` (2:48).

## Victory, results, ceremony

Match the outcome. Leave the announcement clear.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `gloria` | 1:10 | I +13 | high · Trumpets, drums and a choir in triple time | Sacred words in Latin. |
| `crowned` | 0:27 | I +3, E 18 s | high · Trumpets, drums and a rejoicing choir | Sung in English for a coronation. |
| `fireworks` | 0:31 | I +7 | high · Trumpets, horns and drums at a brisk walk | A fanfare: keep it short. |
| `conquering-hero` | 0:34 |  | medium · A calm, broad processional tune | Also a hymn tune, so some will hear a church. |
| `fate-triumph` | 0:57 | I +5, E 10 s | high · Trumpets, trombones and drums in C major | Full orchestra throughout. |
| `egmont-victory` | 0:38 | I +3, E 13 s | high · Blazing coda with horns and trumpets | Short and bright. |
| `bohemian-finish` | 0:42 | I +6, E 14 s | high · Brass and strings racing home in G major | Bright. |
| `great-gate` | 0:27 | I +6 | high · Bells, brass and the whole orchestra | As big as it gets. |
| `pilgrims` | 1:12 | I +5 | medium · A hymn for horns that the violins wind around | Solemn. |
| `stars-and-stripes` | 0:32 | I +14 | high · A parade band in full voice | It names a real country. |
| `radetzky` | 0:40 | I +3 | high · A clap-along parade march | People will clap. |
| `pomp` | 0:52 | E 13 s | high · The bustling march before the famous tune | Ceremony and graduation. |
| `wedding-march` | 0:51 | E 13 s | high · Brass and joy | It means a wedding. |

Also: `ode-rising`, `boyars`, `brandenburg-festival`, `sleigh-ride`, `london-bustle`, `after-the-storm`, `open-road`, `jupiter-hymn`, `magpie-march`, `toreador`, `alborada`, `highland-march`, `merry-christmas`, `saints`.

Complete pieces: `satie-gymnopedie-1` (2:56), `joplin-maple-leaf-rag` (2:29), `strauss-radetzky-march` (1:46), `elgar-nimrod` (2:38), `holst-jupiter` (7:16), `mussorgsky-great-gate` (5:54), `handel-zadok-the-priest` (5:05).

## Loss, farewell, quiet endings

Come in after a silence, and let it finish.

| Loop | Time | | Energy · what it sounds like | Before you use it |
| --- | --- | --- | --- | --- |
| `lament-ground` | 0:43 | I +1, E 17 s | low · A falling bass line under a grieving soprano | The words say "Remember me". Use it once in a game. |
| `lacrimosa` | 1:55 | I +6 | low · A sighing choir that swells and falls | Mourning. Sacred words in Latin. |
| `swan-theme` | 0:55 | I +2, E 14 s | medium · The oboe's swan melody over shimmering winds | Fateful and famous. A wind band version. |
| `aase` | 1:17 |  | low · Muted strings, very slow | A deathbed. Leave silence around it. |
| `adagietto` | 1:01 | I +2 | low · Strings and a harp, barely moving | Deep feeling. It needs a still scene. |

Also: `autumn-waltz`, `campfire`, `old-castle`, `ox-cart`, `star-crossed`, `pilgrims`, `pavane`, `string-nocturne`, `gnossienne`, `gymnopedie`, `moonlight`, `reverie`.

Complete pieces: `moonlight-grand` (5:34), `elgar-nimrod` (2:38), `tchaikovsky-romeo-and-juliet` (18:25), `mahler-adagietto` (7:46), `faure-pavane` (5:18).
