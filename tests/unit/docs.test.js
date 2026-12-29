/* The documents: what they mention must exist, so that they are corrected when something moves. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, read } = require('../../scripts/parts');

const SKIP = new Set(['node_modules', '.git', 'test-results', 'playwright-report']);
const files = fs
  .readdirSync(ROOT, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => path.relative(ROOT, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
  .filter(name => !name.split('/').some(part => SKIP.has(part)));
const documents = files.filter(name => name.endsWith('.md'));
const text = Object.fromEntries(documents.map(name => [name, read(name)]));
const everything = files.filter(name => /\.(js|py|css|html|yml|json|jsonc)$/.test(name) && !name.startsWith('data/'));
const sources = everything.map(read).join('\n');

/* The name that GitHub gives to a heading, for links. */
const anchor = heading =>
  heading
    .toLowerCase()
    .replace(/[`*]|\[|\]\([^)]*\)/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-');
const prose = markdown => markdown.replace(/^```[\s\S]*?^```/gm, '');
const anchors = name => new Set([...prose(text[name]).matchAll(/^#+ (.*)$/gm)].map(m => anchor(m[1])));

test('links between the documents work', () => {
  for (const name of documents) {
    for (const [, target] of prose(text[name]).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(target)) continue;
      const [file, heading] = target.split('#');
      const wanted = file ? path.posix.join(path.posix.dirname(name), file) : name;
      assert.ok(files.includes(wanted), `${name}: ${target}`);
      if (heading) assert.ok(anchors(wanted).has(heading), `${name}: ${target}`);
    }
  }
});

test('every document has a list of contents that is complete', () => {
  for (const name of documents.filter(n => /^docs\//.test(n))) {
    const [, list] = text[name].match(/^## Contents\n\n([\s\S]*?)\n\n/m) || [];
    assert.ok(list, `${name} has no list of contents`);
    const listed = [...list.matchAll(/\(#([^)]+)\)/g)].map(m => m[1]);
    const headings = [...prose(text[name]).matchAll(/^## (.*)$/gm)]
      .map(m => anchor(m[1]))
      .filter(h => h !== 'contents');
    assert.deepEqual(listed, headings, name);
  }
});

test('files that the documents mention exist', () => {
  const made = /^(tools\/out|test-results|playwright-report|node_modules)\b/; // only there after a command
  const known = name => files.includes(name) || files.some(f => f.startsWith(name.replace(/\/?$/, '/')));
  for (const name of documents) {
    for (const [, mention] of text[name].matchAll(
      /`((?:src|data|docs|examples|scripts|tests|tools|\.github)\/[\w./*-]*)`/g
    )) {
      if (!made.test(mention)) assert.ok(known(mention.replace(/\*.*$/, '').replace(/\/$/, '')), `${name}: ${mention}`);
    }
  }
});

test('commands in the documents exist', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const all = Object.entries(text).filter(([name]) => name !== 'CHANGELOG.md');
  for (const [name, markdown] of all) {
    for (const [, script] of markdown.matchAll(/npm run ([\w:]+)/g)) {
      assert.ok(scripts[script], `${name}: npm run ${script}`);
    }
    for (const [, tool, rest] of markdown.matchAll(/(?:node|python) ((?:tools|tests|scripts)\/[\w./-]+)([^\n`]*)/g)) {
      assert.ok(files.includes(tool), `${name}: ${tool}`);
      for (const [, option] of rest.matchAll(/ --([\w-]+)/g)) {
        assert.ok(read(tool).includes(option), `${name}: ${tool} --${option}`);
      }
    }
  }
});

test('functions and names in the documents exist in the code', () => {
  for (const name of documents) {
    const plain = prose(text[name]);
    for (const [, identifier] of plain.matchAll(/`(?:[\w$]+\.)*([\w$]+)\([^`]*\)`/g)) {
      if (['log', 'exp', 'chance'].includes(identifier)) continue; // formulas
      assert.match(
        sources,
        new RegExp(`(?<![\\w$])${identifier.replace('$', '\\$')}(?![\\w$])`),
        `${name}: ${identifier}()`
      );
    }
    for (const [, identifier] of plain.matchAll(/`([A-Z][A-Z0-9_]{2,})`/g)) {
      assert.ok(sources.includes(identifier), `${name}: ${identifier}`);
    }
  }
});

test('MODULES.md describes every file', () => {
  const modules = text['docs/MODULES.md'];
  const wanted = everything
    .filter(name => /^(src|scripts|tests|tools)\//.test(name) && !name.startsWith('tests/browser/'))
    .concat(fs.readdirSync(path.join(ROOT, 'data')));
  for (const name of wanted) {
    const base = name.replace(/^(src\/\w+|scripts|tests|tools)\//, '');
    assert.ok(modules.includes('`' + name + '`') || modules.includes('`' + base + '`'), name);
  }
  for (const spec of files.filter(f => f.endsWith('.spec.js'))) {
    assert.ok(text['docs/TESTING.md'].includes('`' + path.posix.basename(spec) + '`'), spec);
  }
});

test('ENGINE.md lists every idea, with the weights of the head start', () => {
  const weights = JSON.parse(read('data/head-start.json')).w;
  const { EXTRA, F_EX } = require('./helpers').ChessEngine(8);
  const show = x => String(x).replace('-', '−');
  const rows = [...text['docs/ENGINE.md'].matchAll(/^\| (`\w+`[^|]*) \|[^|]*\| ([^|]*) \| ([^|]*) \|$/gm)];
  const found = [];
  for (const [, names, middlegame, endgame] of rows) {
    let ideas = [...names.matchAll(/`(\w+)`/g)].map(m => m[1]);
    if (names.includes(' to ')) ideas = EXTRA.slice(EXTRA.indexOf(ideas[0]), EXTRA.indexOf(ideas[1]) + 1);
    const at = ideas.map(idea => 2 * (F_EX + EXTRA.indexOf(idea)));
    assert.equal(middlegame, at.map(i => show(weights[i])).join(', '), names);
    assert.equal(endgame, at.map(i => show(weights[i + 1])).join(', '), names);
    found.push(...ideas);
  }
  assert.deepEqual(found, EXTRA);
});

test('RATINGS.md shows the measured scale', () => {
  const levels = JSON.parse(read('data/levels.json'));
  const percent = x => `${Math.round(100 * x)}%`;
  levels.steps.forEach(([positions, error], i) => {
    const row = `| ${i} | ${positions.toLocaleString('en')} | ${error / 100} | ${levels.fresh[i]} | ${levels.head[i]} |`;
    assert.ok(text['docs/RATINGS.md'].includes(row), row);
  });
  const { steps, fresh, head } = levels.human;
  steps.forEach(([level, looseness, instinct], i) => {
    const row = `| ${i} | ${level} | ${looseness} | ${percent(instinct)} | ${fresh[i]} | ${head[i]} |`;
    assert.ok(text['docs/RATINGS.md'].includes(row), row);
  });
});

test('LEARNING.md shows the numbers of the example file', () => {
  const { versions } = JSON.parse(read('examples/trained-ai.json'));
  for (const { id, raw, games, match } of versions.slice(1)) {
    const row = `| ${id} | ${games.toLocaleString('en')} | +${match.w} =${match.d} −${match.l} | ${Math.round(raw)} |`;
    assert.ok(text['docs/LEARNING.md'].includes(row), row);
  }
});
