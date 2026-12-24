// Run against a local production build. Use synthetic regions so an empty dashboard
// and a busy dashboard exercise exactly the same renderer and selection code.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { COUNTRIES } from '../src/constants/countries.ts';

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:3000');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const countries = COUNTRIES.map((region, i) => ({
  ...region, count: i + 1, storage: i + 1, flops: i + 1, ram: (i + 1) * 8,
}));
const total = countries.reduce((sum, region) => sum + region.count, 0);
const fixture = {
  total_nodes: total, countries, simulated: total, unlocated: 0,
  stats: { storage: total, flops: total, ram: 8 * total },
};

const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: 'chrome' });
const errors = [];

async function dashboard(path, mode) {
  const page = await browser.newPage({
    viewport: mode === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    reducedMotion: mode === 'mobile' ? 'reduce' : 'no-preference',
    locale: 'en-US',
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const requests = [];
  await page.route('**/api/v1/nodes*', route => {
    requests.push(new URL(route.request().url()).search);
    return route.fulfill({ json: fixture });
  });
  await page.addInitScript(fallback => {
    window.globeTest = { frames: 0, points: 0, grids: 0 };
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawArrays;
    proto.drawArrays = function (mode, start, count) {
      if (mode === this.POINTS) {
        window.globeTest.frames++;
        window.globeTest.points = count;
      }
      if (mode === this.LINES) window.globeTest.grids++;
      return draw.call(this, mode, start, count);
    };
    if (fallback) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : original.call(this, type, ...args);
      };
    }
  }, mode === 'fallback');
  const res = await page.goto(new URL(path, base).href);
  assert.match(res.headers()['content-security-policy'], /script-src [^;]*'nonce-/);
  assert.equal(res.headers()['x-content-type-options'], 'nosniff');
  await page.waitForFunction(n => document.querySelectorAll('.earth-marker').length === n, countries.length);
  await page.waitForSelector('.earth-marker:not([hidden]) i');
  assert.deepEqual(requests, ['?view=summary']);
  const type = await page.locator('.earth-stage').getAttribute('data-renderer');
  assert.equal(type, mode === 'fallback' ? 'canvas' : 'webgl');
  if (type === 'webgl') {
    const { frames, grids, points } = await page.evaluate(() => window.globeTest);
    assert.equal(points, 59_443);
    assert.equal(grids, frames);
  }
  return { page, requests };
}

try {
  const home = await dashboard('/', 'desktop');
  await home.page.waitForFunction(() => window.globeTest.frames > 2);
  await home.page.close();

  for (const mode of ['desktop', 'mobile', 'fallback']) {
    const { page, requests } = await dashboard('/explorer', mode);
    assert.equal(await page.locator('section button').count(), countries.length);
    if (mode === 'mobile') {
      await page.waitForTimeout(250);
      const frames = await page.evaluate(() => window.globeTest.frames);
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => window.globeTest.frames), frames);
    }
    await page.locator('section button').filter({ hasText: 'New York' }).click();
    await page.waitForFunction(() => {
      const marker = document.querySelector('.earth-marker.selected.labelled');
      if (!marker || marker.hidden) return false;
      const matrix = new DOMMatrix(getComputedStyle(marker).transform);
      return Math.abs(matrix.m41) < 0.3 && Math.abs(matrix.m42) < 0.3;
    });
    const stage = page.locator('.earth-stage');
    const width = (await page.locator('canvas').boundingBox()).width;
    await stage.press('+');
    await page.waitForFunction(w => document.querySelector('canvas').getBoundingClientRect().width > w, width);
    await page.waitForSelector('.earth-marker.selected', { state: 'detached' });
    if (mode === 'desktop') {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const before = await page.evaluate(() => window.globeTest.frames);
      const polls = requests.length;
      await page.waitForTimeout(5200);
      assert.equal(await page.evaluate(() => window.globeTest.frames), before);
      assert.equal(requests.length, polls);
      await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await page.waitForFunction(n => window.globeTest.frames > n, before);
      await page.waitForLoadState('networkidle');
      assert.equal(requests.length, polls + 1);
      await page.locator('header nav a[href="/downloads"]').click();
      await page.waitForSelector('#whitepaper');
      await page.waitForTimeout(5200);
      assert.equal(requests.length, polls + 1);
    }
    await page.close();
    console.log(mode, 'globe verified');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
