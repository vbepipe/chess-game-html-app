<img src="https://github.com/vbepipe/chess-game-html-app/blob/main/preview.jpg" alt="Preview image" width="100%">

# Understudy chess

Understudy is a chess game with an AI that learns from the games it plays. It runs in a web browser from one HTML file. There is nothing to install, no account and no server.

- Play against the AI, play a friend on the same screen, or watch two AIs play each other.
- Choose the AI's Elo rating, and whether it plays like an engine or like a person.
- The AI studies each game, practises against itself, and replaces itself only with a version that clearly plays better.
- What it has learned is saved to a file that you keep and can load again.
- Games export as PGN, the standard chess format.
- The board is a paper theatre. The sky behind it turns to day or night as White or Black gets ahead.

## Contents

- [Quick start](#quick-start)
- [Playing](#playing)
- [How the AI learns](#how-the-ai-learns)
- [The learning file](#the-learning-file)
- [Playing like a person](#playing-like-a-person)
- [How accurate the ratings are](#how-accurate-the-ratings-are)
- [Browsers and privacy](#browsers-and-privacy)
- [Put it online with GitHub Pages](#put-it-online-with-github-pages)
- [Inside the file](#inside-the-file)
- [Troubleshooting](#troubleshooting)
- [Credits and licences](#credits-and-licences)

## Quick start

1. Download `index.html`.
2. Open it in a browser. It works without an internet connection.
3. Choose a mode and press **Start game**. To start straight away as White, just move a piece.

To keep what the AI learns, open the **Learning** tab and press **Save to file**. In Chrome and Edge, that file then updates by itself after every game.

## Playing

### Modes

| Mode | What happens |
|---|---|
| You vs AI | You choose the AI's rating, its playing style and your colour. |
| Two players | Two people take turns on one screen. The AI watches and learns from the result. |
| AI vs AI | Two AIs play each other. Each side has its own rating, style and version. You can set the speed, pause, and let the next game start by itself with colours swapped. |

In You vs AI, you always play the AI's current version. AI vs AI can also use its older versions and the [head start](#the-head-start).

### The board

- Move by dragging a piece, or by selecting it and then its destination. Dots mark legal moves, and dashed rings mark captures.
- The sky shows who is ahead. Daylight means White, night means Black, and sunset means the game is level.
- The strip under the board shows the same thing for every move so far. Select any point on it, or any move in the list, to look back. The AI holds its move until you press **Back to the game**.
- Pieces look worried when they are under threat.

All the rules of chess are covered, including castling, en passant and choosing a piece when a pawn promotes. The game ends by itself on checkmate, stalemate, a position that occurs three times, 50 moves without a capture or pawn move, or too few pieces to give mate.

### During a game

| Button | What it does |
|---|---|
| Undo | Takes back your last move, and the AI's reply. |
| Hint | Shows a suggested move as an arrow. |
| Flip board | Turns the board round. |
| Offer draw | The AI considers it after 15 moves each, and accepts if it is not clearly better. In a two-player game the button is **Agree draw**. |
| Resign | Asks once, then ends the game as a loss for you, or for the side to move in a two-player game. |
| Pause | Stops an AI vs AI game until you resume it. |
| Play again | Appears when a game ends. Starts another with the same settings, from the same starting position. |

An unfinished game is still there if you close the page and come back in the same browser. If you press **New game** by mistake, choose **Go back to your unfinished game**. It stays available until you start another game.

### AI rating

The slider starts at 400. It stops at the AI's current best, and the striped part unlocks as the AI learns. A new AI reaches about 1540. When it plays like a person, the highest rating is about 2000, however much it has learned.

### Playing style

**Plays like** has two settings:

- **An engine.** The AI looks for the best move. At lower ratings it looks less far ahead and judges moves less precisely.
- **A person.** The AI chooses moves the way real players do, with their openings, habits, mistakes and pauses. See [Playing like a person](#playing-like-a-person).

With **A person** selected, **Thinking time** can be short pauses (up to 7 seconds) or as long as a person would take in a 10-minute game (up to 75 seconds).

### Hide who is the AI

Tick **Hide who is the AI, and guess at the end** to play a game that someone else can judge. The names, the rating and the puppet's comments stop giving the AI away. When the game ends, look back through the moves and guess which side was the AI. The names then appear.

### Saving and opening games

| Action | Result |
|---|---|
| Download PGN | Saves the game as a `.pgn` file that other chess programs can open. |
| Copy PGN | Copies the same text. |
| Copy FEN | Copies the position on the board, including one you are looking back at. |
| Open a game or position | Opens a pasted PGN or FEN, or a `.pgn` file. Comments and side lines are skipped, and only the first game in a file is read. Only standard chess can be opened. |

The PGN names the AI side and its playing style, and marks each side as a person or a program. A game that you opened keeps its event, place, date, round and ratings when you save it again. For a hidden game that nobody has guessed yet, both names are `?` and the event line says that one side is an AI.

A finished game that you open is also studied by the AI, so you can use good games to teach it.

### Settings

| Setting | Starts as |
|---|---|
| Sound | On |
| Animation | On. It also follows your device's reduced-motion setting. |
| Faces on the pieces | On |
| Pieces look worried when they can be taken | On |
| The AI talks during the game | On |
| The sky shows who is ahead | On. Turn it off for a two-player game without help. |
| Letters and numbers round the board | On |
| Practise in the background after every game | On |
| Learn from two-player games too | On |

### Keyboard

Select the board, then use the arrow keys to move the cursor. **Enter** picks up a piece and puts it down. **Escape** cancels, and closes the card that appears when a game ends. When the board is not selected, the left and right arrows step through the game.

## How the AI learns

```mermaid
flowchart TD
  A[A real game ends] --> B[Study its positions and note mistakes]
  B --> C[Play practice games]
  C --> D[Two students study the games in different ways]
  D --> E[The students play each other]
  E --> F[The better student challenges the current version]
  F -->|Clear win| G[It becomes the new version]
  F -->|Anything less| H[The current version stays]
  G --> C
  H --> C
```

### After each game

1. The AI goes through every position and works out which moves were mistakes.
2. It remembers those positions. If it reaches one again, it tends to avoid what went badly last time.
3. It runs one round of practice in the background, usually in a minute or two. To end it early, press **Stop studying the last game** in the Learning tab.

Games with fewer than 10 moves in total, counting both sides, are skipped. Games with people count five times as much as practice games, and AI vs AI games count twice as much.

### Training

Press **Start training** in the Learning tab to repeat the loop until you stop it. If you stop in the middle of a round, the practice games already played are used in the next one, as long as the page stays open. Each round has four steps:

1. **Practise.** The AI plays 200 quick games against itself and its older versions (120 after a real game). Some start from positions in your own games.
2. **Study.** Two students learn from the same games. One uses the current study settings, and the other uses slightly changed ones.
3. **Compare students.** They play each other. If the changed settings do better, they are kept. This is how the AI improves the way it learns, as well as how it plays.
4. **Challenge.** The better student plays the current version. It takes over only if a statistical test says the result is very unlikely to be luck.

A failed challenger keeps studying. It starts again from the current version after a clear loss or six failures in a row. When progress slows, practice games get more thinking time.

### What it learns

The AI adjusts 440 numbers that decide how it judges a position. That is 220 ideas, each with one value for the middlegame and one for the endgame. They cover what each piece is worth, where it stands well, how freely it can move, pawn structure, passed pawns, king safety, rooks on open files and more. The Learning tab shows the main lessons in words, with a map of the squares each piece prefers.

### Versions

The original and the latest 39 versions that won their place are kept. You can go back to any of them, or let them play each other in AI vs AI.

### The head start

A new AI knows only what each piece is worth. If you want a stronger opponent at once, the file also contains a version trained in advance by the same loop. It plays up to about 2270. Find it under **Change the starting point** in the Learning tab, or pick it for one side in AI vs AI.

### What to expect

- In two browser tests, about four minutes of training raised the estimated best rating from 1540 to 1910 and to 2020.
- Progress slows down and then levels off. In the longest training run it stopped improving at about 2270.
- Learning changes how the AI judges positions. It doesn't rewrite its own program.

## The learning file

The Learning tab saves everything the AI has learned as `understudy-learning.json`.

| Browser | Saving |
|---|---|
| Chrome and Edge | Save once and choose a place. The file then updates by itself after every game and training round, until you close the page. Next time, use **Load from file** to connect it again. |
| Firefox and Safari | Each save is a normal download. Save again after new games, and use **Load from file** to bring it back. |

The browser also keeps its own copy, so learning usually survives without a file. Clearing the browser's data deletes that copy, so keep a file if the learning matters to you. If the game is open in two tabs, let only one of them learn at a time. Otherwise the last to finish overwrites the other's copy.

A loaded file is checked first. If it was edited or damaged, the app says so and asks before using the parts that still make sense.

<details>
<summary>What is inside the file</summary>

| Field | Contents |
|---|---|
| `checksum` | Used to notice damage or edits |
| `format`, `version` | `understudy-learning`, `1` |
| `created`, `saved` | Times, in milliseconds |
| `versions` | Each version: its 440 numbers (`w`), its measured gain over the original (`raw`), the date, and the match that won its place |
| `champion` | Which version is in use |
| `challenger` | The student that is still learning, and how often it has failed |
| `study`, `studyLog` | The current study settings, and the changes that were kept |
| `depth` | How many positions a practice move looks at |
| `memory` | Remembered positions: times reached, points scored, and size of the mistake (up to 20,000 positions) |
| `totals` | How many real, practice and match games it has played |
| `games` | The last 300 real games |

</details>

## Playing like a person

Most chess programs play badly in an unnatural way when they are weakened. They find perfect moves, then make a mistake no person would make. This style instead copies how people really choose moves.

### How it works

It was fitted to rated games from the [Lichess open database](https://database.lichess.org), January 2020. Moves and thinking times come from 71,570 games played at longer time limits. Openings come from about 300,000 games.

- **Openings.** It plays what people at that level play, as often as they play it.
- **Moves.** For each legal move, a small model combines the AI's own judgement with human habits. Examples are taking back at once, developing pieces, noticing what the last move attacked, and rarely moving backwards. It then draws a move from the likely ones, so its mistakes come in the places where people make them.
- **Higher ratings.** From about 1200 (about 1000 for a new AI), it plays some moves on instinct in this way and calculates the others properly. The higher the rating, the more it calculates.
- **Pauses.** It answers quickly when it takes back a piece, and takes longer in positions with many choices.
- **Resigning.** It may resign a lost game, with odds taken from the real games.

The AI's own learning still matters, because the judgement comes from the version you choose.

### How close it gets

These figures come from games that were kept out of the fitting. The AI was given the same positions as the real players.

| Measure | AI rating | Real players | Like a person | Like an engine |
|---|---|---|---|---|
| Chose the same move as the real player | 800 | | 28% | 22% |
| | 1100 | | 33% | 27% |
| | 1400 | | 34% | 27% |
| Moves that lose more than a pawn | 800 | 18% | 20% | 9% |
| | 1100 | 9% | 6% | 2% |
| | 1400 | 6% | 2% | 2% |
| Backward moves | 800 | 12% | 12% | 17% |
| | 1100 | 14% | 14% | 18% |
| | 1400 | 12% | 14% | 15% |
| Half of all pauses are shorter than | 800 | 7 s | 8 s | |
| | 1100 | 5 s | 7 s | |
| | 1400 | 5 s | 6 s | |

The real players were rated 950–1350, 1750–2100 and 1900–2400 on Lichess, with 1,459, 1,814 and 807 positions. The AI used the head start's judgement, and the pauses are for the "as long as a person" setting. People often choose different moves in the same position, so no method gets close to 100% in the first measure.

In a separate test on 4,111 positions, the model's favourite move was the person's real move 44% of the time. The AI's best move, without the human model, was right 37% of the time. For comparison, [Maia](https://lichess.org/blog/X9PUixUAANCqFRSh/introducing-maia-a-human-like-neural-network-chess-engine), a research engine trained on far more games, reports up to 53%.

### Limits

- These tests compare moves with real games. Nobody has yet tested whether people can tell the AI from a person. The hidden-game option is a good way to try.
- At ratings of 1100 and above it makes fewer big mistakes than people do, which can give it away.
- It has no personal style or plan that carries over from one game to the next.

### Fair play

This style is for games inside this app, where everyone knows that an AI may be playing. Chess sites and tournaments ban help from engines, whatever style they play in.

## How accurate the ratings are

Ratings were measured by playing against Stockfish 16, limited to a set rating with its `UCI_Elo` option.

| Plays like | Version | Rating chosen | Rating measured | Games |
|---|---|---|---|---|
| An engine | New AI | 1400 | 1400 ± 194 | 14 |
| An engine | Head start | 1500 | 1500 ± 94 | 60 |
| An engine | Head start | 1700 | 1756 ± 103 | 50 |
| A person | New AI | 1400 | 1435 ± 162 | 20 |
| A person | Head start | 1350 | 1424 ± 118 | 38 |
| A person | Head start | 1600 | 1552 ± 155 | 22 |
| A person | Head start | 1800 | 1906 ± 99 | 54 |
| A person | Head start | 1850 | 1585 ± 194 | 14 |

The ± figures are 95% margins of error. The last two rows disagree, which shows how much small samples vary. Expect a rating to be right to within 100 to 200 points.

- `UCI_Elo` starts at 1320, so ratings below about 1300 are rougher estimates.
- This is not the scale that Lichess, Chess.com or FIDE uses. As a rough guide, playing like a person at 800 makes big mistakes about as often as Lichess players rated 950 to 1350.
- The rating of a version you train yourself is estimated from its wins over earlier versions.
- Full strength means looking at 250,000 positions for each move. That number is fixed, so a faster computer makes the AI quicker, not stronger. On a very slow device, an 8-second limit per move can make it weaker.

## Browsers and privacy

| Browser | Tested | Learning file |
|---|---|---|
| Chrome 159 | Yes | Updates by itself |
| Edge | No, but it uses the same engine as Chrome | Updates by itself |
| Firefox 155 | Yes | Save each time |
| Safari | Tested in WebKit 26.6, the engine Safari uses | Save each time |

The layout adapts to phones and tablets, upright or sideways. This was tested with simulated screens and touch, not on real devices.

Some websites block background work in pages they host. The game still runs there, but it practises only when you press **Start training**.

Everything runs on your device. The page makes no network requests, and your games and learning file are never sent anywhere.

## Put it online with GitHub Pages

1. Put `index.html` and `README.md` in the top folder of a public repository.
2. Open **Settings**, then **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Choose your main branch and the **/(root)** folder, then press **Save**.

After a short wait, the game is at `https://<your-username>.github.io/<repository-name>/`.

Each visitor gets their own AI, which learns only in their browser.

## Inside the file

`index.html` is about 345 KB and is not minified. There is no build step: edit the file, then reload the page. To inspect a running game, type `UNDERSTUDY` in the browser's console. For example, `UNDERSTUDY.pgn()` returns the game so far.

| Part | Search for | What it does |
|---|---|---|
| Rules, search and judgement | `function ChessEngine` | Legal moves, notation, move search and the 440 learned numbers |
| Human style | `function humanFeatures`, `function humanChoose` | Describes moves and draws one the way people do |
| Background jobs | `function workerMain` | Work that runs off the main thread: thinking, practice, matches and study |
| The learning loop | `class Coach` | The four steps described above |
| Pieces | `const SHAPES`, `const SKIN` | The drawings and their colours |
| Board and effects | `class Stage`, `class Fx` | Animation, highlights, torn paper and confetti |
| Sound | `const Sound` | All sounds, made by the browser as they play |
| The puppet | `class Puppet`, `const LINES` | Its face, and everything it says |
| Game and panels | `/* ---- the game ---- */` | Players, buttons, files and tabs |

### Common changes

| To change | Edit |
|---|---|
| What the puppet says | `LINES` |
| Colours of the panel | `:root` in the styles |
| Colours of the sky | `SKY` |
| Colours of the board | `paintBase` in `class Stage` |
| How long a round of training is | `practiceGames` and `maxPairs` in `startTraining` |
| Opening names | `OPENINGS` |

If you change `ChessEngine` so that it judges positions differently, the measured ratings in `LEVELS` no longer apply. If you change the number of learned values, older learning files stop loading.

### How it was tested

- Legal moves were counted in six standard test positions, and every count matched the published numbers.
- 700 random games (about 128,000 moves) were replayed in the python-chess library. Legal moves, notation, positions and results agreed every time.
- More than 130 checks of the features described here were run in Chrome, Firefox and WebKit. They cover full games, learning, saving and loading, and exported PGN files read back by python-chess.
- A script made moves and pressed buttons at random, about 6,000 times in the three browsers. Meanwhile it checked, 25 times a second, that the board, the move list and the saved game agreed.
- The screens were checked with the axe accessibility tool, which found no problems.

The scripts used for testing, training and measuring are not part of this repository.

## Troubleshooting

| Problem | What to do |
|---|---|
| The rating slider will not go higher | That is the AI's best so far. Train it, or use the head start. |
| The AI has forgotten what it learned | The browser's data was cleared, or you are using another browser or address. Load your learning file. |
| The learning file does not update by itself | This needs Chrome or Edge, and the file must be saved or loaded once each time you open the page. |
| There is no sound | Browsers allow sound only after you click something on the page. Then check the speaker button. |
| The computer is busy after a game | The AI is practising. You can turn that off in Settings. |
| The AI takes a long time to move | Set **Thinking time** to short pauses. |
| The AI does not move | It waits while you look back at earlier moves. Press **Back to the game**. |

## Credits and licences

- **Typefaces:** [Caprasimo](https://github.com/docrepair-fonts/caprasimo-fonts) and [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans), both under the [SIL Open Font License 1.1](https://openfontlicense.org). They are embedded in `index.html`, with the licence at the end of the file.
- **Human games:** [Lichess open database](https://database.lichess.org), released under Creative Commons CC0. The app contains statistics worked out from these games, and no games or player names.
- **Stockfish 16** was used only to measure ratings. None of it is included.
