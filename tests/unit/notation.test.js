/* Reading and writing moves. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { ChessEngine, random, randomGame } = require('./helpers');

test('the usual ways of writing a move are understood', () => {
  const E = ChessEngine(8);
  const same = (fen, forms) => {
    E.setFen(fen);
    const moves = forms.map(form => E.fromSan(form));
    moves.forEach((m, i) => assert.ok(m && m === moves[0], `${forms[i]} in ${fen}`));
  };
  same(E.START, ['Nf3', 'Ngf3', 'N1f3', 'Ng1f3', 'Ng1-f3', 'g1f3', 'Nf3!', 'Nf3?!', 'Nf3+']);
  same(E.START, ['e4', 'e2e4', 'e2-e4']);
  same('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['O-O', '0-0', 'OO', 'e1g1', 'O-O!']);
  same('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', ['O-O-O', '0-0-0', 'e1c1']);
  same('1r5k/P7/8/8/8/8/8/K7 w - - 0 1', ['axb8=Q+', 'axb8Q', 'ab8=Q', 'a7xb8=Q', 'a7b8q', 'axb8']);
  same('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', ['exd6', 'exd6e.p.', 'ed6', 'e5xd6']);
});

test('what is not a move, or could be more than one, is refused', () => {
  const E = ChessEngine(8);
  for (const text of ['', 'x', 'e9', 'e5', 'Zf3', 'Ke2', 'O-O', '--', 'e4e5e6', '12', '{']) {
    assert.equal(E.fromSan(text), 0, text);
  }
  E.setFen('4k3/8/8/8/8/8/8/KN3N2 w - - 0 1');
  assert.equal(E.fromSan('Nd2'), 0, 'two knights can go there');
  assert.ok(E.fromSan('Nbd2') && E.fromSan('Nfd2'));
});

test('moves are written with as few extra letters as possible', () => {
  const E = ChessEngine(8);
  const write = (fen, uci) => {
    E.setFen(fen);
    return E.san(E.fromUci(uci));
  };
  assert.equal(write('4k3/8/8/8/8/8/8/KN3N2 w - - 0 1', 'b1d2'), 'Nbd2');
  assert.equal(write('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1', 'a1a3'), 'R1a3');
  assert.equal(write('3k4/8/8/8/1Q3Q2/8/8/K4Q2 w - - 0 1', 'f4c1'), 'Q4c1');
  assert.equal(write('7k/8/8/8/Q6Q/8/8/K6Q w - - 0 1', 'h4e4'), 'Qh4e4+');
  assert.equal(write('6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1', 'd1d8'), 'Rd8#');
});

test('every legal move in random games can be written and read back', () => {
  const E = ChessEngine(8);
  const R = random(99);
  for (let g = 0; g < 12; g++) {
    randomGame(E, R, { length: 100 }, () => {
      for (const m of E.legal()) assert.equal(E.fromSan(E.san(m)), m, `${E.san(m)} in ${E.getFen()}`);
    });
  }
});
