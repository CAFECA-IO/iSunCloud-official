// The original SVG is a 600 x 300 equirectangular grid of 3 px cells.
// Store one bit per cell, from the north-west corner, instead of a JSON object per dot.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/world_dots.svg', import.meta.url), 'utf8');
const output = new URL('../src/data/world_mask.json', import.meta.url);
const width = 600;
const height = 300;
const bits = Buffer.alloc(width * height / 8);
let count = 0;
assert.match(source, /^<svg width="1800" height="900"/);
for (const [, cx, cy] of source.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="1.5"/g)) {
  const x = Number(cx) / 3 - 0.5;
  const y = Number(cy) / 3 - 0.5;
  assert.ok(Number.isInteger(x) && x >= 0 && x < width);
  assert.ok(Number.isInteger(y) && y >= 0 && y < height);
  const i = y * width + x;
  const flag = 1 << (i % 8);
  assert.equal(bits[i >> 3] & flag, 0, 'Duplicate land point');
  bits[i >> 3] |= flag;
  count++;
}
assert.equal(count, source.match(/<circle\b/g)?.length);
assert.equal(count, 59_443);
const data = JSON.stringify({ width, height, count, mask: bits.toString('base64') }) + '\n';
if (process.argv.includes('--check')) {
  assert.ok(data === await readFile(output, 'utf8'), 'Run node scripts/extract_dots.mjs to refresh the mask');
} else {
  await writeFile(output, data);
}
console.log(`${count} land points in ${bits.length} bytes`);
