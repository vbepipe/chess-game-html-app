const { test, expect } = require('./game');

test('all settings are kept, and the game works with everything off', async ({ game, page }) => {
  await game.open({ settings: { study: true } });
  await game.tab('settings');
  const boxes = page.locator('#sets input');
  await expect(boxes).toHaveCount(9);
  for (const box of await boxes.all()) {
    await expect(box).toBeChecked();
    await box.click();
  }
  await page.reload();
  await game.tab('settings');
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  await game.tab('play');
  await game.move('e2e4');
  await game.yourTurn();
  expect(await game.count()).toBe(2);
  await expect(page.locator('#bubble')).toHaveText('');
  await game.expectAgreement();
  await page.click('#bSound');
  await expect(page.locator('#bSound')).toHaveAttribute('aria-pressed', 'true');
});

test('the keyboard focus stays where it is after a change', async ({ game, page }) => {
  await game.open();
  await page.focus('#tabPlay');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#pTrain')).toBeVisible();
  await page.keyboard.press('End');
  await expect(page.locator('#pSet')).toBeVisible();
  await page.focus('#p_sound');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('p_sound');
  await game.tab('play');
  await game.start();
  await game.move('e2e4');
  await game.yourTurn();
  await page.focus('#moves button[data-i="1"]');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement.dataset.i)).toBe('1');
});

test('the rating stops at the best the AI can do', async ({ game, page }) => {
  await game.open();
  const slider = page.locator('#elo2');
  const number = page.locator('#eloN2');
  const words = page.locator('#eloD2');
  const toTheEnd = async key => {
    await slider.focus();
    await page.keyboard.press(key);
  };
  await toTheEnd('End');
  await expect(number).toHaveText('1540');
  await expect(words).toContainText('best so far');
  await toTheEnd('Home');
  await expect(number).toHaveText('400');
  await page.click('#style2_human');
  await expect(page.locator('#pause')).toBeVisible();
  await toTheEnd('End');
  await expect(number).toHaveText('1540');
  await page.reload();
  await expect(number).toHaveText('1540');
  await expect(page.locator('#style2_human')).toHaveAttribute('aria-pressed', 'true');

  await game.tab('learning');
  await page.locator('#pTrain details').evaluateAll(list => list.forEach(d => (d.open = true)));
  await page.click('#bHead');
  await page.click('#startMsg [data-y]');
  await game.tab('play');
  await toTheEnd('End');
  await expect(number).toHaveText('1970');
  await expect(words).toContainText('highest rating for playing like a person');
});

test('choosing a version for AI vs AI does not change You vs AI', async ({ game, page }) => {
  await game.open({ choices: { mode: 'watch' } });
  await page.selectOption('#ver0', 'head');
  await page.click('[data-m=ai]');
  await expect(page.locator('#plateTop')).toContainText('Understudy');
  expect(await game.look('G.P[1].ver === U.champ()')).toBe(true);
});

test('with a random side, moving the slider does not turn the board', async ({ game, page }) => {
  await game.open({ choices: { side: 'r' } });
  await page.locator('#elo2').focus();
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('ArrowLeft');
    seen.add(await game.look('U.stage.flip'));
  }
  expect(seen.size).toBe(1);
});
