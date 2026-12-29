/*
  The painted sky shows who is ahead: day for White, night for Black, sunset when the game is level.
*/

/* Colours for night, sunset and day. */
const SKY = {
  s1: ['#0F1440', '#5A3E8E', '#4FB8E3'],
  s2: ['#1B2260', '#A9528F', '#7FD0EE'],
  s3: ['#2C3580', '#F0796F', '#B4E5F5'],
  s4: ['#47519C', '#FFC27A', '#EAF8FC'],
  h1: ['#36428A', '#8A5A94', '#A5D8BB'],
  h2: ['#26306F', '#5E4482', '#66B88D'],
  h3: ['#161B47', '#3B2F66', '#3C9469'],
  cloud: ['#59639F', '#FFD9C2', '#FFFFFF'],
  floor: ['#4A1D3C', '#7A2E4B', '#B4543F']
};

/* hex: colour to three numbers. mix: a colour between a and b. */
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const x = hex(a);
  const y = hex(b);
  return (
    '#' +
    x
      .map((v, i) =>
        Math.round(v + (y[i] - v) * t)
          .toString(16)
          .padStart(2, '0')
      )
      .join('')
  );
};

/* lead: a score as a number from -1 (Black wins) to 1 (White wins). skyAt: the colour of layer k at that moment. */
const lead = cp => Math.tanh(cp / 420);
const skyAt = (k, a) => (a < 0 ? mix(SKY[k][1], SKY[k][0], -a) : mix(SKY[k][1], SKY[k][2], a));

/* Paints the sky for a score in hundredths of a pawn, seen from White. */
function setSky(cp) {
  const a = PREF.sky ? lead(cp) : 0.35;
  const R = document.documentElement.style;
  for (const k in SKY) R.setProperty('--' + k, skyAt(k, a));
  R.setProperty('--night', clamp(-a * 1.6, 0, 1).toFixed(2));
  skyNow = a;
  placeSky();
}

/* What the sky shows now, from -1 to 1. */
let skyNow = 0;

/* Puts the sun and the moon where there is room for them. */
function placeSky() {
  const b = $('board').getBoundingClientRect();
  const p = $('panel').getBoundingClientRect();
  const H = innerHeight;
  const pad = parseFloat(getComputedStyle($('house')).paddingLeft);
  const gap = p.left - b.right;
  const put = (e, x, y, k) => {
    e.style.left = x.toFixed(0) + 'px';
    e.style.transform = `translateY(${y.toFixed(0)}px)` + (k ? ` scale(${k})` : '');
  };
  if (b.left > 120) {
    const y = a => H * (0.5 - 0.4 * a) - 75;
    put($('sun'), (b.left + pad) / 2, y(skyNow));
    put($('moon'), gap > 90 ? (b.right + p.left) / 2 : b.right - 30, y(-skyNow));
  } else {
    // no room at the sides: they rise from behind the board
    const y = a => b.top + scrollY - 50 - 46 * a;
    put($('sun'), b.left + b.width * 0.7, y(skyNow), 0.56);
    put($('moon'), b.left + b.width * 0.9, y(-skyNow), 0.56);
  }
}
