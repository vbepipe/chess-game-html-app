/*
  Loose paper that flies over the whole window: torn pieces and confetti. It has its own canvas in front of the page.
*/

/* cv: a canvas that covers the window. */
class Fx {
  constructor(cv) {
    this.cv = cv;
    this.g = cv.getContext('2d');
    this.ps = [];
    this.on = false;
    this.max = 700;
  }

  /*
    Adds one scrap of paper.
    p: {x, y, w: place and size, vx, vy: speed, r, vr: rotation, life: seconds, g: gravity, c: a colour, or img, sx,
    sy, sn: a part of a picture, sway: drift from side to side}.
  */
  add(p) {
    if (this.ps.length < this.max) this.ps.push(p);
    if (!this.on) {
      this.on = true;
      this.t = performance.now();
      const d = window.devicePixelRatio || 1;
      this.cv.width = innerWidth * d;
      this.cv.height = innerHeight * d;
      this.cv.hidden = false;
      requestAnimationFrame(t => this.step(t));
    }
  }

  /* n scraps rain down from the top. */
  confetti(n) {
    if (calm() || document.hidden) return;
    const C = ['#D0243F', '#FFB52E', '#FFFFFF', '#55AFA5', '#8E7CC3', '#F58F7C'];
    for (let i = 0; i < n; i++) {
      this.add({
        c: C[i % 6],
        w: 7 + Math.random() * 9,
        x: Math.random() * innerWidth,
        y: -30 - Math.random() * innerHeight * 0.8,
        vx: (Math.random() - 0.5) * 80,
        vy: 130 + Math.random() * 120,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 9,
        life: 6,
        g: 26,
        sway: Math.random() * 6
      });
    }
  }

  /* Moves and draws all scraps, until none are left. */
  step(t) {
    const dt = Math.min(0.04, (t - this.t) / 1000);
    const g = this.g;
    const d = window.devicePixelRatio || 1;
    this.t = t;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of this.ps) {
      p.life -= dt;
      p.vy += p.g * dt;
      p.x += (p.vx + (p.sway !== undefined ? Math.sin(t / 420 + p.sway) * 46 : 0)) * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.scale(1, Math.cos(p.r * 1.7) * 0.5 + 0.6);
      g.globalAlpha = clamp(p.life * 2.2, 0, 1);
      if (p.img) {
        const W = p.img.width;
        g.drawImage(p.img, p.sx * W, p.sy * W, p.sn * W, p.sn * W, -p.w / 2, -p.w / 2, p.w, p.w);
      } else {
        g.fillStyle = p.c;
        g.fillRect(-p.w / 2, -p.w * 0.3, p.w, p.w * 0.6);
      }
      g.restore();
    }
    this.ps = this.ps.filter(p => p.life > 0 && p.y < innerHeight + 60);
    if (this.ps.length) {
      requestAnimationFrame(t => this.step(t));
    } else {
      this.on = false;
      this.cv.hidden = true;
    }
  }
}
