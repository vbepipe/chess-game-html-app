/* Browsers and servers that hold something back. */
const http = require('http');
const fs = require('fs');
const { test, expect, PAGE, NO_FILE_DIALOGS } = require('./game');

const BLOCK_WORKERS = "default-src 'self' 'unsafe-inline' data:; worker-src 'none'; child-src 'none'";

/* Serves index.html on this computer, the way a website does. Returns the address and the requests it got. */
async function serve(headers = {}) {
  const requests = [];
  const server = http.createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(request.url === '/' ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
    response.end(request.url === '/' ? fs.readFileSync(PAGE) : '');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, requests, stop: () => server.close() };
}

for (const style of ['engine', 'human']) {
  test(`without background workers, playing like ${style === 'human' ? 'a person' : 'an engine'}`, async ({ game }) => {
    await game.open({ choices: { style: ['engine', 'engine', style] }, script: 'window.Worker = undefined;' });
    await game.start();
    await game.move('a2a4');
    await game.yourTurn();
    await game.move('h2h4');
    await game.yourTurn();
    expect(await game.count()).toBe(4);
  });
}

test('a busy worker is never ended, because Firefox can crash', async ({ game }) => {
  test.setTimeout(180_000);
  const script = `
    window.ended = { busy: 0, idle: 0, started: 0 };
    const Original = window.Worker;
    window.Worker = class extends Original {
      constructor(...args) {
        super(...args);
        this.jobs = 0;
        ended.started++;
        this.addEventListener('message', e => e.data.done && this.jobs--);
      }
      postMessage(message) {
        this.jobs++;
        super.postMessage(message);
      }
      terminate() {
        ended[this.jobs ? 'busy' : 'idle']++;
        super.terminate();
      }
    };`;
  await game.open({ choices: { elo: [1500, 1500, 1500], speed: 2 }, script });
  await game.start();
  await game.move('e2e4');
  await game.look('U.ACT.undo()'); // during the reply
  await game.move('d2d4');
  await game.look('void U.newGame({ mode: "watch" })');
  await game.until('G.moves.length > 12', 40_000);
  await game.look('void U.startTraining()');
  await game.until('U.B.totals.practice > 2');
  await game.loadLearning(); // throws the training away
  await game.look('void U.startTraining()');
  await game.until('U.B.totals.practice > 3802', 60_000);
  await game.look('U.stopTraining(true)');
  await game.page.waitForTimeout(3000);
  const { busy, started } = await game.look('ended');
  expect(busy).toBe(0);
  expect(started, 'workers do not pile up').toBeLessThan(20);
});

test('on a server that forbids background workers', async ({ game }) => {
  const server = await serve({ 'Content-Security-Policy': BLOCK_WORKERS });
  await game.open({ url: server.url });
  await game.start();
  await game.move('a2a4');
  await game.yourTurn();
  expect(await game.count()).toBe(2);
  game.errors = game.errors.filter(text => !/Content.Security.Policy|worker/i.test(text)); // the browser reports the block
  server.stop();
});

test('with the storage of the browser blocked', async ({ game, page }) => {
  const script = `
    Storage.prototype.setItem = () => { throw new Error('full'); };
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });`;
  await page.addInitScript(script);
  await page.goto('file://' + PAGE);
  await game.move('e2e4');
  await game.yourTurn();
  expect(await game.count()).toBe(2);
  await game.look('U.stopTraining(true)');
  await game.tab('learning');
  await page.locator('#pTrain details').evaluateAll(list => list.forEach(d => (d.open = true)));
  await page.click('#bHead');
  await page.click('#startMsg [data-y]');
  await expect(page.locator('#fileState')).toContainText('not able to keep a copy');
});

test('with damaged data in the storage', async ({ game, page }) => {
  await game.open();
  const games = [
    '{"m":["e2e4"],"P":[{},{}],"start":"nonsense"}',
    '{"m":["e2e4"]}',
    '{"m":["e2e4"],"P":[null,null],"mode":"ai"}'
  ];
  for (const stored of games) {
    await page.evaluate(text => {
      localStorage.setItem('understudy.game', text);
      localStorage.setItem('understudy.brain', '{"format":"understudy-learning","versions":[{}]}');
      localStorage.setItem('understudy.cfg', '{"mode":"other","elo":"x","ver":[1],"style":null}');
      localStorage.setItem('understudy.prefs', '[1]');
    }, stored);
    await page.reload();
    await game.until('G');
    await expect(page.locator('#bStart')).toBeVisible();
  }
  await game.look('void U.stopTraining(true)');
  await game.move('e2e4');
  await game.yourTurn();
  expect(await game.count()).toBe(2);
  // the console tells a developer why a stored game was dropped
  game.errors = [];
});

test('the page can not contact any server', async ({ game, page }) => {
  const server = await serve({ 'Access-Control-Allow-Origin': '*' });
  await game.open();
  const attempts = await page.evaluate(async url => {
    const picture = new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve('loaded');
      image.onerror = () => resolve('blocked');
      image.src = url + 'picture';
    });
    const request = fetch(url).then(
      () => 'loaded',
      () => 'blocked'
    );
    return Promise.all([picture, request]);
  }, server.url);
  expect(attempts).toEqual(['blocked', 'blocked']);
  expect(server.requests).toEqual([]);
  game.errors = []; // the browser reports what it blocked
  server.stop();
});

test('on a website: no requests, and the learning file updates itself', async ({ game, page, browserName }) => {
  const server = await serve();
  // Chrome can write to a file that the person has chosen. Its private storage takes the place of that file here.
  const script =
    browserName === 'chromium'
      ? `window.showSaveFilePicker = async options =>
           (await navigator.storage.getDirectory()).getFileHandle(options.suggestedName, { create: true });`
      : NO_FILE_DIALOGS;
  await game.open({ url: server.url, script });
  if (browserName === 'chromium') {
    await game.tab('learning');
    await page.click('#bSave');
    await expect(page.locator('#fileState')).toContainText('understudy-learning.json');
  }
  await game.paste('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d3 d6 6. O-O O-O 1-0');
  await game.until('U.B.totals.real === 1');
  await game.look('void U.startTraining(true)');
  await game.until('U.B.totals.practice > 3', 60_000);
  await game.look('U.stopTraining(true)');
  if (browserName === 'chromium') {
    const learned = () =>
      page.evaluate(async () => {
        const folder = await navigator.storage.getDirectory();
        const file = await (await folder.getFileHandle('understudy-learning.json')).getFile();
        const { brain, damaged } = UNDERSTUDY.readBrain(await file.text());
        return brain ? [damaged, brain.totals.real] : [];
      });
    await expect.poll(learned).toEqual([false, 1]);
  }
  expect(server.requests.filter(url => url !== '/' && url !== '/favicon.ico')).toEqual([]);
  server.stop();
});
