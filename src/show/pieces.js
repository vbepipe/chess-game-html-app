/*
  The paper pieces. Each shape is drawn on a card of 100 x 100 and then "cut out" with a white edge.
  The body is drawn once for each size and kept (sprite). The eyes are drawn every time, so that they can look around.
*/

/* The colour of all outlines. */
const INK = '#231A3D';

/* The foot that all pieces share. */
const BASE = 'M25 91 C24 84 29 81 35 80 L65 80 C71 81 76 84 75 91 Z';

/*
  The shapes by type: body (outlines), eyes (x and y of both), r (size of the eyes), accent (coloured parts), and
  small extras.
*/
const SHAPES = {
  1: {
    body: [
      'M43 47 C42 60 36 70 31 81 L69 81 C64 70 58 60 57 47 Z',
      'M36 44 C40 41 60 41 64 44 C65 49 60 51 50 51 C40 51 35 49 36 44 Z',
      'M50 15 C60 15 66 23 66 31 C66 39 59 45 50 45 C41 45 34 39 34 31 C34 23 40 15 50 15 Z'
    ],
    eyes: [44, 31, 56, 31],
    r: 4.4,
    accent: ['M39 68 C46 71 54 71 61 68 L63.5 73 C54 77 46 77 36.5 73 Z']
  },
  2: {
    body: [
      'M33 81 C32 66 45 59 47 47 C41 52 34 55 27 58 C20 59 15 51 19 45 C26 36 31 30 36 22 L37 9 L47 18 C66 18 80 36 78 58 C77 69 73 75 72 81 Z'
    ],
    eyes: [39, 33, 50, 32],
    r: 4.6,
    accent: [
      'M50 17 C56 14 62 17 64 21 C70 20 76 26 76 31 C82 33 85 41 82 46 C87 51 86 60 81 62 L74 62 C75 42 66 25 50 17 Z'
    ],
    dots: [[23.5, 49, 1.9]]
  },
  3: {
    body: [
      'M50 14 C66 25 71 42 63 55 L37 55 C29 42 34 25 50 14 Z',
      'M50 5 C54 5 56 8 56 11 C56 14 53 17 50 17 C47 17 44 14 44 11 C44 8 46 5 50 5 Z',
      'M34 54 C40 52 60 52 66 54 C67 60 60 62 50 62 C40 62 33 60 34 54 Z',
      'M43 61 C42 69 36 75 32 81 L68 81 C64 75 58 69 57 61 Z'
    ],
    eyes: [43, 44, 57, 44],
    r: 4.6,
    accent: ['M50 19 L56 28 L50 37 L44 28 Z', 'M34.500 55 C41 58 59 58 65.5 55 L65 58.5 C58 61 42 61 35 58.5 Z']
  },
  4: {
    body: [
      'M27 15 L39 15 L39 23 L44.500 23 L44.500 15 L55.500 15 L55.500 23 L61 23 L61 15 L73 15 L73 34 L66 41 L68 70 L74 81 L26 81 L32 70 L34 41 L27 34 Z'
    ],
    eyes: [43, 50, 57, 50],
    r: 4.8,
    accent: ['M30.500 33 L69.500 33 L65.500 38.5 L34.500 38.5 Z', 'M43 81 L43 71 C43 62 57 62 57 71 L57 81 Z']
  },
  5: {
    body: [
      'M19 25 L33 44 L35 19 L45 41 L50 13 L55 41 L65 19 L67 44 L81 25 L70 58 L30 58 Z',
      'M30 56 C36 53 64 53 70 56 C71 62 67 72 73 81 L27 81 C33 72 29 62 30 56 Z'
    ],
    eyes: [42, 66, 58, 66],
    r: 4.8,
    accent: ['M31 54 C38 51 62 51 69 54 L68 59 C61 57 39 57 32 59 Z'],
    balls: [
      [19, 23],
      [35, 17],
      [50, 11],
      [65, 17],
      [81, 23]
    ]
  },
  6: {
    body: [
      'M46.500 4 L53.500 4 L53.500 10 L60 10 L60 17 L53.500 17 L53.500 25 L46.500 25 L46.500 17 L40 17 L40 10 L46.500 10 Z',
      'M50 34 C54 25 68 23 76 32 C85 43 77 55 70 62 L30 62 C23 55 15 43 24 32 C32 23 46 25 50 34 Z',
      'M31 60 C37 57 63 57 69 60 C70 67 68 74 73 81 L27 81 C32 74 30 67 31 60 Z'
    ],
    eyes: [41, 47, 59, 47],
    r: 5,
    accent: ['M30 62 C38 58.5 62 58.5 70 62 L69 67 C61 64 39 64 31 67 Z'],
    moustache: 'M50 54 C46 51.5 41 53 38 57 C43 58.5 47 58 50 56 C53 58 57 58.5 62 57 C59 53 54 51.5 50 54 Z'
  }
};

/* Colours of the white and the black pieces. */
const SKIN = [
  { fill: '#FFFFFF', shade: '#DCD3EC', line: INK, accent: '#D0243F', ball: '#D0243F', brow: INK },
  { fill: '#3A2C63', shade: '#271C48', line: '#140D28', accent: '#FFB52E', ball: '#FFB52E', brow: '#FFFFFF' }
];

/* The shapes, ready to draw. */
const P2 = {};
for (const t in SHAPES) {
  const s = SHAPES[t];
  P2[t] = {
    body: s.body.concat(BASE).map(d => new Path2D(d)),
    accent: s.accent.map(d => new Path2D(d)),
    stache: s.moustache && new Path2D(s.moustache)
  };
}

/* A filled circle as a shape. */
const DOT = (x, y, r) => {
  const p = new Path2D();
  p.arc(x, y, r, 0, 7);
  return p;
};

/* The pictures made so far. key: piece * 10000 + size. */
const spriteCache = new Map();

/* The picture of a piece without eyes, about px pixels large. piece: as in the engine. */
function sprite(piece, px) {
  px = Math.max(8, Math.round(px));
  const key = piece * 10000 + px;
  let c = spriteCache.get(key);
  if (c) return c;
  if (spriteCache.size > 120) spriteCache.clear();
  const t = piece & 7;
  const s = SHAPES[t];
  const k = SKIN[piece >> 3];
  const p = P2[t];
  c = document.createElement('canvas');
  c.width = c.height = Math.ceil(px * 1.2);
  const g = c.getContext('2d');
  g.scale(px / 100, px / 100);
  g.translate(10, 10);
  g.lineJoin = g.lineCap = 'round';
  const balls = (s.balls || []).map(b => DOT(b[0], b[1], 4.6));
  const all = p.body.concat(t === 2 ? p.accent : [], balls);
  g.strokeStyle = '#fff';
  g.lineWidth = 13;
  all.forEach(q => g.stroke(q)); // the white edge of the paper
  g.strokeStyle = 'rgba(35,26,61,.28)';
  g.lineWidth = 13.8;
  g.globalCompositeOperation = 'destination-over';
  all.forEach(q => g.stroke(q));
  g.globalCompositeOperation = 'source-over';
  g.strokeStyle = k.line;
  g.lineWidth = 5.4;
  all.forEach(q => g.stroke(q));
  g.fillStyle = k.accent;
  if (t === 2) {
    p.accent.forEach(q => {
      g.fill(q);
    });
  }
  g.fillStyle = k.fill;
  p.body.forEach(q => g.fill(q));
  g.save();
  const clip = new Path2D();
  p.body.forEach(q => clip.addPath(q));
  g.clip(clip);
  g.fillStyle = k.shade;
  g.fill(new Path2D('M60 0 C70 30 56 55 64 100 L110 100 L110 0 Z'));
  g.restore();
  g.fillStyle = k.accent;
  if (t !== 2) p.accent.forEach(q => g.fill(q));
  g.fillStyle = k.ball;
  balls.forEach(q => g.fill(q));
  g.strokeStyle = k.line;
  g.lineWidth = 1.6;
  g.globalAlpha = 0.55;
  if (t !== 2) p.body.slice(t === 1 || t === 3 || t === 5 || t === 6 ? 1 : 0).forEach(q => g.stroke(q));
  g.globalAlpha = 1;
  if (p.stache) {
    g.fillStyle = piece >> 3 ? '#fff' : INK;
    g.fill(p.stache);
  }
  (s.dots || []).forEach(d => {
    g.fillStyle = k.line === INK ? INK : '#fff';
    g.fill(DOT(...d));
  });
  spriteCache.set(key, c);
  return c;
}

/*
  Draws the eyes on a card of 100 x 100.
  f: {lx, ly: direction from -1 to 1, lid: 0 open to 1 closed, mood: "", "worry", "glad" or "out"}.
*/
function drawEyes(g, piece, f) {
  const s = SHAPES[piece & 7];
  const e = s.eyes;
  const r = s.r * (f.mood === 'worry' ? 1.22 : 1);
  const black = piece >> 3;
  const brow = SKIN[black].brow;
  g.lineCap = 'round';
  for (let i = 0; i < 2; i++) {
    const x = e[i * 2];
    const y = e[i * 2 + 1];
    if (f.mood === 'out') {
      g.strokeStyle = black ? '#fff' : INK;
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(x - 3.5, y - 3.5);
      g.lineTo(x + 3.5, y + 3.5);
      g.moveTo(x + 3.5, y - 3.5);
      g.lineTo(x - 3.5, y + 3.5);
      g.stroke();
      continue;
    }
    if (f.lid > 0.6 || f.mood === 'glad') {
      g.strokeStyle = black ? '#fff' : INK;
      g.lineWidth = 2.6;
      g.beginPath();
      if (f.mood === 'glad') {
        g.arc(x, y + 2, r * 0.85, Math.PI * 1.1, Math.PI * 1.9);
      } else {
        g.moveTo(x - r, y);
        g.lineTo(x + r, y);
      }
      g.stroke();
      continue;
    }
    g.fillStyle = '#fff';
    g.strokeStyle = INK;
    g.lineWidth = 1.7;
    g.beginPath();
    g.ellipse(x, y, r, r * (1.15 - f.lid * 0.6), 0, 0, 7);
    g.fill();
    g.stroke();
    g.fillStyle = INK;
    g.beginPath();
    g.arc(x + f.lx * r * 0.42, y + f.ly * r * 0.45, r * (f.mood === 'worry' ? 0.36 : 0.52), 0, 7);
    g.fill();
    if (f.mood === 'worry') {
      g.strokeStyle = brow;
      g.lineWidth = 2.2;
      g.beginPath();
      const d = i ? 1 : -1;
      g.moveTo(x + d * r, y - r - 1.5);
      g.lineTo(x - d * r * 0.6, y - r - 5);
      g.stroke();
    }
  }
}

/*
  Draws a piece with its shadow and its eyes. cx, cy: middle of its square. size: width of a square.
  o: {lift, rot, sx, sy: for hops and landings, alpha, flat: no shadow, face: see drawEyes, or null for no eyes}.
*/
function drawPiece(g, piece, cx, cy, size, o) {
  o = o || {};
  const lift = o.lift || 0;
  const sx = o.sx || 1;
  const sy = o.sy || 1;
  const a = o.alpha === undefined ? 1 : o.alpha;
  g.save();
  g.globalAlpha = a;
  g.translate(cx, cy + size * 0.41);
  if (!o.flat) {
    g.fillStyle = 'rgba(28,16,52,' + (0.3 - lift * 0.12) + ')';
    g.beginPath();
    g.ellipse(
      size * (0.045 + lift * 0.16),
      size * (0.0 + lift * 0.05),
      size * 0.33 * (1 - lift * 0.2) * sx,
      size * 0.085,
      0,
      0,
      7
    );
    g.fill();
  }
  g.translate(0, -lift * size * 0.5);
  if (o.rot) g.rotate(o.rot);
  g.scale(sx, sy);
  const px = size * 0.92;
  const c = sprite(piece, px * (window.devicePixelRatio || 1));
  g.drawImage(c, -px * 0.6, -px * 1.01, px * 1.2, px * 1.2);
  if (o.face !== null) {
    g.translate(-px * 0.5, -px * 0.91);
    g.scale(px / 100, px / 100);
    drawEyes(g, piece, o.face || { lx: 0, ly: 0, lid: 0, mood: '' });
  }
  g.restore();
}
