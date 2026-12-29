/*
  The jobs that run off the main thread. The page starts workers with this function, and pool.js in tools/ does the
  same in Node.
  A message {id, type, job} calls jobs[type](id, job). The answer is {id, done, r} with the result or {id, done,
  err}, after any number of progress reports {id, ev}. docs/ARCHITECTURE.md lists the jobs.
  ctx: {post(message), on(handler)}.
*/
function workerMain(ctx, ChessEngine) {
  /* E: a small engine for quick games. big: one with more memory for real moves, made when it is first needed. */
  const E = ChessEngine(16);
  let big = null;

  /* sig: the chance of winning that belongs to a score in centipawns. */
  const K = Math.LN10 / 400;
  const sig = x => 1 / (1 + Math.exp(-K * x));

  /* A random generator with its own seed, so that a job can be repeated exactly. */
  function rng(s) {
    s = s | 0 || 1;
    return () => {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      return (s >>> 0) / 4294967296;
    };
  }
  const say = (id, ev) => ctx.post({ id, ev });

  /*
    A roughly level position to start a practice game from, reached by random moves. starts: positions from real
    games, used in 3 of 10 games.
  */
  function opening(R, plies, starts) {
    for (let t = 0; t < 60; t++) {
      E.setFen(starts && starts.length && R() < 0.3 ? starts[(R() * starts.length) | 0] : E.START);
      const n = plies + ((R() * 3) | 0);
      let ok = true;
      for (let i = 0; i < n; i++) {
        const l = E.legal();
        if (!l.length) {
          ok = false;
          break;
        }
        E.make(l[(R() * l.length) | 0]);
      }
      if (!ok || E.status()) continue;
      const s = E.search({ nodes: 1500, rand: R });
      if (Math.abs(s.score) < 140) return E.getFen();
    }
    return E.START;
  }

  /*
    Collects the positions of a game as study material, in compact arrays: for each position its features, its phase,
    its score, and whether it is quiet enough to learn from.
  */
  function sampler() {
    const s = { v: [], w: [], ph: [], off: [0], idx: [], val: [] };
    return {
      /* Features are read at the quiet end of the expected line. */
      add(pv, whiteScore) {
        let k = 0;
        for (const m of pv) {
          if (!E.make(m)) break;
          k++;
        }
        E.evaluate();
        const use = !E.scaled && !E.inCheck() && Math.abs(whiteScore) < 1500;
        if (use) {
          const t = E.trace();
          for (let i = 0; i < t.idx.length; i++) {
            s.idx.push(t.idx[i]);
            s.val.push(t.val[i]);
          }
          s.ph.push(t.ph);
        } else {
          s.ph.push(0);
        }
        while (k--) E.unmake();
        s.off.push(s.idx.length);
        s.w.push(use ? 1 : 0);
        s.v.push(sig(whiteScore));
      },
      done(res, weight) {
        return {
          n: s.v.length,
          res,
          weight,
          v: Float32Array.from(s.v),
          w: Uint8Array.from(s.w),
          ph: Uint8Array.from(s.ph),
          off: Uint32Array.from(s.off),
          idx: Uint16Array.from(s.idx),
          val: Int8Array.from(s.val)
        };
      }
    };
  }

  /* One quick game between two sets of weights. Returns the result for White, and the study material if keep is set. */
  function play(fen, wW, wB, nodes, R, keep, show) {
    E.setFen(fen);
    const same = wW === wB;
    if (same) E.setWeights(wW);
    let win = 0;
    let plies = 0;
    let st = '';
    const S = keep ? sampler() : null;
    const line = [];
    while (!(st = E.status()) && plies < 260) {
      const s = E.side;
      if (!same) E.setWeights(s ? wB : wW);
      const r = E.search({ nodes: nodes * (0.8 + R() * 0.4), rand: R, noise: plies < 12 ? 6 : 0 });
      const ws = s ? -r.score : r.score;
      if (S) S.add(r.pv, ws);
      win = Math.abs(ws) > 900 ? (Math.sign(win) === Math.sign(ws) ? win + Math.sign(ws) : Math.sign(ws)) : 0;
      if (show) line.push(E.uci(r.move));
      E.make(r.move);
      plies++;
      if (Math.abs(win) >= 6) break;
    }
    const res = st === 'checkmate' ? (E.side ? 1 : 0) : Math.abs(win) >= 6 ? (win > 0 ? 1 : 0) : 0.5;
    return { res, plies, data: S && S.done(res, 1), line, end: E.getFen() };
  }

  let net = null;

  /* The large engine, set to the position of a real game, with the weights of the version that plays. */
  function ready(j) {
    if (!big) big = ChessEngine(19);
    if (j.wid !== big.wid) {
      big.setWeights(j.w);
      big.wid = j.wid;
    }
    big.setFen(j.start || big.START);
    j.hist = [];
    for (const u of j.moves) {
      const m = big.fromUci(u);
      j.hist.push(m);
      big.make(m);
    }
    return big;
  }
  const jobs = {
    /* Games of the AI against itself and older versions, as study material. */
    practice(id, j) {
      const R = rng(j.seed);
      const out = [];
      for (let g = 0; g < j.games; g++) {
        E.setWeights(j.pool[0]);
        const fen = opening(R, j.plies, j.starts);
        const a = j.pool[(R() * j.pool.length) | 0];
        const b = R() < 0.5 ? a : j.pool[(R() * j.pool.length) | 0];
        const r = play(fen, a, b, j.nodes, R, true, j.show);
        out.push(r.data);
        say(id, { game: 1, res: r.res, fen, line: r.line });
      }
      return out;
    },

    /* Two versions play pairs of games: the same opening twice, with colours swapped. */
    match(id, j) {
      const R = rng(j.seed);
      let w = 0;
      let d = 0;
      let l = 0;
      for (let g = 0; g < j.pairs; g++) {
        E.setWeights(g & 1 ? j.a : j.b);
        const fen = opening(R, 5);
        for (let c = 0; c < 2; c++) {
          const r = play(fen, c ? j.b : j.a, c ? j.a : j.b, j.nodes, R, false, j.show);
          const s = c ? 1 - r.res : r.res;
          if (s === 1) w++;
          else if (s) d++;
          else l++;
          say(id, { game: 1, s, fen, line: r.line });
        }
      }
      return { w, d, l };
    },

    /*
      Improves weights with the positions of many games, by temporal-difference learning: the judgement of a position
      should agree with what the game showed later. set.lambda says how much the final result counts, compared with
      the judgements in between. The steps are made with Adam.
    */
    study(id, j) {
      const NW = E.NW;
      const w = Float64Array.from(j.w);
      const m = new Float64Array(NW);
      const v = new Float64Array(NW);
      const g = new Float64Array(NW);
      const av = new Float64Array(NW);
      const R = rng(j.seed);
      const set = j.set;
      const pos = [];
      j.data.forEach((G, gi) => {
        const T = new Float32Array(G.n);
        let ret = G.res;
        let nx = G.res;
        for (let t = G.n - 1; t >= 0; t--) {
          ret = (1 - set.lambda) * nx + set.lambda * ret;
          T[t] = ret;
          nx = G.v[t];
        }
        G.T = T;
        for (let t = 0; t < G.n; t++) if (G.w[t]) pos.push(gi, t);
      });
      const n = pos.length / 2;
      const B = 200;
      if (!n) return { w: Array.from(w) };
      let step = 0;
      const steps = Math.min(j.maxSteps || 2000, Math.max(1, Math.ceil((n * j.epochs) / B)));
      for (; step < steps; step++) {
        g.fill(0);
        let gw = 0;
        for (let b = 0; b < B; b++) {
          const k = ((R() * n) | 0) * 2;
          const G = j.data[pos[k]];
          const t = pos[k + 1];
          const ph = G.ph[t] / 24;
          const qh = 1 - ph;
          let e = 0;
          for (let i = G.off[t]; i < G.off[t + 1]; i++) {
            const x = G.idx[i] * 2;
            const c = G.val[i];
            e += c * (w[x] * ph + w[x + 1] * qh);
          }
          const p = sig(e);
          const err = (p - G.T[t]) * G.weight;
          gw += G.weight;
          for (let i = G.off[t]; i < G.off[t + 1]; i++) {
            const x = G.idx[i] * 2;
            const c = G.val[i] * err;
            g[x] += c * ph;
            g[x + 1] += c * qh;
          }
        }
        const t = step + 1;
        const a = ((set.lr * Math.sqrt(1 - 0.999 ** t)) / (1 - 0.9 ** t)) * (1 - (0.7 * step) / steps);
        for (let i = 0; i < NW; i++) {
          const d = g[i] / gw + (i >= 10 ? set.decay * 1e-6 * w[i] : 0);
          m[i] = 0.9 * m[i] + 0.1 * d;
          v[i] = 0.999 * v[i] + 0.001 * d * d;
          if (i !== 0) w[i] -= (a * m[i]) / (Math.sqrt(v[i]) + (j.eps || 2e-4));
        }
        if (step >= steps >> 1) for (let i = 0; i < NW; i++) av[i] += w[i];
      }
      // the average of the second half is steadier than the last step
      const na = steps - (steps >> 1);
      for (let i = 0; i < NW; i++) w[i] = av[i] / na;
      w[0] = Math.min(130, Math.max(70, w[0]));
      return { w: Array.from(w, x => Math.round(x * 10) / 10) };
    },

    /* Goes through a real game: scores every position, and turns the game into study material. */
    review(id, j) {
      E.setWeights(j.w);
      E.setFen(j.start || E.START);
      const S = sampler();
      const scores = [];
      for (let i = 0; ; i++) {
        const st = E.status();
        if (st || i >= j.moves.length) {
          if (st) {
            scores.push(st === 'checkmate' ? (E.side ? 30000 : -30000) : 0);
            break;
          }
        }
        const r = E.search({ nodes: j.nodes, depth: 20 });
        const ws = E.side ? -r.score : r.score;
        scores.push(ws);
        S.add(r.pv, ws);
        if (i >= j.moves.length) break;
        const m = E.fromUci(j.moves[i]);
        if (!m) break;
        E.make(m);
      }
      return { data: S.done(j.res, j.weight), scores };
    },

    /* A move chosen the way people choose, see human.js. */
    human(id, j) {
      const G = ready(j);
      const h = j.hist;
      const r = G.rank({ depths: H_DEPTHS, nodes: j.nodes, time: 5000 });
      if (!r.list.length) return { move: '' };
      if (!net) net = humanLoad(HUMAN);
      const c = humanChoose(
        net,
        G,
        r,
        { last: h[h.length - 1] || 0, own: h[h.length - 2] || 0, ply: j.moves.length },
        { ...j.style, bias: j.bias, rand: Math.random }
      );
      return {
        move: G.uci(c.m),
        score: G.side ? -c.score : c.score,
        secs: c.secs,
        quit: c.quit,
        p: c.p,
        depth: r.depth
      };
    },

    /* A move chosen by calculation. Also used to judge a position and for hints. */
    think(id, j) {
      const G = ready(j);
      const r = G.search({ nodes: j.nodes, time: 8000, noise: j.noise, bias: j.bias });
      return { move: r.move ? G.uci(r.move) : '', score: G.side ? -r.score : r.score, depth: r.depth };
    }
  };
  ctx.on(msg => {
    let r;
    let err;
    try {
      r = jobs[msg.type](msg.id, msg.job);
    } catch (e) {
      err = String((e && e.stack) || e);
    }
    ctx.post({ id: msg.id, done: 1, r, err });
  });
}
