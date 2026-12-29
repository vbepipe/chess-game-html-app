/*
  Trains an AI from zero, in the same way as the "Start training" button of the game.

    node tools/train-head-start.js --minutes 120

    --minutes   how long to train (default 30); the round that is running at the end is finished
    --workers   processes to use (default: all cores but one)
    --from      continue with this learning file
    --out       where the learning file goes (default tools/out/understudy-learning.json); the game can open it
    --install   when done, make the result the new head start: data/head-start.json

  After --install the ratings of the head start no longer hold. docs/REBUILDING_DATA.md says how to measure them again.
*/
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseArgs } = require('util');
const { ROOT, load } = require('../scripts/parts');
const { Pool } = require('./lib/pool');
const { ChessEngine, Coach, newBrain, readBrain, writeBrain } = load();

const { values } = parseArgs({
  options: {
    minutes: { type: 'string', default: '30' },
    workers: { type: 'string', default: String(Math.max(1, os.cpus().length - 1)) },
    from: { type: 'string' },
    out: { type: 'string', default: path.join(ROOT, 'tools/out/understudy-learning.json') },
    install: { type: 'boolean', default: false }
  }
});

function start() {
  if (!values.from) return newBrain(ChessEngine(8).freshWeights());
  const { brain, error } = readBrain(fs.readFileSync(values.from, 'utf8'));
  if (error) throw new Error(error);
  return brain;
}

async function main() {
  const brain = start();
  const pool = new Pool(+values.workers);
  const coach = new Coach({ pool });
  const began = Date.now();
  const minutes = () => (Date.now() - began) / 60_000;
  fs.mkdirSync(path.dirname(values.out), { recursive: true });
  while (minutes() < +values.minutes) {
    const { match, promoted, reset } = await coach.cycle(brain);
    const best = brain.versions[brain.champion];
    const verdict = promoted
      ? `version ${best.id} takes over`
      : reset
        ? 'back to the current version'
        : 'no verdict yet';
    console.log(
      `${minutes().toFixed(1)} min, round ${brain.totals.cycles}: ` +
        `won ${match.w}, drew ${match.d}, lost ${match.l}, ${verdict}; ${Math.round(best.raw || 0)} Elo gained so far`
    );
    fs.writeFileSync(values.out, writeBrain(brain));
  }
  pool.end();
  if (values.install) {
    const { w, raw } = brain.versions[brain.champion];
    const file = path.join(ROOT, 'data/head-start.json');
    fs.writeFileSync(file, JSON.stringify({ id: 'head', w, raw, head: true, date: 0 }) + '\n');
    console.log(
      `Wrote data/head-start.json. Set headRaw in data/levels.json to ${raw}, and measure the ratings again.`
    );
  } else {
    console.log(`Saved ${values.out}`);
  }
}

main();
