/*
  The game as the browser tests see it: const { test, expect } = require('./game') gives every test a "game".
  It plays with real clicks, and looks inside through window.UNDERSTUDY.
*/
const base = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const PAGE = path.join(__dirname, '../../index.html');
const TRAINED = path.join(__dirname, '../../examples/trained-ai.json'); // the original and seven more versions, the best at 2270

/* The choices of the setup screen, see cfg in src/app/players.js. */
const CHOICES = {
  mode: 'ai',
  side: 'w',
  elo: [1000, 1000, 1000],
  ver: ['now', 'now', 'now'],
  speed: 1,
  again: false,
  style: ['engine', 'engine', 'engine'],
  pause: 'short',
  hide: false
};

class Game {
  constructor(page) {
    this.page = page;
    this.errors = [];
    page.on('pageerror', error => this.errors.push(String(error)));
    page.on('console', message => {
      if (message.type() === 'error') this.errors.push(message.text());
    });
  }

  /*
    Opens the game. choices: changes to CHOICES. settings: see SETS in src/app/settings.js; practice after a game is off
    unless a test asks for it. script: runs before the page does. url: another address than the file.
  */
  async open({ choices = {}, settings = {}, stored = {}, script = '', url = pathToFileURL(PAGE).href } = {}) {
    if (script) await this.page.addInitScript(script);
    await this.page.goto(url);
    await this.page.evaluate(
      items => {
        for (const [key, value] of Object.entries(items)) {
          localStorage.setItem('understudy.' + key, JSON.stringify(value));
        }
      },
      { cfg: { ...CHOICES, ...choices }, prefs: { study: false, ...settings }, ...stored }
    );
    await this.page.reload();
    await this.page.waitForFunction(() => window.UNDERSTUDY && UNDERSTUDY.G);
  }

  /*
    Evaluates in the page. U is window.UNDERSTUDY, G the current game, E the engine. The expression is a text, because
    the security policy of the page would not let it turn a text into a function.
  */
  look(expression, arg) {
    const scope = `const U = window.UNDERSTUDY, G = U && U.G, E = U && U.E, arg = ${JSON.stringify(arg) ?? 'undefined'};`;
    return this.page.evaluate(`(() => { ${scope} return (${expression}); })()`);
  }

  /* Waits until the expression is true. */
  async until(expression, timeout = 20_000) {
    const end = Date.now() + timeout;
    while (!(await this.look(expression))) {
      if (Date.now() > end) throw new Error(`Waited ${timeout / 1000} s in vain for: ${expression}`);
      await this.page.waitForTimeout(30);
    }
  }

  start() {
    return this.page.click('#bStart');
  }
  button(name) {
    return this.page.locator(`#controls [data-c=${name}]`);
  }
  async point(square) {
    const [x, y] = await this.look('U.stage.xy(E.sq(arg))', square);
    const box = await this.page.locator('#cv').boundingBox();
    return [box.x + x, box.y + y];
  }
  async tap(square) {
    await this.page.mouse.click(...(await this.point(square)));
  }
  /* game.move('e2e4') selects the piece and then the square. */
  async move(uci) {
    await this.tap(uci.slice(0, 2));
    await this.tap(uci.slice(2, 4));
  }
  async moves(...list) {
    for (const uci of list) await this.move(uci);
  }
  async drag(uci) {
    const from = await this.point(uci.slice(0, 2));
    const to = await this.point(uci.slice(2, 4));
    await this.page.mouse.move(...from);
    await this.page.mouse.down();
    await this.page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 });
    await this.page.mouse.move(...to, { steps: 3 });
    await this.page.mouse.up();
  }
  /* Waits until the AI has moved and its piece has landed. */
  async yourTurn(timeout = 40_000) {
    await this.until('G.result || (!G.P[E.side].ai && !U.stage.anims.length)', timeout);
    await this.page.waitForTimeout(60);
  }

  /* Ends the game at once, without the question that the button asks. side: who resigns, 0 White, 1 Black. */
  resign(side) {
    return this.look('void U.finish("resign", arg)', side);
  }

  /* The moves so far: "e4 e5 Nf3". */
  record() {
    return this.look("G.moves.map(m => m.san).join(' ')");
  }
  count() {
    return this.look('G.moves.length');
  }
  fen() {
    return this.look('E.getFen()');
  }
  /* The pieces on the canvas, the engine and the record must show the same position. */
  async expectAgreement() {
    await this.until('!U.stage.anims.length');
    const [drawn, real, engine, recorded] = await this.look(`[
      U.stage.pieces.map(p => p.s + ':' + p.p).sort().join(),
      Array.from({ length: 128 }, (_, s) => s).filter(s => !(s & 0x88) && E.board[s]).map(s => s + ':' + E.board[s]).sort().join(),
      E.getFen(), G.fens[G.fens.length - 1]
    ]`);
    base.expect(engine).toBe(recorded);
    base.expect(drawn).toBe(real);
  }

  /* Pastes a PGN or FEN into "Open a game or position". */
  async paste(text) {
    await this.page.click('#tabPlay');
    await this.page.evaluate(() => (document.getElementById('opener').open = true));
    await this.page.fill('#paste', text);
    await this.page.click('#bPaste');
  }
  pgn() {
    return this.look('U.pgn()');
  }
  tab(name) {
    return this.page.click('#tab' + { play: 'Play', learning: 'Train', settings: 'Set' }[name]);
  }
  async loadLearning(file = TRAINED) {
    await this.tab('learning');
    await this.page.setInputFiles('#brainFile', file);
  }
  get card() {
    return this.page.locator('.bill');
  }
}

const test = base.test.extend({
  game: async ({ page }, use) => {
    const game = new Game(page);
    await use(game);
    base.expect(game.errors, 'errors in the browser console').toEqual([]);
  }
});

/* Without these two, Chrome opens a file dialog of the system, which a test cannot use. */
const NO_FILE_DIALOGS = 'window.showSaveFilePicker = window.showOpenFilePicker = undefined;';

module.exports = { test, expect: base.expect, Game, CHOICES, PAGE, TRAINED, NO_FILE_DIALOGS };
