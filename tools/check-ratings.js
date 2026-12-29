/*
  Checks the ratings as the game uses them: asks for a rating, the way the slider does, and plays against Stockfish
  limited to the same rating.

    node tools/check-ratings.js --stockfish path/to/stockfish --version head --style human --ratings 1400,1700,1900

    --version   fresh (untrained) or head (head start)
    --style     engine or human
    --ratings   from 1320, the lowest that Stockfish can play, up to the best this version can reach
    --minutes   time for each rating (default 5)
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
const { handicap, humanStyle, ceiling, humanCeiling } = load();

const { values } = parseArgs({
  options: {
    stockfish: { type: 'string' },
    version: { type: 'string', default: 'head' },
    style: { type: 'string', default: 'engine' },
    ratings: { type: 'string', default: '1400' },
    minutes: { type: 'string', default: '5' }
  }
});

async function main() {
  const version = VERSIONS[values.version];
  if (!version) throw new Error('--version is fresh or head.');
  if (!values.stockfish) throw new Error('Give the path of Stockfish.');
  const human = values.style === 'human';
  const top = human ? humanCeiling(version) : ceiling(version);
  const stockfish = new Stockfish(values.stockfish);
  await stockfish.start();
  E.setWeights(version.w);
  console.log(`${values.version}, playing like ${human ? 'a person' : 'an engine'}, best rating ${top}`);
  for (const elo of values.ratings.split(',').map(Number)) {
    if (elo < stockfish.min || elo > top) {
      console.log(`${elo}: out of range (${stockfish.min} to ${top})`);
      continue;
    }
    const player = human ? personStyle(() => humanStyle(elo, version)) : engineStyle(handicap(elo, version));
    const results = [];
    await during(+values.minutes, async () => {
      await stockfish.newGame(elo);
      for (const score of await playPair(player, stockfishPlayer(stockfish, 60))) results.push([elo, score]);
    });
    console.log(`${elo}: plays like ${describe(rate(results))} (${results.length} games)`);
  }
  stockfish.end();
}

main();
