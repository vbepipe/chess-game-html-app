/*
  The puppet that plays the AI: it watches the pointer, reacts to the game, and wears a better hat with every version.
  It is an SVG picture whose parts are moved with attributes. What it says is in lines.js, and when in app/speech.js.
*/

/* host: the element to put the picture into. skin: 0 the main puppet, 1 the second one in AI vs AI. */
class Puppet {
  constructor(host, skin) {
    const s =
      skin === 1
        ? { face: '#8FB9F2', shade: '#6D9ADB', hair: '#2B2148', cheek: '#4F7FC6' }
        : { face: '#FFC65C', shade: '#EFA83A', hair: '#A8152F', cheek: '#F0803C' };
    host.innerHTML = `<svg viewBox="0 0 150 120" aria-hidden="true" focusable="false">
<g class="pbody" stroke-linejoin="round" stroke-linecap="round">
<g class="key"><path d="M126 62 h12" stroke="#fff" stroke-width="13"/><g class="keyturn"><path d="M138 62 c-3 -15 14 -17 9 -3 c14 4 6 17 -5 10 c-7 9 -13 -2 -4 -7Z" fill="#FFB52E" stroke="#fff" stroke-width="7"/><path d="M138 62 c-3 -15 14 -17 9 -3 c14 4 6 17 -5 10 c-7 9 -13 -2 -4 -7Z" fill="#FFB52E" stroke="${INK}" stroke-width="2.5"/></g><path d="M118 62 h20" stroke="${INK}" stroke-width="5"/></g>
<path d="M34 125 C34 104 52 98 78 98 C104 98 122 104 122 125Z" fill="#C8203B" stroke="#fff" stroke-width="9"/><path d="M34 125 C34 104 52 98 78 98 C104 98 122 104 122 125Z" fill="#C8203B" stroke="${INK}" stroke-width="3"/>
<g class="tier t2" fill="#fff" stroke="${INK}" stroke-width="2.5"><path d="M42 104 q6 -14 12 -2 q6 -14 12 -1 q6 -14 12 0 q6 -14 12 1 q6 -13 12 1 q8 -11 12 3 q-8 12 -14 3 q-5 10 -11 2 q-6 10 -11 1 q-6 10 -12 0 q-6 9 -12 -1 q-8 9 -12 -7Z"/></g>
<path d="M43 40 C44 20 60 13 80 13 C103 13 118 24 118 46 L118 70 C118 92 100 102 80 102 C60 102 43 92 43 70Z" fill="${s.face}" stroke="#fff" stroke-width="10"/>
<path d="M43 40 C44 20 60 13 80 13 C103 13 118 24 118 46 L118 70 C118 92 100 102 80 102 C60 102 43 92 43 70Z" fill="${s.face}"/>
<path d="M96 14 C110 18 118 28 118 46 L118 70 C118 88 107 98 92 101 C106 78 108 42 96 14Z" fill="${s.shade}"/>
<path d="M43 40 C44 20 60 13 80 13 C103 13 118 24 118 46 L118 70 C118 92 100 102 80 102 C60 102 43 92 43 70Z" fill="none" stroke="${INK}" stroke-width="3.2"/>
<path d="M44 40 C42 18 62 9 82 10 C104 10 121 24 118 44 C110 40 108 30 100 27 C88 33 66 34 56 29 C50 32 48 36 44 40Z" fill="${s.hair}" stroke="${INK}" stroke-width="2.5"/>
<circle cx="54" cy="74" r="7" fill="${s.cheek}" opacity=".75"/><circle cx="106" cy="74" r="7" fill="${s.cheek}" opacity=".75"/>
<path d="M80 60 q-7 9 1 10" fill="none" stroke="${INK}" stroke-width="2.8"/>
<g class="eyes"><ellipse class="ew" cx="64" cy="54" rx="10" ry="11" fill="#fff" stroke="${INK}" stroke-width="2.5"/><ellipse class="ew" cx="97" cy="54" rx="10" ry="11" fill="#fff" stroke="${INK}" stroke-width="2.5"/><g class="pupils"><circle cx="64" cy="54" r="4.8" fill="${INK}"/><circle cx="97" cy="54" r="4.8" fill="${INK}"/><circle cx="62.5" cy="52" r="1.5" fill="#fff"/><circle cx="95.5" cy="52" r="1.5" fill="#fff"/></g></g>
<g class="lids" stroke="${INK}" stroke-width="3" fill="none"><path d="M54 55 q10 6 20 0"/><path d="M87 55 q10 6 20 0"/></g>
<path class="brow bl" d="M53 38 q10 -6 21 -1" fill="none" stroke="${INK}" stroke-width="4.2"/><path class="brow br" d="M87 37 q11 -5 21 1" fill="none" stroke="${INK}" stroke-width="4.2"/>
<path class="mouth" d="" fill="#7A1024" stroke="${INK}" stroke-width="2.8"/>
<g class="tier t1"><path d="M52 25 C50 6 72 -1 88 4 C104 5 114 14 112 27 C94 18 70 18 52 25Z" fill="#55AFA5" stroke="${INK}" stroke-width="2.8"/><path d="M48 28 C62 17 100 17 116 30 C98 24 66 24 48 28Z" fill="#3B8D85" stroke="${INK}" stroke-width="2.5"/></g>
<g class="tier t3"><path d="M36 25 C52 14 108 13 126 27 C108 33 56 33 36 25Z" fill="#3A2C63" stroke="${INK}" stroke-width="2.8"/><path d="M54 21 C52 3 72 -4 84 -2 C100 -3 110 6 108 21 C92 17 70 17 54 21Z" fill="#3A2C63" stroke="${INK}" stroke-width="2.8"/><path d="M100 17 C112 -6 134 -4 140 8 C130 6 118 10 108 20Z" fill="#fff" stroke="${INK}" stroke-width="2.5"/><path d="M54 21 C70 17 92 17 108 21 L108 15 C92 11 70 11 54 15Z" fill="#FFB52E" stroke="${INK}" stroke-width="2"/></g>
<g class="tier t4"><path d="M50 24 L46 0 L62 11 L70 -6 L81 9 L93 -6 L100 11 L116 0 L112 24 C94 17 68 17 50 24Z" fill="#FFB52E" stroke="${INK}" stroke-width="2.8"/><circle cx="81" cy="14" r="3.5" fill="#D0243F" stroke="${INK}" stroke-width="1.8"/></g>
<path class="sweat" d="M112 34 q8 11 0 15 q-8 -4 0 -15Z" fill="#CDEBFA" stroke="${INK}" stroke-width="2"/>
</g></svg>`;
    this.el = host.querySelector('svg');
    this.q = s => this.el.querySelector(s);
    this.look(0, 0);
    this.mood('calm');
    this.tier(0);
    const bl = () => {
      setTimeout(bl, 1800 + Math.random() * 3400);
      if (!calm()) {
        this.el.classList.add('blink');
        setTimeout(() => this.el.classList.remove('blink'), 130);
      }
    };
    bl();
  }

  /* Turns the eyes. x, y: -1 to 1. */
  look(x, y) {
    this.q('.pupils').setAttribute('transform', `translate(${(x * 4.6).toFixed(1)} ${(y * 4.8).toFixed(1)})`);
  }

  /* The hat for version v, and a collar from version 1. */
  tier(v) {
    const t = v >= 12 ? 4 : v >= 6 ? 3 : v >= 2 ? 1 : 0;
    for (const k of [1, 3, 4]) this.q('.t' + k).style.display = t === k ? '' : 'none';
    this.q('.t2').style.display = v >= 1 ? '' : 'none';
  }

  /* m: calm, think, glad, smug, worry, shock, cross or sad. */
  mood(m) {
    if (this.m === m) return;
    this.m = m;
    const M = {
      calm: ['M70 84 q11 5 22 0', 0, 0, 0, 0],
      think: ['M72 86 q8 -4 17 -1', -7, -4, 8, 3],
      glad: ['M66 80 q15 18 30 0 q-15 5 -30 0Z', -3, -4, 3, -4],
      smug: ['M72 84 q12 5 22 -5', 9, 2, 6, -4],
      worry: ['M71 88 q10 -7 20 0', -13, -2, 13, -2],
      shock: ['M75 83 q6 -7 12 0 q3 11 -6 11 q-9 0 -6 -11Z', -5, -8, 5, -8],
      cross: ['M70 87 q11 -6 23 0', 15, 4, -15, 4],
      sad: ['M70 89 q11 -10 23 0', -17, 0, 17, 0]
    }[m] || ['M70 84 q11 5 22 0', 0, 0, 0, 0];
    this.q('.mouth').setAttribute('d', M[0]);
    this.q('.mouth').setAttribute('fill', M[0].endsWith('Z') ? '#7A1024' : 'none');
    this.q('.bl').setAttribute('transform', `rotate(${M[1]} 64 38) translate(0 ${M[2]})`);
    this.q('.br').setAttribute('transform', `rotate(${M[3]} 97 38) translate(0 ${M[4]})`);
    this.q('.sweat').style.display = m === 'worry' || m === 'shock' ? '' : 'none';
    this.el.classList.toggle('winding', m === 'think');
    if (!calm() && (m === 'shock' || m === 'glad')) {
      this.el.classList.remove('jump');
      void this.el.getBoundingClientRect();
      this.el.classList.add('jump');
    }
  }
}
