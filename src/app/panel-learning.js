/*
  The Learning tab.
*/

/* The whole tab. Does nothing while the tab is hidden. */
function drawTraining() {
  if (!B || $('pTrain').hidden) return;
  const v = champ();
  $('tElo').textContent = ceiling(v);
  $('tSum').textContent =
    (v.id
      ? 'Best rating of ' + verName(v) + '. '
      : v.head
        ? 'Best rating of the head start. '
        : 'Best rating of the original, before any learning. ') +
    (B.totals.real + B.totals.practice ? 'Learned from ' + gamesText() + '.' : 'No games yet.');
  $('bTrain').textContent = training ? (autoRound ? 'Stop studying the last game' : 'Stop training') : 'Start training';
  $('bTrain').disabled = training && coach.stop;
  $('live').hidden = !training;
  $('lastCycle').innerHTML = lastResult ? `<p class="msg">${esc(lastResult)}</p>` : '';
  drawChart();
  drawFacts();
  drawHeat();
  drawFile();
  drawVersions();
  drawLive();
  const S = B.study;
  const f = (a, b, t) => `<li><span>${t}</span><b>${a === b ? b : a + ' to ' + b}</b></li>`;
  $('studyFacts').innerHTML =
    f(STUDY0.lr, +S.lr.toFixed(2), 'Size of each adjustment') +
    f(
      Math.round(STUDY0.lambda * 100) + '%',
      Math.round(S.lambda * 100) + '%',
      'Trust in the final result over its own judgement'
    ) +
    f(STUDY0.decay, +S.decay.toFixed(1), 'Pull towards simple ideas') +
    f(STUDY0.plies, S.plies, 'Random moves before practice starts') +
    f(700, B.depth, 'Positions considered per practice move') +
    `<li><span>Study settings improved</span><b>${many(B.studyLog.length, 'time')}</b></li>`;
  $('startNote').textContent =
    `The head start was trained in advance by this same loop and plays up to about ${ceiling(HEAD)} Elo. Starting from scratch goes back to an AI that only knows what the pieces are worth, about ${ceiling({ raw: 0 })} Elo.`;
}

/* What is going on during training. */
function drawLive() {
  if (!training || $('pTrain').hidden) return;
  const P = ['practice', 'study', 'trial', 'match'];
  const i = P.indexOf(phase);
  const L = liveNow;
  [...$('steps').children].forEach((e, k) => {
    e.className = k === i ? 'on' : k < i ? 'ok' : '';
  });
  $('wdl').hidden = phase !== 'match' || !L.wdl;
  $('lbar').hidden = phase === 'match' && !!L.wdl;
  $('lbar').firstChild.style.width =
    (phase === 'study' ? 100 : L.total ? Math.min(100, (L.done / L.total) * 100) : 0) + '%';
  if (phase === 'match' && L.wdl) {
    const d = L.wdl;
    $('wdl').innerHTML =
      `<b class="w" style="flex:${d.w || 0.01}">${d.w}</b><b class="d" style="flex:${d.d || 0.01}">${d.d}</b><b class="l" style="flex:${d.l || 0.01}">${d.l}</b>`;
  }
  if (!coach.stop) {
    $('liveText').textContent =
      phase === 'practice'
        ? `Practice game ${L.done} of ${L.total}.`
        : phase === 'study'
          ? 'Two students are studying the games in different ways.'
          : phase === 'trial'
            ? `The students play each other: game ${L.done} of ${L.total}.`
            : phase === 'match'
              ? L.wdl
                ? `Challenger against ${theVer(champ())}: ${many(L.wdl.w, 'win')}, ${many(L.wdl.d, 'draw')}, ${many(L.wdl.l, 'loss')}.`
                : 'The better student challenges the current version.'
              : 'Going over recent games first.';
  }
}

/* The chart of the best rating of every version. */
function drawChart() {
  const h = $('chart');
  const W = h.clientWidth;
  const H = 138;
  if (!W) return;
  const vs = B.versions;
  const pts = vs.map(v => [v.id, ceiling(v)]);
  const L = 40;
  const R = 14;
  const T = 20;
  const Bm = 24;
  const lo = Math.floor((Math.min(...pts.map(p => p[1])) - 60) / 100) * 100;
  const hi = Math.ceil((Math.max(...pts.map(p => p[1])) + 60) / 100) * 100;
  const x0 = pts[0][0];
  const x1 = Math.max(x0 + 3, pts[pts.length - 1][0]);
  const x = v => L + ((v - x0) / (x1 - x0)) * (W - L - R);
  const y = e => T + ((hi - e) / (hi - lo)) * (H - T - Bm);
  const st = hi - lo > 500 ? 200 : 100;
  let s = '';
  for (let e = Math.ceil(lo / st) * st; e <= hi; e += st) {
    s += `<line x1="${L}" x2="${W - R}" y1="${y(e)}" y2="${y(e)}" stroke="#E6DFF2"/><text x="${L - 7}" y="${y(e) + 4}" text-anchor="end">${e}</text>`;
  }
  const P = pts.map(p => [x(p[0]), y(p[1])]);
  s += `<path d="M${P.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L')}" fill="none" stroke="#C8203B" stroke-width="2.500" stroke-linejoin="round"/>`;
  P.forEach((p, i) => {
    s += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === B.champion ? 6 : 4.5}" fill="${i === B.champion ? '#FFB52E' : '#C8203B'}" stroke="#fff" stroke-width="2"/>`;
  });
  const c = P[B.champion];
  s += `<text class="end" x="${clamp(c[0], L + 20, W - R - 10)}" y="${c[1] - 11}" text-anchor="middle">${pts[B.champion][1]}</text><text x="${L}" y="${H - 5}">${verName(vs[0])}</text>${pts.length > 1 ? `<text x="${clamp(P[P.length - 1][0], L + 120, W - R)}" y="${H - 5}" text-anchor="end">version ${pts[pts.length - 1][0]}</text>` : `<text x="${W - R}" y="${H - 5}" text-anchor="end">later versions appear here</text>`}`;
  h.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated best rating by version: ${pts.length > 1 ? `from ${pts[0][1]} to ${pts[pts.length - 1][1]}` : pts[0][1]}">${s}</svg>`;
  h.onpointermove = e => {
    const r = h.getBoundingClientRect();
    const px = e.clientX - r.left;
    let b = 0;
    P.forEach((p, i) => {
      if (Math.abs(p[0] - px) < Math.abs(P[b][0] - px)) b = i;
    });
    let t = h.querySelector('.tip');
    if (!t) {
      t = document.createElement('div');
      t.className = 'tip';
      h.append(t);
    }
    t.textContent =
      (vs[b].id ? 'Version ' + vs[b].id : vs[b].head ? 'Head start' : 'Original') + ': about ' + pts[b][1];
    t.style.left = clamp(P[b][0], 70, W - 70) + 'px';
    t.style.top = P[b][1] - 10 + 'px';
  };
  h.onpointerleave = () => {
    const t = h.querySelector('.tip');
    t && t.remove();
  };
}

/* Average value of all squares for a piece type. */
const avgPst = (w, t) => {
  let a = 0;
  for (let k = 0; k < 32; k++) a += w[2 * (E.F_PST + (t - 1) * 32 + k)] + w[2 * (E.F_PST + (t - 1) * 32 + k) + 1];
  return a / 64;
};

/* What each piece is worth in pawns, including where it usually stands. */
function worth(w) {
  const v = [1, 2, 3, 4, 5].map(t => (w[2 * (t - 1)] + w[2 * (t - 1) + 1]) / 2 + (t > 1 ? avgPst(w, t) : 0));
  let p = 0;
  let n = 0;
  for (let k = 4; k < 24; k++) {
    p += w[2 * (E.F_PST + k)] + w[2 * (E.F_PST + k) + 1];
    n += 2;
  }
  const pawn = v[0] + p / n;
  return v.map(x => x / pawn);
}

/* The strongest things the AI has learned, in words. */
function drawFacts() {
  const w = champ().w;
  const a = worth(E.freshWeights());
  const b = worth(w);
  const g = (k, e) => w[2 * (E.F_EX + E.EXTRA.indexOf(k)) + (e ? 1 : 0)];
  const out = [];
  ['', 'A knight', 'A bishop', 'A rook', 'A queen'].forEach((n, i) => {
    if (!i) return;
    const d = b[i] - a[i];
    out.push([`${n} is worth`, b[i].toFixed(1) + ' pawns', Math.abs(d) < 0.05 ? '' : d > 0 ? 'up' : 'dn']);
  });
  const T = [
    ['pass7', 1, 'A pawn one step from promoting'],
    ['pass6', 1, 'A pawn two steps from promoting'],
    ['rookOpen', 0, 'A rook on an open file'],
    ['pawnThreat', 0, 'Attacking a piece with a pawn'],
    ['bishopPair', 0, 'Keeping both bishops'],
    ['kingAttack', 0, 'Each square attacked next to the enemy king'],
    ['kingOpen', 0, 'An open file next to its own king'],
    ['passKing', 1, 'King one step closer to a passed pawn'],
    ['doubled', 1, 'Doubled pawns in the endgame'],
    ['isolated', 0, 'A pawn with no neighbours'],
    ['mobQ', 1, 'Each extra square for the queen in the endgame'],
    ['outpost', 0, 'A piece guarded deep in enemy ground'],
    ['shield', 0, 'Each pawn sheltering the king']
  ]
    .map(t => [t, g(t[0], t[1])])
    .filter(x => Math.abs(x[1]) >= 3)
    .sort((p, q) => Math.abs(q[1]) - Math.abs(p[1]))
    .slice(0, 7);
  T.forEach(([t, v]) =>
    out.push([t[2], (v > 0 ? '+' : '−') + (Math.abs(v) / 100).toFixed(2) + ' pawns', v > 0 ? 'up' : 'dn'])
  );
  $('facts').innerHTML =
    out.map(o => `<li><span>${o[0]}</span><b class="${o[2]}">${o[1]}</b></li>`).join('') +
    (T.length
      ? ''
      : '<li><span class="note">Nothing beyond piece values yet. Play a game or start training.</span></li>');
}

/* The piece type that the map shows. */
let heatPiece = 2;

/* Black or white text, whichever is easier to read on this colour. */
const readable = c => {
  const [r, g, b] = hex(c).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
};

/* The map of the squares a piece prefers, compared with its average square. */
function drawHeat() {
  const w = champ().w;
  const t = heatPiece;
  const v = [];
  for (let r = 7; r >= 0; r--) {
    for (let f = 0; f < 8; f++) {
      const k = E.pstIndex(t, r * 16 + f, 0);
      v.push(t === 1 && (r === 0 || r === 7) ? null : (w[2 * k] + w[2 * k + 1]) / 2);
    }
  }
  const on = v.filter(x => x !== null);
  const base = on.reduce((a, x) => a + x, 0) / on.length;
  v.forEach((x, i) => {
    if (x !== null) v[i] = x - base;
  });
  const mx = Math.max(12, ...on.map(x => Math.abs(x - base))); // compared with this piece's average square
  $('heat').innerHTML = v
    .map((x, i) => {
      if (x === null) return '<i style="background:#F6F3FA"></i>';
      const a = Math.abs(x) / mx;
      const c = x < 0 ? mix('#EDE9F2', '#C8203B', a) : mix('#EDE9F2', '#22736A', a);
      const n = 'abcdefgh'[i % 8] + (8 - (i >> 3));
      return `<i style="background:${c};color:${readable(c)}" title="${n}: ${(x / 100).toFixed(2)} pawns">${Math.abs(x) >= 5 ? Math.round(x) : ''}</i>`;
    })
    .join('');
  $('heatNote').textContent = v.every(x => !x)
    ? 'No preferences yet. These appear as it learns.'
    : 'Hundredths of a pawn, seen from White\u2019s side.';
  if (
    fill(
      $('pick'),
      [1, 2, 3, 4, 5, 6]
        .map(
          p =>
            `<button data-p="${p}" aria-pressed="${p === t}" aria-label="${PIECE[p]}"><canvas width="72" height="72"></canvas></button>`
        )
        .join('')
    )
  ) {
    $('pick')
      .querySelectorAll('canvas')
      .forEach((c, i) => c.getContext('2d').drawImage(sprite(i + 1, 60), 0, 0, 72, 72));
  }
}

/* The list of versions, newest first. */
function drawVersions() {
  fill(
    $('vers'),
    B.versions
      .map((v, i) => [v, i])
      .reverse()
      .map(
        ([v, i]) =>
          `<div><p><b>${v.head ? 'Head start' : v.id ? 'Version ' + v.id : 'Original'}</b>, about ${ceiling(v)}<br><span class="note">${v.match ? `won its place ${v.match.w}–${v.match.l}, ${v.match.d} drawn` : v.head ? 'trained in advance' : 'before any learning'}</span></p>${i === B.champion ? '<b>In use</b>' : `<button class="btn" data-v="${i}" aria-label="Use ${theVer(v)}">Use this</button>`}</div>`
      )
      .join('')
  );
}
