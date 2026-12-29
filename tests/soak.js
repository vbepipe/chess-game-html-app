/*
  Presses things at random, while a watcher inside the page checks 25 times a second that everything still agrees:
  the engine, the record, the drawn board, the panel and the stored game.

    node tests/soak.js [--seconds 60] [--seed 1] [--runs 1] [--browser chromium|firefox|webkit]

  Every run uses the next seed, which decides the window, the settings and all the actions. Timers run up to 8 times
  faster, to bring things closer together. Prints what went wrong with the last actions before it, and exits with 1.
*/
const playwright = require('@playwright/test');
const path = require('path');
const { parseArgs } = require('util');
const { pathToFileURL } = require('url');
const { Chess } = require('chess.js');

const PAGE = pathToFileURL(path.join(__dirname, '../index.html')).href;
const TRAINED = path.join(__dirname, '../examples/trained-ai.json');
const SIZES = [
  [1280, 820],
  [1100, 690],
  [390, 844],
  [720, 900],
  [844, 390],
  [320, 568]
].map(([width, height]) => ({ width, height }));
const POSITIONS = [
  'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 8',
  '8/P6k/8/8/8/8/p6K/8 w - - 0 1',
  '7k/5Q2/8/8/8/8/8/K7 b - - 0 1',
  'k7/3P4/8/8/8/8/3p4/K7 w - - 0 1',
  '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1',
  '8/8/8/8/8/2k5/8/K1B5 w - - 96 90',
  '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
  '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6',
  '1. f3 e5 2. g4 Qh4# 0-1',
  '[White "Ann"]\n[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 1/2-1/2',
  '1. e4 e5 2. Ke2 Ke7 3. Ke1 Ke8 4. Ke2 Ke7 5. Ke1 Ke8'
];

/* Runs in the page. scale: how much faster the timers run. limit: how long the AI may take for a move, in ms. */
function watcher({ scale, limit }) {
  const wait = window.setTimeout.bind(window);
  window.setTimeout = (f, ms, ...rest) => wait(f, (ms || 0) / scale, ...rest);
  window.soak = { trouble: {}, log: [] };
  const finished = new WeakMap();
  let state = '';
  let since = 0;
  const look = () => {
    const U = window.UNDERSTUDY;
    if (!U || !U.G) return;
    const { G, E, stage } = U;
    const $ = id => document.getElementById(id);
    const bad = (what, detail = '') => {
      if (soak.trouble[what]) return;
      const where = `${G.mode}, ${G.moves.length} moves, view ${G.view}, ${G.result || 'running'}`;
      soak.trouble[what] = `${detail} [${where}] after: ${soak.log.slice(-7).join(' | ')}`;
    };
    const n = G.moves.length;
    const atEnd = G.view === n;

    if (E.getFen() !== G.fens[n]) bad('the engine and the record differ');
    if (G.scores.length !== n + 1 || G.caps.length !== n + 1 || G.fens.length !== n + 1) {
      bad('records of different length');
    }
    if (!G.scores.every(Number.isFinite)) bad('a score is not a number');

    if (!stage.anims.length) {
      const real = [];
      let square = 0x70;
      for (const c of G.fens[G.view].split(' ')[0]) {
        if (c === '/') square -= 24;
        else if (c >= '1' && c <= '8') square += +c;
        else real.push(square++ + ':' + (('PNBRQKpnbrqk'.indexOf(c) % 6) + 1 + (c > 'Z' ? 8 : 0)));
      }
      const drawn = stage.pieces.map(p => p.s + ':' + p.p);
      if (real.sort().join() !== drawn.sort().join()) bad('the board shows another position');
    }

    const was = finished.get(G);
    if (was && was[0] && (was[0] !== G.result || was[1] !== n)) {
      bad('a finished game changed', was + ' to ' + [G.result, n]);
    }
    finished.set(G, [G.result, n]);

    if (document.querySelector('.promo') && (G.result || !atEnd)) bad('the promotion choice is open at the wrong time');
    if (document.querySelector('.bill') && !atEnd) bad('the result card covers a position someone is looking at');
    const low = stage.flip ? 1 : 0;
    const name = G.hide ? ['White', 'Black'][low] : G.P[low].name;
    if ($('plateBottom').innerText.split('\n')[0].trim() !== name) {
      bad('wrong name below the board', $('plateBottom').innerText);
    }

    if (!G.ghost && !G.result && n) {
      const kept = JSON.parse(localStorage.getItem('understudy.game') || 'null');
      if (!kept || kept.m.length !== n) bad('the unfinished game is not kept');
    }
    if (G.ghost && G.mode === 'ai' && G.P.find(p => p.ai).ver !== U.champ()) {
      bad('the setup shows an AI that is not in use');
    }
    const odd = document.body.innerText.match(/.{0,40}(undefined|NaN|\[object|null).{0,30}/);
    if (odd) bad('odd text on the page', odd[0]);
    if (document.documentElement.scrollWidth > innerWidth + 1) bad('the page is wider than the window');
    if (!G.ghost && !$('pPlay').hidden && !document.querySelector('#controls [data-c=new]')) {
      bad('no button for a new game');
    }

    const now = performance.now();
    const next = [G.date, n, G.view, G.result, $('now').textContent].join();
    if (next !== state) {
      state = next;
      since = now;
    }
    const aiToMove = !G.result && !G.ghost && atEnd && G.P[E.side].ai && $('now').textContent !== 'Paused';
    if (aiToMove && now - since > limit) bad('the AI never moved', E.getFen());
  };
  setInterval(() => {
    try {
      look();
    } catch (error) {
      soak.trouble['the watcher stopped'] = String(error.stack);
    }
  }, 40);
}

/* Numbers that depend only on the seed. */
function dice(seed) {
  let s = Math.imul(seed, 2654435761) | 1;
  const next = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
  return { next, chance: p => next() < p, pick: list => list[Math.floor(next() * list.length)] };
}

async function run(seed, seconds, browserName) {
  const { next, chance, pick } = dice(seed);
  const pause = pick(['short', 'short', 'natural']);
  const scale = pick([1, 3, 8]);
  const settings = { study: chance(0.35), motion: chance(0.75), talk: chance(0.8), learnTwo: chance(0.6) };
  const choices = {
    mode: pick(['ai', 'ai', 'two', 'watch']),
    side: pick(['w', 'b', 'r']),
    elo: [700, 700, pick([400, 900, 1500])],
    ver: ['now', 'head', 'now'],
    speed: 2,
    again: chance(0.5),
    style: ['engine', 'human', pick(['engine', 'human'])],
    pause,
    hide: chance(0.35)
  };
  const browser = await playwright[browserName].launch();
  const page = await browser.newPage({ viewport: pick(SIZES) });
  const trouble = new Map();
  const fail = text => {
    if (!/AudioContext/.test(text)) trouble.set('error in the page: ' + text.slice(0, 200), '');
  };
  page.on('pageerror', error => fail(String(error)));
  page.on('console', message => message.type() === 'error' && fail(message.text()));
  await page.addInitScript(watcher, { scale, limit: pause === 'natural' ? 110_000 : 45_000 });
  await page.goto(PAGE);
  await page.evaluate(
    ([prefs, cfg]) => {
      localStorage.setItem('understudy.prefs', JSON.stringify(prefs));
      localStorage.setItem('understudy.cfg', JSON.stringify(cfg));
    },
    [settings, choices]
  );
  await page.reload();

  const note = text => page.evaluate(t => soak.log.push(t), text);
  const collect = async () => {
    for (const [what, detail] of Object.entries(await page.evaluate(() => soak.trouble))) trouble.set(what, detail);
  };
  const usable = async selector => {
    const list = [];
    for (const e of await page.$$(selector)) if ((await e.isVisible()) && (await e.isEnabled())) list.push(e);
    return list;
  };
  const press = async (element, text) => {
    await note(text);
    await element.click({ timeout: 700, force: chance(0.3) });
  };
  const point = async square => {
    const [x, y] = await page.evaluate(s => {
      document.getElementById('cv').scrollIntoView({ block: 'nearest' });
      const box = document.getElementById('cv').getBoundingClientRect();
      const [px, py] = UNDERSTUDY.stage.xy(s);
      return [box.x + px, box.y + py];
    }, square);
    return [x, y];
  };

  const actions = {
    async move() {
      const move = await page.evaluate(
        ([special, r]) => {
          const all = UNDERSTUDY.E.legal();
          const rare = all.filter(m => (m >> 18) & 7 || m >> 21 === 1 || m >> 21 === 2); // promotion, en passant, castling
          const list = rare.length && special ? rare : all;
          return list.length ? list[Math.floor(r * list.length)] : 0;
        },
        [chance(0.6), next()]
      );
      if (!move) return;
      const from = move & 127;
      const to = (move >> 7) & 127;
      await note(`move ${from}-${to}`);
      if (chance(0.6)) {
        await page.mouse.click(...(await point(from)));
        await page.waitForTimeout(pick([0, 0, 30]));
        await page.mouse.click(...(await point(to)));
      } else {
        await page.mouse.move(...(await point(from)));
        await page.mouse.down();
        await page.mouse.move(...(await point(to)), { steps: 2 });
        await page.mouse.up();
      }
      const promotion = chance(0.75) ? await usable('.promo button') : [];
      if (promotion.length) await press(pick(promotion), 'promote');
    },
    async button() {
      const list = await usable('#controls button');
      if (!list.length) return;
      const button = pick(list);
      const text = await button.innerText();
      if ((text === 'New game' && chance(0.7)) || (/esign/.test(text) && chance(0.45))) return;
      await press(button, text);
    },
    async lookBack() {
      const list = await usable('#moves button');
      if (list.length) await press(pick(chance(0.5) ? list.slice(-8) : list), 'look back');
    },
    async setup() {
      const list = await usable('#setup button, #speed button, .bill button, #guess button');
      if (!list.length) return;
      const button = pick(list);
      const text = (await button.innerText()).trim().slice(0, 24);
      if (!/PGN/.test(text)) await press(button, text);
    },
    async key() {
      const key = pick(['ArrowLeft', 'ArrowRight', 'Escape', 'Enter', ' ']);
      await note('key ' + key);
      await page.keyboard.press(key);
    },
    async reload() {
      await collect();
      await page.reload();
      await note('reload');
    },
    async settings() {
      await page.click('#tabSet');
      const box = pick((await usable('#sets input')).slice(1)); // not the sound
      await press(box, 'setting ' + (await box.getAttribute('id')));
      if (chance(0.7)) await page.click('#tabPlay');
    },
    async learning() {
      await page.click('#tabTrain');
      const what = pick(['train', 'train', 'load', 'version', 'start']);
      await note('learning: ' + what);
      if (what === 'train') await page.click('#bTrain', { timeout: 600 });
      if (what === 'load') await page.setInputFiles('#brainFile', TRAINED);
      if (what === 'version') {
        const list = await usable('#vers [data-v]');
        if (list.length) await pick(list).click({ timeout: 600 });
      }
      if (what === 'start') {
        await page.evaluate(() => document.querySelectorAll('#pTrain details').forEach(d => (d.open = true)));
        await page.click(pick(['#bHead', '#bFresh']), { timeout: 600 });
        await page.click('#startMsg [data-y]', { timeout: 600 });
      }
      if (chance(0.8)) await page.click('#tabPlay');
    },
    async open() {
      await page.click('#tabPlay');
      const text = pick(POSITIONS);
      await note('open ' + text.slice(0, 12));
      await page.evaluate(() => (document.getElementById('opener').open = true));
      await page.fill('#paste', text);
      await page.click('#bPaste', { timeout: 600 });
    },
    async resize() {
      await note('resize');
      await page.setViewportSize(pick(SIZES));
    }
  };
  const often = {
    move: 42,
    button: 24,
    lookBack: 10,
    setup: 10,
    key: 4,
    reload: 2,
    settings: 2,
    learning: 3,
    open: 2,
    resize: 1
  };
  const bag = Object.entries(often).flatMap(([name, n]) => Array(n).fill(name));

  let count = 0;
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    count++;
    try {
      await actions[pick(bag)]();
    } catch (error) {
      // an element can go away or be covered while it is being pressed
      if (!/Timeout|not attached|detached|intercepts|outside of the viewport|not visible/.test(error.message)) {
        trouble.set('the test stopped: ' + error.message.slice(0, 300), '');
      }
    }
    await page.waitForTimeout(pick([0, 0, 0, 20, 50, 120, 300]));
    if (count % 12 === 0) {
      await collect();
      const [pgn, fen, moves] = await page.evaluate(() => [
        UNDERSTUDY.pgn(),
        UNDERSTUDY.E.getFen(),
        UNDERSTUDY.G.moves.length
      ]);
      if (moves) {
        try {
          const chess = new Chess();
          chess.loadPgn(pgn);
          if (chess.fen() !== fen) trouble.set('the PGN leads to another position', pgn.slice(-300));
        } catch (error) {
          trouble.set('the PGN is not valid', `${error.message} ${pgn.slice(-300)}`);
        }
      }
    }
  }
  await page.waitForTimeout(500);
  await collect();
  const { width, height } = page.viewportSize();
  await browser.close();
  console.log(
    `${browserName}, seed ${seed}, ${choices.mode}, timers ×${scale}, ${width}×${height}: ${count} actions, ${trouble.size || 'no'} trouble`
  );
  for (const [what, detail] of trouble) console.log(`  - ${what} ${detail}`);
  return trouble.size;
}

async function main() {
  const { values } = parseArgs({
    options: {
      seconds: { type: 'string', default: '60' },
      seed: { type: 'string', default: '1' },
      runs: { type: 'string', default: '1' },
      browser: { type: 'string', default: 'chromium' }
    }
  });
  let trouble = 0;
  for (let i = 0; i < +values.runs; i++) trouble += await run(+values.seed + i, +values.seconds, values.browser);
  process.exitCode = trouble ? 1 : 0;
}

main();
