/*
  Every sound is made here, with the browser's own synthesizer. Nothing is loaded.
*/

const Sound = {
  ac: null,

  /* Browsers allow sound only after the person has clicked or pressed a key, so it is woken up for every sound. */
  wake() {
    if (!PREF.sound) return null;
    try {
      if (!this.ac) {
        this.ac = new (window.AudioContext || window.webkitAudioContext)();
        this.out = this.ac.createGain();
        this.out.gain.value = 0.5;
        this.out.connect(this.ac.destination);
        const n = this.ac.sampleRate;
        const b = this.ac.createBuffer(1, n, n);
        const d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        this.nb = b;
      }
      if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
    } catch (e) {
      this.ac = null;
    }
    return this.ac;
  },

  /* One tone. f: pitch, t: start in seconds from now, d: length, v: loudness, type: wave form, to: pitch at the end. */
  tone(f, t, d, v, type, to) {
    const a = this.ac;
    const o = a.createOscillator();
    const g = a.createGain();
    const T = a.currentTime + t;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, T);
    if (to) o.frequency.exponentialRampToValueAtTime(to, T + d);
    g.gain.setValueAtTime(0.0001, T);
    g.gain.exponentialRampToValueAtTime(v, T + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, T + d);
    o.connect(g);
    g.connect(this.out);
    o.start(T);
    o.stop(T + d + 0.02);
  },

  /* Filtered noise, for paper and applause. f: middle frequency, q: how narrow, to: frequency at the end. */
  noise(t, d, v, f, q, to) {
    const a = this.ac;
    const s = a.createBufferSource();
    const b = a.createBiquadFilter();
    const g = a.createGain();
    const T = a.currentTime + t;
    s.buffer = this.nb;
    s.loop = true;
    b.type = 'bandpass';
    b.Q.value = q || 1;
    b.frequency.setValueAtTime(f, T);
    if (to) b.frequency.exponentialRampToValueAtTime(to, T + d);
    g.gain.setValueAtTime(0.0001, T);
    g.gain.exponentialRampToValueAtTime(v, T + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, T + d);
    s.connect(b);
    b.connect(g);
    g.connect(this.out);
    s.start(T, Math.random() * 0.5);
    s.stop(T + d + 0.02);
  },

  /* Plays a sound by name. */
  play(n) {
    if (!this.wake()) return;
    const k = 1 + (Math.random() - 0.5) * 0.08;
    if (n === 'move') {
      this.tone(210 * k, 0, 0.09, 0.5, 'triangle', 120);
      this.noise(0, 0.04, 0.35, 1700, 1);
    }
    if (n === 'capture') {
      this.noise(0, 0.22, 0.55, 900, 0.7, 4200);
      this.noise(0.05, 0.16, 0.35, 3800, 0.8, 1200);
      this.tone(150, 0.02, 0.14, 0.55, 'triangle', 70);
    }
    if (n === 'castle') {
      this.play('move');
      setTimeout(() => this.play('move'), 170);
    }
    if (n === 'check') {
      this.tone(740, 0, 0.3, 0.22, 'triangle');
      this.tone(1108, 0.09, 0.42, 0.2, 'triangle');
    }
    if (n === 'promote') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.07, 0.3, 0.22, 'triangle'));
    if (n === 'win') {
      [392, 523, 659, 784].forEach((f, i) => this.tone(f, i * 0.13, i === 3 ? 0.8 : 0.22, 0.26, 'triangle'));
      this.tone(1047, 0.52, 0.8, 0.16, 'triangle');
      this.clap(0.4);
    }
    if (n === 'lose') [392, 370, 349, 294].forEach((f, i) => this.tone(f, i * 0.22, 0.34, 0.22, 'triangle'));
    if (n === 'draw') {
      this.tone(440, 0, 0.3, 0.2, 'triangle');
      this.tone(440, 0.25, 0.5, 0.2, 'triangle');
    }
    if (n === 'learn') {
      this.tone(988, 0, 0.14, 0.14, 'sine');
      this.tone(1319, 0.1, 0.3, 0.14, 'sine');
    }
  },

  /* Applause: seventy single claps. */
  clap(t) {
    for (let i = 0; i < 70; i++) {
      const u = t + Math.random() * 1.9;
      const v = 0.11 * (1 - (u - t) / 2.1);
      if (v > 0.005) this.noise(u, 0.03 + Math.random() * 0.03, v, 1100 + Math.random() * 1300, 1.2);
    }
  }
};
