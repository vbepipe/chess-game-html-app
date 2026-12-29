const { test, expect } = require('./game');

const watch = { mode: 'watch', speed: 2, elo: [600, 900, 1000] };

test('a game between two AIs can be paused', async ({ game, page }) => {
  await game.open({ choices: watch });
  await game.start();
  await expect(page.locator('#bustTop')).toBeVisible();
  await expect(page.locator('#bustBottom')).toBeVisible();
  await game.until('G.moves.length > 2');
  await game.button('pause').click();
  await page.waitForTimeout(400);
  const count = await game.count();
  await page.waitForTimeout(1500);
  expect(await game.count()).toBe(count);
  await game.button('pause').click();
  await game.until(`G.moves.length > ${count}`);
});

test('one game after another', async ({ game, page }) => {
  test.setTimeout(240_000);
  await game.open({
    choices: { ...watch, again: true, ver: ['now', 'head', 'now'] },
    settings: { motion: false }
  });
  await game.start();
  const names = await game.look('G.P.map(p => p.name + p.elo)');
  await game.tab('learning');
  const first = await game.look('G.date');
  await game.until('G.result', 200_000);
  const result = await game.look('G.result');
  const pgn = await game.pgn();
  for (const tag of ['WhiteType "program"', 'BlackType "program"', 'WhiteElo "600"', 'BlackElo "900"']) {
    expect(pgn).toContain(tag);
  }
  await game.until(`G.date !== ${first}`);
  expect(await game.look('G.P.map(p => p.name + p.elo)'), 'the colours change').toEqual(names.reverse());
  await expect(page.locator('#pTrain'), 'the open tab stays open').toBeVisible();
  await game.tab('play');
  const winner = { '1-0': '600', '0-1': '900' }[result];
  await expect(page.locator('#series')).toContainText(winner ? new RegExp(winner + ' has 1\\b') : '1 drawn');
});

test('the next game waits while someone looks back', async ({ game, page }) => {
  await game.open({ choices: { ...watch, again: true }, settings: { motion: false } });
  await game.start();
  await game.until('G.moves.length > 3');
  await game.resign(0);
  await page.click('#bLook');
  await page.click('#moves button[data-i="2"]');
  const date = await game.look('G.date');
  await page.waitForTimeout(5000);
  expect(await game.look('[G.date, G.view]')).toEqual([date, 2]);
});

test('it goes on in a background tab', async ({ game, page }) => {
  await game.open({ choices: watch });
  await game.start();
  await game.until('G.moves.length > 1');
  await page.evaluate(() => {
    // a browser stops drawing a tab that nobody sees
    Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
    window.requestAnimationFrame = () => 0;
  });
  const count = await game.count();
  await game.until(`G.moves.length > ${count + 4}`);
});

test('a hidden game: names, buttons, PGN and the guess', async ({ game, page }) => {
  await game.open({ choices: { hide: true, style: ['engine', 'engine', 'human'] } });
  await game.start();
  await expect(page.locator('#plateTop')).toHaveText('Black');
  await expect(page.locator('#plateBottom')).toHaveText('White');
  await game.move('e2e4');
  await game.yourTurn();
  await page.reload();
  await expect(page.locator('#plateTop'), 'still hidden after a reload').toHaveText('Black');
  let pgn = await game.pgn();
  expect(pgn).toContain('One side is an AI');
  expect(pgn).not.toMatch(/Type|Elo|Player|human style/);
  await game.resign(0);
  await expect(game.card).toContainText('Which side was the AI?');
  await expect(game.card).not.toContainText('The AI wins');
  await page.click('#bLook');
  await page.click('#guess [data-guess="1"]');
  await expect(page.locator('#toast')).toHaveText('Right. Black was the AI, playing like a person rated 1000.');
  await expect(page.locator('#plateTop')).toContainText('Understudy');
  pgn = await game.pgn();
  expect(pgn).toContain('[Black "Understudy (AI, human style)"]');
  expect(pgn).toContain('[WhiteType "human"]');
});

test('a hidden game has no buttons or remarks that give the AI away', async ({ game, page }) => {
  // the remark after a long silence comes after 6 seconds instead of 45
  const script =
    'const wait = window.setTimeout; window.setTimeout = (f, ms, ...rest) => wait(f, ms === 45000 ? 6000 : ms, ...rest);';
  await game.open({ choices: { hide: true }, script });
  await game.start();
  const buttons = () =>
    page.locator('#controls button').evaluateAll(list => list.map(b => b.textContent + (b.disabled ? ' (off)' : '')));
  const said = await page.locator('#bubble').textContent();
  await page.waitForTimeout(7000);
  await expect(page.locator('#bubble')).toHaveText(said);
  await game.move('e2e4');
  const during = await buttons();
  expect(await game.count(), 'the AI is still thinking').toBe(1);
  await game.yourTurn();
  expect(await buttons()).toEqual(during);
});
