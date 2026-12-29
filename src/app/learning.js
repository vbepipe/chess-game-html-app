/*
  Learning on this page: from real games, and through practice. The method is in core/coach.js.
  docs/LEARNING.md explains the whole loop.
*/

const coach = new Coach({ pool: gym, on: coachEvent });

/* training: a round is running. autoRound: it started by itself after a game. phase, liveNow: what to show about it.
   lastResult: a sentence about the last round. */
let training = false;
let autoRound = false;
let phase = null;
let liveNow = {};
let lastResult = '';

/* refilled: the stored games are back in the study material. learnedNow: real games that are already in it.
   run: number of the training session, so that a session that was thrown away can tell. */
let refilled = false;
let learnedNow = 0;
let run = 0;

/* The learning file was replaced: forget what belonged to the old one. */
const forget = () => {
  coach.buffer = [];
  refilled = false;
  learnedNow = 0;
  lastResult = '';
};

/* Studies a finished game. Resolves with a sentence about what was learned, or an empty text. */
async function learnFrom(g) {
  otherTab();
  g.willLearn = g.moves.length >= 10 && (g.mode !== 'two' || PREF.learnTwo);
  if (!g.willLearn) return '';
  const moves = g.moves.map(m => m.uci);
  const mine = B;
  const weight = g.mode === 'watch' ? 2 : 5;
  const res = g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5;
  let r = null;
  for (let n = 0; !r && n < 3; n++) {
    try {
      r = await gym.run('review', { start: g.start, moves, w: champ().w, nodes: 4000, res, weight });
    } catch (e) {
      if (e !== DROPPED) {
        console.error(e);
        return '';
      }
    }
    if (B !== mine) return '';
  }
  if (!r) return '';
  coach.remember([r.data]);
  learnedNow++;
  r.scores.forEach((s, i) => {
    if (i < g.scores.length - 1) g.scores[i] = s;
  });
  if (G === g) {
    setSky(g.scores[g.view]);
    drawStrip();
  }
  const X = ChessEngine(8);
  X.setFen(g.start);
  let slips = 0; // position memory: how did positions like these turn out for whoever chose them
  moves.forEach((u, i) => {
    const us = X.side;
    const sg = us ? -1 : 1;
    X.make(X.fromUci(u));
    const drop = ((r.scores[i] || 0) - (r.scores[i + 1] || 0)) * sg;
    const k = X.key();
    const pts = us ? 1 - res : res;
    const slip = drop > 90 && Math.abs(r.scores[i]) < 1200 ? Math.min(160, Math.round(drop * 0.6)) : 0;
    if (slip) slips++;
    const m = B.memory[k] || [0, 0, 0];
    B.memory[k] = [m[0] + 1, m[1] + pts, Math.max(m[2], slip)];
  });
  const ks = Object.keys(B.memory);
  if (ks.length > 20000) ks.slice(0, ks.length - 20000).forEach(k => delete B.memory[k]);
  B.totals.real++;
  B.games.push({
    d: g.date,
    w: g.P[0].name,
    b: g.P[1].name,
    r: g.result,
    s: g.start === E.START ? undefined : g.start,
    k: weight,
    m: moves.join(' ')
  });
  if (B.games.length > 300) B.games.shift();
  changed();
  const practise = PREF.study && !noWorkers;
  if (practise) startTraining(true);
  return (
    'Learned from ' +
    many(r.data.n, 'position') +
    (slips ? ' and noted ' + many(slips, 'mistake') + ' to avoid.' : '. No clear mistakes this time.') +
    (practise ? ' Now practising in the background.' : '')
  );
}

/* After a reload, puts the stored real games back into the study material. */
async function refill() {
  if (refilled) return;
  refilled = true;
  const mine = B;
  const w = champ().w;
  const old = B.games.slice(0, B.games.length - learnedNow).slice(-24);
  const both = g => /^Understudy/.test(g.w) && /^Understudy/.test(g.b);
  const rs = await Promise.all(
    old.map(g =>
      gym
        .run('review', {
          start: g.s || E.START,
          moves: g.m.split(' '),
          w,
          nodes: 2500,
          res: g.r === '1-0' ? 1 : g.r === '0-1' ? 0 : 0.5,
          weight: g.k || (both(g) ? 2 : 5)
        })
        .catch(() => null)
    )
  );
  if (B === mine) {
    coach.remember(
      rs
        .filter(Boolean)
        .map(r => r.data)
        .filter(d => d.n)
    );
  }
}

/* Positions from recent real games, for practice games to start from. */
function studyStarts() {
  const X = ChessEngine(8);
  const out = [];
  for (const g of B.games.slice(-12)) {
    X.setFen(g.s || X.START);
    const m = g.m.split(' ');
    m.slice(0, 26).forEach((u, i) => {
      const v = X.fromUci(u);
      if (v) X.make(v);
      if (i > 5 && i % 3 === 0 && !X.status()) out.push(X.getFen());
    });
  }
  return out;
}

/* Runs rounds until stopped, or a single smaller round after a real game (once). */
async function startTraining(once) {
  if (training) return;
  otherTab();
  training = true;
  autoRound = !!once;
  coach.stop = false;
  const mine = B;
  const me = ++run;
  const live = () => me === run && B === mine;
  drawTraining();
  try {
    await refill();
    if (!live()) return;
    Object.assign(
      coach,
      once
        ? { practiceGames: 120, trialPairs: 10, maxPairs: 100 }
        : { practiceGames: 200, trialPairs: 20, maxPairs: 150 }
    );
    do {
      const before = champ();
      const tops = [0, 1, 2].map(maxElo);
      const r = await coach.cycle(B, studyStarts());
      if (!live()) return;
      if (r.stopped) {
        changed(true);
        break;
      }
      const m = r.match;
      if (r.promoted) {
        const v = champ();
        lastResult = `Version ${v.id} takes over. It beat ${theVer(before)} by ${many(m.w, 'win')} to ${m.l}, with ${many(m.d, 'draw')}. Its best is now about ${ceiling(v)} Elo.`;
        for (const i of [0, 1, 2]) if (cfg.ver[i] === 'now' && cfg.elo[i] >= tops[i]) cfg.elo[i] = maxElo(i); // a rating left at the top stays at the top
        toast('Version ' + v.id + ' has taken over. Best rating now about ' + ceiling(v) + '.');
        Sound.play('learn');
        fx.confetti(50);
        if (G && G.ghost) G.P = makePlayers(G.mode, true);
      } else {
        lastResult = `The challenger scored ${many(m.w, 'win')}, ${many(m.d, 'draw')} and ${many(m.l, 'loss')} against ${theVer(before)}. That is not a clear win, so ${theVer(before)} stays.`;
      }
      if (r.settingsChanged) lastResult += ' It also changed how it studies.';
      changed();
    } while (!autoRound && !coach.stop);
  } catch (e) {
    if (e === DROPPED || !live()) return;
    console.error(e);
    lastResult = 'Training stopped because of an error. Everything learned up to the last round is kept.';
  }
  training = false;
  phase = null;
  coach.stop = false;
  drawPlates();
  drawTraining();
  refreshSetup();
}

/* hard: throw the round away, because the AI it was for is being replaced. */
function stopTraining(hard) {
  if (!training) return;
  coach.stop = true;
  if (hard) {
    run++;
    training = false;
    phase = null;
    gym.drop();
    return;
  }

  drawTraining();
  $('liveText').textContent = 'Finishing the games on the boards.';
}

/* Progress reports of the coach. */
function coachEvent(k, d) {
  if (k === 'phase') {
    phase = d.name;
    liveNow = { done: 0, total: d.total || 0 };
    drawLive();
    return;
  }
  if (d.line && d.line.length) minis.queue({ fen: d.fen, line: d.line });
  if (d.done) liveNow.done = d.done;
  if (d.total) liveNow.total = d.total;
  if (k === 'match') liveNow.wdl = d;
  if (k !== 'matchgame' || d.done % 3 === 0) drawLive();
}

/* Three little boards that replay games the AI has just played against itself. */
const minis = {
  q: [],
  b: [],
  /* Adds a game to show, if few are waiting. */
  queue(g) {
    if (this.q.length < 6) this.q.push(g);
    if (!this.on && !$('live').hidden && !document.hidden) this.run();
  },
  /* Plays the waiting games on the three boards, a move at a time, while training goes on and the tab is open. */
  run() {
    const host = $('minis');
    if (!host.children.length) {
      host.innerHTML = '<canvas width="200" height="200" role="img" aria-label="Practice game"></canvas>'.repeat(3);
      this.b = [...host.children].map(c => ({ c, g: null, i: 0, X: null }));
    }
    this.on = setInterval(
      () => {
        if ($('pTrain').hidden || !training) {
          clearInterval(this.on);
          this.on = 0;
          return;
        }
        for (const b of this.b) {
          if (!b.g || b.i >= b.g.line.length) {
            if (!this.q.length) continue;
            b.g = this.q.shift();
            b.i = 0;
            b.X = b.X || ChessEngine(6);
            b.X.setFen(b.g.fen);
          }
          const m = b.X.fromUci(b.g.line[b.i++]);
          if (m) b.X.make(m);
          this.paint(b, m);
        }
      },
      calm() ? 900 : 130
    );
  },
  /* Draws one little board. m: the move to highlight. */
  paint(b, m) {
    const g = b.c.getContext('2d');
    const q = 25;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const s = (7 - r) * 16 + f;
        g.fillStyle =
          m && (s === (m & 127) || s === ((m >> 7) & 127)) ? '#FFB52E' : (r + f) & 1 ? '#5BB3A8' : '#E6F4EC';
        g.fillRect(f * q, r * q, q, q);
        const p = b.X.board[s];
        if (p) {
          const c = sprite(p, 26);
          g.drawImage(c, f * q + q / 2 - 15, r * q + q / 2 - 15, 30, 30);
        }
      }
    }
  }
};
