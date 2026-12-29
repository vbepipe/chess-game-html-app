# Rebuilding the data

The four files in `data/` were made by the scripts in `tools/`. You need this document only if you want to make them again, for example after a change to the evaluation, or with more games. To work on the rest of the game, you can leave them as they are.

## Contents

- [What depends on what](#what-depends-on-what)
- [What you need](#what-you-need)
- [The head start](#the-head-start)
- [The rating scale](#the-rating-scale)
- [The person style](#the-person-style)
- [The opening book](#the-opening-book)
- [The fonts](#the-fonts)
- [Afterwards](#afterwards)

## What depends on what

```mermaid
flowchart LR
  engine[src/core/engine.js] --> head[head-start.json]
  engine --> person[human-style.json]
  head --> person
  lichess[(Lichess games)] --> person
  lichess --> book[opening-book.txt]
  engine --> levels[levels.json]
  head --> levels
  person --> levels
  stockfish[(Stockfish)] --> levels
```

Work from left to right: head start, person style, rating scale. The opening book depends on nothing else.

## What you need

| For | You need |
|---|---|
| Head start | Node.js |
| Rating scale | Node.js, and [Stockfish 16](https://github.com/official-stockfish/Stockfish/releases/tag/sf_16). Another version works, but its ratings may differ. |
| Person style, opening book | Node.js and Python 3.11 or later with `pip install -r tools/human/requirements.txt`, a file of games from Lichess, about 3 GB of disk space, 8 GB of memory |
| Fonts | Python with `fonttools` and `brotli` |

The tools write what they pass on to each other into `tools/out/`. The times below are for two processor cores.

## The head start

```sh
node tools/train-head-start.js --minutes 30
```

It prints one line for each round. The learning file is written to `tools/out/understudy-learning.json` after every round, and you can open it in the game to look at the versions.

Luck plays a large part. Train several times (`--out` keeps the results apart), and take the best: load two of the files into the game one after the other, or let their versions play each other with `tools/lib/games.js`. The present head start needed 10 rounds, less than five minutes, and did not get better after that ([LEARNING.md](LEARNING.md#an-example-how-the-head-start-was-trained)).

To put a result into the game:

```sh
node tools/train-head-start.js --from tools/out/understudy-learning.json --minutes 0 --install
```

`--minutes 0` means that it doesn't train any further. It prints the strength (`raw`) of the version. Copy that number to `headRaw` in `data/levels.json`, and then measure the ratings again.

## The rating scale

[RATINGS.md](RATINGS.md) explains what the numbers mean. Measure four lists: two versions (`fresh`, `head`) in two styles (`engine`, `human`).

```sh
# steps that are strong enough to win games against Stockfish at 1320
node tools/measure-ratings.js --stockfish path/to/stockfish --version head --style engine --steps 4,5,6,7,8 --minutes 15

# the weaker steps, each against the next one
node tools/measure-ratings.js --neighbours --version head --style engine --steps 0,1,2,3 --minutes 3
```

1. Write the results of the first command into `data/levels.json`, rounded to tens.
2. Count down from the lowest of them with "counts as" from the second command.
3. The ratings must rise from step to step. If two steps change places, measure them longer.
4. Check the result the way the game uses it:

```sh
node tools/check-ratings.js --stockfish path/to/stockfish --version head --style engine --ratings 1400,1700,2000,2200 --minutes 15
```

A margin of ±50 points takes about 200 games. At high ratings that is an hour or more for each number.

## The person style

1. Download a month of games from [database.lichess.org](https://database.lichess.org) (standard chess, `.pgn.zst`). January 2020 was used. The beginning of the file is enough, because a file that is cut off can be read as well. The first 160 MB hold about 550,000 games.
2. Read the games. This takes under a minute.

   ```sh
   python tools/human/read_games.py lichess_db_standard_rated_2020-01.pgn.zst
   ```

3. Describe the positions, first many with a quick look, then fewer with all three looks:

   ```sh
   node tools/human/features.js --look quick
   node tools/human/features.js --look full --limit 30000
   ```

   The quick look takes about 5 minutes, the full look about 20. The files take about 2 GB.

4. Fit the model. This takes about 15 minutes.

   ```sh
   python tools/human/fit.py
   ```

   The line to look at is the last `test:`. With the data above, the present model has a loss of 1.82, and its favourite is the person's move in 44% of the positions.

5. Pack it, and compare the AI with real players:

   ```sh
   node tools/human/export.js
   node tools/compare-with-people.js --rating 1100 --from 1750 --to 2100 --positions 1800
   ```

6. Measure the ratings of the person style again.

If you change the features in `humanFeatures()`, keep `HF` and `HC` in `src/core/human.js` and `tools/human/fit.py` the same.

## The opening book

```sh
python tools/human/opening_book.py
```

It uses `tools/out/openings.txt` from `read_games.py`. A line gets into the book if it was played in at least 170 games (`--least`). With twice as many games, use twice that number, or the book grows.

## The fonts

`tools/make_fonts.py` cuts two typefaces down to the characters that the page uses. How to get them is described at the top of the script. You need this only if the page starts to use a character that is missing.

## Afterwards

```sh
npm run build
npm run check
npm run test:browser
```

Then update the numbers in these places: the tables in [ENGINE.md](ENGINE.md#the-judgement), [LEARNING.md](LEARNING.md#an-example-how-the-head-start-was-trained), [HUMAN_STYLE.md](HUMAN_STYLE.md#how-close-it-gets) and [RATINGS.md](RATINGS.md), the best ratings in [USER_GUIDE.md](USER_GUIDE.md), and the test "the best ratings are the ones in the documentation" in `tests/unit/players.test.js`. Describe the change in `CHANGELOG.md`, because the AI plays differently now.
