# Development

How to set up the project, change it, find faults, release a version, and keep it in good shape.

## Contents

- [Set up](#set-up)
- [Everyday work](#everyday-work)
- [Commands](#commands)
- [Conventions](#conventions)
- [How to](#how-to)
- [Changing the evaluation](#changing-the-evaluation)
- [Finding faults](#finding-faults)
- [Release a version](#release-a-version)
- [Maintenance](#maintenance)

## Set up

You need [Node.js](https://nodejs.org) 22 or later (24 is a good choice), and Git. Python 3.11 or later is only needed for the tools of the person style and the fonts.

```sh
npm ci
npx playwright install   # the browsers for the browser tests, more than 1 GB
npm run check
```

Open `index.html` in a browser, and the game runs. There is no server to start.

## Everyday work

1. Run `npm run watch`. It builds `index.html` again after every change in `src/` or `data/`.
2. Change the sources, and reload the page.
3. Run `npm run check` before you commit. It takes about half a minute.
4. Run `npm run test:browser` too, if you changed anything that can be seen or clicked.
5. Commit `index.html` together with the sources. It has to match them.

Never edit `index.html` itself. The next build would overwrite the change.

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds `index.html` |
| `npm run watch` | Builds after every change |
| `npm run format` | Formats the code and repairs what the linter can repair |
| `npm run lint` | Checks code, formatting, HTML and the documents |
| `npm test` | Unit tests, in Node |
| `npm run check` | Lint, then whether `index.html` is up to date, then the unit tests. The same as on GitHub. |
| `npm run test:browser` | Browser tests in Chrome, Firefox and WebKit. Add `-- --project=chromium` for one of them. |
| `npm run test:soak` | Random play. Add `-- --seconds 120 --runs 3` for more. |
| `npm run screenshots` | Takes the pictures in `docs/images/` again |

[TESTING.md](TESTING.md) says more about the tests, and [REBUILDING_DATA.md](REBUILDING_DATA.md) about the tools.

## Conventions

- **Plain JavaScript** (ES2024), HTML and CSS. No library may become part of the page.
- **One scope.** Every name at the top level of a file is visible in all others, so it must be unique. `tests/unit/project.test.js` checks all files together: names used but not defined, defined twice, never used, or changed although they are constants.
- **Layers.** `src/core/` uses nothing of the page. `src/show/` uses nothing of the game. See [ARCHITECTURE.md](ARCHITECTURE.md#three-layers).
- **Formatting** is Prettier's job. Run `npm run format`.
- **Comments** say what a reader can't see: what a function is for, units, side effects, reasons. Every function at the top level has one. Short names inside the engine are explained where they are defined.
- **Numbers of the engine** are hundredths of a pawn. Times are milliseconds, unless a name or comment says seconds.
- **Colours of the sides** are 0 for White and 1 for Black.
- **Text for people** is short, in British spelling, and says what to do next when something went wrong. Text from outside goes through `esc()`.
- **Accessibility.** Everything can be done with the keyboard. What happens on the board is also written into `#say` for screen readers. Every animation asks `calm()` first. The browser tests check each screen with axe.
- **Asynchronous code** follows the [rules in ARCHITECTURE.md](ARCHITECTURE.md#rules-for-work-that-takes-time).

## How to

### Change what the puppet says

Edit `LINES` in `src/show/lines.js`. The key says when a list is used. `{p}` stands for a piece, `{n}` for the name of an opening, and `{t}` for the same name with "the" where it needs one. A line has room for 65 characters. A test checks the length, and that no list is unused or missing.

To let it speak on a new occasion, add a list and call `speak('yourKey')` where it happens. Without `force`, a line is skipped if the last one was less than 5 seconds ago.

### Change colours

| What | Where |
|---|---|
| Panel, buttons, text | `:root` in `src/style.css` |
| Sky and hills | `SKY` in `src/app/sky.js`: night, sunset, day |
| Board | `paintBase()` in `src/show/stage.js` |
| Pieces | `SKIN` in `src/show/pieces.js` |

Run the browser test "accessibility of every screen" afterwards. It finds text that has too little contrast.

### Add a setting

1. Add a line to `SETS` in `src/app/settings.js`. New settings start switched on.
2. Use `PREF.yourKey` where it matters.
3. If something on the page has to change at once, add it to `setPref()`.
4. Correct the number of settings in `tests/browser/settings.spec.js`, and add the setting to [USER_GUIDE.md](USER_GUIDE.md#settings).

### Add a button to a game

1. Add it to the list in `drawGame()` in `src/app/panel-play.js`: a key, its text, and whether it is greyed out.
2. Add a function with the same key to `ACT` in `src/app/actions.js`.

A click is already wrapped in `settled()`, so no piece is in the air when your function runs. In a hidden game, a button must not give away which side is the AI.

### Add an opening name

Add a line `moves|name` to `OPENINGS` in `src/core/openings.js`. The longest line that fits a game gives its name. A test checks that all lines are legal.

### Add a sound

Add a case to `play()` in `src/show/sound.js`, made of `tone()` and `noise()`, and call `Sound.play('yourName')`.

### Add a job for a worker

1. Add a function to `jobs` in `src/core/jobs.js`. It gets a number for progress reports and the job, and returns the result. It can use only what is inside `workerMain()`, `ChessEngine`, and the names in `HUMAN_SRC` in `src/app/pools.js`.
2. Call it with `gym.run('yourJob', {...})`, or through another pool.
3. Write a unit test with `localPool()` from `tests/unit/helpers.js`, and try it in a browser, because the source of a worker is put together differently there.

### Add a field to the learning file

See [DATA_FORMATS.md](DATA_FORMATS.md#changing-the-format).

### Change the strength or style of a rating

Edit `data/levels.json`, and measure again. [RATINGS.md](RATINGS.md) explains the numbers.

### Load something from a server

You can't, on purpose. The page forbids it with its Content Security Policy in `src/index.html`, and people rely on that. If a fork needs it, change the policy, the tests that check it, and what the documents promise.

## Changing the evaluation

Some changes to `src/core/engine.js` have consequences far away. Find your change in this table first.

| Change | What you have to do afterwards |
|---|---|
| Faster code with exactly the same results | Nothing. The unit tests show whether the results are the same. |
| The search: other shortcuts, other order of moves | Check the ratings with `tools/check-ratings.js`, and measure again if they are off |
| How an existing idea is counted | Train a new head start, measure the ratings. Old learning files still load, but their weights fit less well. |
| A new idea, or one less | The same, and old learning files stop working: see below |
| Random numbers behind the keys of positions | Don't. The position memory of every learning file would be lost. |

To add an idea:

1. Add its name to `EXTRA`, and a shortcut next to the others, such as `X_OUT` for `outpost`.
2. Count it in `count()`: plus for White, minus for Black. Count small whole numbers, between -127 and 127.
3. Describe it in the table in [ENGINE.md](ENGINE.md#the-judgement). If people should read about it in the Learning tab, add it to `drawFacts()` in `src/app/panel-learning.js`.
4. The number of weights grows, so files with 440 weights are refused. Add zeros for the new idea in `readBrain()`, if you want to keep them usable.
5. Train a new head start and measure all ratings again, as described in [REBUILDING_DATA.md](REBUILDING_DATA.md).

Before you keep an idea, find out whether it helps: train two or three times with it and without it (`tools/train-head-start.js`), and compare the strength that is reached.

## Finding faults

### Look inside a running game

Type `UNDERSTUDY` in the browser's console.

| Example | What it does |
|---|---|
| `UNDERSTUDY.G` | The current game |
| `UNDERSTUDY.B` | What the AI has learned |
| `UNDERSTUDY.pgn()` | The game as PGN |
| `UNDERSTUDY.newGame({ mode: 'two', start: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1' })` | Starts a game from a position |
| `UNDERSTUDY.finish('resign', 0)` | Ends the game. 0 means that White resigns. |
| `UNDERSTUDY.handicap(1200, UNDERSTUDY.champ())` | How the AI would play at 1200 |
| `UNDERSTUDY.stopTraining(true)` | Stops training and throws the round away |

All other names of the source work in the console too, such as `PREF` or `judgeNow()`.

### Step through a job

A debugger can't stop well inside a worker that was made from text. Run the jobs on the page instead: type `noWorkers = true; [thinker, judge, gym].forEach(p => p.close())` in the console. From then on, breakpoints in `src/core/jobs.js` code work.

### Try the core without a browser

```sh
node
> const core = require('./scripts/parts').load()
> core.ChessEngine().perft(4)
197281
```

Don't take the names apart (`const { ChessEngine } = ...`) in the Node console or in `node -e`: `load()` defines them in the same scope, and the names would clash. In files this works.

### Repeat a fault from the random test

`tests/soak.js` prints the seed and the last actions before a fault. Run it again with the same `--seed`. Because the timing differs a little each time, it may take a few tries.

### Common messages

| Message | What to do |
|---|---|
| `index.html is out of date` | `npm run build` |
| `a name is defined twice` | Two files use the same name at the top level. Rename one. |
| `Executable doesn't exist` from Playwright | `npx playwright install` |
| `Refused to connect` or `Content Security Policy` in the browser | Something tried to load from a server, see [above](#load-something-from-a-server) |
| Works in Node, fails in the browser: `... is not defined` in a worker | Add the function to `HUMAN_SRC` in `src/app/pools.js` |

## Release a version

1. Choose the number: the last one for corrections, the middle one for new functions, the first one if old learning files stop working.
2. Run `npm version 1.1.0 --no-git-tag-version`. It changes `package.json` and `package-lock.json`.
3. Describe the changes in `CHANGELOG.md` under the new number. A test checks that it is there.
4. Run `npm run build`. The number appears at the end of the Settings tab.
5. Run `npm run check`, `npm run test:browser` and `npm run test:soak -- --runs 5`.
6. If the look has changed, run `npm run screenshots` and look at the pictures.
7. Go through the [checks by hand](TESTING.md#checks-by-hand).
8. Commit, wait for the checks on GitHub, and create a release with the tag `v1.1.0`. Attach `index.html`, so that people can download it directly.

GitHub Pages shows the new version a few minutes after the commit.

## Maintenance

The page itself needs little care: it has no dependencies, and uses only features that browsers have had for years. What ages is the tooling.

| When | What |
|---|---|
| Every few months | `npm outdated`, then update the development tools one at a time and run all checks. After an update of Playwright, run `npx playwright install`. The browser tests then use newer browsers, which shows early if one of them changes something that the page needs. |
| Every few months | Look at the versions of the actions in `.github/workflows/check.yml` |
| Before a version of Node.js reaches its end of life | Version 22 ends in April 2027, and version 24, which the checks on GitHub use, in April 2028. Raise the versions in `package.json` and in the workflow. |
| When someone reports a fault | Write a test that fails, then correct it. Most past faults were about timing, see the [rules](ARCHITECTURE.md#rules-for-work-that-takes-time). |
| When the page uses a new special character | Check that it isn't shown in another font. If it is, add it to `tools/make_fonts.py`. |

The newest features that the page needs from a browser are `Object.hasOwn` and CSS `overflow: clip`. According to [caniuse.com](https://caniuse.com), Chrome and Edge have both since version 93 (2021), Firefox since 92 (2021) and Safari since 16 (2022). Only current browsers were tested. Newer features are used with a fallback.
