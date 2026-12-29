/*
  The judge scores every position with the current version of the AI. The sky, the strip and the commentary use the scores.
*/

/* Scores the position on the board, then lets the puppet react to it. */
async function judgeNow() {
  const my = token;
  const i = G.moves.length;
  judge.drop();
  let r;
  try {
    r = await judge.run('think', {
      start: G.start,
      moves: G.moves.map(x => x.uci),
      w: champ().w,
      wid: champ().id + ':' + champ().date,
      nodes: 30000
    });
  } catch (e) {
    return;
  }
  if (my !== token || !r || G.result) return;
  const old = G.scores[i - 1] || 0;
  G.scores[i] = r.score;
  if (G.view === i) setSky(r.score);
  drawStrip();
  keep();
  if (G.moves.length !== i) return;
  const ai = G.mode === 'ai' && !G.hide ? (G.P[0].ai ? 0 : 1) : -1;
  if (ai < 0) {
    if (G.mode === 'watch') {
      puppetOf(0).mood(tone(r.score));
      puppetOf(1).mood(tone(-r.score));
    }
    return;
  }
  const sg = ai ? -1 : 1;
  const now = r.score * sg;
  const was = old * sg;
  if (!G.thinking) puppetOf(ai).mood(tone(now));
  if (Math.abs(r.score) > 29000 && Math.abs(old) < 29000) speak(now > 0 ? 'mateSoon' : 'doomed', {}, true);
  else if (now - was > 170 && Math.abs(was) < 900) speak('swingUp');
  else if (was - now > 170 && Math.abs(was) < 900) speak('swingDown');
}

/* Scores every move of a game that was opened from a file and is not studied. */
async function rescore() {
  const g = G;
  let r;
  try {
    r = await gym.run('review', {
      start: g.start,
      moves: g.moves.map(m => m.uci),
      w: champ().w,
      nodes: 2500,
      res: 0.5,
      weight: 0
    });
  } catch (e) {
    return;
  }
  if (G !== g) return;
  r.scores.forEach((s, i) => {
    if (i < g.scores.length - (g.result ? 1 : 0)) g.scores[i] = s;
  });
  setSky(g.scores[g.view]);
  drawStrip();
  keep();
}

/* The mood of a player with this score, in hundredths of a pawn. */
const tone = s => (s > 350 ? 'smug' : s > 120 ? 'glad' : s < -600 ? 'sad' : s < -150 ? 'worry' : 'calm');
