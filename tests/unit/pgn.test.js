/* Games and positions as text, checked with chess.js. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { Chess } = require('chess.js');
const { ChessEngine, readGame, writeGame, openingName, OPENINGS, START_FEN, random, randomGame } = require('./helpers');

/* A record of a game like the one that app/game.js keeps. */
function game(moves, more = {}) {
  const E = ChessEngine(8);
  const start = more.start || START_FEN;
  E.setFen(start);
  const list = moves
    .split(' ')
    .filter(Boolean)
    .map(san => {
      const m = E.fromSan(san);
      assert.ok(m, san);
      const entry = { m, uci: E.uci(m), san: E.san(m) };
      E.make(m);
      return entry;
    });
  return {
    mode: 'two',
    start,
    moves: list,
    P: [{ name: 'White' }, { name: 'Black' }],
    result: '',
    reason: '',
    date: new Date(2026, 11, 29, 9, 5).getTime(),
    hide: false,
    tags: null,
    ...more
  };
}
const tagsOf = pgn => Object.fromEntries([...pgn.matchAll(/^\[(\w+) "(.*)"\]$/gm)].map(m => [m[1], m[2]]));

test('a game against the AI', () => {
  const pgn = writeGame(
    game('e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#', {
      mode: 'ai',
      result: '1-0',
      reason: 'checkmate',
      P: [
        { me: true, name: 'You' },
        { ai: true, name: 'Understudy', elo: 1200, style: 'human' }
      ]
    })
  );
  const chess = new Chess();
  chess.loadPgn(pgn);
  assert.ok(chess.isCheckmate());
  const { FEN, SetUp, ...tags } = tagsOf(pgn);
  assert.equal(FEN || SetUp, undefined);
  assert.deepEqual(tags, {
    Event: 'Game against the AI',
    Site: 'Understudy chess',
    Date: '2026.12.29',
    Round: '-',
    White: 'Player',
    Black: 'Understudy (AI, human style)',
    Result: '1-0',
    BlackElo: '1200',
    WhiteType: 'human',
    BlackType: 'program',
    Opening: "Bishop's Opening",
    PlyCount: '7',
    Termination: 'normal'
  });
});

test('a hidden game does not give the AI away', () => {
  const pgn = writeGame(
    game('e4 e5', {
      mode: 'ai',
      hide: true,
      P: [
        { me: true, name: 'You' },
        { ai: true, name: 'Understudy', elo: 1200, style: 'human' }
      ]
    })
  );
  const tags = tagsOf(pgn);
  assert.deepEqual([tags.White, tags.Black, tags.Result, tags.Termination], ['?', '?', '*', 'unterminated']);
  assert.ok(!/Understudy \(|Player|Elo|Type/.test(pgn), pgn);
});

test('a game that starts from a position with Black to move', () => {
  const start = '4k2r/6r1/8/8/8/8/3R4/R3K3 b Qk - 3 17';
  const pgn = writeGame(game('Rh1+ Ke2 Rh2+', { start, result: '0-1', reason: 'resign' }));
  assert.match(pgn, /\n17\.\.\. Rh1\+ 18\. Ke2 Rh2\+ \{ White resigns\. \} 0-1\n$/);
  assert.equal(tagsOf(pgn).FEN, start);
  const chess = new Chess();
  chess.loadPgn(pgn);
  assert.equal(chess.history().length, 3);
});

test('random games survive writing and reading', () => {
  const E = ChessEngine(8);
  const R = random(42);
  for (let g = 0; g < 25; g++) {
    const sans = [];
    randomGame(E, R, { length: 160 }, m => sans.push(E.san(m)));
    const status = E.status();
    const result = status === 'checkmate' ? (E.side ? '1-0' : '0-1') : status ? '1/2-1/2' : '';
    const record = game(sans.join(' '), { result, reason: status });
    const pgn = writeGame(record);
    assert.ok(
      pgn.split('\n').every(line => line.length < 80),
      'lines are short enough'
    );
    const back = readGame(pgn);
    assert.deepEqual(
      back.moves,
      record.moves.map(x => x.m)
    );
    assert.equal(back.result, result);
    const chess = new Chess();
    chess.loadPgn(pgn);
    assert.equal(chess.fen(), E.getFen());
  }
});

test('comments, side lines and marks are skipped', () => {
  const read = text => {
    const r = readGame(text);
    assert.equal(r.error, undefined, r.error);
    return r;
  };
  const plain = read('1. e4 e5 2. Nf3 Nc6 3. Bb5 *').moves;
  const forms = [
    '1.e4 e5 2.Nf3 Nc6 3.Bb5',
    '1. e4 {good (really) [%clk 0:05:00]} e5 (1... c5 2. Nf3 (2. c3 d5) d6) 2. Nf3 $1 Nc6 +- 3. Bb5!? N *',
    '%escaped line\n1. e4 e5 ; the rest is a comment 2. d4\n2. Nf3 Nc6 3. Bb5 *',
    '1. e2e4 e7e5 2. Ng1-f3 Nb8-c6 3. Bf1-b5',
    '\uFEFF[White "A"] [Black "B"]\r\n\r\n1. e4 e5\r\n2. Nf3 Nc6\r\n3. Bb5 *\r\n'
  ];
  for (const text of forms) assert.deepEqual(read(text).moves, plain, text);
});

test('of several games only the first is read', () => {
  const r = readGame(
    '[Event "One"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n\n[Event "Two"]\n[WhiteElo "2700"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *'
  );
  assert.equal(r.start, START_FEN);
  assert.equal(r.moves.length, 2);
  assert.deepEqual({ ...r.tags }, { Event: 'One', Result: '1-0' });
});

test('tags can hold quotes, and are written back without loss', () => {
  const r = readGame('[Event "The \\"Big\\" one"]\n[White "O\'Brien, Ann"]\n[Result "1/2-1/2"]\n\n1. d4 d5 1/2-1/2');
  assert.equal(r.tags.Event, 'The "Big" one');
  const pgn = writeGame(
    game('d4 d5', { result: r.result, reason: 'file', tags: { ...r.tags, Termination: 'time forfeit' } })
  );
  assert.match(pgn, /\[Event "The \\"Big\\" one"\]/);
  assert.equal(tagsOf(pgn).Termination, 'time forfeit');
});

test('an opened game that is played on gets a new ending', () => {
  const pgn = writeGame(
    game('f3 e5 g4 Qh4#', { result: '0-1', reason: 'checkmate', tags: { Termination: 'unterminated' } })
  );
  assert.equal(tagsOf(pgn).Termination, 'normal');
});

test('text that is no game is refused with a reason', () => {
  const cases = [
    ['', /Paste a PGN/],
    ['hello there', /does not look like/],
    ['[White "A"]\n\n*', /no moves/],
    ['1. e4 e5 2. Ke3 *', /Move 2 \("Ke3"\)/],
    ['1. e4 -- 2. d4', /Move 1 \("--"\)/],
    ['[Variant "Chess960"]\n\n1. e4 *', /game of Chess960/],
    ['8/8/8/8 w - - 0 1', /8 ranks/],
    ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', /already over/],
    ['[FEN "8/8/8/8/8/8/8/8 w - - 0 1"]\n\n1. e4', /exactly one king/]
  ];
  for (const [text, reason] of cases) assert.match(readGame(text).error, reason, text);
});

test('a FEN position is recognised', () => {
  assert.deepEqual(readGame('  4k3/8/8/8/8/8/4P3/4K3 b - - 5 40  '), { start: '4k3/8/8/8/8/8/4P3/4K3 b - - 5 40' });
  assert.equal(
    readGame('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR').start,
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1'
  );
});

test('all openings in the list are legal and can be found', () => {
  const E = ChessEngine(8);
  assert.equal(E.START, START_FEN);
  for (const [line, name] of OPENINGS) {
    E.setFen(E.START);
    const sans = line.split(' ');
    for (const san of sans) {
      const m = E.fromSan(san);
      assert.ok(m, `${san} in ${line}`);
      assert.equal(E.san(m), san, line);
      E.make(m);
    }
    assert.equal(openingName(sans), name);
  }
  assert.equal(openingName(['a3', 'a6']), '');
  assert.equal(openingName('e4 c5 Nf3 e6'.split(' ')), 'Sicilian Defence', 'the longest line that fits');
});
