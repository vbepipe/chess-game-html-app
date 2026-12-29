/* Shared by the unit tests: the core of the game, repeatable random numbers, and a pool that needs no workers. */
const { load } = require('../../scripts/parts');
const core = load();

/* A random generator with a fixed start, so that a test always does the same. */
function random(seed) {
  let s = Math.imul(seed, 2654435761) | 1; // small seeds would start with numbers close to 0
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const isSpecial = m => m >> 21 !== 0 || ((m >> 18) & 7) !== 0; // castling, en passant, a double step or a promotion

/* Plays random legal moves and calls each(move, engine) before every one. Special moves are chosen more often. */
function randomGame(E, R, { start = E.START, length = 200 } = {}, each = () => {}) {
  E.setFen(start);
  let n = 0;
  while (n++ < length && !E.status()) {
    const all = E.legal();
    const special = all.filter(isSpecial);
    const from = special.length && R() < 0.4 ? special : all;
    const m = from[(R() * from.length) | 0];
    each(m, E);
    E.make(m);
  }
}

/* Runs the jobs of core/jobs.js on this thread. It has the same interface as the pools of the page. */
function localPool(size = 2) {
  const waiting = new Map();
  let handler;
  let last = 0;
  const post = message => {
    const job = waiting.get(message.id);
    if (message.ev) {
      if (job.ev) job.ev(message.ev);
      return;
    }
    waiting.delete(message.id);
    if (message.err) job.no(new Error(message.err));
    else job.ok(message.r);
  };
  core.workerMain({ post, on: f => (handler = f) }, core.ChessEngine);
  return {
    size,
    run: (type, job, ev) =>
      new Promise((ok, no) => {
        const id = ++last;
        waiting.set(id, { ok, no, ev });
        setImmediate(() => handler({ id, type, job }));
      })
  };
}

module.exports = { ...core, random, randomGame, localPool };
