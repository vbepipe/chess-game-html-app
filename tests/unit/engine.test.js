/* The judgement of positions and the search. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ChessEngine, HEAD, random, randomGame } = require('./helpers');

/* The same position with the colours exchanged. */
const mirror = fen => {
  const [board, side, castling, , ...rest] = fen.split(' ');
  const swap = text => text.replace(/[a-z]/gi, c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));
  const rights = [...'KQkq'].filter(c => swap(castling).includes(c)).join('') || '-';
  return [swap(board.split('/').reverse().join('/')), side === 'w' ? 'b' : 'w', rights, '-', ...rest].join(' ');
};

test('trace() lists exactly what evaluate() added up', () => {
  const E = ChessEngine(8);
  const R = random(3);
  const w = E.freshWeights().map(x => x + (R() - 0.5) * 30);
  E.setWeights(w);
  for (let g = 0; g < 20; g++) {
    randomGame(E, R, { length: 150 }, () => {
      const score = E.evaluate() * (E.side ? -1 : 1);
      if (E.scaled) return;
      const { idx, val, ph } = E.trace();
      const sum = idx.reduce((s, i, k) => s + (val[k] * (w[2 * i] * ph + w[2 * i + 1] * (24 - ph))) / 24, 0);
      assert.ok(Math.abs(sum - score) < 2, `${sum} and ${score} in ${E.getFen()}`);
    });
  }
});

test('White and Black are judged alike', () => {
  const E = ChessEngine(8);
  const X = ChessEngine(8);
  E.setWeights(HEAD.w);
  X.setWeights(HEAD.w);
  randomGame(E, random(5), { length: 150 }, () => {
    X.setFen(mirror(E.getFen()));
    assert.equal(X.evaluate(), E.evaluate(), E.getFen());
  });
});

test('the hash of a position never changes', () => {
  // The position memory in every saved learning file depends on these keys.
  const E = ChessEngine(8);
  assert.equal(E.key(), KEYS.start);
  E.make(E.fromSan('e4'));
  E.make(E.fromSan('c5'));
  assert.equal(E.key(), KEYS.sicilian);
});
const KEYS = { start: 'xu3pmdkiyp33', sicilian: '1he0kba11xaf5x' };

test('the same position has the same hash, however it came about', () => {
  const E = ChessEngine(8);
  const play = moves => {
    E.setFen(E.START);
    moves.split(' ').forEach(san => E.make(E.fromSan(san)));
    return E.key();
  };
  assert.equal(play('Nf3 Nf6 g3 g6'), play('g3 g6 Nf3 Nf6'));
  assert.notEqual(
    play('Nf3 Nf6 Rg1 Rg8 Rh1 Rh8'),
    play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6'),
    'castling rights are part of a position'
  );
});

test('forced mates are found', () => {
  const E = ChessEngine(16);
  const best = (fen, nodes) => {
    E.setFen(fen);
    const r = E.search({ nodes });
    return [E.san(r.move), r.score];
  };
  assert.deepEqual(best('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 20000), ['Rd8#', E.MATE - 1]);
  assert.deepEqual(best('7k/8/6K1/8/8/8/8/R7 w - - 99 80', 20000), ['Ra8#', E.MATE - 1]);
  const [move, score] = best('r1bq2r1/b4pk1/p1pp1p2/1p2pP2/1P2P1PB/3P4/1PPQ2P1/R3K2R w KQ - 0 1', 60000);
  assert.deepEqual([move, score], ['Qh6+', E.MATE - 3], 'mate in two, starting with a sacrifice');
});

test('a search keeps to its limit, and is repeatable', () => {
  const E = ChessEngine(14);
  const think = () => {
    E.ttClear();
    E.setFen('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
    return E.search({ nodes: 5000, noise: 40, rand: random(11) });
  };
  const a = think();
  assert.ok(a.nodes <= 5000);
  assert.deepEqual(think(), a);
});

test('experience can change the choice of a move', () => {
  const E = ChessEngine(14);
  const free = E.uci(E.search({ nodes: 3000 }).move);
  E.ttClear();
  const other = E.search({ nodes: 3000, bias: { [free]: -400 } });
  assert.notEqual(E.uci(other.move), free);
  E.ttClear();
  assert.equal(E.uci(E.search({ nodes: 3000, bias: { a2a3: 400 } }).move), 'a2a3');
});

test('rank() scores every legal move at every depth', () => {
  const E = ChessEngine(14);
  E.setFen('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
  const { list, depth } = E.rank({ depths: [1, 3, 5], nodes: 25000 });
  assert.equal(list.length, E.legal().length);
  assert.ok(depth >= 3);
  for (const r of list) assert.ok(r.s.length === 3 && r.s.every(Number.isFinite));
});

test('a finished game has no best move', () => {
  const E = ChessEngine(8);
  E.setFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.deepEqual(E.search({ nodes: 100 }), { move: 0, score: 0, depth: 0, nodes: 0, pv: [] });
});
