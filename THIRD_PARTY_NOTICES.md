# Third-party notices

## Part of the game

| What | Where | Terms |
|---|---|---|
| Typeface [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts). Copyright 2023 The Caprasimo Project Authors. | `src/fonts/`, and embedded in `index.html` | [SIL Open Font License 1.1](https://openfontlicense.org) |
| Typeface [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans). Copyright 2013 The Alegreya Sans Project Authors. | `src/fonts/`, and embedded in `index.html` | [SIL Open Font License 1.1](https://openfontlicense.org) |
| Statistics from the [Lichess open database](https://database.lichess.org), January 2020: how people choose moves, how long they think, and what they open with. No games and no names of players are included. | `data/human-style.json`, `data/opening-book.txt`, and embedded in `index.html` | Creative Commons CC0 (public domain) |

Both typefaces are cut down to the characters that the page uses. The full text of their licence is in [src/fonts/OFL.txt](src/fonts/OFL.txt) and at the end of `index.html`. The licence stays with the fonts. The MIT License of this project doesn't apply to them.

## Used for development only

The packages in `package.json` are used to build and test the game. They are not part of it and not part of this repository. Each has its own licence.

[Stockfish](https://stockfishchess.org) 16 (GNU General Public License 3) was used to measure ratings. It is not included.
