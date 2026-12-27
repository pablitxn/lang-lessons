import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

// Use the supplied browser and existing intercepted media helper; never a real provider.
test('changing the tutor voice preserves the current call and applies on restart without losing the draft', { skip: process.env.P4_BROWSER !== '1', timeout: 60000 }, async () => {
  const require = createRequire(import.meta.url);
  const { chromium } = require('playwright');
  const { installBrowserTransport, inspectTransport, readyLiveCall, endLiveCall } = require('./helpers/browser-transport.cjs');
  const origin = `http://127.0.0.1:${process.env.APP_BROWSER_PORT || '5174'}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-browser-config', XDG_CACHE_HOME: '/tmp/lang-lessons-browser-cache' } });
  try {
    for (const width of [320, 1024]) {
      const context = await browser.newContext({ viewport: { width, height: 800 } });
      const transport = await installBrowserTransport(context, origin);
      const page = await context.newPage();
      await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      // Select the app-owned route through the catalog.
      if (await page.getByRole('link', { name: 'Start Verb practice', exact: true }).count()) {
        await page.getByRole('link', { name: 'Start Verb practice', exact: true }).click();
      }
      const draft = page.getByRole('textbox', { name: 'Past', exact: true });
      await draft.fill('kept draft');
      assert.ok(transport.statusRequests > 0, 'Read-only readiness is checked before enabling the call button');
      assert.equal(transport.sessionRequests, 0, 'Readiness never allocates a provider session');
      assert.equal((await inspectTransport(page)).mediaCalls, 0);
      const header = page.locator('header');
      await header.getByRole('button', { name: 'Start tutor', exact: true }).click();
      await readyLiveCall(page);
      await header.getByRole('button', { name: 'Preferences', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Preferences' });
      await dialog.getByRole('button', { name: 'Voice', exact: true }).click();
      const picker = dialog.getByRole('combobox', { name: 'Tutor voice', exact: true });
      assert.equal(await picker.inputValue(), 'calandria');
      await picker.selectOption('compas');
      await dialog.getByRole('button', { name: 'Close preferences' }).click();
      await readyLiveCall(page);
      assert.equal(transport.sessionRequests, 1);
      assert.equal(transport.releaseRequests, 0);
      assert.equal((await inspectTransport(page)).mediaCalls, 1);
      await endLiveCall(page);
      assert.equal(await draft.inputValue(), 'kept draft');
      assert.equal((await inspectTransport(page)).tracks[0].stopped, true);
      const restart = page.waitForRequest(`${origin}/api/realtime/session`);
      await header.getByRole('button', { name: 'Start tutor', exact: true }).click();
      assert.equal((await restart).postDataJSON().voice, 'compas');
      await readyLiveCall(page);
      assert.equal((await inspectTransport(page)).mediaCalls, 2);
      assert.equal(await draft.inputValue(), 'kept draft');
      await endLiveCall(page);
      assert.deepEqual(transport.externalRequests, []);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await context.close();
    }
  } finally { await browser.close(); }
});
