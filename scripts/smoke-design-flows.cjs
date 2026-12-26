const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Real rendering and storage with synthetic identities and injected transport failures.
async function run() {
  const port = process.argv[2] ?? '5174';
  assert.match(port, /^\d{4,5}$/);
  const origin = 'http://127.0.0.1:' + port;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: 'light' });
    const transport = await installBrowserTransport(context, origin, { enabled: false });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !/Failed to load resource.*(401|503)/.test(message.text())) errors.push(message.text());
    });
    const button = name => page.getByRole('button', { name, exact: true });
    const link = name => page.getByRole('link', { name, exact: true });
    const field = name => page.getByLabel(name, { exact: true });
    const focused = target => target.evaluate(element => element === document.activeElement);
    const fail = route => route.fulfill({ status: 503, json: { error: 'private-test-detail' } });
    const check = async name => {
      assert.equal(await page.locator('vite-error-overlay').count(), 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /private-test-detail/);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('html, dialog[open], .preferences-content, .ll-notice')]
        .every(element => element.scrollWidth <= element.clientWidth + 1)), true, name + ' fits without horizontal scrolling');
      if (process.env.EVIDENCE_DIR) {
        mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: join(process.env.EVIDENCE_DIR, name + '.png'), animations: 'disabled' });
      }
    };
    let configFailed = true;
    let accountFailed = true;
    let syncFailed = false;
    let currentFailed = false;
    let entryFailed = false;
    let logoutFailed = true;
    await page.route('**/api/learning/config', route => configFailed ? fail(route) : route.fallback());
    await page.route('**/api/me', route => accountFailed ? fail(route) : route.fallback());
    await page.route('**/api/learning/preferences', route => syncFailed && route.request().method() === 'POST' ? fail(route) : route.fallback());
    await page.route('**/api/learning/session/current', route => currentFailed ? fail(route) : route.fallback());
    await page.route('**/api/learning/session/enter', route => entryFailed ? fail(route) : route.fallback());
    await page.route('**/api/auth/sign-out', route => logoutFailed ? fail(route) : route.fulfill({ json: { ok: true } }));

    await page.goto(origin);
    assert.equal(await page.title(), 'English practice');
    await page.getByText('Practice is unavailable').waitFor();
    await check('service');
    configFailed = false;
    await button('Try again').click();
    await page.getByRole('heading', { name: /open your account/ }).waitFor();
    accountFailed = false;
    await button('Try again').click();
    await button('Preferences').click();
    const styles = page.getByRole('group', { name: 'Avatar style' });
    await styles.getByRole('button').first().focus();
    await page.keyboard.press('End');
    assert.ok(await focused(styles.getByRole('button').last()));
    await page.keyboard.press('Home');
    assert.ok(await focused(styles.getByRole('button').first()));
    await button('Profile').focus();
    await page.keyboard.press('ArrowDown');
    assert.ok(await focused(button('Appearance')));
    await page.keyboard.press('Enter');
    await field('Theme').waitFor();
    assert.equal(await page.locator('.preference-sync').innerText(), '');
    await check('appearance');
    syncFailed = true;
    await field('Theme').selectOption('dark');
    const retry = button('Retry sync');
    await retry.waitFor();
    assert.equal(await field('Theme').inputValue(), 'dark');
    await check('sync');
    syncFailed = false;
    await retry.click();
    await retry.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => {
      const cached = JSON.parse(localStorage.getItem('lang-lessons.account-settings.v1:browser-fixture-student') || 'null');
      return cached?.settings.theme === 'dark' && !cached.dirty.length;
    });
    await field('Theme').selectOption('light');
    await button('Voice').click();
    const microphone = button('Check microphone access');
    for (const [name, message] of [['NotFoundError', 'No microphone found'], ['NotReadableError', 'microphone is busy'],
      ['NotAllowedError', 'access is blocked'], [null, 'access is allowed']]) {
      await page.evaluate(error => { window.__voiceTransportFixture.mediaError = error; }, name);
      await microphone.click();
      await page.getByText(message, { exact: false }).waitFor();
      assert.ok(await microphone.isEnabled());
      if (name === 'NotAllowedError') await check('microphone-denied');
    }
    assert.equal((await inspectTransport(page)).tracks[0].stopped, true);
    await check('microphone');
    await button('Learning').click();
    await field('Grammar difficulty').selectOption('3');
    await check('learning');
    await page.setViewportSize({ width: 1024, height: 768 });
    await check('settings-wide');
    await button('Appearance').click();
    await check('appearance-wide');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.ok(await focused(button('Preferences')));
    assert.equal(transport.sessionRequests, 0);
    console.log('Passed service and account retry, settings sync, keyboard navigation and microphone recovery.');

    currentFailed = true;
    await button('Your progress').click();
    await button('Try again').waitFor();
    currentFailed = false;
    await button('Try again').click();
    await link('Start picture practice').waitFor();
    assert.equal(transport.learningCalls.includes('/api/learning/session/enter'), false);
    await check('first-lesson');
    await page.keyboard.press('Escape');
    entryFailed = true;
    await link('Start Verb practice').click();
    await button('Try opening lesson again').waitFor();
    await check('entry');
    entryFailed = false;
    await button('Try opening lesson again').click();
    const past = page.getByRole('textbox', { name: 'Past', exact: true });
    await past.fill('my unfinished draft');
    await link('All lessons').click();
    await button('Your progress').click();
    await page.getByText('1 of 2 fields filled on this device.').waitFor();
    assert.doesNotMatch(await page.getByRole('dialog').innerText(), /my unfinished draft/);
    await check('progress');
    await link('Continue lesson').click();
    await past.waitFor();
    assert.equal(await past.inputValue(), 'my unfinished draft');
    await button('Preferences').click();
    await button('Learning').click();
    await field('Idioma de aprendizaje').selectOption('fr');
    await page.getByRole('heading', { name: 'Apprentissage', exact: true }).waitFor();
    assert.equal(new URL(page.url()).hash, '#/');
    await button('Fermer les préférences').click();
    await button('Mes progrès').click();
    await page.getByText(/Ta dernière leçon était en anglais/).waitFor();
    assert.equal(await page.getByRole('link', { name: 'Reprendre la leçon' }).count(), 0);
    await page.keyboard.press('Escape');
    await button('Préférences').click();
    await button('Apprentissage').click();
    await field('Langue d’apprentissage').selectOption('en');
    await button('Close preferences').click();
    await button('Preferences').click();
    await button('Sign out').click();
    await button('Retry sign out').waitFor();
    await check('sign-out');
    logoutFailed = false;
    await button('Retry sign out').click();
    await page.locator('input[autocomplete=username]').waitFor();
    await check('login');
    await page.route('**/api/auth/sign-in/email', fail);
    await page.locator('input[autocomplete=username]').fill('learner@example.test');
    await page.locator('input[autocomplete=current-password]').fill(randomUUID());
    await button('Sign in').click();
    await page.getByRole('alert').waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'alert');
    await page.keyboard.press('Tab');
    assert.ok(await focused(page.locator('input[autocomplete=username]')));
    assert.equal(await page.locator('input[autocomplete=current-password]').inputValue(), '');
    assert.equal(transport.sessionRequests, 0);
    console.log('Passed empty, unavailable and active progress, lesson recovery, draft preservation and sign-out retry.');

    const token = randomBytes(32).toString('base64url');
    let policyFailed = true;
    let redemptionAttempts = 0;
    await page.route('**/api/learning/credential-links/policy', route => policyFailed ? fail(route) : route.fulfill({ json: { min: 12, max: 128 } }));
    await page.route('**/api/learning/credential-links/redeem', route => {
      redemptionAttempts++;
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto(origin + '/account/credentials#token=' + token);
    await button('Try again').waitFor();
    assert.equal(new URL(page.url()).hash, '');
    policyFailed = false;
    await button('Try again').click();
    await field('New password').fill(randomUUID());
    await field('Confirm password').fill(randomUUID());
    await button('Save password').click();
    await page.getByText(/Passwords do not match/).waitFor();
    assert.ok(await focused(field('Confirm password')));
    assert.equal(redemptionAttempts, 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(transport.externalRequests, []);
    console.log('Passed synthetic credential policy retry and password mismatch without submission.');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
