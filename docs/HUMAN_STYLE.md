# Playing like a person

Most chess programs play badly in an unnatural way when they are weakened: they find perfect moves, and then make a mistake that no person would make. The person style works the other way round. It asks "which move would a person at this level choose here?" and lets the engine help to answer. The code is in `src/core/human.js`, `src/core/book.js` and `src/core/ratings.js`.

## Contents

- [How a move is chosen](#how-a-move-is-chosen)
- [The model](#the-model)
- [What the model looks at](#what-the-model-looks-at)
- [Openings](#openings)
- [Pauses](#pauses)
- [Resigning](#resigning)
- [Where the numbers come from](#where-the-numbers-come-from)
- [How close it gets](#how-close-it-gets)
- [Limits](#limits)
- [Fair play](#fair-play)

## How a move is chosen

```mermaid
flowchart TD
  start[AI to move] --> book{Still in the opening book?}
  book -->|yes| draw1[Draw a move that people at this level play]
  book -->|no| look[Engine scores every move at depth 1, 3 and 5]
  look --> model[The model gives every move a number]
  model --> coin{Instinct or calculation?}
  coin -->|instinct| draw2[Draw a move, likely ones more often]
  coin -->|calculation| calc[Engine calculates, natural moves get a head start]
  draw1 --> wait[Pause, and maybe resign]
  draw2 --> wait
  calc --> wait
```

What happens at which rating is set by `LEVELS.human.steps` in `data/levels.json`. Each step has three numbers:

| Number | Meaning |
|---|---|
| Level | Which players to imitate, on the Lichess scale. It goes into the model as "level of the player". |
| Looseness | Above 1, unlikely moves become more likely. This is what makes the lowest ratings weak. |
| Instinct | The share of moves played on instinct: 1 means all, 0 means none |

Up to about 1200 (about 1000 for a new AI) every move is played on instinct. Above that, more and more moves are calculated.

**Instinct.** The chance of each move is proportional to `exp(number / looseness)`. Moves with less than 2% of the chance of the most likely one are never played.

**Calculation.** The engine searches 250,000 positions, as it does at full strength. But each move first gets a bonus or malus that depends on the model's number, plus some luck. A natural move wins against an odd one that is slightly better.

What the AI remembers from earlier games counts in both cases.

## The model

The number for a move is the sum of three parts:

1. **Tables.** For each piece type, and for each pair of squares, how popular this move is: one table for the middlegame, one for the endgame, and one that grows with the level of the player.
2. **A linear part.** Every feature below has one weight.
3. **A small neural network.** It takes all features of the move and the position (52 numbers), has two hidden layers with 40 and 20 units, and finds combinations such as "gives check, but can be taken for nothing".

The model has about 14,000 numbers. As base64 text they take 23 KB.

## What the model looks at

`humanFeatures()` describes every legal move by 44 numbers (`HF`) and the position by 8 (`HC`).

| No. | About the move |
|---|---|
| 0–2 | Quick look (depth 1): chance of winning given away, pawns given away (at most 4), is it the best move? |
| 3–5 | The same after a normal look (depth 3) |
| 6–8 | The same after a longer look (depth 5) |
| 9–14 | Takes something; its value; takes the piece that just moved; takes back; takes something at least as valuable; takes something unprotected |
| 15–18 | The piece was in danger; was attacked; was attacked by the last move; goes where a pawn can take it |
| 19 | Not used. It stays so that the order of the others doesn't change. |
| 20–21 | Moves the same piece as last time; goes back to where it came from |
| 22–24 | Distance to the opponent's last move, from the start and the end of this one; distance to the own last move |
| 25–29 | A piece goes backwards; far backwards; sideways; a knight or bishop is developed; a piece goes back to the first rank |
| 30–36 | A pawn moves two squares; a pawn near the own king moves; the king moves early without need; castling; a new queen; another new piece; a pawn gets close to promotion |
| 37 | Length of the move |
| 38–43 | Gives check; attacks something worth taking; its value; can be taken for nothing, times its value; can be taken but is protected; protects an own piece |

| No. | About the position |
|---|---|
| 0 | Level of the player |
| 1 | Phase: 1 at the start, 0 in a pawn ending |
| 2 | In check |
| 3 | Number of legal moves |
| 4 | Chance of winning |
| 5 | Move number |
| 6 | How much better the best move is than the second best |
| 7 | How deep the engine got |

The first nine features carry the engine's judgement. So the AI's own learning matters for this style too: a version that judges better sees more, and errs more like a stronger player.

## Openings

`data/opening-book.txt` holds what people play in the first 14 half-moves, counted separately for four levels (up to 1250, 1550, 1850 and above). Each line in it was played in at least 170 of about 300,000 games. `bookMove()` draws a move as often as people at that level play it, and mixes the two nearest levels. Games that start from a pasted position don't use the book.

## Pauses

The time a person thinks follows a simple formula: `log(1 + seconds)` is a sum of ten weighted inputs plus chance. The inputs are how open the choice is, the move number (twice, for the opening and the whole game), taking back, taking something, being in check, the number of legal moves, the level of the player, and how one-sided the position is.

People answer fast when they take back a piece, and think longer when many moves look good. With "As long as a person" the pause is between 0.7 and 75 seconds. With "Short pauses" it is a quarter of that, between 0.5 and 7 seconds.

## Resigning

In positions that are lost by two pawns or more, the AI may resign, with the odds of people in the same situation. They depend on how bad the position is, the level of the player, and the phase. It doesn't resign in the first 16 half-moves.

## Where the numbers come from

Everything was fitted to rated games from the [Lichess open database](https://database.lichess.org), January 2020, which is in the public domain (CC0).

| Part | Games or positions |
|---|---|
| First fit of the model, with a quick look only | 602,751 positions from 57,359 games |
| Second fit, with all three looks | 82,139 positions from 29,776 games |
| Pauses and resigning | The positions of the second fit |
| Opening book | 315,537 games |

The longer games came from players rated 600 to 2600, with at least 8 minutes for 40 moves. Of every 20 games, one was kept for testing and one for choosing the best state of the model. [REBUILDING_DATA.md](REBUILDING_DATA.md#the-person-style) explains how to repeat the fit.

## How close it gets

These figures come from games that were kept out of the fit. The AI got the same positions as the people.

| Measure | AI rating | People | Person style | Engine style |
|---|---|---|---|---|
| Chose the same move as the person | 800 | | 28% | 22% |
| | 1100 | | 33% | 27% |
| | 1400 | | 34% | 27% |
| Moves that lose more than a pawn | 800 | 18% | 20% | 9% |
| | 1100 | 9% | 6% | 2% |
| | 1400 | 6% | 2% | 2% |
| Backward moves | 800 | 12% | 12% | 17% |
| | 1100 | 14% | 14% | 18% |
| | 1400 | 12% | 14% | 15% |
| Half of all pauses are shorter than | 800 | 7 s | 8 s | |
| | 1100 | 5 s | 7 s | |
| | 1400 | 5 s | 6 s | |

The people were rated 950 to 1350, 1750 to 2100 and 1900 to 2400 on Lichess, with 1,459, 1,814 and 807 positions. The AI used the judgement of the head start. `tools/compare-with-people.js` makes such a table.

People often choose different moves in the same position, so nobody gets close to 100% in the first measure. In a separate test on 4,111 positions, the model's favourite move was the person's move 44% of the time. The best move of the engine alone was right 37% of the time. For comparison, [Maia](https://lichess.org/blog/X9PUixUAANCqFRSh/introducing-maia-a-human-like-neural-network-chess-engine), a research engine trained on far more games, reports up to 53%.

## Limits

- These tests compare moves with real games. Nobody has tested yet whether people can tell the AI from a person. The hidden game is a good way to try.
- From about 1100, it makes fewer big mistakes than people do. That can give it away.
- Above about 2000 it isn't available, however much the AI has learned, because the model was fitted to few players of that strength.
- It has no plans and no personal style that carry over from one move, or one game, to the next.
- It knows no clock. Its pauses don't get shorter in time trouble.

## Fair play

This style is for games inside this app, where everyone knows that an AI may be playing. Chess sites and tournaments forbid help from engines, whatever style they play in.
