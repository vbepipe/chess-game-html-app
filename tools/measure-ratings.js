/*
  Measures how strong the AI is at every step of the rating scale (data/levels.json).

    node tools/measure-ratings.js --stockfish path/to/stockfish --version head --style engine --steps 4,5,6 --minutes 10
    node tools/measure-ratings.js --neighbours --version head --style engine --steps 0,1,2,3 --minutes 10

    --stockfish    the program to play against. It limits itself to a rating close to that of the AI.
    --neighbours   play each step against the next one instead. For the steps that are too weak for the lowest rating
                   of Stockfish, 1320: count down from the lowest step that was measured against it.
    --version      fresh (untrained) or head (head start)
    --style        engine or human
    --steps        numbers of steps, starting with 0 (default: all)
    --minutes      time for each step (default 5)

  Nothing is written. Put the results into data/levels.json by hand, rounded to tens, and check them with
  tools/check-ratings.js. docs/RATINGS.md explains the scale.
*/
const { parseArgs } = require('util');
const { load } = require('../scripts/parts');
const { Stockfish } = require('./lib/stockfish');
const {
  E,
  VERSIONS,
  engineStyle,
  personStyle,
  stockfishPlayer,
  playPair,
  rate,
  describe,
  during
} = require('./lib/games');
const { LEVELS, clamp } = load();

const { values } = parseArgs({
  options: {
    stockfish: { type: 'string' },
    neighbours: { type: 'boolean', default: false },
    version: { type: 'string', default: 'head' },
    style: { type: 'string', default: 'engine' },
    steps: { type: 'string', default: '0,1,2,3,4,5,6,7,8' },
    minutes: { type: 'string', default: '5' }
  }
});
const human = values.style === 'human';
const scale = human ? LEVELS.human : LEVELS;

/* The AI at step i, without the calculation from a rating that the game makes. */
function player(i) {
  const step = scale.steps[i];
  if (!step) throw new Error(`There is no step ${i}.`);
  if (!human) return engineStyle({ nodes: step[0], noise: step[1] });
  const [elo, temp, instinct] = step;
  return personStyle(() => ({
    elo,
    temp,
    ...(Math.random() < instinct ? { beta: 0, nodes: 0 } : { beta: 25, nodes: 250000 })
  }));
}

/*
  Players with the same knowledge beat each other by more than their ratings against others would say. Where both could
  be measured, a gap of 100 points between neighbours was about 60 points against Stockfish.
*/
const KIN = 0.6;

const percent = results => Math.round((100 * results.reduce((sum, [, score]) => sum + score, 0)) / results.length);

async function againstStockfish(stockfish, i) {
  const results = [];
  let guess = scale[values.version][i];
  await during(+values.minutes, async () => {
    // an opponent close to the AI tells the most
    const elo = Math.round(clamp(guess + (Math.random() - 0.5) * 160, stockfish.min, stockfish.max) / 10) * 10;
    await stockfish.newGame(elo);
    for (const score of await playPair(player(i), stockfishPlayer(stockfish, 60))) results.push([elo, score]);
    const { elo: found } = rate(results);
    if (results.length >= 6 && Number.isFinite(found)) guess = (guess + found) / 2;
  });
  const now = scale[values.version][i];
  console.log(
    `step ${i} ${JSON.stringify(scale.steps[i])}: ${describe(rate(results))} (${results.length} games, ${percent(results)}%), now ${now}`
  );
}

async function againstNeighbour(i) {
  const results = [];
  await during(+values.minutes, async () => {
    for (const score of await playPair(player(i + 1), player(i))) results.push([0, score]);
  });
  const { elo, margin } = rate(results.map(([, score]) => [1000, score])); // counted from 1000, as rate() starts at 0
  const list = scale[values.version];
  const gap = Number.isFinite(elo)
    ? `${elo - 1000} ± ${margin}, counts as ${Math.round((elo - 1000) * KIN)}`
    : 'too large';
  console.log(
    `step ${i + 1} above step ${i}: ${gap} (${results.length} games, ${percent(results)}%), now ${list[i + 1] - list[i]}`
  );
}

async function main() {
  if (!VERSIONS[values.version]) throw new Error('--version is fresh or head.');
  if (!values.neighbours && !values.stockfish) throw new Error('Give the path of Stockfish, or --neighbours.');
  E.setWeights(VERSIONS[values.version].w);
  console.log(`${values.version}, playing like ${human ? 'a person' : 'an engine'}`);
  const steps = values.steps.split(',').map(Number);
  if (values.neighbours) {
    for (const i of steps) if (i + 1 < scale.steps.length) await againstNeighbour(i);
    return;
  }
  const stockfish = new Stockfish(values.stockfish);
  await stockfish.start();
  for (const i of steps) await againstStockfish(stockfish, i);
  stockfish.end();
}

main();
