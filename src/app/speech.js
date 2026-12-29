/*
  What the puppet says and when, and which pieces look worried. The lines themselves are LINES in show/lines.js.
*/

/* The puppet that plays this side, or that watches. */
const puppetOf = side =>
  G.mode === 'two' || G.hide
    ? puppetTop
    : G.mode === 'watch'
      ? (side === 1) !== stage.flip
        ? puppetTop
        : puppetBottom
      : G.P[side].ai
        ? puppetTop
        : null;

/* Both puppets get this mood. */
function mood(m) {
  puppetTop.mood(m);
  puppetBottom.mood(m);
}

/* Which lines to open the game with. */
const firstLine = () =>
  G.mode === 'two'
    ? PREF.learnTwo
      ? 'watch'
      : 'watchOff'
    : G.hide
      ? 'hidden'
      : B.totals.real === 0 && G.mode === 'ai'
        ? 'first'
        : 'start';

/* The line last used from each list, so that it is not repeated at once. */
const usedLines = {};

/* Says a line. k: which list in LINES. v: words to fill in. force: say it even straight after another line. */
function speak(k, v, force) {
  if (!PREF.talk && !force) return;
  const t = performance.now();
  if (!force && t - lastTalk < 5200) return;
  const L = LINES[k];
  if (!L) return;
  let i = (Math.random() * L.length) | 0;
  if (i === usedLines[k]) i = (i + 1) % L.length;
  usedLines[k] = i;
  lastTalk = t;
  const s = L[i].replace(/\{(\w)\}/g, (_, x) => (v || {})[x] || '');
  const b = $('bubble');
  b.textContent = PREF.talk ? s : '';
  b.classList.remove('pop');
  void b.offsetWidth;
  b.classList.add('pop');
}

/* Comments on a move that was just played. */
function talk(m, mover, chk, fl) {
  const cap = (m >> 14) & 7;
  const pr = (m >> 18) & 7;
  const n = PIECE[cap];
  const name = openingName(G.start === E.START ? G.moves.map(x => x.san) : []);
  if (E.status()) return;
  if (G.mode === 'ai' && !G.hide) {
    const ai = !!mover.ai;
    if (cap === 5) {
      puppetTop.mood(ai ? 'glad' : 'shock');
      speak(ai ? 'takeBig' : 'lostBig', { p: n }, true);
      return;
    }
    if (pr) return speak('promo');
    if (chk) return speak(ai ? 'check' : 'checked');
    if (cap) return speak((ai ? 'take' : 'lost') + (cap === 4 ? 'Big' : ''), { p: n });
    if (fl === 2) return speak('castle');
  } else {
    if (chk && Math.random() < 0.7) return speak('watchCheck');
    if (cap > 1) return speak('watchTake', { p: n }, cap === 5);
    if (pr) return speak('promo');
    if (fl === 2) return speak('castle');
  }
  if (name && name !== G.saidOpening && G.moves.length >= 2 && G.moves.length < 11) {
    G.saidOpening = name;
    const n = name.split(',')[0];
    return speak('opening', { n, t: (/^(Petrov|Alekhine|Owen|Bird|Grob|Fool)'s/.test(n) ? '' : 'the ') + n });
  }
  if (E.phase <= 6 && !G.saidEnd) {
    G.saidEnd = 1;
    speak('ending');
  }
}

/* Finds the pieces that could be taken, so they look worried. */
function react() {
  stage.worried.clear();
  if (PREF.react && atEnd()) {
    for (const p of stage.pieces) {
      const c = p.p >> 3;
      const t = p.p & 7;
      if (t === 6) {
        if (stage.check === p.s) stage.worried.add(p.s);
        continue;
      }
      if (!E.attacked(p.s, c ^ 1)) continue;
      const d = c ? -16 : 16;
      const foe = 1 | ((c ^ 1) << 3);
      const byPawn = [d - 1, d + 1].some(k => !((p.s + k) & 0x88) && E.board[p.s + k] === foe);
      if (!E.attacked(p.s, c) || (t > 1 && byPawn) || t === 5) stage.worried.add(p.s);
    }
  }
  stage.dirty = true;
}
