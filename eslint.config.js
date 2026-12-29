const globals = require('globals');
const { PARTS, read, data, namesIn } = require('./scripts/parts');

/* The page has one shared scope, so every part may use the names that the other parts define. */
const shared = Object.fromEntries(
  [data(), ...PARTS.map(read)].flatMap(code => namesIn(code)).map(name => [name, 'writable'])
);

const rules = {
  // mistakes
  'no-undef': 'error',
  'no-unused-vars': ['error', { caughtErrors: 'none' }],
  'no-redeclare': ['error', { builtinGlobals: false }],
  'no-const-assign': 'error',
  'no-func-assign': 'error',
  'no-dupe-args': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-fallthrough': 'error',
  'no-unreachable': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-sparse-arrays': 'error',
  'no-loss-of-precision': 'error',
  'no-unsafe-finally': 'error',
  'no-unsafe-negation': 'error',
  'no-useless-escape': 'error',
  'no-template-curly-in-string': 'error',
  'no-cond-assign': ['error', 'except-parens'],
  'array-callback-return': 'error',
  'use-isnan': 'error',
  'valid-typeof': 'error',
  // style, apart from what Prettier does
  'one-var': ['error', 'never'],
  curly: ['error', 'multi-line', 'consistent'],
  'prefer-const': ['error', { destructuring: 'all' }],
  'no-var': 'error'
};

module.exports = [
  { ignores: ['index.html', 'node_modules/', 'playwright-report/', 'test-results/', 'tools/out/'] },
  {
    files: ['src/**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'script',
      globals: { ...globals.browser, claude: 'readonly', ...shared }
    },
    // A name that another part uses looks unused here, and a variable that another part changes looks like a constant.
    // tests/unit/project.test.js checks both over all parts together.
    rules: { ...rules, 'no-unused-vars': ['error', { vars: 'local', caughtErrors: 'none' }], 'prefer-const': 'off' }
  },
  {
    files: ['*.js', 'scripts/**/*.js', 'tests/**/*.js', 'tools/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: globals.node },
    rules
  },
  {
    files: ['tests/browser/**/*.js', 'tests/soak.js', 'tools/screenshots.js'], // parts of these run in the page
    languageOptions: { globals: { ...globals.browser, UNDERSTUDY: 'readonly', soak: 'readonly' } }
  }
];
