/*
  The Play tab before a game: the setup screen.
*/

/* Which two pieces to draw on the button of each mode: [piece, place]. */
const modeArt = {
  ai: [
    [6, 0.5],
    [13, 1.5]
  ],
  two: [
    [6, 0.5],
    [14, 1.5]
  ],
  watch: [
    [13, 0.5],
    [5, 1.5]
  ]
};

/* The setup screen. It is only built again if something on it changed. */
function drawSetup() {
  if (!G || !G.ghost) return;
  const s = $('setup');
  const M = [
    ['ai', 'You vs AI'],
    ['two', 'Two players'],
    ['watch', 'AI vs AI']
  ];
  const old = store.get('game');
  const seg = (label, id, attr, list, now) =>
    `<div class="field"><span class="lab" id="${id}L">${label}</span><div class="seg" id="${id}" ${attr} role="group" aria-labelledby="${id}L">${list.map(([k, t]) => `<button id="${id}_${k}" data-k="${k}" aria-pressed="${now === k}">${t}</button>`).join('')}</div></div>`;
  const rating = (i, label) => {
    const e = Math.min(cfg.elo[i], maxElo(i));
    return (
      `<div class="field"><label for="elo${i}"><span>${label}</span><span class="elo" id="eloN${i}">${e}</span></label><input type="range" id="elo${i}" data-i="${i}" min="${FLOOR}" max="2400" step="50" value="${e}" aria-describedby="eloD${i}"><p class="note" id="eloD${i}"></p></div>` +
      seg(
        'Plays like',
        'style' + i,
        `data-style="${i}"`,
        [
          ['engine', 'An engine'],
          ['human', 'A person']
        ],
        styleOf(i)
      )
    );
  };
  const which = i =>
    `<div class="field"><label for="ver${i}">Which AI</label><select id="ver${i}" data-i="${i}">${verOptions(i)}</select></div>`;
  const body = {
    ai: () =>
      rating(2, 'AI rating (Elo)') +
      (styleOf(2) === 'human'
        ? seg(
            'Thinking time',
            'pause',
            '',
            [
              ['short', 'Short pauses'],
              ['natural', 'As long as a person']
            ],
            cfg.pause
          )
        : '') +
      seg(
        'You play',
        'side',
        '',
        [
          ['w', 'White'],
          ['r', 'Random'],
          ['b', 'Black']
        ],
        cfg.side
      ) +
      `<label class="tick" style="margin-top:8px"><input type="checkbox" id="hide" ${cfg.hide ? 'checked' : ''}> Hide who is the AI, and guess at the end</label>`,
    watch: () => rating(0, 'White rating (Elo)') + which(0) + rating(1, 'Black rating (Elo)') + which(1),
    two: () =>
      `<p class="note" style="margin-top:14px">Take turns on this screen. The AI watches from the side${PREF.learnTwo ? ' and learns from the winner' : ''}.</p>`
  };
  if (
    fill(
      s,
      `<h2>New game</h2><div class="modes">${M.map(([k, t]) => `<button id="mode_${k}" data-m="${k}" aria-pressed="${cfg.mode === k}"><canvas width="168" height="100"></canvas>${t}</button>`).join('')}</div>${body[cfg.mode]()}<button class="btn go wide" id="bStart" style="margin-top:16px">Start game</button>${old && old.m && old.m.length ? '<button class="btn wide" id="bResume" style="margin-top:12px">Go back to your unfinished game</button>' : ''}`
    )
  ) {
    s.querySelectorAll('.modes canvas').forEach((c, i) => {
      const g = c.getContext('2d');
      modeArt[M[i][0]].forEach(([p, x]) =>
        drawPiece(g, p, x * 84, 50, 92, { face: { lx: x < 1 ? 0.9 : -0.9, ly: 0, lid: 0, mood: '' } })
      );
    });
  }

  refreshSetup();
}

/* Brings the setup screen up to date without rebuilding it, in case someone is using it. */
function refreshSetup() {
  if (!G || !G.ghost) return;
  for (const i of [0, 1, 2]) {
    paintElo(i);
    const v = $('ver' + i);
    if (v && document.activeElement !== v) fill(v, verOptions(i));
  }
}

/* The versions to choose from in AI vs AI. */
function verOptions(i) {
  const o = [['now', 'Current (' + verName(champ()) + ')']];
  B.versions.forEach((v, k) => {
    if (k !== B.champion && !v.head) o.push([v.id, v.id === 0 ? 'Original, before any learning' : 'Version ' + v.id]);
  });
  o.push(['head', 'Head start, trained in advance']);
  return o
    .map(([k, t]) => `<option value="${k}" ${String(cfg.ver[i]) === String(k) ? 'selected' : ''}>${esc(t)}</option>`)
    .join('');
}

/* The rating slider: its position, the locked part, and the words below it. */
function paintElo(i) {
  const r = $('elo' + i);
  if (!r) return;
  const v = versionOf(cfg.ver[i]);
  const max = maxElo(i);
  const like = styleOf(i) === 'human';
  const e = Math.min(cfg.elo[i], max);
  const pc = x => (((x - FLOOR) / (2400 - FLOOR)) * 100).toFixed(1) + '%';
  r.style.setProperty('--v', pc(e));
  r.style.setProperty('--c', pc(Math.min(2400, max)));
  r.value = e;
  r.setAttribute('aria-valuetext', e + ', ' + eloWord(e));
  $('eloN' + i).textContent = e;
  $('eloD' + i).textContent =
    eloWord(e) +
    '. ' +
    (e >= max
      ? like && max < ceiling(v)
        ? 'This is the highest rating for playing like a person.'
        : cfg.ver[i] === 'now'
          ? 'This is its best so far. Higher ratings unlock as it learns.'
          : 'This is its best.'
      : max >= 2400
        ? ''
        : (like && max < ceiling(v) ? 'Playing like a person, it goes up to about ' : 'Its best so far is about ') +
          max +
          '.');
}
