# Architecture

This document explains how Understudy is put together: the parts, the threads, the state, and the rules that keep them in step. Read it before you change anything that involves more than one file. [MODULES.md](MODULES.md) describes each file.

## Contents

- [The system in one picture](#the-system-in-one-picture)
- [One file, built from many](#one-file-built-from-many)
- [Three layers](#three-layers)
- [Threads and jobs](#threads-and-jobs)
- [State](#state)
- [What happens during a move](#what-happens-during-a-move)
- [What happens after a game](#what-happens-after-a-game)
- [Rules for work that takes time](#rules-for-work-that-takes-time)
- [Drawing](#drawing)
- [What is stored, and where](#what-is-stored-and-where)
- [Security and privacy](#security-and-privacy)
- [When the browser holds something back](#when-the-browser-holds-something-back)
- [Decisions, and why](#decisions-and-why)
- [Known limits](#known-limits)

## The system in one picture

```mermaid
flowchart LR
  subgraph page [The page]
    input[Mouse, touch, keyboard] --> app[Game and panels]
    app --> show[Board, puppet, sound, confetti]
    app --- rules[Engine: rules of chess]
  end
  subgraph workers [Background workers]
    thinker[thinker: 1 worker]
    judge[judge: 1 worker]
    gym[gym: 1 to 4 workers]
  end
  app -->|choose a move| thinker
  app -->|score a position, find a hint| judge
  app -->|study, practise, matches| gym
  app <--> storage[(Browser storage)]
  app <--> file[(Learning file, PGN files)]
```

There is no server. Everything in the picture runs inside one browser tab, and the page contacts nobody.

## One file, built from many

People get one file, `index.html`. Developers work on the sources in `src/` and `data/`. `scripts/build.js` joins them:

```mermaid
flowchart LR
  template[src/index.html] --> build[scripts/build.js]
  css[src/style.css] --> build
  fonts[src/fonts/] --> build
  js[src/core, src/show, src/app] --> build
  data[data/] --> build
  build --> page[index.html]
```

- The build only inserts text. It doesn't minify, translate or bundle anything, so the code in `index.html` is the code you wrote, comments included.
- `scripts/parts.js` lists the JavaScript files in the order they are joined. All of them end up in one `<script>` and share one scope. A file can use any name from any other file once the page is running. Only code that runs while the page loads needs the files above it.
- The four files in `data/` become the constants `HEAD`, `LEVELS`, `HUMAN` and `HBOOK` at the top of the script. `VERSION` comes from `package.json`.
- `index.html` is committed, so that the repository works as a website and as a download. A test fails if it isn't up to date.

## Three layers

| Layer | Folder | Knows about | Must not use |
|---|---|---|---|
| Core | `src/core/` | Chess, learning, ratings, file formats | Anything of the page. It also runs in workers and in Node. |
| Show | `src/show/` | Drawing and sound | The state of the game. It is told what to show. It reads only the settings (`PREF`). |
| App | `src/app/` | Everything | |

Tests check the first two rows.

The core is written as plain functions and two factories. `ChessEngine()` makes an independent engine with its own position, so several can exist side by side. That matters: the page, each worker, the opening of a PGN file and the little practice boards all have their own.

## Threads and jobs

Thinking takes from a fraction of a second to a few seconds, and studying takes minutes. Both run in Web Workers so that the page stays smooth. `src/app/pools.js` starts them and `src/core/jobs.js` holds the work itself.

| Pool | Workers | What it does | When its jobs are dropped |
|---|---|---|---|
| `thinker` | 1 | Chooses the AI's moves | New game, undo, end of a game |
| `judge` | 1 | Scores every position, finds hints | New position, new game, undo, end of a game |
| `gym` | Number of processor cores minus 2, at least 1 and at most 4 | Studies games, practises, plays matches | When the learning file is replaced |

### Jobs

| Job | Input | Result | Used by |
|---|---|---|---|
| `think` | Position, weights, `nodes`, `noise`, `bias` | Best move, score, depth | Engine style, judge, hints |
| `human` | Position, weights, `nodes`, `style`, `bias` | Move, score, seconds to wait, chance to resign | Person style |
| `review` | A finished game, weights, `nodes`, `res`, `weight` | A score for every position, study material | After every game |
| `practice` | A pool of weights, number of games, `nodes`, `plies`, `starts`, `seed` | Study material | Training |
| `match` | Weights `a` and `b`, number of pairs, `nodes`, `seed` | Wins, draws and losses of `a` | Training |
| `study` | Weights, study material, study settings, `epochs`, `seed` | New weights | Training |

A position is sent as the starting FEN and all moves so far, so that the worker sees repetitions too. `wid` names the weights, so a worker unpacks them only when they change.

### Messages

```mermaid
sequenceDiagram
  participant P as Pool (page)
  participant W as Worker
  P->>W: {id, type, job}
  W-->>P: {id, ev} progress, any number of times
  W-->>P: {id, done, r} result, or {id, done, err}
```

A worker does one job at a time. The pool keeps a queue and hands out the next job when a worker is free.

A worker can't be interrupted. After `drop()` it finishes its job, and the answer is ignored. If a new job has waited for such a worker for a quarter of a second, another worker takes its place, and the old one is ended as soon as it is done.

**Never call `terminate()` on a busy worker.** Firefox 155 can lose the whole tab that way. In a test with an otherwise empty page, it took between 130 and 180 workers. A browser test makes sure that the game doesn't do it.

### Where the code of a worker comes from

There is no second file to load, so `pools.js` puts the source of a worker together from the functions that are already on the page, with `toString()`, and starts it from a Blob address. Three things follow from this:

- `ChessEngine` and `workerMain` must be complete in themselves. They can't use names from outside, except the ones that `HUMAN_SRC` in `pools.js` adds.
- If a job needs another function from the core, add it to `HUMAN_SRC`.
- A mistake here shows only in the browser, because Node loads the whole core. The browser tests cover it.

## State

All state lives in a few variables on the page. Panels don't keep copies. They are drawn from these.

| Name | Defined in | Contents |
|---|---|---|
| `G` | `app/game.js` | The current game, see below |
| `E` | `app/game.js` | An engine that always holds the last position of `G`, even while someone looks back at an earlier one |
| `B` | `app/learning-file.js` | Everything the AI has learned ("brain"), see [DATA_FORMATS.md](DATA_FORMATS.md) |
| `cfg` | `app/players.js` | The choices on the setup screen |
| `PREF` | `app/settings.js` | The settings |
| `stage`, `fx`, `puppetTop`, `puppetBottom` | `app/game.js` | What is on show |
| `coach` | `app/learning.js` | The learning loop, with the study material in `coach.buffer` |

### Fields of `G`

| Field | Meaning |
|---|---|
| `mode` | `ai` (you against the AI), `two` (two players) or `watch` (AI against AI) |
| `ghost` | `true` on the setup screen, before a game has started. The first move starts the game. |
| `start` | The starting position as FEN |
| `moves` | `[{m, uci, san}]`: each move as the engine's number, as `e2e4`, and in standard notation |
| `fens`, `scores`, `caps` | Position, score and captured pieces after every move. They have one more entry than `moves`, for the start. |
| `view` | The position on the board: `moves.length` normally, less when someone looks back |
| `P` | The players, White first: `{me, name}` for you, `{ai, name, elo, style, ver}` for the AI, `{name}` in a two-player game |
| `result`, `reason` | `1-0`, `0-1` or `1/2-1/2`, and why. Empty while the game goes on. |
| `hide` | Hidden game: nothing may say which side is the AI |
| `thinking` | The AI is choosing a move |
| `swapped` | AI vs AI: the colours are the other way round compared with the setup screen |
| `tags` | The tags of a game that was opened from a file, otherwise `null` |
| `date` | When the game started. It also tells two games apart. |
| `willLearn`, `saidOpening`, `saidEnd` | Notes for the result card and for the puppet |

`scores` are hundredths of a pawn from White's point of view. 30000 and -30000 mean checkmate.

## What happens during a move

```mermaid
sequenceDiagram
  participant You
  participant Input as board-input.js
  participant Game as game.js
  participant Stage as stage.js
  participant J as judge
  participant T as thinker
  You->>Input: press or drag a piece
  Input->>Input: select(), tryMove(), promote()
  Input->>Game: commit(move)
  Game->>Game: record() updates E and G
  Game->>Stage: move(), the piece hops
  Stage-->>Game: landed
  Game->>J: judgeNow(), score for sky and comments
  Game->>Game: nudge(), whose turn is it?
  Game->>T: aiMove(), choose a reply
  T-->>Game: move, thinking time
  Game->>Game: wait, then commit(move)
```

- `commit()` is the only way a move gets into a running game. It records the move, starts the animation, stores the game, and afterwards either ends the game or calls `nudge()`.
- `nudge()` starts the AI if it is its turn. Calling it too often does no harm, because it checks everything first. Anything that might let the AI continue calls it: a landed piece, the end of a pause, the return from looking back.
- `aiMove()` first collects what the AI remembers about the possible moves (`B.memory`) as a bonus or malus for each. Then it takes a move from the opening book or asks the thinker.
- The move waits for a natural pause. It also waits while the game is paused or someone looks back.

## What happens after a game

```mermaid
flowchart TD
  finish["finish(): result, falling king, curtain, result card"] --> learn["learnFrom(): job review"]
  learn --> material[Study material: coach.buffer]
  learn --> memory[Position memory: B.memory]
  learn --> games[Stored games: B.games]
  memory --> changed["changed(): save B"]
  games --> changed
  changed --> round["startTraining(once): one round of practice"]
  round --> cycle["Coach.cycle(): practise, study, trial, match"]
  cycle -->|clear win| version[New version in B.versions]
  version --> changed2["changed(): save B"]
```

[LEARNING.md](LEARNING.md) explains the steps and their numbers.

## Rules for work that takes time

Most faults that were found in this project had the same cause: something finished later than expected, when the game had already moved on. These rules prevent that. Keep to them when you add anything asynchronous.

1. **Remember the `token`.** `token` counts up when a game is replaced or a move is taken back. Read it before you wait (`const my = token`), and stop afterwards if it has changed. After thinking about a move, also check `G.result`, because the game may have ended.
2. **Remember the object.** Work that belongs to one game or one learning file keeps a reference (`const g = G`, `const mine = B`) and stops when the current one is another.
3. **Expect `DROPPED`.** A dropped job fails with this error. It is not a fault, so catch it and return quietly.
4. **Wrap buttons in `settled()`.** `busy` is true while a piece is on its way. `settled(f)` puts it down first and then calls `f`.
5. **`ending` means that the move on its way ends the game.** Nobody may move any more, although `G.result` is still empty.
6. **A training session has a number, `run`.** Stopping it "hard" counts up, and what the old session still delivers is thrown away.
7. **Only `finish()` ends a game, and it does so once.** It sets the result before it does anything else.

`tests/soak.js` presses buttons at random and watches whether the engine, the record, the board and the panels still agree. Run it after every change in this area.

## Drawing

- **The board** is one canvas. `Stage` keeps a list of pieces and draws a frame only if something moves or `dirty` is set. The empty board and the bodies of the pieces are drawn once and copied. The eyes are drawn every time, because they follow the pointer.
- **Loose paper** (torn pieces, confetti) flies on a second canvas in front of the page.
- **The puppet and the scenery** are SVG. The sky is a set of CSS variables that `setSky()` mixes from a score.
- **Panels** are HTML from template strings. `fill()` replaces the contents only if they changed, and keeps the keyboard focus where it was.
- `calm()` says whether things should stay still, because of the Animation setting or the device's reduced-motion setting. Every animation asks it.

## What is stored, and where

| Place | Contents | Written |
|---|---|---|
| `localStorage`, key `understudy.brain` | The learning file `B` | 0.4 seconds after a change, and when the page closes |
| `localStorage`, key `understudy.game` | The unfinished game | After every move |
| `localStorage`, key `understudy.cfg` | Choices on the setup screen | When one changes |
| `localStorage`, key `understudy.prefs` | Settings | When one changes |
| A file the person chose | The learning file | In Chrome and Edge after every change, elsewhere on request |

Everything that is read back is checked first, whether it comes from the storage, a file or the clipboard. `readBrain()` puts numbers within limits, `readGame()` replays every move, and `resume()` drops a stored game that makes no sense.

When the game is open in two tabs, a tab takes over what the other one learned. It does so when the browser reports the change or when the tab comes back into view, but not while it is training itself.

## Security and privacy

- **No network.** The page carries a Content Security Policy that forbids it to contact any server, so the browser enforces this. Fonts and icons are inside the file. A test checks the policy, and that the browser really blocks a request.
- **Text from outside** (names, tags, file names) goes through `esc()` before it becomes HTML.
- **Files** are read as text and checked. Nothing from a file is ever run as code.
- **The checksum** in the learning file finds accidental damage. It does not protect against someone who changes the file on purpose, and doesn't need to: the worst a wrong file can do is play badly.

If you host the page yourself and can set headers, this policy works too:

```text
Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; worker-src blob:
```

## When the browser holds something back

| Missing | What the game does |
|---|---|
| Workers are forbidden | `pools.js` runs the jobs on the page itself, between frames. Practice after a game is off, because it would make the page stutter. |
| Storage is blocked or full | The game works. The Learning tab says that nothing is kept. |
| No access to files on disk (Firefox, Safari) | Saving is a download, loading is a file dialog. |
| Downloads are blocked | A message says so. Copy PGN still works. |
| Fonts can't be loaded | The page falls back to fonts of the system. |

## Decisions, and why

| Decision | Reason | Price |
|---|---|---|
| One HTML file | It can be saved, sent, opened offline and hosted anywhere. This was the first requirement. | A build step, and about 400 KB in one piece |
| One shared scope instead of ES modules | The page must work when opened as a file, where browsers refuse to load modules. Joining plain files needs no bundler. | Names must be unique across all files. A test checks it. |
| No framework, no libraries at run time | Nothing to update, nothing that can break or be attacked | Drawing code is written by hand |
| A judgement made of 440 weighted ideas, not a neural network | It learns something useful from about a thousand quick games, within minutes, on one device. People can read what it learned. | A lower ceiling than a large network |
| A new version must win a statistical test | Otherwise luck would let worse versions through, and errors would add up | More games for each round |
| The person style is a model fitted to real games | Weakened engines play perfect moves and then absurd ones. People don't. | The model is part of the file (24 KB), and has to be fitted again if its features change |
| Moves are drawn at random from likely ones | People don't always play the same move in the same position | Two games are never the same, so tests need a fixed seed |

## Known limits

- **Forced losing moves.** The search assumes that passing is never better than moving. In rare positions where every move loses something (zugzwang), it can miss the point. It doesn't make this assumption in pawn endings.
- **No clocks.** There are no time controls. The AI's pauses are for show.
- **Standard chess only.** No Chess960 or other variants.
- **One tab trains at a time.** Two tabs that train at the same moment overwrite each other's copy in the browser. The last one wins.
- **Fixed strength.** Full strength means 250,000 positions for each move. A faster device answers sooner, not better.
- **Rough ratings.** See [RATINGS.md](RATINGS.md).
