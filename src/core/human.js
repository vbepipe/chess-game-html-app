/*
  Playing like a person: a small model of how people choose moves, fitted to real games from Lichess.

  For every legal move it looks at the engine's own view (how much worse than the best move, after a quick, a normal and
  a longer look) and at habits: taking back, developing, moving the same piece again, noticing what the last move
  attacked, and so on. The model turns that into one number for each move, and a move is drawn in proportion.

  The numbers of the model are in HUMAN (data/human-style.json). docs/HUMAN_STYLE.md explains the model, and
  docs/REBUILDING_DATA.md how it was fitted.
*/

/* HF: features of a move. HC: features of the position. H_DEPTHS: the quick, the normal and the longer look. */
const HF = 44;
const HC = 8;
const H_DEPTHS = [1, 3, 5];

/*
  Describes every legal move by HF numbers (F) and the position by HC numbers (C).
  R: the result of E.rank() with H_DEPTHS. ctx: {last, own, elo}; last and own are the previous moves of the opponent
  and of the player (0 if there are none).
*/
function humanFeatures(E, R, ctx) {
  const b = E.board;
  const us = E.side;
  const th = us ^ 1;
  const V = [0, 1, 3, 3.2, 5, 9, 20];
  const list = R.list;
  const n = list.length;
  const F = new Float32Array(n * HF);
  const wp = c => 1 / (1 + Math.pow(10, -c / 400));
  const D = (a, z) => Math.max(Math.abs((a >> 4) - (z >> 4)), Math.abs((a & 7) - (z & 7))) / 7;
  const up = us ? -16 : 16;
  const foePawn = us ? 1 : 9;
  const pawnHits = s => {
    const l = s + up - 1;
    const r = s + up + 1;
    return (!(l & 0x88) && b[l] === foePawn) || (!(r & 0x88) && b[r] === foePawn);
  };
  const top = [0, 1, 2].map(d => Math.max(...list.map(r => r.s[d])));
  const lt = ctx.last ? (ctx.last >> 7) & 127 : -1; // where the opponent's last move went
  const ot = ctx.own ? (ctx.own >> 7) & 127 : -1; // and the own last move, to and from
  const of = ctx.own ? ctx.own & 127 : -1;
  const lastCap = ctx.last ? (ctx.last >> 14) & 15 : 0;
  const chk = E.inCheck();
  const ph = Math.min(24, E.phase) / 24;
  const k = E.kingSq(us);
  const reach = (s, p, hit) => {
    const t = p & 7;
    const N =
      t === 2
        ? [31, 33, 14, 18, -31, -33, -14, -18]
        : t === 6 || t === 5
          ? [1, -1, 16, -16, 15, 17, -15, -17]
          : t === 4
            ? [1, -1, 16, -16]
            : t === 3
              ? [15, 17, -15, -17]
              : [(p >> 3 ? -16 : 16) - 1, (p >> 3 ? -16 : 16) + 1];
    for (const d of N) {
      let c = s + d;
      while (!(c & 0x88)) {
        if (b[c]) {
          hit(c, b[c]);
          break;
        }
        if (t === 1 || t === 2 || t === 6) break;
        c += d;
      }
    }
  };
  // The numbers in the comments are the positions in the feature list. The first nine come once for each look.
  list.forEach((r, i) => {
    const m = r.m;
    const a = m & 127;
    const z = (m >> 7) & 127;
    const cap = (m >> 14) & 7;
    const pr = (m >> 18) & 7;
    const fl = m >> 21;
    const p = b[a];
    const t = p & 7;
    const o = i * HF;
    const fr = us ? 7 - (a >> 4) : a >> 4;
    const tr = us ? 7 - (z >> 4) : z >> 4;
    let q = 0;
    const f = x => {
      F[o + q++] = x;
    };
    for (let d = 0; d < 3; d++) {
      f((wp(top[d]) - wp(r.s[d])) * 4); // 0/3/6 chance of winning given away
      f(Math.min(4, (top[d] - r.s[d]) / 100)); // 1/4/7 pawns given away
      f(r.s[d] === top[d] ? 1 : 0); // 2/5/8 best move
    }
    f(cap ? 1 : 0); // 9 takes something
    f(cap ? V[cap] / 5 : 0); // 10 value of what it takes
    f(cap && z === lt ? 1 : 0); // 11 takes the piece that just moved
    f(cap && z === lt && lastCap ? 1 : 0); // 12 takes back
    f(cap && V[cap] >= V[t] ? 1 : 0); // 13 takes something at least as valuable
    f(cap && !E.attacked(z, th) ? 1 : 0); // 14 takes something unprotected
    const hitBefore = E.attacked(a, th);
    const safeBefore = E.attacked(a, us);
    const byP = pawnHits(a);
    f(hitBefore && (!safeBefore || byP) && t > 1 ? 1 : 0); // 15 the piece was in danger
    f(hitBefore ? 1 : 0); // 16 the piece was attacked
    let byLast = 0;
    if (lt >= 0 && b[lt]) {
      reach(lt, b[lt], c => {
        if (c === a) byLast = 1;
      });
    }
    f(byLast && t > 1 ? 1 : 0); // 17 the last move attacked it
    f(pawnHits(z) && t > 1 ? 1 : 0); // 18 goes where a pawn can take it
    f(0); // 19 not used
    f(a === ot ? 1 : 0); // 20 moves the same piece again
    f(a === ot && z === of ? 1 : 0); // 21 and goes back to where it came from
    f(lt < 0 ? 0.5 : D(z, lt)); // 22 distance to the last move of the opponent
    f(lt < 0 ? 0.5 : D(a, lt)); // 23 the same, from where it starts
    f(ot < 0 ? 0.5 : D(z, ot)); // 24 distance to the own last move
    f(t > 1 && tr < fr ? 1 : 0); // 25 a piece goes backwards
    f(t > 1 && t < 6 && tr < fr - 2 ? 1 : 0); // 26 far backwards
    f(t > 1 && tr === fr ? 1 : 0); // 27 sideways
    f((t === 2 || t === 3) && fr === 0 ? 1 : 0); // 28 develops a knight or bishop
    f(t > 1 && t < 6 && tr === 0 && fr > 0 ? 1 : 0); // 29 back to the first rank
    f(t === 1 && Math.abs(tr - fr) === 2 ? 1 : 0); // 30 a pawn moves two squares
    f(t === 1 && D(a, k) < 0.3 ? 1 : 0); // 31 a pawn near the own king moves
    f(t === 6 && fl !== 2 && !chk ? ph : 0); // 32 the king moves early in the game, without need
    f(fl === 2 ? 1 : 0); // 33 castling
    f(pr === 5 ? 1 : 0); // 34 a new queen
    f(pr && pr !== 5 ? 1 : 0); // 35 another promotion
    f(t === 1 && tr >= 5 ? 1 : 0); // 36 a pawn gets close to promotion
    f(D(a, z)); // 37 length of the move
    if (!E.make(m)) {
      return;
    }
    let thr = 0;
    let big = 0;
    let def = 0;
    reach(z, b[z], (c, x) => {
      if (x >> 3 === th) {
        const v = V[x & 7];
        if ((x & 7) < 6 && (v > V[b[z] & 7] + 0.5 || !E.attacked(c, th))) {
          thr = 1;
          big = Math.max(big, v);
        }
      } else if ((x & 7) > 1 && (x & 7) < 6) {
        def = 1;
      }
    });
    const hang = E.attacked(z, th);
    const prot = E.attacked(z, us);
    f(E.inCheck() ? 1 : 0); // 38 gives check
    f(thr); // 39 attacks something worth taking
    f(big / 9); // 40 value of what it attacks
    f(hang && !prot && t !== 6 ? V[t] / 5 : 0); // 41 value of the piece, if it can be taken for nothing
    f(hang && prot ? 1 : 0); // 42 can be taken, but is protected
    f(def); // 43 protects an own piece
    E.unmake();
  });
  const best = top[2];
  const sorted = list.map(r => r.s[1]).sort((x, y) => y - x);
  const C = [
    (ctx.elo - 1500) / 400, // 0 level of the player
    ph, // 1 phase: 1 at the start, 0 in a pawn ending
    chk ? 1 : 0, // 2 in check
    Math.min(40, n) / 40, // 3 number of legal moves
    wp(best) - 0.5, // 4 chance of winning
    Math.min(1.5, (E.full - 1) / 40), // 5 move number
    Math.min(3, (sorted[0] - (sorted[1] === undefined ? sorted[0] - 300 : sorted[1])) / 100), // 6 how much better the best move is than the second
    (R.depth || 1) / 5 // 7 how deep the engine got
  ];
  return { F, C, n };
}

/* Which entry of the "from square to square" tables a move belongs to, always seen from the mover's side. */
function humanCell(b, m) {
  const a = m & 127;
  const z = (m >> 7) & 127;
  const p = b[a];
  const fl = p >> 3 ? 0x70 : 0;
  const s = x => {
    x ^= fl;
    return (x >> 4) * 8 + (x & 7);
  };
  return ((p & 7) - 1) * 4096 + s(a) * 64 + s(z);
}

/* Every entry that a piece could geometrically use, in a fixed order: the order in which the tables are stored. */
function humanCells() {
  const o = [];
  for (let t = 1; t <= 6; t++) {
    for (let a = 0; a < 64; a++) {
      for (let z = 0; z < 64; z++) {
        if (a === z) continue;
        const r = (z >> 3) - (a >> 3);
        const f = (z & 7) - (a & 7);
        const R = Math.abs(r);
        const F = Math.abs(f);
        const ar = a >> 3;
        if (
          t === 1
            ? ar > 0 && ar < 7 && ((r === 1 && F < 2) || (r === 2 && !F && ar === 1))
            : t === 2
              ? R * F === 2
              : t === 3
                ? R === F
                : t === 4
                  ? !R || !F
                  : t === 5
                    ? R === F || !R || !F
                    : (R < 2 && F < 2) || (a === 4 && (z === 2 || z === 6))
        ) {
          o.push((t - 1) * 4096 + a * 64 + z);
        }
      }
    }
  }
  return o;
}

/* Unpacks the model: three tables T and the weights W of a small network, stored as whole numbers with a scale. */
function humanLoad(M) {
  const raw = b64 => {
    const s = atob(b64);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  };
  const cells = humanCells();
  const T = [0, 1, 2].map(() => new Float32Array(24576));
  const u = new Int8Array(raw(M.table).buffer);
  cells.forEach((c, i) => {
    for (let k = 0; k < 3; k++) T[k][c] = u[i * 3 + k] * M.scale[k];
  });
  const w = new Int16Array(raw(M.net).buffer);
  const W = {};
  let o = 0;
  for (const [n, len, sc] of M.parts) {
    W[n] = Float32Array.from(w.subarray(o, o + len), x => x * sc);
    o += len;
  }
  return { T, W, h1: M.h1, h2: M.h2, time: M.time, quit: M.quit };
}

/*
  One number for each legal move; higher means that people play it more often.
  It is the sum of the tables (for the middlegame, for the endgame, and for the level of the player), a linear part,
  and the network.
*/
function humanScores(net, E, R, x) {
  const { T, W, h1, h2 } = net;
  const N = HF + HC;
  const C = x.C;
  const out = new Float64Array(x.n);
  const v = new Float32Array(N);
  const p = new Float32Array(h1);
  const q = new Float32Array(h2);
  for (let i = 0; i < x.n; i++) {
    const c = humanCell(E.board, R.list[i].m);
    let s = T[0][c] * C[1] + T[1][c] * (1 - C[1]) + T[2][c] * C[0] + W.cb[0];
    for (let k = 0; k < HF; k++) {
      v[k] = x.F[i * HF + k];
      s += v[k] * W.lin[k];
    }
    for (let k = 0; k < HC; k++) v[HF + k] = C[k];
    for (let a = 0; a < h1; a++) {
      let z = W.ab[a];
      for (let k = 0; k < N; k++) z += W.a[a * N + k] * v[k];
      p[a] = z > 0 ? z : 0;
    }
    for (let a = 0; a < h2; a++) {
      let z = W.bb[a];
      for (let k = 0; k < h1; k++) z += W.b[a * h1 + k] * p[k];
      q[a] = z > 0 ? z : 0;
    }
    for (let a = 0; a < h2; a++) s += W.c[a] * q[a];
    out[i] = s;
  }
  return out;
}

/*
  Draws a move the way a crowd of players at this level would, with a thinking time and the wish to resign.
  o: {elo, temp, beta, nodes, bias: {uci move: centipawns}, rand}. temp: above 1 is looser, below 1 more predictable.
  With beta set, the engine calculates properly, and natural-looking moves get a head start of up to a few pawns.
  Returns {m, score, best, secs, quit, p, ent}: the move, its score and the best one, seconds to think, chance of
  resigning, how likely the move was, and how open the choice was.
*/
function humanChoose(net, E, R, ctx, o) {
  const x = humanFeatures(E, R, { last: ctx.last, own: ctx.own, elo: o.elo });
  const s = humanScores(net, E, R, x);
  const z = new Float64Array(x.n);
  const extra = i => (o.bias && o.bias[E.uci(R.list[i].m)]) || 0;
  let mx = -1e9;
  let sum = 0;
  let k = 0;
  if (o.beta) {
    const bias = {};
    const top = Math.max(...s);
    for (let i = 0; i < x.n; i++) {
      bias[E.uci(R.list[i].m)] = Math.round(
        o.beta * ((s[i] - top) / o.temp - Math.log(-Math.log(o.rand() * 0.9998 + 0.0001))) + extra(i)
      );
    }
    const f = E.search({ nodes: o.nodes, time: 6000, bias });
    k = Math.max(
      0,
      R.list.findIndex(q => q.m === f.move)
    );
  }
  for (let i = 0; i < x.n; i++) {
    z[i] = (s[i] + extra(i) / 90) / o.temp;
    if (z[i] > mx) mx = z[i];
  }
  for (let i = 0; i < x.n; i++) {
    z[i] = Math.exp(z[i] - mx);
    if (z[i] < 0.02) z[i] = 0;
    sum += z[i];
  }
  let ent = 0;
  for (let i = 0; i < x.n; i++) if (z[i]) ent -= (z[i] / sum) * Math.log(z[i] / sum);
  if (!o.beta) {
    let r = o.rand() * sum;
    for (; k < x.n - 1; k++) {
      r -= z[k];
      if (r < 0) break;
    }
    while (k > 0 && !z[k]) k--;
  }
  const best = Math.max(...R.list.map(q => q.s[2]));
  const pick = R.list[k];
  const recap = x.F[k * HF + 12];
  const cap = x.F[k * HF + 9];
  let secs = 0;
  let quit = 0;
  if (net.time) {
    const t = net.time;
    const g = () => {
      let a = 0;
      for (let i = 0; i < 6; i++) a += o.rand();
      return (a - 3) * 1.414;
    };
    const f = [
      1,
      ent,
      Math.min(1, ctx.ply / 20),
      Math.min(1, ctx.ply / 80),
      recap,
      cap,
      x.C[2],
      x.C[3],
      x.C[0],
      Math.abs(x.C[4]) * 2
    ];
    let u = 0;
    f.forEach((v, i) => {
      u += v * t.w[i];
    });
    secs = Math.max(0.6, Math.exp(u + g() * t.sd) - 1);
  }
  if (net.quit && best < -200) {
    const t = net.quit;
    quit = 1 / (1 + Math.exp(-(t[0] + t[1] * Math.min(12, -best / 100) + t[2] * x.C[0] + t[3] * x.C[1])));
  }
  return { m: pick.m, score: pick.s[2], best, secs, quit, p: z[k] / sum, ent };
}
