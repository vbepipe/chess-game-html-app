/*
  The layout, and the start of the page. This file comes last, because it uses all the others.
*/

/* Makes the board as large as fits. */
function layout() {
  const h = $('house');
  const c = $('stagecol');
  const wide = innerWidth > 980;
  const cs = getComputedStyle(h);
  const W = wide ? c.clientWidth : h.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const seats = $('seatTop').offsetHeight + $('seatBottom').offsetHeight + 40;
  let px = wide
    ? Math.min(W - 8, innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - seats)
    : Math.min(W, 640, Math.max(300, innerHeight - 60));
  px = Math.max(260, Math.floor(px)); // on a phone held sideways the board still has to fit the screen
  document.documentElement.style.setProperty('--bw', px + 'px');
  stage.resize(px);
  placeSky();
  if (G) {
    drawStrip();
    drawTraining();
  }
}

/* The parts of the scenery that are drawn by a loop: stars, the rays of the sun, and the lamps at the front of the stage. */
{
  let s = '';
  for (let i = 0; i < 70; i++) {
    const x = (i * 379) % 1600;
    const y = ((i * 227) % 560) + 20;
    const r = i % 7 === 0 ? 9 : i % 3 === 0 ? 5 : 3;
    s +=
      r > 4
        ? `<path d="M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z"/>`
        : `<circle cx="${x}" cy="${y}" r="${r * 0.6}"/>`;
  }

  $('stars').innerHTML = s;
  s = '';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 360;
    s += `<path transform="rotate(${a} 75 75)" d="M67 34 L75 ${i % 2 ? 8 : 16} L83 34Z" fill="${i % 2 ? '#FFB52E' : '#D0243F'}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path transform="rotate(${a} 75 75)" d="M67 34 L75 ${i % 2 ? 8 : 16} L83 34Z" fill="${i % 2 ? '#FFB52E' : '#D0243F'}" stroke="#231A3D" stroke-width="1.500"/>`;
  }

  $('rays').innerHTML = s;
  s = '';
  for (let i = 0; i < 17; i++) {
    const x = 40 + i * 95;
    s += `<path d="M${x - 24} 574 A24 24 0 0 1 ${x + 24} 574Z" fill="#FFB52E" stroke="#fff" stroke-width="4"/><path d="M${x - 24} 574 A24 24 0 0 1 ${x + 24} 574 M${x} 574 V552 M${x} 574 L${x - 15} 558 M${x} 574 L${x + 15} 558" fill="none" stroke="#231A3D" stroke-width="2"/>`;
  }

  $('lamps').innerHTML = s;
}

/* Reads what this browser remembers, shows the setup screen, and continues an unfinished game. */
function boot() {
  const old = store.get('brain');
  if (old) {
    const r = readBrain(JSON.stringify(old));
    if (r.brain) {
      B = r.brain;
      seen = B.saved;
    }
  }
  if (!B) B = newBrain(E.freshWeights());
  syncPlayers();
  drawSettings();
  newGame({ ghost: true });
  layout();
  const g = store.get('game');
  if (g && g.m && g.m.length && g.P) resume(g);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      stage.bg = null;
      stage.dirty = true;
    });
  }
  let rt = 0;
  let hw = $('house').clientWidth;
  const later = () => {
    clearTimeout(rt);
    rt = setTimeout(layout, 60);
  };
  addEventListener('resize', later);
  const ro = new ResizeObserver(() => {
    const w = $('house').clientWidth;
    if (w !== hw) {
      hw = w;
      later();
    }
  });
  ro.observe($('house'));
}

/* For looking inside a running game from the browser's console, and for the tests. */
window.UNDERSTUDY = {
  get G() {
    return G;
  },
  get B() {
    return B;
  },
  E,
  stage,
  coach,
  pgn: () => writeGame(G),
  ACT,
  newGame,
  handicap,
  ceiling,
  champ,
  readBrain,
  brainText: () => writeBrain(B),
  version: VERSION,
  finish,
  startTraining,
  stopTraining,
  get training() {
    return training;
  }
};

boot();
