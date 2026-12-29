/*
  Small helpers without anything of the page in them.
*/

/* x, but not below a and not above b. */
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* "1 game", "2 games", "3 losses" */
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : w === 'loss' ? 'es' : 's');

/* Two digits: 07. */
const pad2 = n => String(n).padStart(2, '0');

/* where a normal game starts; the same text as ChessEngine().START */
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
