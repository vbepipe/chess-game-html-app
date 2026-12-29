/*
  The Play tab during a game, the name plates, and the strip under the board.
  The draw... functions can be called at any time: each brings one part of the page up to date with G, B and cfg.
*/

/* Everything that shows the state of the game or of the AI. */
function drawAll() {
  drawGame();
  drawTraining();
  drawSetup();
}

/* Pieces taken so far at position i: [by White, by Black]. */
function capList(i) {
  const c = G.caps[i];
  return [
    c
      .filter(p => p > 8)
      .map(p => p & 7)
      .sort((a, b) => b - a),
    c.filter(p => p < 8).sort((a, b) => b - a)
  ];
}

/* Names, ratings and taken pieces above and below the board. */
function drawPlates() {
  const t = stage.flip ? 0 : 1;
  const bt = t ^ 1;
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const caps = capList(G.view);
  let diff = 0;
  for (const c of G.fens[G.view].split(' ')[0]) {
    const v = V[c.toLowerCase()];
    if (v) diff += c < 'a' ? v : -v;
  }
  const plate = (id, s) => {
    const p = G.P[s];
    fill(
      $(id),
      `<i class="${s ? 'b' : ''}"></i><span>${esc(G.hide ? ['White', 'Black'][s] : p.name)}</span>${p.ai && !G.hide ? `<b>${p.elo}</b>` : ''}`
    );
    $(id).classList.toggle('turn', !G.result && sideOf(G.moves.length) === s);
  };
  plate('plateTop', t);
  plate('plateBottom', bt);
  const tk = (id, s) => {
    const h = $(id);
    const d = s ? -diff : diff;
    const key = [s, d, ...caps[s]].join();
    if (h.dataset.k === key) return;
    h.dataset.k = key;
    h.innerHTML = '';
    caps[s].slice(0, 15).forEach(p => {
      const c = sprite(p | ((s ^ 1) << 3), 50);
      const k = document.createElement('canvas');
      k.width = c.width;
      k.height = c.height;
      k.getContext('2d').drawImage(c, 0, 0);
      h.append(k);
    });
    if (d > 0) {
      const x = document.createElement('b');
      x.textContent = '+' + d;
      h.append(x);
    }
  };
  tk('takenTop', t);
  tk('takenBottom', bt);
  $('bustBottom').hidden = G.mode !== 'watch';
  if (G.mode === 'watch') for (const s of [0, 1]) puppetOf(s).tier(hat(G.P[s].ver));
  else puppetTop.tier(hat(champ()));
}

/* The Play tab: status, moves and buttons. */
function drawGame() {
  if (!G) return;
  drawPlates();
  const on = !G.ghost;
  const live = !G.result;
  const end = atEnd();
  const vsAi = G.mode === 'ai';
  const aiTurn = !!turnPlayer().ai;
  const side = ['White', 'Black'][sideOf(G.moves.length)];
  $('setup').hidden = on;
  $('game').hidden = !on;
  $('share').hidden = !on || !G.moves.length;
  $('guess').hidden = !(G.hide && G.result);
  $('now').textContent = !end
    ? G.view
      ? 'Looking back at move ' + G.fens[G.view - 1].split(' ')[5]
      : 'Looking back at the start'
    : G.result
      ? G.result === '1/2-1/2'
        ? 'Draw'
        : G.result === '1-0'
          ? 'White won'
          : 'Black won'
      : paused
        ? 'Paused'
        : vsAi && !G.hide
          ? aiTurn
            ? 'The AI is thinking'
            : 'Your move'
          : side + ' to move';
  $('opening').textContent = G.start === E.START ? openingName(G.moves.slice(0, G.view).map(m => m.san)) : '';
  let h = '';
  let n = +G.start.split(' ')[5] || 1;
  if (!G.moves.length) h = '<p class="note">Moves appear here. Select one to look back at it.</p>';
  G.moves.forEach((m, i) => {
    if (!sideOf(i) || !i) {
      h += `<span>${n++}.</span>`;
      if (sideOf(i)) h += '<span></span>';
    }
    h += `<button data-i="${i + 1}" ${G.view === i + 1 ? 'aria-current="true"' : ''}>${esc(m.san)}</button>`;
  });
  if (fill($('moves'), h)) {
    const cur = $('moves').querySelector('[aria-current]');
    const mv = $('moves');
    if (cur) mv.scrollTop = Math.max(0, cur.offsetTop - mv.offsetTop - mv.clientHeight + 40);
  }
  // in a hidden game, a greyed button would show whose turn is the AI's
  const aiToMove = aiTurn && !G.hide;
  const c = [];
  if (!end) c.push(['end', live ? 'Back to the game' : 'Back to the end']);
  else if (live && G.mode === 'watch') c.push(['pause', paused ? 'Resume' : 'Pause']);
  if (live && G.mode !== 'watch') {
    c.push(['undo', 'Undo', vsAi && !G.hide ? !personMoves() : !G.moves.length], ['hint', 'Hint', !end || aiToMove]);
  }
  c.push(['flip', 'Flip board']);
  if (live && G.mode !== 'watch') {
    c.push(
      ['draw', vsAi ? 'Offer draw' : 'Agree draw', vsAi && (!end || aiToMove)],
      ['resign', sure ? 'Really resign?' : 'Resign']
    );
  }
  if (!live && G.reason !== 'file') c.push(['again', 'Play again']);
  c.push(['new', 'New game']);
  fill(
    $('controls'),
    c.map(([k, t, off]) => `<button class="btn" data-c="${k}" ${off ? 'disabled' : ''}>${t}</button>`).join('')
  );
  $('watchbox').hidden = G.mode !== 'watch';
  if (G.mode === 'watch') {
    fill(
      $('speed'),
      ['Slow', 'Normal', 'Fast']
        .map((t, i) => `<button data-s="${i}" aria-pressed="${cfg.speed === i}">${t}</button>`)
        .join('')
    );
    $('again').checked = cfg.again;
    const t = series[0] + series[1] + series[2];
    $('series').textContent = t
      ? `Score so far: ${G.P[0].name} ${G.P[0].elo} has ${series[0]}, ${G.P[1].name} ${G.P[1].elo} has ${series[2]}, ${series[1]} drawn.`
      : '';
  }

  drawStrip();
}

/* The strip under the board: one bar for each position, coloured like the sky. */
function drawStrip() {
  const c = $('strip');
  const d = devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = 30;
  if (!w || !G) return;
  c.width = w * d;
  c.height = h * d;
  const g = c.getContext('2d');
  g.scale(d, d);
  const n = Math.max(40, G.scores.length);
  const bw = w / n;
  g.fillStyle = '#EDE7F7';
  g.fillRect(0, 0, w, h);
  G.scores.forEach((s, i) => {
    const a = PREF.sky ? lead(s) : 0;
    g.fillStyle = skyAt('s2', a);
    g.fillRect(i * bw, 0, bw + 0.6, h);
    g.fillStyle = skyAt('s4', a);
    const y = h / 2 - a * (h / 2 - 3);
    g.fillRect(i * bw, y, bw + 0.6, h - y);
  });
  g.strokeStyle = 'rgba(255,255,255,.65)';
  g.beginPath();
  g.moveTo(0, h / 2);
  g.lineTo(w, h / 2);
  g.stroke();
  g.fillStyle = '#C8203B';
  const x = clamp((G.view + 0.5) * bw, 3, w - 3);
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.rect(x - 2.5, 1, 5, h - 2);
  g.fill();
  g.stroke();
}
