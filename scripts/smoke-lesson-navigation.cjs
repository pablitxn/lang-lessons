const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Real routes and IndexedDB, with deliberately stalled HTTP and no live provider.
async function checkSwitching(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const transport = await installBrowserTransport(context, origin);
  const page = await context.newPage();
  const errors = [];
  const entries = [];
  page.on('pageerror', error => errors.push(error.message));
  const opening = Promise.withResolvers();
  const activity = Promise.withResolvers();
  const photo = Promise.withResolvers();
  const progress = Promise.withResolvers();
  await page.route('**/api/learning/session/enter', async route => {
    entries.push(route.request().postDataJSON().mode);
    await opening.promise;
    await route.fallback();
  });
  await page.route('**/api/learning/usage/written', async route => {
    if (route.request().postDataJSON().kind === 'hidden') await activity.promise;
    await route.fallback();
  });
  await page.route('**/api/learning/recovery?*', async route => {
    await progress.promise;
    await route.fallback();
  });
  const link = name => page.getByRole('link', { name, exact: true });
  const past = page.getByRole('textbox', { name: 'Past', exact: true });
  const exercise = page.locator('.ll-exercise');
  try {
    await page.goto(origin);
    await link('Start Verb practice').tap();
    await page.getByText('Opening lesson…').waitFor();
    assert.equal(await page.getByRole('textbox').count(), 0);
    opening.resolve();
    await past.fill('kept draft');
    const id = await page.locator('.verbs-lesson').getAttribute('data-exercise');
    await page.waitForFunction(() => document.fonts.check('16px "DM Sans"') && document.fonts.check('italic 32px "Fraunces"'));
    const hidden = page.waitForRequest(request => request.url().endsWith('/usage/written') && request.postDataJSON().kind === 'hidden');
    const fence = page.waitForRequest('**/api/learning/recovery?*');
    await link('Sentence practice').tap();
    // Neither response has returned. A serial implementation cannot reach both requests.
    await Promise.all([hidden, fence]);
    await page.getByText('Saving your practice…').waitFor();
    assert.deepEqual(entries, ['verb-visible']);
    const acknowledged = page.waitForResponse('**/api/learning/recovery?*');
    progress.resolve();
    await acknowledged;
    assert.equal(await page.locator('.lesson-sheet').evaluate(sheet => sheet.inert), true);
    assert.equal(await past.inputValue(), 'kept draft');
    activity.resolve();
    const next = page.getByRole('button', { name: 'Next sentence', exact: true });
    await next.waitFor();
    assert.deepEqual(entries, ['verb-visible', 'sentence']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const sentence = page.locator('.ll-sentences');
    const initial = await sentence.getAttribute('data-exercise-id');
    await next.press('Enter');
    await page.waitForFunction(old => document.querySelector('.ll-sentences').dataset.exerciseId !== old, initial);
    assert.equal(await next.evaluate(button => document.activeElement === button), true);
    assert.equal(await exercise.evaluate(node => node.getAnimations().length), 0);

    // Failure must not change the URL, dispose the lesson, or strand the user after retry.
    await page.route('**/api/learning/recovery?*', route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await link('Verb practice').tap();
    const retry = page.getByRole('button', { name: 'Try leaving again', exact: true });
    await retry.waitFor();
    assert.equal(new URL(page.url()).hash, '#/sentence');
    assert.equal(await page.locator('.lesson-sheet').evaluate(sheet => sheet.inert), false);
    await retry.tap();
    await past.waitFor();
    assert.equal(await past.inputValue(), 'kept draft');
    assert.equal(await page.locator('.verbs-lesson').getAttribute('data-exercise'), id);
    assert.deepEqual(entries, ['verb-visible', 'sentence', 'verb-visible']);

    await page.route('**/images/verbs/**', async route => { await photo.promise; await route.fallback(); });
    await link('Picture practice').tap();
    await page.getByText('Loading picture…').waitFor();
    const top = () => past.evaluate(element => element.getBoundingClientRect().top);
    const before = await top();
    photo.resolve();
    await page.locator('img.verbs-picture').evaluate(image => image.decode());
    await page.getByText('Loading picture…').waitFor({ state: 'detached' });
    assert.ok(Math.abs(await top() - before) < 1, 'The answer stays still when the photo arrives');
    await page.goBack();
    await page.getByRole('heading', { name: 'Verb practice', exact: true }).waitFor();
    await past.waitFor();
    assert.equal(await past.inputValue(), 'kept draft');
    assert.equal(transport.sessionRequests, 0);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    assert.deepEqual(transport.externalRequests, []);
    assert.deepEqual(errors, []);
    console.log('Passed direct switches, concurrent saves, failed save retry, keyboard focus, reduced motion, photo layout and history.');
  } finally {
    opening.resolve(); activity.resolve(); photo.resolve(); progress.resolve();
    await context.close();
  }
}

async function checkEarlyReturn(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 320, height: 480 }, reducedMotion: 'reduce' });
  const transport = await installBrowserTransport(context, origin);
  const page = await context.newPage();
  const gate = Promise.withResolvers();
  await page.route('**/api/learning/session/enter', async route => { await gate.promise; await route.fallback(); });
  try {
    await page.goto(origin);
    const card = page.locator('.lesson-card-sentence');
    await card.waitFor();
    await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, document.body.scrollHeight); });
    const position = await page.evaluate(() => window.scrollY);
    assert.ok(position > 0);
    await card.click();
    await page.getByText('Opening lesson…').waitFor();
    await page.locator('.back-link').click();
    await page.locator('.back-link[aria-busy="true"]').waitFor();
    assert.equal(await page.getByRole('alert').count(), 0);
    assert.equal(new URL(page.url()).hash, '#/sentence');
    gate.resolve();
    await card.waitFor();
    assert.equal(await page.evaluate(() => window.scrollY), position);
    assert.equal(transport.learningCalls.filter(path => path.endsWith('/session/enter')).length, 1);
    assert.equal(transport.sessionRequests, 0);
    assert.deepEqual(transport.externalRequests, []);
    console.log('Passed early return through the exit guard and catalog scroll restoration.');
  } finally { gate.resolve(); await context.close(); }
}

(async () => {
  const port = process.argv[2] ?? '5174';
  assert.match(port, /^\d{4,5}$/);
  const origin = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    await checkSwitching(browser, origin);
    await checkEarlyReturn(browser, origin);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
