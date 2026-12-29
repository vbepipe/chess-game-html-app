/*
  The opening book of the person style: what people at each level really played, from Lichess games.
  The data is HBOOK, one long text. docs/DATA_FORMATS.md describes how it is written.
*/

/* the unpacked book, made when it is first needed */
let bookTree = null;

/* Turns the text into nested objects: {move: {w: [four weights, one for each level], c: the moves that follow}}. */
function bookLoad() {
  const s = HBOOK;
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let i = 0;
  const level = () => {
    const o = {};
    while (i < s.length && s[i] !== ')') {
      if (s[i] === ' ') {
        i++;
        continue;
      }
      let m = '';
      while (s[i] !== '.') m += s[i++];
      const w = [1, 2, 3, 4].map(k => A.indexOf(s[i + k]));
      i += 5;
      let c = null;
      if (s[i] === '(') {
        i++;
        c = level();
        i++;
      }
      o[m] = { w, c };
    }
    return o;
  };
  return level();
}

/*
  Draws a move the way players rated elo choose, or returns null when the book has ended.
  E: an engine that stands on the current position. sans: the moves so far. bias: what the AI remembers about the
  possible moves, in centipawns.
*/
function bookMove(E, sans, elo, bias) {
  if (!bookTree) bookTree = bookLoad();
  let t = bookTree;
  for (const m of sans) {
    t = t && t[m] && t[m].c;
    if (!t) return null;
  }
  const x = clamp((elo - 1050) / 330, 0, 3);
  const i = Math.min(2, x | 0);
  const f = x - i; // between two of the four levels
  const l = Object.entries(t)
    .map(([m, e]) => {
      const u = E.fromSan(m);
      return [m, (e.w[i] * (1 - f) + e.w[i + 1] * f) * Math.exp(((u && bias[E.uci(u)]) || 0) / 90), u];
    })
    .filter(e => e[2]);
  let r = Math.random() * l.reduce((a, e) => a + e[1], 0);
  for (const e of l) {
    r -= e[1];
    if (r < 0) return e[2];
  }
  return null;
}
