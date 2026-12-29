/* The project as a whole: things that no single file shows. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { Linter } = require('eslint');
const globals = require('globals');
const { ROOT, PARTS, read, data, namesIn } = require('../../scripts/parts');

const file = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
const code = [data(), ...PARTS.map(read)].join('\n');
const page = file('index.html');

test('index.html is up to date with src/ and data/', () => {
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/build.js'), '--check'], { stdio: 'pipe' });
});

test('every file in src/ belongs to the build', () => {
  const files = fs
    .readdirSync(path.join(ROOT, 'src'), { recursive: true })
    .map(name => name.split(path.sep).join('/'))
    .filter(name => name.endsWith('.js'));
  assert.deepEqual(files.map(name => 'src/' + name).sort(), [...PARTS].sort());
});

/* ESLint sees one file at a time. These rules need all parts, which share one scope. */
test('no part misuses a name of another part', () => {
  const names = namesIn(code);
  assert.equal(
    new Set(names).size,
    names.length,
    'a name is defined twice: ' + names.filter((n, i) => names.indexOf(n) < i)
  );
  const messages = new Linter().verify(code, [
    {
      languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: { ...globals.browser, claude: 'readonly' } },
      rules: {
        'no-undef': 'error',
        'no-const-assign': 'error',
        'no-redeclare': ['error', { builtinGlobals: false }],
        'no-unused-vars': ['error', { caughtErrors: 'none' }],
        'prefer-const': ['error', { destructuring: 'all' }]
      }
    }
  ]);
  const lines = code.split('\n');
  assert.deepEqual(
    messages.map(m => `${m.message} ${(lines[m.line - 1] || '').trim()}`),
    []
  );
});

/* The layers, see docs/ARCHITECTURE.md: which names may a group of parts use? */
function unknownNames(parts, available) {
  const text = [data(), ...parts.map(read)].join('\n');
  const messages = new Linter().verify(text, [
    { languageOptions: { ecmaVersion: 2024, sourceType: 'script', globals: available }, rules: { 'no-undef': 'error' } }
  ]);
  return [...new Set(messages.map(m => m.message))];
}

test('the core needs no page', () => {
  const core = PARTS.filter(name => name.startsWith('src/core/'));
  assert.deepEqual(unknownNames(core, { performance: 'readonly', atob: 'readonly' }), []);
});

test('the show knows nothing about the game', () => {
  const show = PARTS.filter(name => /^src\/(core|show)\//.test(name));
  const settings = ['src/app/util.js', 'src/app/settings.js'];
  const unknown = unknownNames([...settings, ...show], globals.browser);
  // settings.js brings the page up to date after a change, and that part belongs to the app
  const own = unknownNames(settings, { ...globals.browser, clamp: 'readonly', pad2: 'readonly', many: 'readonly' });
  assert.deepEqual(
    unknown.filter(message => !own.includes(message)),
    []
  );
});

test('the page contacts no server', () => {
  const allowed = [
    'http://www.w3.org/2000/svg', // the name of the SVG language, not an address that is opened
    'https://database.lichess.org' // a comment says where the games come from
  ];
  const found = [...page.matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`<>)]*/gi)].map(m =>
    m[0].replace(/[.,]$/, '')
  );
  const licence = file('src/fonts/OFL.txt'); // names the homes of the fonts
  assert.deepEqual(
    found.filter(url => !allowed.includes(url) && !licence.includes(url)),
    []
  );
  assert.doesNotMatch(page, /<(?:script|link|img|iframe)\b[^>]*\b(?:src|href)=(?!["']?data:)/i);
  assert.match(page, /http-equiv="Content-Security-Policy" content="default-src 'none'; [^"]*"/);
  assert.doesNotMatch(page.match(/http-equiv="Content-Security-Policy"[^>]*>/)[0], /https?:|connect-src|\*/);
  assert.doesNotMatch(code, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/);
});

test('version numbers agree', () => {
  const { version } = JSON.parse(file('package.json'));
  assert.equal(JSON.parse(file('package-lock.json')).version, version);
  assert.match(page, new RegExp(`Version ${version.replaceAll('.', '\\.')}\\b`));
  assert.ok(file('CHANGELOG.md').includes(`## ${version}`), 'CHANGELOG.md describes this version');
});

test('the MIT licence is in the package and in the page', () => {
  assert.equal(JSON.parse(file('package.json')).license, 'MIT');
  assert.equal(JSON.parse(file('package-lock.json')).packages[''].license, 'MIT');
  const licence = file('LICENSE').trim();
  assert.match(licence, /^MIT License\n/);
  assert.ok(page.includes(licence));
  const [holder] = licence.match(/Copyright \(c\) .*/);
  assert.ok(page.slice(0, 1000).includes(holder), 'the notice at the top of src/index.html names the same holder');
});

/* What the puppet can say. A missing key would leave it silent, a long line would not fit the speech bubble. */
test('all lines of the puppet exist, are used and fit their bubble', () => {
  const text = read('src/show/lines.js');
  const LINES = new Function(text + '; return LINES;')();
  const keys = Object.keys(LINES);
  const rest = PARTS.filter(name => name !== 'src/show/lines.js')
    .map(read)
    .join('\n');
  for (const [key, lines] of Object.entries(LINES)) {
    assert.ok(lines.length, key);
    assert.equal(new Set(lines).size, lines.length, key + ' has a line twice');
    for (const line of lines) assert.ok(line.length <= 65, `${key}: "${line}" has ${line.length} characters`);
    const stem = key.replace(/(Big|Short|Off)$/, ''); // ending.js and speech.js add these to a key
    assert.ok(new RegExp(`'(${key}|${stem})'`).test(rest), `nothing uses "${key}"`);
  }
  for (const [, first, second] of rest.matchAll(
    /speak\([^,()]*(?:\([^()]*\))?[^,()]*,\s*'(\w+)'(?:\s*:\s*'(\w+)')?/g
  )) {
    for (const key of [first, second].filter(Boolean)) assert.ok(keys.includes(key), key);
  }
});

test('every element that the code asks for is in the page', () => {
  const html = file('src/index.html') + code;
  for (const [, id] of code.matchAll(/\$\('([\w-]+)'\)/g)) assert.match(html, new RegExp(`id="${id}"`), id);
});
