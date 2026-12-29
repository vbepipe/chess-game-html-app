const fs = require('fs');
const { test, expect, NO_FILE_DIALOGS } = require('./game');

const PLAYED = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 1-0';
const rating = page => page.locator('#tElo');
const message = page => page.locator('#fileMsg');

async function save(game, page) {
  await game.tab('learning');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#bSave')]);
  const file = test.info().outputPath('understudy-learning.json');
  await download.saveAs(file);
  return { file, name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8') };
}

test('the AI practises by itself after a game, and can be stopped', async ({ game, page }) => {
  await game.open({ settings: { study: true } });
  await game.paste(PLAYED);
  await game.until('U.training');
  await game.tab('learning');
  await expect(page.locator('#bTrain')).toHaveText('Stop studying the last game');
  await game.until('U.B.totals.practice >= 8', 60_000);
  const played = await game.look('U.B.totals.practice');
  await page.click('#bTrain');
  await game.until('!U.training', 30_000);
  expect(await game.look('U.coach.buffer.length'), 'the practice games are kept').toBeGreaterThanOrEqual(played);
  expect(await game.look('[U.B.totals.real, U.B.games.length, Object.keys(U.B.memory).length > 11]')).toEqual([
    1,
    1,
    true
  ]);
});

test('learning can be saved to a file and loaded again', async ({ game, page }) => {
  await game.open({ script: NO_FILE_DIALOGS });
  await game.paste(PLAYED);
  await game.until('U.B.totals.real === 1');
  const { file, name, text } = await save(game, page);
  expect(name).toBe('understudy-learning.json');
  await page.waitForTimeout(700); // the copy in the browser is written shortly after every change
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  expect(await game.look('U.B.totals.real')).toBe(0);
  await game.loadLearning(file);
  await expect(message(page)).toContainText('Loaded');
  expect(await game.look('U.B.totals.real')).toBe(1);

  const load = async content => {
    fs.writeFileSync(file, content);
    await page.setInputFiles('#brainFile', file);
  };
  for (const [content, reason] of [
    [text.slice(0, text.length / 2), 'not readable JSON'],
    ['{"a":1}', 'not an Understudy learning file'],
    [text.replace('"version":1', '"version":2'), 'newer version'],
    ['', 'not readable JSON']
  ]) {
    await load(content);
    await expect(message(page)).toContainText(reason);
    expect(await game.look('U.B.totals.real')).toBe(1);
  }
  const edited = text.replace('"real":1', '"real":7');
  await load(edited);
  await expect(message(page)).toContainText('edited or damaged');
  await page.click('#fileMsg [data-n]');
  expect(await game.look('U.B.totals.real')).toBe(1);
  await load(edited);
  await page.click('#fileMsg [data-y]');
  expect(await game.look('U.B.totals.real')).toBe(7);
});

test('a loaded AI is the one that plays', async ({ game }) => {
  await game.open();
  await game.loadLearning();
  await expect(rating(game.page)).toHaveText('2270');
  await game.tab('play');
  await game.move('e2e4');
  expect(await game.look('[U.G.P[1].ver === U.champ(), U.champ().id > 0]')).toEqual([true, true]);
  await game.yourTurn();
});

test('older versions can be brought back, looked at and played against', async ({ game, page }) => {
  await game.open();
  await game.loadLearning();
  await expect(page.locator('#vers > div')).toHaveCount(8);
  await page.click('#vers [data-v="0"]');
  await expect(rating(page)).toHaveText('1540');
  expect(await page.locator('#chart path').count()).toBeGreaterThan(0);
  for (let piece = 1; piece <= 6; piece++) {
    await page.click(`#pick [data-p="${piece}"]`);
    await expect(page.locator('#heat i')).toHaveCount(64);
    await expect(page.locator(`#pick [data-p="${piece}"]`)).toHaveAttribute('aria-pressed', 'true');
  }
  await game.tab('play');
  await page.click('[data-m=watch]');
  const options = await page.locator('#ver0 option').allTextContents();
  expect(options.length).toBe(9);
  expect(options[0]).toMatch(/^Current/);
  expect(options[8]).toMatch(/^Head start/);
  await page.selectOption('#ver0', '2');
  await expect(page.locator('#eloN0')).toHaveText(
    String(await game.look('U.ceiling(U.B.versions.find(v => v.id === 2))'))
  );
  await page.click('[data-m=ai]');
  expect(await game.look('G.P[1].ver === U.champ()'), 'you play the current version').toBe(true);
});

test('head start and starting from scratch ask first', async ({ game, page }) => {
  await game.open();
  await game.tab('learning');
  await page.locator('#pTrain details').evaluateAll(list => list.forEach(d => (d.open = true)));
  await page.click('#bHead');
  await page.click('#startMsg [data-n]');
  await expect(rating(page)).toHaveText('1540');
  await page.click('#bHead');
  await page.click('#startMsg [data-y]');
  await expect(rating(page)).toHaveText('2270');
  await page.click('#bFresh');
  await page.click('#startMsg [data-y]');
  await expect(rating(page)).toHaveText('1540');
});

test('real games go back into the study material after a reload', async ({ game, page }) => {
  await game.open();
  for (let i = 1; i <= 2; i++) {
    await game.paste(PLAYED);
    await game.until(`U.B.totals.real === ${i}`);
  }
  await page.waitForTimeout(700); // the copy in the browser is written shortly afterwards
  await page.reload();
  await game.look('void U.startTraining(true)');
  await game.until('U.coach.buffer.filter(g => g.weight > 1).length === 2');
  await game.look('U.stopTraining(true)');
});

test('practice makes the AI stronger', async ({ game }) => {
  test.slow();
  test.skip(!process.env.SLOW, 'takes some minutes; run it with SLOW=1');
  test.setTimeout(900_000);
  await game.open();
  await game.tab('learning');
  await game.page.click('#bTrain');
  await game.until('U.B.versions.length > 2', 840_000);
  expect(await game.look('U.ceiling(U.champ())')).toBeGreaterThan(1650);
  await game.look('U.stopTraining(true)');
});
