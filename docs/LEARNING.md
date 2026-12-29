# How the AI learns

The AI improves itself in a loop: it plays, studies the games, changes how it studies, and lets a new version take over only if that version clearly wins. This document explains each step with its numbers. The code is in `src/core/coach.js` (what to do), `src/core/jobs.js` (the work) and `src/app/learning.js` (when to do it).

## Contents

- [What "self-improvement" means here](#what-self-improvement-means-here)
- [After a real game](#after-a-real-game)
- [One round of training](#one-round-of-training)
- [Step 1: practise](#step-1-practise)
- [Step 2: study](#step-2-study)
- [Step 3: compare the students](#step-3-compare-the-students)
- [Step 4: the match for the title](#step-4-the-match-for-the-title)
- [Versions](#versions)
- [An example: how the head start was trained](#an-example-how-the-head-start-was-trained)
- [Changing the numbers](#changing-the-numbers)
- [Limits](#limits)

## What "self-improvement" means here

Three things improve, each on top of the others:

1. **How it plays.** 440 weights decide how it judges a position ([ENGINE.md](ENGINE.md#the-judgement)). Training changes them.
2. **What it learns from.** A better version plays better practice games, and the next version learns from those.
3. **How it learns.** Every round tries slightly different study settings, and keeps them if they produce a better student.

This is recursive self-improvement within fixed limits. The AI changes numbers, not its own program. It can't change the search, add ideas to its judgement, or do anything outside the game.

## After a real game

`learnFrom()` handles every finished game, whether you played it, watched it or opened it from a file. Games with fewer than 10 half-moves are skipped, and so are two-player games if that setting is off.

1. **Review.** The current version scores every position, looking at 4,000 positions each time.
2. **Study material.** The positions of the game go into `coach.buffer`. A game with a person counts five times as much as a practice game, an AI vs AI game twice as much.
3. **Position memory.** For every position in the game, `B.memory` stores how often it was reached, how many points the side that moved there got, and how large its mistake was. A move counts as a mistake if it lost more than 0.9 pawns in a position that was not already decided. 60% of the loss is remembered, up to 1.6 pawns.
4. **Practice.** One smaller round of training starts in the background, if that setting is on.

The position memory works at once, without any training. Before the AI chooses a move, `aiMove()` looks up the position after each legal move and turns the memory into a bonus or a malus in hundredths of a pawn:

```text
n     = times reached, at most 4
share = points / times reached
value = (share - 0.5) * 2 * n * (22 if share < 0.5, otherwise 9) - remembered mistake
```

So a move that led to four defeats costs 0.88 pawns, plus the remembered mistake. When that makes the AI avoid a move, it says so. The memory keeps 20,000 positions and forgets the oldest first.

## One round of training

```mermaid
flowchart LR
  P[1 Practise] --> S[2 Study: two students]
  S --> T[3 Compare the students]
  T --> M[4 Match for the title]
  M -->|clear win| N[New version]
  M -->|clear loss, or 6 failures| R[Challenger starts again from the current version]
  M -->|neither| K[Challenger keeps studying]
  N --> P
  R --> P
  K --> P
```

`Coach.cycle()` runs one round. The sizes depend on what started it:

| | Start training | After a real game |
|---|---:|---:|
| Practice games | 200 | 120 |
| Pairs of games between the students | 20 | 10 |
| Most pairs in the match for the title | 150 | 100 |

"Start training" repeats rounds until you stop it. After a game there is one round.

## Step 1: practise

The job `practice` plays quick games between the challenger, the current version and one of the four latest older versions, picked anew for each round. Each move looks at about 700 positions, give or take 20%.

- **Openings.** A game starts from a position after some random moves (`plies`, one of the study settings), as long as neither side is more than 1.4 pawns ahead. In 3 of 10 games the random moves start from a position of a recent real game, so the AI practises what it meets.
- **Variety.** For the first 12 half-moves, a small random error is added to the judgement.
- **Short endings.** A game that is clearly decided for 6 half-moves in a row (more than 9 pawns) ends there, and any game ends after 260 half-moves.
- **What is kept.** For each position: the ideas that applied, the score from White's view, and whether the position is quiet enough to learn from. The ideas are read at the end of the expected line, not on the board, because that is the position that was really judged.

The buffer holds 800 games. When it is full, the oldest practice games go first and real games last. After a new version takes over, it is cut to 320, because games by a much weaker version teach old habits.

## Step 2: study

The job `study` improves the weights with temporal-difference learning, TD(λ). The idea is that a judgement should agree with what the game showed later.

For every position, a target is worked out from the end of the game backwards. Scores are turned into chances of winning between 0 and 1 first:

```text
chance(score) = 1 / (1 + 10 ^ (-score / 400))
target(last)  = lambda * result + (1 - lambda) * result
target(t)     = lambda * target(t + 1) + (1 - lambda) * chance(score(t + 1))
```

With `lambda` 1 only the final result counts. With smaller values the AI trusts its own later judgement more.

The weights are then changed in small steps that reduce the difference between the judgement and the target. Each step takes 200 random positions and uses the method Adam. The step size falls by 70% over the course of a study. There are 8 passes over the material, but at most 2,000 steps. The result is the average of all weights in the second half of the steps, which is steadier than the last step alone.

Two things are fixed: the middlegame value of a pawn stays at 100, as the unit of measurement, and weights other than the values of the pieces are pulled gently towards 0 (`decay`).

### The study settings

| Setting | Start | Limits | Meaning |
|---|---:|---|---|
| `lr` | 1.5 | 0.2 to 6 | Size of each step, in hundredths of a pawn |
| `lambda` | 0.8 | 0.2 to 1 | How much the final result counts |
| `decay` | 8 | 0.1 to 60 | Pull towards simple ideas |
| `plies` | 5 | 2 to 12 | Random moves before a practice game |

Two students start from the same challenger and study the same games. Student A uses the current settings. Student B uses changed ones, made by `mutate()`: each setting is multiplied by a random factor that is usually between 0.5 and 2, and `lambda` moves by up to 0.3.

## Step 3: compare the students

The students play 20 pairs of games. A pair is the same opening played twice with colours swapped, so a lucky opening helps nobody. If B scores more than 53%, its settings become the new study settings and are written to `studyLog`. The student that did better becomes the challenger.

## Step 4: the match for the title

The challenger plays the current version, again in pairs. After every few games, a sequential probability ratio test (SPRT) weighs the results. It compares two assumptions: "the challenger is not better" (0 Elo) and "the challenger is 30 Elo better".

| Value of the test | What happens |
|---|---|
| Above 2.94 | The challenger becomes the new version |
| Below −2.94 | It loses, and the next challenger starts again from the current version |
| In between after the last game | No verdict. It stays the challenger and studies on. |

2.94 is the natural logarithm of 0.95 / 0.05: each verdict is wrong in about 5% of cases. After each failure the next match may be longer, up to 2.6 times, because smaller gains need more games to prove.

Two things help when progress stops. After six failures in a row the challenger starts again from the current version, and after every third failure practice games look at 40% more positions for each move, up to 3,000.

## Versions

A new version gets a number, its 440 weights, the date, and the result of its match. `raw` is its strength: the gain over the previous version, worked out from the match, added to the previous strength. The game turns `raw` into the highest rating on the slider ([RATINGS.md](RATINGS.md#versions-in-between)).

The file keeps the original and the latest 39 versions. You can go back to any of them in the Learning tab.

## An example: how the head start was trained

`examples/trained-ai.json` is the learning file that the head start came from. Load it in the Learning tab to look at the versions. It was trained from zero with two workers. Every number comes from the file.

| Version | Practice games so far | Match against the version before | `raw` | Best rating |
|---:|---:|---|---:|---:|
| 0 | 0 | | 0 | 1540 |
| 1 | 200 | +63 =15 −30 | 110 | 1690 |
| 2 | 400 | +109 =56 −75 | 159 | 1760 |
| 3 | 600 | +61 =29 −30 | 251 | 1880 |
| 4 | 1,200 | +57 =11 −28 | 359 | 2030 |
| 5 | 1,400 | +124 =41 −87 | 411 | 2100 |
| 6 | 1,800 | +71 =32 −41 | 484 | 2210 |
| 7 | 2,000 | +139 =49 −100 | 532 | 2270 |

Version 7 was reached after less than five minutes. The AI changed its study settings three times on the way: it now takes smaller steps (`lr` from 1.5 to 0.66) and starts practice games after 2 random moves instead of 5.

Training went on for another 15 rounds with 3,000 more practice games, but no further version won its match. (The file holds the first 9 of these rounds.) That is where this method levels off: the 220 ideas are used about as well as they can be.

## Changing the numbers

- Sizes of a round: `startTraining()` in `src/app/learning.js`, and the defaults in the constructor of `Coach`.
- Study settings and their limits: `STUDY0` and `STUDY_RANGE` in `src/core/coach.js`.
- Weight of real games: `weight` in `learnFrom()`.
- Strictness of the test: 2.94 and the 30 Elo in `versus()`.

`tools/train-head-start.js` runs the same loop without a browser and prints one line for each round. Use it to try out a change, and compare several runs, because luck plays a large part in a single one.

## Limits

- **It levels off.** To get further, the AI would need more ideas in its judgement or a different kind of judgement altogether, such as a small neural network.
- **`raw` flatters.** Versions of the same program beat each other by more than they would beat strangers. The rating scale corrects for this at both ends, where it was measured.
- **Real games teach little by themselves.** One game is a few dozen positions, against thousands from practice. Their direct effect is the position memory, and practice games that start from their positions.
