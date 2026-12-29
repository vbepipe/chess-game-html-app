/*
  The flow of a game: start, move, undo, look back, and continue after a reload.

  G is the current game. E (core/engine.js) always holds the position after its last move.
  docs/ARCHITECTURE.md explains how a move travels through the functions below.
*/

/* E: the rules, and the position of the current game. PIECE: names of the pieces by type. */
const E = ChessEngine(8);
const PIECE = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

/* What is on the stage. AI vs AI uses both puppets, the other modes only the one at the top. */
const fx = new Fx($('fx'));
const stage = new Stage($('cv'), fx);
const puppetTop = new Puppet($('bustTop'), 0);
const puppetBottom = new Puppet($('bustBottom'), 1);

let G = null; // the current game; newGame() shows its fields
let token = 0; // counts up when a game is replaced or a move is taken back, so that work for the old state can tell
let busy = false; // a piece is on its way across the board
let ending = false; // the move being shown ends the game
let paused = false; // AI vs AI is paused
let down = null; // the piece being picked up with the pointer
let sure = 0; // timer: Resign was pressed once and waits for a second press
let idleTimer = 0; // the puppet remarks on a long silence
let lastTalk = 0; // when the puppet last spoke
let series = [0, 0, 0]; // AI vs AI: wins of the first player, draws, wins of the second

/* Starts a game, or shows the board behind the setup screen (ghost).
   opts: {mode, start, players, ghost, back (continue a stored game), auto (nobody pressed anything), hide, swapped} */
function newGame(opts) {
  opts = opts || {};
  token++;
  thinker.drop();
  judge.drop();
  clearTimeout(idleTimer);
  clearTimeout(sure);
  sure = 0;
  cover('');
  paused = busy = ending = false;
  down = null;
  stage.drag = null;
  stage.over = -1;
  document.body.classList.remove('closed');
  const mode = opts.mode || cfg.mode;
  const P = opts.players || makePlayers(mode, opts.ghost);
  G = {
    mode,
    start: opts.start || E.START,
    moves: [],
    P,
    result: '',
    reason: '',
    view: 0,
    scores: [0],
    saidOpening: '',
    date: Date.now(),
    ghost: !!opts.ghost,
    swapped: !!opts.swapped,
    tags: null,
    hide: opts.hide !== undefined ? opts.hide : !opts.players && mode === 'ai' && cfg.hide && !opts.ghost
  };
  E.setFen(G.start);
  G.fens = [E.getFen()];
  G.caps = [[]];
  stage.flip = mode === 'ai' && !G.hide && !!P[1].me;
  stage.set(E.board);
  clearMarks();
  setSky(0);
  mood('calm');
  if (!opts.ghost) {
    if (!opts.auto) showTab('Play');
    speak(opts.back ? 'back' : firstLine(), {}, true);
    if (!opts.back) Sound.wake();
  }

  drawAll();
  if (!opts.back) keep();
  if (!opts.ghost && !opts.back) nudge();
}

/* Takes all highlights off the board. */
function clearMarks() {
  Object.assign(stage, { sel: -1, targets: [], last: null, check: -1, hint: null, dead: -1, fell: 0, dirty: true });
  stage.worried.clear();
  stage.glad.clear();
}

/* atEnd: is the last position on the board, not an earlier one? humanTurn: may a person move a piece now? */
const atEnd = () => G.view === G.moves.length;
const turnPlayer = () => G.P[E.side];
const humanTurn = () => G && !G.result && !ending && atEnd() && !turnPlayer().ai;

/* sideOf(i): which side made move number i (0 for White). A game can start from a position with Black to move. */
const blackFirst = () => (G.start.split(' ')[1] === 'b' ? 1 : 0);
const sideOf = i => (i + blackFirst()) % 2;

/* How many moves a person has made in this game. */
const personMoves = () => G.moves.filter((m, i) => !G.P[sideOf(i)].ai).length;

/* For a button pressed while a piece is still on its way: puts the piece down first. */
function settled(f) {
  if (!busy) {
    f();
    return;
  }
  const my = token;
  stage.finish();
  setTimeout(() => {
    if (my === token) settled(f);
  }, 20);
}

/* On a phone the panel is below the board: brings the board back into view, with the puppet too if there is room. */
function showBoard() {
  if (innerWidth < 981) {
    ($('seatTop').offsetHeight + stage.px + 60 > innerHeight ? boardEl : $('stagecol')).scrollIntoView({
      behavior: calm() ? 'auto' : 'smooth'
    });
  }
}

/* Keeps the unfinished game in this browser, so closing the page doesn't lose it. */
function keep() {
  if (!G || G.ghost) return;
  if (G.result || !G.moves.length) {
    store.set('game', null);
    return;
  }
  store.set('game', {
    mode: G.mode,
    start: G.start,
    m: G.moves.map(m => m.uci),
    sc: G.scores,
    d: G.date,
    sw: G.swapped,
    tags: G.tags,
    P: G.P.map(p => ({
      me: p.me,
      ai: p.ai,
      elo: p.elo,
      name: p.name,
      style: p.style,
      v: p.ai ? (p.ver === HEAD ? 'head' : p.ver === champ() ? 'now' : p.ver.id) : 0
    })),
    flip: stage.flip,
    hide: G.hide
  });
}

/* Can this stored game be continued? It may be damaged, or come from another version of the page. */
const intact = g =>
  g.P.length === 2 &&
  g.P.filter(p => p.ai).length === { ai: 1, two: 0, watch: 2 }[g.mode] &&
  g.P.every(p => typeof p.name === 'string' && (!p.ai || p.elo > 0)) &&
  !E.setFen(g.start);

/* Continues a stored game. */
function resume(g) {
  try {
    if (!intact(g)) throw new Error('The stored game is damaged.');
    newGame({
      players: g.P.map(p => (p.ai ? { ...p, ver: versionOf(p.v) } : p)),
      mode: g.mode,
      start: g.start,
      hide: !!g.hide,
      swapped: g.sw,
      back: true
    });
    for (const u of g.m) {
      const m = E.fromUci(u);
      if (!m) break;
      record(m);
    }
    if (Array.isArray(g.sc) && g.sc.length === G.scores.length && g.sc.every(x => typeof x === 'number')) {
      G.scores = g.sc;
    }
    if (g.d) G.date = g.d;
    G.tags = g.tags || null;
    stage.flip = !!g.flip;
    paused = g.mode === 'watch';
    G.view = -1;
    keep();
    const st = E.status();
    goTo(G.moves.length);
    if (st) finish(st);
    else judgeNow();
  } catch (e) {
    console.error(e);
    store.set('game', null);
    newGame({ ghost: true });
  }
}

/* Adds a legal move to the record of the game. */
function record(m) {
  const cap = (m >> 14) & 15;
  const c = G.caps[G.caps.length - 1].slice();
  if (cap) c.push(cap);
  G.moves.push({ m, uci: E.uci(m), san: E.san(m) });
  E.make(m);
  G.fens.push(E.getFen());
  G.caps.push(c);
  G.scores.push(G.scores[G.scores.length - 1]);
}

/* Plays a legal move: records it, moves the piece, and then ends the game or lets the next player move.
   m: the move as the engine writes it. how: {dropped} if the piece was dragged there. */
function commit(m, how) {
  const from = m & 127;
  const to = (m >> 7) & 127;
  const cap = (m >> 14) & 15;
  const pr = (m >> 18) & 7;
  const fl = m >> 21;
  const us = E.side;
  const mover = G.P[us];
  if (G.ghost) {
    G.ghost = false;
    if (G.mode === 'ai' && cfg.hide) G.hide = true;
    Sound.wake();
    speak(firstLine(), {}, true);
  }

  clearTimeout(idleTimer);
  record(m);
  G.view = G.moves.length;
  stage.sel = -1;
  stage.targets = [];
  stage.hint = null;
  stage.check = -1;
  stage.glad.clear();
  stage.last = [from, to];
  const st = E.status();
  const chk = E.inCheck() ? E.kingSq(E.side) : -1;
  const my = token;
  const n = G.moves.length;
  const san = G.moves[n - 1].san;
  ending = !!st;
  const mv = {
    from,
    to,
    capSq: cap ? (fl === 1 ? to + (us ? 16 : -16) : to) : -1,
    promo: pr ? pr | (us << 3) : 0,
    rook: fl === 2 ? (to > from ? [from + 3, from + 1] : [from - 4, from - 1]) : null,
    dropped: how && how.dropped,
    pace: G.mode === 'watch' ? [1.25, 1, 0.5][cfg.speed] : 1
  };
  busy = true;
  stage.move(mv, () => {
    if (my !== token) return;
    Sound.play(pr ? 'promote' : cap ? 'capture' : fl === 2 ? 'castle' : 'move');
    if (chk >= 0 && st !== 'checkmate') Sound.play('check');
    if (n !== G.moves.length) return; // the next move is already being made
    stage.check = chk;
    if (cap) {
      stage.glad.add(to);
      setTimeout(() => {
        stage.glad.delete(to);
        stage.dirty = true;
      }, 1300);
    }
    react();
  });
  $('say').textContent = (us ? 'Black' : 'White') + ' played ' + san;
  talk(m, mover, chk >= 0, fl);
  drawGame();
  keep();
  stage.wait().then(async () => {
    if (my !== token) return;
    busy = false;
    if (st) {
      finish(st);
      return;
    }
    judgeNow();
    await wait(G.mode === 'watch' ? [900, 260, 0][cfg.speed] : 120);
    if (my === token) nudge();
  });
}

/* Starts the AI if it is its turn. */
function nudge() {
  if (!G || G.result || ending || busy || paused || !atEnd() || G.thinking) return;
  const p = turnPlayer();
  clearTimeout(idleTimer);
  if (p.ai) {
    aiMove(p);
  } else if (G.mode === 'ai' && !G.hide) {
    idleTimer = setTimeout(() => {
      if (humanTurn()) speak('idle');
    }, 45000);
  }
}

/* The AI chooses a move and plays it. p: the player whose turn it is. */
async function aiMove(p) {
  const my = token;
  const g = G;
  const t0 = performance.now();
  const like = p.style === 'human';
  const gone = () => my !== token || !!g.result;
  g.thinking = true;
  const bias = {};
  const regret = new Set();
  for (const m of E.legal()) {
    // experience from earlier real games, plus a little variety early on
    const u = E.uci(m);
    E.make(m);
    const mem = B.memory[E.key()];
    E.unmake();
    let b = 0;
    if (mem) {
      const k = Math.min(mem[0], 4);
      const avg = mem[1] / mem[0];
      b = (avg - 0.5) * 2 * k * (avg < 0.5 ? 22 : 9) - mem[2];
      if (b < -35) regret.add(u);
    }
    if (g.moves.length < 12 && !like) b += (Math.random() - 0.5) * 26;
    if (b) bias[u] = Math.round(b);
  }
  const pup = g.hide ? null : puppetOf(E.side);
  pup && pup.mood('think');
  let r;
  const job = {
    start: g.start,
    moves: g.moves.map(x => x.uci),
    w: p.ver.w,
    wid: p.ver === HEAD ? 'head' : p.ver.id + ':' + p.ver.date,
    bias
  };
  try {
    if (like) {
      const st = humanStyle(p.elo, p.ver);
      const bm =
        g.start === E.START
          ? bookMove(
              E,
              g.moves.map(x => x.san),
              st.elo,
              bias
            )
          : 0;
      r = bm
        ? { move: E.uci(bm), secs: 0.8 + Math.random() * Math.random() * 6, quit: 0 }
        : await thinker.run('human', { ...job, nodes: 25000, style: st });
    } else {
      const h = handicap(p.elo, p.ver);
      r = await thinker.run('think', { ...job, nodes: h.nodes, noise: h.noise });
    }
  } catch (e) {
    if (e === DROPPED || gone()) return;
    g.thinking = false;
    toast('The AI could not finish its move. Undo or start a new game.');
    console.error(e);
    return;
  }
  if (gone()) return;
  const pace =
    g.mode === 'watch'
      ? [900, 420, 60][cfg.speed]
      : like
        ? (cfg.pause === 'natural' ? clamp(r.secs, 0.7, 75) : clamp(r.secs * 0.25, 0.5, 7)) * 1000
        : 520 + Math.random() * 380;
  const gap = pace - (performance.now() - t0);
  if (gap > 0) await wait(gap);
  while (!gone() && (paused || !atEnd())) await wait(100); // hold the move while the game is paused, or while someone is looking back
  if (gone()) return;
  g.thinking = false;
  pup && pup.mood('calm');
  if (like && r.quit && g.moves.length > 16 && Math.random() < r.quit) {
    finish('resign', E.side);
    return;
  }
  if (regret.size && !regret.has(r.move) && g.mode === 'ai' && !g.hide) speak('memory', {}, true);
  const m = E.fromUci(r.move);
  if (m) commit(m);
}

/* Shows the position after move number i, to look back or return. */
function goTo(i) {
  if (busy) {
    settled(() => goTo(i));
    return;
  }
  i = clamp(i, 0, G.moves.length);
  if (i === G.view) return;
  G.view = i;
  cover('');
  const X = ChessEngine(6);
  X.setFen(G.fens[i]);
  stage.set(X.board);
  clearMarks();
  if (i) {
    const m = G.moves[i - 1].m;
    stage.last = [m & 127, (m >> 7) & 127];
    if (X.inCheck()) stage.check = X.kingSq(X.side);
  }
  if (atEnd()) react();
  setSky(G.scores[i]);
  drawGame();
  if (atEnd()) nudge();
}
