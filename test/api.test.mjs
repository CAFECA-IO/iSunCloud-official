import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

// Run the actual route handlers with no production files, keys or provider calls.
const root = process.cwd();
const sandbox = await mkdtemp(join(tmpdir(), 'isuncloud-test-'));
process.chdir(sandbox);
after(async () => {
  process.chdir(root);
  await rm(sandbox, { recursive: true, force: true });
});
delete process.env.GOOGLE_API_KEY;
delete process.env.ISUNCLOUD_NODE_TOKEN;
process.env.ISUNCLOUD_SIMULATE_NODES = 'false';
process.env.GOOGLE_MODEL_NAME = 'test-model';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) {
      return next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context);
    }
    return next(specifier, context);
  },
});

const nodes = await import('../src/app/api/v1/nodes/route.ts');
const ask = await import('../src/app/api/v1/ask/route.ts');
const reports = await import('../src/app/api/v1/reports/[id]/route.ts');
const recent = await import('../src/app/api/v1/recent_reports/route.ts');
const { readBody } = await import('../src/lib/api.ts');
const host = 'http://localhost';
const token = randomUUID();
const auth = { Authorization: `Bearer ${token}` };
const info = { networkId: 8017, enode: `enode://${'a'.repeat(128)}@192.0.2.1:30303` };
const record = { country: 'Taiwan', nodeInfo: info, resources: { flops: 1.5, ram: 32, storage: 0.75 } };
const report = id => reports.GET(new Request(host), { params: Promise.resolve({ id }) });

function post(data, headers = {}) {
  return new Request(host, {
    method: 'POST',
    headers: { host: 'localhost', 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data),
  });
}

test('JSON guards enforce actual bytes, media type, origin and shape', async () => {
  assert.equal((await readBody(post({ text: '繁體中文' }), 16)).status, 413);
  assert.equal((await readBody(post({}, { 'Content-Length': '5000' }), 64)).status, 413);
  assert.equal((await readBody(post({}, { Origin: 'https://other.example' }), 64)).status, 403);
  assert.equal((await readBody(post({}, { 'Sec-Fetch-Site': 'cross-site' }), 64)).status, 403);
  assert.equal((await readBody(post({}, { 'Content-Type': 'text/plain' }), 64)).status, 415);
  assert.equal((await readBody(post([]), 64)).status, 400);
  assert.deepEqual(await readBody(post({ ok: 1 }, { Origin: host }), 64), { ok: 1 });
});

test('registration fails closed and validates reported resources', async () => {
  assert.equal((await nodes.POST(post(record))).status, 503);
  process.env.ISUNCLOUD_NODE_TOKEN = token;
  assert.equal((await nodes.POST(post(record))).status, 401);
  assert.equal((await nodes.POST(post(record, { Authorization: 'Bearer ' + randomUUID() }))).status, 401);
  for (const change of [
    { country: 'Unknown' }, { nodeInfo: { ...info, networkId: 1 } }, { nodeInfo: { ...info, enode: 'invalid' } },
    { resources: { ram: -1 } }, { resources: { flops: 'one' } }, { resources: { storage: 1e12 } },
  ]) {
    assert.equal((await nodes.POST(post({ ...record, ...change }, auth))).status, 400);
  }
  assert.deepEqual(await readdir(sandbox), []);
});

test('concurrent heartbeats are saved, count once and remain private', async () => {
  const second = { ...record, country: undefined, nodeInfo: { ...info, enode: info.enode.replace('aa', 'bb') } };
  const writes = await Promise.all([record, second].map(r => nodes.POST(post(r, auth))));
  for (const res of writes) assert.equal(res.status, 200);
  const update = await nodes.POST(post({ nodeInfo: info, resources: { flops: 0 } }, auth));
  assert.equal((await update.json()).updated, true);
  const saved = JSON.parse(await readFile('data/nodes.json', 'utf8'));
  assert.equal(saved.length, 2);
  const response = await nodes.GET(new Request(host + '?view=summary'));
  assert.match(response.headers.get('cache-control'), /no-store/);
  const summary = await response.json();
  assert.equal(summary.total_nodes, 2);
  assert.equal(summary.unlocated, 1);
  assert.equal(summary.simulated, 0);
  assert.deepEqual(summary.stats, { flops: 1.5, storage: 1.5, ram: 64 });
  assert.equal(summary.countries.find(c => c.name === 'Taiwan').count, 1);
  const { nodes: list, ...totals } = await (await nodes.GET(new Request(host))).json();
  assert.deepEqual(totals, summary);
  assert.equal(list.length, 2);
  assert.doesNotMatch(JSON.stringify(list), /enode|nodeInfo|192\.0\.2\.1|client/);
});

test('only valid, bounded report requests reach the model', async () => {
  assert.equal((await ask.POST(post({ message: 'GPU memory' }))).status, 503);
  for (const body of [
    { message: ' ' }, { message: 'A'.repeat(2001) }, { message: 'CPU', language: 'xx' },
    { message: 'CPU', publish: 'true' },
  ]) {
    assert.equal((await ask.POST(post(body))).status, 400);
  }
  assert.equal((await ask.POST(post({ message: 'token economics' }))).status, 422);
});

test('publishing requires consent and archive reads enforce file boundaries', async t => {
  const key = randomUUID();
  process.env.GOOGLE_API_KEY = key;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
    assert.equal(options.headers['x-goog-api-key'], key);
    const body = JSON.parse(options.body);
    assert.doesNotMatch(body.systemInstruction.parts[0].text, /GPU budget/);
    assert.equal(body.contents[0].parts[0].text, 'GPU budget');
    return Response.json({ candidates: [{ content: { parts: [{ text: '## Test report' }] } }] });
  });
  const data = { message: 'GPU budget', language: 'zh-TW' };
  const privateResult = await (await ask.POST(post(data))).json();
  assert.equal(privateResult.id, undefined);
  assert.match(privateResult.reply, /Test report/);
  assert.deepEqual(await (await recent.GET()).json(), []);
  const { id, reply } = await (await ask.POST(post({ ...data, publish: true }))).json();
  assert.equal((await (await report(id)).json()).content, reply);
  const extra = [randomUUID(), randomUUID(), randomUUID()];
  await mkdir('data/reports', { recursive: true });
  await symlink('unlisted.md', `data/reports/${extra[0]}.md`);
  await writeFile('data/reports/unlisted.md', 'Unlisted');
  await writeFile(`data/reports/${extra[1]}.md`, 'token economics');
  await writeFile(`data/reports/${extra[2]}.md`, 'A'.repeat(65_537));
  for (const name of ['unlisted', ...extra]) assert.equal((await report(name)).status, 404);
  assert.deepEqual(await (await recent.GET()).json(), [{ id, title: data.message }]);
  const results = await Promise.all(Array.from({ length: 6 }, () => ask.POST(post(data))));
  assert.equal(results.filter(r => r.status === 429).length, 2);
});
