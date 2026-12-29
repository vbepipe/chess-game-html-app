/*
  The learning file as text: making it, writing it, and reading it back.
  docs/DATA_FORMATS.md lists every field.
*/

/* The learning file of an AI that has not learned anything yet. */
function newBrain(weights) {
  return {
    format: 'understudy-learning',
    version: 1,
    created: Date.now(),
    saved: 0,
    champion: 0,
    versions: [{ id: 0, w: weights, raw: 0, date: Date.now(), games: 0 }],
    challenger: { w: null, fails: 0 },
    study: { ...STUDY0 },
    studyLog: [],
    depth: 700,
    memory: {},
    totals: { real: 0, practice: 0, match: 0, cycles: 0 },
    games: []
  };
}

/* FNV-1a. It finds accidental damage; it is not a protection against tampering. */
function checksum(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/* The learning file as text, with its checksum in front. */
function writeBrain(b) {
  const o = { ...b, saved: Date.now() };
  delete o.checksum;
  return JSON.stringify({ checksum: checksum(JSON.stringify(o)), ...o });
}

/*
  Reads the text of a learning file. Returns {brain, damaged} or {error}; damaged means that the checksum disagrees.
  Everything is checked and put within bounds, so a damaged or edited file cannot break the game.
*/
function readBrain(text) {
  let o;
  try {
    o = JSON.parse(text);
  } catch (e) {
    return { error: 'This file is not readable JSON. It may be cut short. Try an earlier copy.' };
  }
  if (!o || o.format !== 'understudy-learning') return { error: 'This is not an Understudy learning file.' };
  if (o.version > 1) return { error: 'This file was made by a newer version of the app.' };
  const sum = o.checksum;
  delete o.checksum;
  const damaged = sum !== checksum(JSON.stringify(o));

  const X = ChessEngine(6);
  const num = (x, d) => (typeof x === 'number' && isFinite(x) ? x : d);
  const usable = w =>
    Array.isArray(w) && w.length === X.NW && w.every(x => typeof x === 'number' && isFinite(x) && Math.abs(x) < 5000);
  const vs = Array.isArray(o.versions) ? o.versions.filter(v => v && usable(v.w)) : [];
  if (!vs.length) return { error: 'The file holds no usable version of the AI.' };

  const n = newBrain(vs[0].w);
  n.created = num(o.created, Date.now());
  n.saved = num(o.saved, 0);
  n.versions = vs.map((v, i) => ({
    id: num(v.id, i),
    w: v.w,
    raw: num(v.raw, 0),
    date: num(v.date, 0),
    games: num(v.games, 0),
    head: !!v.head,
    match: v.match && { w: num(v.match.w, 0), d: num(v.match.d, 0), l: num(v.match.l, 0) }
  }));
  n.champion = clamp(num(o.champion, vs.length - 1) | 0, 0, vs.length - 1);
  if (o.challenger && usable(o.challenger.w)) n.challenger = { w: o.challenger.w, fails: num(o.challenger.fails, 0) };
  const st = o.study || {};
  for (const k in STUDY0) n.study[k] = clamp(num(st[k], STUDY0[k]), ...STUDY_RANGE[k]);
  n.depth = clamp(num(o.depth, 700), 300, 3000);
  for (const k in n.totals) n.totals[k] = Math.max(0, num((o.totals || {})[k], 0));
  if (Array.isArray(o.studyLog)) n.studyLog = o.studyLog.slice(-60);
  if (Array.isArray(o.games)) {
    n.games = o.games
      .filter(g => g && typeof g.m === 'string' && (!g.s || (typeof g.s === 'string' && !X.setFen(g.s))))
      .slice(-300);
  }
  if (o.memory && typeof o.memory === 'object') {
    for (const k in o.memory) {
      const m = o.memory[k];
      if (
        /^[0-9a-z]{2,20}$/.test(k) &&
        Array.isArray(m) &&
        m.length === 3 &&
        m.every(x => typeof x === 'number' && isFinite(x)) &&
        m[0] > 0
      ) {
        n.memory[k] = m;
      }
    }
  }
  return { brain: n, damaged };
}
