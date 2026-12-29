# The engine

`src/core/engine.js` holds the rules of chess, the judgement of positions and the search for a good move. `ChessEngine(ttBits)` makes an engine with one position in it. Engines are independent, so the page and its workers can have as many as they need.

## Contents

- [Using an engine](#using-an-engine)
- [Board, pieces and moves](#board-pieces-and-moves)
- [Making and taking back moves](#making-and-taking-back-moves)
- [Keys and repetitions](#keys-and-repetitions)
- [The judgement](#the-judgement)
- [The search](#the-search)
- [Scoring every move](#scoring-every-move)
- [Limits](#limits)

## Using an engine

```js
const core = require('./scripts/parts').load();
const E = core.ChessEngine();

E.setFen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'); // '' if all is well, otherwise a sentence
const result = E.search({ nodes: 20000 });
E.san(result.move); // 'Rd8#'
E.make(result.move);
E.status(); // 'checkmate'
```

In the browser's console, `UNDERSTUDY.E` is the engine of the current game. Don't make moves on it, or the page loses track.

| Function | What it does |
|---|---|
| `setFen(fen)`, `getFen()` | Set up or read the position. `setFen()` returns an error text or `''`. |
| `legal()` | All legal moves |
| `make(m)`, `unmake()` | Play a move, take it back. `make()` returns `false` if the move leaves the own king in check, and then nothing has changed. |
| `status()` | `''`, `checkmate`, `stalemate`, `material`, `repetition` or `fifty` |
| `inCheck()`, `attacked(square, side)`, `reps()`, `insufficient()` | Details of the position |
| `san(m)`, `fromSan(text)`, `uci(m)`, `fromUci(text)` | Moves to text and back. The two that read return 0 for a move that isn't legal. |
| `search({nodes, time, depth, bias, noise, rand})` | Finds the best move: `{move, score, depth, nodes, pv}` |
| `rank({depths, nodes, time})` | Scores every move at several depths, for the person style |
| `setWeights(w)`, `freshWeights()` | Load learned weights. The weights of an untrained AI. |
| `evaluate()`, `trace()` | Judge the position without looking ahead. What the judgement added up, for learning. |
| `key()` | A short text that names the position |
| `perft(depth)` | Counts all lines of play, to test the rules |
| `name(square)`, `sq(text)`, `kingSq(side)`, `pstIndex(type, square, black)` | Small helpers |

`ttBits` sets the size of the table of positions already searched, as a power of two. Use a small number such as 8 when you only need the rules.

## Board, pieces and moves

The board is an array of 128 fields, of which half are used ("0x88 board"). A square is `rank * 16 + file`, so a1 is 0, h1 is 7 and a8 is 112. A step over the edge always sets a bit of `0x88`, which makes the test for the edge a single operation.

| Value | Meaning |
|---|---|
| 0 | Empty |
| 1 to 6 | White pawn, knight, bishop, rook, queen, king |
| 9 to 14 | The same for Black (plus 8) |

A move is one whole number:

| Bits | Contents |
|---|---|
| 0–6 | From square |
| 7–13 | To square |
| 14–17 | Captured piece, or 0 |
| 18–20 | Type of the new piece when a pawn promotes, or 0 |
| 21–22 | 1 en passant, 2 castling, 3 a pawn's double step |

`gen()` writes possible moves without testing whether the own king is left in check. `make()` finds that out.

## Making and taking back moves

`put()`, `take()` and `slide()` are the only functions that change the board. They keep everything up to date that depends on it: lists of pieces, the key of the position, the sums of the judgement, and counts of material. What can't be worked out backwards (castling rights, en passant, the counter for the 50-move rule, the key) is stored for every half-move.

The en passant square is kept only if a pawn can really capture there. That is the usual form of FEN today, and it matters for repetitions: two positions are the same only if the same moves are possible.

## Keys and repetitions

Every position has a key of 64 bits, in two halves, made by combining random numbers for each piece on each square. The random numbers come from a generator with a fixed start. **Don't change it, or the order in which it is called.** The position memory in every learning file depends on these keys. A test compares two of them.

## The judgement

`evaluate()` judges a position as a sum of ideas, each counted and multiplied by a learned weight. There are 220 ideas with two weights each, one for the middlegame and one for the endgame, so 440 weights. The more pieces are left, the more the middlegame weight counts.

| Ideas | Number | What they are |
|---|---|---|
| Material | 5 | What a pawn, knight, bishop, rook and queen are worth |
| Squares | 192 | What each of the six pieces gains or loses by standing on a square. The left and right half of the board share weights, so there are 32 for each. |
| Other | 23 | The list below |

An untrained AI knows only the usual values of the pieces: 100, 320, 330, 500 and 900. All other weights are 0. The last two columns show what the head start learned, in hundredths of a pawn.

| Name | What is counted, own minus enemy | Middlegame | Endgame |
|---|---|---:|---:|
| `mobN`, `mobB`, `mobR`, `mobQ` | Squares that the piece can go to, minus a usual number (4, 6, 7, 12) | 1.8, 2.4, 2.8, 2.2 | 7.4, 2.3, 3.1, 6.1 |
| `bishopPair` | Two bishops | 19.4 | 10.5 |
| `doubled` | Pawns that share a file with another own pawn | 1.1 | −1.8 |
| `isolated` | Pawns without own pawns on the files next to them | −1.4 | 1.2 |
| `connected` | Pawns with an own pawn beside them or diagonally behind | 1.3 | 3.2 |
| `pass2` to `pass7` | Passed pawns, by the rank they have reached | −8.1, −6.9, −7.9, −13.5, 6.2, 17.4 | −9.3, −12.5, −5.1, 22.2, 53.1, 87 |
| `passKing` | From rank 4: how much closer the own king is to the passed pawn than the enemy king | −10.9 | 14.5 |
| `rookOpen` | Rooks on files without pawns | 41.8 | −6.5 |
| `rookSemi` | Rooks on files with enemy pawns only | 8.2 | 16.9 |
| `shield` | Pawns in front of a king on its first two ranks | 3 | −5.6 |
| `kingOpen` | Files on and next to the king without an own pawn | −9.2 | −8.4 |
| `kingAttack` | Attacks of pieces on the enemy king and the squares around it | 6.7 | −4.1 |
| `pawnThreat` | Enemy pieces attacked by a pawn | 29.7 | 8.7 |
| `outpost` | Knights and bishops on rank 4 to 6, guarded by a pawn | 6.8 | 5.5 |
| `tempo` | Being the side to move | 7 | −4.1 |

`shield` and `kingOpen` count only while the enemy has more than a queen's worth of pieces.

Two corrections come on top. They aren't learned, and positions that need them aren't used for learning:

- Without pawns, a small advantage in pieces rarely wins, so the score is divided by 6.
- Against a bare king, the score grows when that king stands near the edge and the other king is close.

`count()` does the counting for both `evaluate()` and `trace()`, so playing and learning always see the same thing. To add an idea, see "Changing the evaluation" in [DEVELOPMENT.md](DEVELOPMENT.md#changing-the-evaluation).

## The search

`search()` looks one half-move deeper each time until it reaches its limit of positions, time or depth. It is an alpha-beta search with the usual refinements:

| Technique | Where | Details |
|---|---|---|
| Main line search | `ab()` | The first move is searched fully, the others only to see whether they beat it |
| Table of known positions | `ab()` | 2¹⁹ entries for real moves, 2¹⁶ for practice games |
| Longer in check | `ab()` | One half-move deeper |
| Far ahead already | `ab()` | Up to depth 3, stop if the score is 110 per half-move above what is needed |
| Passing | `ab()` | If even passing keeps the advantage, stop. Not in check, not in pawn endings. |
| Order of moves | `ab()` | Best move from the table, captures (valuable pieces first), new queens, two moves that worked at this depth, then moves that worked elsewhere |
| Hopeless quiet moves | `ab()` | Skipped at depth 1 and 2 if 120 per half-move behind |
| Late quiet moves | `ab()` | Skipped up to depth 3 after 5 + 3 × depth² moves. From depth 3 and the fourth move, searched 1 to 3 half-moves less deeply. |
| Until it is quiet | `qs()` | At the end of each line, captures are played out |
| Repetitions | `ab()` | A position that has been on the board before counts as a draw at once |

Three inputs change the result on purpose:

- `bias` adds hundredths of a pawn to single moves on the board: what the AI remembers from earlier games, a little variety in the opening, and natural moves for the person style.
- `noise` adds a random error to each move. Lower ratings use it.
- `rand` replaces `Math.random`, so that a search can be repeated exactly.

A score of `MATE - n` (`MATE` is 30000) means checkmate in `n` half-moves.

## Scoring every move

`rank()` gives every legal move a score at depth 1, 3 and 5. The person style needs this: a move that looks good at first sight and bad after a longer look is a typical human mistake. Moves that are four pawns worse than the best one all get that limit as their score, which saves time.

## Limits

- The search assumes that passing is never better than moving, except in pawn endings. In rare positions where every move loses something, it can overlook that.
- It knows no endgame tables and has no opening book of its own. (The person style has one.)
- A search ends by itself at depth 40, and lines are followed for at most 64 half-moves.
- One engine can hold games of up to 12,000 half-moves.
