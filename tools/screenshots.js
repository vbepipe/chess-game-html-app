/*
  Takes the pictures in docs/images/ again, after the look of the game has changed.

    npm run build && node tools/screenshots.js

  Uses the browser of the tests, see docs/TESTING.md.
*/
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('@playwright/test');
const { ROOT } = require('../scripts/parts');

const PAGE = pathToFileURL(path.join(ROOT, 'index.html')).href;
const FOLDER = path.join(ROOT, 'docs/images');

/* The Opera Game (Paris, 1858) up to Morphy's 16th move, as a game against the AI. */
const OPERA =
  'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 ' +
  'e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7';
const GAME = {
  mode: 'ai',
  start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  m: OPERA.split(' '),
  // what the trained AI thinks of each position
  sc: [
    8, 1, 7, 21, 21, 31, 54, 74, 82, 60, 61, 113, 121, 121, 120, 129, 101, 85, 56, 0, 12, 25, 14, 18, -3, 66, 284, 280,
    418, 408, 29997
  ],
  d: Date.UTC(2026, 11, 29, 12),
  P: [
    { me: true, name: 'You' },
    { ai: true, name: 'Understudy', elo: 1400, style: 'human', v: 'now' }
  ]
};
const TRAINED = path.join(ROOT, 'examples/trained-ai.json');
const PLAYING = { game: GAME, brain: JSON.parse(fs.readFileSync(TRAINED, 'utf8')) };
const CHOICES = {
  mode: 'ai',
  side: 'w',
  elo: [1200, 1500, 1400],
  ver: ['now', 'now', 'now'],
  speed: 1,
  again: false,
  style: ['engine', 'engine', 'human'],
  pause: 'natural',
  hide: false
};
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

async function shot(browser, name, options, stored, prepare) {
  const page = await browser.newPage(options);
  await page.goto(PAGE);
  await page.evaluate(
    items => {
      for (const [key, value] of Object.entries(items)) {
        localStorage.setItem('understudy.' + key, JSON.stringify(value));
      }
    },
    { cfg: CHOICES, prefs: { study: false }, ...stored }
  );
  await page.reload();
  await page.waitForTimeout(1500); // the judge looks at the position and the scenery settles
  await prepare(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(FOLDER, name), type: 'jpeg', quality: 86 });
  await page.close();
  console.log(name);
}

const square = async (page, name) => {
  const [x, y] = await page.evaluate(s => UNDERSTUDY.stage.xy(UNDERSTUDY.E.sq(s)), name);
  const box = await page.locator('#cv').boundingBox();
  return [box.x + x, box.y + y];
};
const move = async (page, from, to) => {
  await page.mouse.click(...(await square(page, from)));
  await page.mouse.click(...(await square(page, to)));
};
const openLearning = async page => {
  await page.click('#tabTrain');
  await page.setInputFiles('#brainFile', TRAINED);
};

async function main() {
  const browser = await chromium.launch();
  await shot(browser, 'game.jpg', DESKTOP, PLAYING, async page => {
    await page.click('#controls [data-c=hint]');
    await page.waitForFunction(() => UNDERSTUDY.stage.hint);
  });
  await shot(browser, 'setup.jpg', DESKTOP, {}, () => {});
  await shot(browser, 'learning.jpg', DESKTOP, {}, openLearning);
  // like an engine, because the AI would think longer as a person, or resign
  const quick = { ...GAME, P: [GAME.P[0], { ...GAME.P[1], style: 'engine' }] };
  await shot(browser, 'result.jpg', DESKTOP, { ...PLAYING, game: quick }, async page => {
    await move(page, 'b3', 'b8');
    await page.waitForFunction(() => UNDERSTUDY.G.moves.length === 32, null, { timeout: 60_000 });
    await page.waitForTimeout(900);
    await move(page, 'd1', 'd8');
    await page.waitForSelector('.bill');
  });
  await shot(browser, 'phone.jpg', PHONE, PLAYING, () => {});
  await browser.close();
}

main();
