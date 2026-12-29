const { test, expect } = require('./game');

test('moving a piece starts the game, and the AI replies', async ({ game, page }) => {
  await game.open();
  await expect(page.locator('#bStart')).toBeVisible();
  await game.move('e2e4');
  await expect(page.locator('#bStart')).toBeHidden();
  await game.yourTurn();
  expect(await game.count()).toBe(2);
  await game.expectAgreement();
});

test('pieces can be dragged', async ({ game }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.drag('d2d4');
  await game.drag('g8f6');
  await game.drag('d4d6'); // not a legal move
  expect(await game.record()).toBe('d4 Nf6');
  await game.expectAgreement();
});

test('a selected piece shows its moves, and can be let go', async ({ game, page }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.tap('g1');
  expect(await game.look('U.stage.targets.map(t => E.name(t.to)).sort().join()')).toBe('f3,h3');
  await game.tap('g1');
  expect(await game.look('U.stage.sel')).toBe(-1);
  await game.tap('g1');
  await page.keyboard.press('Escape');
  expect(await game.look('U.stage.sel')).toBe(-1);
  await game.move('g1g5');
  expect(await game.look('[U.stage.sel, G.moves.length]')).toEqual([-1, 0]);
  await page.mouse.click(...(await game.point('e2')), { button: 'right' });
  expect(await game.look('U.stage.sel'), 'the right button does nothing').toBe(-1);
});

test('the board can be played with the keyboard', async ({ game, page }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await page.focus('#board');
  const press = async (...keys) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await press('ArrowDown', 'ArrowDown'); // the cursor starts next to e4
  await expect(page.locator('#say')).toHaveText('e2, white pawn');
  await press('Enter', 'ArrowUp', 'ArrowUp', 'Enter');
  await expect(page.locator('#say')).toHaveText('White played e4');
  expect(await game.record()).toBe('e4');
});

test('undo takes back your move and the reply', async ({ game, page }) => {
  await game.open();
  await game.start();
  await expect(game.button('undo')).toBeDisabled();
  await game.move('e2e4');
  await game.yourTurn();
  await game.move('g1f3');
  await game.yourTurn();
  await game.button('undo').click();
  expect(await game.count()).toBe(2);
  await game.expectAgreement();
  await game.move('d2d4');
  await game.button('undo').click(); // the AI is still thinking
  await expect.poll(() => game.count()).toBe(2);
  await page.waitForTimeout(1500);
  expect(await game.count(), 'the AI must not move any more').toBe(2);
});

test('playing Black, the AI opens and the board is turned', async ({ game }) => {
  await game.open({ choices: { side: 'b' } });
  await game.start();
  await game.yourTurn();
  expect(await game.look('[G.moves.length, U.stage.flip]')).toEqual([1, true]);
  await expect(game.button('undo')).toBeDisabled();
  await game.move(await game.look('E.uci(E.legal()[0])'));
  await game.yourTurn();
  await game.button('undo').click();
  expect(await game.look('[G.moves.length, E.side]')).toEqual([1, 1]);
});

test('a hint shows a legal move', async ({ game }) => {
  await game.open();
  await game.start();
  await game.button('hint').click();
  await game.until('U.stage.hint');
  expect(
    await game.look('E.legal().some(m => (m & 127) === U.stage.hint[0] && ((m >> 7) & 127) === U.stage.hint[1])')
  ).toBe(true);
});

test('the board can be turned round', async ({ game, page }) => {
  await game.open();
  await game.start();
  await expect(page.locator('#plateBottom')).toContainText('You');
  await game.button('flip').click();
  await expect(page.locator('#plateTop')).toContainText('You');
  await game.move('e2e4');
  await game.yourTurn();
  await game.expectAgreement();
});

test('an early draw offer is declined', async ({ game, page }) => {
  await game.open();
  await game.start();
  await game.button('draw').click();
  await expect(page.locator('#bubble')).toHaveText('A draw, already? We have barely met.');
  expect(await game.look('G.result')).toBe('');
});

test('after 15 moves each, a draw offer depends on the score', async ({ game }) => {
  const m =
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5c6 d7c6 e1g1 f7f6 d2d4 e5d4 f3d4 c6c5 d4b3 d8d1 f1d1 c8g4 f2f3 g4e6 b1c3 f8d6 c1e3 b7b6 a2a4 e8f7 a4a5 c5c4 b3d4 b6b5';
  const player = [
    { me: true, name: 'You' },
    { ai: true, elo: 1000, name: 'Understudy', style: 'engine', v: 'now' }
  ];
  const stored = {
    mode: 'ai',
    start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    m: m.split(' '),
    d: 1,
    P: player
  };
  await game.open({ stored: { game: stored } });
  expect(await game.count()).toBe(30);
  await game.page.waitForTimeout(1500); // the judge scores the position
  const score = await game.look('G.scores[30]');
  await game.button('draw').click();
  expect(await game.look('G.result')).toBe(-score < 40 ? '1/2-1/2' : '');
});

test('resigning asks once', async ({ game, page }) => {
  await game.open();
  await game.start();
  const resign = game.button('resign');
  await resign.dblclick();
  await expect(resign).toHaveText('Really resign?');
  expect(await game.look('G.result'), 'a double click is not a confirmation').toBe('');
  await expect(resign).toHaveText('Resign', { timeout: 6000 });
  await resign.click();
  await page.waitForTimeout(450);
  await resign.click();
  expect(await game.look('G.result')).toBe('0-1');
  await expect(game.card).toContainText('The AI wins');
});

test('two quick players never lose a move', async ({ game }) => {
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.moves('e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1', 'f8c5');
  expect(await game.record()).toBe('e4 e5 Nf3 Nc6 Bc4 Nf6 O-O Bc5');
  await game.expectAgreement();
  await game.button('undo').click();
  await expect.poll(() => game.count()).toBe(7);
});

test('looking back, and the AI waits meanwhile', async ({ game, page }) => {
  await game.open();
  await game.start();
  await game.move('e2e4');
  await game.yourTurn();
  await game.move('d2d4');
  await page.locator('#moves button[data-i="1"]').click();
  await expect(page.locator('#now')).toHaveText('Looking back at move 1');
  await page.waitForTimeout(2500);
  expect(await game.count(), 'no move arrives while someone looks back').toBe(3);
  await page.keyboard.press('ArrowRight');
  expect(await game.look('G.view')).toBe(2);
  await game.button('end').click();
  await game.yourTurn();
  expect(await game.count()).toBe(4);
  await game.expectAgreement();
  const strip = await page.locator('#strip').boundingBox();
  await page.mouse.click(strip.x + 3, strip.y + 10);
  await expect(page.locator('#now')).toHaveText('Looking back at the start');
});

test('castling moves the rook, also with animation off', async ({ game }) => {
  await game.open({ choices: { mode: 'two' }, settings: { motion: false } });
  await game.start();
  await game.moves('g1f3', 'g8f6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'e1g1', 'e8g8');
  expect(await game.record()).toBe('Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O');
  await game.expectAgreement();
});

test('the AI does not move after you resigned during its turn', async ({ game, page }) => {
  await game.open({ choices: { style: ['engine', 'engine', 'human'], pause: 'natural' } });
  await game.start();
  await game.move('a2a4');
  await game.resign(0);
  const count = await game.count();
  await page.waitForTimeout(6000);
  expect(await game.count()).toBe(count);
});
