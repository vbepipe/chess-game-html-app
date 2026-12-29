/* Stockfish as the yardstick for ratings. It can limit itself to a rating, see UCI_Elo in its documentation. */
const { spawn } = require('child_process');

class Stockfish {
  /* file: the program. Stockfish 16 was used for the ratings of this project. */
  constructor(file) {
    this.min = 0; // the range of ratings it can play at, known after start()
    this.max = 0;
    this.waiting = null;
    this.process = spawn(file);
    this.process.on('error', error => {
      console.error(`Stockfish did not start: ${error.message}`);
      process.exit(1);
    });
    let text = '';
    this.process.stdout.on('data', data => {
      text += data;
      const lines = text.split('\n');
      text = lines.pop();
      for (const line of lines) this.hear(line.trim());
    });
  }

  hear(line) {
    const range = line.match(/^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)/);
    if (range) [this.min, this.max] = range.slice(1).map(Number);
    if (this.waiting && line.startsWith(this.waiting.answer)) {
      const { resolve } = this.waiting;
      this.waiting = null;
      resolve(line);
    }
  }

  say(command) {
    this.process.stdin.write(command + '\n');
  }

  /* Sends a command and waits for the line that starts with the given word. */
  ask(command, answer) {
    return new Promise(resolve => {
      this.waiting = { answer, resolve };
      this.say(command);
    });
  }

  async start() {
    await this.ask('uci', 'uciok');
    if (!this.min) throw new Error('This engine can not limit itself to a rating (UCI_Elo).');
    this.say('setoption name UCI_LimitStrength value true');
    this.say('setoption name Hash value 16');
  }

  /* Prepares a new game at a rating. */
  async newGame(elo) {
    this.say(`setoption name UCI_Elo value ${elo}`);
    this.say('ucinewgame');
    await this.ask('isready', 'readyok');
  }

  /* Its move in a game that began at fen. moves: ["e2e4", ...]. ms: the most it may think. */
  async move(fen, moves, ms = 60) {
    const line = moves.length ? ` moves ${moves.join(' ')}` : '';
    return (await this.ask(`position fen ${fen}${line}\ngo depth 12 movetime ${ms}`, 'bestmove')).split(' ')[1];
  }

  end() {
    this.say('quit');
  }
}

module.exports = { Stockfish };
