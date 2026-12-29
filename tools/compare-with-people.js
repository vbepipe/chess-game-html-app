/*
  Compares the AI with real players, in positions from their games: does it choose the same moves, does it err as often
  as they do, does it think as long?

    node tools/compare-with-people.js --rating 1100 --from 1750 --to 2100 --positions 1800

    --rating      the rating chosen on the slider; the head start plays, once like a person and once like an engine
    --from, --to  Lichess ratings of the people
    --positions   how many positions to look at (default 500)
    --games       the file from tools/human/read_games.py (default tools/out/games.jsonl); only every 20th game is
                  used, the ones that the model has not seen during the fit

  docs/HUMAN_STYLE.md shows the results.
*/
const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const { ROOT, load } = require('../scripts/parts');
const { ChessEngine, HEAD, HUMAN, H_DEPTHS, handicap, humanStyle, humanLoad, humanFeatures, humanScores, humanChoose } =
  load();

const { values } = parseArgs({
  options: {
    rating: { type: 'string', default: '1100' },
    from: { type: 'string', default: '1750' },
    to: { type: 'string', default: '2100' },
    positions: { type: 'string', default: '500' },
    games: { type: 'string', default: path.join(ROOT, 'tools/out/games.jsonl') }
  }
});
const rating = +values.rating;
const net = humanLoad(HUMAN);
const E = ChessEngine(18);
E.setWeights(HEAD.w);

const players = { people: [], 'person style': [], 'engine style': [] };
const pauses = { people: [], 'person style': [] };
let positions = 0;
let favourite = 0;

const goesBack = move => {
  const change = ((move >> 11) & 7) - ((move >> 4) & 7);
  return E.side ? change > 0 : change < 0;
};

/* One position from a game, before the person's move. */
function compare(game, i, move, earlier) {
  const looks = E.rank({ depths: H_DEPTHS, nodes: 25000 });
  const before = { last: earlier[i - 1] || 0, own: earlier[i - 2] || 0, ply: i };
  const drawn = humanChoose(net, E, looks, before, { ...humanStyle(rating, HEAD), rand: Math.random });

  const scores = humanScores(net, E, looks, humanFeatures(E, looks, { ...before, elo: (game.w + game.b) / 2 }));
  if (looks.list[scores.indexOf(Math.max(...scores))].m === move) favourite++;

  const best = Math.max(...looks.list.map(x => x.s[2]));
  const note = (name, m) =>
    players[name].push({ same: m === move, loss: best - looks.list.find(x => x.m === m).s[2], back: goesBack(m) });
  note('people', move);
  note('person style', drawn.m);
  note('engine style', E.search(handicap(rating, HEAD)).move);
  positions++;

  // pauses in games of 10 minutes, as long as nobody is short of time
  const left = i >= 2 ? game.c[i - 2] : game.a;
  if (game.a === 600 && !game.i && left > 90) {
    pauses.people.push(Math.max(0, left - game.c[i]));
    pauses['person style'].push(Math.min(75, Math.max(0.7, drawn.secs))); // the limits that the game sets
  }
}

function main() {
  const lines = fs.readFileSync(values.games, 'utf8').trim().split('\n');
  for (let k = 0; k < lines.length && positions < +values.positions; k += 20) {
    const game = JSON.parse(lines[k]);
    const level = (game.w + game.b) / 2;
    if (level < +values.from || level > +values.to) continue;
    const pick = () => 8 + Math.floor(Math.random() * Math.max(1, game.m.length - 10));
    const wanted = new Set([pick(), pick()]);
    const earlier = [];
    E.setFen(E.START);
    for (let i = 0; i < game.m.length; i++) {
      const move = E.fromSan(game.m[i]);
      if (!move) break;
      if (wanted.has(i) && E.legal().length > 1) compare(game, i, move, earlier);
      earlier.push(move);
      E.make(move);
    }
  }
  const share = (list, test) => `${((100 * list.filter(test).length) / list.length).toFixed(1)}%`;
  console.log(`AI at ${rating}, people rated ${values.from} to ${values.to}, ${positions} positions`);
  console.table(
    Object.fromEntries(
      Object.entries(players).map(([name, list]) => [
        name,
        {
          'same move as the person': name === 'people' ? '' : share(list, x => x.same),
          'best move': share(list, x => !x.loss),
          'loses over a pawn': share(list, x => x.loss > 100),
          'loses over 2.5 pawns': share(list, x => x.loss > 250),
          'average loss': (list.reduce((sum, x) => sum + x.loss, 0) / list.length / 100).toFixed(2),
          'moves back': share(list, x => x.back)
        }
      ])
    )
  );
  console.log(
    `The model's favourite is the person's move in ${((100 * favourite) / positions).toFixed(1)}% of the positions.`
  );
  for (const [name, list] of Object.entries(pauses)) {
    list.sort((a, b) => a - b);
    const at = part => list[Math.floor(list.length * part)].toFixed(1);
    console.log(`Pauses, ${name}: half are under ${at(0.5)} s, nine in ten under ${at(0.9)} s`);
  }
}

main();
