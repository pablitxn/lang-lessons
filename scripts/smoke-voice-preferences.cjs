const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium, webkit } = require('playwright');
const { installLanguageSessions } = require('./smoke-french.cjs');
const { inspectTransport } = require('../tests/helpers/browser-transport.cjs');
const { assets } = require('../content/fr/asset-ledger.json');
const { mappings } = require('../content/pt/asset-ledger.json');

// Real browser playback of silent PCM with simulated account and provider boundaries.
const accountKey = 'lang-lessons.account-settings.v1:browser-fixture-student';
const browserName = process.env.VOICE_BROWSER_ENGINE === 'webkit' ? 'webkit' : 'chromium';

async function exercise(browser, origin, width, height, language) {
  const pt = language === 'pt';
  const id = text => createHash('sha256').update(language + '/' + text.normalize('NFC').replace(/[‘’]/gu, "'").replace(/\s+/gu, ' ').toLowerCase()).digest('hex');
  const tutorName = pt ? 'Voz do tutor' : 'Voix du tuteur';
  const nextTutor = pt ? 'bossa' : 'brise';
  const readingVoice = pt ? 'tempo' : 'sillage';
  const stop = pt ? 'Parar' : 'Arrêter';
  const touch = width < 500;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { enabled: true, settings: {
    learningLanguage: language, theme: width === 320 ? 'dark' : 'light',
  } });
  const requests = [], errors = [];
  let release, blocked, wrongVoice = false;
  function hold() { blocked = new Promise(resolve => { release = () => { blocked = null; resolve(); }; }); }
  await context.route('**/api/realtime/{read-aloud,situation-speech}', async route => {
    const req = route.request();
    const data = req.postDataJSON();
    requests.push({ path: new URL(req.url()).pathname, data });
    const voice = wrongVoice ? 'unrequested' : data.voice;
    if (blocked) await blocked;
    await route.fulfill({ status: 200, headers: { 'Content-Type': 'audio/pcm;rate=24000', 'X-Voice-Model': 'gpt-live-1.2',
      'X-Voice-Name': voice }, body: Buffer.alloc(24000) });
  });
  await context.addInitScript(() => {
    window.scheduledSpeech = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, ...args) {
      if (this.buffer?.sampleRate === 24000) window.scheduledSpeech.push({ leadIn: when - this.context.currentTime, at: performance.now() });
      return start.call(this, when, ...args);
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const tap = control => touch ? control.tap() : control.click();
  const select = name => page.getByRole('combobox', { name, exact: true });
  const all = page.getByRole('switch', { name: pt ? 'Usar a voz do tutor em tudo' : 'Utiliser la voix du tuteur partout' });
  async function settings() {
    await tap(button(pt ? 'Preferências' : 'Préférences'));
    await tap(button(pt ? 'Voz' : 'Voix'));
    await select(tutorName).waitFor();
  }
  async function saved() {
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.dirty?.length === 0, accountKey);
  }
  async function close() { await saved(); await tap(button(pt ? 'Fechar preferências' : 'Fermer les préférences')); }
  async function rendered(step) {
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(await page.locator('html, .preferences-content, .voice-picker, .verbs-info-tooltip, .role-row').evaluateAll(nodes =>
      nodes.filter(node => node.clientWidth < node.scrollWidth - 1).map(node => node.className || node.tagName)), [], step);
    if (!process.env.EVIDENCE_DIR) return;
    mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.EVIDENCE_DIR, `voices-${language}-${step}-${browserName}-${width}.png`), animations: 'disabled' });
  }
  const scheduled = () => page.evaluate(() => window.scheduledSpeech);
  const reading = page.locator('.listen-button[data-reading="playing"]');
  async function finishReading() {
    await reading.waitFor();
    await reading.waitFor({ state: 'detached' });
  }
  try {
    await page.goto(origin + '/#/');
    await settings();
    const tutor = select(tutorName), study = select(pt ? 'Palavras e exemplos' : 'Mots et exemples'), partner = select(pt ? 'Situações' : 'Situations');
    const voices = await tutor.locator('optgroup option').evaluateAll(nodes => nodes.map(node => node.value));
    assert.equal(new Set(voices).size, 38);
    for (const control of [study, partner]) assert.deepEqual(await control.locator('optgroup option').evaluateAll(nodes => nodes.map(node => node.value)), voices);
    assert.equal(await tutor.inputValue(), 'calandria');
    assert.equal(await study.inputValue(), 'device');
    assert.equal(await partner.inputValue(), 'auto');
    await tutor.selectOption('luciernaga');
    await study.selectOption(readingVoice);
    await partner.selectOption('halo');
    await select(pt ? 'Ler em voz alta' : 'Lecture à voix haute').selectOption('slow');
    await saved();
    await rendered('settings');
    assert.equal(requests.length, 0, 'Changes are silent');
    const preview = page.locator('.voice-picker').first().locator('.listen-button');
    hold();
    const pending = page.waitForRequest(origin + '/api/realtime/read-aloud');
    await tap(preview);
    await pending;
    await page.locator('.listen-button[data-reading="loading"]').waitFor();
    await tutor.selectOption(nextTutor);
    release();
    await saved();
    assert.equal(await preview.getAttribute('data-reading'), null);
    await tap(preview);
    await finishReading();
    assert.deepEqual(requests.at(-1).data, { voice: nextTutor, lineId: id(pt ? 'Oi! Vamos praticar um pouco de português hoje?' : 'Bonjour ! On se retrouve à la gare cet après-midi ?'), speed: 'normal' });
    assert.equal((await scheduled()).length, 1, 'Only the current preview reached the audio clock');
    await tap(all);
    assert.equal(await study.count(), 0);
    await close();
    await page.evaluate(key => localStorage.removeItem(key), accountKey);
    await page.reload();
    await settings();
    assert.equal(await all.isChecked(), true, 'Account settings restored without a local cache');
    assert.equal(await tutor.inputValue(), nextTutor);
    await close();
    await page.locator('a[href="#/verb-visible"]').first().click();
    const base = page.locator('.verbs-base-line .listen-button');
    await tap(base);
    await finishReading();
    assert.deepEqual(requests.at(-1).data, { voice: nextTutor, lineId: id(pt ? 'estar' : 'être'), speed: 'slow' });
    await settings();
    await tap(all);
    assert.equal(await study.inputValue(), readingVoice);
    assert.equal(await partner.inputValue(), 'halo');
    await close();
    await page.locator('a[href="#/verb-image"]').first().click();
    const info = button(pt ? 'Informações da imagem' : 'Informations sur l’image');
    await info.waitFor();
    await page.locator('.verbs-picture').evaluate(img => img.decode());
    if (touch) await info.tap();
    else { await info.focus(); await page.keyboard.press('Tab'); }
    const tooltip = page.getByRole('tooltip');
    const play = page.locator('.verbs-info-tooltip .listen-button');
    await play.waitFor();
    const verb = await page.locator('.verbs-lesson').getAttribute('data-verb');
    const src = await page.locator('img.verbs-picture').getAttribute('src');
    const phrase = pt ? mappings[verb].tooltip_pt : assets.find(photo => photo.content_id === verb && photo.src === src).tooltip_fr;
    assert.equal(await tooltip.getAttribute('lang'), pt ? 'pt-BR' : 'fr');
    assert.equal(await tooltip.innerText(), phrase);
    await rendered('picture');
    if (!touch) assert.equal(await play.evaluate(node => document.activeElement === node), true);
    if (touch) await play.tap();
    else await page.keyboard.press('Enter');
    await finishReading();
    assert.deepEqual(requests.at(-1).data, { voice: readingVoice, lineId: id(phrase), speed: 'slow' });
    assert.equal(await tooltip.isVisible(), true);
    await page.keyboard.press('Escape');
    await tooltip.waitFor({ state: 'hidden' });
    if (!touch) assert.equal(await info.evaluate(node => document.activeElement === node), true);
    await page.locator('a[href="#/sentence"]').first().click();
    await page.locator('.sentence-cue-help .ll-spanish').waitFor();
    assert.equal(await page.locator('.sentence-cue-help > .listen-button').count(), 0);
    await rendered('sentence');
    await tap(button(pt ? 'Ajuda com a tradução' : 'Aide à la traduction'));
    const hint = await tooltip.innerText();
    await tap(page.locator('.sentence-hint-tooltip .listen-button'));
    await finishReading();
    assert.deepEqual(requests.at(-1).data, { lineId: id(hint), voice: readingVoice, speed: 'slow' });
    await page.keyboard.press('Escape');
    await page.locator('a[href="#/situations"]').first().click();
    const listen = button(pt ? 'Ouvir' : 'Écouter');
    await listen.waitFor();
    const previous = requests.length;
    hold();
    await tap(listen);
    await page.locator('.role-listen[aria-busy="true"]').waitFor();
    await rendered('waiting');
    release();
    await listen.waitFor();
    const first = requests.at(-1);
    assert.equal(first.path, '/api/realtime/situation-speech');
    assert.deepEqual(first.data, { voice: 'halo', sessionId: [...state.sessions.values()].find(entry => entry.mode === 'situations').id, lineId: pt ? 'pt-gare-1' : 'gare-1' });
    const beforeReplay = (await scheduled()).length;
    await tap(listen);
    await button(stop).waitFor();
    await page.waitForFunction(count => window.scheduledSpeech.length > count, beforeReplay);
    const replay = (await scheduled()).at(-1);
    assert.ok(replay.leadIn <= 0.005, 'Replay schedules immediately on the new audio clock');
    await tap(button(stop));
    assert.equal(requests.length, previous + 1, 'A complete role line can be replayed without another generation');
    await settings();
    await partner.selectOption('lino');
    await close();
    wrongVoice = true;
    const count = (await scheduled()).length;
    await tap(listen);
    await page.getByText(pt ? /Voz ao vivo indisponível/u : /La voix en direct est indisponible/u).waitFor();
    assert.equal(requests.at(-1).data.voice, 'lino');
    assert.equal((await scheduled()).length, count, 'Unverified audio never reaches the speaker');
    assert.equal(state.transport.sessionRequests, 0);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    assert.deepEqual(state.transport.externalRequests, []);
    assert.deepEqual(state.failures, []);
    assert.deepEqual(errors, []);
    console.log(`${browserName} ${width}×${height}: account sync, 38 choices, previews, ${language} clues, role replay and wrong voice checks passed`);
  } finally { release?.(); await context.close(); }
}

(async () => {
  const port = process.argv[2] || '5174';
  assert.match(port, /^\d{4,5}$/);
  const browser = browserName === 'webkit' ? await webkit.launch() :
    await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' });
  try {
    for (const language of ['fr', 'pt']) {
      for (const [width, height] of [[893, 930], [390, 844], [320, 640]]) {
        await exercise(browser, 'http://127.0.0.1:' + port, width, height, language);
      }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
