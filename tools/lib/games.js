/* Games between two players on one engine, and the rating that follows from the results. */
const { load } = require('../../scripts/parts');
const { ChessEngine, HEAD, HUMAN, H_DEPTHS, humanLoad, humanChoose } = load();

const net = humanLoad(HUMAN);
const E = ChessEngine(18);

/* The two versions of the AI whose ratings are stored: an untrained one and the head start. */
const VERSIONS = { fresh: { raw: 0, w: E.freshWeights() }, head: HEAD };

/*
  Players are functions: move = await player(E, game). E is set to the position. game.moves holds the moves so far as
  the engine knows them, and game.uci as text.
*/

/* Like an engine: with a limited number of positions and a random error in its judgement. */
const engineStyle =
  ({ nodes, noise }) =>
  () =>
    E.search({ nodes, noise }).move;

/* Like a person. style: a function that returns {elo, temp, beta, nodes}, called for every move. */
const personStyle = style => (_, game) => {
  const n = game.moves.length;
  const looks = E.rank({ depths: H_DEPTHS, nodes: 25000 });
  const before = { last: game.moves[n - 1] || 0, own: game.moves[n - 2] || 0, ply: n + 4 };
  return humanChoose(net, E, looks, before, { ...style(), rand: Math.random }).m;
};

/* Stockfish at the rating that it was given with newGame(). */
const stockfishPlayer = (stockfish, ms) => async (_, game) => E.fromUci(await stockfish.move(game.start, game.uci, ms));

/* A roughly level position after four random moves, so that no two games are the same. */
function opening() {
  for (;;) {
    E.setFen(E.START);
    for (let i = 0; i < 4; i++) {
      const moves = E.legal();
      E.make(moves[Math.floor(Math.random() * moves.length)]);
    }
    if (!E.status() && Math.abs(E.search({ nodes: 3000 }).score) < 90) return E.getFen();
  }
}

/* Plays one game. players: White, Black. Returns 1, 0.5 or 0 for White. A game of 240 half-moves is a draw. */
async function playGame(start, players) {
  const game = { start, moves: [], uci: [] };
  E.setFen(start);
  let status = '';
  while (!(status = E.status()) && game.moves.length < 240) {
    const move = await players[E.side](E, game);
    game.moves.push(move);
    game.uci.push(E.uci(move));
    E.make(move);
  }
  return status === 'checkmate' ? (E.side ? 1 : 0) : 0.5;
}

/* Two games from the same opening with colours swapped. Returns the two results for player a. */
async function playPair(a, b) {
  const start = opening();
  return [await playGame(start, [a, b]), 1 - (await playGame(start, [b, a]))];
}

/* The score that a player with an Elo advantage of d can expect. */
const expected = d => 1 / (1 + 10 ** (-d / 400));

/*
  The rating that explains the results best (maximum likelihood), and the 95% margin of error.
  results: [[rating of the opponent, score], ...]. A player that won or lost every game can not be rated: then elo is
  Infinity or -Infinity.
*/
function rate(results) {
  const total = results.reduce((sum, [, score]) => sum + score, 0);
  if (!total || total === results.length) return { elo: total ? Infinity : -Infinity, margin: Infinity };
  let low = 0;
  let high = 3200;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    const surplus = results.reduce((sum, [elo, score]) => sum + score - expected(middle - elo), 0);
    if (surplus > 0) low = middle;
    else high = middle;
  }
  const certainty = results.reduce((sum, [elo]) => sum + expected(low - elo) * (1 - expected(low - elo)), 0);
  return { elo: Math.round(low), margin: Math.round((1.96 * 400) / Math.LN10 / Math.sqrt(certainty)) };
}

/* For a person to read. */
const describe = ({ elo, margin }) =>
  Number.isFinite(elo) ? `${elo} ± ${margin}` : `unknown, because it ${elo > 0 ? 'won' : 'lost'} every game`;

/* Calls the function again and again until the minutes are over. */
async function during(minutes, f) {
  const end = Date.now() + minutes * 60_000;
  do await f();
  while (Date.now() < end);
}

module.exports = { E, VERSIONS, engineStyle, personStyle, stockfishPlayer, playPair, rate, describe, during };
