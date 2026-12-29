/*
  Coach: the self-improvement loop. One round (cycle) goes like this:

    practise   the AI plays quick games against itself and older versions
    study      two students learn from the same games; one uses the current study settings, one slightly changed ones
    trial      the students play each other; if the changed settings win, they are kept
    match      the better student challenges the current version, and takes over only if it clearly wins

  The coach only decides what to do. The work is done by the jobs in jobs.js, through a pool with run(type, job, ev).
  docs/LEARNING.md explains the method and the numbers.
*/

/*
  The study settings a new AI starts with. lr: size of each adjustment. lambda: trust in the final result over its
  own judgement. decay: pull towards simple ideas. plies: random moves before a practice game starts.
*/
const STUDY0 = { lr: 1.5, lambda: 0.8, decay: 8, plies: 5 };

/* The limits within which the AI may change its study settings. */
const STUDY_RANGE = { lr: [0.2, 6], lambda: [0.2, 1], decay: [0.1, 60], plies: [2, 12] };

/* o: {pool, on(event, details), and any of the numbers below}. */
class Coach {
  constructor(o) {
    Object.assign(
      this,
      { nodes: 700, practiceGames: 200, trialPairs: 20, maxPairs: 150, buffer: [], bufferMax: 800, on() {} },
      o
    );
    this.stop = false;
  }

  /* The Elo difference that belongs to a score between 0 and 1. */
  static elo(s) {
    s = Math.min(0.99, Math.max(0.01, s));
    return -400 * Math.log10(1 / s - 1);
  }

  /*
    Sequential test: how strongly do these results support "e1 Elo better" over "e0 Elo better"? Above 2.94 it is yes
    and below -2.94 no, each with a 5% risk of being wrong.
  */
  static llr(w, d, l, e0, e1) {
    const n = w + d + l;
    if (n < 40) return 0;
    const s = (w + d / 2) / n;
    const v = Math.max(0.12, (w * (1 - s) ** 2 + d * (0.5 - s) ** 2 + l * s * s) / n);
    const P = e => 1 / (1 + 10 ** (-e / 400));
    const a = P(e0);
    const b = P(e1);
    return (n * (b - a) * (2 * s - a - b)) / (2 * v);
  }

  /* A seed for a random generator. Never 0. */
  seed() {
    return (Math.random() * 2 ** 31) | 0 || 1;
  }

  /* Slightly changed study settings. */
  mutate(s) {
    const o = {};
    for (const k in STUDY0) {
      const [a, b] = STUDY_RANGE[k];
      const g = (Math.random() + Math.random() + Math.random() - 1.5) * 0.9;
      let x = k === 'lambda' ? s[k] + g * 0.35 : s[k] * Math.exp(g);
      x = Math.min(b, Math.max(a, x));
      o[k] = k === 'plies' ? Math.round(x) : Math.round(x * 1000) / 1000;
    }
    return o;
  }

  /*
    Hands jobs out one at a time, so that a stop, or a real game to study, never waits behind a long queue. Returns
    the results that were finished.
  */
  async fan(type, jobs, ev) {
    const out = [];
    let i = 0;
    const lane = async () => {
      while (i < jobs.length && !this.stop) {
        const k = i++;
        out[k] = await this.pool.run(type, jobs[k], ev);
      }
    };
    await Promise.all(Array.from({ length: Math.min(this.pool.size, jobs.length) }, lane));
    return out.filter(Boolean);
  }

  /* A match between two sets of weights. With test set, it ends as soon as there is a verdict. */
  async versus(a, b, maxPairs, ev, test) {
    const t = { w: 0, d: 0, l: 0 };
    const N = this.pool.size;
    const per = 3;
    let pairs = 0;
    let llr = 0;
    while (pairs < maxPairs && !this.stop) {
      const js = [];
      for (let i = 0; i < N && pairs < maxPairs; i++) {
        const p = Math.min(per, maxPairs - pairs);
        pairs += p;
        js.push({ a, b, pairs: p, nodes: this.nodes, seed: this.seed(), show: 1 });
      }
      const rs = await this.fan('match', js, ev);
      for (const r of rs) {
        t.w += r.w;
        t.d += r.d;
        t.l += r.l;
      }
      if (test) {
        llr = Coach.llr(t.w, t.d, t.l, 0, 30);
        this.on('match', { ...t, llr, max: maxPairs * 2 });
        if (llr > 2.94 || llr < -2.94) break;
      }
    }
    t.n = t.w + t.d + t.l;
    t.s = t.n ? (t.w + t.d / 2) / t.n : 0.5;
    t.llr = llr;
    return t;
  }

  /*
    Adds games to the study material. When there are too many, the oldest practice games go first and real games
    last.
  */
  remember(data, max) {
    this.buffer.push(...data);
    while (this.buffer.length > (max || this.bufferMax)) {
      const i = this.buffer.findIndex(g => g.weight <= 1);
      this.buffer.splice(i < 0 ? 0 : i, 1);
    }
  }

  /*
    One round of self-improvement. B is the learning file, and is changed. starts: positions from real games. Returns
    what happened, or {stopped: 1}.
  */
  async cycle(B, starts) {
    const champ = B.versions[B.champion];
    const ch = B.challenger;
    if (!ch.w) ch.w = champ.w.slice();
    const N = this.pool.size;
    const G = this.practiceGames;
    let done = 0;
    const olds = B.versions
      .filter((v, i) => i !== B.champion)
      .slice(-4)
      .map(v => v.w);
    const pool = [ch.w, champ.w, ch.w, champ.w];
    if (olds.length) pool.push(olds[(Math.random() * olds.length) | 0]);
    this.on('phase', { name: 'practice', total: G });
    const per = Math.min(6, Math.max(1, Math.ceil(G / (N * 4))));
    const js = [];
    for (let g = 0; g < G; g += per) {
      js.push({
        pool,
        games: Math.min(per, G - g),
        nodes: B.depth,
        plies: B.study.plies,
        starts,
        seed: this.seed(),
        show: 1
      });
    }
    const rs = await this.fan('practice', js, e => {
      if (e.game) {
        done++;
        B.totals.practice++;
        this.on('practice', { done, total: G, ...e });
      }
    });
    rs.forEach(r => this.remember(r));
    if (this.stop) return { stopped: 1 };
    this.on('phase', { name: 'study' });
    const setA = B.study;
    const setB = this.mutate(setA);
    const ep = 8;
    const [a, b] = await this.fan(
      'study',
      [setA, setB].map(set => ({ w: ch.w, data: this.buffer, set, epochs: ep, seed: this.seed() }))
    );
    if (this.stop) return { stopped: 1 };
    this.on('phase', { name: 'trial', total: this.trialPairs * 2, a: setA, b: setB });
    done = 0;
    const tr = await this.versus(b.w, a.w, this.trialPairs, e => {
      if (e.game) {
        done++;
        B.totals.match++;
        this.on('trial', { done, total: this.trialPairs * 2, ...e });
      }
    });
    if (this.stop) return { stopped: 1 };
    const bWins = tr.s > 0.53;
    if (bWins) {
      B.study = setB;
      B.studyLog.push({ ...setB, cycle: B.totals.cycles + 1, s: Math.round(tr.s * 100) });
      if (B.studyLog.length > 60) B.studyLog.shift();
    }
    ch.w = (tr.s > 0.5 ? b : a).w;
    this.on('phase', { name: 'match', total: this.maxPairs * 2 });
    done = 0;
    // small gains need more games to prove
    const longer = Math.round(this.maxPairs * (1 + 0.4 * Math.min(4, ch.fails || 0)));
    const mt = await this.versus(
      ch.w,
      champ.w,
      longer,
      e => {
        if (e.game) {
          done++;
          B.totals.match++;
          this.on('matchgame', { done, ...e });
        }
      },
      true
    );
    // stopped before there was a verdict: neither a win nor a failure
    if (this.stop && Math.abs(mt.llr) <= 2.94) return { stopped: 1 };
    B.totals.cycles++;
    const out = { trial: tr, match: mt, settingsChanged: bWins, promoted: false };
    if (mt.llr > 2.94) {
      const gain = Coach.elo(mt.s);
      out.promoted = true;
      out.gain = gain;
      B.versions.push({
        id: B.versions[B.versions.length - 1].id + 1,
        w: ch.w.slice(),
        raw: Math.round(((champ.raw || 0) + gain) * 10) / 10,
        date: Date.now(),
        games: B.totals.practice + B.totals.real,
        match: { w: mt.w, d: mt.d, l: mt.l }
      });
      B.champion = B.versions.length - 1;
      ch.fails = 0;
      // games by a much weaker self teach old habits, so forget some of them
      this.remember([], (this.bufferMax * 0.4) | 0);
      // keep the first one and the latest 39
      if (B.versions.length > 40) {
        B.versions.splice(1, 1);
        B.champion = B.versions.length - 1;
      }
    } else {
      ch.fails = (ch.fails || 0) + 1;
      // stuck: practise with more thought per move
      if (ch.fails % 3 === 0) B.depth = Math.min(3000, Math.round(B.depth * 1.4));
      if (mt.llr < -2.94 || ch.fails > 5) {
        ch.w = champ.w.slice();
        ch.fails = 0;
        out.reset = true;
      }
    }
    return out;
  }
}
