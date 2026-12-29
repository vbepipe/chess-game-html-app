/*
  The board: one canvas with the pieces on it.

  The page changes the fields of the stage (which square is selected, where a piece may go, which pieces are worried)
  and sets dirty. frame() runs before every screen refresh, but draws only when something changed or moves.
*/

/*
  calm: should things stay still? Yes if the person switched animation off here, or asked their device for less
  motion.
*/
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => (REDUCED && REDUCED.matches) || PREF.motion === false;

/* Slow at the start and at the end. t: 0 to 1. */
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/* canvas: where to draw. fx: loose paper, see paper.js. */
class Stage {
  constructor(canvas, fx) {
    this.cv = canvas;
    this.g = canvas.getContext('2d');
    this.fx = fx;
    this.pieces = [];
    this.flip = false;
    this.sel = -1;
    this.targets = [];
    this.last = null;
    this.check = -1;
    this.hint = null;
    this.worried = new Set();
    this.glad = new Set();
    this.anims = [];
    this.look = { x: 0.5, y: 0.5 };
    this.lids = new Map();
    this.drag = null;
    this.over = -1;
    this.cursor = -1;
    this.dead = -1;
    this.dirty = true;
    this.fell = 0;
    this.shake = 0;
    const loop = t => {
      requestAnimationFrame(loop);
      this.frame(t);
    };
    requestAnimationFrame(loop);
    const blink = () => {
      setTimeout(blink, 500 + Math.random() * 1300);
      if (calm() || !PREF.faces || document.hidden) return;
      const p = this.pieces[(Math.random() * this.pieces.length) | 0];
      if (p) {
        this.lids.set(p.s, performance.now());
        this.dirty = true;
      }
    };
    blink();
  }

  /* The board has px pixels on each side, with a frame of 0.6 squares around the 8 x 8 squares. */
  resize(px) {
    const d = window.devicePixelRatio || 1;
    this.px = px;
    this.cv.width = this.cv.height = Math.round(px * d);
    this.cv.style.width = this.cv.style.height = px + 'px';
    this.sq = px / 9.2;
    this.off = (px * 0.6) / 9.2;
    this.dirty = true;
    this.bg = null;
  }

  /* The middle of a square on the canvas. */
  xy(s) {
    const f = s & 7;
    const r = s >> 4;
    return this.flip
      ? [this.off + (7.5 - f) * this.sq, this.off + (r + 0.5) * this.sq]
      : [this.off + (f + 0.5) * this.sq, this.off + (7.5 - r) * this.sq];
  }

  /* The square at a point of the canvas, or -1. */
  at(x, y) {
    let f = Math.floor((x - this.off) / this.sq);
    let r = 7 - Math.floor((y - this.off) / this.sq);
    if (this.flip) {
      f = 7 - f;
      r = 7 - r;
    }
    return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 16 + f;
  }

  /* Puts the pieces of a position on the board at once. board: as in the engine. */
  set(board) {
    this.pieces = [];
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && board[s]) this.pieces.push({ s, p: board[s] });
    this.anims = [];
    this.dead = -1;
    this.fell = 0;
    this.dirty = true;
  }

  /* The piece on a square. */
  piece(s) {
    return this.pieces.find(q => q.s === s);
  }

  /*
    Shows one move: the piece hops across, and a captured piece is torn up where it stood.
    m: {from, to, capSq (-1 for none), promo, rook: [from, to] or null, dropped (it was dragged there), pace}.
    onLand is called when the piece arrives.
  */
  move(m, onLand) {
    this.finish();
    const p = this.piece(m.from);
    const rook = m.rook && this.piece(m.rook[0]);
    if (!p) {
      onLand && onLand();
      return;
    }
    const victim = m.capSq >= 0 ? this.piece(m.capSq) : null;
    const t = performance.now();
    const land = () => {
      if (victim) {
        this.pieces = this.pieces.filter(q => q !== victim);
        this.tear(victim, m);
      }
      if (m.promo) {
        p.p = m.promo;
        this.burst(m.to, 26);
      }
      onLand && onLand();
    };
    p.s = m.to;
    if (rook) rook.s = m.rook[1];
    this.dirty = true;
    if (calm() || document.hidden) {
      land();
      return;
    }
    const [x0, y0] = this.xy(m.from);
    const [x1, y1] = this.xy(m.to);
    const D = Math.hypot(x1 - x0, y1 - y0) / this.sq;
    const knight = (p.p & 7) === 2;
    if (m.dropped) {
      land();
      this.anims.push({ p, t0: t, d: 170, kind: 'squash' });
    } else {
      this.anims.push({
        p,
        t0: t,
        d: Math.min(620, 230 + D * 55) * (m.pace || 1),
        kind: 'hop',
        x0,
        y0,
        x1,
        y1,
        h: (knight ? 0.85 : 0.28) + D * 0.05,
        turn: knight ? (x1 > x0 ? 0.16 : -0.16) : ((x1 - x0) / this.sq) * 0.02,
        land
      });
    }
    if (rook) {
      const [a, b] = this.xy(m.rook[0]);
      const [c, d] = this.xy(m.rook[1]);
      this.anims.push({ p: rook, t0: t + 140, d: 380, kind: 'hop', x0: a, y0: b, x1: c, y1: d, h: 0.55, turn: 0 });
    }
  }

  /* Lands everything that is still moving, now. */
  finish() {
    const a = this.anims;
    this.anims = [];
    for (const x of a) if (x.kind === 'hop' && x.land) x.land();
    this.dirty = true;
  }

  /* Cuts the picture of a captured piece into scraps of paper and lets them fly. */
  tear(v, m) {
    const [x, y] = this.xy(m.capSq);
    if (calm() || document.hidden) return;
    const c = sprite(v.p, this.sq * 0.92 * (window.devicePixelRatio || 1));
    const big = (v.p & 7) >= 4;
    const n = big ? 6 : 4;
    const r = this.cv.getBoundingClientRect();
    const S = this.sq * 0.92 * 1.2;
    const dir = m.from >= 0 ? Math.atan2(y - this.xy(m.from)[1], x - this.xy(m.from)[0]) : 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const a = dir + (Math.random() - 0.5) * 2.1;
        const sp = (90 + Math.random() * 260) * (big ? 1.3 : 1);
        this.fx.add({
          img: c,
          sx: i / n,
          sy: j / n,
          sn: 1 / n,
          w: S / n,
          x: r.left + x - S / 2 + ((i + 0.5) * S) / n,
          y: r.top + y - S * 0.55 + ((j + 0.5) * S) / n,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 150,
          r: 0,
          vr: (Math.random() - 0.5) * 9,
          life: 0.9 + Math.random() * 0.7,
          g: 620
        });
      }
    }
    if (big) this.shake = performance.now();
  }

  /* Confetti from one square, for a promotion. */
  burst(s, n) {
    if (calm() || document.hidden) return;
    const [x, y] = this.xy(s);
    const r = this.cv.getBoundingClientRect();
    const C = ['#D0243F', '#FFB52E', '#fff', '#55AFA5', '#3A2C63'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const sp = 80 + Math.random() * 240;
      this.fx.add({
        c: C[i % 5],
        w: 5 + Math.random() * 7,
        x: r.left + x,
        y: r.top + y - 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 170,
        r: a,
        vr: (Math.random() - 0.5) * 14,
        life: 0.8 + Math.random() * 0.7,
        g: 560
      });
    }
  }

  /* The king on this square falls over. */
  topple(s) {
    this.dead = s;
    this.fell = performance.now() - (calm() ? 1000 : 0);
    this.dirty = true;
  }

  /* Resolves when nothing moves any more. A hidden tab draws nothing, so it does not wait for that. */
  wait() {
    return new Promise(ok => {
      const f = () => {
        if (document.hidden) this.finish();
        if (this.anims.length) setTimeout(f, 16);
        else ok();
      };
      f();
    });
  }

  /* Draws the empty board once, to be copied for every frame. */
  paintBase() {
    const d = window.devicePixelRatio || 1;
    const c = document.createElement('canvas');
    c.width = c.height = this.cv.width;
    const g = c.getContext('2d');
    g.scale(d, d);
    const q = this.sq;
    const o = this.off;
    const W = q * 8;
    const rr = (x, y, w, h, r, f) => {
      g.fillStyle = f;
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w, h, r);
      else g.rect(x, y, w, h);
      g.fill();
    };
    rr(2, 6, this.px - 4, this.px - 8, q * 0.2, 'rgba(20,10,40,.35)');
    rr(2, 2, this.px - 4, this.px - 8, q * 0.2, '#fff');
    rr(5, 5, this.px - 10, this.px - 14, q * 0.17, '#9C1530');
    rr(8, 8, this.px - 16, this.px - 20, q * 0.14, '#C8203B');
    rr(o - 5, o - 5, W + 10, W + 10, 5, '#FFB52E');
    rr(o - 2, o - 2, W + 4, W + 4, 3, INK);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        g.fillStyle = (r + f) & 1 ? '#5BB3A8' : '#E6F4EC';
        g.fillRect(o + f * q, o + r * q, q + 0.5, q + 0.5);
      }
    }
    // light hatching on the dark squares
    g.strokeStyle = 'rgba(255,255,255,.22)';
    g.lineWidth = Math.max(1, q * 0.02);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        if ((r + f) & 1) {
          g.beginPath();
          for (let i = 1; i < 5; i++) {
            const x = o + f * q;
            const y = o + r * q;
            const k = (q * i) / 5;
            g.moveTo(x + 3, y + k);
            g.lineTo(x + k, y + 3);
          }
          g.stroke();
        }
      }
    }
    if (PREF.coords) {
      g.fillStyle = '#fff';
      g.font = '700 ' + Math.max(10, q * 0.235) + 'px "Alegreya Sans", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        const f = this.flip ? 7 - i : i;
        const r = this.flip ? i + 1 : 8 - i;
        const m = (o - 5) / 2 + 3;
        g.fillText('abcdefgh'[f], o + (i + 0.5) * q, this.px - m - 3);
        g.fillText('abcdefgh'[f], o + (i + 0.5) * q, m);
        g.fillText(r, m, o + (i + 0.5) * q);
        g.fillText(r, this.px - m, o + (i + 0.5) * q);
      }
    }
    this.bg = c;
    this.bgFlip = this.flip;
  }

  /* Draws one frame, if anything changed. t: time in milliseconds. */
  frame(t) {
    if (!this.px) return;
    for (const [s, b] of this.lids) {
      if (t - b > 170) {
        this.lids.delete(s);
        this.dirty = true;
      }
    }
    const live =
      this.anims.length ||
      this.lids.size ||
      (this.fell && t - this.fell < 900) ||
      (this.shake && t - this.shake < 260) ||
      (this.check >= 0 && !calm()) ||
      (this.hint && !calm());
    if (!live && !this.dirty) return;
    this.dirty = false;
    const g = this.g;
    const d = window.devicePixelRatio || 1;
    const q = this.sq;
    if (!this.bg || this.bgFlip !== this.flip) this.paintBase();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.cv.width, this.cv.height);
    if (this.shake) {
      const k = 1 - (t - this.shake) / 260;
      if (k > 0) g.translate(Math.sin(t / 12) * 4 * k * d, Math.cos(t / 9) * 3 * k * d);
      else this.shake = 0;
    }
    g.drawImage(this.bg, 0, 0);
    g.scale(d, d);
    const tint = (s, c) => {
      const [x, y] = this.xy(s);
      g.fillStyle = c;
      g.fillRect(x - q / 2, y - q / 2, q, q);
    };
    if (this.last) {
      tint(this.last[0], 'rgba(255,181,46,.42)');
      tint(this.last[1], 'rgba(255,181,46,.62)');
    }
    if (this.sel >= 0) tint(this.sel, 'rgba(255,181,46,.85)');
    if (this.check >= 0) {
      const [x, y] = this.xy(this.check);
      const k = calm() ? 1 : 0.75 + 0.25 * Math.sin(t / 130);
      g.fillStyle = 'rgba(208,36,63,' + 0.8 * k + ')';
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.283 + t / 1800;
        const r = q * (i & 1 ? 0.5 : 0.4) * (0.95 + 0.05 * k);
        g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      }
      g.fill();
    }
    if (this.over >= 0 && this.targets.some(m => m.to === this.over)) {
      const [x, y] = this.xy(this.over);
      g.strokeStyle = '#fff';
      g.lineWidth = q * 0.07;
      g.strokeRect(x - q * 0.46, y - q * 0.46, q * 0.92, q * 0.92);
    }
    for (const m of this.targets) {
      const [x, y] = this.xy(m.to);
      if (m.cap) {
        g.strokeStyle = 'rgba(208,36,63,.9)';
        g.lineWidth = q * 0.075;
        g.setLineDash([q * 0.16, q * 0.1]);
        g.beginPath();
        g.arc(x, y, q * 0.43, 0, 7);
        g.stroke();
        g.setLineDash([]);
      } else {
        g.fillStyle = INK;
        g.globalAlpha = 0.75;
        g.beginPath();
        g.arc(x, y, q * 0.125, 0, 7);
        g.fill();
        g.globalAlpha = 1;
      }
    }
    if (this.cursor >= 0) {
      const [x, y] = this.xy(this.cursor);
      g.strokeStyle = '#fff';
      g.lineWidth = q * 0.1;
      g.strokeRect(x - q * 0.45, y - q * 0.45, q * 0.9, q * 0.9);
      g.strokeStyle = INK;
      g.lineWidth = q * 0.045;
      g.strokeRect(x - q * 0.45, y - q * 0.45, q * 0.9, q * 0.9);
    }
    const list = this.pieces.slice().sort((a, b) => this.xy(a.s)[1] - this.xy(b.s)[1]);
    const top = [];
    for (const p of list) {
      let [x, y] = this.xy(p.s);
      const o = {};
      const an = this.anims.find(a => a.p === p);
      if (an) {
        const k = clamp((t - an.t0) / an.d, 0, 1);
        if (an.kind === 'hop') {
          const e = ease(k);
          x = an.x0 + (an.x1 - an.x0) * e;
          y = an.y0 + (an.y1 - an.y0) * e;
          o.lift = Math.sin(Math.PI * k) * an.h;
          o.rot = Math.sin(Math.PI * k) * an.turn;
          if (k >= 1) {
            if (an.land) an.land();
            an.kind = 'squash';
            an.t0 = t;
            an.d = 200;
          }
        } else {
          const z = Math.sin(Math.PI * k) * (1 - k);
          o.sy = 1 - 0.2 * z;
          o.sx = 1 + 0.17 * z;
          if (k >= 1) an.end = 1;
        }
      }
      if (this.drag && this.drag.p === p) {
        o.alpha = 0.28;
      }
      if (this.dead === p.s) {
        const k = clamp((t - this.fell) / 700, 0, 1);
        const e = k < 0.75 ? (k / 0.75) ** 2 : 1 - Math.sin(((k - 0.75) / 0.25) * Math.PI) * 0.07;
        o.rot = (x > this.px / 2 ? -1.45 : 1.45) * e;
      }
      o.face = this.face(p, x, y, t);
      (an && an.kind === 'hop' ? top : []).push([p, x, y, o]);
      if (!(an && an.kind === 'hop')) drawPiece(g, p.p, x, y, q, o);
    }
    for (const [p, x, y, o] of top) drawPiece(g, p.p, x, y, q, o);
    this.anims = this.anims.filter(a => !a.end);
    if (this.hint) this.arrow(g, this.hint[0], this.hint[1], t);
    if (this.drag) {
      drawPiece(g, this.drag.p.p, this.drag.x, this.drag.y, q * 1.12, {
        lift: 0.35,
        face: { lx: 0, ly: -0.4, lid: 0, mood: '' }
      });
    }
  }

  /* Where a piece looks, and its mood. */
  face(p, x, y, t) {
    if (!PREF.faces) return null;
    if (this.dead === p.s) return { lx: 0, ly: 0, lid: 0, mood: 'out' };
    let lid = 0;
    const b = this.lids.get(p.s);
    if (b) lid = Math.sin(Math.PI * clamp((t - b) / 170, 0, 1));
    const dx = this.look.x - x;
    const dy = this.look.y - y;
    const m = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, m / (this.sq * 1.2));
    return {
      lx: (dx / m) * k,
      ly: (dy / m) * k,
      lid,
      mood: this.glad.has(p.s) ? 'glad' : this.worried.has(p.s) ? 'worry' : ''
    };
  }

  /* The arrow of a hint. */
  arrow(g, a, b, t) {
    const [x0, y0] = this.xy(a);
    const [x1, y1] = this.xy(b);
    const q = this.sq;
    const A = Math.atan2(y1 - y0, x1 - x0);
    const L = Math.hypot(x1 - x0, y1 - y0) - q * 0.12;
    const w = q * 0.11;
    const h = q * 0.3;
    g.save();
    g.translate(x0, y0);
    g.rotate(A);
    g.beginPath();
    g.moveTo(q * 0.25, -w);
    g.lineTo(L - h, -w);
    g.lineTo(L - h, -h * 0.8);
    g.lineTo(L, 0);
    g.lineTo(L - h, h * 0.8);
    g.lineTo(L - h, w);
    g.lineTo(q * 0.25, w);
    g.closePath();
    g.globalAlpha = calm() ? 0.92 : 0.8 + 0.15 * Math.sin(t / 220);
    g.lineJoin = 'round';
    g.strokeStyle = '#fff';
    g.lineWidth = q * 0.1;
    g.stroke();
    g.fillStyle = '#D0243F';
    g.fill();
    g.restore();
  }
}
