/*
  Playing with a mouse, a finger or the keyboard.
*/

/* boardEl: the board. pos: where on it a pointer is. */
const boardEl = $('board');
const pos = e => {
  const r = $('cv').getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
};

/* Picks up the piece on square s and shows where it can go. -1 lets go. */
function select(s) {
  stage.sel = s;
  stage.targets =
    s < 0
      ? []
      : E.legal()
          .filter(m => (m & 127) === s)
          .map(m => ({ m, to: (m >> 7) & 127, cap: (m >> 14) & 15, pr: (m >> 18) & 7 }));
  stage.dirty = true;
}

/* Plays the move to this square, if the selected piece may go there. */
function tryMove(to, dropped) {
  const l = stage.targets.filter(t => t.to === to);
  if (!l.length) return false;
  if (l[0].pr) {
    promote(l, to, dropped);
    return true;
  }

  commit(l[0].m, { dropped });
  return true;
}

/* Asks which piece a pawn becomes. l: the four possible moves. */
function promote(l, to, dropped) {
  const [x, y] = stage.xy(to);
  const q = Math.max(48, stage.sq);
  const us = E.side;
  const W = q * 4 + 24;
  const d = document.createElement('div');
  d.className = 'promo';
  d.setAttribute('role', 'dialog');
  d.setAttribute('aria-label', 'Promote to');
  d.style.left = clamp(x - W / 2, 4, stage.px - W - 4) + 'px';
  d.style.top = (y < stage.px / 2 ? y + stage.sq * 0.55 : y - stage.sq * 0.55 - q - 12) + 'px';
  for (const p of [5, 4, 3, 2]) {
    const b = document.createElement('button');
    b.setAttribute('aria-label', PIECE[p]);
    const c = sprite(p | (us << 3), 90);
    const k = document.createElement('canvas');
    k.width = k.height = c.width;
    k.getContext('2d').drawImage(c, 0, 0);
    k.style.width = k.style.height = q + 'px';
    b.append(k);
    b.onclick = () => {
      d.remove();
      commit(l.find(t => t.pr === p).m, { dropped });
    };
    d.append(b);
  }

  cover('');
  $('overlay').append(d);
  setTimeout(() => d.firstChild && d.firstChild.focus(), 40);
}

/* Is there a piece of the side to move on this square? */
const mine = s => {
  const p = E.board[s];
  return p && p >> 3 === E.side;
};

boardEl.addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary || e.target.closest('.over,.promo')) return;
  if ($('overlay').querySelector('.promo')) {
    cover('');
    select(-1);
    return;
  }
  stage.cursor = -1;
  const [x, y] = pos(e);
  const s = stage.at(x, y);
  if (!G || s < 0) return;
  if (!atEnd()) {
    if (!G.result) toast('You are looking back. Select "Back to the game" to play on.');
    return;
  }
  if (!humanTurn()) return;
  stage.hint = null;
  if (stage.sel >= 0 && s !== stage.sel && tryMove(s)) return;
  if (mine(s)) {
    const again = stage.sel === s;
    select(s);
    down = { s, x, y, again };
    try {
      boardEl.setPointerCapture(e.pointerId);
    } catch (x) {}
  } else {
    select(-1);
  }
});

boardEl.addEventListener('pointermove', e => {
  if (!down) return;
  const [x, y] = pos(e);
  if (!stage.drag && Math.hypot(x - down.x, y - down.y) > 5) {
    const p = stage.piece(down.s);
    if (p) stage.drag = { p, x, y };
  }
  if (stage.drag) {
    stage.drag.x = x;
    stage.drag.y = y + stage.sq * 0.1;
    stage.over = stage.at(x, y);
    stage.dirty = true;
  }
});

/* The pointer was released. */
const lift = e => {
  if (!down) return;
  const d = down;
  const dr = stage.drag;
  down = null;
  stage.drag = null;
  stage.over = -1;
  stage.dirty = true;
  if (dr && e.type === 'pointerup') {
    const [x, y] = pos(e);
    const s = stage.at(x, y);
    if (s >= 0 && s !== d.s) tryMove(s, true);
  } else if (d.again) {
    select(-1);
  }
};

boardEl.addEventListener('pointerup', lift);

boardEl.addEventListener('pointercancel', lift);

addEventListener(
  'pointermove',
  e => {
    if (e.pointerType === 'touch') return;
    const r = $('cv').getBoundingClientRect();
    stage.look = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (PREF.faces) stage.dirty = true;
    if (G && (!G.thinking || G.hide)) {
      for (const [p, id] of [
        [puppetTop, 'bustTop'],
        [puppetBottom, 'bustBottom']
      ]) {
        const b = $(id).getBoundingClientRect();
        const dx = e.clientX - b.left - 60;
        const dy = e.clientY - b.top - 45;
        const m = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, m / 160);
        p.look((dx / m) * k, (dy / m) * k);
      }
    }
  },
  { passive: true }
);

boardEl.addEventListener('keydown', e => {
  const K = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (e.key === 'Escape' && $('overlay').firstChild) {
    cover('');
    select(-1);
    boardEl.focus();
    return;
  }
  if (e.target.closest('.promo,.over') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (K) {
    e.preventDefault();
    e.stopPropagation();
    const s = stage.cursor < 0 ? 0x34 : stage.cursor;
    const f = clamp((s & 7) + (stage.flip ? -K[0] : K[0]), 0, 7);
    const r = clamp((s >> 4) + (stage.flip ? -K[1] : K[1]), 0, 7);
    stage.cursor = r * 16 + f;
    stage.dirty = true;
    const p = E.board[stage.cursor];
    $('say').textContent = E.name(stage.cursor) + (p ? ', ' + ['white', 'black'][p >> 3] + ' ' + PIECE[p & 7] : '');
  } else if ((e.key === 'Enter' || e.key === ' ') && stage.cursor >= 0) {
    e.preventDefault();
    if (!humanTurn()) return;
    if (stage.sel >= 0 && stage.cursor !== stage.sel && tryMove(stage.cursor)) return;
    select(mine(stage.cursor) && stage.sel !== stage.cursor ? stage.cursor : -1);
  } else if (e.key === 'Escape') {
    select(-1);
  }
});

boardEl.addEventListener('blur', () => {
  stage.cursor = -1;
  stage.dirty = true;
});

addEventListener('keydown', e => {
  if (
    !G ||
    G.ghost ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    !e.target.closest ||
    e.target.closest('input,textarea,select,#board')
  ) {
    return;
  }
  if (e.key === 'ArrowLeft') goTo(G.view - 1);
  if (e.key === 'ArrowRight') goTo(G.view + 1);
});
