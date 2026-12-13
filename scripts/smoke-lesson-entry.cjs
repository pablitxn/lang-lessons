const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Shipped lesson entry, actual IndexedDB and local photographs. HTTP and connection hints are fixtures.
async function checkEntry(browser, origin, saveData) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const transport = await installBrowserTransport(context, origin, { enabled: false });
  await context.addInitScript(saver => {
    Object.defineProperty(navigator, 'connection', { value: { effectiveType: '4g', downlink: 10, saveData: saver } });
    let seed = 160;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    window.snapshotOperations = [];
    for (const operation of ['get', 'put', 'delete']) {
      const original = IDBObjectStore.prototype[operation];
      IDBObjectStore.prototype[operation] = function (...args) {
        if (this.name === 'snapshots') window.snapshotOperations.push(operation);
        return original.apply(this, args);
      };
    }
  }, saveData);
  const page = await context.newPage();
  const errors = [];
  const pictures = [];
  const entries = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/images/verbs/')) pictures.push(path);
    if (path === '/api/learning/session/enter') entries.push(request.postDataJSON());
  });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await context.route('**/api/learning/session/enter', async route => {
    await gate;
    await route.fallback();
  });
  try {
    await page.goto(origin, { waitUntil: 'networkidle' });
    const card = page.getByRole('link', { name: 'Start Picture practice', exact: true });
    await card.waitFor();
    const cover = await card.locator('img').getAttribute('src');
    assert.equal(pictures[0], cover);
    assert.equal(pictures.length, saveData ? 1 : 2, 'At most one exercise photograph is prepared');
    assert.equal(entries.length, 0);
    assert.equal(transport.statusRequests, 0);
    assert.deepEqual(await page.evaluate(() => window.snapshotOperations), []);

    const request = page.waitForRequest('**/api/learning/session/enter');
    await card.tap();
    await request;
    await page.getByText('Opening lesson…', { exact: true }).waitFor();
    assert.equal(await page.getByRole('textbox').count(), 0, 'An unresolved entry never exposes a writable field');
    assert.deepEqual(await page.evaluate(() => window.snapshotOperations), []);
    assert.equal(transport.learningCalls.some(path => /usage|progress/.test(path)), false);
    assert.equal(transport.statusRequests, 0);
    release();

    const past = page.getByRole('textbox', { name: 'Past', exact: true });
    await past.fill('local draft');
    const image = page.locator('img.verbs-picture');
    const photo = await image.evaluate(async element => { await element.decode(); return element.getAttribute('src'); });
    if (!saveData) assert.equal(photo, pictures[1], 'The lesson uses the prepared photo');
    assert.equal(entries.length, 1);
    await page.getByRole('link', { name: 'All lessons', exact: true }).click();
    await card.waitFor();
    await page.waitForLoadState('networkidle');
    await card.tap();
    await past.waitFor();
    assert.equal(await past.inputValue(), 'local draft');
    assert.equal(await image.getAttribute('src'), photo, 'The saved photograph takes precedence on reentry');
    assert.equal(entries.length, 2);
    assert.notEqual(entries[0].operationId, entries[1].operationId);
    assert.equal(transport.sessionRequests, 0);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(transport.externalRequests, []);
    console.log(JSON.stringify({ status: 'passed', saveData, evidence: 'Chrome, real IndexedDB, simulated HTTP and network hints',
      checks: ['touch preload budget', 'held entry', 'one operation per visit', 'first photo', 'restored draft and photo', 'no audio'] }));
  } finally {
    release();
    await context.close();
  }
}

(async () => {
  const port = process.argv[2] ?? '5174';
  assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const saveData of [false, true]) await checkEntry(browser, `http://127.0.0.1:${port}`, saveData);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
