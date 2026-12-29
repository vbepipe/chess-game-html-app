/*
  Games as text: PGN, the standard format for whole games, and FEN, the standard format for one position.
  Nothing here touches the page. app/import-export.js does the saving and opening.
*/

/* How a player is called in a PGN. In a hidden game nobody is told who is who. */
const pgnName = (g, p) =>
  g.hide ? '?' : p.me ? 'Player' : p.name + (p.style === 'human' ? ' (AI, human style)' : p.ai ? ' (AI)' : '');

/* A game as PGN. g: the record of a game, as made by newGame() in app/game.js. */
function writeGame(g) {
  const d = new Date(g.date);
  const I = g.tags || {};
  const was = (k, v) => [k, I[k] || v];
  const ai = g.P.some(p => p.ai);
  const event = g.hide
    ? 'One side is an AI. Which one?'
    : g.mode === 'two'
      ? 'Two-player game'
      : g.mode === 'watch'
        ? 'AI vs AI'
        : 'Game against the AI';
  const T = [
    was('Event', event),
    was('Site', 'Understudy chess'),
    was('Date', d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate())),
    was('Round', '-'),
    ['White', pgnName(g, g.P[0])],
    ['Black', pgnName(g, g.P[1])],
    ['Result', g.result || '*']
  ];
  if (g.tags) {
    for (const k of ['WhiteElo', 'BlackElo']) if (I[k]) T.push([k, I[k]]);
  } else if (ai && !g.hide) {
    g.P.forEach((p, i) => {
      if (p.ai) T.push([['WhiteElo', 'BlackElo'][i], p.elo]);
    });
    g.P.forEach((p, i) => T.push([['WhiteType', 'BlackType'][i], p.ai ? 'program' : 'human']));
  }
  if (g.start !== START_FEN) T.push(['SetUp', '1'], ['FEN', g.start]);
  const opening = I.Opening || (g.start === START_FEN && openingName(g.moves.map(m => m.san)));
  if (opening) T.push(['Opening', opening]);
  // an opened game keeps what its file said about its end, unless it was played on
  const ended = (g.reason === 'file' || !g.result) && I.Termination;
  T.push(['PlyCount', g.moves.length], ['Termination', ended || (g.result ? 'normal' : 'unterminated')]);

  const w = [];
  const blackFirst = g.start.split(' ')[1] === 'b' ? 1 : 0;
  let n = +g.start.split(' ')[5] || 1;
  g.moves.forEach((m, i) => {
    const black = (i + blackFirst) % 2;
    if (!black) w.push(n + '.');
    else if (!i) w.push(n + '...');
    w.push(m.san);
    if (black) n++;
  });
  if (g.reason === 'resign') w.push('{', g.result === '1-0' ? 'Black' : 'White', 'resigns.', '}');
  w.push(g.result || '*');

  const lines = ['']; // the standard asks for lines of less than 80 characters
  for (const x of w) {
    const l = lines.length - 1;
    if ((lines[l] + ' ' + x).length > 79) lines.push(x);
    else lines[l] += (lines[l] ? ' ' : '') + x;
  }
  const quoted = v => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return T.map(([k, v]) => `[${k} "${quoted(v)}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n';
}

/*
  Reads a PGN game or a FEN position. Returns
    {error}                        a sentence for the person
    {start}                        a position to play from
    {start, moves, tags, result}   a game; moves are engine moves, result is '' for an unfinished game
  Comments, side lines and marks are skipped. Of a file with many games, only the first one is read.
*/
function readGame(text) {
  text = text.trim();
  if (!text) return { error: 'Paste a PGN game or a FEN position first.' };
  const X = ChessEngine(8);

  if (/^\w+(\/\w+){3,}(\s|$)/.test(text)) {
    // several slashes in the first word: a position
    const error = X.setFen(text);
    if (error) return { error };
    if (X.status()) return { error: 'The game is already over in that position.' };
    return { start: X.getFen() };
  }

  const tags = {};
  const tag = /(?:\s|%.*$)*\[\s*(\w+)\s+"(.*?)"\s*\]/my;
  let at = 0;
  let t;
  while ((t = tag.exec(text))) {
    if (!Object.hasOwn(tags, t[1])) tags[t[1]] = t[2].replace(/\\(.)/g, '$1');
    at = tag.lastIndex;
  }
  let body = text.slice(at);
  const next = body.search(/^\s*\[\w+\s+"/m); // here the next game begins
  if (next >= 0) body = body.slice(0, next);
  body = body
    .replace(/^%.*$/gm, '')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/;[^\n]*/g, ' ');
  let before;
  do {
    before = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  } while (body !== before); // side lines can hold side lines

  if (tags.Variant && !/^(standard|from position|normal|chess)$/i.test(tags.Variant)) {
    return { error: 'That is a game of ' + tags.Variant.slice(0, 40) + '. Only standard chess can be opened.' };
  }
  const error = X.setFen(tags.FEN || START_FEN);
  if (error) return { error };

  const start = X.getFen();
  const moves = [];
  const over = /^(1-0|0-1|1\/2-1\/2)$/;
  let result = '';
  for (let w of body.split(/\s+/)) {
    w = w.replace(/^\d+\.+/, '');
    if (over.test(w) || w === '*') {
      result = w;
      break;
    }
    if ((!/[a-hO0]/.test(w) && w !== '--') || /^(\d+|\$\d+|e\.?p\.?)$/.test(w)) continue; // move numbers, marks such as +- or $1, and "e.p."
    const number = X.getFen().split(' ')[5];
    const m = X.fromSan(w);
    if (!m) {
      return {
        error: moves.length
          ? `Move ${number} ("${w.slice(0, 12)}") can't be played in that game.`
          : 'That does not look like a PGN game or a FEN position.'
      };
    }
    moves.push(m);
    X.make(m);
  }
  if (!moves.length) return { error: 'That game has no moves in it.' };
  if (!result || result === '*') result = over.test(tags.Result) ? tags.Result : '';
  return { start, moves, tags, result };
}
