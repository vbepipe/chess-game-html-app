/*
  Packs the fitted model into data/human-style.json: whole numbers with a scale, as base64 text.

    node tools/human/export.js [--model tools/out/model.json] [--out data/human-style.json]

  humanLoad() in src/core/human.js unpacks it. docs/DATA_FORMATS.md describes the file.
*/
const fs = require('fs');
const path = require('path');
const { parseArgs } = require('util');
const { ROOT, load } = require('../../scripts/parts');
const { humanCells } = load();

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: path.join(ROOT, 'tools/out/model.json') },
    out: { type: 'string', default: path.join(ROOT, 'data/human-style.json') }
  }
});
const model = JSON.parse(fs.readFileSync(values.model, 'utf8'));
const short = x => +x.toPrecision(6);
const base64 = numbers => Buffer.from(numbers.buffer).toString('base64');

// the three tables, only the entries that a piece can use, as 8-bit numbers side by side
const cells = humanCells();
const tables = ['middlegame', 'endgame', 'level'].map(name => model.tables[name]);
const scale = tables.map(table => Math.max(...cells.map(c => Math.abs(table[c]))) / 127 || 1);
const table = Int8Array.from(cells.flatMap(c => tables.map((t, k) => Math.round(t[c] / scale[k]))));

// the weights of the network, as 16-bit numbers one part after the other
const parts = [];
const net = [];
for (const [name, numbers] of Object.entries(model.net)) {
  const step = short(numbers.reduce((most, x) => Math.max(most, Math.abs(x)), 0) / 32000 || 1);
  parts.push([name, numbers.length, step]);
  net.push(...numbers.map(x => Math.round(x / step)));
}

const text = JSON.stringify({
  h1: model.h1,
  h2: model.h2,
  scale: scale.map(short),
  parts,
  table: base64(table),
  net: base64(Int16Array.from(net)),
  time: model.time,
  quit: model.quit
});
fs.writeFileSync(values.out, text);
console.log(`Wrote ${values.out}, ${Math.round(text.length / 1024)} KB.`);
