# Modules

What each file does, in the order in which the build joins them. [ARCHITECTURE.md](ARCHITECTURE.md) explains how they work together. Every function has a comment in the code. This list names the ones you will look for first.

## Contents

- [Where to look](#where-to-look)
- [Core](#core-srccore)
- [Show](#show-srcshow)
- [App](#app-srcapp)
- [Page, styles and fonts](#page-styles-and-fonts)
- [Data](#data-data)
- [Build scripts](#build-scripts-scripts)
- [Tests](#tests-tests)
- [Tools](#tools-tools)

## Where to look

| To change | Look in |
|---|---|
| The rules of chess, how positions are judged, the search | `src/core/engine.js` |
| How the AI learns | `src/core/coach.js`, `src/core/jobs.js`, `src/app/learning.js` |
| How the person style chooses moves | `src/core/human.js` |
| What a rating means | `src/core/ratings.js`, `data/levels.json` |
| PGN and FEN | `src/core/pgn.js` |
| The course of a game | `src/app/game.js`, `src/app/ending.js` |
| What a button does | `src/app/actions.js` |
| The look of pieces and board | `src/show/pieces.js`, `src/show/stage.js` |
| Colours and layout of the page | `src/style.css`, `src/app/start.js` |
| The sky | `src/app/sky.js` |
| What the puppet says, and when | `src/show/lines.js`, `src/app/speech.js` |
| Sounds | `src/show/sound.js` |
| Settings | `src/app/settings.js` |

## Core (`src/core/`)

Runs on the page, in workers and in Node. It uses nothing of the page.

| File | What it does | Main names |
|---|---|---|
| `basics.js` | Small helpers | `clamp`, `many`, `pad2`, `START_FEN` |
| `engine.js` | The rules, the judgement and the search. See [ENGINE.md](ENGINE.md). | `ChessEngine()` |
| `human.js` | The person style: describes each legal move, scores it with the fitted model, and draws one. See [HUMAN_STYLE.md](HUMAN_STYLE.md). | `humanFeatures()`, `humanScores()`, `humanChoose()`, `humanLoad()` |
| `jobs.js` | The jobs that run in workers | `workerMain()` |
| `coach.js` | One round of self-improvement: decides what to do, and leaves the work to the jobs. See [LEARNING.md](LEARNING.md). | `Coach`, `STUDY0`, `STUDY_RANGE` |
| `brain.js` | Makes, writes and reads the learning file | `newBrain()`, `writeBrain()`, `readBrain()`, `checksum()` |
| `ratings.js` | From an Elo rating to a way of playing, and the highest rating of a version. See [RATINGS.md](RATINGS.md). | `handicap()`, `humanStyle()`, `ceiling()`, `humanCeiling()`, `strength()`, `eloWord()` |
| `book.js` | The opening book of the person style | `bookMove()`, `bookLoad()` |
| `openings.js` | Names of openings | `OPENINGS`, `openingName()` |
| `pgn.js` | Games and positions as text | `writeGame()`, `readGame()`, `pgnName()` |

## Show (`src/show/`)

Draws and plays sounds. It doesn't know the state of the game.

| File | What it does | Main names |
|---|---|---|
| `pieces.js` | The drawings of the pieces and their eyes | `SHAPES`, `SKIN`, `sprite()`, `drawEyes()`, `drawPiece()` |
| `stage.js` | The board on its canvas: pieces, highlights, hops, falling king, arrow | `Stage`, `calm()` |
| `paper.js` | Torn pieces and confetti that fly over the window | `Fx` |
| `sound.js` | All sounds, made with the browser's synthesizer | `Sound` |
| `puppet.js` | The puppet that plays the AI: face, moods, hats | `Puppet` |
| `lines.js` | Everything the puppet says | `LINES` |

## App (`src/app/`)

Knows the game and the page.

| File | What it does | Main names |
|---|---|---|
| `util.js` | Page elements, safe text, storage, messages | `$()`, `esc()`, `store`, `cover()`, `fill()`, `note()`, `ask()`, `toast()` |
| `settings.js` | The settings, and what happens when one changes | `SETS`, `PREF`, `setPref()` |
| `pools.js` | Starts workers and hands jobs to them | `Pool`, `thinker`, `judge`, `gym`, `DROPPED` |
| `learning-file.js` | Holds, saves and loads what the AI has learned. Also downloads for other files. | `B`, `champ()`, `changed()`, `saveBrain()`, `loadBrain()`, `otherTab()`, `download()`, `restart()` |
| `players.js` | The choices on the setup screen, and the two players made from them | `cfg`, `makePlayers()`, `versionOf()`, `maxElo()`, `syncPlayers()` |
| `game.js` | The course of a game: start, moves, whose turn it is, looking back, keeping and resuming | `G`, `E`, `newGame()`, `commit()`, `nudge()`, `aiMove()`, `goTo()`, `record()`, `keep()`, `resume()`, `settled()` |
| `judge.js` | Scores positions for the sky, the strip and the comments | `judgeNow()`, `rescore()` |
| `speech.js` | When the puppet speaks, and which pieces look worried | `speak()`, `talk()`, `react()`, `mood()` |
| `ending.js` | The end of a game, the result card, playing again, the guess in a hidden game | `finish()`, `showBill()`, `guess()`, `again()`, `ENDS`, `WHY` |
| `learning.js` | Learning on this page: after a game and through training | `coach`, `learnFrom()`, `startTraining()`, `stopTraining()`, `refill()`, `studyStarts()`, `minis` |
| `sky.js` | Colours of the sky, sun and moon | `SKY`, `setSky()`, `placeSky()` |
| `panel-play.js` | The Play tab during a game, name plates, the strip below the board | `drawAll()`, `drawGame()`, `drawPlates()`, `drawStrip()` |
| `panel-setup.js` | The Play tab before a game | `drawSetup()`, `refreshSetup()`, `paintElo()` |
| `panel-learning.js` | The Learning tab: rating, chart, lessons in words, map of squares, versions | `drawTraining()`, `drawChart()`, `drawFacts()`, `drawHeat()`, `drawVersions()` |
| `tabs.js` | The three tabs | `showTab()` |
| `import-export.js` | Saving, copying and opening games | `savePgn()`, `openText()`, `openGame()` |
| `actions.js` | What the buttons do | `ACT` |
| `board-input.js` | Playing with a mouse, a finger or the keyboard | `select()`, `tryMove()`, `promote()` |
| `start.js` | Layout, and the start of the page. It also makes `window.UNDERSTUDY`. | `layout()`, `boot()` |

## Page, styles and fonts

| File | What it does |
|---|---|
| `src/index.html` | The page without its scripts and styles. The marks `/*FONTS*/`, `/*CSS*/`, `/*JS*/`, `/*LICENSE*/`, `/*OFL*/` and `/*VERSION*/` are replaced by the build. |
| `src/style.css` | All styles. Colours are variables at the top. |
| `src/fonts/` | Two typefaces, cut down to the characters that the page uses, and their licence |

## Data (`data/`)

Made by the tools, and described in [DATA_FORMATS.md](DATA_FORMATS.md). Don't edit them by hand, except `levels.json` after new measurements.

| File | Contents |
|---|---|
| `head-start.json` | The version of the AI that was trained in advance |
| `levels.json` | The measured rating scale |
| `human-style.json` | The fitted model of the person style |
| `opening-book.txt` | What people at four levels play in the opening |

`examples/` holds two files to try out: `trained-ai.json`, the learning file that the head start came from, and `opera-game.pgn`. The tests use the first one.

## Build scripts (`scripts/`)

| File | What it does |
|---|---|
| `parts.js` | The list of source files and their order. `load()` runs the core in Node, for tests and tools. |
| `build.js` | Builds `index.html`. `--check` only compares, `--watch` builds after every change. |

## Tests (`tests/`)

[TESTING.md](TESTING.md) explains how to run them.

| File | What it checks |
|---|---|
| `unit/rules.test.js` | Legal moves, positions, results, compared with published counts and with chess.js |
| `unit/notation.test.js` | Reading and writing moves |
| `unit/engine.test.js` | Judgement, search, mates, keys of positions |
| `unit/learning.test.js` | Jobs, coach, learning file |
| `unit/players.test.js` | Ratings, person style, opening book |
| `unit/pgn.test.js` | PGN and FEN, compared with chess.js |
| `unit/project.test.js` | Things that no single file shows: build, names, layers, no network, versions |
| `unit/docs.test.js` | Links, paths, commands and names in the documents |
| `unit/helpers.js` | Repeatable random numbers, random games, a pool without workers |
| `browser/*.spec.js` | The page in Chrome, Firefox and WebKit |
| `browser/game.js` | How the browser tests see and play the game |
| `soak.js` | Random actions, watched for contradictions |

## Tools (`tools/`)

Only needed to make the files in `data/` again. [REBUILDING_DATA.md](REBUILDING_DATA.md) explains how.

| File | What it does |
|---|---|
| `train-head-start.js` | Trains an AI from zero |
| `measure-ratings.js` | Measures the rating of every step of the scale against Stockfish |
| `check-ratings.js` | Checks whether a chosen rating is what the AI plays at |
| `compare-with-people.js` | Compares the AI's moves with those of real players |
| `human/read_games.py` | Reads games from Lichess |
| `human/features.js` | Describes positions from these games in numbers |
| `human/fit.py` | Fits the model of the person style |
| `human/export.js` | Packs the model into `data/human-style.json` |
| `human/opening_book.py` | Makes `data/opening-book.txt` |
| `make_fonts.py` | Cuts the fonts down |
| `screenshots.js` | Takes the pictures in `docs/images/` |
| `lib/pool.js`, `lib/stockfish.js`, `lib/games.js` | Shared: worker threads, Stockfish, matches and ratings |
