/* The rules of chess, compared with published numbers and with chess.js, an independent library. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Chess } = require('chess.js');
const { ChessEngine, random, randomGame } = require('./helpers');

/* Every sequence of moves up to some depth is counted. The numbers are published and used by all chess programs. */
const PERFT = [
  ['start', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['castling', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['checks', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['middlegame', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]]
];
for (const [name, fen, counts] of PERFT) {
  test(`number of moves: ${name}`, () => {
    const E = ChessEngine(8);
    assert.equal(E.setFen(fen), '');
    counts.forEach((count, i) => assert.equal(E.perft(i + 1), count, `depth ${i + 1}`));
    assert.equal(E.getFen(), fen, 'the position must be the same afterwards');
  });
}

test('random games agree with chess.js on moves, notation, positions and endings', () => {
  const E = ChessEngine(8);
  const R = random(20261229);
  const starts = [
    E.START,
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1',
    '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
    '8/8/8/4k3/8/2B5/4K3/8 w - - 95 80',
    '8/3p4/8/K3P2r/8/8/8/7k b - - 0 1'
  ];
  let moves = 0;
  for (let g = 0; g < 60; g++) {
    const other = new Chess(starts[g % starts.length], { skipValidation: true });
    randomGame(E, R, { start: starts[g % starts.length], length: 150 }, m => {
      assert.equal(E.legal().length, other.moves().length, E.getFen());
      const san = E.san(m);
      assert.equal(E.fromSan(san), m, san);
      assert.equal(E.fromUci(E.uci(m)), m, san);
      other.move(san, { strict: true });
      E.make(m);
      assert.equal(E.getFen(), other.fen());
      E.unmake();
      moves++;
    });
    const end = E.status();
    assert.equal(end === 'checkmate', other.isCheckmate());
    assert.equal(end === 'stalemate', other.isStalemate());
    if (end === 'material') assert.ok(other.isInsufficientMaterial(), other.fen());
    if (end === 'repetition') assert.ok(other.isThreefoldRepetition());
    if (end === 'fifty') assert.ok(other.isDrawByFiftyMoves());
  }
  assert.ok(moves > 3000);
});

test('impossible positions are refused with a reason', () => {
  const E = ChessEngine(8);
  const cases = {
    'too few ranks': ['8/8/8/8 w - - 0 1', /8 ranks/],
    'a rank that is too short': ['rnbqkbnr/ppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', /Rank 7/],
    'an unknown piece': ['rnbqkbnx/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', /Unknown piece "x"/],
    'no kings': ['8/8/8/8/8/8/8/8 w - - 0 1', /exactly one king/],
    'two black kings': ['kk6/8/8/8/8/8/8/K7 w - - 0 1', /exactly one king/],
    'a pawn on the first rank': ['k7/8/8/8/8/8/8/K6P w - - 0 1', /first or last rank/],
    'nine pawns': ['k7/8/8/P7/8/8/PPPPPPPP/K7 w - - 0 1', /more than 8 pawns/],
    'too many queens': ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/QNBQKBNR w Kkq - 0 1', /promoted/],
    'the wrong side in check': ['4k3/8/8/8/8/8/8/K3R3 w - - 0 1', /not to move is in check/]
  };
  for (const [name, [fen, reason]] of Object.entries(cases)) assert.match(E.setFen(fen), reason, name);
});

test('a position keeps only the rights that it really has', () => {
  const E = ChessEngine(8);
  E.setFen('4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1');
  assert.equal(E.getFen().split(' ')[2], 'K');
  E.setFen('rnbqkbnr/pppp1ppp/8/4p3/8/8/PPPPPPPP/RNBQKBNR w KQkq e6 0 2');
  assert.equal(E.getFen().split(' ')[3], '-', 'no pawn can take en passant');
  E.setFen('8/8/8/K2pP2q/8/8/8/7k w - d6 0 2');
  assert.equal(E.getFen().split(' ')[3], '-', 'taking en passant would leave the king in check');
});

test('how games end', () => {
  const E = ChessEngine(8);
  const ends = (fen, status) => {
    assert.equal(E.setFen(fen), '');
    assert.equal(E.status(), status, fen);
  };
  ends('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', 'checkmate');
  ends('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'stalemate');
  ends('7k/8/8/8/8/8/8/K7 w - - 0 1', 'material');
  ends('7k/8/8/8/8/8/8/KN6 w - - 0 1', 'material');
  ends('6bk/8/8/8/8/8/8/KB6 w - - 0 1', 'material'); // bishops on squares of the same colour
  ends('5b1k/8/8/8/8/8/8/KB6 w - - 0 1', '');
  ends('7k/8/8/8/8/8/8/KNN5 w - - 0 1', '');
  ends('7k/8/8/8/8/8/R7/K7 w - - 100 90', 'fifty');
  E.setFen(E.START);
  for (const u of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']) {
    assert.equal(E.status(), '');
    E.make(E.fromUci(u));
  }
  assert.equal(E.status(), 'repetition');
});

test('checkmate on the hundredth half-move wins', () => {
  const E = ChessEngine(8);
  E.setFen('7k/8/6K1/8/8/8/8/R7 w - - 99 80');
  E.make(E.fromSan('Ra8#'));
  assert.equal(E.status(), 'checkmate');
});

test('taking moves back restores everything', () => {
  const E = ChessEngine(8);
  randomGame(E, random(7), { length: 120 }, m => {
    const before = [E.getFen(), E.key(), E.evaluate()];
    E.make(m);
    E.unmake();
    assert.deepEqual([E.getFen(), E.key(), E.evaluate()], before);
  });
});
