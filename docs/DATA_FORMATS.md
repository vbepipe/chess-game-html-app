# Data formats

Every kind of data that the game reads or writes. If you change one, change `readBrain()` or `readGame()` with it, and this document.

## Contents

- [The learning file](#the-learning-file)
- [Browser storage](#browser-storage)
- [Games: PGN](#games-pgn)
- [Positions: FEN](#positions-fen)
- [Rating scale: levels.json](#rating-scale-levelsjson)
- [Head start: head-start.json](#head-start-head-startjson)
- [Person style: human-style.json](#person-style-human-stylejson)
- [Opening book: opening-book.txt](#opening-book-opening-booktxt)
- [Files between the tools](#files-between-the-tools)

## The learning file

`understudy-learning.json` holds everything the AI has learned. On the page it is the object `B`. The code is in `src/core/brain.js`.

| Field | Type | Contents |
|---|---|---|
| `checksum` | text | FNV-1a hash (32 bits, 8 hexadecimal digits) of the JSON text of all other fields |
| `format` | text | Always `understudy-learning` |
| `version` | number | Version of the format, now 1. A file with a higher number is refused. |
| `created`, `saved` | number | Times in milliseconds since 1970 |
| `champion` | number | Index in `versions` of the version in use |
| `versions` | list | See below. Always at least one. |
| `challenger` | object | `w`: weights of the student that is still learning, or `null`. `fails`: matches in a row that it has not won. |
| `study` | object | The current study settings: `lr`, `lambda`, `decay`, `plies` |
| `studyLog` | list | The last 60 changes to the study settings that were kept: the settings, `cycle` (round) and `s` (score in percent) |
| `depth` | number | Positions that a practice move looks at, 700 to 3,000 |
| `memory` | object | Position memory: key of a position to `[times reached, points for the side that moved there, remembered mistake]` |
| `totals` | object | `real`, `practice`, `match`: games so far. `cycles`: rounds of training. |
| `games` | list | The last 300 real games, see below |

A version:

| Field | Contents |
|---|---|
| `id` | 0 for the original, then counting up |
| `w` | 440 weights, see below |
| `raw` | Strength: Elo gained since the original, added up from the matches |
| `date` | When it took over |
| `games` | Practice and real games up to then |
| `match` | `{w, d, l}`: wins, draws and losses in the match that it won |
| `head` | `true` if it is the head start |

A stored game:

| Field | Contents |
|---|---|
| `d` | When it was played |
| `w`, `b` | Names of White and Black |
| `r` | Result, as in PGN |
| `s` | Starting position as FEN, only if it isn't the usual one |
| `k` | Weight as study material: 5 with a person, 2 for AI vs AI |
| `m` | The moves, such as `e2e4 e7e5 g1f3` |

### The 440 weights

Weights come in pairs: even index for the middlegame, odd index for the endgame. With `i` as the number of an idea, `w[2 * i]` and `w[2 * i + 1]` belong to it.

| Idea | Contents |
|---|---|
| 0 to 4 | Material: pawn, knight, bishop, rook, queen |
| 5 to 196 | Squares: 32 for each piece type, in the order pawn, knight, bishop, rook, queen, king. `pstIndex()` finds the right one. |
| 197 to 219 | The ideas in `EXTRA`, in that order. [ENGINE.md](ENGINE.md#the-judgement) lists them. |

### How a file is read

`readBrain()` refuses a file that isn't JSON, has another `format`, a higher `version`, or no usable version of the AI. Everything else is repaired: numbers are put within limits, and entries that make no sense are dropped. If the checksum doesn't fit, the page asks before it uses the file.

### Changing the format

- A new field needs a starting value in `newBrain()`, a check in `readBrain()`, and a line in this document. Older files then get the starting value, and `version` can stay 1.
- If old versions of the game would misread the new file, raise `version`, and let `readBrain()` convert older files.
- A different number of weights makes every existing learning file useless. See "Changing the evaluation" in [DEVELOPMENT.md](DEVELOPMENT.md#changing-the-evaluation).

## Browser storage

| Key in `localStorage` | Contents |
|---|---|
| `understudy.brain` | The learning file, as above |
| `understudy.game` | The unfinished game: `mode`, `start`, `m` (moves), `sc` (scores), `d` (date), `sw` (colours swapped), `tags`, `P` (players, with `v` for the version: `now`, `head` or a number), `flip`, `hide` |
| `understudy.cfg` | The choices on the setup screen: `mode`, `side`, `elo`, `ver`, `style`, `speed`, `again`, `pause`, `hide`. `elo`, `ver` and `style` have three entries: White and Black in AI vs AI, and the AI you play against. |
| `understudy.prefs` | The settings, each `true` or `false` |

Pages opened as files share their storage in some browsers, and so do all GitHub Pages sites of one account. The prefix `understudy.` keeps other pages out of the way.

## Games: PGN

`writeGame()` writes PGN in the usual export format: the seven standard tags first, lines of less than 80 characters, moves in standard notation. It adds:

| Tag | When |
|---|---|
| `WhiteElo`, `BlackElo` | The rating of an AI, or what the file said for an opened game |
| `WhiteType`, `BlackType` | `human` or `program`, for games with an AI |
| `SetUp`, `FEN` | The game didn't start from the usual position |
| `Opening` | The name, if it is known |
| `PlyCount`, `Termination` | Number of half-moves, and `normal` or `unterminated` |

A game that ended by resigning has a comment that says so. In a hidden game that nobody has guessed yet, both names are `?`, the types and ratings are missing, and the event says that one side is an AI.

`readGame()` reads the first game of a text. It skips comments, side lines, move numbers and marks such as `!?`, `$1` or `+-`. It understands `e4`, `Nf3`, `Ngf3`, `Ng1-f3`, `e2e4`, `O-O`, `0-0` and `e8=Q`. It refuses other variants of chess, and any move that isn't legal, with a sentence that names the move.

## Positions: FEN

`setFen()` reads all six fields. The last ones may be missing. It refuses a position that can't be played: a wrong number of ranks, squares or kings, pawns on the first or last rank, more pieces than promotions could explain, or a side that could take the king. Castling rights that don't fit the position are dropped, and so is an en passant square where nothing can be captured.

## Rating scale: levels.json

| Field | Contents |
|---|---|
| `steps` | Nine steps for playing like an engine, from weak to strong: `[positions to look at, random error in hundredths of a pawn]` |
| `fresh` | The measured rating of each step for an untrained AI |
| `head` | The same for the head start |
| `headRaw` | `raw` of the head start. Versions in between are placed in proportion. |
| `human` | The same for playing like a person: `steps` with `[level to imitate, looseness, share of moves on instinct]`, `fresh` and `head` |

[RATINGS.md](RATINGS.md) explains how the scale is measured and used.

## Head start: head-start.json

A version as in the learning file, with the fixed `id` `head`: `{id, w, raw, head, date}`. `raw` must be the same number as `headRaw` in `levels.json`. A test checks it.

## Person style: human-style.json

The model of [HUMAN_STYLE.md](HUMAN_STYLE.md). `tools/human/export.js` writes it and `humanLoad()` unpacks it.

| Field | Contents |
|---|---|
| `h1`, `h2` | Units in the two hidden layers of the network (40, 20) |
| `table` | Base64 of 8-bit numbers: three for each possible pair of squares (middlegame, endgame, level), in the order of `humanCells()` |
| `scale` | What to multiply the three tables by |
| `net` | Base64 of 16-bit numbers: all weights of the network, one part after the other |
| `parts` | `[name, number of weights, scale]` for each part of `net`: `a`, `ab` first layer, `b`, `bb` second layer, `c`, `cb` output, `lin` linear part. A second `b` in the name means the bias. |
| `time` | `w`: ten weights of the thinking time. `sd`: how much chance there is. |
| `quit` | Four weights of the chance to resign |

## Opening book: opening-book.txt

One long line of text. `bookLoad()` unpacks it.

```text
e4.opnj(e5.libQ(Nf3.kopr Nc3.dcbh) c5.TWXa) d4.VVTT
```

- A move, a full stop, and four characters. Each character is a number from 0 to 63 (`A` to `Z`, `a` to `z`, `0` to `9`, `+`, `/`): how often the move is played at the four levels, in 63rds.
- The replies follow in brackets. Moves next to each other are separated by a space.

## Files between the tools

`tools/out/` holds what the tools pass on to each other. Nothing in it is committed.

| File | Written by | Contents |
|---|---|---|
| `games.jsonl`, `openings.txt` | `human/read_games.py` | Games and openings from Lichess. The fields are described at the top of the script. |
| `quick-*`, `full-*` with the endings `.f16`, `.cell`, `.pos` | `human/features.js` | Positions as numbers. The layout is described at the top of the script. |
| `model.json` | `human/fit.py` | The fitted model with full precision |
| `understudy-learning.json` | `train-head-start.js` | A learning file |
