const { test, expect } = require('./game');
const axe = require('axe-core');

const SIZES = [
  [1920, 1080],
  [1366, 768],
  [1280, 650],
  [1100, 690],
  [1024, 600],
  [981, 560],
  [980, 900],
  [820, 1180],
  [700, 900],
  [414, 896],
  [390, 844],
  [360, 640],
  [844, 390],
  [320, 568]
];

test('accessibility of every screen', async ({ game, page }) => {
  await game.open();
  await page.evaluate(axe.source);
  const scan = async where => {
    const found = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        resultTypes: ['violations'],
        rules: { region: { enabled: false } }
      });
      return result.violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', '));
    });
    expect(found, where).toEqual([]);
  };
  await scan('setup');
  await page.click('[data-m=watch]');
  await scan('setup for AI vs AI');
  await page.click('[data-m=ai]');
  await game.start();
  await game.move('e2e4');
  await game.yourTurn();
  await scan('during a game');
  await game.loadLearning();
  await page.locator('#pTrain details').evaluateAll(list => list.forEach(d => (d.open = true)));
  await scan('learning');
  await game.tab('settings');
  await scan('settings');
  await game.tab('play');
  await game.resign(0);
  await expect(game.card).toBeVisible();
  await page.waitForTimeout(700);
  await scan('result card');
});

/* The puppet stands behind the board, and its longest lines must stay below the curtain. */
const longestLines = `(() => {
  const bubble = document.getElementById('bubble');
  const names = [...new Set(OPENINGS.map(x => x[1].split(',')[0]))].sort((a, b) => b.length - a.length).slice(0, 3);
  const lines = Object.values(LINES).flat().flatMap(line => names.map(n =>
    line.replaceAll('{n}', n).replaceAll('{t}', 'the ' + n).replaceAll('{p}', 'knight')));
  bubble.classList.remove('pop');
  return [...new Set(lines)].filter(line => {
    bubble.textContent = line;
    return bubble.getBoundingClientRect().top < 41;
  });
})()`;

for (const [width, height] of SIZES) {
  test(`${width} × ${height}`, async ({ game, page }) => {
    await page.setViewportSize({ width, height });
    await game.open();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), 'setup').toBe(true);
    await game.start();
    await page.waitForTimeout(300);
    const board = await page.locator('#cv').boundingBox();
    expect(board.y, 'the board is in view').toBeGreaterThanOrEqual(0);
    expect(board.y + board.height).toBeLessThanOrEqual(height + 1);
    expect(board.width).toBeGreaterThan(180);
    await page.evaluate(() => scrollTo(0, 0));
    expect(await page.evaluate(longestLines), 'lines cut off by the curtain').toEqual([]);
    for (const tab of ['learning', 'settings', 'play']) {
      await game.tab(tab);
      expect(await fits(), tab).toBe(true);
    }
    await game.resign(0);
    await expect(game.card).toBeVisible();
    expect(await fits(), 'result card').toBe(true);
  });
}

test('nothing is drawn again and again while nothing moves', async ({ game, page }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.move('e2e4');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(2000);
  const drawn = await page.evaluate(
    () =>
      new Promise(resolve => {
        let n = 0;
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function (...args) {
          if (this.canvas.id === 'cv') n++;
          return clear.apply(this, args);
        };
        setTimeout(() => resolve(n), 3000);
      })
  );
  expect(drawn, 'redraws of the board in 3 seconds, some for blinking eyes').toBeLessThan(75);
});
