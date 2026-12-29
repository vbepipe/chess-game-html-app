/*
  How a game ends: the result, the curtain, the result card, and playing again.
*/

/* Headline of the result card for every way a game can end. */
const ENDS = {
  checkmate: 'Checkmate',
  stalemate: 'Stalemate',
  material: 'Draw',
  repetition: 'Draw',
  fifty: 'Draw',
  resign: 'Resignation',
  agreed: 'Draw agreed'
};

/* The reason for a draw. */
const WHY = {
  stalemate: 'The side to move has no legal move',
  material: 'Neither side has enough pieces to give checkmate',
  repetition: 'The same position came up three times',
  fifty: 'Fifty moves passed without a capture or pawn move',
  agreed: 'Both sides agreed to stop'
};

/* Ends the game. st: how, a key of ENDS. by: who resigned (0 White, 1 Black). */
async function finish(st, by) {
  if (!G || G.result) return;
  const g = G;
  const my = token;
  const loser = st === 'checkmate' ? E.side : st === 'resign' ? by : -1;
  g.reason = st;
  g.result = loser < 0 ? '1/2-1/2' : loser ? '1-0' : '0-1';
  g.thinking = false;
  cover('');
  thinker.drop();
  judge.drop();
  clearTimeout(idleTimer);
  if (!atEnd()) goTo(g.moves.length); // the ending is shown on the final position
  stage.sel = -1;
  stage.targets = [];
  stage.hint = null;
  const i = g.moves.length;
  g.scores[i] = loser < 0 ? 0 : loser ? 30000 : -30000;
  setSky(g.scores[i]);
  drawAll();
  keep();
  if (loser >= 0) {
    stage.worried.clear();
    stage.pieces.forEach(p => {
      if (p.p >> 3 !== loser) stage.glad.add(p.s);
    });
    stage.topple(E.kingSq(loser));
  }
  const learned = learnFrom(g);
  const next = g.mode === 'watch' && cfg.again;
  const human = g.mode === 'ai' && !g.hide ? (g.P[0].me ? 0 : 1) : -1;
  const won = human >= 0 && loser === (human ^ 1);
  const lost = human >= 0 && loser === human;
  if (loser < 0) {
    Sound.play('draw');
    speak('draw', {}, true);
    mood('calm');
  } else {
    Sound.play(lost ? 'lose' : 'win');
    speak((human < 0 ? 'watchEnd' : won ? 'lose' : 'win') + (g.willLearn ? '' : human < 0 ? 'Off' : 'Short'), {}, true);
    if (human >= 0) {
      puppetTop.mood(won ? 'sad' : 'smug');
    } else {
      const w = puppetOf(loser ^ 1);
      const l = puppetOf(loser);
      if (l !== w) l && l.mood('sad');
      w && w.mood('glad');
    }
  }
  if (g.mode === 'watch') {
    series[loser < 0 ? 1 : loser ? 0 : 2]++;
    drawGame();
  }
  await wait(calm() ? 200 : 900);
  if (my !== token) return;
  if (loser >= 0 && !calm() && !next && !document.hidden) {
    document.body.classList.add('closed');
    await wait(820);
    if (my !== token) return;
    if (!lost) fx.confetti(170);
    document.body.classList.remove('closed');
    await wait(420);
    if (my !== token) return;
  }
  if (atEnd()) showBill(learned, loser, won);
}

/* The result card. learned: a promise with what the AI learned from the game. */
function showBill(learned, loser, won) {
  const n = Math.ceil(G.moves.length / 2);
  const side = ['White', 'Black'][loser ^ 1];
  const who = G.mode === 'ai' && !G.hide ? (won ? 'You win' : 'The AI wins') : side + ' wins';
  const my = token;
  const sub = loser < 0 ? WHY[G.reason] : who + (n ? ' in ' + many(n, 'move') : '');
  cover(
    `<div class="over"><div class="bill" role="dialog" aria-label="Game over"><h2>${ENDS[G.reason]}</h2><p class="sub">${esc(sub)}</p><p class="learn" id="billLearn">${G.willLearn ? 'The AI is studying this game.' : G.moves.length < 10 ? 'Too short to learn from.' : 'The AI does not learn from two-player games. You can change that in Settings.'}</p>${G.hide ? '<p class="sub" style="margin-bottom:8px">Which side was the AI?</p><div class="row" style="margin-bottom:12px"><button class="btn" data-guess="0">White</button><button class="btn" data-guess="1">Black</button></div>' : ''}<div class="row"><button class="btn go" data-c="again">Play again</button></div><div class="row" style="margin-top:9px"><button class="btn" id="bLook">Look back</button><button class="btn" id="bBillPgn">Download PGN</button></div></div></div>`
  );
  $('bLook').onclick = e => {
    cover('');
    toBoard(e);
  };
  $('bBillPgn').onclick = savePgn;
  if (G.willLearn) {
    learned.then(t => {
      const e = $('billLearn');
      if (e && my === token) {
        e.textContent = t || 'This game could not be studied.';
        if (t) Sound.play('learn');
      }
    });
  }
  // the next game of AI vs AI, but not if someone has gone to look back
  if (G.mode === 'watch' && cfg.again) {
    setTimeout(() => {
      if (my === token && cfg.again && $('bLook')) again(true);
    }, 3800);
  }
}

/* In a hidden game: the person guessed that side s was the AI. */
function guess(s) {
  if (!G || !G.hide || !G.result) return;
  const ai = G.P[0].ai ? 0 : 1;
  const p = G.P[ai];
  G.hide = false;
  cover('');
  toast(
    (s === ai ? 'Right. ' : 'Not this time. ') +
      ['White', 'Black'][ai] +
      ' was the AI, playing like ' +
      (p.style === 'human' ? 'a person' : 'an engine') +
      ' rated ' +
      p.elo +
      '.'
  );
  Sound.play(s === ai ? 'win' : 'lose');
  if (s === ai) fx.confetti(90);
  puppetTop.mood(s === ai ? 'shock' : 'smug');
  drawAll();
}

/* "Play again": the same kind of game from the same position.
   auto: AI vs AI goes on by itself, so leave the panel as it is. */
function again(auto) {
  const mode = G.mode;
  const start = G.start;
  if (mode !== 'watch') {
    newGame(mode === 'ai' ? { mode, start } : { mode, start, players: G.P.map(p => ({ name: p.name })) });
    return;
  }
  // the players are made afresh, so "Current" means the version in use now
  const swapped = cfg.again ? !G.swapped : G.swapped;
  const P = makePlayers(mode);
  const was = G.swapped ? G.P.slice().reverse() : G.P;
  if (P.some((p, i) => p.ver !== was[i].ver || p.elo !== was[i].elo || p.style !== was[i].style)) series = [0, 0, 0];
  else if (cfg.again) series.reverse();
  newGame({ mode, start, auto, swapped, players: swapped ? P.reverse() : P });
}
