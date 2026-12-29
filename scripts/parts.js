/*
  The parts of the game, and the order they are put together in.

  The page has no module system. All its scripts share one scope, so a part can use anything from any other part once
  the page runs. Only code that runs while the page loads needs the parts above it. scripts/build.js writes the parts
  into index.html. Tests and tools use load(), which runs the core in Node in exactly the same way.
*/
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const list = (folder, names) => names.split(' ').map(name => `src/${folder}/${name}.js`);

/* no page needed: runs on the page, in its workers, and in Node */
const CORE = list('core', 'basics engine human jobs coach brain ratings book openings pgn');

/* everything, in order */
const PARTS = [
  ...CORE,
  ...list('app', 'util settings'),
  ...list('show', 'pieces stage paper sound puppet lines'),
  ...list('app', 'pools learning-file players game judge speech ending learning sky'),
  ...list('app', 'panel-play panel-setup panel-learning tabs import-export actions board-input start')
];

/* what the tools in tools/ measured and trained, as constants */
function data() {
  const constant = (name, value) => `const ${name} = ${JSON.stringify(value)};\n`;
  return (
    '/* Made by the tools in tools/, from the files in data/. */\n' +
    constant('VERSION', JSON.parse(read('package.json')).version) +
    constant('HEAD', JSON.parse(read('data/head-start.json'))) +
    constant('LEVELS', JSON.parse(read('data/levels.json'))) +
    constant('HUMAN', JSON.parse(read('data/human-style.json'))) +
    constant('HBOOK', read('data/opening-book.txt').trim())
  );
}

/* the names that a part adds to the shared scope */
const namesIn = code =>
  [...code.matchAll(/^(?:async )?(?:function|class|const|let) ([\w$]+)/gm)].map(match => match[1]);

let core = null;
/* The core of the game as an object: const { ChessEngine, Coach } = load(). */
function load() {
  if (!core) {
    const files = [['data', data()], ...CORE.map(file => [path.join(ROOT, file), read(file)])];
    for (const [filename, code] of files) vm.runInThisContext(code, { filename });
    core = vm.runInThisContext(`({ ${files.flatMap(([, code]) => namesIn(code)).join(', ')} })`);
  }
  return core;
}

module.exports = { ROOT, PARTS, CORE, read, data, namesIn, load };
