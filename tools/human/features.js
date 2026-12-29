/*
  Turns positions from real games into numbers that the fit can learn from.

    node tools/human/features.js --look quick    many positions, each judged with a quick look
    node tools/human/features.js --look full     fewer positions, judged with all three looks, as the game does it

    --games      the file from read_games.py (default tools/out/games.jsonl)
    --out        the folder for the results (default tools/out)
    --per-game   positions from each game (default 9 for quick, 2 for full); more from games at both ends of the scale
    --limit      number of games to use (default all)
    --nodes      the most positions the engine looks at (default 25000, like the game)
    --workers    processes to use (default: all cores)

  Writes three files for each worker, for example quick-0.f16, .cell and .pos:
    .f16    for every legal move the HF features of src/core/human.js, times 2000, as 16-bit whole numbers
    .cell   for every legal move its entry in the "from square to square" tables, as 16-bit whole numbers
    .pos    for every position 18 numbers of 32 bits: game, half-move, number of legal moves, which of them was played
            (-1 for none), rating of the player, seconds used, seconds at the start, seconds added per move, seconds
            left before the move, 1 if the player lost and the game ended here by resigning, and the HC features
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseArgs } = require('util');
const { Worker, isMainThread, workerData } = require('worker_threads');
const { ROOT, load } = require('../../scripts/parts');

function work({ index, workers, games, out, look, perGame, limit, nodes }) {
  const { ChessEngine, HEAD, HF, H_DEPTHS, humanFeatures, humanCell } = load();
  const E = ChessEngine(16);
  E.setWeights(HEAD.w);
  const lines = fs.readFileSync(games, 'utf8').trim().split('\n').slice(0, limit);
  const file = kind => fs.openSync(path.join(out, `${look}-${index}.${kind}`), 'w');
  const files = { f16: file('f16'), cell: file('cell'), pos: file('pos') };
  const write = (kind, numbers) => fs.writeSync(files[kind], Buffer.from(numbers.buffer));
  let seed = index * 7919 + 1;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let positions = 0;

  for (let k = index; k < lines.length; k += workers) {
    const game = JSON.parse(lines[k]);
    const length = game.m.length;
    // few games are played at the ends of the scale, so take more positions from each of them
    const level = (game.w + game.b) / 2;
    const share = level < 1100 || level > 1950 ? 3 : level < 1200 || level > 1800 ? 1.6 : 1;
    const wanted = new Set();
    for (let i = 0; i < perGame * share; i++) wanted.add(5 + Math.floor(random() * (length - 5)));
    const resigned = game.t === 'N' && !game.m[length - 1].endsWith('#') && game.r !== '1/2-1/2';

    E.setFen(E.START);
    let last = 0;
    let own = 0;
    for (let i = 0; i < length; i++) {
      const move = E.fromSan(game.m[i]);
      if (!move) break;
      if (wanted.has(i) && E.legal().length > 1) {
        const elo = i % 2 ? game.b : game.w;
        const looks = E.rank({ depths: look === 'quick' ? H_DEPTHS.slice(0, 1) : H_DEPTHS, nodes });
        const { F, C, n } = humanFeatures(E, looks, { last, own, elo });
        if (look === 'quick') {
          // there was only one look, so it stands for the other two as well
          for (let r = 0; r < n; r++) for (let f = 3; f < 9; f++) F[r * HF + f] = F[r * HF + (f % 3)];
          C[4] = C[6] = 0;
          C[7] = 1;
        }
        write(
          'f16',
          Int16Array.from(F, x => Math.round(x * 2000))
        );
        write(
          'cell',
          Uint16Array.from(looks.list, x => humanCell(E.board, x.m))
        );
        const before = i >= 2 ? game.c[i - 2] : game.a;
        const used = Math.max(0, before + game.i - game.c[i]);
        const chosen = looks.list.findIndex(x => x.m === move);
        const end = resigned && i >= length - 2 ? 1 : 0;
        write('pos', Float32Array.from([k, i, n, chosen, elo, used, game.a, game.i, before, end, ...C]));
        positions++;
      }
      own = last;
      last = move;
      E.make(move);
    }
  }
  Object.values(files).forEach(f => fs.closeSync(f));
  console.log(`worker ${index}: ${positions} positions`);
}

function main() {
  const { values } = parseArgs({
    options: {
      look: { type: 'string', default: 'full' },
      games: { type: 'string', default: path.join(ROOT, 'tools/out/games.jsonl') },
      out: { type: 'string', default: path.join(ROOT, 'tools/out') },
      'per-game': { type: 'string' },
      limit: { type: 'string', default: '1000000000' },
      nodes: { type: 'string', default: '25000' },
      workers: { type: 'string', default: String(os.cpus().length) }
    }
  });
  if (!['quick', 'full'].includes(values.look)) throw new Error('--look is quick or full.');
  const workers = +values.workers;
  fs.mkdirSync(values.out, { recursive: true });
  for (const name of fs.readdirSync(values.out)) {
    if (new RegExp(`^${values.look}-\\d+\\.(f16|cell|pos)$`).test(name)) fs.rmSync(path.join(values.out, name)); // of an earlier run
  }
  for (let index = 0; index < workers; index++) {
    new Worker(__filename, {
      workerData: {
        index,
        workers,
        games: values.games,
        out: values.out,
        look: values.look,
        perGame: +(values['per-game'] || (values.look === 'quick' ? 9 : 2)),
        limit: +values.limit,
        nodes: +values.nodes
      }
    });
  }
}

if (isMainThread) main();
else work(workerData);
