// Run with Node 20+ after starting the app. The check only reads public pages and files.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3000');
const editions = ['en', 'zh-TW', 'zh-CN', 'ja', 'ko'];
const seen = new Set();
const listing = await fetch(new URL('/downloads', base));
assert.equal(listing.status, 200);
const html = await listing.text();
assert.match(html, /id="whitepaper"/);

for (const locale of editions) {
  const pdf = `/whitepapers/iSunCloud-Technical-Whitepaper-${locale}.pdf`;
  const cover = `/whitepapers/cover-${locale}.webp`;
  assert.ok(html.includes(`href="${pdf}"`), `Missing download for ${locale}`);
  for (const [path, mime] of [[pdf, 'application/pdf'], [cover, 'image/webp']]) {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('content-type')?.split(';')[0], mime, path);
    const data = Buffer.from(await response.arrayBuffer());
    const original = await readFile(new URL('../public' + path, import.meta.url));
    assert.ok(data.equals(original), `Wrong file at ${path}`);
    if (path === pdf) {
      assert.equal(data.subarray(0, 5).toString(), '%PDF-');
      const hash = createHash('sha256').update(data).digest('hex');
      assert.ok(!seen.has(hash), `Duplicate PDF for ${locale}`);
      seen.add(hash);
    }
  }
  console.log(`${locale} PDF and cover verified`);
}
