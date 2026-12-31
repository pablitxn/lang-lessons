const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

// Actual Chromium geometry and native controls; all account/broker responses are fixtures.
// Opening Preferences never requests microphone access or starts a provider call.
const viewports = [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 705, height: 924 }, { width: 1024, height: 768 }];
const iconNames = ['Dúo', 'Pipo', 'Órbita', 'Lucero', 'Librito', 'Eco', 'Brote', 'Comillas', 'Michi', 'Vuelo'];

async function checkAppIcons(page, dialog, content, reload) {
  const group = dialog.getByRole('radiogroup', { name: 'App icon', exact: true });
  const option = name => group.getByRole('radio', { name, exact: true });
  const avatar = () => page.locator('#profile-preferences > :first-child').evaluate(element =>
    [element.getAttribute('src'), getComputedStyle(element).backgroundImage]);
  const originalAvatar = await avatar();
  async function assertIcon(name, path) {
    assert.ok(await option(name).isChecked());
    assert.equal(await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href'), path);
    assert.equal(await page.locator('link[rel="icon"][type="image/x-icon"]').getAttribute('href'), path.replace('.svg', '.ico'));
    assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'),
      path === '/favicon.svg' ? '/apple-touch-icon.png' : path.replace('.svg', '.png'));
    const mark = page.locator('header img.brand-mark');
    assert.equal(await mark.getAttribute('src'), path);
    await mark.evaluate(image => image.decode());
    assert.deepEqual(await avatar(), originalAvatar, 'App icon selection leaves the profile avatar unchanged');
  }
  assert.equal(await group.getByRole('radio').count(), iconNames.length);
  for (const name of iconNames) assert.equal(await option(name).count(), 1, name);
  for (const area of [group, content]) {
    assert.ok(await area.evaluate(element => element.scrollWidth <= element.clientWidth), 'The icon picker fits without horizontal scrolling');
  }
  const panel = await content.boundingBox();
  const icons = await group.boundingBox();
  assert.ok(icons.y >= panel.y && icons.y + icons.height <= panel.y + panel.height + 1,
    'All ten app icons are visible together at standard text size');
  await assertIcon('Dúo', '/favicon.svg');
  await option('Pipo').check();
  await assertIcon('Pipo', '/app-icons/pipo.svg');
  if (reload) {
    // Wait for the mock account to confirm the change before discarding the page.
    await page.waitForFunction(() => {
      const cache = JSON.parse(localStorage.getItem('lang-lessons.account-settings.v1:browser-fixture-student') || 'null');
      return cache?.settings.appIcon === 'pipo' && cache.dirty.length === 0;
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Preferences', exact: true }).click();
    await dialog.getByRole('button', { name: 'Appearance', exact: true }).click();
    await assertIcon('Pipo', '/app-icons/pipo.svg');
  }
  await dialog.getByRole('button', { name: 'Reset to Dúo', exact: true }).click();
  await assertIcon('Dúo', '/favicon.svg');
}

function sameBounds(actual, expected, message) {
  for (const axis of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(actual[axis] - expected[axis]) <= 1, `${message}: ${axis}, ${JSON.stringify({ actual, expected })}`);
}

(async () => {
  const ports = process.argv.slice(2).length ? process.argv.slice(2) : ['5174'];
  for (const port of ports) assert.match(port, /^\d{4,5}$/);
  const evidenceDirectory = process.env.EVIDENCE_DIR || '/tmp/lang-lessons-preferences-layout';
  mkdirSync(evidenceDirectory, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true,
    env: { ...process.env, XDG_CONFIG_HOME: '/tmp/lang-lessons-layout-config', XDG_CACHE_HOME: '/tmp/lang-lessons-layout-cache' } });
  let contentScrollCases = 0;
  try {
    for (const port of ports) for (const viewport of viewports) {
      const origin = `http://127.0.0.1:${port}`;
      const context = await browser.newContext({ viewport, colorScheme: 'dark' });
      const transport = await installBrowserTransport(context, origin, { enabled: false });
      const page = await context.newPage(); const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const response = await page.goto(`${origin}/`, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
      await page.getByRole('heading', { name: 'Choose a lesson', exact: true }).waitFor();
      const tools = page.getByRole('navigation', { name: 'Learning tools', exact: true });
      assert.equal(await tools.evaluate(element => getComputedStyle(element).position), 'fixed');
      const toolsAtTop = await tools.boundingBox();
      assert.ok(Math.abs(toolsAtTop.y + toolsAtTop.height - viewport.height) <= 1, 'Learning tools stay at the viewport bottom');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const toolsAtBottom = await tools.boundingBox();
      sameBounds(toolsAtBottom, toolsAtTop, 'Page scrolling keeps learning tools fixed');
      const lastCard = await page.locator('.lesson-card').last().boundingBox();
      assert.ok(lastCard.y + lastCard.height <= toolsAtBottom.y - 1, `Last lesson clears the fixed tools: ${JSON.stringify({ viewport, lastCard, toolsAtBottom })}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.evaluate(() => window.scrollTo(0, 0));

      const preferences = page.getByRole('button', { name: 'Preferences', exact: true });
      const dialog = page.getByRole('dialog', { name: 'Preferences', exact: true });
      await preferences.click(); await dialog.waitFor();
      const sections = dialog.getByRole('navigation', { name: 'Preferences sections', exact: true });
      const content = dialog.locator('.preferences-content');
      const heading = dialog.locator('.preferences-heading');
      const close = dialog.getByRole('button', { name: 'Close preferences', exact: true });
      // Visibility precedes the end of the opening translation. Compare settled geometry.
      await dialog.evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
      const initialBounds = await dialog.boundingBox();
      assert.ok(initialBounds.x >= 0 && initialBounds.y >= 0 && initialBounds.x + initialBounds.width <= viewport.width + 1 && initialBounds.y + initialBounds.height <= viewport.height + 1, 'Preferences fit inside the viewport');
      assert.equal(await close.innerText(), '');
      assert.equal(await close.locator('svg[aria-hidden="true"]').count(), 1);
      const sidebar = dialog.locator('.preferences-sidebar');
      await page.evaluate(() => document.fonts.ready);
      const splitLabels = await sections.locator('button span').evaluateAll(labels => labels.filter(label => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length > 1 || label.scrollWidth > label.clientWidth;
      }).map(label => label.textContent));
      assert.deepEqual(splitLabels, [], 'Section names fit on one line at standard text size');
      const symbols = await sidebar.locator('button').evaluateAll(buttons => buttons.map(button => {
        const icon = button.querySelector('svg[aria-hidden="true"][focusable="false"]');
        const bounds = icon?.getBoundingClientRect();
        return bounds && bounds.width >= 24 && bounds.height >= 24 && button.getBoundingClientRect().height >= 44
          ? icon.getAttribute('data-icon') : null;
      }));
      assert.deepEqual(symbols, ['profile', 'appearance', 'sounds', 'voice', 'learning', 'credits', 'signOut']);
      assert.ok((await close.boundingBox()).height >= 44, 'Icon close retains an accessible touch target');
      assert.equal(await sections.getByRole('button', { name: 'Storage', exact: true }).count(), 0);
      assert.equal(await dialog.getByRole('button', { name: 'Clear saved preferences', exact: true }).count(), 0);
      assert.equal(await dialog.getByText('Your name and photo, wherever you practice.', { exact: true }).count(), 0);
      assert.equal(await dialog.getByRole('button', { name: 'Choose photo', exact: true }).isEnabled(), true);
      assert.equal(await dialog.locator('input[type="file"]').isVisible(), false);
      const hint = dialog.locator('.profile-photo-hint');
      assert.match(await hint.innerText(), /JPG, PNG or WebP.*10 MB/);
      const photoHintSize = await hint.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
      const nameSize = await dialog.getByLabel('Name', { exact: true }).evaluate(element => parseFloat(getComputedStyle(element).fontSize));
      assert.ok(photoHintSize < nameSize, 'Photo format hint is visually secondary');
      const styles = dialog.getByRole('group', { name: 'Avatar style', exact: true });
      const choices = styles.getByRole('button');
      assert.deepEqual(await choices.allTextContents(), ['Micah', 'Big Smile', 'Lorelei']);
      const labelsFit = await choices.evaluateAll(buttons => buttons.every(button => {
        const label = document.createRange();
        label.selectNodeContents(button);
        return label.getClientRects().length === 1 && button.scrollWidth <= button.clientWidth;
      }));
      assert.ok(labelsFit, 'Collection names fit on one line at standard text size');
      const saveProfile = await dialog.getByRole('button', { name: 'Save profile', exact: true }).boundingBox();
      const profileBounds = await content.boundingBox();
      assert.ok(saveProfile.y + saveProfile.height <= profileBounds.y + profileBounds.height + 1,
        'The profile save action is visible without scrolling');

      const screenshots = [];
      async function screenshot(section) {
        if (port !== ports[0] || ![390, 705].includes(viewport.width)) return;
        const path = join(evidenceDirectory, `${section.toLowerCase()}-${viewport.width}x${viewport.height}.png`);
        await page.screenshot({ path }); screenshots.push(path);
      }
      await screenshot('Profile');
      for (const section of ['Profile', 'Appearance', 'Sounds', 'Voice', 'Learning']) {
        await sections.getByRole('button', { name: section, exact: true }).click();
        await dialog.getByRole('heading', { name: section, exact: true }).waitFor();
        sameBounds(await dialog.boundingBox(), initialBounds, `Dialog bounds do not change for ${section}`);
        const contentBounds = await content.boundingBox();
        const navBounds = await sections.boundingBox();
        assert.ok(navBounds.x + navBounds.width <= contentBounds.x + 1, 'Section navigation remains on the left at every width');
        const signOut = await dialog.getByRole('button', { name: 'Sign out', exact: true }).boundingBox();
        const lastSection = await sections.getByRole('button', { name: 'Learning', exact: true }).boundingBox();
        assert.ok(signOut.x + signOut.width <= contentBounds.x + 1, 'Sign out is in the left sidebar');
        assert.ok(signOut.y >= lastSection.y + lastSection.height, 'Sign out stays below section navigation');
        assert.ok(Math.abs(signOut.y + signOut.height - contentBounds.y - contentBounds.height) <= 30, 'Sign out stays at the bottom of the sidebar');
        assert.equal(await content.evaluate(element => ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)), true);
        assert.equal(await dialog.evaluate(element => element.scrollTop), 0);
        assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');

        if (section === 'Appearance') {
          const theme = dialog.getByRole('combobox', { name: 'Theme', exact: true });
          assert.equal(await theme.evaluate(element => element.tagName), 'SELECT');
          assert.equal(await theme.evaluate(element => getComputedStyle(element).appearance), 'none');
          assert.ok(await theme.evaluate(element => parseFloat(getComputedStyle(element).borderRadius) >= 8), 'Native select has the application styling');
          await theme.focus(); await theme.press('d'); await theme.press('Enter');
          assert.equal(await theme.inputValue(), 'dark', 'Native select responds to keyboard selection');
          await theme.selectOption('system');
          await checkAppIcons(page, dialog, content, viewport.width === 390);
        }
        if (section === 'Learning') {
          const settings = await content.locator('select').evaluateAll(fields => fields.map(field => field.getAttribute('aria-label')));
          assert.deepEqual(settings, ['Idioma de aprendizaje', 'Sentence tenses', 'Grammar difficulty', 'Vocabulary difficulty']);
          const grammar = dialog.getByRole('combobox', { name: 'Grammar difficulty', exact: true });
          await grammar.focus(); await grammar.press('3'); await grammar.press('Enter');
          assert.equal(await grammar.inputValue(), '3', 'Learning select responds to keyboard selection');
          await grammar.selectOption('1');
          await content.evaluate(element => { element.scrollTop = 0; });
          await screenshot('Learning');
          const headerBefore = await heading.boundingBox();
          const navBefore = await sections.boundingBox();
          const windowBefore = await page.evaluate(() => scrollY);
          const scroll = await content.evaluate(element => {
            element.scrollTop = element.scrollHeight;
            return { top: element.scrollTop, height: element.clientHeight, scrollHeight: element.scrollHeight };
          });
          if (scroll.scrollHeight > scroll.height) {
            assert.ok(scroll.top > 0, 'Long settings content can scroll'); contentScrollCases += 1;
          }
          sameBounds(await heading.boundingBox(), headerBefore, 'Content scroll leaves the header fixed');
          sameBounds(await sections.boundingBox(), navBefore, 'Content scroll leaves navigation fixed');
          sameBounds(await dialog.boundingBox(), initialBounds, 'Content scroll leaves dialog bounds fixed');
          assert.equal(await page.evaluate(() => scrollY), windowBefore, 'Content scroll does not move the page');
          assert.equal(await dialog.evaluate(element => element.scrollTop), 0, 'Dialog frame never becomes the scrolling container');
        }
      }
      await close.click(); await dialog.waitFor({ state: 'hidden' });
      assert.equal(await preferences.evaluate(element => element === document.activeElement), true);
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
      await preferences.click(); await dialog.waitFor(); await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await preferences.evaluate(element => element === document.activeElement), true);
      assert.equal((await inspectTransport(page)).mediaCalls, 0);
      assert.equal(transport.statusRequests, 0); assert.equal(transport.sessionRequests, 0);
      assert.deepEqual(transport.externalRequests, []); assert.deepEqual(errors, []);
      console.log(JSON.stringify({ status: 'passed', port, viewport, evidence: 'actual Chromium layout and native keyboard controls; mocked account responses; no microphone/provider', checks: ['fixed home tools and last-card clearance', 'stable preferences frame', 'content-only scrolling', 'left sidebar and sign-out footer', 'icon close and focus restoration', 'compact photo picker', 'native styled selects', 'app icon selection and reset', ...(viewport.width === 390 ? ['app icon restored on reload'] : [])], screenshots }));
      await context.close();
    }
    assert.ok(contentScrollCases > 0, 'At least one narrow viewport exercises real content scrolling');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
