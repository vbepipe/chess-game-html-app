# User guide

Everything about playing with Understudy, and about teaching it.

## Contents

- [Start](#start)
- [Modes](#modes)
- [The board](#the-board)
- [During a game](#during-a-game)
- [AI rating](#ai-rating)
- [Playing style](#playing-style)
- [Hide who is the AI](#hide-who-is-the-ai)
- [Saving and opening games](#saving-and-opening-games)
- [How the AI learns](#how-the-ai-learns)
- [The learning file](#the-learning-file)
- [Settings](#settings)
- [Keyboard](#keyboard)
- [Browsers, devices and privacy](#browsers-devices-and-privacy)
- [Troubleshooting](#troubleshooting)

## Start

1. Open `index.html` in a browser, or go to the page where someone has put it online. It works without an internet connection.
2. Choose a mode and press **Start game**. To start straight away as White, just move a piece.

![The setup screen: three modes, the rating, the playing style and your colour](images/setup.jpg)

To keep what the AI learns, open the **Learning** tab and press **Save to file**.

## Modes

| Mode | What happens |
|---|---|
| You vs AI | You choose the AI's rating, its playing style and your colour. |
| Two players | Two people take turns on one screen. The AI watches and learns from the result. |
| AI vs AI | Two AIs play each other. Each side has its own rating, style and version. You can set the speed, pause, and let the next game start by itself with colours swapped. |

In You vs AI, you always play the AI's current version. AI vs AI can also use its older versions and the [head start](#the-head-start).

## The board

![A game against the AI. An arrow shows a hint, and the bright sky says that White is winning.](images/game.jpg)

- Move by dragging a piece, or by selecting it and then its destination. Dots mark legal moves, and dashed rings mark captures.
- The sky shows who is ahead. Daylight means White, night means Black, and sunset means the game is level.
- The strip under the board shows the same thing for every move so far. Select any point on it, or any move in the list, to look back. The AI holds its move until you press **Back to the game**.
- Pieces look worried when they are under threat.

All the rules of chess are covered, including castling, en passant and choosing a piece when a pawn promotes. The game ends by itself on checkmate, stalemate, a position that occurs three times, 50 moves without a capture or pawn move, or too few pieces to give mate.

## During a game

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

## AI rating

The slider starts at 400. It stops at the AI's current best, and the striped part unlocks as the AI learns. A new AI reaches about 1540. When it plays like a person, the highest rating is about 2000, however much it has learned.

The ratings were measured against Stockfish, a well-known chess engine. They are right to within about 100 points in most cases, and rougher below 1300. They aren't the ratings of Lichess, Chess.com or FIDE. As a guide, playing like a person at 800 makes big mistakes about as often as Lichess players rated 950 to 1350. [RATINGS.md](RATINGS.md) has the details.

## Playing style

**Plays like** has two settings:

- **An engine.** The AI looks for the best move. At lower ratings it looks less far ahead and judges moves less precisely.
- **A person.** The AI chooses moves the way real players do, with their openings, habits, mistakes and pauses. It may also resign a lost game. It was fitted to rated games from Lichess.

With **A person** selected, **Thinking time** can be short pauses (up to 7 seconds) or as long as a person would take in a 10-minute game (up to 75 seconds).

[HUMAN_STYLE.md](HUMAN_STYLE.md) explains how it works, how close it gets to real players, and where it still gives itself away. Please use it only where everyone knows that an AI may be playing. Chess sites and tournaments forbid help from engines, whatever style they play in.

## Hide who is the AI

Tick **Hide who is the AI, and guess at the end** to play a game that someone else can judge. The names, the rating and the puppet's comments stop giving the AI away. When the game ends, look back through the moves and guess which side was the AI. The names then appear.

## Saving and opening games

| Action | Result |
|---|---|
| Download PGN | Saves the game as a `.pgn` file that other chess programs can open. |
| Copy PGN | Copies the same text. |
| Copy FEN | Copies the position on the board, including one you are looking back at. |
| Open a game or position | Opens a pasted PGN or FEN, or a `.pgn` file. Comments and side lines are skipped, and only the first game in a file is read. Only standard chess can be opened. |

The PGN names the AI side and its playing style, and marks each side as a person or a program. A game that you opened keeps its event, place, date, round and ratings when you save it again. For a hidden game that nobody has guessed yet, both names are `?` and the event line says that one side is an AI.

A finished game that you open is also studied by the AI, so you can use good games to teach it. To try it, open [opera-game.pgn](../examples/opera-game.pgn) from the `examples` folder, a famous game from 1858.

## How the AI learns

![The Learning tab of an AI that has improved seven times, from 1540 to 2270](images/learning.jpg)

### After each game

1. The AI goes through every position and works out which moves were mistakes.
2. It remembers those positions. If it reaches one again, it tends to avoid what went badly last time.
3. It runs one round of practice in the background, usually in a minute or two. To end it early, press **Stop studying the last game** in the Learning tab.

Games with fewer than 10 moves in total, counting both sides, are skipped. Games with people count five times as much as practice games, and AI vs AI games count twice as much.

### Training

Press **Start training** in the Learning tab to repeat the loop until you stop it. Each round has four steps:

1. **Practise.** The AI plays 200 quick games against itself and its older versions.
2. **Study.** Two students learn from the same games. One uses the current study settings, and the other uses slightly changed ones.
3. **Compare students.** They play each other. If the changed settings do better, they are kept. This is how the AI improves the way it learns, as well as how it plays.
4. **Challenge.** The better student plays the current version. It takes over only if a statistical test says the result is very unlikely to be luck.

If you stop in the middle of a round, the practice games already played are used in the next one, as long as the page stays open. The Learning tab shows the main lessons in words, and a map of the squares each piece prefers.

### What to expect

- In two browser tests, about four minutes of training raised the best rating from 1540 to 1910 and to 2020.
- Progress slows down and then levels off, at about 2270 in the longest training run.
- Learning changes how the AI judges positions. It doesn't rewrite its own program.

### Versions

The original and the latest 39 versions that won their place are kept. You can go back to any of them, or let them play each other in AI vs AI.

### The head start

A new AI knows only what each piece is worth. If you want a stronger opponent at once, use the version that was trained in advance by the same loop. It plays up to about 2270. Find it under **Change the starting point** in the Learning tab, or pick it for one side in AI vs AI.

## The learning file

The Learning tab saves everything the AI has learned as `understudy-learning.json`.

| Browser | Saving |
|---|---|
| Chrome and Edge | Save once and choose a place. The file then updates by itself after every game and training round, until you close the page. Next time, use **Load from file** to connect it again. |
| Firefox and Safari | Each save is a normal download. Save again after new games, and use **Load from file** to bring it back. |

The browser also keeps its own copy, so learning usually survives without a file. Clearing the browser's data deletes that copy, so keep a file if the learning matters to you. If the game is open in two tabs, let only one of them learn at a time. Otherwise the last to finish overwrites the other's copy.

A loaded file is checked first. If it was edited or damaged, the app says so and asks before using the parts that still make sense. To see what a trained AI looks like, load [trained-ai.json](../examples/trained-ai.json) from the `examples` folder. Loading a file replaces what your AI has learned, so save that first if you want to keep it.

## Settings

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

## Keyboard

| Where | Keys |
|---|---|
| On the board | Arrow keys move the cursor. **Enter** picks up a piece and puts it down. **Escape** cancels, and closes the card that appears when a game ends. |
| Elsewhere | The left and right arrows step through the game. |
| On the tabs | The arrow keys change the tab. |

## Browsers, devices and privacy

| Browser | Tested | Learning file |
|---|---|---|
| Chrome 159 | Yes | Updates by itself |
| Edge | No, but it uses the same engine as Chrome | Updates by itself |
| Firefox 155 | Yes | Save each time |
| Safari | Tested in WebKit 26.6, the engine Safari uses | Save each time |

The layout adapts to phones and tablets, upright or sideways. This was tested with simulated screens and touch, not on real devices.

![The game on a phone: the board above, the panel below](images/phone.jpg)

Everything runs on your device. The page is not allowed to contact any server, and your browser enforces that. Your games and your learning file are never sent anywhere.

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
| It practises only when you press **Start training** | Some websites block background work in pages that they host. Open `index.html` from your own computer instead. |
| Something is wrong with the game itself | Note the version at the end of the Settings tab, press **Copy PGN**, and open an issue on GitHub. |
