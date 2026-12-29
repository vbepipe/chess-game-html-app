# Testing

What is tested, how to run the tests, and how to write new ones.

## Contents

- [Three kinds of tests](#three-kinds-of-tests)
- [Unit tests](#unit-tests)
- [Browser tests](#browser-tests)
- [Random play](#random-play)
- [On GitHub](#on-github)
- [Writing a test](#writing-a-test)
- [Checks by hand](#checks-by-hand)
- [What has been tested so far](#what-has-been-tested-so-far)
- [What is not tested](#what-is-not-tested)

## Three kinds of tests

| Kind | Command | Time | Finds |
|---|---|---|---|
| Unit tests | `npm test` | Seconds | Wrong rules, wrong results, damaged data, mistakes in the documents |
| Browser tests | `npm run test:browser` | A few minutes for each browser | Anything that people would notice while playing |
| Random play | `npm run test:soak` | As long as you like | Faults that need an unusual order of actions |

`npm run lint` comes before all of them. It checks the code with ESLint and Prettier, `index.html` with html-validate, and the documents with markdownlint.

## Unit tests

They are in `tests/unit/`, run in Node, and use nothing but `node:test`. The core is loaded in the same way as the build joins it, by `load()` in `scripts/parts.js`.

| Subject | How it is checked |
|---|---|
| Rules | All lines of play are counted in six well-known positions, and the counts compared with the published ones. Random games are played in parallel with [chess.js](https://github.com/jhlywa/chess.js), an independent program: legal moves, notation, positions and results must agree. |
| Judgement | White and Black must be judged alike. What `trace()` reports must add up to what `evaluate()` says. |
| Search | Forced mates must be found, limits kept, and the same search repeated must give the same move. Experience from earlier games must be able to change the choice. |
| Learning | A study must bring judgement and results closer together. The statistical test must be right about strong, weak and equal opponents. Damaged learning files must be refused or repaired. |
| Ratings and person style | Higher ratings must look further. Moves must be legal, varied and repeatable with the same seed. |
| PGN and FEN | Random games must survive writing and reading, and chess.js must be able to read them |
| The project | `index.html` is up to date, names are unique, layers are kept, nothing contacts a server, version numbers agree |
| The documents | Links, paths, commands and names that the documents mention must exist |

## Browser tests

They are in `tests/browser/` and use [Playwright](https://playwright.dev). They open `index.html` as a file, as most people do, and play with real clicks, drags and keys. `tests/browser/game.js` gives every test an object `game` with everything it needs.

```sh
npm run test:browser                                   # all browsers
npx playwright test --project=firefox                  # one browser
npx playwright test playing -g "undo"                  # some tests of one file
npx playwright test --project=chromium --headed        # watch it play
npx playwright show-trace test-results/.../trace.zip   # look at a failure step by step
SLOW=1 npx playwright test -g "practice makes"         # really trains for some minutes
```

| File | Subject |
|---|---|
| `playing.spec.js` | Moving, dragging, keyboard, undo, hint, draw offers, resigning, looking back |
| `endings.spec.js` | Every way a game can end, the result card, promotion |
| `resuming.spec.js` | Reloading, the way back to an unfinished game, two open tabs |
| `watching.spec.js` | AI vs AI, and hidden games |
| `files.spec.js` | Opening, saving and copying games and positions |
| `learning.spec.js` | Studying, training, versions, the learning file |
| `settings.spec.js` | Settings, rating slider, keyboard focus |
| `surroundings.spec.js` | Without workers, without storage, with damaged data, on a website, no contact with servers |
| `layout.spec.js` | 14 sizes of window, accessibility of every screen, no needless drawing |

After every test, `game.js` checks that the browser's console holds no errors.

## Random play

`tests/soak.js` presses buttons, moves pieces, reloads, changes settings and trains, all at random. Meanwhile a watcher inside the page checks 25 times a second that nothing contradicts anything else:

- The engine, the record of the game and the pieces on the board show the same position.
- A finished game doesn't change any more.
- The unfinished game is stored.
- The names, the promotion choice and the result card fit the state of the game.
- The AI moves when it is its turn.
- No text contains `undefined`, and the page isn't wider than the window.

```sh
node tests/soak.js --seconds 120 --runs 5 --seed 100 --browser webkit
```

It prints the seed of each run. A fault is printed together with the last actions before it.

## On GitHub

`.github/workflows/check.yml` runs after every push to `main` and for every pull request: first lint, build and unit tests, then the browser tests in three browsers side by side, and a minute of random play in each. If a browser test fails, the report can be downloaded from the page of that run for seven days.

## Writing a test

A browser test looks like this:

```js
const { test, expect } = require('./game');

test('the AI answers', async ({ game, page }) => {
  await game.open({ choices: { side: 'w' } });
  await game.start();
  await game.move('e2e4');
  await game.yourTurn(); // waits for the reply
  expect(await game.count()).toBe(2);
  await expect(page.locator('#now')).toHaveText('Your move');
  await game.expectAgreement(); // engine, record and board
});
```

- `game.open()` takes `choices` (setup screen), `settings`, `stored` (anything else in the storage) and `script` (runs before the page). Practice after a game is off unless a test asks for it, because it takes time.
- `game.look('G.moves.length')` evaluates in the page. `G`, `E` and `U` stand for the game, its engine and `UNDERSTUDY`.
- Wait for a state with `game.until('G.result')`, not for a time. Use a time only to show that something does *not* happen.
- For a fault that depends on timing, first write the test so that it fails, then correct the code.

## Checks by hand

Things that no test can judge. Go through them before a release.

- [ ] Play a game. Does it look and feel right? Do the sounds fit?
- [ ] Open the page on a real phone, upright and sideways.
- [ ] Save a learning file in Chrome or Edge, play another game, and look at the date of the file: it should have been updated.
- [ ] Load a learning file that was saved with the previous version.
- [ ] Open an exported PGN in another chess program or on a website such as Lichess.
- [ ] Listen to a game with a screen reader, if you can.

## What has been tested so far

Before version 1.0.0, in December 2026, on Linux with Chrome 159, Firefox 155 and WebKit 26.6:

- All unit tests, with Node.js 22, 24 and 26.
- All browser tests in the three browsers. Copying to the clipboard could be tested in Chrome only.
- Random play: about 3,200 actions with the final version, and several thousand before. No contradiction was found.
- Real training in the browser: from 1540 to above 1650 within about two minutes.
- 700 random games with 128,387 moves against python-chess, another independent program: no difference.
- The ratings, see [RATINGS.md](RATINGS.md#how-accurate-it-is).
- Several faults planted on purpose, to see whether the tests notice them. They did, after one missing case had been added.

One fault that these tests found is worth remembering. Firefox lost the whole tab in fast AI vs AI games, because the game ended workers while they were busy. The first run of the test had passed by luck. **Repeat a test that fails now and then (`--repeat-each=10`) before you call it unreliable.**

## What is not tested

- Real phones and tablets. Sizes and touch are simulated.
- Safari itself. The tests use WebKit, the engine that Safari is built on.
- Edge. It uses the same engine as Chrome.
- Screen readers. The tests check only that the page gives them what they need.
- Whether people can tell the person style from a person.
- The tools in `tools/` have no tests of their own. They print enough to judge their results.
