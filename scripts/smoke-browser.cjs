const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const verbContent = require('../content/en-wp-03/verbs.json');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Actual app rendering with a disabled, intercepted broker. No microphone/provider.
(async () => {
  const ports = process.argv.slice(2).length ? process.argv.slice(2) : ['5174'];
  for (const port of ports) assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-browser-config', XDG_CACHE_HOME: '/tmp/lang-lessons-browser-cache' } });
  const viewports = [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }];
  async function checkViewport(port, viewport) {
    const origin = `http://127.0.0.1:${port}`;
    const context = await browser.newContext({ viewport, colorScheme: 'light' });
    try {
      const transport = await installBrowserTransport(context, origin, { enabled: false });
      const page = await context.newPage(); const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const response = await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' }); assert.equal(response.status(), 200);
      await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
      await page.evaluate(async () => { await document.fonts.ready; });
      const home = page.getByRole('link', { name: 'English practice home', exact: true });
      const mark = home.locator('img.brand-mark');
      const favicon = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href');
      assert.equal(favicon, '/favicon.svg');
      assert.equal(await mark.getAttribute('src'), favicon);
      assert.equal(await mark.getAttribute('alt'), '');
      await mark.evaluate(image => image.decode());
      const lessons = page.getByRole('navigation', { name: 'Lessons', exact: true });
      assert.equal(await page.getByRole('button', { name: 'Preferences', exact: true }).isEnabled(), true);
      assert.equal(await page.locator('.ll-dock').count(), 0);
      for (const name of ['Picture', 'Verb', 'Sentence']) assert.equal(await lessons.getByRole('link', { name: `Start ${name} practice`, exact: true }).count(), 1);
      const tools = page.getByRole('navigation', { name: 'Learning tools', exact: true });
      const cards = await lessons.boundingBox();
      const bar = await tools.boundingBox();
      assert.ok(cards.y + cards.height < bar.y, `All three lessons clear the fixed tools before scrolling: ${JSON.stringify({ viewport, cards, bar })}`);
      const cover = lessons.locator('img');
      await cover.evaluate(image => image.decode());
      assert.ok(await cover.evaluate(image => image.naturalWidth > 0 && image.getAttribute('alt') === ''), 'The decorative photo is available');
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      const enlarged = await tools.evaluate(element => ({
        fits: element.scrollWidth <= element.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        clearance: document.documentElement.scrollHeight - document.querySelector('.lesson-cards').getBoundingClientRect().bottom - element.offsetHeight,
      }));
      assert.ok(enlarged.fits && enlarged.clearance >= 0, 'Enlarged text preserves footer labels and access to the last lesson');
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await page.getByRole('button', { name: 'Your progress', exact: true }).click();
      await page.getByRole('dialog', { name: 'Progress', exact: true }).waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Resources', exact: true }).click();
      const reference = page.getByRole('dialog', { name: 'Resources', exact: true });
      await reference.getByRole('article', { name: 'Present simple' }).waitFor();
      if (viewport.width <= 740) await reference.getByRole('button', { name: 'Índice', exact: true }).click();
      await reference.getByRole('button', { name: 'Tabla comparativa', exact: true }).click();
      assert.equal(await reference.locator('tbody tr').count(), 13);
      const closeTable = reference.getByRole('button', { name: 'Close resources', exact: true });
      const beforeScroll = await closeTable.boundingBox();
      await reference.locator('tbody tr').last().scrollIntoViewIfNeeded();
      assert.deepEqual(await closeTable.boundingBox(), beforeScroll, 'The close control stays visible at the end of the guide');
      await page.keyboard.press('Escape');
      await tools.locator('table').waitFor({ state: 'detached' });
      assert.equal(transport.statusRequests, 0); assert.equal(transport.sessionRequests, 0);
      assert.equal((await inspectTransport(page)).mediaCalls, 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /mock|session mode|local development|make english feel natural/i);
      assert.equal(await page.locator('footer').count(), 0);
      assert.equal(await page.locator('.catalog-note').count(), 0);

      const preferences = page.getByRole('button', { name: 'Preferences', exact: true });
      const dialog = page.getByRole('dialog', { name: 'Preferences', exact: true });
      await preferences.click(); await dialog.waitFor();
      const sections = dialog.getByRole('navigation', { name: 'Preferences sections' });
      const selectSection = name => sections.getByRole('button', { name, exact: true }).click();
      assert.equal(await sections.getByRole('button', { name: 'Profile', exact: true }).getAttribute('aria-current'), 'page');
      assert.equal(await dialog.getByRole('button', { name: 'Sign out', exact: true }).count(), 1);
      assert.equal(await page.locator('header').getByRole('button', { name: 'Sign out', exact: true }).count(), 0);
      await selectSection('Appearance');
      assert.equal(await page.getByLabel('Grammar difficulty', { exact: true }).count(), 0);
      if (viewport.width >= 540) {
        const navBounds = await sections.boundingBox();
        const contentBounds = await dialog.locator('.preferences-content').boundingBox();
        assert.ok(navBounds.x + navBounds.width <= contentBounds.x + 1, 'Preferences sections sit left of the content');
      }
      await selectSection('Voice');
      await dialog.getByRole('button', { name: 'Check microphone access', exact: true }).click();
      await dialog.getByText('Microphone access is allowed.', { exact: true }).waitFor();
      assert.equal((await inspectTransport(page)).mediaCalls, 1);
      assert.equal((await inspectTransport(page)).tracks[0].stopped, true);
      assert.equal(transport.statusRequests, 0); assert.equal(transport.sessionRequests, 0);
      await selectSection('Learning');
      await page.getByLabel('Grammar difficulty', { exact: true }).selectOption('3');
      await page.getByLabel('Vocabulary difficulty', { exact: true }).selectOption('1');
      await page.getByLabel('Offer help after written corrections').check();
      await page.getByLabel('Keep sound-help offers available until dismissed').check();
      await selectSection('Appearance');
      await page.getByLabel('Theme', { exact: true }).selectOption('dark');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      for (let index = 0; index < 14; index += 1) await page.keyboard.press('Tab');
      assert.equal(await dialog.evaluate(element => element.contains(document.activeElement)), true);
      await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
      assert.equal(await preferences.evaluate(element => element === document.activeElement), true);
      await page.evaluate(() => localStorage.setItem('unrelated.preference', 'preserve'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor(); await preferences.click();
      await selectSection('Learning');
      assert.equal(await page.getByLabel('Grammar difficulty', { exact: true }).inputValue(), '3');
      assert.equal(await page.getByLabel('Vocabulary difficulty', { exact: true }).inputValue(), '1');
      assert.equal(await page.getByLabel('Keep sound-help offers available until dismissed').isChecked(), true);
      await selectSection('Appearance');
      assert.equal(await page.getByLabel('Theme', { exact: true }).inputValue(), 'dark');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      if (port === ports[0] && viewport.width === 390) await page.screenshot({ path: '/tmp/lang-lessons-preferences-390.png', fullPage: true });
      await page.getByLabel('Theme', { exact: true }).selectOption('system');
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await page.emulateMedia({ colorScheme: 'light' });
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
      assert.equal(await sections.getByRole('button', { name: 'Storage', exact: true }).count(), 0);
      assert.equal(await dialog.getByRole('button', { name: 'Clear saved preferences', exact: true }).count(), 0);
      await selectSection('Learning');
      await page.getByLabel('Grammar difficulty', { exact: true }).selectOption('1');
      await page.getByLabel('Offer help after written corrections').uncheck();
      await page.getByLabel('Keep sound-help offers available until dismissed').uncheck();
      await selectSection('Appearance');
      assert.equal(await page.getByLabel('Theme', { exact: true }).inputValue(), 'system');
      assert.equal(await page.evaluate(() => localStorage.getItem('unrelated.preference')), 'preserve');
      await page.getByRole('button', { name: 'Close preferences', exact: true }).click();

      for (const name of ['Picture', 'Verb', 'Sentence']) {
        // Simulate a transient failure on the first lazy module without relying on bundle names.
        const testRetry = name === 'Picture' && viewport.width === 390;
        const blockScripts = route => route.request().resourceType() === 'script' ? route.abort('failed') : route.fallback();
        if (testRetry) await page.route('**/*', blockScripts);
        await lessons.getByRole('link', { name: `Start ${name} practice`, exact: true }).click();
        if (testRetry) {
          const retry = page.getByRole('button', { name: 'Try opening lesson again', exact: true });
          await retry.waitFor();
          assert.equal(transport.statusRequests, 0);
          assert.equal(transport.sessionRequests, 0);
          await page.unroute('**/*', blockScripts);
          await retry.click();
        }
        const heading = page.getByRole('heading', { name: `${name} practice`, exact: true, level: 1 });
        await heading.waitFor();
        assert.equal(await heading.innerText(), name);
        // Read both boxes in one frame: route focus may scroll between separate protocol calls.
        const { headingBounds, backBounds } = await heading.evaluate(element => ({
          headingBounds: element.getBoundingClientRect().toJSON(),
          backBounds: element.parentElement.querySelector('.back-link').getBoundingClientRect().toJSON(),
        }));
        assert.ok(Math.abs(headingBounds.y + headingBounds.height / 2 - backBounds.y - backBounds.height / 2) < 1, `Lesson identity and back navigation share a compact row: ${JSON.stringify({ name, viewport, headingBounds, backBounds })}`);
        assert.ok(backBounds.height >= 44, 'Back navigation retains its touch target');
        const voiceBadge = page.getByRole('button', { name: 'Voice unavailable', exact: true });
        await voiceBadge.waitFor();
        if (viewport.height < 500) {
          const panel = await page.locator('.lesson-panel').boundingBox();
          const lastAnswer = await page.getByRole('textbox').last().boundingBox();
          assert.ok(lastAnswer.y + lastAnswer.height < panel.y + panel.height, `${name} answers fit the short landscape viewport`);
        }
        assert.equal(await voiceBadge.isDisabled(), true);
        assert.equal(await voiceBadge.innerText(), '');
        assert.equal(await page.locator('.voice-call-bar').count(), 0);
        assert.doesNotMatch(await page.locator('.ll-exercise').innerText(), /Voice is unavailable|Voice calls are turned off/);
        const statusRequests = transport.statusRequests;
        assert.match(await page.locator('.voice-call-error').innerText(), /Voice/);
        assert.equal(await page.getByRole('dialog', { name: 'Voice call details', exact: true }).count(), 0);
        await page.getByRole('button', { name: 'Check voice availability', exact: true }).click();
        await voiceBadge.waitFor();
        assert.equal(transport.statusRequests, statusRequests + 1);
        assert.equal(transport.learningCalls.includes('/api/learning/session/start-call'), false);
        if (viewport.width === 390 && name === 'Sentence') await page.screenshot({ path: '/tmp/lang-lessons-voice-unavailable.png' });
        const next = page.getByRole('button', { name: name === 'Sentence' ? 'Next sentence' : name === 'Picture' ? 'Next image' : 'Next word', exact: true });
        assert.equal(await next.locator('svg[data-icon="arrowRight"][aria-hidden="true"]').count(), 1);
        assert.equal(await page.locator('.ll-dock').count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Your progress', exact: true }).count(), 0);
        assert.equal(await page.getByRole('button', { name: /^(Resources|Reference table)$/ }).count(), 0);
        if (viewport.width === 390 && name === 'Sentence') await page.screenshot({ path: '/tmp/lang-lessons-compact-sentence-390.png', fullPage: true });
        if (name !== 'Sentence') {
          const exercise = page.locator('.verbs-lesson');
          const verbId = await exercise.getAttribute('data-verb');
          const forms = verbContent.verbs.find(verb => verb.lemma === verbId).forms;
          const past = page.getByRole('textbox', { name: 'Past', exact: true });
          await past.fill('zzzz');
          await past.press('Enter');
          await exercise.locator('.ll-incorrect').first().waitFor();
          await past.fill(forms.past[0].text);
          await past.press('Enter');
          await exercise.locator('.ll-correct').first().waitFor();
          if (name === 'Verb' && viewport.height < 500) {
            const participle = page.getByRole('textbox', { name: 'Past participle', exact: true });
            await participle.fill(forms.participle[0].text);
            await participle.press('Enter');
            const advance = exercise.getByRole('button', { name: 'Next verb', exact: true });
            await advance.scrollIntoViewIfNeeded();
            const panel = page.locator('.lesson-panel');
            assert.ok(await panel.evaluate(element => element.scrollTop > 0));
            await advance.click();
            await exercise.locator('.verb-completion').waitFor({ state: 'detached' });
            assert.equal(await panel.evaluate(element => element.scrollTop), 0, 'Next verb returns to the prompt');
          }
          assert.doesNotMatch(await exercise.innerText(), /This response could not be processed/);
          assert.equal(transport.sessionRequests, 0);
          assert.equal((await inspectTransport(page)).mediaCalls, 0);
        }
        assert.doesNotMatch(await page.locator('body').innerText(), /mock|session mode|ask your coach a question/i);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        await page.getByRole('link', { name: 'All lessons', exact: true }).click();
        await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
      }
      await page.goBack({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Sentence practice', exact: true, level: 1 }).waitFor();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Sentence practice', exact: true, level: 1 }).waitFor();
      await page.getByRole('link', { name: 'All lessons', exact: true }).click();
      await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
      assert.equal(transport.sessionRequests, 0); assert.equal((await inspectTransport(page)).mediaCalls, 0);
      assert.deepEqual(errors, []); assert.deepEqual(transport.externalRequests, []);
      if (process.env.SCREENSHOT_PATH && port === ports[0] && viewport.width === 390) await page.screenshot({ path: process.env.SCREENSHOT_PATH, fullPage: true });
      console.log(JSON.stringify({ status: 'passed', port, viewport, evidence: 'actual browser rendering; mocked permission check and disabled broker; no real audio/provider', checks: ['lesson cards', 'preferences section navigation and focus/Escape', 'microphone permission check releases device without call', 'theme and system preference', 'independent preferences', 'persistence', 'no storage/reset controls', 'offline spelling without voice', 'three routes', 'reload/history', 'reflow', 'no external requests'], errors: errors.length }));
    } catch (error) {
      throw new Error(`${origin} at ${viewport.width}x${viewport.height}`, { cause: error });
    } finally { await context.close(); }
  }
  try {
    // Ports share screenshot paths. Each viewport has its own storage and transport.
    for (const port of ports) {
      const results = await Promise.allSettled(viewports.map(viewport => checkViewport(port, viewport)));
      const failures = results.filter(result => result.status === 'rejected');
      if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Browser checks failed');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
