# Ratings

What an Elo rating means in this game, how a rating is turned into a way of playing, how it was measured, and how far you can trust it. The code is in `src/core/ratings.js`, the numbers are in `data/levels.json`.

## Contents

- [What the numbers mean](#what-the-numbers-mean)
- [From a rating to a way of playing](#from-a-rating-to-a-way-of-playing)
- [The best rating](#the-best-rating)
- [Versions in between](#versions-in-between)
- [How the scale was measured](#how-the-scale-was-measured)
- [How accurate it is](#how-accurate-it-is)
- [Changing the scale](#changing-the-scale)

## What the numbers mean

An Elo rating says what to expect of a game between two players. If one is rated 100 points higher, that player scores about 64% on average, with 200 points about 76%, and with 400 points about 91%.

The scale here is that of [Stockfish](https://stockfishchess.org) 16, which can limit itself to a rating between 1320 and 3190 (`UCI_Elo`). Its authors tied that scale to a rating list of chess programs, the CCRL. So a rating of 1500 in this game means: it scores about half the points against Stockfish 16 limited to 1500.

It is not the scale of Lichess, Chess.com or FIDE, and there is no reliable way to convert it. As a guide for the lower end, playing like a person at 800 makes big mistakes about as often as Lichess players rated 950 to 1350 ([HUMAN_STYLE.md](HUMAN_STYLE.md#how-close-it-gets)).

## From a rating to a way of playing

### Like an engine

`handicap()` returns two numbers: how many positions the AI may look at for a move, and how large the random error in its judgement is. The scale has nine steps, and ratings between two steps get values between them.

| Step | Positions | Error, in pawns | Rating of a new AI | Rating of the head start |
|---:|---:|---:|---:|---:|
| 0 | 40 | 2.6 | 60 | 140 |
| 1 | 60 | 1.8 | 180 | 280 |
| 2 | 120 | 1.3 | 350 | 450 |
| 3 | 300 | 0.9 | 540 | 680 |
| 4 | 1,000 | 0.6 | 750 | 900 |
| 5 | 4,000 | 0.35 | 980 | 1170 |
| 6 | 16,000 | 0.18 | 1210 | 1650 |
| 7 | 64,000 | 0.06 | 1360 | 1970 |
| 8 | 250,000 | 0 | 1540 | 2270 |

The slider starts at 400, so the lowest steps are used only to work out values between them.

### Like a person

`humanStyle()` does the same with its own nine steps: which players to imitate, how loosely, and how many moves are played on instinct. [HUMAN_STYLE.md](HUMAN_STYLE.md#how-a-move-is-chosen) explains these numbers.

| Step | Level | Looseness | Instinct | Rating of a new AI | Rating of the head start |
|---:|---:|---:|---:|---:|---:|
| 0 | 600 | 1.6 | 100% | 330 | 390 |
| 1 | 900 | 1.1 | 100% | 590 | 630 |
| 2 | 1300 | 1.05 | 100% | 780 | 900 |
| 3 | 1700 | 1 | 100% | 930 | 1060 |
| 4 | 2100 | 1 | 100% | 980 | 1130 |
| 5 | 2400 | 1 | 100% | 1015 | 1170 |
| 6 | 2400 | 1 | 60% | 1160 | 1420 |
| 7 | 2400 | 1 | 30% | 1340 | 1650 |
| 8 | 2400 | 1 | 0% | 1590 | 1970 |

"Level" is on the scale of Lichess, because the games came from there. That is why it is higher than the rating.

## The best rating

`ceiling()` is the rating of the last step: the best a version can do. The slider stops there. `humanCeiling()` is the same for playing like a person, and never higher than `ceiling()`.

| Version | Like an engine | Like a person |
|---|---:|---:|
| New AI | 1540 | 1540 |
| Head start | 2270 | 1970 |

## Versions in between

Only two versions were measured: a new AI and the head start. Every other version is placed between them by its strength in training (`raw`), which adds up the gains from the matches it won:

```text
r      = raw / raw of the head start      (0 for a new AI, at most 1.12)
rating = rating of the new AI + r * (rating of the head start - rating of the new AI)
```

This is an estimate. A version that gained its strength in another way than the head start can be better or worse than the slider says.

## How the scale was measured

1. **Strong steps** (4 or 5 and above) played against Stockfish 16, limited to a rating close to their own. Each opening was played twice with colours swapped, starting from a level position after four random moves. Stockfish had 40 to 60 milliseconds for a move. That is enough, because at these ratings it chooses its move after a very short look. The rating is the one that explains the results best.
2. **Weak steps** lose nearly every game against Stockfish at 1320, its lowest rating. They played against the next step instead, and the differences were counted down from the strong steps. Neighbours of this kind share their knowledge, and beat each other by more than they would beat strangers. Where both could be measured, 100 points between neighbours were about 60 points against Stockfish. So the differences were multiplied by 0.6.
3. The results were smoothed by hand and rounded.

`tools/measure-ratings.js` does steps 1 and 2.

## How accurate it is

`tools/check-ratings.js` asks for a rating in the same way as the slider does, and plays against Stockfish 16 at that rating, 13 minutes for each line. The margins of error are 95%.

| Plays like | Version | Rating asked for | Rating measured | Games |
|---|---|---:|---:|---:|
| An engine | New AI | 1400 | 1429 ± 75 | 84 |
| An engine | New AI | 1520 | 1711 ± 176 | 20 |
| An engine | Head start | 1400 | 1424 ± 46 | 216 |
| An engine | Head start | 1700 | 1709 ± 48 | 204 |
| An engine | Head start | 2000 | 2092 ± 96 | 54 |
| An engine | Head start | 2200 | 2258 ± 115 | 36 |
| A person | New AI | 1400 | 1347 ± 102 | 46 |
| A person | New AI | 1520 | 1498 ± 171 | 16 |
| A person | Head start | 1400 | 1356 ± 99 | 48 |
| A person | Head start | 1600 | 1619 ± 93 | 54 |
| A person | Head start | 1800 | 1844 ± 140 | 24 |
| A person | Head start | 1950 | 2066 ± 136 | 28 |

In 10 of 12 cases the measured rating is within 100 points of the one asked for. In 11 of 12 the difference is smaller than the margin of error. The exception is a new AI close to its best, which seems to be stronger than the slider says. The lines with few games say little by themselves.

- **Below 1320** the scale rests on step 2 above, so ratings there are rougher.
- **Full strength means 250,000 positions** for each move. That number is fixed, so a faster computer makes the AI quicker, not stronger. On a very slow device, a limit of 8 seconds for each move can make it weaker.
- **Learning changes the strength at every rating.** A version that you train yourself is placed by the estimate above.

## Changing the scale

If you change how the AI plays, the scale no longer fits. [DEVELOPMENT.md](DEVELOPMENT.md#changing-the-evaluation) lists which changes matter, and [REBUILDING_DATA.md](REBUILDING_DATA.md#the-rating-scale) has the commands to measure again.
