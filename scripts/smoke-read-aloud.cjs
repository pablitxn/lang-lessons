const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { installLanguageSessions, home } = require('./smoke-french.cjs');
const { inspectTransport, readyLiveCall, endLiveCall } = require('../tests/helpers/browser-transport.cjs');

// Keep utterances pending until a user action cancels them. No real voice, microphone or account.
function installSpeech() {
  const state = window.readingFixture = { lines: [], active: null, voices: ['en-US', 'fr-FR', 'es-ES', 'pt-PT', 'pt-BR'] };
  class Engine extends EventTarget {
    getVoices() {
      return [{ lang: 'en-US', name: 'Remote', localService: false, default: true },
        ...state.voices.map(lang => ({ lang, name: lang, localService: true }))];
    }
    speak(line) {
      if (state.active || !line.voice.localService) throw new Error('Unexpected queued or remote reading');
      state.active = { text: line.text, lang: line.lang, rate: line.rate };
      state.lines.push(state.active);
      line.onstart();
    }
    cancel() { state.active = null; }
  }
  Object.defineProperty(window, 'speechSynthesis', { value: new Engine() });
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
}

async function exercise(browser, origin, language, width, height, theme) {
  const fr = language === 'fr';
  const en = language === 'en';
  const local = (english, french, portuguese) => en ? english : fr ? french : portuguese;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, reducedMotion: 'reduce' });
  const state = await installLanguageSessions(context, origin, { enabled: true, settings: { learningLanguage: language, theme } });
  await context.addInitScript(installSpeech);
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  const button = name => page.getByRole('button', { name, exact: true });
  const listen = selector => page.locator(selector + ' .listen-button').first();
  const active = () => page.evaluate(() => window.readingFixture.active);
  const word = listen('.verbs-base-line');
  const lemma = local('be', 'être', 'estar');
  const lang = local('en-US', 'fr-FR', 'pt-BR');
  const answer = local('He buys bread every morning.', 'Je suis à la maison.', 'Eu estou em casa.');
  async function snapshot(step) {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const clipped = await page.locator('.listen-button:visible').evaluateAll(nodes => nodes.filter(node => {
      const rect = node.getBoundingClientRect();
      return rect.width < 44 || rect.height < 44 || rect.left < 0 || rect.right > innerWidth + 1;
    }).map(node => node.getAttribute('aria-label')));
    assert.deepEqual(clipped, [], step);
    if (!process.env.EVIDENCE_DIR) return;
    mkdirSync(process.env.EVIDENCE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.EVIDENCE_DIR, `read-aloud-${step}-${language}-${width}.png`), animations: 'disabled' });
  }
  async function speed(value) {
    await button(local('Preferences', 'Préférences', 'Preferências')).click();
    assert.equal(await active(), null);
    await button(local('Voice', 'Voix', 'Voz')).click();
    const select = page.getByRole('combobox', { name: local('Read aloud', 'Lecture à voix haute', 'Ler em voz alta'), exact: true });
    await select.selectOption(value);
    if (value === 'slow') await snapshot('settings');
    await button(local('Close preferences', 'Fermer les préférences', 'Fechar preferências')).click();
  }
  try {
    await page.goto(origin + '/#/verb-visible');
    await word.waitFor();
    await snapshot('verb');
    assert.equal(await page.evaluate(() => window.readingFixture.lines.length), 0);
    assert.equal(await page.locator('.listen-button').count(), 1, 'Unanswered forms have no reference audio');
    assert.match(await word.getAttribute('aria-label'), local(/^Listen to .*be/u, /^Écouter .*être/u, /^Ouvir .*estar/u));
    if (width < 500) await word.tap();
    else await word.press('Enter');
    assert.deepEqual(await active(), { text: lemma, lang, rate: 1 });
    await word.press('Space');
    assert.equal(await active(), null);
    const hint = button(local('Verb information', 'Informations sur le verbe', 'Informações sobre o verbo'));
    await hint.focus();
    const readHint = listen('.verbs-info-tooltip');
    await readHint.waitFor();
    await page.keyboard.press('Tab');
    assert.ok(await readHint.evaluate(node => node === document.activeElement), 'Tab reaches the hint audio');
    await readHint.press('Enter');
    assert.equal((await active()).text, await page.locator('.verbs-info-tooltip [role="tooltip"]').textContent());
    await readHint.press('Space');
    await page.keyboard.press('Shift+Tab');
    assert.ok(await hint.evaluate(node => node === document.activeElement), 'Shift+Tab returns to the hint');
    await page.keyboard.press('Escape');
    await readHint.waitFor({ state: 'hidden' });
    await speed('off');
    assert.equal(await page.locator('.listen-button').count(), 0);
    await speed('slow');
    await word.click();
    assert.deepEqual(await active(), { text: lemma, lang, rate: 0.75 });
    assert.equal(state.transport.sessionRequests, 0);
    assert.equal((await inspectTransport(page)).mediaCalls, 0);
    assert.equal(state.progress.length, 0);

    if (en && width > 500) {
      await button('Start tutor').click();
      await readyLiveCall(page);
      assert.equal(await active(), null);
      assert.ok(await word.isDisabled());
      await endLiveCall(page);
      assert.ok(await word.isEnabled());
    }

    const fields = page.locator('.verbs-answers input');
    for (const [index, form] of local(['was', 'been'], ['suis', 'été'], ['estou', 'estado']).entries()) {
      await fields.nth(index).fill(form);
      await fields.nth(index).press('Enter');
    }
    const forms = page.locator('.dictionary-forms .listen-button');
    await forms.first().waitFor();
    assert.equal(await forms.count(), 3);
    await forms.nth(1).click();
    assert.deepEqual(await active(), { text: local('was, were', 'suis', 'estou'), lang, rate: 0.75 });
    if (fr) assert.equal(await listen('.dictionary-definition').count(), 0, 'Spanish gloss stays silent');
    else {
      await listen('.dictionary-definition').click();
      assert.equal((await active()).lang, lang);
    }
    await listen('.dictionary-examples').click();
    assert.equal((await active()).text, await page.locator('.dictionary-examples blockquote p').first().textContent());
    assert.equal((await active()).lang, lang);
    await snapshot('dictionary');
    if (!en) {
      const details = page.locator('.verb-conjugation summary');
      await details.click();
      await listen('.verb-conjugation').click();
      assert.match((await active()).text, fr ? /il est, elle est, on est/u : /você está, ele está, ela está, a gente está/u);
      await details.click();
      await page.waitForFunction(() => !window.readingFixture.active);
    } else if (width > 500) {
      let corrections = 0;
      await context.route(origin + '/api/realtime/verb-writing', route => {
        corrections++;
        return route.fulfill({ json: { status: 'needs-revision', correctedSentence: 'I am here.', explanation: 'Con I se usa am.' } });
      });
      await page.locator('.writing-practice-toggle').click();
      await listen('.writing-practice-reference').click();
      assert.equal((await active()).text, lemma);
      assert.equal(corrections, 0);
      await page.locator('.writing-practice textarea').fill('I is here.');
      await page.locator('.writing-practice-submit').click();
      await listen('.writing-corrected-line').click();
      assert.equal((await active()).text, 'I am here.', 'Deleted text stays silent');
      assert.equal(corrections, 1, 'Listening to a correction never resubmits it');
    }
    await page.locator('a[href="#/sentence"]').first().click();
    await page.locator('.sentence-cue-help .ll-spanish').waitFor();
    assert.equal(await active(), null);
    assert.equal(await page.locator('.listen-button').count(), 0, 'No Spanish audio and no answer before acceptance');
    const field = page.locator('.sentences-written textarea');
    await field.fill(answer);
    await field.press('Enter');
    await listen('.translation-heading').click();
    assert.deepEqual(await active(), { text: answer, lang, rate: 0.75 });
    assert.equal(await page.locator('[data-reading=playing]').count(), 1);
    await field.fill('');
    assert.equal(await active(), null);
    await field.fill(answer);
    await field.press('Enter');
    const tense = page.locator('.sentences-tense-trigger');
    await tense.click();
    await tense.press('Home');
    await tense.press('Enter');
    await listen('.sentences-explanation-example').click();
    assert.equal((await active()).text, answer);
    await listen('.sentences-explanation-example').click();
    await snapshot('sentence');
    await page.locator('.sentences-dictionary-toggle').click();
    const wordInSentence = local('buys', 'maison', 'casa');
    const lookups = [];
    await context.route(origin + '/api/realtime/word-dictionary', route => {
      lookups.push(route.request().postDataJSON().word);
      return route.fulfill({ json: { status: 'not-found', word: wordInSentence, language: 'en', definitionLanguage: 'en', entry: null } });
    });
    await page.locator('.sentence-dictionary-word').filter({ hasText: wordInSentence }).click();
    if (en) await page.locator('.sentence-dictionary').getByText(/No encontramos una entrada/u).waitFor();
    const dictionary = page.locator('.sentence-dictionary');
    await dictionary.getByRole('button', { name: local(/^Listen to “buys”$/u, /^Écouter «\s*maison\s*»$/u, /^Ouvir “casa”$/u) }).click();
    assert.equal((await active()).text, wordInSentence);
    if (!en) {
      await dictionary.getByRole('button', { name: fr ? /^Écouter «\s*à la maison\s*»$/u : /^Ouvir “em casa”$/u }).click();
      assert.equal((await active()).text, fr ? 'à la maison' : 'em casa');
      await snapshot('glossary');
      await page.locator('a[href="#/situations"]').first().click();
      await button(fr ? 'Un indice' : 'Dica').click();
      await page.locator('.role-hint summary').click();
      await listen('.role-hint').click();
      assert.equal((await active()).text, await page.locator('.role-hint details p').textContent());
      assert.equal(await page.locator('#situation-reply').inputValue(), '');
      await button(fr ? 'Masquer l’indice' : 'Ocultar dica').click();
      assert.equal(await active(), null);
    }
    await home(page);
    assert.deepEqual(lookups, en ? [wordInSentence] : []);
    assert.equal(await active(), null);
    await button(local('Resources', 'Ressources', 'Recursos')).click();
    await listen('.resource-scene .resource-quote').click();
    assert.equal((await active()).text, await page.locator('.resource-scene .resource-quote').textContent());
    await listen('.resource-scene .resource-quote').click();
    await snapshot('resource');
    const search = page.locator('.resource-search input');
    if (!await search.isVisible()) await button(fr ? 'Sommaire' : 'Índice').click();
    await search.fill(local('bought', 'vous etes', 'voces estao'));
    await search.press('Enter');
    await listen('.resource-forms .resource-example').click();
    assert.equal((await active()).text, await page.locator('.resource-forms .resource-example').first().textContent());
    if (!await search.isVisible()) await button(fr ? 'Sommaire' : 'Índice').click();
    await search.fill('');
    await page.locator('.verb-table-link').click();
    assert.equal(await active(), null);
    const row = page.locator('.verb-table-scroll tbody tr').first();
    await row.locator('th .listen-button').click();
    assert.equal((await active()).text, await row.locator('.verb-table-lemma').innerText());
    if (width > 500) {
      await row.locator('.verb-table-form .listen-button').first().click();
      assert.equal((await active()).text, (await row.locator('.verb-table-form').first().textContent()).replaceAll(' / ', ', '));
    }
    await snapshot('table');
    await row.locator('.verb-table-lemma').click();
    assert.equal(await active(), null);
    await page.evaluate(() => { window.readingFixture.voices = ['pt-PT']; });
    await listen('.resource-sounds').click();
    const notice = page.locator('.reading-notice');
    await notice.waitFor();
    assert.match(await notice.innerText(), local(/voice for English/u, /voix en français/u, /voz em português do Brasil/u));
    assert.equal(await active(), null);
    await page.evaluate(() => { window.readingFixture.voices = ['en-US', 'fr-FR', 'pt-BR']; });
    await listen('.resource-sounds').click();
    assert.equal((await active()).lang, lang, 'A newly installed voice works without reloading');
    await button(local('Close resources', 'Fermer les ressources', 'Fechar recursos')).click();
    await page.locator('.resource-reader').waitFor({ state: 'detached' });
    assert.equal(await active(), null);
    assert.equal(state.transport.sessionRequests, en && width > 500 ? 1 : 0);
    assert.deepEqual(state.transport.externalRequests, []);
    assert.deepEqual(state.failures, []);
    assert.deepEqual(errors, []);
    console.log(`Read aloud passed in ${language} at ${width}×${height} with simulated speech and transport`);
  } finally { await context.close(); }
}

(async () => {
  const port = process.argv[2] || '5174';
  assert.match(port, /^\d{4,5}$/);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium' });
  try {
    const origin = 'http://127.0.0.1:' + port;
    await exercise(browser, origin, 'en', 1280, 900, 'light');
    await exercise(browser, origin, 'fr', 390, 844, 'light');
    await exercise(browser, origin, 'pt', 390, 844, 'dark');
    await exercise(browser, origin, 'en', 320, 640, 'dark');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
