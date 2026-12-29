/*
  Who is playing: the choices made on the setup screen (cfg), and the two players of a game made from them.
*/

/* The choices on the setup screen. elo, ver and style have three slots: 0 and 1 are White and Black in AI vs AI,
   2 is the AI you play against, which is always the current version. */
const cfg = Object.assign(
  { mode: 'ai', side: 'w', elo: [], ver: [], speed: 1, again: false, style: [], pause: 'short', hide: false },
  store.get('cfg') || {}
);

{
  const at = (k, i, ok, d) => {
    const a = Array.isArray(cfg[k]) ? cfg[k] : [];
    const v = a[i] === undefined ? a[0] : a[i];
    return ok(v) ? v : d;
  };
  cfg.elo = [0, 1, 2].map(i => at('elo', i, v => v >= 400 && v <= 2400, 1000));
  cfg.style = [0, 1, 2].map(i => at('style', i, v => v === 'human', 'engine'));
  cfg.ver = [
    at('ver', 0, v => v !== undefined && v !== null, 'now'),
    at('ver', 1, v => v !== undefined && v !== null, 'now'),
    'now'
  ];
  if (!['ai', 'two', 'watch'].includes(cfg.mode)) cfg.mode = 'ai';
  if (!['w', 'r', 'b'].includes(cfg.side)) cfg.side = 'w';
  if (![0, 1, 2].includes(cfg.speed)) cfg.speed = 1;
}

/* From the choice in "Which AI" to a version. */
const versionOf = k =>
  k === 'now' ? champ() : k === 'head' ? HEAD : B.versions.find(v => String(v.id) === String(k) && !v.head) || champ();

/* verName: "version 3". theVer: "the head start", for use in a sentence. */
const verName = v => (v === HEAD || v.head ? 'head start' : v.id === 0 ? 'original' : 'version ' + v.id);
const theVer = v => (/^v/.test(verName(v)) ? '' : 'the ') + verName(v);

/* Which hat the puppet wears: it grows with the versions. */
const hat = v => (v === HEAD || v.head ? 12 : v.id);

/* styleOf: "engine" or "human". maxElo: the highest rating this side can be set to. */
const styleOf = i => (cfg.style[i] === 'human' ? 'human' : 'engine');
const maxElo = i => (styleOf(i) === 'human' ? humanCeiling : ceiling)(versionOf(cfg.ver[i]));

/* After the learning file changed: forget versions that are gone, and ratings that are out of reach. */
function syncPlayers() {
  for (const i of [0, 1, 2]) {
    if (cfg.ver[i] !== 'now' && cfg.ver[i] !== 'head' && !B.versions.some(v => String(v.id) === String(cfg.ver[i]))) {
      cfg.ver[i] = 'now';
    }
    cfg.elo[i] = Math.min(cfg.elo[i], maxElo(i));
  }
  if (G && G.ghost) G.P = makePlayers(G.mode, true);
}

/* The two players, White first. preview: for the setup screen, where Random has not been drawn yet. */
function makePlayers(mode, preview) {
  const ai = i => {
    const v = versionOf(cfg.ver[i]);
    return {
      ai: true,
      ver: v,
      elo: Math.min(cfg.elo[i], maxElo(i)),
      style: styleOf(i),
      name: 'Understudy' + (mode === 'watch' ? ' ' + verName(v) : '')
    };
  };
  if (mode === 'two') return [{ name: 'White' }, { name: 'Black' }];
  if (mode === 'watch') return [ai(0), ai(1)];
  const me = cfg.side === 'b' || (cfg.side === 'r' && !preview && Math.random() < 0.5) ? 1 : 0;
  const p = [null, null];
  p[me] = { name: 'You', me: true };
  p[me ^ 1] = ai(2);
  return p;
}
