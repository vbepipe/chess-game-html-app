/*
  Ratings: how hard a version of the AI has to think, and how careless it has to be, to play at a chosen Elo rating.

  LEVELS holds what was measured: the rating of every step of the scale, once for an untrained AI ("fresh") and once
  for the head start ("head"). Versions in between are placed by their raw strength, which is counted in training.
  docs/RATINGS.md explains the method.
*/

/* 0 for an untrained version, 1 for one as strong as the head start. raw: Elo gained in training */
const strength = v => clamp((v.raw || 0) / LEVELS.headRaw, 0, 1.12);

/* the rating of step i for a version of strength r */
const rungElo = (i, r) => LEVELS.fresh[i] + (LEVELS.head[i] - LEVELS.fresh[i]) * r;

/* the best rating this version can play at */
const ceiling = v => Math.round(rungElo(LEVELS.steps.length - 1, strength(v)) / 10) * 10;

/* the lowest rating on the slider */
const FLOOR = 400;

/* Playing like an engine. nodes: positions to look at for each move. noise: random error in its judgement, in centipawns. */
function handicap(elo, v) {
  const r = strength(v);
  const S = LEVELS.steps;
  const n = S.length;
  let i = 0;
  while (i < n - 2 && rungElo(i + 1, r) < elo) i++;
  const a = rungElo(i, r);
  const b = rungElo(i + 1, r);
  const t = clamp((elo - a) / (b - a), elo < a ? -1.5 : 0, 1);
  return {
    nodes: Math.round(S[i][0] * (S[i + 1][0] / S[i][0]) ** Math.max(0, t)),
    noise: Math.max(0, S[i][1] + (S[i + 1][1] - S[i][1]) * t)
  };
}

/* Playing like a person has its own scale: the same idea, measured separately. */
const H_STEPS = LEVELS.human.steps;

/* The rating of step i when playing like a person. */
const hElo = (i, r) => LEVELS.human.fresh[i] + (LEVELS.human.head[i] - LEVELS.human.fresh[i]) * r;

/* The best rating this version can reach while playing like a person. */
const humanCeiling = v => Math.min(ceiling(v), Math.round(hElo(H_STEPS.length - 1, strength(v)) / 10) * 10);

/*
  Playing like a person. Each step is [level of player to imitate, looseness, share of moves played on instinct].
  An instinctive move is drawn from the model of human play. For the others the engine calculates first (nodes), and
  natural-looking moves get a head start of beta centipawns.
*/
function humanStyle(elo, v) {
  const r = strength(v);
  const n = H_STEPS.length;
  let i = 0;
  while (i < n - 2 && hElo(i + 1, r) < elo) i++;
  const a = hElo(i, r);
  const b = hElo(i + 1, r);
  const t = clamp((elo - a) / (b - a), 0, 1);
  const [who, temp, instinct] = H_STEPS[i].map((x, k) => x + (H_STEPS[i + 1][k] - x) * t);
  return { elo: who, temp, ...(Math.random() < instinct ? { beta: 0, nodes: 0 } : { beta: 25, nodes: 250000 }) };
}

/* the words below the rating slider */
const eloWord = e =>
  e < 700
    ? 'Just learned the rules'
    : e < 1000
      ? 'Beginner'
      : e < 1300
        ? 'Casual player'
        : e < 1600
          ? 'Keen club player'
          : e < 1900
            ? 'Strong club player'
            : e < 2200
              ? 'Expert'
              : 'Master strength';
