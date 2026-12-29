const fs = require('fs');
const { test, expect, NO_FILE_DIALOGS } = require('./game');

const GAME = `[Event "Test \\"A\\""]
[Site "Leeds ENG"]
[Date "2001.02.03"]
[Round "4"]
[White "O'Brien, Ann"]
[Black "<b>Ben</b>"]
[Result "1-0"]
[WhiteElo "1850"]

1. e4 {best (by) test} e5 2. Nf3 (2. f4 exf4 (2... d5) 3. Nf3) Nc6 $1 3. Bc4 Bc5 ; a remark
4. c3 Nf6 5. d3 d6 6. O-O O-O 7. Re1 a6 8. Bb3 Ba7 9. h3 h6 1-0

[Event "Second"]

1. d4 d5 *`;

test('a pasted game opens, is studied, and can be looked through', async ({ game, page }) => {
  await game.open();
  await game.paste(GAME);
  expect(await game.look('[G.moves.length, G.result, G.P[0].name]')).toEqual([18, '1-0', "O'Brien, Ann"]);
  await expect(page.locator('#plateTop'), 'a name can not add HTML to the page').toContainText('<b>Ben</b>');
  await game.until('U.B.totals.real === 1');
  await page.click('#moves button[data-i="5"]');
  await expect(page.locator('#now')).toHaveText('Looking back at move 3');
  await page.keyboard.press('ArrowRight');
  expect(await game.look('G.view')).toBe(6);
  await expect(game.button('again')).toHaveCount(0);
  const pgn = await game.pgn();
  for (const line of GAME.split('\n').slice(0, 8)) expect(pgn).toContain(line);
});

test('what can not be opened is refused with a reason', async ({ game, page }) => {
  await game.open();
  for (const [text, reason] of [
    ['hello', 'does not look like'],
    ['8/8/8/8 w - - 0 1', 'needs 8 ranks'],
    ['[Variant "Chess960"]\n1. e4 *', 'Only standard chess'],
    ['1. e4 e5 2. Ke3 *', 'Move 2 ("Ke3")']
  ]) {
    await game.paste(text);
    await expect(page.locator('#pasteMsg')).toContainText(reason);
  }
  expect(await game.look('[G.ghost, G.moves.length]')).toEqual([true, 0]);
});

test('a game can be downloaded and opened again', async ({ game, page }) => {
  await game.open({ choices: { mode: 'two' }, script: NO_FILE_DIALOGS });
  await game.start();
  await game.moves('e2e4', 'e7e5', 'g1f3');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#bPgn')]);
  expect(download.suggestedFilename()).toMatch(/^understudy-\d{4}-\d\d-\d\d-\d{4}\.pgn$/);
  const file = test.info().outputPath('game.pgn');
  await download.saveAs(file);
  expect(fs.readFileSync(file, 'utf8')).toBe(await game.pgn());
  await game.button('new').click();
  await page.setInputFiles('#pgnFile', file);
  await expect.poll(() => game.record()).toBe('e4 e5 Nf3');
  await game.expectAgreement();
});

test('copying PGN and FEN', async ({ game, page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chrome lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await game.open({ choices: { mode: 'two' } });
  await game.start();
  await game.moves('e2e4', 'e7e5', 'g1f3');
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText()).then(text => text.replaceAll('\r', ''));
  await page.click('#moves button[data-i="2"]');
  await page.click('#bCopyFen');
  await expect(page.locator('#toast')).toHaveText('FEN copied');
  expect(await clipboard(), 'the position on show').toBe(await game.look('G.fens[2]'));
  await page.click('#bCopyPgn');
  await expect(page.locator('#toast')).toHaveText('PGN copied');
  expect(await clipboard()).toBe(await game.pgn());
});

test('playing on from a pasted position', async ({ game }) => {
  await game.open();
  await game.paste('4k2r/6r1/8/8/8/8/3R4/R3K3 b Qk - 3 17');
  await game.yourTurn();
  expect(await game.look('[G.mode, G.moves.length]')).toEqual(['ai', 1]);
  expect(await game.pgn()).toContain('\n17... ');
  await game.expectAgreement();
});
