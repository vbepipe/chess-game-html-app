/*
  What the buttons do.
*/

/* When Resign was pressed, so that a double click does not count as a confirmation. */
let askedAt = -1e9;

/* The buttons below the list of moves. The key is the data-c of the button. */
const ACT = {
  /* Against the AI: your last move, and its reply if it has made one. */
  undo() {
    if (G.result) return;
    const vsAi = G.mode === 'ai';
    if (vsAi ? !personMoves() : !G.moves.length) return;
    let n = vsAi && !turnPlayer().ai ? 2 : 1; // against the AI: your last move, and its reply if it has made one
    token++;
    thinker.drop();
    judge.drop();
    G.thinking = false;
    while (n--) {
      E.unmake();
      G.moves.pop();
      G.fens.pop();
      G.caps.pop();
      G.scores.pop();
    }
    G.view = -1;
    mood('calm');
    goTo(G.moves.length);
    speak('undo');
    keep();
  },
  /* Lets the strongest version at hand look for a move, and shows it as an arrow. */
  async hint() {
    if (!humanTurn()) return;
    const my = token;
    const i = G.moves.length;
    const v = strength(champ()) >= strength(HEAD) ? champ() : HEAD;
    judge.drop();
    const b = $('controls').querySelector('[data-c=hint]');
    if (b) b.disabled = true;
    let r = null;
    try {
      r = await judge.run('think', {
        start: G.start,
        moves: G.moves.map(x => x.uci),
        w: v.w,
        wid: v === HEAD ? 'head' : v.id + ':' + v.date,
        nodes: 200000
      });
    } catch (e) {
      if (e !== DROPPED) console.error(e);
    }
    if (b) b.disabled = false;
    if (my !== token || i !== G.moves.length) return;
    if (!r || !r.move || !atEnd()) {
      judgeNow();
      return;
    }
    const m = E.fromUci(r.move);
    stage.hint = [m & 127, (m >> 7) & 127];
    stage.dirty = true;
    speak('hint', {}, true);
    $('say').textContent = 'Hint: ' + E.san(m);
    judgeNow();
  },
  flip() {
    stage.finish();
    stage.flip = !stage.flip;
    stage.dirty = true;
    drawPlates();
    keep();
  },
  pause() {
    paused = !paused;
    drawGame();
    if (!paused) nudge();
  },
  end() {
    goTo(G.moves.length);
  },
  again() {
    again();
  },
  /* Asks once, because it can't be taken back; a double click counts as one. */
  resign() {
    if (G.result || performance.now() - askedAt < 400) return;
    clearTimeout(sure);
    if (!sure) {
      askedAt = performance.now();
      sure = setTimeout(() => {
        sure = 0;
        drawGame();
      }, 4000);
      drawGame();
      return;
    }
    sure = 0;
    finish('resign', G.mode === 'ai' ? (G.P[0].me ? 0 : 1) : E.side);
  },
  /* The AI accepts after 15 moves each, if it is not clearly better. Two players agree at once. */
  draw() {
    if (G.result) return;
    if (G.mode === 'two') {
      finish('agreed');
      return;
    }
    if (!humanTurn()) return;
    const ai = G.P[0].ai ? 0 : 1;
    const s = (G.scores[G.moves.length] || 0) * (ai ? -1 : 1);
    if (G.moves.length >= 30 && s < 40) {
      finish('agreed');
    } else if (G.hide) {
      toast('Draw declined.');
    } else {
      lastTalk = performance.now();
      $('bubble').textContent = PREF.talk
        ? G.moves.length < 30
          ? 'A draw, already? We have barely met.'
          : 'No draw. I like my chances.'
        : '';
      if (!PREF.talk) toast('Draw declined.');
      puppetTop.mood('smug');
    }
  },
  /* Back to the setup screen. */
  new() {
    series = [0, 0, 0];
    newGame({ ghost: true });
  }
};

/* After a button that disappears: someone using the keyboard continues on the board. */
const toBoard = e => {
  if (!e.detail) boardEl.focus({ preventScroll: true });
};

document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  const d = t.dataset;
  const box = t.parentNode;
  const save = () => store.set('cfg', cfg);
  if (d.guess) {
    guess(+d.guess);
  } else if (box.dataset.style) {
    const i = +box.dataset.style;
    cfg.style[i] = d.k;
    cfg.elo[i] = Math.min(cfg.elo[i], maxElo(i));
    save();
    newGame({ ghost: true });
  } else if (box.id === 'pause') {
    cfg.pause = d.k;
    save();
    drawSetup();
  } else if (box.id === 'side') {
    cfg.side = d.k;
    save();
    newGame({ ghost: true });
  } else if (d.m) {
    cfg.mode = d.m;
    save();
    newGame({ ghost: true });
  } else if (d.c) {
    settled(() => {
      ACT[d.c]();
      if (d.c === 'again') {
        showBoard();
        toBoard(e);
      }
    });
  } else if (box.id === 'moves') {
    goTo(+d.i);
  } else if (box.id === 'speed') {
    cfg.speed = +d.s;
    save();
    drawGame();
  } else if (box.id === 'pick') {
    heatPiece = +d.p;
    drawHeat();
  } else if (d.v) {
    stopTraining(true);
    B.champion = +d.v;
    B.challenger = { w: null, fails: 0 };
    forget();
    syncPlayers();
    changed();
    drawAll();
    toast(capitalise(theVer(champ())) + ' is now in use');
  }
});

$('setup').addEventListener('click', e => {
  if (e.target.id === 'bResume') {
    resume(store.get('game'));
  } else if (e.target.id === 'bStart') {
    store.set('cfg', cfg);
    series = [0, 0, 0];
    newGame();
  } else {
    return;
  }

  showBoard();
  toBoard(e);
});

$('setup').addEventListener('input', e => {
  const i = e.target.dataset.i;
  if (e.target.type === 'range') {
    cfg.elo[i] = Math.min(+e.target.value, maxElo(i));
    paintElo(i);
    G.P = makePlayers(G.mode, true);
    drawPlates();
    store.set('cfg', cfg);
  }
});

$('setup').addEventListener('change', e => {
  const i = e.target.dataset.i;
  if (e.target.id === 'hide') {
    cfg.hide = e.target.checked;
    store.set('cfg', cfg);
    return;
  }
  if (e.target.tagName === 'SELECT') {
    cfg.ver[i] = e.target.value;
    const m = maxElo(i);
    cfg.elo[i] = e.target.value === 'now' ? Math.min(cfg.elo[i], m) : m;
    store.set('cfg', cfg);
    G.P = makePlayers(G.mode, true);
    drawPlates();
    drawSetup();
  }
});

$('tabPlay').parentNode.addEventListener('keydown', e => {
  const i = TABS.findIndex(t => e.target.id === 'tab' + t);
  const n = { ArrowRight: i + 1, ArrowLeft: i + 2, Home: 0, End: 2 }[e.key];
  if (i < 0 || n === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  showTab(TABS[n % 3]);
  $('tab' + TABS[n % 3]).focus();
});

for (const t of TABS) $('tab' + t).onclick = () => showTab(t);

$('bPgn').onclick = savePgn;

$('bCopyPgn').onclick = () => copy(writeGame(G), 'PGN');

$('bCopyFen').onclick = () => copy(G.fens[G.view], 'FEN');

$('bPaste').onclick = () => openText($('paste').value);

$('bPgnFile').onclick = () => $('pgnFile').click();

$('pgnFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) openText(await f.text());
};

$('brainFile').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) loadBrainText(await f.text(), f.name);
};

$('bSave').onclick = saveBrain;

$('bLoad').onclick = loadBrain;

$('bTrain').onclick = () => (training ? stopTraining() : startTraining());

$('bSound').onclick = () => {
  setPref('sound', !PREF.sound);
  Sound.play('move');
};

$('sets').onchange = e => setPref(e.target.dataset.p, e.target.checked);

$('again').onchange = e => {
  cfg.again = e.target.checked;
  store.set('cfg', cfg);
};

$('strip').onclick = e => {
  const r = e.target.getBoundingClientRect();
  goTo(Math.floor(((e.clientX - r.left) / r.width) * Math.max(40, G.scores.length)));
};
