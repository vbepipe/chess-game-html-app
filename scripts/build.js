/*
  Builds index.html, the whole game in one file.

    node scripts/build.js            build it
    node scripts/build.js --check    only say whether index.html is up to date (used by the tests)
    node scripts/build.js --watch    build again after every change in src/ or data/
*/
const fs = require('fs');
const path = require('path');
const { ROOT, PARTS, read, data } = require('./parts');

const TARGET = path.join(ROOT, 'index.html');
const FONTS = [
  ['Caprasimo', 400, 'caprasimo-400'],
  ['Alegreya Sans', 500, 'alegreya-sans-500'],
  ['Alegreya Sans', 700, 'alegreya-sans-700'],
  ['Alegreya Sans', 800, 'alegreya-sans-800']
];

function fontFace([family, weight, file]) {
  const bytes = fs.readFileSync(path.join(ROOT, `src/fonts/${file}.woff2`)).toString('base64');
  return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${bytes}) format("woff2")}`;
}

function build() {
  const script = [data(), ...PARTS.map(read)].join('\n');
  const licences = { LICENSE: read('LICENSE').trim(), OFL: read('src/fonts/OFL.txt').trim() };
  if (/<\/script/i.test(script)) throw new Error('The scripts contain "</script", which would end the script early.');
  for (const text of Object.values(licences)) {
    if (text.includes('-->')) throw new Error('A licence text contains "-->", which would end the comment early.');
  }
  const inserts = {
    FONTS: FONTS.map(fontFace).join('\n'),
    CSS: read('src/style.css').trim(),
    JS: script.trim(),
    ...licences,
    VERSION: JSON.parse(read('package.json')).version
  };
  let page = read('src/index.html');
  for (const [name, text] of Object.entries(inserts)) {
    const mark = `/*${name}*/`;
    if (page.split(mark).length !== 2) throw new Error(`src/index.html must contain ${mark} exactly once.`);
    page = page.replace(mark, () => text);
  }
  return page;
}

function write() {
  const page = build();
  fs.writeFileSync(TARGET, page);
  console.log(`Built index.html, ${Math.round(Buffer.byteLength(page) / 1024)} KB.`);
}

if (process.argv.includes('--check')) {
  if (!fs.existsSync(TARGET) || fs.readFileSync(TARGET, 'utf8') !== build()) {
    console.error('index.html is out of date. Run: npm run build');
    process.exit(1);
  }
  console.log('index.html is up to date.');
} else {
  write();
  if (process.argv.includes('--watch')) {
    let timer;
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          write();
        } catch (error) {
          console.error(error.message);
        }
      }, 100);
    };
    for (const folder of ['src', 'data']) fs.watch(path.join(ROOT, folder), { recursive: true }, again);
    console.log('Watching src/ and data/. Press Ctrl+C to stop.');
  }
}
