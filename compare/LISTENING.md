# Listening to the renderers

The studio page's Compare view plays the same bars of a piece through every renderer, one row each, matched in
loudness. A model (Audiobox Aesthetics) has scored every row; a listener is the check on it. This is what a listener
does in the blind test, and what the thumbs mean. One test is one piece: about ten minutes for the first round of
eighteen clips, less for each round after.

## The question

For every clip: **would you be happy to hear this as the music for this piece?** The notes are the same on every clip
and so is the loudness; only the sound differs. Judge the sound: the instruments, how they are played, how they sit
together.

## The thumbs

- **Thumbs up**: yes, you would be happy to hear it. It goes on to the next round.
- **Thumbs down**: no. It is out.
- When every clip has a thumb, **Next round** plays the ones you kept again, shuffled, under new letters. Keep going
  until one is left: that is your pick.
- Had enough before then? **I'm done** ends the test where it is: the clips still standing tie for first.

How far a clip got is what it scores: your pick, and any clip you kept two rounds or more, counts as Better, ranked by
how far it got; a clip kept one round counts as Good; a clip out in the first round, not good. These are the same
marks the paper rounds use, so every round counts in the same report.

## Why

Tap **Why** on a row and pick the words that made up your mind, good or bad. They are optional, and as many as fit.

| Word | Means |
| --- | --- |
| Real | sounds like people playing real instruments |
| Game-like | would fit a game, real or not |
| Clear | every part can be heard |
| Rich | full and warm |
| Harsh | hurts: buzzy, shrill or hard |
| Muddy | blurred or boomy; the parts run together |
| Thin | small, no body, no low notes |
| Dry | no room around it |
| Echoey | too much room; the notes smear |
| Robotic | every note the same; no feeling |
| Unbalanced | one part too loud, or one lost |
| Glitchy | clicks, wrong notes, notes cut short, timing that slips |

Real and Game-like are different things to like: when one of them is why a row won, say which.

## How

1. Open the page, go to **Compare**, find a piece and tap **Blind test: thumbs up or down**. The names hide, the
   clips shuffle and each gets a letter.
2. Type your name and pick what you are listening on. Keep the same headphones and the same volume for the whole
   test. Headphones are best: a phone speaker drops the low notes, so the bass, the cellos and the piano's left hand
   go missing.
3. Play each clip for 20 to 30 seconds. Leave **Switch at the same moment** on: another clip's play button then goes
   on from the same bar, so two clips can be heard back to back.
4. Give every clip a thumb. Change any thumb as often as you like before Next round; the test stays on the phone if
   the page reloads, and Leave the test keeps it to come back to.
5. When one clip is left, tap **Finish**. The names come back beside how far each clip got and the model's places,
   your pick first, and the test is saved with the page.

Short tests on different days are worth more than one long session: the report counts every test, and a second test
of the same piece shows which picks hold.

## What happens to the thumbs

A test is saved with the page: the piece, your name as you typed it, what you listened on, the engine version the
clips were made with, the first round's letters, how far each clip got and the marks that makes, your words, and
your note. The page's owner and anyone it is shared with can read them. Saving needs the page's owner, or someone it
is shared with as Contributor or Editor; anyone else can copy their picks at the end and send them on.

The tests come out of the page with the artifact tools' `db_list` (collection `audits`) as a file of JSON lines, and
`npm run compare -- audits --from FILE` writes them to `compare/audits.json`, each listener's name replaced by a
number, the notes and the time of day left out, and the section "What listeners picked" in `compare/README.md`: the
listeners' points for every row next to the model's score, where the two agree and where they do not. A test made on
an earlier engine version counts for that version: its my-game-audio rows become `mga@VERSION` once a newer version
is measured, and the Compare view keeps the clips of the last two versions, so a test can set my-game-audio against
its earlier self.
