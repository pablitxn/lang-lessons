const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { installBrowserTransport, inspectTransport } = require('../tests/helpers/browser-transport.cjs');

const custom = ['bubble', 'paper', 'pebble', 'puff', 'spring'];
const packs = [...custom, 'click', 'switch', 'snap', 'slide', 'pixel'];
const previews = { selection: 'select', back: 'back', next: 'navigate', success: 'success', notification: 'notification' };
const cacheKey = 'lang-lessons.account-settings.v1:browser-fixture-student';

// Trace the real local response through Chromium's decoder to the source that starts.
// Native Web Audio still runs. Only account HTTP, capture and WebRTC are fixtures.
function traceSounds() {
  const paths = new WeakMap();
  const read = Response.prototype.arrayBuffer;
  const decode = BaseAudioContext.prototype.decodeAudioData;
  const start = AudioBufferSourceNode.prototype.start;
  window.soundStarts = [];
  Response.prototype.arrayBuffer = async function () {
    const bytes = await read.call(this);
    if (this.url) paths.set(bytes, new URL(this.url).pathname);
    return bytes;
  };
  BaseAudioContext.prototype.decodeAudioData = async function (bytes, ...args) {
    const buffer = await decode.call(this, bytes, ...args);
    paths.set(buffer, paths.get(bytes));
    return buffer;
  };
  AudioBufferSourceNode.prototype.start = function (...args) {
    start.apply(this, args);
    const path = paths.get(this.buffer);
    const signal = this.buffer?.getChannelData(0).some(value => Math.abs(value) > 0.001);
    if (path || signal) window.soundStarts.push(signal && this.context.state === 'running' ? path : 'silent or suspended');
  };
}

async function check(browser, origin, viewport) {
  const context = await browser.newContext({ viewport, colorScheme: viewport.width < 500 ? 'dark' : 'light' });
  const transport = await installBrowserTransport(context, origin);
  await context.addInitScript(traceSounds);
  const page = await context.newPage();
  const errors = []; const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  page.on('request', request => { if (new URL(request.url()).pathname.startsWith('/sounds/')) requests.push(request.url()); });
  // An invalid profile response exercises the visible failure notice without sending user data.
  let acceptProfile = false;
  await page.route(origin + '/api/learning/profile', route => route.fulfill({ json: acceptProfile ? {
    id: 'browser-fixture-student', role: 'student', name: 'Test', capabilities: { granted: ['practice:own', 'timezone:own'] },
  } : {} }));
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const button = name => role('button', name);
  const toggle = name => role('switch', name);
  const radio = id => page.locator(`input[type="radio"][value="${id}"]`);
  const volume = role('slider', 'Volume');
  const dialog = role('dialog', 'Preferences');
  const escape = () => page.keyboard.press('Escape');
  const count = () => page.evaluate(() => window.soundStarts.length);
  async function expectSound(event, action, pack = 'pixel') {
    const before = await count();
    const path = `/sounds/${custom.includes(pack) ? 'custom' : 'library'}/${pack}/${event}.wav`;
    await action();
    await page.waitForFunction(n => window.soundStarts.length > n, before, { timeout: 5000 })
      .catch(async error => {
        const timing = await page.evaluate(path => performance.getEntriesByName(location.origin + path).at(-1)?.duration, path);
        throw new Error(`No sound started for ${path}. Load time ${timing} ms. ${errors.join(', ')}`, { cause: error });
      });
    assert.deepEqual(await page.evaluate(n => window.soundStarts.slice(n), before), [path]);
  }
  async function saved(fields) {
    await page.waitForFunction(({ key, fields }) => {
      const cache = JSON.parse(localStorage.getItem(key));
      return cache?.dirty.length === 0 && Object.entries(fields).every(([key, value]) => cache.settings[key] === value);
    }, { key: cacheKey, fields });
  }
  async function saveFailure() {
    await role('textbox', 'Name').fill('Test');
    await button('Save profile').click();
    await dialog.getByRole('alert').filter({ hasText: 'confirm the save' }).waitFor();
  }
  try {
    await page.goto(origin);
    await role('heading', 'Choose a lesson').waitFor();
    assert.equal(new URL(page.url()).origin, origin);
    assert.match(await page.title(), /English practice/i);
    assert.equal(await page.locator('vite-error-overlay').count(), 0);
    await button('Preferences').click();
    await button('Sounds').click();
    await role('heading', 'Sounds').waitFor();
    const master = toggle('Sound effects');
    assert.equal(await master.isChecked(), false);
    assert.deepEqual(requests, []);
    assert.equal(await count(), 0);
    await master.press('Space');
    assert.equal(await master.isChecked(), true);
    const initial = await volume.inputValue();
    await volume.press('ArrowLeft');
    const level = Number(await volume.inputValue());
    assert.ok(level > 0 && level < Number(initial));
    await saved({ soundEnabled: true, soundVolume: level });
    assert.equal(await dialog.getByRole('radio').count(), 10);
    const pane = dialog.locator('.preferences-content');
    assert.ok(await pane.evaluate(el => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth));
    if (process.env.EVIDENCE_DIR) {
      mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
      await role('heading', 'Sounds').click();
      await pane.evaluate(el => el.scrollTo(0, 0));
      await page.screenshot({ path: join(process.env.EVIDENCE_DIR, `sounds-${viewport.width}x${viewport.height}.png`) });
    }
    for (const pack of packs) {
      if (!await radio(pack).isChecked()) await expectSound('navigate', () => radio(pack).check(), pack);
      for (const [label, event] of Object.entries(previews)) {
        await expectSound(event, () => button('Play ' + label).click(), pack);
      }
    }
    assert.equal(new Set(requests).size, 50);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    assert.equal(transport.sessionRequests, 0);
    await saved({ soundPack: 'pixel', soundEnabled: true, soundVolume: level });
    // Clear the fixture's device copy so a stale cache cannot mask a failed account save.
    await page.evaluate(key => localStorage.removeItem(key), cacheKey);
    await page.reload();
    await role('heading', 'Choose a lesson').waitFor();
    assert.equal(await count(), 0, 'Restoring the account is silent');
    await expectSound('navigate', () => button('Preferences').click());
    await expectSound('select', () => button('Sounds').click());
    assert.ok(await master.isChecked() && await radio('pixel').isChecked());
    assert.equal(Number(await volume.inputValue()), level);
    await toggle('Notifications').click();
    await saved({ notificationSounds: false });
    assert.ok(await button('Play notification').isDisabled());
    await expectSound('select', () => button('Profile').click());
    const muted = await count();
    await saveFailure();
    assert.equal(await count(), muted, 'A muted notification still shows its message');
    await button('Sounds').click();
    await toggle('Notifications').click();
    await toggle('Navigation').click();
    await saved({ navigationSounds: false, notificationSounds: true });
    assert.ok(await button('Play next').isDisabled());
    const quiet = await count();
    await escape();
    await role('link', 'Start Verb practice').click();
    await page.locator('.verbs-lesson').waitFor();
    await role('link', 'All lessons').click();
    await role('heading', 'Choose a lesson').waitFor();
    await button('Preferences').click();
    await dialog.waitFor();
    assert.equal(await count(), quiet, 'Dialog and lesson navigation are muted independently of notifications');
    await expectSound('notification', saveFailure);
    acceptProfile = true;
    await expectSound('success', () => button('Save profile').click());
    await button('Sounds').click();
    await toggle('Navigation').click();
    await saved({ navigationSounds: true });
    await expectSound('back', escape);
    await expectSound('navigate', () => button('Resources').click());
    await role('dialog', 'Resources').waitFor();
    await expectSound('back', () => button('Close resources').click());
    await expectSound('navigate', () => button('Your progress').click());
    await role('dialog', 'Progress').waitFor();
    await expectSound('back', escape);
    await expectSound('navigate', () => role('link', 'Start Verb practice').click());
    const lesson = page.locator('.verbs-lesson');
    const firstId = await lesson.getAttribute('data-exercise');
    await expectSound('navigate', () => button('Next word').press('Enter'));
    const id = await lesson.getAttribute('data-exercise');
    assert.ok(id && id !== firstId);
    const beforeCall = await count();
    await button('Start tutor').click();
    await page.waitForFunction(() => window.__voiceTransportFixture.peers.at(-1)?.channel?.readyState === 'open');
    await button('Preferences').click();
    await button('Sounds').click();
    assert.ok(await button('Play next').isDisabled());
    await escape();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await count(), beforeCall, 'Effects stay quiet while the mock call owns audio');
    assert.equal(await lesson.getAttribute('data-exercise'), id);
    await button('Stop tutor').click();
    await button('Start tutor').waitFor();
    assert.ok((await inspectTransport(page)).tracks.every(track => track.stopped));
    assert.equal(transport.sessionRequests, 1);
    await expectSound('back', () => role('link', 'All lessons').click());
    await role('heading', 'Choose a lesson').waitFor();
    await button('Preferences').click();
    await button('Sounds').click();
    await master.press('Space');
    await saved({ soundEnabled: false });
    const disabled = await count();
    await escape();
    await button('Your progress').click();
    await role('dialog', 'Progress').waitFor();
    await escape();
    await role('dialog', 'Progress').waitFor({ state: 'hidden' });
    assert.equal(await count(), disabled, 'Turning effects off silences subsequent navigation');
    assert.equal(await page.getByRole('dialog').count(), 0);
    assert.deepEqual(transport.externalRequests, []);
    assert.deepEqual(errors, []);
    console.log(`Passed ${origin} ${viewport.width}x${viewport.height}: 50 local Web Audio effects, preferences, navigation, alerts and simulated call isolation.`);
  } finally { await context.close(); }
}

(async () => {
  const ports = process.argv.length > 2 ? process.argv.slice(2) : ['5174'];
  for (const port of ports) assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', headless: true });
  try {
    for (const port of ports) for (const viewport of [{ width: 1024, height: 768 }, { width: 390, height: 844 }]) {
      await check(browser, 'http://127.0.0.1:' + port, viewport);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
