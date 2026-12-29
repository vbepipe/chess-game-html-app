const { test, expect, Game, NO_FILE_DIALOGS, TRAINED } = require('./game');

const PLAYED = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 1-0';

test('an unfinished game survives any number of reloads', async ({ game, page }) => {
  await game.open({ choices: { style: ['engine', 'engine', 'human'] } });
  await game.start();
  await game.move('e2e4');
  await game.yourTurn();
  const state = () => game.look('[E.getFen(), G.P[1].style, G.P[1].elo]');
  const before = await state();
  for (let i = 0; i < 3; i++) {
    await page.reload();
    expect(await state()).toEqual(before);
    await game.expectAgreement();
  }
  await game.move('d2d4');
  await game.yourTurn();
  expect(await game.count()).toBe(4);
});

test('the setup screen offers the way back to an unfinished game', async ({ game, page }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.move('e2e4');
  const fen = await game.fen();
  await game.button('new').click();
  await expect(page.locator('#bResume')).toBeVisible();
  await page.reload();
  expect(await game.fen()).toBe(fen);
  await game.button('new').click();
  await page.click('#bResume');
  expect(await game.fen()).toBe(fen);
});

test('an AI game comes back paused', async ({ game, page }) => {
  await game.open({ choices: { mode: 'watch', speed: 2 } });
  await game.start();
  await game.until('G.moves.length > 3');
  await page.reload();
  await expect(page.locator('#now')).toHaveText('Paused');
  const count = await game.count();
  expect(count).toBeGreaterThan(0);
  await game.button('pause').click();
  await game.until(`G.moves.length > ${count}`);
});

test('two open tabs share what the AI learns', async ({ game, page, context }) => {
  await game.open({ script: NO_FILE_DIALOGS });
  const other = new Game(await context.newPage());
  await other.page.goto(page.url());
  await game.loadLearning(TRAINED);
  // Safari does not tell the other tab about the change. It looks for itself when it comes back into view.
  const comeBack = tab => tab.page.evaluate(() => dispatchEvent(new Event('focus')));
  await comeBack(other);
  await other.until('U.B.versions.length === 8');
  expect(await other.look('G.P[1].ver === U.champ()'), 'the other tab plays with the new version').toBe(true);
  await other.paste(PLAYED);
  await other.until('U.B.totals.real === 1');
  await other.page.waitForTimeout(700); // its copy is written shortly after the change
  await comeBack(game);
  await game.until('U.B.totals.real === 1');
  await page.reload();
  expect(await game.look('[U.B.versions.length, U.B.totals.real]')).toEqual([8, 1]);
  expect(other.errors).toEqual([]);
});
