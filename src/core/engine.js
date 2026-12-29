/*
  ChessEngine: the rules of chess, a judgement of positions that can be learned, and the search for a good move.

  Everything is inside one function, because the page sends its source code to the workers with toString(). Every call
  makes an independent engine that holds one position. docs/ENGINE.md explains the ideas and lists the functions.

  Squares   0x88 board: square = rank * 16 + file, so a1 = 0, h1 = 7, a8 = 112. A number with a bit of 0x88 set is off
            the board, which makes the edges cheap to test.
  Pieces    type (1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king), plus 8 for Black. 0 is an empty square.
  Sides     0 White, 1 Black. In the code "us" is the side to move, and "by" is the side that attacks.
  Scores    hundredths of a pawn (centipawns). MATE minus the number of half-moves means a forced mate.
*/
/* ttBits: size of the table of positions already searched, as a power of two (default 17). */
function ChessEngine(ttBits) {
  const MATE = 30000;
  const INF = 32000;
  const MAXPLY = 64;
  const NDIR = [31, 33, 14, 18, -31, -33, -14, -18];
  const KDIR = [1, -1, 16, -16, 15, 17, -15, -17];
  const BDIR = [15, 17, -15, -17];
  const RDIR = [1, -1, 16, -16];
  const PV = [0, 100, 320, 330, 500, 900, 0];
  const PHASE = [0, 0, 1, 1, 2, 4, 0];

  /* ---- evaluation features: each has a middlegame and an endgame weight ---- */

  /*
    The ideas besides "what is this piece worth on this square". docs/ENGINE.md describes each one. To add an idea,
    add its name here and count it in count(). That changes the number of weights, so read "Changing the evaluation"
    in docs/DEVELOPMENT.md first.
  */
  const EXTRA = [
    'mobN',
    'mobB',
    'mobR',
    'mobQ',
    'bishopPair',
    'doubled',
    'isolated',
    'connected',
    'pass2',
    'pass3',
    'pass4',
    'pass5',
    'pass6',
    'pass7',
    'passKing',
    'rookOpen',
    'rookSemi',
    'shield',
    'kingOpen',
    'kingAttack',
    'pawnThreat',
    'outpost',
    'tempo'
  ];
  const F_PST = 5;
  const F_EX = 5 + 192;
  const NF = F_EX + EXTRA.length;
  const NW = NF * 2;
  const X = {};
  EXTRA.forEach((n, i) => {
    X[n] = i;
  });
  const X_MOB = X.mobN;
  const X_PAIR = X.bishopPair;
  const X_DBL = X.doubled;
  const X_ISO = X.isolated;
  const X_CON = X.connected;
  const X_PASS = X.pass2;
  const X_PK = X.passKing;
  const X_RO = X.rookOpen;
  const X_RS = X.rookSemi;
  const X_SH = X.shield;
  const X_KO = X.kingOpen;
  const X_KA = X.kingAttack;
  const X_PT = X.pawnThreat;
  const X_OUT = X.outpost;
  const X_TEMPO = X.tempo;
  const NX = EXTRA.length;

  /* The weights of an untrained AI: it knows what the pieces are worth, and nothing else. */
  function freshWeights() {
    const w = new Array(NW).fill(0);
    [100, 320, 330, 500, 900].forEach((v, i) => {
      w[2 * i] = v;
      w[2 * i + 1] = v;
    });
    return w;
  }

  /* Value of every piece on every square, in tenths of a centipawn, for the middlegame and the endgame. */
  const mgT = new Int32Array(16 * 128);
  const egT = new Int32Array(16 * 128);
  const xM = new Float64Array(NX);
  const xE = new Float64Array(NX);

  /*
    Which weight belongs to a piece type on a square. The left and right half of the board share weights, and Black
    sees the board from the other side.
  */
  function pstIndex(type, sq, black) {
    let r = sq >> 4;
    const f = sq & 7;
    if (black) r = 7 - r;
    return F_PST + (type - 1) * 32 + r * 4 + (f < 4 ? f : 7 - f);
  }

  /*
    Loads learned weights. They are unpacked into tables, so that put(), take() and slide() can keep the sums up to
    date.
  */
  function setWeights(w) {
    for (let t = 1; t <= 6; t++) {
      for (let c = 0; c < 2; c++) {
        for (let s = 0; s < 128; s++) {
          if (s & 0x88) continue;
          const i = pstIndex(t, s, c);
          const p = t | (c << 3);
          const sg = c ? -1 : 1;
          const m = t < 6 ? w[2 * (t - 1)] : 0;
          const e = t < 6 ? w[2 * (t - 1) + 1] : 0;
          mgT[p * 128 + s] = sg * Math.round(10 * (m + w[2 * i]));
          egT[p * 128 + s] = sg * Math.round(10 * (e + w[2 * i + 1]));
        }
      }
    }
    for (let i = 0; i < NX; i++) {
      xM[i] = w[2 * (F_EX + i)] * 10;
      xE[i] = w[2 * (F_EX + i) + 1] * 10;
    }
    mg = eg = 0;
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < pcount[c]; i++) {
        const s = plist[c * 16 + i];
        const k = board[s] * 128 + s;
        mg += mgT[k];
        eg += egT[k];
      }
    }
    ttClear();
  }

  /* ---- position ---- */
  const board = new Uint8Array(160);
  const plist = new Uint8Array(32);
  const pcount = new Uint8Array(2);
  const pidx = new Uint8Array(128);
  const king = new Uint8Array(2);
  let side = 0;
  let castle = 0;
  let ep = 0;
  let half = 0;
  let full = 1;
  let hLo = 0;
  let hHi = 0;
  let mg = 0;
  let eg = 0;
  let phase = 0;
  const npm = new Int32Array(2);
  const pawns = new Int32Array(2);

  /* What cannot be worked out backwards is stored for every half-move, to take moves back and to find repetitions.
     gp counts half-moves since the position was set up. HS is more than any real game needs. */
  let gp = 0;
  const HS = 12000;
  const sCastle = new Uint8Array(HS);
  const sEp = new Uint8Array(HS);
  const sHalf = new Uint16Array(HS);
  const sLo = new Int32Array(HS);
  const sHi = new Int32Array(HS);
  const sMove = new Int32Array(HS);

  let seed = 0x9e3779b9 | 0;

  /*
    A random generator with a fixed start, so that hash keys are the same in every engine and after every reload. The
    position memory in the learning file depends on that: never change this, or the order of the calls below.
  */
  function rnd32() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed | 0;
  }
  const zLo = new Int32Array(16 * 128);
  const zHi = new Int32Array(16 * 128);
  const zcLo = new Int32Array(16);
  const zcHi = new Int32Array(16);
  const zeLo = new Int32Array(128);
  const zeHi = new Int32Array(128);
  for (let i = 0; i < zLo.length; i++) {
    zLo[i] = rnd32();
    zHi[i] = rnd32();
  }
  for (let i = 0; i < 16; i++) {
    zcLo[i] = rnd32();
    zcHi[i] = rnd32();
  }
  for (let i = 0; i < 128; i++) {
    zeLo[i] = rnd32();
    zeHi[i] = rnd32();
  }
  const zsLo = rnd32();
  const zsHi = rnd32();
  zeLo[0] = zeHi[0] = 0;

  /* Castling rights that survive when a square is touched: 1 White short, 2 White long, 4 Black short, 8 Black long. */
  const cMask = new Uint8Array(128).fill(15);
  cMask[0x00] = 13;
  cMask[0x04] = 12;
  cMask[0x07] = 14;
  cMask[0x70] = 7;
  cMask[0x74] = 3;
  cMask[0x77] = 11;

  /*
    Puts a piece on an empty square. put(), take() and slide() keep everything up to date that depends on the pieces:
    the piece lists, the hash, the sums of the evaluation and the counts of material.
  */
  function put(p, s) {
    const c = p >> 3;
    const n = pcount[c]++;
    board[s] = p;
    plist[c * 16 + n] = s;
    pidx[s] = n;
    const k = p * 128 + s;
    hLo ^= zLo[k];
    hHi ^= zHi[k];
    mg += mgT[k];
    eg += egT[k];
    const t = p & 7;
    phase += PHASE[t];
    if (t === 6) king[c] = s;
    else if (t === 1) pawns[c]++;
    else npm[c] += PV[t];
  }

  /* Removes the piece on square s. */
  function take(s) {
    const p = board[s];
    const c = p >> 3;
    const n = pidx[s];
    const l = plist[c * 16 + --pcount[c]];
    plist[c * 16 + n] = l;
    pidx[l] = n;
    board[s] = 0;
    const k = p * 128 + s;
    hLo ^= zLo[k];
    hHi ^= zHi[k];
    mg -= mgT[k];
    eg -= egT[k];
    const t = p & 7;
    phase -= PHASE[t];
    if (t === 1) pawns[c]--;
    else if (t !== 6) npm[c] -= PV[t];
  }

  /* Moves a piece from square a to the empty square b. */
  function slide(a, b) {
    const p = board[a];
    const c = p >> 3;
    const n = pidx[a];
    board[a] = 0;
    board[b] = p;
    plist[c * 16 + n] = b;
    pidx[b] = n;
    const k = p * 128 + a;
    const m = p * 128 + b;
    hLo ^= zLo[k] ^ zLo[m];
    hHi ^= zHi[k] ^ zHi[m];
    mg += mgT[m] - mgT[k];
    eg += egT[m] - egT[k];
    if ((p & 7) === 6) king[c] = b;
  }

  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  /*
    Sets up a position from FEN. Returns an empty text, or a sentence that says what is wrong. After an error the
    position may be half set up, so set another one.
  */
  function setFen(fen) {
    const t = String(fen).trim().split(/\s+/);
    const rows = (t[0] || '').split('/');
    if (rows.length !== 8) return 'A position needs 8 ranks.';
    const sqs = [];
    let wk = 0;
    let bk = 0;
    for (let r = 0; r < 8; r++) {
      let f = 0;
      for (const ch of rows[r]) {
        if (ch >= '1' && ch <= '8') {
          f += +ch;
          continue;
        }
        const i = 'PNBRQKpnbrqk'.indexOf(ch);
        if (i < 0 || f > 7) return 'Unknown piece "' + ch + '".';
        const p = i < 6 ? i + 1 : i - 6 + 9;
        if (p === 6) wk++;
        if (p === 14) bk++;
        if ((p & 7) === 1 && (r === 0 || r === 7)) return 'A pawn cannot stand on the first or last rank.';
        sqs.push([p, (7 - r) * 16 + f]);
        f++;
      }
      if (f !== 8) return 'Rank ' + (8 - r) + ' does not add up to 8 squares.';
    }
    if (wk !== 1 || bk !== 1) return 'Each side needs exactly one king.';
    for (const c of [0, 8]) {
      // could this side's pieces have come from a real game?
      const n = t => sqs.filter(x => x[0] === (t | c)).length;
      const extra = Math.max(0, n(2) - 2) + Math.max(0, n(3) - 2) + Math.max(0, n(4) - 2) + Math.max(0, n(5) - 1);
      if (n(1) > 8) return 'A side has more than 8 pawns.';
      if (extra > 8 - n(1)) return 'A side has more pieces than its pawns could have promoted to.';
    }
    board.fill(0);
    pcount.fill(0);
    npm.fill(0);
    pawns.fill(0);
    hLo = hHi = mg = eg = phase = 0;
    gp = 0;
    for (const [p, s] of sqs) put(p, s);
    side = t[1] === 'b' ? 1 : 0;
    castle = 0;
    const cr = t[2] || '-';
    if (cr.includes('K') && board[4] === 6 && board[7] === 4) castle |= 1;
    if (cr.includes('Q') && board[4] === 6 && board[0] === 4) castle |= 2;
    if (cr.includes('k') && board[0x74] === 14 && board[0x77] === 12) castle |= 4;
    if (cr.includes('q') && board[0x74] === 14 && board[0x70] === 12) castle |= 8;
    ep = 0;
    if (t[3] && (side ? /^[a-h]3$/ : /^[a-h]6$/).test(t[3])) {
      const e = sq(t[3]);
      if (!board[e + (side ? -16 : 16)] && epUsable(e, side)) ep = e;
    }
    half = Math.max(0, parseInt(t[4]) || 0);
    full = Math.max(1, parseInt(t[5]) || 1);
    hLo ^= zcLo[castle] ^ zeLo[ep];
    hHi ^= zcHi[castle] ^ zeHi[ep];
    if (side) {
      hLo ^= zsLo;
      hHi ^= zsHi;
    }
    if (attacked(king[side ^ 1], side)) return 'The side not to move is in check.';
    return '';
  }

  /*
    Is there a pawn of side "by" that may take en passant on square e, without leaving its own king in check? The en
    passant square is only kept when this is true, as in the FEN of other chess programs.
  */
  function epUsable(e, by) {
    const p = by ? 9 : 1;
    const at = e + (by ? 16 : -16);
    const foe = by ? 1 : 9;
    if (board[e] || board[at] !== foe) return false;
    for (let k = -1; k <= 1; k += 2) {
      const a = at + k;
      if (a & 0x88 || board[a] !== p) continue;
      board[a] = board[at] = 0;
      board[e] = p;
      const ok = !attacked(king[by], by ^ 1);
      board[a] = p;
      board[at] = foe;
      board[e] = 0;
      if (ok) return true;
    }
    return false;
  }

  /* The position as FEN. */
  function getFen() {
    let o = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = board[r * 16 + f];
        if (!p) {
          e++;
          continue;
        }
        if (e) {
          o += e;
          e = 0;
        }
        o += '.PNBRQK..pnbrqk'[p];
      }
      if (e) o += e;
      if (r) o += '/';
    }
    const c = (castle & 1 ? 'K' : '') + (castle & 2 ? 'Q' : '') + (castle & 4 ? 'k' : '') + (castle & 8 ? 'q' : '');
    return o + ' ' + (side ? 'b' : 'w') + ' ' + (c || '-') + ' ' + (ep ? name(ep) : '-') + ' ' + half + ' ' + full;
  }

  /* name(4) is "e1". sq("e1") is 4. */
  function name(s) {
    return 'abcdefgh'[s & 7] + ((s >> 4) + 1);
  }
  function sq(n) {
    return (n.charCodeAt(1) - 49) * 16 + n.charCodeAt(0) - 97;
  }

  /* Is square s attacked by side "by"? */
  function attacked(s, by) {
    const c = by << 3;
    let t;
    if (by) {
      t = s + 15;
      if (!(t & 0x88) && board[t] === 9) return true;
      t = s + 17;
      if (!(t & 0x88) && board[t] === 9) return true;
    } else {
      t = s - 15;
      if (!(t & 0x88) && board[t] === 1) return true;
      t = s - 17;
      if (!(t & 0x88) && board[t] === 1) return true;
    }
    for (let i = 0; i < 8; i++) {
      t = s + NDIR[i];
      if (!(t & 0x88) && board[t] === (2 | c)) return true;
    }
    for (let i = 0; i < 4; i++) {
      const d = BDIR[i];
      t = s + d;
      if (!(t & 0x88) && board[t] === (6 | c)) return true;
      while (!(t & 0x88)) {
        const p = board[t];
        if (p) {
          if (p === (3 | c) || p === (5 | c)) return true;
          break;
        }
        t += d;
      }
    }
    for (let i = 0; i < 4; i++) {
      const d = RDIR[i];
      t = s + d;
      if (!(t & 0x88) && board[t] === (6 | c)) return true;
      while (!(t & 0x88)) {
        const p = board[t];
        if (p) {
          if (p === (4 | c) || p === (5 | c)) return true;
          break;
        }
        t += d;
      }
    }
    return false;
  }

  /* A move is one number: from | to << 7 | captured piece << 14 | promotion type << 18 | flag << 21.
     Flags: 1 en passant, 2 castling, 3 a pawn's double step. MV holds moves and MS their order, 256 for every ply. */
  const MV = new Int32Array(MAXPLY * 256 + 256);
  const MS = new Int32Array(MAXPLY * 256 + 256);

  /*
    Writes the moves of the side to move into MV from index "at", and returns the index after the last one. The moves
    may leave the king in check; make() finds that out. capsOnly: only captures and promotions to a queen.
  */
  function gen(at, capsOnly) {
    let n = at;
    const us = side;
    const cnt = pcount[us];
    for (let i = 0; i < cnt; i++) {
      const s = plist[us * 16 + i];
      const t = board[s] & 7;
      if (t === 1) {
        const d = us ? -16 : 16;
        const last = us ? 0 : 7;
        const u = s + d;
        if (!board[u]) {
          if (u >> 4 === last) {
            for (let q = 5; q >= 2; q--) if (!capsOnly || q === 5) MV[n++] = s | (u << 7) | (q << 18);
          } else if (!capsOnly) {
            MV[n++] = s | (u << 7);
            if (s >> 4 === (us ? 6 : 1) && !board[u + d]) MV[n++] = s | ((u + d) << 7) | (3 << 21);
          }
        }
        for (let k = -1; k <= 1; k += 2) {
          const c = u + k;
          if (c & 0x88) continue;
          const p = board[c];
          if (p && p >> 3 !== us) {
            if (c >> 4 === last) {
              for (let q = 5; q >= 2; q--) MV[n++] = s | (c << 7) | (p << 14) | (q << 18);
            } else {
              MV[n++] = s | (c << 7) | (p << 14);
            }
          } else if (ep && c === ep) {
            MV[n++] = s | (c << 7) | ((us ? 1 : 9) << 14) | (1 << 21);
          }
        }
      } else if (t === 2 || t === 6) {
        const D = t === 2 ? NDIR : KDIR;
        for (let k = 0; k < 8; k++) {
          const c = s + D[k];
          if (c & 0x88) continue;
          const p = board[c];
          if (!p) {
            if (!capsOnly) MV[n++] = s | (c << 7);
          } else if (p >> 3 !== us) {
            MV[n++] = s | (c << 7) | (p << 14);
          }
        }
        if (t === 6 && !capsOnly) {
          const K = us ? 4 : 1;
          const Qs = us ? 8 : 2;
          const th = us ^ 1;
          if (castle & K && !board[s + 1] && !board[s + 2] && !attacked(s, th) && !attacked(s + 1, th)) {
            MV[n++] = s | ((s + 2) << 7) | (2 << 21);
          }
          if (
            castle & Qs &&
            !board[s - 1] &&
            !board[s - 2] &&
            !board[s - 3] &&
            !attacked(s, th) &&
            !attacked(s - 1, th)
          ) {
            MV[n++] = s | ((s - 2) << 7) | (2 << 21);
          }
        }
      } else {
        const hi = t === 5 ? 8 : 4;
        const D = t === 5 ? KDIR : t === 4 ? RDIR : BDIR;
        for (let k = 0; k < hi; k++) {
          const d = D[k];
          let c = s + d;
          while (!(c & 0x88)) {
            const p = board[c];
            if (!p) {
              if (!capsOnly) MV[n++] = s | (c << 7);
            } else {
              if (p >> 3 !== us) MV[n++] = s | (c << 7) | (p << 14);
              break;
            }
            c += d;
          }
        }
      }
    }
    return n;
  }

  /* Plays a move. If it leaves the own king in check it is taken back at once, and the result is false. */
  function make(m) {
    const a = m & 127;
    const b = (m >> 7) & 127;
    const cap = (m >> 14) & 15;
    const pr = (m >> 18) & 7;
    const fl = m >> 21;
    const us = side;
    sCastle[gp] = castle;
    sEp[gp] = ep;
    sHalf[gp] = half;
    sLo[gp] = hLo;
    sHi[gp] = hHi;
    sMove[gp] = m;
    gp++;
    half = cap || (board[a] & 7) === 1 ? 0 : half + 1;
    if (cap) take(fl === 1 ? b + (us ? 16 : -16) : b);
    slide(a, b);
    if (pr) {
      take(b);
      put(pr | (us << 3), b);
    }
    if (fl === 2) {
      if (b > a) slide(a + 3, a + 1);
      else slide(a - 4, a - 1);
    }
    const oc = castle;
    const oe = ep;
    castle &= cMask[a] & cMask[b];
    side = us ^ 1;
    ep = 0;
    if (fl === 3) {
      const e = (a + b) >> 1;
      if (epUsable(e, side)) ep = e;
    }
    hLo ^= zcLo[oc] ^ zcLo[castle] ^ zeLo[oe] ^ zeLo[ep] ^ zsLo;
    hHi ^= zcHi[oc] ^ zcHi[castle] ^ zeHi[oe] ^ zeHi[ep] ^ zsHi;
    if (us) full++;
    if (attacked(king[us], side)) {
      unmake();
      return false;
    }
    return true;
  }

  /* Takes the last move back. */
  function unmake() {
    const m = sMove[--gp];
    const a = m & 127;
    const b = (m >> 7) & 127;
    const cap = (m >> 14) & 15;
    const pr = (m >> 18) & 7;
    const fl = m >> 21;
    const us = side ^ 1;
    side = us;
    if (us) full--;
    if (fl === 2) {
      if (b > a) slide(a + 1, a + 3);
      else slide(a - 1, a - 4);
    }
    if (pr) {
      take(b);
      put(1 | (us << 3), b);
    }
    slide(b, a);
    if (cap) put(cap, fl === 1 ? b + (us ? 16 : -16) : b);
    castle = sCastle[gp];
    ep = sEp[gp];
    half = sHalf[gp];
    hLo = sLo[gp];
    hHi = sHi[gp];
  }

  /* Passes, for the search: if doing nothing is already good enough, the position is good. */
  function makeNull() {
    sCastle[gp] = castle;
    sEp[gp] = ep;
    sHalf[gp] = half;
    sLo[gp] = hLo;
    sHi[gp] = hHi;
    sMove[gp] = 0;
    gp++;
    hLo ^= zeLo[ep] ^ zsLo;
    hHi ^= zeHi[ep] ^ zsHi;
    ep = 0;
    side ^= 1;
    half = 0;
  }
  function unmakeNull() {
    gp--;
    side ^= 1;
    ep = sEp[gp];
    half = sHalf[gp];
    hLo = sLo[gp];
    hHi = sHi[gp];
  }

  /* All legal moves. */
  function legal() {
    const n = gen(0, false);
    const o = [];
    const l = Array.from(MV.subarray(0, n));
    for (const m of l) {
      if (make(m)) {
        unmake();
        o.push(m);
      }
    }
    return o;
  }

  /* Is the side to move in check? */
  function inCheck() {
    return attacked(king[side], side ^ 1);
  }

  /* How many times the position has been on the board since the last capture or pawn move. */
  function reps() {
    let n = 1;
    for (let i = gp - 2, k = half - 2; i >= 0 && k >= 0; i -= 2, k -= 2) if (sLo[i] === hLo && sHi[i] === hHi) n++;
    return n;
  }

  /* Neither side has enough pieces to give checkmate: bare kings, one minor piece, or only bishops on one colour. */
  function insufficient() {
    if (pawns[0] || pawns[1]) return false;
    let minors = 0;
    let kn = 0;
    let col = 0;
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < pcount[c]; i++) {
        const s = plist[c * 16 + i];
        const t = board[s] & 7;
        if (t === 4 || t === 5) return false;
        if (t === 2) {
          kn++;
          minors++;
        }
        if (t === 3) {
          minors++;
          col |= ((s >> 4) + (s & 7)) & 1 ? 1 : 2;
        }
      }
    }
    return minors <= 1 || (kn === 0 && col !== 3);
  }

  /*
    How the game stands: an empty text while it goes on, or "checkmate", "stalemate", "material", "repetition",
    "fifty".
  */
  function status() {
    if (!legal().length) return inCheck() ? 'checkmate' : 'stalemate';
    if (insufficient()) return 'material';
    if (reps() >= 3) return 'repetition';
    if (half >= 100) return 'fifty';
    return '';
  }

  /* ---- notation ---- */

  /* A move as from and to square, such as "e2e4" or "e7e8q". */
  function uci(m) {
    return name(m & 127) + name((m >> 7) & 127) + ((m >> 18) & 7 ? 'pnbrqk'[((m >> 18) & 7) - 1] : '');
  }

  /* The legal move with this uci text, or 0. */
  function fromUci(u) {
    for (const m of legal()) if (uci(m) === u) return m;
    return 0;
  }

  /* A move in standard notation, such as "Nbxd7+". Call it before the move is made. */
  function san(m) {
    const a = m & 127;
    const b = (m >> 7) & 127;
    const cap = (m >> 14) & 15;
    const pr = (m >> 18) & 7;
    const fl = m >> 21;
    const t = board[a] & 7;
    let o;
    if (fl === 2) {
      o = b > a ? 'O-O' : 'O-O-O';
    } else if (t === 1) {
      o = (cap ? 'abcdefgh'[a & 7] + 'x' : '') + name(b) + (pr ? '=' + 'PNBRQK'[pr - 1] : '');
    } else {
      let same = false;
      let sf = false;
      let sr = false;
      for (const x of legal()) {
        const f = x & 127;
        if (f !== a && ((x >> 7) & 127) === b && board[f] === board[a]) {
          same = true;
          if ((f & 7) === (a & 7)) sf = true;
          if (f >> 4 === a >> 4) sr = true;
        }
      }
      o =
        'PNBRQK'[t - 1] +
        (same ? (!sf ? 'abcdefgh'[a & 7] : !sr ? String((a >> 4) + 1) : name(a)) : '') +
        (cap ? 'x' : '') +
        name(b);
    }
    make(m);
    if (inCheck()) o += legal().length ? '+' : '#';
    unmake();
    return o;
  }

  /*
    Reads the usual ways of writing a move: Nf3, Ngf3, Ng1-f3, exd5, e8=Q, e2e4, O-O or 0-0, with or without + # ! ?
    and "e.p.". Returns the legal move, or 0 if there is none or more than one.
  */
  function fromSan(s) {
    s = s.replace(/[+#!?]+$/, '').replace(/e\.?p\.?$/, '');
    const all = legal();
    const hit = [];
    if (/^[O0]-?[O0](-?[O0])?$/i.test(s)) {
      const long = s.replace(/-/g, '').length === 3;
      return all.find(m => m >> 21 === 2 && ((m >> 7) & 127) < (m & 127) === long) || 0;
    }
    const p = s.replace(/[x:=()/-]/g, '').match(/^([PNBRQK]?)([a-h]?)([1-8]?)([a-h][1-8])([NBRQnbrq]?)$/);
    if (!p) return 0;
    for (const m of all) {
      const a = m & 127;
      const pr = (m >> 18) & 7;
      const from = name(a);
      const exact = p[2] && p[3];
      if (name((m >> 7) & 127) !== p[4] || (p[2] && from[0] !== p[2]) || (p[3] && from[1] !== p[3])) continue;
      // no letter means a pawn, unless the square says otherwise
      if (p[1] ? 'PNBRQK'[(board[a] & 7) - 1] !== p[1] : !exact && (board[a] & 7) !== 1) continue;
      if (m >> 21 === 2 && !exact) continue;
      if (pr ? 'PNBRQK'[pr - 1] !== (p[5] || 'Q').toUpperCase() : p[5]) continue;
      hit.push(m);
    }
    return hit.length === 1 ? hit[0] : 0;
  }

  /* ---- evaluation ---- */
  const cnt = new Int32Array(NX);
  const pf = new Uint8Array(20);
  const wMin = new Int8Array(10);
  const bMax = new Int8Array(10);

  /* Looked up with the difference of two squares + 128. dist: king moves from one to the other. near: are they the same
     square or neighbours? */
  const near = new Uint8Array(256);
  const dist = new Uint8Array(256);
  for (let a = 0; a < 128; a++) {
    if (!(a & 0x88)) {
      for (let b = 0; b < 128; b++) {
        if (!(b & 0x88)) {
          const d = Math.max(Math.abs((a >> 4) - (b >> 4)), Math.abs((a & 7) - (b & 7)));
          dist[a - b + 128] = d;
          if (d <= 1) near[a - b + 128] = 1;
        }
      }
    }
  }

  /* How far a square is from the centre, to drive a lone king to the edge. */
  const centre = new Uint8Array(128);
  for (let s = 0; s < 128; s++) {
    if (!(s & 0x88)) {
      const f = s & 7;
      const r = s >> 4;
      centre[s] = Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4);
    }
  }

  /* evaluate() adjusted its last result for an ending that is hard or easy to win; such positions are not learned from. */
  let scaled = false;

  /*
    Counts how often each idea in EXTRA occurs, White minus Black, into cnt.
    pf: pawns on each file (White from 0, Black from 10; files are counted from 1, so that neighbours need no test at
    the edge). wMin and bMax: the rearmost white and black pawn on a file, to find passed pawns.
  */
  function count() {
    cnt.fill(0);
    pf.fill(0);
    wMin.fill(8);
    bMax.fill(-1);
    for (let i = 0, n = pcount[0]; i < n; i++) {
      const s = plist[i];
      if (board[s] === 1) {
        const f = (s & 7) + 1;
        const r = s >> 4;
        pf[f]++;
        if (r < wMin[f]) wMin[f] = r;
      }
    }
    for (let i = 0, n = pcount[1]; i < n; i++) {
      const s = plist[16 + i];
      if (board[s] === 9) {
        const f = (s & 7) + 1;
        const r = s >> 4;
        pf[10 + f]++;
        if (r > bMax[f]) bMax[f] = r;
      }
    }
    // sg: sign, up: one step forward, ek and mk: enemy king and own king, pw: own pawn, F and E: own and enemy files in pf
    for (let c = 0; c < 2; c++) {
      const sg = c ? -1 : 1;
      const up = c ? -16 : 16;
      const ek = king[c ^ 1];
      const mk = king[c];
      const pw = 1 | (c << 3);
      const F = c ? 10 : 0;
      const E = c ? 0 : 10;
      let bishops = 0;
      for (let i = 0, n = pcount[c]; i < n; i++) {
        const s = plist[c * 16 + i];
        const t = board[s] & 7;
        const f = (s & 7) + 1;
        if (t === 1) {
          // pawns; rr: rank as this side sees it
          const r = s >> 4;
          const rr = c ? 7 - r : r;
          if (pf[F + f] > 1) cnt[X_DBL] += sg;
          if (!pf[F + f - 1] && !pf[F + f + 1]) {
            cnt[X_ISO] += sg;
          } else {
            const l = s - 1;
            const g = s + 1;
            const bl = s - up - 1;
            const bg = s - up + 1;
            if (
              (!(l & 0x88) && board[l] === pw) ||
              (!(g & 0x88) && board[g] === pw) ||
              (!(bl & 0x88) && board[bl] === pw) ||
              (!(bg & 0x88) && board[bg] === pw)
            ) {
              cnt[X_CON] += sg;
            }
          }
          // no enemy pawn in front of it, on its own file or next to it
          const passed = c
            ? wMin[f - 1] >= r && wMin[f] > r && wMin[f + 1] >= r
            : bMax[f - 1] <= r && bMax[f] < r && bMax[f + 1] <= r;
          if (passed) {
            cnt[X_PASS + rr - 1] += sg;
            if (rr >= 3) cnt[X_PK] += sg * (dist[ek - s + 128] - dist[mk - s + 128]);
          }
          for (let k = -1; k <= 1; k += 2) {
            const u = s + up + k;
            if (!(u & 0x88)) {
              const p = board[u];
              if (p && p >> 3 !== c && (p & 7) > 1 && (p & 7) < 6) cnt[X_PT] += sg;
            }
          }
        } else if (t === 6) {
          // safety of the king, as long as the enemy has enough pieces to attack it
          if (npm[c ^ 1] > 900) {
            const rr = c ? 7 - (s >> 4) : s >> 4;
            if (rr <= 1) {
              for (let k = -1; k <= 1; k++) {
                const u = s + up + k;
                if (u & 0x88) continue;
                if (board[u] === pw || board[u + up] === pw) cnt[X_SH] += sg;
              }
            }
            for (let k = -1; k <= 1; k++) if (f + k >= 1 && f + k <= 8 && !pf[F + f + k]) cnt[X_KO] += sg;
          }
        } else {
          // knights, bishops, rooks and queens. mob: squares to go to, compared with a usual number. hit: attacked squares
          // on and around the enemy king
          let mob = 0;
          let hit = 0;
          const z = 128 - ek;
          if (t === 2) {
            for (let k = 0; k < 8; k++) {
              const u = s + NDIR[k];
              if (u & 0x88) continue;
              const p = board[u];
              if (!p || p >> 3 !== c) mob++;
              if (near[u + z]) hit++;
            }
            mob -= 4;
          } else {
            const hi = t === 5 ? 8 : 4;
            const D = t === 5 ? KDIR : t === 4 ? RDIR : BDIR;
            for (let k = 0; k < hi; k++) {
              const d = D[k];
              let u = s + d;
              while (!(u & 0x88)) {
                if (near[u + z]) hit++;
                const p = board[u];
                if (p) {
                  if (p >> 3 !== c) mob++;
                  break;
                }
                mob++;
                u += d;
              }
            }
            mob -= t === 3 ? 6 : t === 4 ? 7 : 12;
          }
          cnt[X_MOB + t - 2] += sg * mob;
          cnt[X_KA] += sg * hit;
          if (t === 3) bishops++;
          if (t === 4 && !pf[F + f]) cnt[pf[E + f] ? X_RS : X_RO] += sg;
          // outpost: a knight or bishop on rank 4 to 6, guarded by a pawn
          if (t < 4) {
            const rr = c ? 7 - (s >> 4) : s >> 4;
            if (rr >= 3 && rr <= 5) {
              const bl = s - up - 1;
              const bg = s - up + 1;
              if ((!(bl & 0x88) && board[bl] === pw) || (!(bg & 0x88) && board[bg] === pw)) cnt[X_OUT] += sg;
            }
          }
        }
      }
      if (bishops > 1) cnt[X_PAIR] += sg;
    }
    cnt[X_TEMPO] = side ? -1 : 1;
  }

  /*
    Judges the position without looking ahead: the sum of all weights times how often they apply, between the
    middlegame and the endgame value. Centipawns, seen by the side to move.
  */
  function evaluate() {
    count();
    let m = mg;
    let e = eg;
    for (let i = 0; i < NX; i++) {
      const c = cnt[i];
      if (c) {
        m += c * xM[i];
        e += c * xE[i];
      }
    }
    const ph = phase > 24 ? 24 : phase;
    let v = (m * ph + e * (24 - ph)) / 240;
    scaled = false;
    const up = v > 0 ? 0 : 1;
    const dn = up ^ 1;
    // without pawns, a small advantage in pieces rarely wins; against a bare king, drive it to the edge
    if (!pawns[up]) {
      if (npm[up] - npm[dn] <= 330) {
        v = v / 6;
        scaled = true;
      } else if (!npm[dn] && !pawns[dn]) {
        v += (up ? -1 : 1) * (12 * centre[king[dn]] + 6 * (8 - dist[king[0] - king[1] + 128]));
        scaled = true;
      }
    }
    v = v | 0;
    return side ? -v : v;
  }

  /*
    What evaluate() added up, as a list of [weight, count] pairs, for learning. ph: 24 in a full middlegame, 0 in a
    pawn ending.
  */
  function trace() {
    count();
    const idx = [];
    const val = [];
    const acc = {};
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < pcount[c]; i++) {
        const s = plist[c * 16 + i];
        const t = board[s] & 7;
        const sg = c ? -1 : 1;
        const k = pstIndex(t, s, c);
        acc[k] = (acc[k] || 0) + sg;
        if (t < 6) acc[t - 1] = (acc[t - 1] || 0) + sg;
      }
    }
    for (const k in acc) {
      if (acc[k]) {
        idx.push(+k);
        val.push(acc[k]);
      }
    }
    for (let i = 0; i < NX; i++) {
      if (cnt[i]) {
        idx.push(F_EX + i);
        val.push(cnt[i]);
      }
    }
    return { idx, val, ph: Math.min(24, phase) };
  }

  /* ---- transposition table ---- */
  const TS = 1 << (ttBits || 17);
  const TM = TS - 1;

  /* For every position: hash, best move, score, depth, and kind of score (1 exact, 2 at least, 3 at most). */
  const tK = new Int32Array(TS);
  const tM = new Int32Array(TS);
  const tS = new Int16Array(TS);
  const tD = new Int8Array(TS);
  const tF = new Uint8Array(TS);

  /* Forgets all positions searched so far. Needed when the weights change. */
  function ttClear() {
    tK.fill(0);
    tM.fill(0);
    tD.fill(-1);
    tF.fill(0);
  }

  /* ---- search ---- */

  /* hist and kill: moves that worked before. pvT and pvL: the expected line from every ply. */
  const hist = new Int32Array(16 * 128);
  const kill = new Int32Array(MAXPLY * 2 + 4);
  const pvT = new Int32Array((MAXPLY + 1) * (MAXPLY + 1));
  const pvL = new Uint8Array(MAXPLY + 2);
  let nodes = 0;
  let limit = 0;
  let stopAt = 0;
  let stop = false;
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => Date.now();

  /* Counts a position, and stops the search when its limit is reached. */
  function tick() {
    if (++nodes >= limit) stop = true;
    else if ((nodes & 2047) === 0 && now() > stopAt) stop = true;
  }

  /* The best of the moves that are left, by the order in MS. */
  function pick(a, i, n) {
    let b = i;
    let bs = MS[i];
    for (let j = i + 1; j < n; j++) {
      if (MS[j] > bs) {
        bs = MS[j];
        b = j;
      }
    }
    if (b !== i) {
      const m = MV[b];
      MV[b] = MV[i];
      MV[i] = m;
      MS[b] = MS[i];
      MS[i] = bs;
    }
    return MV[i];
  }

  /* Quiescence search: only captures, until the position is quiet enough to judge. */
  function qs(alpha, beta, ply) {
    pvL[ply] = 0;
    tick();
    if (stop) return 0;
    let best = evaluate(); // nobody is forced to capture, so the value of the position itself is a lower limit
    if (best >= beta || ply >= MAXPLY - 1) return best;
    if (best > alpha) alpha = best;
    const base = best;
    const at = ply * 256;
    const n = gen(at, true);
    const th = side ^ 1;
    for (let i = at; i < n; i++) {
      const m = MV[i];
      const c = (m >> 14) & 7;
      MS[i] = c * 16 - (board[m & 127] & 7) + ((m >> 18) & 7) * 20;
    }
    for (let i = at; i < n; i++) {
      const m = pick(at, i, n);
      const c = (m >> 14) & 7;
      const pr = (m >> 18) & 7;
      const vc = PV[c];
      const va = PV[board[m & 127] & 7];
      if (pr && pr !== 5) continue;
      // not even winning this piece would bring the score up to alpha
      if (!pr && base + vc + 180 <= alpha) continue;
      // a valuable piece takes a cheaper one that a pawn protects
      if (!pr && va > vc + 60) {
        const b = (m >> 7) & 127;
        const u = th ? 16 : -16;
        const p = 1 | (th << 3);
        if ((!((b + u - 1) & 0x88) && board[b + u - 1] === p) || (!((b + u + 1) & 0x88) && board[b + u + 1] === p)) {
          continue;
        }
      }
      if (!make(m)) continue;
      const s = -qs(-beta, -alpha, ply + 1);
      unmake();
      if (stop) return 0;
      if (s > best) {
        best = s;
        if (s > alpha) {
          alpha = s;
          setPv(ply, m);
          if (s >= beta) break;
        }
      }
    }
    return best;
  }

  /* Remembers the best line from this point on. */
  function setPv(ply, m) {
    const b = ply * MAXPLY;
    const n = pvL[ply + 1];
    pvT[b] = m;
    for (let i = 0; i < n; i++) pvT[b + 1 + i] = pvT[b + MAXPLY + i];
    pvL[ply] = n + 1;
  }

  /*
    Alpha-beta search, "depth" half-moves deep. Returns a score between alpha and beta if there is one, otherwise a
    limit. ply: distance from the position on the board. canNull: passing is allowed here.
  */
  function ab(depth, alpha, beta, ply, canNull) {
    pvL[ply] = 0;
    // the 50-move rule, but checkmate on the hundredth half-move still counts
    if (half >= 100) return attacked(king[side], side ^ 1) && !legal().length ? -MATE + ply : 0;
    // a position that was there before counts as a draw at once
    for (let i = gp - 2, k = half - 2; i >= 0 && k >= 0; i -= 2, k -= 2) if (sLo[i] === hLo && sHi[i] === hHi) return 0;
    if (!pawns[0] && !pawns[1] && insufficient()) return 0;
    const chk = attacked(king[side], side ^ 1);
    if (chk) depth++; // look further when in check
    if (depth <= 0 || ply >= MAXPLY - 1) return qs(alpha, beta, ply);
    tick();
    if (stop) return 0;
    // a shorter mate has been found already
    if (alpha < -MATE + ply) alpha = -MATE + ply;
    if (beta > MATE - ply - 1) beta = MATE - ply - 1;
    if (alpha >= beta) return alpha;
    // Has this position been searched before? hm: the best move from that time.
    // pvn: on the main line, where the exact score matters.
    const pvn = beta - alpha > 1;
    const ix = hLo & TM;
    let hm = 0;
    if (tF[ix] && tK[ix] === hHi) {
      hm = tM[ix];
      if (!pvn && tD[ix] >= depth) {
        let s = tS[ix];
        if (s > MATE - 200) s -= ply;
        else if (s < -MATE + 200) s += ply;
        const f = tF[ix];
        if (f === 1 || (f === 2 && s >= beta) || (f === 3 && s <= alpha)) return s;
      }
    }
    // Shortcuts away from the main line. se: judgement without looking ahead.
    let se = 0;
    if (!pvn && !chk) {
      se = evaluate();
      // so far ahead that a few moves will not change it
      if (depth <= 3 && se - 110 * depth >= beta && Math.abs(beta) < MATE - 200) return se;
      // even passing keeps the advantage; not in pawn endings, where being forced to move can lose
      if (canNull && depth >= 2 && se >= beta && npm[side] > 0) {
        makeNull();
        const s = -ab(depth - 3 - (depth >> 2), -beta, -beta + 1, ply + 1, false);
        unmakeNull();
        if (stop) return 0;
        if (s >= beta) return s > MATE - 200 ? beta : s;
      }
    }
    // Order of the moves: the best one from before, captures of valuable pieces, promotions, two quiet moves that
    // refuted other moves here (k0, k1), and then what has worked in general (hist).
    const at = ply * 256;
    const n = gen(at, false);
    const k0 = kill[ply * 2];
    const k1 = kill[ply * 2 + 1];
    for (let i = at; i < n; i++) {
      const m = MV[i];
      const c = (m >> 14) & 7;
      MS[i] =
        m === hm
          ? 1e9
          : c
            ? 1e7 + c * 1e5 - (board[m & 127] & 7) * 1e3 + ((m >> 18) & 7) * 1e5
            : ((m >> 18) & 7) === 5
              ? 9.9e6
              : m === k0
                ? 9e6
                : m === k1
                  ? 8.9e6
                  : hist[board[m & 127] * 128 + ((m >> 7) & 127)];
    }
    let best = -INF;
    let bm = 0;
    let cntM = 0;
    const a0 = alpha;
    for (let i = at; i < n; i++) {
      const m = pick(at, i, n);
      const quiet = !((m >> 14) & 15) && !((m >> 18) & 7);
      // close to the end of the search, skip quiet moves that are far behind or late in the order
      if (quiet && !pvn && !chk && cntM > 0 && best > -MATE + 200) {
        if (depth <= 2 && se + 120 * depth <= alpha) continue;
        if (depth <= 3 && cntM > 5 + depth * depth * 3) continue;
      }
      if (!make(m)) continue;
      cntM++;
      let s;
      if (cntM === 1) {
        s = -ab(depth - 1, -beta, -alpha, ply + 1, true);
      } else {
        // The first move is probably the best. Only test whether the others beat it, the late ones less deeply (r), and
        // search again when one does.
        let r = 0;
        if (quiet && depth >= 3 && cntM > 3 && !chk) {
          r = 1 + (cntM > 8 ? 1 : 0) + (depth > 5 ? 1 : 0);
          if (pvn) r--;
        }
        s = -ab(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (r > 0 && s > alpha && !stop) s = -ab(depth - 1, -alpha - 1, -alpha, ply + 1, true);
        if (s > alpha && s < beta && !stop) s = -ab(depth - 1, -beta, -alpha, ply + 1, true);
      }
      unmake();
      if (stop) return 0;
      if (s > best) {
        best = s;
        bm = m;
        if (s > alpha) {
          alpha = s;
          if (pvn) setPv(ply, m);
          if (s >= beta) {
            if (quiet) {
              if (k0 !== m) {
                kill[ply * 2 + 1] = k0;
                kill[ply * 2] = m;
              }
              const h = board[m & 127] * 128 + ((m >> 7) & 127);
              hist[h] += depth * depth;
              if (hist[h] > 8e6) for (let q = 0; q < 2048; q++) hist[q] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!cntM) return chk ? -MATE + ply : 0; // no legal move: checkmate or stalemate
    let st = best;
    if (st > MATE - 200) st += ply;
    else if (st < -MATE + 200) st -= ply;
    if (tK[ix] !== hHi || depth >= tD[ix] - 2 || best < beta) {
      tK[ix] = hHi;
      tM[ix] = bm;
      tS[ix] = st;
      tD[ix] = depth;
      tF[ix] = best >= beta ? 2 : best > a0 ? 1 : 3;
    }
    return best;
  }

  /*
    Finds the best move by looking one half-move deeper each time, until a limit is reached.
    o: {nodes, time (milliseconds), depth, bias, noise, rand}
    bias: {uci move: centipawns} nudges the moves on the board: what the AI remembers, variety in the opening, and
    natural moves for the person style. noise: random error in centipawns, for the lower ratings.
    Returns {move, score, depth, nodes, pv}; pv is the expected line.
  */
  function search(o) {
    nodes = 0;
    limit = o.nodes || 1e9;
    stopAt = now() + (o.time || 1e9);
    stop = false;
    hist.fill(0);
    kill.fill(0);
    const rm = legal();
    if (!rm.length) return { move: 0, score: 0, depth: 0, nodes: 0, pv: [] };
    const rand = o.rand || Math.random;
    const list = rm.map(m => {
      let b = (o.bias && o.bias[uci(m)]) || 0;
      if (o.noise) {
        let g = 0;
        for (let i = 0; i < 6; i++) g += rand();
        b += Math.round((g - 3) * 1.414 * o.noise);
      }
      return { m, b, s: 0, n: 0 };
    });
    list.sort(
      (a, b) =>
        ((b.m >> 14) & 7) * 10 -
        (board[b.m & 127] & 7) +
        b.b / 50 -
        ((a.m >> 14) & 7) * 10 +
        (board[a.m & 127] & 7) -
        a.b / 50
    );
    let best = list[0];
    let bs = 0;
    let bd = 0;
    let bpv = [list[0].m];
    const maxD = Math.min(o.depth || 40, 40);
    for (let d = 1; d <= maxD; d++) {
      let alpha = -INF;
      let cur = null;
      let cpv = null;
      let cs = 0;
      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const n0 = nodes;
        make(r.m);
        let s;
        if (!cur) {
          s = -ab(d - 1, -INF, INF, 1, true) + r.b;
        } else {
          s = -ab(d - 1, -(alpha - r.b) - 1, -(alpha - r.b), 1, true) + r.b;
          if (s > alpha && !stop) s = -ab(d - 1, -INF, -(alpha - r.b), 1, true) + r.b;
        }
        unmake();
        if (stop) break;
        r.n = nodes - n0;
        if (s > alpha || !cur) {
          alpha = s;
          cur = r;
          cs = s - r.b;
          cpv = [r.m];
          for (let q = 0; q < pvL[1]; q++) cpv.push(pvT[MAXPLY + q]);
        }
      }
      if (cur) {
        best = cur;
        bs = cs;
        bpv = cpv;
        if (!stop) bd = d;
        list.splice(list.indexOf(cur), 1);
        list.sort((a, b) => b.n - a.n);
        list.unshift(cur);
      }
      if (stop) break;
      if (Math.abs(bs) > MATE - 200 && d >= MATE - Math.abs(bs) + 1) break;
      if (list.length === 1 && d >= 6) break;
    }
    return { move: best.m, score: bs, depth: bd, nodes, pv: bpv };
  }

  /*
    Scores every legal move at several depths, for the person style. Anything four pawns worse than the best is just
    "bad".
    o: {depths, nodes, time}. Returns {list, depth, nodes}; an entry of the list is {m: move, s: a score for every
    depth}.
  */
  function rank(o) {
    nodes = 0;
    limit = o.nodes || 1e9;
    stopAt = now() + (o.time || 1e9);
    stop = false;
    hist.fill(0);
    kill.fill(0);
    const list = legal().map(m => ({ m, t: 0, s: [] }));
    const keep = o.depths;
    const maxD = keep[keep.length - 1];
    let got = 0;
    for (let d = 1; d <= maxD; d++) {
      let best = -INF;
      for (const r of list) {
        const lo = best === -INF ? -INF : best - 400;
        make(r.m);
        const s = -ab(d - 1, -INF, -lo, 1, true);
        unmake();
        if (stop) break;
        r.t = s > lo ? s : lo;
        if (s > best) best = s;
      }
      if (stop) break;
      got = d;
      if (keep.includes(d)) for (const r of list) r.s.push(r.t);
      list.sort((a, b) => b.t - a.t);
    }
    if (!got) for (const r of list) r.t = 0;
    // out of time: reuse the deepest finished look
    for (const r of list) while (r.s.length < keep.length) r.s.push(r.s.length ? r.s[r.s.length - 1] : r.t);
    return { list, depth: got, nodes };
  }

  setWeights(freshWeights());
  setFen(START);
  return {
    START,
    NW,
    NF,
    F_EX,
    F_PST,
    EXTRA,
    MATE,
    freshWeights,
    setWeights,
    setFen,
    getFen,
    make,
    unmake,
    legal,
    inCheck,
    status,
    uci,
    fromUci,
    san,
    fromSan,
    evaluate,
    trace,
    search,
    rank,
    attacked,
    reps,
    insufficient,
    ttClear,
    pstIndex,
    name,
    sq,
    get board() {
      return board;
    },
    get side() {
      return side;
    },
    get full() {
      return full;
    },
    get scaled() {
      return scaled;
    },
    get phase() {
      return phase;
    },
    kingSq: c => king[c],
    key: () => (hHi >>> 0).toString(36) + (hLo >>> 0).toString(36),
    perft(d) {
      const go = k => {
        const l = MV.slice(k * 256, gen(k * 256, false));
        let n = 0;
        for (const m of l) {
          if (make(m)) {
            n += k + 1 === d ? 1 : go(k + 1);
            unmake();
          }
        }
        return n;
      };
      return go(0);
    }
  };
}
