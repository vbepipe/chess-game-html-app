const { test, expect } = require('./game');

const two = { choices: { mode: 'two' } };
const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

test('checkmate, and playing again with the keyboard', async ({ game, page }) => {
  await game.open(two);
  await game.start();
  await game.moves(...FOOLS_MATE);
  await expect(game.card).toContainText('Checkmate');
  await expect(game.card).toContainText('Black wins in 2 moves');
  await page.focus('#board');
  await page.keyboard.press('Escape');
  await expect(game.card).toHaveCount(0);
  await game.button('again').focus();
  await page.keyboard.press('Enter');
  expect(await game.look('[G.moves.length, G.result, document.activeElement.id]')).toEqual([0, '', 'board']);
});

const DRAWS = [
  ['stalemate', '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1', ['f5f7'], 'no legal move'],
  ['too few pieces', '4k3/8/8/8/8/8/3p4/4K3 w - - 0 1', ['e1d2'], 'enough pieces'],
  ['fifty moves', '7k/8/8/8/8/8/R7/K7 w - - 99 90', ['a1b1'], 'Fifty moves'],
  ['the same position three times', '', ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'], 'three times']
];
for (const [name, fen, moves, reason] of DRAWS) {
  test('draw: ' + name, async ({ game }) => {
    await game.open(two);
    if (fen) await game.paste(fen);
    else await game.start();
    await game.moves(...moves);
    await expect(game.card).toContainText(reason);
    expect(await game.look('G.result')).toBe('1/2-1/2');
  });
}

test('two players agree to a draw at once', async ({ game }) => {
  await game.open(two);
  await game.start();
  await game.move('e2e4');
  await expect(game.button('draw')).toHaveText('Agree draw');
  await game.button('draw').click();
  await expect(game.card).toContainText('Draw agreed');
});

test('the result card says why nothing was learned, and can be closed', async ({ game, page }) => {
  await game.open();
  await game.start();
  await game.resign(0);
  await expect(game.card).toContainText('Resignation');
  await expect(game.card).toContainText('Too short');
  await page.click('#bLook');
  await expect(game.card).toHaveCount(0);
  await game.button('again').click();
  expect(await game.look('[G.moves.length, G.result, G.ghost]')).toEqual([0, '', false]);
});

test('looking at an earlier move closes the result card', async ({ game, page }) => {
  await game.open(two);
  await game.start();
  await game.moves(...FOOLS_MATE);
  await expect(game.card).toBeVisible();
  await page.click('#moves button[data-i="1"]');
  await expect(game.card).toHaveCount(0);
});

test('resigning while looking back ends the game on its last position', async ({ game, page }) => {
  await game.open(two);
  await game.start();
  await game.moves('e2e4', 'e7e5', 'e1e2', 'e8e7');
  await page.click('#moves button[data-i="1"]');
  await game.until('G.view === 1');
  await game.resign(0);
  expect(await game.look('[G.view, U.stage.pieces.find(p => p.s === U.stage.dead).p & 7]'), 'the king falls').toEqual([
    4, 6
  ]);
  await game.expectAgreement();
});

test('the judge does not change the score of a finished game', async ({ game, page }) => {
  await game.open(two);
  await game.start();
  await game.move('e2e4');
  await game.resign(1);
  await page.waitForTimeout(1500);
  expect(await game.look('[G.result, G.scores[1]]')).toEqual(['1-0', 30000]);
});

test.describe('promotion', () => {
  const choice = page => page.locator('.promo');
  const open = async game => {
    await game.open(two);
    await game.paste('r3k3/1P6/8/8/8/8/6p1/4K2R w K - 0 1');
  };

  test('by mouse and by keyboard', async ({ game, page }) => {
    await open(game);
    await game.move('b7a8');
    expect(
      await choice(page)
        .locator('button')
        .evaluateAll(list => list.map(b => b.getAttribute('aria-label')))
    ).toEqual(['queen', 'rook', 'bishop', 'knight']);
    await page.waitForTimeout(100);
    await page.keyboard.press('Escape');
    await expect(choice(page)).toHaveCount(0);
    await game.move('b7a8');
    await expect(choice(page)).toBeVisible();
    await game.tap('d4');
    await expect(choice(page)).toHaveCount(0);
    expect(await game.count()).toBe(0);
    await game.move('b7a8');
    await choice(page).getByLabel('knight').click();
    await game.move('g2h1');
    await expect(choice(page)).toBeVisible();
    await page.waitForTimeout(100);
    await page.keyboard.press('Enter');
    await expect.poll(() => game.record()).toBe('bxa8=N gxh1=Q+');
    await game.expectAgreement();
  });

  const waysOut = {
    Undo: game => game.button('undo').click(),
    'looking back': (game, page) => page.click('#moves button[data-i="1"]'),
    resigning: game => game.resign(0)
  };
  for (const [name, act] of Object.entries(waysOut)) {
    test(name + ' closes the choice', async ({ game, page }) => {
      await open(game);
      await game.moves('e1f2', 'e8d7', 'b7a8');
      await expect(choice(page)).toBeVisible();
      await act(game, page);
      await expect(choice(page)).toHaveCount(0);
      expect(await game.look("G.moves.some(m => m.san.includes('='))")).toBe(false);
    });
  }
});
