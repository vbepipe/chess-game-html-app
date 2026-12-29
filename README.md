# Understudy chess

A chess game with an AI that learns from every game it plays. It runs in a browser from a single HTML file: nothing to install, no account, no server.

![A game against the AI in a paper theatre. The sky shows who is ahead, and an arrow shows a hint.](docs/images/game.jpg)

- **Three modes.** Play the AI, play a friend on the same screen, or watch two AIs play each other.
- **An AI that improves itself.** It studies each game, practises against itself, and replaces itself only with a version that clearly plays better. What it has learned is saved to a file that you keep.
- **Your choice of opponent.** Set the Elo rating, and whether the AI plays like an engine or like a person, with typical openings, mistakes and pauses.
- **A guessing game.** Hide who is the AI, and let someone guess from the moves.
- **Standard formats.** Games are saved and opened as PGN, positions as FEN.
- **Private.** The page is not allowed to contact any server. Your games stay on your device.

## Play

1. Download [index.html](index.html). (On GitHub, open the file and press the download button.)
2. Open it in a browser. It works without an internet connection.
3. Choose a mode and press **Start game**, or just move a piece.

The [user guide](docs/USER_GUIDE.md) explains everything else.

| The AI's progress | The end of a game |
|---|---|
| ![The Learning tab: a chart of the best rating of every version](docs/images/learning.jpg) | ![The result card after a checkmate, with confetti](docs/images/result.jpg) |

## Documentation

For players:

| Document | Contents |
|---|---|
| [User guide](docs/USER_GUIDE.md) | Playing, teaching the AI, files, settings, troubleshooting |
| [Changelog](CHANGELOG.md) | What is new in each version |

For developers, in a good order to read:

| Document | Contents |
|---|---|
| [Development](docs/DEVELOPMENT.md) | Setup, everyday work, conventions, how to change things, releases, maintenance |
| [Architecture](docs/ARCHITECTURE.md) | The system as a whole: layers, threads, state, flows, rules, decisions |
| [Modules](docs/MODULES.md) | What each file does |
| [Engine](docs/ENGINE.md) | Rules, judgement and search |
| [Learning](docs/LEARNING.md) | How the AI improves itself, with all numbers |
| [Person style](docs/HUMAN_STYLE.md) | How it plays like a person, and how close it gets |
| [Ratings](docs/RATINGS.md) | What an Elo rating means here, and how it was measured |
| [Data formats](docs/DATA_FORMATS.md) | Learning file, browser storage, PGN, data files |
| [Testing](docs/TESTING.md) | Tests, how to write them, what is not tested |
| [Rebuilding the data](docs/REBUILDING_DATA.md) | Training, rating measurements and the fit to human games |

To take part, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Development in short

You need Node.js 22 or later.

```sh
npm ci
npm run watch      # builds index.html after every change in src/
npm run check      # lint, build check and unit tests
npx playwright install && npm run test:browser
```

```text
index.html      the game, built from src/ and data/
src/core/       rules, search, learning, ratings, file formats: no page needed
src/show/       board, pieces, puppet, sound
src/app/        the game on the page
data/           trained AI, rating scale, model of human play, opening book
examples/       a trained AI and a game to open
scripts/        the build
tests/          unit tests, browser tests, random play
tools/          training, measuring ratings, fitting the person style
docs/           documentation
```

Edit the sources, not `index.html`. The build overwrites it.

## Put it online with GitHub Pages

1. Put these files in a public repository.
2. Open **Settings**, then **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose your main branch and the **/(root)** folder, then press **Save**.

After a short wait, the game is at `https://<your-username>.github.io/<repository-name>/`. Every visitor gets their own AI, which learns only in their browser.

## Good to know

- Ratings were measured against Stockfish 16 and are right to within about 100 points in most cases. They are not the ratings of Lichess, Chess.com or FIDE. See [how they were measured](docs/RATINGS.md).
- The AI improves how it judges positions, not its own program. Its progress levels off at about 2270. See [the limits of its learning](docs/LEARNING.md#limits).
- The game was tested in Chrome, Firefox and WebKit (the engine of Safari), at 14 screen sizes. It was not tested on real phones. See [what is not tested](docs/TESTING.md#what-is-not-tested).

## Licence

[MIT](LICENSE). You may use, change, share and sell this game, as long as the copyright notice and the licence text stay with it. It comes without any warranty.

The two typefaces keep their own licence, the SIL Open Font License. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists everything that comes from others.
