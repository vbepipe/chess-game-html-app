/* The learning loop and the learning file. */
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ChessEngine,
  Coach,
  newBrain,
  writeBrain,
  readBrain,
  checksum,
  STUDY0,
  STUDY_RANGE,
  HEAD,
  localPool
} = require('./helpers');

const fresh = () => newBrain(ChessEngine(4).freshWeights());

test('a round of learning runs from start to end', async () => {
  const events = [];
  const coach = new Coach({
    pool: localPool(),
    nodes: 60,
    practiceGames: 6,
    trialPairs: 2,
    maxPairs: 24,
    on: event => events.push(event)
  });
  const B = fresh();
  B.depth = 80;
  const result = await coach.cycle(B);
  assert.equal(B.totals.cycles, 1);
  assert.equal(B.totals.practice, 6);
  assert.ok(B.totals.match >= 4);
  assert.ok(result.match.n > 0 && typeof result.promoted === 'boolean');
  assert.equal(coach.buffer.length <= 6, true);
  for (const phase of ['phase', 'practice', 'trial', 'matchgame', 'match']) assert.ok(events.includes(phase), phase);
  assert.ok(B.challenger.w.every(Number.isFinite), 'the student has usable weights');
});

test('studying makes the judgement agree better with the results', async () => {
  const { EXTRA, F_EX, NW } = ChessEngine(4);
  const pool = localPool();
  const w = ChessEngine(4).freshWeights();
  // made-up games in which having an open file for a rook always wins
  const idea = F_EX + EXTRA.indexOf('rookOpen');
  const data = Array.from({ length: 40 }, (_, i) => ({
    n: 1,
    res: i % 2,
    weight: 1,
    v: Float32Array.of(0.5),
    w: Uint8Array.of(1),
    ph: Uint8Array.of(24),
    off: Uint32Array.of(0, 1),
    idx: Uint16Array.of(idea),
    val: Int8Array.of(i % 2 ? 1 : -1)
  }));
  const r = await pool.run('study', { w, data, set: { ...STUDY0, lambda: 1 }, epochs: 200, maxSteps: 300, seed: 1 });
  assert.equal(r.w.length, NW);
  assert.ok(r.w[2 * idea] > 20, `an open file is now worth ${r.w[2 * idea]}`);
  assert.equal(r.w[0], 100, 'the value of a pawn is the yardstick and does not move');
});

test('reviewing a real game scores every position', async () => {
  const moves = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' ');
  const r = await localPool().run('review', { w: HEAD.w, moves, nodes: 2000, res: 1, weight: 5 });
  assert.equal(r.scores.length, moves.length + 1);
  assert.equal(r.scores.at(-1), 30000, 'White gave checkmate');
  assert.ok(r.scores[6] > 20000, 'and saw it coming');
  assert.equal(r.data.weight, 5);
});

test('the statistical test needs clear results', () => {
  assert.equal(Coach.llr(10, 0, 0, 0, 30), 0, 'too few games');
  assert.ok(Coach.llr(200, 60, 100, 0, 30) > 2.94);
  assert.ok(Coach.llr(100, 60, 160, 0, 30) < -2.94);
  assert.ok(Math.abs(Coach.llr(105, 40, 100, 0, 30)) < 2.94);
  assert.ok(Math.abs(Coach.elo(0.5)) < 1e-9);
  assert.equal(Math.round(Coach.elo(0.64)), 100);
});

test('changed study settings stay within their limits', () => {
  const coach = new Coach({ pool: localPool() });
  let s = { ...STUDY0 };
  for (let i = 0; i < 300; i++) {
    s = coach.mutate(s);
    for (const [k, [low, high]] of Object.entries(STUDY_RANGE)) {
      assert.ok(s[k] >= low && s[k] <= high, `${k} is ${s[k]}`);
    }
  }
});

test('real games stay in the study material the longest', () => {
  const coach = new Coach({ pool: localPool(), bufferMax: 10 });
  coach.remember([{ weight: 5, real: true }]);
  coach.remember(Array.from({ length: 30 }, () => ({ weight: 1 })));
  assert.equal(coach.buffer.length, 10);
  assert.ok(coach.buffer[0].real);
});

test('a stop ends the round without a verdict', async () => {
  const coach = new Coach({ pool: localPool(), practiceGames: 4, nodes: 40 });
  coach.stop = true;
  const B = fresh();
  assert.deepEqual(await coach.cycle(B), { stopped: 1 });
  assert.equal(B.totals.cycles, 0);
});

test('a learning file can be written and read back', () => {
  const B = fresh();
  B.versions.push({ id: 1, w: HEAD.w, raw: 120.5, date: 5, games: 200, match: { w: 90, d: 20, l: 50 } });
  B.champion = 1;
  B.memory.abc123 = [2, 1.5, 40];
  B.totals.real = 3;
  B.games.push({ d: 1, w: 'You', b: 'Understudy', r: '1-0', k: 5, m: 'e2e4 e7e5' });
  const text = writeBrain(B);
  const { brain, damaged } = readBrain(text);
  assert.equal(damaged, false);
  assert.deepEqual(brain.versions[1].match, { w: 90, d: 20, l: 50 });
  for (const k of ['champion', 'memory', 'totals', 'games', 'study', 'depth']) assert.deepEqual(brain[k], B[k], k);
  const { checksum: sum, ...rest } = JSON.parse(text);
  assert.equal(sum, checksum(JSON.stringify(rest)));
});

test('damaged and foreign files are recognised', () => {
  const text = writeBrain(fresh());
  assert.match(readBrain(text.slice(0, 500)).error, /not readable/);
  assert.match(readBrain('{"a":1}').error, /not an Understudy learning file/);
  assert.match(readBrain(text.replace('"version":1', '"version":2')).error, /newer version/);
  assert.equal(readBrain(text.replace('"real":0', '"real":7')).damaged, true);
});

test('nonsense in a learning file cannot get into the game', () => {
  const o = JSON.parse(writeBrain(fresh()));
  Object.assign(o, {
    champion: 99,
    depth: 1e9,
    study: { lr: 'fast', lambda: 7, decay: -3, plies: 4 },
    totals: { real: -5, practice: 'many' },
    memory: { good1: [1, 1, 0], bad: [1], 'not a key!': [1, 1, 0], none: [0, 0, 0] },
    games: [{ m: 'e2e4', s: 'not a position' }, { m: 'e2e4' }, null, { m: 5 }]
  });
  o.versions.push({ id: 1, w: [1, 2, 3] }, { id: 2, w: Array(o.versions[0].w.length).fill(1e9) });
  const { brain, damaged } = readBrain(JSON.stringify(o));
  assert.equal(damaged, true);
  assert.equal(brain.versions.length, 1);
  assert.equal(brain.champion, 0);
  assert.equal(brain.depth, 3000);
  assert.deepEqual(brain.study, { lr: STUDY0.lr, lambda: 1, decay: 0.1, plies: 4 });
  assert.deepEqual([brain.totals.real, brain.totals.practice], [0, 0]);
  assert.deepEqual(Object.keys(brain.memory), ['good1']);
  assert.deepEqual(brain.games, [{ m: 'e2e4' }]);
});
