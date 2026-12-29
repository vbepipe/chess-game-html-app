/* Ratings, the person style and the opening book. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ChessEngine,
  HEAD,
  LEVELS,
  HUMAN,
  HF,
  HC,
  H_DEPTHS,
  FLOOR,
  strength,
  ceiling,
  humanCeiling,
  handicap,
  humanStyle,
  eloWord,
  humanCells,
  humanLoad,
  humanFeatures,
  humanScores,
  humanChoose,
  bookLoad,
  bookMove,
  random
} = require('./helpers');

const untrained = { raw: 0 };

test('the measured scale rises from step to step', () => {
  const rising = list => list.every((x, i) => i === 0 || x > list[i - 1]);
  for (const scale of [LEVELS, LEVELS.human]) {
    assert.equal(scale.fresh.length, scale.steps.length);
    assert.equal(scale.head.length, scale.steps.length);
    assert.ok(rising(scale.fresh) && rising(scale.head));
    scale.fresh.forEach((x, i) => assert.ok(scale.head[i] > x, 'the head start is stronger at every step'));
  }
});

test('the best ratings are the ones in the documentation', () => {
  assert.deepEqual([ceiling(untrained), ceiling(HEAD)], [1540, 2270]);
  assert.deepEqual([humanCeiling(untrained), humanCeiling(HEAD)], [1540, 1970]);
  assert.equal(strength(HEAD), 1);
});

test('a higher rating means more thought and fewer errors', () => {
  for (const v of [untrained, { raw: 250 }, HEAD]) {
    let last = { nodes: 0, noise: Infinity };
    for (let elo = FLOOR; elo <= ceiling(v); elo += 50) {
      const h = handicap(elo, v);
      assert.ok(h.nodes >= last.nodes && h.noise <= last.noise, `at ${elo}`);
      last = h;
    }
    const top = handicap(ceiling(v), v);
    assert.ok(top.nodes > 240000 && top.noise < 0.5, 'nearly everything it has');
  }
});

test('the person style imitates stronger players at higher ratings', () => {
  let last = 0;
  for (let elo = FLOOR; elo <= humanCeiling(HEAD); elo += 50) {
    const h = humanStyle(elo, HEAD);
    assert.ok(h.elo >= last && h.temp >= 1 && h.temp <= 1.6);
    last = h.elo;
  }
  const calculated = elo => Array.from({ length: 300 }, () => humanStyle(elo, HEAD)).filter(h => h.beta).length;
  assert.equal(calculated(1000), 0, 'low ratings play on instinct only');
  assert.equal(calculated(1970), 300, 'the highest rating calculates every move');
});

test('there are words for every rating', () => {
  assert.equal(eloWord(400), 'Just learned the rules');
  assert.equal(eloWord(1200), 'Casual player');
  assert.equal(eloWord(2270), 'Master strength');
});

test('the model of human play has the right size', () => {
  const sizes = Object.fromEntries(HUMAN.parts.map(([name, length]) => [name, length]));
  assert.equal(sizes.a, (HF + HC) * HUMAN.h1);
  assert.equal(sizes.b, HUMAN.h1 * HUMAN.h2);
  assert.equal(sizes.lin, HF);
  assert.equal(Buffer.from(HUMAN.table, 'base64').length, humanCells().length * 3);
  assert.equal(
    Buffer.from(HUMAN.net, 'base64').length / 2,
    HUMAN.parts.reduce((s, p) => s + p[1], 0)
  );
});

const net = humanLoad(HUMAN);
const italian = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

test('the model describes and scores every legal move', () => {
  const E = ChessEngine(14);
  E.setWeights(HEAD.w);
  E.setFen(italian);
  const R = E.rank({ depths: H_DEPTHS, nodes: 25000 });
  const x = humanFeatures(E, R, { last: 0, own: 0, elo: 1500 });
  assert.equal(x.F.length, R.list.length * HF);
  assert.equal(x.C.length, HC);
  const scores = humanScores(net, E, R, x);
  assert.ok(scores.every(Number.isFinite));
  const favourite = E.san(R.list[scores.indexOf(Math.max(...scores))].m);
  assert.ok(['Nf6', 'Bc5', 'd6', 'h6'].includes(favourite), `people do not usually play ${favourite} here`);
});

test('moves in the person style are legal, varied and repeatable', () => {
  const E = ChessEngine(14);
  E.setWeights(HEAD.w);
  E.setFen(italian);
  const R = E.rank({ depths: H_DEPTHS, nodes: 25000 });
  const draw = seed => humanChoose(net, E, R, { last: 0, own: 0, ply: 5 }, { elo: 1100, temp: 1, rand: random(seed) });
  const moves = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const c = draw(seed);
    assert.ok(E.legal().includes(c.m));
    assert.ok(c.secs >= 0.6 && c.quit === 0);
    moves.add(c.m);
  }
  assert.ok(moves.size >= 4, `${moves.size} different moves`);
  assert.deepEqual(draw(5), draw(5));
});

test('a lost position makes resigning likely, at a pace that people have', () => {
  const E = ChessEngine(14);
  E.setWeights(HEAD.w);
  E.setFen('6k1/8/8/8/8/3q4/8/7K w - - 0 60');
  const R = E.rank({ depths: H_DEPTHS, nodes: 25000 });
  const c = humanChoose(net, E, R, { last: 0, own: 0, ply: 120 }, { elo: 1500, temp: 1, rand: random(3) });
  assert.ok(c.best < -900 && c.quit > 0.03 && c.quit < 0.5, `chance of resigning ${c.quit}`);
});

test('every line of the opening book is legal', () => {
  const E = ChessEngine(8);
  let lines = 0;
  const walk = node => {
    for (const [san, { w, c }] of Object.entries(node)) {
      const m = E.fromSan(san);
      assert.ok(m, `${san} in ${E.getFen()}`);
      assert.equal(E.san(m).replace(/[+#]/, ''), san.replace(/[+#]/, ''));
      assert.ok(w.length === 4 && w.every(x => x >= 0 && x < 64));
      E.make(m);
      if (c) walk(c);
      E.unmake();
      lines++;
    }
  };
  walk(bookLoad());
  assert.ok(lines > 3000, `${lines} moves`);
});

test('the book ends without an error, and respects experience', () => {
  const E = ChessEngine(8);
  assert.ok(E.legal().includes(bookMove(E, [], 1200, {})));
  E.make(E.fromSan('a3'));
  E.make(E.fromSan('h6'));
  assert.equal(bookMove(E, ['a3', 'h6', 'h3', 'a6'], 1200, {}), null);
  E.setFen(E.START);
  const share = bias =>
    Array.from({ length: 400 }, () => E.san(bookMove(E, [], 1200, bias))).filter(m => m === 'e4').length;
  assert.ok(share({ e2e4: -400 }) < share({}) / 4, 'a move that went badly is avoided');
});
