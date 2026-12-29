/*
  Saving, copying and opening games. The formats themselves are in core/pgn.js.
*/

/* "Download PGN". */
async function savePgn() {
  const d = new Date(G.date);
  const n =
    'understudy-' +
    d.getFullYear() +
    '-' +
    pad2(d.getMonth() + 1) +
    '-' +
    pad2(d.getDate()) +
    '-' +
    pad2(d.getHours()) +
    pad2(d.getMinutes()) +
    '.pgn';
  if (await download(n, writeGame(G), 'application/x-chess-pgn')) toast('Downloaded ' + n);
  else toast('This browser blocked the download. Use Copy PGN instead.');
}

/* Copies text to the clipboard. what: the word for the message. */
async function copy(t, what) {
  try {
    await navigator.clipboard.writeText(t);
    toast(what + ' copied');
  } catch (e) {
    const a = document.createElement('textarea');
    a.value = t;
    document.body.append(a);
    a.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (x) {}
    a.remove();
    toast(ok ? what + ' copied' : 'This browser blocked copying.');
  }
}

/* Opens pasted text or the contents of a file, or says what is wrong with it. */
function openText(text) {
  const r = readGame(text);
  note('pasteMsg', r.error || '', 'bad');
  if (!r.error) openGame(r.start, r.moves, r.tags, r.result);
}

/* Opens a position to play from, or a whole game to look through. */
function openGame(start, mv, tags, res) {
  $('paste').value = '';
  $('opener').open = false;
  series = [0, 0, 0];
  if (!mv) {
    newGame({ start });
    showBoard();
    return;
  }
  const who = k => (tags[k] && !/^\?+$/.test(tags[k]) ? tags[k] : k);
  newGame({ start, players: [{ name: who('White') }, { name: who('Black') }], mode: 'two' });
  for (const m of mv) record(m);
  G.tags = { Event: '?', Site: '?', Date: '????.??.??', Round: '?' };
  for (const k of ['Event', 'Site', 'Date', 'Round', 'WhiteElo', 'BlackElo', 'Opening', 'Termination']) {
    if (tags[k]) G.tags[k] = tags[k].slice(0, 200);
  }
  const st = E.status();
  const last = G.moves.length;
  if (st === 'checkmate') G.result = E.side ? '1-0' : '0-1';
  else if (st === 'stalemate') G.result = '1/2-1/2';
  else if (res) G.result = res;
  else if (st) G.result = '1/2-1/2'; // the board decides first, then the file
  if (G.result) {
    G.reason = 'file';
    G.scores[last] = G.result === '1-0' ? 30000 : G.result === '0-1' ? -30000 : 0;
  }
  G.view = -1;
  goTo(last);
  keep();
  showBoard();
  if (G.result) {
    learnFrom(G).then(t => {
      if (t) toast(t);
    });
  }
  if (!G.willLearn) rescore();
}
