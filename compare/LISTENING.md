# Listening to the renderers

The comparison page plays the same bars of a piece through every renderer, one row each, matched in loudness. A model
(Audiobox Aesthetics) has scored every row; a listener is the check on it. This is what a listener does on the page,
and what the marks mean. One round is one piece, about ten minutes for eighteen rows.

## The question

For every row: **would you be happy to hear this as the music for this piece?** The notes are the same on every row and
so is the loudness; only the sound differs. Judge the sound: the instruments, how they are played, how they sit
together.

## The marks

- **Good**: you would be happy to hear it.
- **Better**: it stands out above the good ones. Tap Better on your favourite first: it is ranked 1, the next 2, and
  so on. To change the order, tap Better again to clear a row, then tap the rows in the order you want.
- **No mark**: not good. A row left unmarked is a verdict, not a skip.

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

1. Open the page, go to a piece and tap **Blind test**. The names hide, the rows shuffle and each row gets a letter.
2. Type your name and pick what you are listening on. Keep the same headphones and the same volume for the whole
   round. Headphones are best: a phone speaker drops the low notes, so the bass, the cellos and the piano's left hand
   go missing.
3. Play each row for 20 to 30 seconds. Leave **Switch at the same moment** on: another row's play button then goes on
   from the same bar, so two rows can be heard back to back.
4. Mark every row. Go back to any row as often as you like. The marks stay on the phone if the page reloads.
5. Tap **Reveal and save**. The names come back beside your marks and the model's scores, and the round is saved with
   the page.

Short rounds on different days are worth more than one long session: the report counts every round, and a second
round of the same piece shows which picks hold.

## What happens to the marks

A round is saved with the page: the piece, your name as you typed it, what you listened on, the order the rows were
in, your marks and words, and your note. The page's owner and anyone it is shared with can read them. Saving needs the
page's owner, or someone it is shared with as Contributor or Editor; anyone else can copy their marks at the end and
send them on.

The rounds come out of the page with the artifact tools' `db_list` (collection `audits`) as a file of JSON lines, and
`npm run compare -- audits --from FILE` writes them to `compare/audits.json`, each listener's name replaced by a
number, the notes and the time of day left out, and the section "What listeners picked" in `compare/README.md`: the
listeners' points for every row next to the model's score, where the two agree and where they do not.
